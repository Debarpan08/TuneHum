/**
 * Core shared types for HumTune.
 * Framework- and browser-independent so the same code can power a future
 * React Native app. Notes always carry absolute times in seconds.
 */

export interface Note {
  /** MIDI note number (60 = middle C). Integer. */
  pitch: number;
  /** Note start time in seconds, relative to melody start. */
  start: number;
  /** Note duration in seconds (excluding any following rest). */
  duration: number;
  /** MIDI velocity 1..127 derived from the hummed loudness. */
  velocity: number;
}

export interface Melody {
  notes: Note[];
  /** Total duration in seconds, including trailing rests. */
  duration: number;
}

export type InstrumentId = "guitar" | "violin" | "flute";

export interface Recording {
  /** Mono PCM samples, -1..1. */
  pcm: Float32Array;
  sampleRate: number;
  durationSec: number;
}

export type NoteId = string;

export interface SavedProject {
  id: string;
  name: string;
  instrument: InstrumentId;
  melody: Melody;
  /** Raw hummed recording so the user can replay/compare locally. */
  recording: {
    pcm: Float32Array;
    sampleRate: number;
  };
  createdAt: number;
  updatedAt: number;
  ownerUid: string | null;
}

export const MIDI_A4 = 69;

export function freqToMidi(freq: number): number {
  return MIDI_A4 + 12 * Math.log2(freq / 440);
}

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - MIDI_A4) / 12);
}

export const NOTE_NAMES = [
  "C",
  "C#",
  "D",
  "D#",
  "E",
  "F",
  "F#",
  "G",
  "G#",
  "A",
  "A#",
  "B",
] as const;

export function midiToName(midi: number): string {
  const n = Math.round(midi);
  return `${NOTE_NAMES[((n % 12) + 12) % 12]}${Math.floor(n / 12) - 1}`;
}

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/** Median of an array (does not mutate). NaN-safe for empty arrays. */
export function median(values: number[]): number {
  if (values.length === 0) return NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 === 1
    ? sorted[mid]
    : 0.5 * (sorted[mid - 1] + sorted[mid]);
}
