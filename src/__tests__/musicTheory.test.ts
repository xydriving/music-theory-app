import { describe, expect, it } from 'vitest';
import {
  evaluatePitchMatch,
  freqToMidiFloat,
  midiToFreq,
  midiToJianpu,
  midiToNoteName,
  midiToVexKey,
  transposeForVoice,
} from '../lib/musicTheory';

describe('musicTheory core calculations', () => {
  it('converts MIDI and frequencies accurately around A4=440Hz and male C3', () => {
    expect(midiToFreq(69)).toBeCloseTo(440, 3);
    expect(midiToFreq(60)).toBeCloseTo(261.6256, 3);
    expect(midiToFreq(48)).toBeCloseTo(130.8128, 3);
    expect(freqToMidiFloat(440)).toBeCloseTo(69, 4);
    expect(midiToNoteName(60)).toBe('C4');
    expect(midiToNoteName(70, true)).toBe('Bb4');
  });

  it('computes movable-Do Jianpu across keys and octaves', () => {
    // C major: E4 -> 3 (mi)
    const e4 = midiToJianpu(64, 60);
    expect(e4.display).toBe('3');
    expect(e4.solfege).toBe('mi');
    expect(e4.octaveDots).toBe(0);

    // G major (tonic G4=67): F#4 (66) is lower-octave leading tone 7 (si)
    const fSharp = midiToJianpu(66, 67);
    expect(fSharp.display).toBe('7');
    expect(fSharp.solfege).toBe('si');
    expect(fSharp.octaveDots).toBe(-1);

    // High C5 in C major has +1 octave dot
    expect(midiToJianpu(72, 60).octaveDots).toBe(1);
  });

  it('generates valid VexFlow keys with accidentals', () => {
    expect(midiToVexKey(66, false)).toEqual({ key: 'f#/4', accidental: '#' });
    expect(midiToVexKey(70, true)).toEqual({ key: 'bb/4', accidental: 'b' });
    expect(midiToVexKey(60)).toEqual({ key: 'c/4', accidental: undefined });
  });

  it('transposes treble melodies down one octave for male voice default', () => {
    expect(transposeForVoice(60, 'male')).toBe(48); // C4 -> C3
    expect(transposeForVoice(60, 'female')).toBe(60);
  });

  it('evaluates pitch accuracy with cents and optional octave equivalence', () => {
    const exactC3 = evaluatePitchMatch(midiToFreq(48), 48, 30, false);
    expect(exactC3.matched).toBe(true);
    expect(exactC3.centsError).toBe(0);

    // Singing C4 against C3 target passes when octave equivalence is enabled
    const octaveUp = evaluatePitchMatch(midiToFreq(60), 48, 30, true);
    expect(octaveUp.matched).toBe(true);

    // Singing ~45 cents sharp fails ±30c tolerance and reports sharp
    const sharpFreq = midiToFreq(48.45);
    const sharpRes = evaluatePitchMatch(sharpFreq, 48, 30, true);
    expect(sharpRes.matched).toBe(false);
    expect(sharpRes.direction).toBe('sharp');
  });
});
