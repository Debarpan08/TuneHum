/**
 * Linear-interpolation resampling for mono buffers, plus the fixed
 * down-conversion used before pitch analysis (44.1/48 kHz -> 16 kHz).
 */

export function resampleLinear(
  input: Float32Array,
  inputRate: number,
  outputRate: number,
): Float32Array {
  if (inputRate === outputRate || input.length === 0) return input;
  const ratio = inputRate / outputRate;
  const outputLength = Math.max(1, Math.floor(input.length / ratio));
  const output = new Float32Array(outputLength);
  for (let i = 0; i < outputLength; i++) {
    const pos = i * ratio;
    const i0 = Math.floor(pos);
    const t = pos - i0;
    const s0 = input[i0];
    const s1 = i0 + 1 < input.length ? input[i0 + 1] : s0;
    output[i] = s0 + (s1 - s0) * t;
  }
  return output;
}

export const ANALYSIS_RATE = 16000;
