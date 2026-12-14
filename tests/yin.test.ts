import { describe, expect, it } from "vitest";
import { yin } from "@/core/pitch/yin";
import { trackPitch } from "@/core/pitch/tracker";

const SR = 16000;

function sine(freq: number, seconds: number, amplitude = 0.8, sr = SR): Float32Array {
  const out = new Float32Array(Math.floor(seconds * sr));
  for (let i = 0; i < out.length; i++) {
    out[i] = amplitude * Math.sin((2 * Math.PI * freq * i) / sr);
  }
  return out;
}

describe("YIN pitch detection", () => {
  it.each([
    [110, "A2"],
    [196, "G3"],
    [261.63, "C4"],
    [440, "A4"],
    [880, "A5"],
  ])("detects a pure %fHz tone (%s)", (freq) => {
    // One frame at 16 kHz: 1024 samples covers ~4 periods of the highest tone.
    const frame = sine(freq, 1024 / SR).slice(0, 1024);
    const result = yin(frame, { sampleRate: SR, minFrequency: 70, maxFrequency: 900 });
    expect(result.frequency).toBeGreaterThan(freq * 0.97);
    expect(result.frequency).toBeLessThan(freq * 1.03);
    expect(result.confidence).toBeGreaterThan(0.9);
  });

  it("detects a tone with realistic harmonics (hum-like)", () => {
    // A humming voice is dominated by the fundamental with harmonics rising.
    const frame = new Float32Array(1024);
    for (let i = 0; i < frame.length; i++) {
      const t = i / SR;
      frame[i] =
        0.9 * Math.sin(2 * Math.PI * 220 * t) +
        0.25 * Math.sin(2 * Math.PI * 440 * t) +
        0.12 * Math.sin(2 * Math.PI * 660 * t);
    }
    const result = yin(frame, { sampleRate: SR });
    expect(result.frequency).toBeGreaterThan(200);
    expect(result.frequency).toBeLessThan(235);
  });

  it("reports near-zero confidence for white noise", () => {
    const frame = new Float32Array(1024);
    let seed = 42;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed / 2147483647) * 2 - 1;
    };
    for (let i = 0; i < frame.length; i++) frame[i] = rand() * 0.5;
    const result = yin(frame, { sampleRate: SR });
    expect(result.confidence).toBeLessThan(0.6);
  });

  it("finds no pitch in digital silence", () => {
    const frame = new Float32Array(1024);
    const result = yin(frame, { sampleRate: SR });
    expect(result.frequency).toBe(0);
  });

  it("tracks a frequency glide smoothly", () => {
    const glide = new Float32Array(SR); // 1 s glide 200 -> 400 Hz
    for (let i = 0; i < glide.length; i++) {
      const freq = 200 + (200 * i) / glide.length;
      glide[i] = 0.7 * Math.sin((2 * Math.PI * freq * i) / SR);
    }
    const frames = trackPitch(glide, { sampleRate: SR });
    const voiced = frames.filter((f) => f.voiced);
    expect(voiced.length).toBeGreaterThan(30);
    const first = voiced[0];
    const last = voiced[voiced.length - 1];
    expect(first.frequency).toBeGreaterThan(170);
    expect(last.frequency).toBeGreaterThan(360);
  });
});
