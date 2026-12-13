import { describe, expect, it } from 'vitest';
import { PitchSmoother, detectPitchYIN } from '../lib/pitchDetector';

function synthesizeVocalWave(fundamentalHz: number, sampleRate: number, length: number): Float32Array {
  const buf = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;
    // Realistic male voice spectrum: strong 2nd harmonic + fundamental + 3rd harmonic
    buf[i] =
      0.45 * Math.sin(2 * Math.PI * fundamentalHz * t) +
      0.55 * Math.sin(2 * Math.PI * fundamentalHz * 2 * t) +
      0.2 * Math.sin(2 * Math.PI * fundamentalHz * 3 * t);
  }
  return buf;
}

describe('YIN pitch detector for male & female singing', () => {
  const sr = 44100;

  it('accurately detects male C3 (130.81 Hz) without octave-doubling error', () => {
    const buf = synthesizeVocalWave(130.8128, sr, 2048);
    const res = detectPitchYIN(buf, sr);
    expect(res).not.toBeNull();
    expect(res!.frequency).toBeCloseTo(130.8128, 0);
    expect(res!.clarity).toBeGreaterThan(0.85);
  });

  it('accurately detects G3 (196 Hz) and C4 (261.63 Hz)', () => {
    const g3 = detectPitchYIN(synthesizeVocalWave(196, sr, 2048), sr);
    expect(g3).not.toBeNull();
    expect(Math.abs(g3!.frequency - 196)).toBeLessThan(1.5);

    const c4 = detectPitchYIN(synthesizeVocalWave(261.6256, sr, 2048), sr);
    expect(c4).not.toBeNull();
    expect(Math.abs(c4!.frequency - 261.6256)).toBeLessThan(1.5);
  });

  it('rejects silence cleanly', () => {
    const silence = new Float32Array(2048);
    expect(detectPitchYIN(silence, sr)).toBeNull();
  });

  it('smooths single-frame pitch glitches via median filter', () => {
    const smoother = new PitchSmoother(5);
    smoother.push(130.8);
    smoother.push(131.0);
    smoother.push(262.0); // outlier
    smoother.push(130.7);
    const val = smoother.push(130.9);
    expect(val).toBeCloseTo(130.9, 1);
  });
});
