import { describe, expect, it } from 'vitest';
import { Accidental, Dot, Formatter, GhostNote, Stave, StaveNote, Voice } from 'vexflow';
import { SIGHT_MELODIES, THEORY_CARDS } from '../data/curriculum';
import { midiToVexKey } from '../lib/musicTheory';
import {
  GRAND_STAFF_SPLIT_MIDI,
  assignNoteToStaff,
  beatsToVexDuration,
  computeExpandedViewBox,
  computeStaffLayout,
  estimateNoteRelY,
  formatJianpuOctaveDots,
  type SingleStaffClef,
  type StaffClef,
} from '../lib/staffLayout';
import type { MelodyNote } from '../types';

function noteY(staveY: number, midi: number, clef: SingleStaffClef): number {
  return staveY + estimateNoteRelY(midi, clef);
}

function buildAndCheckVexFlowBounds(
  notes: MelodyNote[],
  clef: StaffClef,
  options: { compact?: boolean; preferFlat?: boolean; timeSignature?: string } = {}
): { layoutHeight: number; minY: number; maxY: number } {
  const { compact = false, preferFlat = false, timeSignature } = options;
  const layout = computeStaffLayout(notes, clef, {
    compact,
    preferFlat,
    hasTimeSignature: Boolean(timeSignature),
  });

  const renderedNotes: StaveNote[] = [];

  if (clef === 'grand') {
    expect(layout.bottomStaveY).not.toBeNull();
    const trebleStave = new Stave(layout.staveX, layout.topStaveY, layout.staveWidth).addClef('treble');
    const bassStave = new Stave(layout.staveX, layout.bottomStaveY!, layout.staveWidth).addClef('bass');
    if (timeSignature) {
      trebleStave.addTimeSignature(timeSignature);
      bassStave.addTimeSignature(timeSignature);
    }
    const startX = Math.max(trebleStave.getNoteStartX(), bassStave.getNoteStartX());
    trebleStave.setNoteStartX(startX);
    bassStave.setNoteStartX(startX);

    const trebleTickables: Array<StaveNote | GhostNote> = [];
    const bassTickables: Array<StaveNote | GhostNote> = [];

    for (const n of notes) {
      const { duration, dotted } = beatsToVexDuration(n.beats);
      const vexDuration = dotted ? `${duration}d` : duration;
      if (n.rest) {
        const tr = new StaveNote({ clef: 'treble', keys: ['b/4'], duration: `${vexDuration}r` });
        const br = new StaveNote({ clef: 'bass', keys: ['d/3'], duration: `${vexDuration}r` });
        if (dotted) {
          Dot.buildAndAttach([tr], { all: true });
          Dot.buildAndAttach([br], { all: true });
        }
        trebleTickables.push(tr);
        bassTickables.push(br);
        continue;
      }
      const { key, accidental } = midiToVexKey(n.midi, preferFlat);
      const target = assignNoteToStaff(n.midi, 'grand');
      const sn = new StaveNote({ clef: target, keys: [key], duration: vexDuration, auto_stem: true });
      if (accidental) sn.addModifier(new Accidental(accidental), 0);
      if (dotted) Dot.buildAndAttach([sn], { all: true });

      if (target === 'treble') {
        trebleTickables.push(sn);
        bassTickables.push(new GhostNote({ duration: vexDuration }));
      } else {
        trebleTickables.push(new GhostNote({ duration: vexDuration }));
        bassTickables.push(sn);
      }
      renderedNotes.push(sn);
    }

    const trebleVoice = new Voice({ num_beats: 4, beat_value: 4 })
      .setStrict(false)
      .setStave(trebleStave)
      .addTickables(trebleTickables)
      .preFormat();
    const bassVoice = new Voice({ num_beats: 4, beat_value: 4 })
      .setStrict(false)
      .setStave(bassStave)
      .addTickables(bassTickables)
      .preFormat();

    const formatWidth = Math.max(
      140,
      Math.min(trebleStave.getNoteEndX(), bassStave.getNoteEndX()) - startX - 18
    );
    new Formatter()
      .joinVoices([trebleVoice])
      .joinVoices([bassVoice])
      .format([trebleVoice, bassVoice], formatWidth);
  } else {
    const stave = new Stave(layout.staveX, layout.topStaveY, layout.staveWidth).addClef(clef);
    if (timeSignature) stave.addTimeSignature(timeSignature);

    const vexNotes = notes.map((n) => {
      const { duration, dotted } = beatsToVexDuration(n.beats);
      const vexDuration = dotted ? `${duration}d` : duration;
      if (n.rest) {
        const restNote = new StaveNote({
          clef,
          keys: [clef === 'bass' ? 'd/3' : 'b/4'],
          duration: `${vexDuration}r`,
        });
        if (dotted) Dot.buildAndAttach([restNote], { all: true });
        return restNote;
      }
      const { key, accidental } = midiToVexKey(n.midi, preferFlat);
      const sn = new StaveNote({ clef, keys: [key], duration: vexDuration, auto_stem: true });
      if (accidental) sn.addModifier(new Accidental(accidental), 0);
      if (dotted) Dot.buildAndAttach([sn], { all: true });
      renderedNotes.push(sn);
      return sn;
    });

    const voice = new Voice({ num_beats: 4, beat_value: 4 })
      .setStrict(false)
      .setStave(stave)
      .addTickables(vexNotes)
      .preFormat();
    const formatWidth = Math.max(140, stave.getNoteEndX() - stave.getNoteStartX() - 18);
    new Formatter().joinVoices([voice]).format([voice], formatWidth);
  }

  let minY = Infinity;
  let maxY = -Infinity;
  for (const sn of renderedNotes) {
    const headY = sn.getYs()[0];
    minY = Math.min(minY, headY - 10);
    maxY = Math.max(maxY, headY + 10);
    if (sn.hasStem()) {
      const { topY, baseY } = sn.getStemExtents();
      minY = Math.min(minY, Math.min(topY, baseY));
      maxY = Math.max(maxY, Math.max(topY, baseY));
    }
  }

  return { layoutHeight: layout.height, minY, maxY };
}

describe('staffLayout grand staff & full-range vertical fitting', () => {
  it('splits notes around middle C (MIDI 60) on a grand staff and preserves single clefs', () => {
    expect(GRAND_STAFF_SPLIT_MIDI).toBe(60);
    expect(assignNoteToStaff(36, 'grand')).toBe('bass'); // C2
    expect(assignNoteToStaff(59, 'grand')).toBe('bass'); // B3
    expect(assignNoteToStaff(60, 'grand')).toBe('treble'); // C4
    expect(assignNoteToStaff(96, 'grand')).toBe('treble'); // C7

    // Single-clef modes (used by SightSingingPage) must keep their explicit clef
    expect(assignNoteToStaff(48, 'treble')).toBe('treble');
    expect(assignNoteToStaff(72, 'bass')).toBe('bass');
  });

  it('keeps extreme low (A0/C2) and extreme high (C7/C8) notes inside grand-staff bounds', () => {
    const notes: MelodyNote[] = [
      { midi: 21, beats: 1 }, // A0 (lowest 88-key MIDI note)
      { midi: 36, beats: 1 }, // C2 (PianoKeyboard lowest octave)
      { midi: 48, beats: 1 }, // C3
      { midi: 60, beats: 1 }, // C4
      { midi: 96, beats: 1 }, // C7 (PianoKeyboard highest octave)
      { midi: 108, beats: 1 }, // C8 (highest 88-key MIDI note)
    ];

    const layout = computeStaffLayout(notes, 'grand', { compact: true });
    expect(layout.bottomStaveY).not.toBeNull();

    const c8Y = noteY(layout.topStaveY, 108, 'treble');
    const c7Y = noteY(layout.topStaveY, 96, 'treble');
    const c2Y = noteY(layout.bottomStaveY!, 36, 'bass');
    const a0Y = noteY(layout.bottomStaveY!, 21, 'bass');

    expect(c8Y).toBeGreaterThanOrEqual(20);
    expect(c7Y).toBeGreaterThan(c8Y);
    expect(c2Y).toBeLessThan(layout.height - 20);
    expect(a0Y).toBeLessThan(layout.height - 20);
  });

  it('keeps mixed theory-card notes (C3–C5 and B3/C4 boundary) separated without overlap', () => {
    const middleCCard: MelodyNote[] = [48, 53, 59, 60, 67, 72].map((midi) => ({
      midi,
      beats: 1,
    }));
    const layout = computeStaffLayout(middleCCard, 'grand', { compact: true });
    expect(layout.bottomStaveY).not.toBeNull();

    const c4Y = noteY(layout.topStaveY, 60, 'treble');
    const b3Y = noteY(layout.bottomStaveY!, 59, 'bass');
    expect(b3Y - c4Y).toBeGreaterThanOrEqual(36);
  });

  it('expands single-clef layout for high or low ledger lines while preserving standard sight-singing size', () => {
    const standardTreble: MelodyNote[] = [60, 64, 67, 72].map((midi) => ({ midi, beats: 1 }));
    const standardLayout = computeStaffLayout(standardTreble, 'treble', {
      compact: false,
      hasTimeSignature: true,
    });
    expect(standardLayout.bottomStaveY).toBeNull();
    expect(standardLayout.height).toBeGreaterThanOrEqual(130);
    expect(standardLayout.height).toBeLessThanOrEqual(140);
    expect(standardLayout.topStaveY).toBe(14);

    const highTreble: MelodyNote[] = [{ midi: 96, beats: 1 }]; // C7
    const highLayout = computeStaffLayout(highTreble, 'treble', { compact: false });
    expect(highLayout.topStaveY).toBeGreaterThan(standardLayout.topStaveY);
    expect(noteY(highLayout.topStaveY, 96, 'treble')).toBeGreaterThanOrEqual(20);

    const lowBass: MelodyNote[] = [{ midi: 36, beats: 1 }]; // C2
    const lowLayout = computeStaffLayout(lowBass, 'bass', { compact: false });
    expect(lowLayout.height).toBeGreaterThan(130);
    expect(noteY(lowLayout.topStaveY, 36, 'bass')).toBeLessThan(lowLayout.height - 20);
  });

  it('formats all TheoryCards, SightMelodies, and extreme C2–C7 / A0–C8 ranges in VexFlow without vertical clipping', () => {
    // Extreme piano & MIDI ranges in grand staff (treble-only, bass-only, mixed + rests)
    const rangeCases: MelodyNote[][] = [
      [36, 40, 43, 48, 53, 59].map((midi) => ({ midi, beats: 1 })), // bass-only C2–B3
      [60, 66, 72, 84, 91, 96].map((midi) => ({ midi, beats: 0.5 })), // treble-only C4–C7
      [
        { midi: 21, beats: 1 },
        { midi: 36, beats: 1.5 },
        { midi: 60, beats: 1, rest: true },
        { midi: 60, beats: 2 },
        { midi: 96, beats: 3 },
        { midi: 108, beats: 4 },
      ],
    ];

    for (const notes of rangeCases) {
      const { layoutHeight, minY, maxY } = buildAndCheckVexFlowBounds(notes, 'grand', {
        compact: true,
      });
      expect(minY).toBeGreaterThan(0);
      expect(maxY).toBeLessThan(layoutHeight);
    }

    // Every PianoLab TheoryCard (including mixed left-hand bass + right-hand treble chords)
    for (const card of THEORY_CARDS) {
      const sequences = card.demoSequence ?? [card.demoMidis];
      for (const seq of sequences) {
        const notes = seq.map((midi) => ({ midi, beats: 1 }));
        const { layoutHeight, minY, maxY } = buildAndCheckVexFlowBounds(notes, 'grand', {
          compact: true,
        });
        expect(minY).toBeGreaterThan(0);
        expect(maxY).toBeLessThan(layoutHeight);
      }
    }

    // Every SightSinging melody in its single clef (treble or bass)
    for (const melody of SIGHT_MELODIES) {
      const preferFlat = melody.keyName.includes('F') || melody.keyName.includes('b');
      const { layoutHeight, minY, maxY } = buildAndCheckVexFlowBounds(melody.notes, melody.clef, {
        compact: false,
        preferFlat,
        timeSignature: melody.timeSignature,
      });
      expect(minY).toBeGreaterThan(0);
      expect(maxY).toBeLessThan(layoutHeight);
    }
  });

  it('expands SVG viewBox whenever rendered getBBox overflows top, bottom, or left edges', () => {
    const expanded = computeExpandedViewBox(
      400,
      204,
      { x: -4, y: -12, width: 410, height: 230 },
      8,
      10
    );
    expect(expanded.x).toBe(-12);
    expect(expanded.y).toBe(-22);
    expect(expanded.x + expanded.width).toBeGreaterThanOrEqual(-4 + 410 + 8);
    expect(expanded.y + expanded.height).toBeGreaterThanOrEqual(-12 + 230 + 10);

    // Falls back safely when bbox is unavailable (e.g. non-browser test env)
    expect(computeExpandedViewBox(400, 204, null)).toEqual({
      x: 0,
      y: 0,
      width: 400,
      height: 204,
    });
  });

  it('distinguishes Jianpu octave dots across C2–C7 (up to 4 dots for 88-key range)', () => {
    expect(formatJianpuOctaveDots(0)).toEqual({ upper: '', lower: '' });
    expect(formatJianpuOctaveDots(1)).toEqual({ upper: '•', lower: '' });
    expect(formatJianpuOctaveDots(2)).toEqual({ upper: '••', lower: '' });
    expect(formatJianpuOctaveDots(3)).toEqual({ upper: '•••', lower: '' }); // C7 relative to C4
    expect(formatJianpuOctaveDots(4)).toEqual({ upper: '••••', lower: '' }); // C8 relative to C4
    expect(formatJianpuOctaveDots(6)).toEqual({ upper: '••••', lower: '' }); // capped
    expect(formatJianpuOctaveDots(-2)).toEqual({ upper: '', lower: '••' }); // C2 relative to C4
    expect(formatJianpuOctaveDots(-3)).toEqual({ upper: '', lower: '•••' }); // C1 relative to C4
  });
});
