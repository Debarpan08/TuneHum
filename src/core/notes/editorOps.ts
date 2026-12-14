import { clamp, type Melody, type Note } from "../types";

/**
 * Pure edit operations backing the piano-roll editor. The UI applies one op
 * per gesture and renders the resulting melody; undo is a snapshot stack.
 * Note identity across edits uses the note's array index combined with start
 * time + pitch, which is stable for the small melodies this app handles.
 */

export interface NoteHit {
  /** Index into melody.notes. */
  index: number;
  /** "body" = move, "start-edge"/"end-edge" = resize. */
  zone: "body" | "start-edge" | "end-edge";
}

/** Which note (if any) is under a given time/pitch point. */
export function hitTest(
  melody: Melody,
  time: number,
  pitch: number,
  tolerance = 0.5,
): NoteHit | null {
  for (let i = melody.notes.length - 1; i >= 0; i--) {
    const n = melody.notes[i];
    if (Math.abs(n.pitch - pitch) > tolerance - 0.5 + 0.5) continue; // same semitone row
    const edge = Math.min(0.08, n.duration * 0.35);
    if (time < n.start - edge || time > n.start + n.duration + edge) continue;
    if (time < n.start + edge) return { index: i, zone: "start-edge" };
    if (time > n.start + n.duration - edge) return { index: i, zone: "end-edge" };
    return { index: i, zone: "body" };
  }
  return null;
}

function recomputeDuration(melody: Melody): Melody {
  let end = 0;
  for (const n of melody.notes) end = Math.max(end, n.start + n.duration);
  let lastTime = end;
  for (const n of melody.notes) lastTime = Math.max(lastTime, n.start + n.duration);
  return { notes: melody.notes, duration: Math.max(end, lastTime, 1) };
}

/** Move a note in time and/or pitch. Time is snapped already by the UI. */
export function moveNote(
  melody: Melody,
  index: number,
  newStart: number,
  newPitch: number,
): Melody {
  const notes = melody.notes.slice();
  const n = notes[index];
  if (!n) return melody;
  notes[index] = {
    ...n,
    start: Math.max(0, newStart),
    pitch: clamp(Math.round(newPitch), 21, 108),
  };
  return recomputeDuration({ notes, duration: melody.duration });
}

/** Resize a note by moving its start or end edge. Min length 40 ms. */
export function resizeNote(
  melody: Melody,
  index: number,
  edge: "start-edge" | "end-edge",
  newTime: number,
): Melody {
  const notes = melody.notes.slice();
  const n = notes[index];
  if (!n) return melody;
  const MIN_LEN = 0.04;
  if (edge === "start-edge") {
    const start = Math.min(Math.max(0, newTime), n.start + n.duration - MIN_LEN);
    const duration = n.start + n.duration - start;
    notes[index] = { ...n, start, duration: Math.max(MIN_LEN, duration) };
  } else {
    const duration = Math.max(MIN_LEN, newTime - n.start);
    notes[index] = { ...n, duration };
  }
  return recomputeDuration({ notes, duration: melody.duration });
}

export function deleteNote(melody: Melody, index: number): Melody {
  const notes = melody.notes.slice();
  notes.splice(index, 1);
  return recomputeDuration({ notes, duration: melody.duration });
}

/** Insert a clicked note; existing notes on the same pitch lane are trimmed. */
export function addNote(
  melody: Melody,
  note: Pick<Note, "start" | "pitch">,
  duration = 0.25,
  velocity = 80,
): Melody {
  const aStart = note.start;
  const aEnd = note.start + duration;
  const notes: Note[] = [];
  for (const n of melody.notes) {
    if (n.pitch !== note.pitch) {
      notes.push(n);
      continue;
    }
    // Emit the exposed left and right portions of the existing note.
    const leftEnd = Math.min(n.start + n.duration, aStart);
    const rightStart = Math.max(n.start, aEnd);
    if (n.start + 1e-4 < leftEnd) {
      notes.push({ ...n, duration: leftEnd - n.start });
    }
    if (rightStart + 1e-4 < n.start + n.duration) {
      notes.push({ ...n, start: rightStart, duration: n.start + n.duration - rightStart });
    }
  }
  notes.push({ ...note, duration, velocity });
  notes.sort((a, b) => a.start - b.start || a.pitch - b.pitch);
  return recomputeDuration({ notes, duration: melody.duration });
}
