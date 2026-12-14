import { describe, expect, it } from "vitest";
import { segmentMelody } from "@/core/notes/segmentation";
import type { PitchFrame } from "@/core/pitch/tracker";

function frameAt(
  i: number,
  opts: { midi?: number; confidence?: number; rms?: number; hop?: number },
): PitchFrame {
  const hop = opts.hop ?? 0.02;
  const voiced = opts.midi !== undefined;
  return {
    time: i * hop,
    frequency: voiced ? 440 * Math.pow(2, ((opts.midi as number) - 69) / 12) : 0,
    midi: voiced ? (opts.midi as number) : NaN,
    confidence: voiced ? (opts.confidence ?? 0.9) : 0,
    rms: opts.rms ?? 0.5,
    voiced,
  };
}

function fq(f: Float32Array | number[]): number {
  return f.length;
}
void fq;

describe("note segmentation", () => {
  it("splits two clearly separated notes into two notes", () => {
    // 25 frames A4 (0.5 s), 15 frames silence (0.3 s), 30 frames C5 (0.6 s).
    const frames: PitchFrame[] = [];
    for (let i = 0; i < 25; i++) frames.push(frameAt(i, { midi: 69 }));
    for (let i = 25; i < 40; i++) frames.push(frameAt(i, {}));
    for (let i = 40; i < 70; i++) frames.push(frameAt(i, { midi: 72 }));

    const { melody, noteCount, warning } = segmentMelody(frames);
    expect(warning).toBeNull();
    expect(noteCount).toBe(2);
    expect(melody.notes[0].pitch).toBe(69);
    expect(melody.notes[1].pitch).toBe(72);
    // Durations roughly match the input spans.
    expect(melody.notes[0].duration).toBeGreaterThan(0.4);
    expect(melody.notes[0].duration).toBeLessThan(0.65);
    expect(melody.notes[1].duration).toBeGreaterThan(0.5);
  });

  it("bridges short voicing dropouts inside a note (legato)", () => {
    // A4 crossed by two silent frames only — must remain one note.
    const frames: PitchFrame[] = [];
    for (let i = 0; i < 20; i++) frames.push(frameAt(i, { midi: 69 }));
    frames.push(frameAt(20, {}));
    frames.push(frameAt(21, {}));
    for (let i = 22; i < 40; i++) frames.push(frameAt(i, { midi: 69 }));

    const { melody, noteCount } = segmentMelody(frames, { minRestLength: 0.16 });
    expect(noteCount).toBe(1);
    expect(melody.notes[0].duration).toBeGreaterThan(0.75);
  });

  it("discards sub-90ms blips but keeps real short notes", () => {
    const frames: PitchFrame[] = [];
    // 2-frame blip (40 ms) dropped
    frames.push(frameAt(0, { midi: 69 }));
    frames.push(frameAt(1, { midi: 69 }));
    for (let i = 2; i < 30; i++) frames.push(frameAt(i, {}));
    // 8-frame note (160 ms) kept
    for (let i = 30; i < 38; i++) frames.push(frameAt(i, { midi: 72 }));
    for (let i = 38; i < 45; i++) frames.push(frameAt(i, {}));

    const { melody, noteCount } = segmentMelody(frames);
    expect(noteCount).toBe(1);
    expect(melody.notes[0].pitch).toBe(72);
  });

  it("hands back an empty melody with a warning when nothing is voiced", () => {
    const frames: PitchFrame[] = [];
    for (let i = 0; i < 40; i++) frames.push(frameAt(i, {}));
    const { melody, noteCount, warning } = segmentMelody(frames);
    expect(noteCount).toBe(0);
    expect(melody.notes).toHaveLength(0);
    expect(warning).toBe("no-voiced-audio");
  });

  it("derives dynamics: louder note gets higher velocity", () => {
    const frames: PitchFrame[] = [];
    for (let i = 0; i < 25; i++) frames.push(frameAt(i, { midi: 69, rms: 0.9 }));
    for (let i = 25; i < 45; i++) frames.push(frameAt(i, { rms: 0 }));
    for (let i = 45; i < 70; i++) frames.push(frameAt(i, { midi: 72, rms: 0.15, confidence: 0.7 }));
    // Peak RMS is 0.9 in this take.
    const { melody } = segmentMelody(frames, { minConfidence: 0.6 });
    expect(melody.notes.length).toBe(2);
    expect(melody.notes[0].velocity).toBeGreaterThan(melody.notes[1].velocity);
  });

  it("off-grid continuous pitch snaps to the nearest semitone", () => {
    // 69.4 for a whole note — inside the ±0.5 band of A4.
    const frames: PitchFrame[] = [];
    for (let i = 0; i < 25; i++) frames.push(frameAt(i, { midi: 69.4 }));
    const { melody } = segmentMelody(frames);
    expect(melody.notes).toHaveLength(1);
    expect(melody.notes[0].pitch).toBe(69);
    // correctly not snapping to 70
    expect(melody.notes[0].pitch).not.toBe(70);
  });
});
