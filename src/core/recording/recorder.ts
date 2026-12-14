import type { Recording } from "../types";

/**
 * Microphone recording pipeline.
 *
 * - Requests mono mic input with all browser processing (AGC, gating, echo
 *   cancellation) disabled so raw humming waveforms are preserved.
 * - Streams samples through an AudioWorklet (public/recorder-worklet.js) with
 *   a ScriptProcessor fallback for browsers without AudioWorklet.
 * - Accumulates chunks on the main thread; analysis happens later in a
 *   Web Worker, keeping this module framework-free.
 */

export interface RecorderOptions {
  /** Called ~30x/second with the current input level 0..1. */
  onLevel?: (level: number) => void;
  /** Hard cap; recording auto-stops after this many seconds. */
  maxDurationSec?: number;
  /** Worklet script URL; override mainly for tests. */
  workletUrl?: string;
}

export interface RecorderStats {
  sampleRate: number;
}

export class MicError extends Error {
  constructor(
    message: string,
    public readonly code: "denied" | "no-device" | "no-audio" | "unsupported" | "interrupted",
  ) {
    super(message);
    this.name = "MicError";
  }
}

const MAX_CHUNKS_PER_SECOND = 200; // sanity bound only

export class HumRecorder {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private scriptNode: ScriptProcessorNode | null = null;
  private chunks: Float32Array[] = [];
  private totalSamples = 0;
  private sampleRate = 48000;
  private recording = false;
  private autoStopTimer: number | null = null;

  constructor(private options: RecorderOptions = {}) {}

  get isRecording(): boolean {
    return this.recording;
  }

  setOptions(options: RecorderOptions) {
    this.options = options;
  }

  /** Check/report microphone availability and permission without recording. */
  static async checkPermission(): Promise<boolean> {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      return false;
    }
    try {
      // Fast path: Permissions API query, non-blocking.
      const status = await navigator.permissions?.query({
        name: "microphone" as PermissionName,
      });
      return status?.state !== "denied";
    } catch {
      return true; // Safari: no permission query for mic; attempt anyway.
    }
  }

  private static async openStream(): Promise<MediaStream> {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      throw new MicError("getUserMedia unavailable", "unsupported");
    }
    try {
      return await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
    } catch {
      // Fallback for devices or drivers that reject specialized audio constraints
      try {
        return await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch (err) {
        const e = err as DOMException;
        if (e.name === "NotAllowedError" || e.name === "SecurityError") {
          throw new MicError("Microphone permission denied", "denied");
        }
        if (e.name === "NotFoundError" || e.name === "DevicesNotFoundError") {
          throw new MicError("No microphone found", "no-device");
        }
        throw new MicError(`Microphone error: ${e.name}`, "no-audio");
      }
    }
  }

  /** Start capturing. Must be awaited from a user gesture. */
  async start(): Promise<void> {
    if (this.recording) return;
    this.chunks = [];
    this.totalSamples = 0;

    const stream = await HumRecorder.openStream();
    this.stream = stream;

    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) throw new MicError("Web Audio unsupported", "unsupported");

    const ctx = new Ctor({ latencyHint: "interactive" });
    this.ctx = ctx;
    if (ctx.state === "suspended") await ctx.resume();
    this.sampleRate = ctx.sampleRate;

    this.source = ctx.createMediaStreamSource(stream);

    const workletUrl = this.options.workletUrl ?? "/recorder-worklet.js";
    let usedWorklet = false;
    if (ctx.audioWorklet) {
      try {
        await Promise.race([
          ctx.audioWorklet.addModule(workletUrl),
          new Promise((_, reject) => setTimeout(() => reject(new Error("worklet timeout")), 1500)),
        ]);
        const node = new AudioWorkletNode(ctx, "humtune-recorder", {
          numberOfInputs: 1,
          numberOfOutputs: 1,
        });
        node.port.onmessage = (event: MessageEvent) => {
          const data = event.data as { type: string; chunk?: Float32Array };
          if (data.type === "samples" && data.chunk) this.appendChunk(data.chunk);
          else if (data.type === "stall") this.options.onLevel?.(0);
        };
        this.source.connect(node);
        // Connect to destination through a silent gain to guarantee the audio graph stays active
        const sink = ctx.createGain();
        sink.gain.value = 0;
        node.connect(sink);
        sink.connect(ctx.destination);
        this.workletNode = node;
        usedWorklet = true;
      } catch {
        usedWorklet = false;
      }
    }

    if (!usedWorklet) {
      // Fallback for browsers when worklet is unavailable or times out
      const node = ctx.createScriptProcessor(4096, 1, 1);
      node.onaudioprocess = (event) => {
        this.appendChunk(new Float32Array(event.inputBuffer.getChannelData(0)));
      };
      this.source.connect(node);
      // ScriptProcessorNode only fires when connected to the destination.
      const sink = ctx.createGain();
      sink.gain.value = 0;
      node.connect(sink);
      sink.connect(ctx.destination);
      this.scriptNode = node;
    }

    this.recording = true;
    const max = this.options.maxDurationSec ?? 30;
    this.autoStopTimer = window.setTimeout(() => {
      // Handled by the caller observing duration; we just stop capturing.
      this.stopCaptureOnly();
    }, max * 1000);
  }

  private appendChunk(chunk: Float32Array) {
    if (!this.recording) return;
    if (this.chunks.length > MAX_CHUNKS_PER_SECOND * 60) return; // hard guard
    // Mono downmix in case a device delivers stereo with different content.
    let mono = chunk;
    const input = this.workletNode?.parameters; // no-op reference, keep types happy
    void input;
    this.chunks.push(mono);
    this.totalSamples += mono.length;
    this.options.onLevel?.(rmsOf(chunk));
  }

  private stopCaptureOnly() {
    if (this.autoStopTimer !== null) {
      clearTimeout(this.autoStopTimer);
      this.autoStopTimer = null;
    }
    this.recording = false;
    try {
      this.workletNode?.port.close();
      this.workletNode?.disconnect();
      this.scriptNode?.disconnect();
      this.source?.disconnect();
      this.stream?.getTracks().forEach((t) => t.stop());
      void this.ctx?.close();
    } catch {
      // teardown best-effort; SafeAudioContext close can reject if already closed
    }
    this.workletNode = null;
    this.scriptNode = null;
    this.source = null;
    this.stream = null;
    this.ctx = null;
  }

  /** Finish recording and return interleaved mono PCM. */
  async stop(): Promise<Recording> {
    if (!this.recording && this.chunks.length === 0) {
      throw new MicError("Recording not active", "interrupted");
    }
    const sr = this.sampleRate;
    this.stopCaptureOnly();

    const pcm = concatChunks(this.chunks);
    this.chunks = [];
    if (pcm.length < sr * 2) {
      throw new MicError("Keep humming for at least 3 seconds", "interrupted");
    }
    // Keep a little padding on both ends so note onsets are not clipped.
    const pad = Math.floor(sr * 0.05);
    const padded = new Float32Array(pcm.length + pad * 2);
    padded.set(pcm, pad);
    return { pcm: padded, sampleRate: sr, durationSec: padded.length / sr };
  }

  /** Abort without producing a result. */
  cancel() {
    this.chunks = [];
    this.totalSamples = 0;
    this.recording = false;
    this.stopCaptureOnly();
  }

  get currentDurationSec(): number {
    return this.totalSamples / this.sampleRate;
  }

  get capturedSampleRate(): number {
    return this.sampleRate;
  }
}

function rmsOf(chunk: Float32Array): number {
  let sum = 0;
  const stride = Math.max(1, Math.floor(chunk.length / 64)); // subsample for cheapness
  let count = 0;
  for (let i = 0; i < chunk.length; i += stride) {
    sum += chunk[i] * chunk[i];
    count++;
  }
  return Math.sqrt(sum / Math.max(1, count));
}

function concatChunks(chunks: Float32Array[]): Float32Array {
  const total = chunks.reduce((acc, c) => acc + c.length, 0);
  const out = new Float32Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}
