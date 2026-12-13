/**
 * YIN fundamental frequency estimator (de Cheveigné & Kawahara, 2002)
 * Handles male & female vocal fundamentals cleanly without octave-doubling artifacts.
 */
export interface DetectedPitch {
  frequency: number;
  clarity: number; // 0..1 higher is cleaner
  rms: number;
}

export function detectPitchYIN(
  buffer: Float32Array,
  sampleRate: number,
  options?: {
    minFreq?: number;
    maxFreq?: number;
    threshold?: number;
    minRms?: number;
  }
): DetectedPitch | null {
  const minFreq = options?.minFreq ?? 70; // ~C#2 (well below comfortable male C3=130.8Hz)
  const maxFreq = options?.maxFreq ?? 1050; // ~C6
  const threshold = options?.threshold ?? 0.16;
  const minRms = options?.minRms ?? 0.012;

  // 1. Compute RMS energy to reject background silence
  let sumSq = 0;
  for (let i = 0; i < buffer.length; i++) {
    sumSq += buffer[i] * buffer[i];
  }
  const rms = Math.sqrt(sumSq / buffer.length);
  if (rms < minRms) return null;

  const halfLen = Math.floor(buffer.length / 2);
  const minTau = Math.max(2, Math.floor(sampleRate / maxFreq));
  const maxTau = Math.min(halfLen - 1, Math.ceil(sampleRate / minFreq));
  if (maxTau <= minTau) return null;

  // 2. Difference function d(tau)
  const diff = new Float32Array(maxTau + 1);
  for (let tau = 1; tau <= maxTau; tau++) {
    let sum = 0;
    for (let i = 0; i < halfLen; i++) {
      const delta = buffer[i] - buffer[i + tau];
      sum += delta * delta;
    }
    diff[tau] = sum;
  }

  // 3. Cumulative mean normalized difference function (CMNDF)
  const cmndf = new Float32Array(maxTau + 1);
  cmndf[0] = 1;
  let runningSum = 0;
  for (let tau = 1; tau <= maxTau; tau++) {
    runningSum += diff[tau];
    cmndf[tau] = runningSum > 0 ? (diff[tau] * tau) / runningSum : 1;
  }

  // 4. Absolute threshold search: pick first local minimum below threshold
  let tauEstimate = -1;
  for (let tau = minTau; tau <= maxTau; tau++) {
    if (cmndf[tau] < threshold) {
      while (tau + 1 <= maxTau && cmndf[tau + 1] < cmndf[tau]) {
        tau++;
      }
      tauEstimate = tau;
      break;
    }
  }

  if (tauEstimate === -1) {
    // Fallback: global minimum if still reasonably periodic
    let bestTau = minTau;
    let bestVal = cmndf[minTau];
    for (let tau = minTau + 1; tau <= maxTau; tau++) {
      if (cmndf[tau] < bestVal) {
        bestVal = cmndf[tau];
        bestTau = tau;
      }
    }
    if (bestVal > 0.28) return null;
    tauEstimate = bestTau;
  }

  // 5. Parabolic interpolation around tauEstimate for sub-sample precision
  let betterTau = tauEstimate;
  if (tauEstimate > 1 && tauEstimate < maxTau) {
    const s0 = cmndf[tauEstimate - 1];
    const s1 = cmndf[tauEstimate];
    const s2 = cmndf[tauEstimate + 1];
    const denom = 2 * (2 * s1 - s2 - s0);
    if (Math.abs(denom) > 1e-8) {
      betterTau = tauEstimate + (s2 - s0) / denom;
    }
  }

  const frequency = sampleRate / betterTau;
  if (frequency < minFreq || frequency > maxFreq || !Number.isFinite(frequency)) {
    return null;
  }

  const clarity = Math.max(0, Math.min(1, 1 - cmndf[tauEstimate]));
  return { frequency, clarity, rms };
}

/**
 * Rolling median smoother to prevent jumpy pitch readings on live UI meters.
 */
export class PitchSmoother {
  private window: number[] = [];
  private readonly size: number;

  constructor(size = 5) {
    this.size = size;
  }

  public push(freq: number): number {
    this.window.push(freq);
    if (this.window.length > this.size) {
      this.window.shift();
    }
    const sorted = [...this.window].sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)];
  }

  public reset(): void {
    this.window = [];
  }
}
