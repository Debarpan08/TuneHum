/// <reference lib="webworker" />
/**
 * Analysis worker: takes the recorded mono PCM and returns tracked pitch
 * frames plus the segmented melody. Runs off the main thread so the UI (and
 * playback) stay responsive during processing.
 */
import { resampleLinear, ANALYSIS_RATE } from "../audio/resample";
import { trackPitch, type PitchFrame } from "./tracker";
import { segmentMelody, type SegmentResult } from "../notes/segmentation";

export interface AnalyzeRequest {
  type: "analyze";
  pcm: Float32Array;
  sampleRate: number;
}

export interface AnalyzeSuccess {
  type: "analyze:done";
  frames: PitchFrame[];
  segment: SegmentResult;
  analysisSampleRate: number;
}

export interface AnalyzeError {
  type: "analyze:error";
  message: string;
}

export type AnalyzeResponse = AnalyzeSuccess | AnalyzeError;

self.onmessage = (event: MessageEvent<AnalyzeRequest>) => {
  const { pcm, sampleRate } = event.data;
  if (!pcm || !sampleRate) {
    self.postMessage({ type: "analyze:error", message: "empty recording" } satisfies AnalyzeError);
    return;
  }
  try {
    const analysis = resampleLinear(pcm, sampleRate, ANALYSIS_RATE);
    const frames = trackPitch(analysis, { sampleRate: ANALYSIS_RATE });
    const segment = segmentMelody(frames);
    self.postMessage({
      type: "analyze:done",
      frames,
      segment,
      analysisSampleRate: ANALYSIS_RATE,
    } satisfies AnalyzeSuccess);
  } catch (err) {
    self.postMessage({
      type: "analyze:error",
      message: err instanceof Error ? err.message : String(err),
    } satisfies AnalyzeError);
  }
};
