/**
 * Pure YIN fundamental-frequency estimator (de Cheveigné & Kawahara 2002).
 * Framework-independent and synchronous so it can run inside a Web Worker.
 */

export interface YinResult {
  /** Estimated fundamental in Hz, or 0 when unvoiced / below range. */
  frequency: number;
  /** YIN aperiodicity confidence in 0..1 (1 = clean periodic signal). */
  confidence: number;
}

export interface YinOptions {
  sampleRate: number;
  /** Aperiodicity threshold; typical 0.10–0.15. */
  threshold?: number;
  /** Lowest frequency to search for, Hz. */
  minFrequency?: number;
  /** Highest frequency to search for, Hz. */
  maxFrequency?: number;
}

/**
 * Estimate the fundamental frequency of one frame using YIN.
 *
 * The frame must be at least twice the period of the highest expected
 * frequency; with `frameSize = 1024` at 16 kHz the search covers down to
 * ~31 Hz and up to the configured max frequency.
 */
export function yin(frame: Float32Array, options: YinOptions): YinResult {
  const threshold = options.threshold ?? 0.12;
  const minFrequency = options.minFrequency ?? 70;
  const maxFrequency = options.maxFrequency ?? 900;

  const n = frame.length;
  const half = n >> 1;
  if (half < 8) return { frequency: 0, confidence: 0 };

  const sampleRate = options.sampleRate;
  const minTau = Math.max(2, Math.floor(sampleRate / maxFrequency));
  const maxTau = Math.min(half - 1, Math.ceil(sampleRate / minFrequency));
  if (maxTau <= minTau) return { frequency: 0, confidence: 0 };

  // --- Step 1/2: squared difference function over integration window `half`.
  const diff = new Float64Array(maxTau + 1);
  for (let tau = minTau; tau <= maxTau; tau++) {
    let sum = 0;
    for (let j = 0; j < half; j++) {
      const delta = frame[j] - frame[j + tau];
      sum += delta * delta;
    }
    diff[tau] = sum;
  }

  // --- Step 3: cumulative mean normalized difference.
  // Running normalization with tau = minTau as the first candidate keeps the
  // CMND definition exact while skipping taus below the search range.
  const cmnd = new Float64Array(maxTau + 1);
  let runningSum = 0;
  for (let tau = minTau; tau <= maxTau; tau++) {
    runningSum += diff[tau];
    cmnd[tau] = runningSum > 0 ? (diff[tau] * (tau - minTau + 1)) / runningSum : 1;
  }

  // --- Step 4: absolute threshold, then descend into the local minimum.
  let tauEstimate = -1;
  for (let tau = minTau; tau <= maxTau; tau++) {
    if (cmnd[tau] < threshold) {
      while (tau + 1 <= maxTau && cmnd[tau + 1] < cmnd[tau]) tau++;
      tauEstimate = tau;
      break;
    }
  }
  if (tauEstimate < 0) {
    // Voiced-ish fallback: use the best (deepest) local minimum in range so
    // the caller can still apply a stricter confidence cut later.
    let best = minTau;
    for (let tau = minTau; tau <= maxTau; tau++) {
      if (cmnd[tau] < cmnd[best]) best = tau;
    }
    if (cmnd[best] >= 0.9) return { frequency: 0, confidence: 0 };
    tauEstimate = best;
  }

  // --- Step 5: parabolic interpolation around the chosen dip.
  const t0 = Math.max(minTau, tauEstimate - 1);
  const t2 = Math.min(maxTau, tauEstimate + 1);
  let betterTau = tauEstimate;
  if (t2 > t0) {
    const s0 = cmnd[t0];
    const s1 = cmnd[tauEstimate];
    const s2 = cmnd[t2];
    const denom = 2 * (2 * s1 - s2 - s0);
    if (denom !== 0) {
      betterTau = tauEstimate + (s2 - s0) / denom;
    }
  }

  const frequency = sampleRate / betterTau;
  const confidence = Math.max(0, Math.min(1, 1 - cmnd[tauEstimate]));
  if (!isFinite(frequency) || frequency <= 0) {
    return { frequency: 0, confidence: 0 };
  }
  return { frequency, confidence };
}
