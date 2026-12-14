import { describe, expect, it } from "vitest";
import { encodeWav } from "@/core/audio/wav";
import { resampleLinear } from "@/core/audio/resample";
import { scaleTempo, transposeToInstrumentRange } from "@/core/notes/melody";
import { addNote, deleteNote, hitTest, moveNote, resizeNote } from "@/core/notes/editorOps";
import { newProjectId } from "@/core/storage/projectStore";

function stubBuffer(channels: Float32Array[], sampleRate: number) {
  const c = channels;
  return {
    sampleRate,
    numberOfChannels: channels.length,
    length: c[0].length,
    getChannelData(channel: number): Float32Array {
      return c[channel];
    },
  };
}

describe("WAV export", () => {
  it("writes a valid 16-bit PCM RIFF header", () => {
    const data = new Float32Array(8).fill(0.5);
    const bytes = encodeWav(stubBuffer([data], 44100));
    expect(bytes.length).toBe(44 + 8 * 2);
    const header = new TextDecoder().decode(bytes.slice(0, 4));
    expect(header).toBe("RIFF");
    const wave = new TextDecoder().decode(bytes.slice(8, 12));
    expect(wave).toBe("WAVE");
    const dataTag = new TextDecoder().decode(bytes.slice(36, 40));
    expect(dataTag).toBe("data");
    const view = new DataView(bytes.buffer);
    expect(view.getUint16(20, true)).toBe(1); // PCM
    expect(view.getUint16(22, true)).toBe(1); // mono
    expect(view.getUint32(24, true)).toBe(44100);
    expect(view.getUint16(34, true)).toBe(16); // bits
    expect(view.getUint32(28, true)).toBe(44100 * 1 * 2); // byte rate
  });

  it("quantizes samples into the 16-bit range", () => {
    const show = new Float32Array([1.0, 0, -1.0, 0.5]);
    const bytes = encodeWav(stubBuffer([show], 8000));
    const view = new DataView(bytes.buffer);
    expect(view.getInt16(44, true)).toBe(32767); // +1.0 clamps to max
    expect(view.getInt16(46, true)).toBe(0);
    expect(view.getInt16(48, true)).toBe(-32768); // -1.0 clamps to min
    expect(view.getInt16(50, true)).toBeGreaterThan(16000);
  });

  it("interleaves stereo channels", () => {
    const l = new Float32Array([1, 0]);
    const r = new Float32Array([0, 0]);
    const bytes = encodeWav(stubBuffer([l, r], 8000));
    const view = new DataView(bytes.buffer);
    const chCount = view.getUint16(22, true);
    expect(chCount).toBe(2);
    // frame 0: L then R
    expect(view.getInt16(44, true)).toBe(32767);
    expect(view.getInt16(46, true)).toBe(0);
    expect(view.getInt16(48, true)).toBe(0); // frame 1 L
    expect(view.getInt16(50, true)).toBe(0); // frame 1 R
  });
});

describe("resampling", () => {
  it("downscales length by the rate ratio", () => {
    const input = new Float32Array(48000);
    const out = resampleLinear(input, 48000, 16000);
    expect(out.length).toBe(input.length / 3);
  });

  it("keeps a 220 Hz sine at 220 Hz after 4x downsampling", () => {
    const sr = 48000;
    const input = new Float32Array(sr); // exactly 1 s at 48 kHz
    for (let i = 0; i < input.length; i++) input[i] = Math.sin((2 * Math.PI * 220 * i) / sr);
    const out = resampleLinear(input, sr, sr / 4);
    const outRate = sr / 4;
    const seconds = out.length / outRate;
    const crossings = out.reduce((acc, v, i) => acc + (i > 0 && out[i - 1] * v < 0 ? 1 : 0), 0);
    const detectedHz = crossings / 2 / seconds; // two crossings per cycle
    expect(Math.abs(detectedHz - 220)).toBeLessThan(5);
  });
});

describe("melody transforms", () => {
  it("scales timing and duration", () => {
    const melody = {
      notes: [{ pitch: 60, start: 0.2, duration: 0.5, velocity: 90 }],
      duration: 1,
    };
    const slower = scaleTempo(melody, 2);
    expect(slower.notes[0].start).toBeCloseTo(0.4);
    expect(slower.notes[0].duration).toBeCloseTo(1.0);
    expect(slower.duration).toBeCloseTo(2);
  });

  it("transposes into instrument range by whole octaves", () => {
    const lowHum = {
      // A2 hum: below the flute's C4 floor, two octaves below its sweet spot.
      notes: [{ pitch: 45, start: 0, duration: 0.5, velocity: 80 }],
      duration: 1,
    };
    const flute = transposeToInstrumentRange(lowHum, "flute"); // flute min C4=60
    expect(flute.notes[0].pitch).toBe(69); // 45 + 24 fits 60..96 exactly
    // A2 sits inside the guitar range directly, so no shift is applied.
    const guitar = transposeToInstrumentRange(lowHum, "guitar");
    expect(guitar.notes[0].pitch).toBe(45);
  });

  it("clamps when the melody spans beyond the instrument range", () => {
    const wide = {
      notes: [
        { pitch: 36, start: 0, duration: 0.3, velocity: 80 }, // C2
        { pitch: 88, start: 0.4, duration: 0.3, velocity: 80 }, // E6
      ],
      duration: 1,
    };
    const result = transposeToInstrumentRange(wide, "guitar"); // guitar 40..76
    expect(result.notes[0].pitch).toBe(40);
    expect(result.notes[1].pitch).toBe(76);
  });
});

describe("piano-roll edit ops", () => {
  const melody = {
    notes: [{ pitch: 64, start: 0.5, duration: 1.0, velocity: 80 }],
    duration: 2,
  };

  it("hit tests note body and misses other lanes", () => {
    const body = hitTest(melody, 0.8, 64);
    expect(body?.zone).toBe("body");
    const none = hitTest(melody, 0.9, 70);
    expect(none).toBeNull();
  });

  it("moves a note in time and pitch", () => {
    const moved = moveNote(melody, 0, 0.9, 67);
    expect(moved.notes[0].start).toBe(0.9);
    expect(moved.notes[0].pitch).toBe(67);
  });

  it("resizes from both edges", () => {
    const later = resizeNote(melody, 0, "end-edge", 2.0);
    expect(later.notes[0].duration).toBeCloseTo(1.5);
    const earlier = resizeNote(melody, 0, "start-edge", 0.2);
    expect(earlier.notes[0].start).toBeCloseTo(0.2);
    expect(earlier.notes[0].duration).toBeCloseTo(1.3);
  });

  it("deletes and re-indexes", () => {
    const next = deleteNote(melody, 0);
    expect(next.notes).toHaveLength(0);
  });

  it("adds a note and trims same-pitch overlap", () => {
    const withNew = addNote(melody, { start: 1.0, pitch: 64 }, 0.5, 90);
    // original note 0.5..1.5 loses its covered 1.0..1.5 half;
    // the new note occupies 1.0..1.5
    expect(withNew.notes.length).toBe(2);
    const onSameLane = withNew.notes.filter((n) => n.pitch === 64);
    expect(onSameLane.length).toBe(2);
    const inserted = onSameLane.find((n) => n.start === 1.0);
    expect(inserted?.duration).toBeCloseTo(0.5);
  });

  it("generates unique project ids", () => {
    const a = newProjectId();
    const b = newProjectId();
    expect(a).not.toBe(b);
  });
});
