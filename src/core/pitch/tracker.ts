import { freqToMidi, clamp } from "../types";
import { yin } from "./yin";

/**
 * Frame-wise melody tracking: runs YIN over a downsampled mono signal and
 * produces time-stamped pitch + loudness frames used by note segmentation.
 */

export interface PitchFrame {
  /** Time of frame center in seconds. */
  time: number;
  /** Estimated pitch in Hz, 0 = unvoiced. */
  frequency: number;
  /** Continuous MIDI pitch (69 = A4), or NaN when unvoiced. */
  midi: number;
  /** YIN confidence 0..1. */
  confidence: number;
  /** Frame RMS (0..1). */
  rms: number;
  /** True when this frame carries speech/hum energy worth segmenting. */
  voiced: boolean;
}

export interface TrackOptions {
  sampleRate: number;
  /** Analysis frame size in samples (at the input sample rate). */
  frameSize?: number;
  /** Hop size in samples. */
  hopSize?: number;
  minFrequency?: number;
  maxFrequency?: number;
  threshold?: number;
}

const DEFAULTS = {
  frameSize: 1024,
  hopSize: 320, // 20 ms at 16 kHz
  minFrequency: 70,
  maxFrequency: 900,
  threshold: 0.12,
};

/**
 * Track pitch frame-by-frame. Assumes the input has already been downsampled
 * to a sane analysis rate (e.g. 16 kHz) by `resampleToAnalysisRate`.
 */
export function trackPitch(pcm: Float32Array, options: TrackOptions): PitchFrame[] {
  const sampleRate = options.sampleRate;
  const frameSize = options.frameSize ?? DEFAULTS.frameSize;
  const hopSize = options.hopSize ?? DEFAULTS.hopSize;
  const { minFrequency, maxFrequency, threshold } = {
    minFrequency: options.minFrequency ?? DEFAULTS.minFrequency,
    maxFrequency: options.maxFrequency ?? DEFAULTS.maxFrequency,
    threshold: options.threshold ?? DEFAULTS.threshold,
  };

  // Global loudness reference for relative dynamics.
  let peakRms = 1e-9;
  const frames: PitchFrame[] = [];
  if (pcm.length <= frameSize) return frames;

  const rawFrames: PitchFrame[] = [];
  const half = frameSize >> 1;
  const window = new Float32Array(frameSize);
  const step = hopSize;
  for (let offset = 0; offset + frameSize <= pcm.length; offset += step) {
    // Pre-emphasized Hann-ish window is unnecessary for YIN; a plain frame is
    // fine, but we remove any DC offset per frame to avoid false dips.
    let mean = 0;
    for (let i = 0; i < frameSize; i++) mean += pcm[offset + i];
    mean /= frameSize;

    let rms = 0;
    for (let i = 0; i < frameSize; i++) {
      const v = pcm[offset + i] - mean;
      window[i] = v;
      rms += v * v;
    }
    rms = Math.sqrt(rms / frameSize);
    peakRms = Math.max(peakRms, rms);

    const time = (offset + half) / sampleRate;
    if (rms < 1e-5) {
      rawFrames.push({ time, frequency: 0, midi: NaN, confidence: 0, rms, voiced: false });
      continue;
    }

    const result = yin(window, {
      sampleRate,
      threshold,
      minFrequency,
      maxFrequency,
    });
    const voiced =
      result.frequency > 0 &&
      result.confidence >= 0.5 &&
      rms >= 0.002;
    rawFrames.push({
      time,
      frequency: voiced ? result.frequency : 0,
      midi: voiced ? freqToMidi(result.frequency) : NaN,
      confidence: result.confidence,
      rms,
      voiced,
    });
  }

  // Normalize dynamics against the loudest frame of the take.
  for (const f of rawFrames) {
    frames.push({ ...f, rms: clamp(f.rms / peakRms, 0, 1) });
  }
  return frames;
}
