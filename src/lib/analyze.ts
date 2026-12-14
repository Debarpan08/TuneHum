"use client";

import type { AnalyzeRequest, AnalyzeResponse, AnalyzeSuccess } from "@/core/pitch/pitch.worker";

/**
 * Runs the pitch-analysis worker. The worker URL is resolved at bundle time
 * so Next.js emits it as a separate module chunk (supported by both webpack
 * and Turbopack). One shared worker per page is enough for this workload.
 */

let worker: Worker | null = null;
let currentJob: { reject: (e: Error) => void } | null = null;

function getWorker(): Worker | null {
  if (typeof window === "undefined") return null;
  if (!worker) {
    try {
      worker = new Worker(new URL("../core/pitch/pitch.worker.ts", import.meta.url), {
        type: "module",
      });
    } catch {
      return null;
    }
  }
  return worker;
}

export function analyzeRecording(pcm: Float32Array, sampleRate: number): Promise<AnalyzeSuccess> {
  const w = getWorker();
  if (!w) {
    // Worker unavailable (e.g. blob restrictions): analyze on the main thread
    // asynchronously so the UI can still show a spinner.
    return mainThreadAnalyze(pcm, sampleRate);
  }
  if (currentJob) {
    currentJob.reject(new Error("another analysis in flight"));
  }
  return new Promise<AnalyzeSuccess>((resolve, reject) => {
    const onMessage = (event: MessageEvent<AnalyzeResponse>) => {
      const data = event.data;
      if (data.type === "analyze:done") {
        w.removeEventListener("message", onMessage);
        currentJob = null;
        resolve(data);
      } else if (data.type === "analyze:error") {
        w.removeEventListener("message", onMessage);
        currentJob = null;
        reject(new Error(data.message));
      }
    };
    currentJob = { reject };
    w.addEventListener("message", onMessage);
    const request: AnalyzeRequest = { type: "analyze", pcm, sampleRate };
    w.postMessage(request);
    setTimeout(() => {
      if (currentJob?.reject === reject) {
        currentJob = null;
        w.removeEventListener("message", onMessage);
        reject(new Error("analysis timed out"));
      }
    }, 30000);
  });
}

async function mainThreadAnalyze(pcm: Float32Array, sampleRate: number): Promise<AnalyzeSuccess> {
  const [{ resampleLinear, ANALYSIS_RATE }, { trackPitch }, { segmentMelody }] = await Promise.all([
    import("@/core/audio/resample"),
    import("@/core/pitch/tracker"),
    import("@/core/notes/segmentation"),
  ]);
  const analysis = resampleLinear(pcm, sampleRate, ANALYSIS_RATE);
  const frames = trackPitch(analysis, { sampleRate: ANALYSIS_RATE });
  const segment = segmentMelody(frames);
  return { type: "analyze:done", frames, segment, analysisSampleRate: ANALYSIS_RATE };
}
