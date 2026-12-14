import { clamp, median, type Melody, type Note } from "../types";
import type { PitchFrame } from "../pitch/tracker";

/**
 * Turns raw tracked pitch frames into a clean, playable melody:
 * median smoothing, semitone snapping with hysteresis, note initiation /
 * termination, rest insertion and loudness-based dynamics.
 */

export interface SegmentationOptions {
  /** Minimum plausible hum pitch, Hz. */
  minFrequency?: number;
  maxFrequency?: number;
  /** Notes shorter than this are discarded, seconds. */
  minNoteLength?: number;
  /** Unvoiced gaps at least this long become rests, seconds. */
  minRestLength?: number;
  /** Minimum YIN confidence for a frame to count as voiced. */
  minConfidence?: number;
}

const DEFAULTS = {
  minFrequency: 70,
  maxFrequency: 900,
  minNoteLength: 0.09,
  minRestLength: 0.16,
  minConfidence: 0.55,
};

export interface SegmentResult {
  melody: Melody;
  /** finalized note count (rests excluded) */
  noteCount: number;
  warning: string | null;
}

/**
 * Segment a tracked melody into notes and rests.
 *
 * The algorithm keeps natural hummed timing: note boundaries are placed where
 * the *median-smoothed* continuous pitch changes semitone, so vibrato and
 * portamento do not shred notes, and short voicing dropouts are bridged.
 */
export function segmentMelody(frames: PitchFrame[], options: SegmentationOptions = {}): SegmentResult {
  const {
    minFrequency,
    maxFrequency,
    minNoteLength,
    minRestLength,
    minConfidence,
  } = { ...DEFAULTS, ...options };

  const voicedMask = frames.map(
    (f) =>
      f.voiced &&
      f.confidence >= minConfidence &&
      f.frequency >= minFrequency &&
      f.frequency <= maxFrequency,
  );

  // If effectively nothing was voiced, report an empty melody so the UI can
  // ask the user to hum louder / closer to the mic.
  const voicedCount = voicedMask.filter(Boolean).length;
  if (voicedCount < 3) {
    return {
      melody: { notes: [], duration: frames.length ? frames[frames.length - 1].time : 0 },
      noteCount: 0,
      warning: "no-voiced-audio",
    };
  }

  // --- 1. Median smoothing of continuous MIDI pitch within voiced stretches.
  const midiS = new Array<number>(frames.length).fill(NaN);
  const win = 5; // 5 frames = ~100 ms at 20 ms hop
  for (let i = 0; i < frames.length; i++) {
    if (!voicedMask[i]) continue;
    const vals: number[] = [];
    for (let j = Math.max(0, i - win); j <= Math.min(frames.length - 1, i + win); j++) {
      if (voicedMask[j]) vals.push(frames[j].midi);
    }
    midiS[i] = median(vals);
  }

  // --- 2. Walk frames, building runs of stable semitone pitch.
  interface Run {
    pitch: number; // snapped semitone (integer MIDI)
    startFrame: number;
    endFrame: number; // inclusive
    midis: number[]; // continuous pitch values, for dynamics/position
    rms: number[]; // normalized RMS per frame
  }
  const runs: Run[] = [];
  let current: Run | null = null;
  let unvoicedRun = 0;

  for (let i = 0; i < frames.length; i++) {
    if (!voicedMask[i] || isNaN(midiS[i])) {
      unvoicedRun++;
      // A long silent stretch closes the current note.
      if (current && unvoicedRun * frameTime(frames) >= minRestLength) {
        closeRun();
      }
      continue;
    }
    unvoicedRun = 0;

    const semitone = Math.round(midiS[i]);
    if (!current) {
      current = { pitch: semitone, startFrame: i, endFrame: i, midis: [midiS[i]], rms: [frames[i].rms] };
      continue;
    }

    const drift = midiS[i] - current.pitch;
    if (Math.abs(drift) <= 0.5) {
      // Still inside the current note's semitone band: extend it.
      current.endFrame = i;
      current.midis.push(midiS[i]);
      current.rms.push(frames[i].rms);
    } else {
      // Pitch left the band. If a majority of the last few frames agrees with
      // the new semitone, this is a real note change; otherwise keep extending
      // (hysteresis avoids flicker on the boundary).
      const lookahead = Math.min(3, frames.length - 1 - i);
      let agree = 0;
      for (let k = 1; k <= lookahead; k++) {
        if (voicedMask[i + k] && !isNaN(midiS[i + k]) && Math.round(midiS[i + k]) === semitone) {
          agree++;
        }
      }
      if (lookahead === 0 || agree * 2 > lookahead) {
        closeRun();
        current = { pitch: semitone, startFrame: i, endFrame: i, midis: [midiS[i]], rms: [frames[i].rms] };
      } else {
        current.endFrame = i;
        current.midis.push(midiS[i]);
        current.rms.push(frames[i].rms);
      }
    }
  }
  closeRun();

  function closeRun() {
    if (!current) return;
    runs.push(current);
    current = null;
  }

  function frameTime(f: PitchFrame[]): number {
    return f.length > 1 ? f[1].time - f[0].time : 0.02;
  }

  const ft = frameTime(frames);

  // --- 3. Build notes from runs. Compute note times from frame centers.
  const notes: Note[] = [];
  const maxRmsOfFrames = Math.max(...frames.map((f) => f.rms), 1e-6);
  for (const run of runs) {
    let start = frames[run.startFrame].time - ft / 2;
    const noteEnd = frames[run.endFrame].time + ft / 2;
    const duration = noteEnd - start;
    if (duration < minNoteLength) continue; // discard blips / consonants

    // Dynamics from the note's mean RMS relative to the take's peak.
    const meanRms = run.rms.reduce((a, b) => a + b, 0) / run.rms.length;
    const rel = clamp(Math.pow(meanRms / maxRmsOfFrames, 0.75), 0, 1);
    const velocity = Math.round(clamp(26 + 96 * rel, 1, 127));

    if (notes.length > 0) {
      const prev = notes[notes.length - 1];
      const gap = start - (prev.start + prev.duration);
      if (gap < -ft / 2) start = prev.start + prev.duration; // overlap guard
      if (gap < minRestLength && prev.pitch === run.pitch) {
        // Same pitch after a dropout: legato, merge into a continuous hold.
        prev.duration = noteEnd - prev.start;
        continue;
      }
      if (gap < minRestLength && notes[notes.length - 1].pitch !== run.pitch) {
        // Different pitch, tiny gap: tie the gap into the previous note's
        // release so the melody flows (natural for humming).
        prev.duration = start - prev.start;
      }
    }
    notes.push({ pitch: run.pitch, start, duration, velocity });
  }

  const inferredEnd = notes.length
    ? notes[notes.length - 1].start + notes[notes.length - 1].duration
    : 0;
  const lastFrameTime = frames.length ? frames[frames.length - 1].time : 0;
  return {
    melody: { notes, duration: Math.max(inferredEnd, lastFrameTime + ft) },
    noteCount: notes.length,
    warning: notes.length === 0 ? "no-notes-detected" : null,
  };
}
