import { clamp, midiToFreq, type InstrumentId, type Melody, type Note } from "../types";
import { instruments } from "../render/instruments";

/**
 * Transform helpers on melodies. All functions are pure and framework-free.
 */

/** Scale every note's time and duration by `factor` (>1 = slower). */
export function scaleTempo(melody: Melody, factor: number): Melody {
  const f = clamp(factor, 0.25, 4);
  return {
    duration: melody.duration * f,
    notes: melody.notes.map((n) => ({ ...n, start: n.start * f, duration: n.duration * f })),
  };
}

/**
 * Shift the whole melody by whole octaves into the natural range of an
 * instrument so nothing sounds clipped or unnaturally high/low.
 */
export function transposeToInstrumentRange(melody: Melody, instrument: InstrumentId): Melody {
  const { minMidi, maxMidi } = instruments[instrument];
  if (melody.notes.length === 0) return melody;
  const pitches = melody.notes.map((n) => n.pitch);
  const max = Math.max(...pitches);
  const min = Math.min(...pitches);
  let bestShift = 0;
  let bestPenalty = Infinity;
  for (let shift = -3; shift <= 3; shift++) {
    const lo = min + 12 * shift;
    const hi = max + 12 * shift;
    if (lo < minMidi || hi > maxMidi) continue;
    // Prefer the shift closest to the original octave placement.
    const penalty = Math.abs(shift);
    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      bestShift = shift;
    }
  }
  if (bestPenalty === Infinity) {
    // Melody spans more than the instrument range: clamp into range instead.
    return {
      ...melody,
      notes: melody.notes.map((n) => ({ ...n, pitch: clamp(n.pitch, minMidi, maxMidi) })),
    };
  }
  if (bestShift === 0) return melody;
  return {
    ...melody,
    notes: melody.notes.map((n) => ({ ...n, pitch: n.pitch + 12 * bestShift })),
  };
}

/** Average inter-note gap before the first note (lead-in silence). */
export function melodyStart(melody: Melody): number {
  return melody.notes.length ? melody.notes[0].start : 0;
}

/**
 * Perceptual tuning deviation of a pitch from equal temperament, for display:
 * cents between -50 and +50 relative to the nearest semitone.
 */
export function centsOff(noteMidi: number): number {
  const rounded = Math.round(noteMidi);
  return (noteMidi - rounded) * 100;
}

export function noteToFreq(note: Note): number {
  return midiToFreq(note.pitch);
}
