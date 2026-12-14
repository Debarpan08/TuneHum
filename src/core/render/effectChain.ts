import * as Tone from "tone";
import type { InstrumentId } from "../types";
import { instruments } from "./instruments";

/**
 * The shared audio graph: a native AudioContext plus a Tone.js reverb/limiter
 * chain. Render engines connect into `chain.input`, so reverb amount and
 * master tone shaping stay in one place.
 */

export interface EffectChainOptions {
  /** Wet reverb amount 0..1. */
  reverb: number;
  /** Master volume 0..1. */
  volume?: number;
}

/** AudioContext or OfflineAudioContext — Melody render/export both work. */
export type AudioContextLike = AudioContext | OfflineAudioContext;

export class EffectChain {
  readonly context: AudioContextLike;
  readonly input: GainNode;
  private dryGain: GainNode;
  private wetGain: GainNode;
  private masterGain: GainNode;
  private toneReverb: Tone.Reverb | null = null;
  private disposed = false;

  constructor(context: AudioContextLike, options: EffectChainOptions) {
    const { reverb, volume = 0.9 } = options;

    // Wrap the native context so Tone nodes share the exact same audio graph
    // (nodes from different contexts cannot be connected to each other).
    const toneContext = new Tone.Context(context as unknown as AudioContext);
    Tone.setContext(toneContext);

    this.context = context;
    this.input = context.createGain();

    this.dryGain = context.createGain();
    this.wetGain = context.createGain();
    this.masterGain = context.createGain();
    this.masterGain.gain.value = volume;

    this.dryGain.gain.value = Math.sqrt(1 - Math.min(1, reverb));
    this.wetGain.gain.value = 0;

    this.input.connect(this.dryGain);
    const limiter = new Tone.Limiter(-1);
    limiter.toDestination();
    this.dryGain.connect(this.masterGain);
    // Tone.connect bridges native AudioNodes into the Tone graph safely.
    Tone.connect(this.masterGain, limiter);

    // Tone.Reverb generates its impulse response procedurally (no third-party
    // sample material), so the reverb itself carries no sample licensing.
    const reverbNode = new Tone.Reverb({ decay: 2.4, preDelay: 0.02 });
    this.toneReverb = reverbNode;
    reverbNode.connect(this.wetGain);
    reverbNode.ready
      .then(() => {
        if (this.disposed) return;
        Tone.connect(this.wetGain, limiter);
        this.wetGain.gain.setTargetAtTime(
          Math.min(1, reverb) * 0.9,
          context.currentTime,
          0.05,
        );
      })
      .catch(() => {
        // Reverb stays dry if IR generation fails — playback still works.
      });
  }

  /** Update the wet mix live while playing. */
  setReverb(amount: number) {
    const a = Math.min(1, Math.max(0, amount));
    this.dryGain.gain.setTargetAtTime(Math.sqrt(1 - a), this.context.currentTime, 0.05);
    this.wetGain.gain.setTargetAtTime(a * 0.9, this.context.currentTime, 0.05);
  }

  setVolume(v: number) {
    this.masterGain.gain.setTargetAtTime(
      Math.min(1, Math.max(0, v)),
      this.context.currentTime,
      0.03,
    );
  }

  dispose() {
    this.disposed = true;
    try {
      this.toneReverb?.dispose();
      this.input.disconnect();
      this.dryGain.disconnect();
      this.wetGain.disconnect();
      this.masterGain.disconnect();
    } catch {
      // ignore double-dispose races during React StrictMode remounts
    }
  }
}

/** Instrument-specific articulation tweaks applied while scheduling. */
export function articulation(instrument: InstrumentId): {
  /** Multiplier on hummed duration the sample keeps sounding. */
  durationFactor: number;
  /** Extra seconds of overlap so sample boundaries do not click. */
  release: number;
  /** MIDI velocity scale (SoundFonts respond differently per instrument). */
  velocityScale: number;
} {
  switch (instrument) {
    case "guitar":
      // Plucked notes ring out; let the sample keep decaying past the hummed
      // end a little, faithful to string reaction.
      return { durationFactor: 1.15, release: 0.35, velocityScale: 1.05 };
    case "violin":
      // Bowed: sustain the exact note length, small release tail.
      return { durationFactor: 1.0, release: 0.12, velocityScale: 0.95 };
    case "flute":
      return { durationFactor: 1.02, release: 0.16, velocityScale: 1.0 };
  }
}

export function instrumentDef(id: InstrumentId) {
  return instruments[id];
}
