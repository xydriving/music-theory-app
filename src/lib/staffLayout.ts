import type { MelodyNote } from '../types';
import { midiToVexKey } from './musicTheory';

export type SingleStaffClef = 'treble' | 'bass';
export type StaffClef = SingleStaffClef | 'grand';

/** Middle C (C4 = MIDI 60) and above render on treble staff; below renders on bass staff. */
export const GRAND_STAFF_SPLIT_MIDI = 60;

/** Supports up to 4 octave dots above/below tonic (covers full 88-key piano A0–C8 around C4). */
export const MAX_JIANPU_OCTAVE_DOTS = 4;

const DIATONIC_LETTER_INDEX: Record<string, number> = {
  c: 0,
  d: 1,
  e: 2,
  f: 3,
  g: 4,
  a: 5,
  b: 6,
};

const VEX_TOP_LINE_OFFSET = 40; // VexFlow default space_above_staff_ln (4) * line spacing (10)
const VEX_STEP_PX = 5; // Half a staff space per diatonic step
const NOTE_HEAD_AND_ACCIDENTAL_MARGIN = 18;
const STEM_AND_FLAG_LENGTH = 42;

const CLEF_METRICS: Record<
  SingleStaffClef,
  {
    topLineStep: number;
    middleLineStep: number;
    clefMinRelY: number;
    clefMaxRelY: number;
  }
> = {
  treble: {
    topLineStep: 38, // F5
    middleLineStep: 34, // B4
    clefMinRelY: 14,
    clefMaxRelY: 104,
  },
  bass: {
    topLineStep: 26, // A3
    middleLineStep: 22, // D3
    clefMinRelY: 34,
    clefMaxRelY: 88,
  },
};

export interface StaffVerticalExtents {
  minRelY: number;
  maxRelY: number;
}

export interface StaffLayout {
  clef: StaffClef;
  width: number;
  height: number;
  staveX: number;
  staveWidth: number;
  topStaveY: number;
  bottomStaveY: number | null;
}

export interface StaffLayoutOptions {
  compact?: boolean;
  preferFlat?: boolean;
  hasTimeSignature?: boolean;
}

export interface SvgBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function beatsToVexDuration(beats: number): { duration: string; dotted: boolean } {
  if (beats >= 4) return { duration: 'w', dotted: false };
  if (beats >= 3) return { duration: 'h', dotted: true };
  if (beats >= 2) return { duration: 'h', dotted: false };
  if (beats >= 1.5) return { duration: 'q', dotted: true };
  if (beats >= 1) return { duration: 'q', dotted: false };
  return { duration: '8', dotted: false };
}

export function assignNoteToStaff(midi: number, clef: StaffClef): SingleStaffClef {
  if (clef === 'grand') {
    return midi >= GRAND_STAFF_SPLIT_MIDI ? 'treble' : 'bass';
  }
  return clef;
}

export function midiToDiatonicStep(midi: number, preferFlat = false): number {
  const { key } = midiToVexKey(midi, preferFlat);
  const slashIndex = key.indexOf('/');
  const letter = key[0]?.toLowerCase() ?? 'c';
  const octave = Number(key.slice(slashIndex + 1));
  return octave * 7 + (DIATONIC_LETTER_INDEX[letter] ?? 0);
}

export function estimateNoteRelY(
  midi: number,
  clef: SingleStaffClef,
  preferFlat = false
): number {
  const metrics = CLEF_METRICS[clef];
  const step = midiToDiatonicStep(midi, preferFlat);
  return VEX_TOP_LINE_OFFSET + (metrics.topLineStep - step) * VEX_STEP_PX;
}

/**
 * Estimates vertical bounding extents relative to a VexFlow Stave's `y` coordinate,
 * accounting for clef glyphs, ledger lines, accidentals, and auto-directed stems.
 */
export function estimateSingleStaffExtents(
  notes: MelodyNote[],
  clef: SingleStaffClef,
  preferFlat = false
): StaffVerticalExtents {
  const metrics = CLEF_METRICS[clef];
  let minRelY = metrics.clefMinRelY;
  let maxRelY = metrics.clefMaxRelY;

  for (const note of notes) {
    if (note.rest) continue;
    const step = midiToDiatonicStep(note.midi, preferFlat);
    const noteRelY = estimateNoteRelY(note.midi, clef, preferFlat);
    const hasStem = note.beats < 4;

    if (!hasStem) {
      minRelY = Math.min(minRelY, noteRelY - NOTE_HEAD_AND_ACCIDENTAL_MARGIN);
      maxRelY = Math.max(maxRelY, noteRelY + NOTE_HEAD_AND_ACCIDENTAL_MARGIN);
      continue;
    }

    const stemDown = step >= metrics.middleLineStep;
    if (stemDown) {
      minRelY = Math.min(minRelY, noteRelY - NOTE_HEAD_AND_ACCIDENTAL_MARGIN);
      maxRelY = Math.max(maxRelY, noteRelY + STEM_AND_FLAG_LENGTH);
    } else {
      minRelY = Math.min(minRelY, noteRelY - STEM_AND_FLAG_LENGTH);
      maxRelY = Math.max(maxRelY, noteRelY + NOTE_HEAD_AND_ACCIDENTAL_MARGIN);
    }
  }

  return { minRelY, maxRelY };
}

export function computeStaffLayout(
  notes: MelodyNote[],
  clef: StaffClef,
  options: StaffLayoutOptions = {}
): StaffLayout {
  const { compact = false, preferFlat = false, hasTimeSignature = false } = options;

  const noteSpacing = compact ? 44 : 52;
  const extraHeader = (clef === 'grand' ? 18 : 0) + (hasTimeSignature ? 30 : 0);
  const width = Math.max(320, notes.length * noteSpacing + 92 + extraHeader);
  const staveX = clef === 'grand' ? 26 : 12;
  const staveWidth = width - staveX - 12;

  const padTop = compact ? 10 : 12;
  const padBottom = compact ? 10 : 12;

  if (clef !== 'grand') {
    const minTopStaveY = compact ? 8 : 14;
    const minHeight = compact ? 114 : 130;
    const extents = estimateSingleStaffExtents(notes, clef, preferFlat);
    const topStaveY = Math.max(minTopStaveY, Math.ceil(padTop - extents.minRelY));
    const height = Math.max(minHeight, Math.ceil(topStaveY + extents.maxRelY + padBottom));

    return {
      clef,
      width,
      height,
      staveX,
      staveWidth,
      topStaveY,
      bottomStaveY: null,
    };
  }

  const trebleNotes: MelodyNote[] = [];
  const bassNotes: MelodyNote[] = [];
  for (const note of notes) {
    if (note.rest) continue;
    if (assignNoteToStaff(note.midi, 'grand') === 'treble') {
      trebleNotes.push(note);
    } else {
      bassNotes.push(note);
    }
  }

  const trebleExt = estimateSingleStaffExtents(trebleNotes, 'treble', preferFlat);
  const bassExt = estimateSingleStaffExtents(bassNotes, 'bass', preferFlat);

  const minTopStaveY = compact ? 8 : 12;
  const minInterStaveOffset = compact ? 96 : 104;
  const minInnerClearance = 14;
  const minHeight = compact ? 204 : 220;

  const topStaveY = Math.max(minTopStaveY, Math.ceil(padTop - trebleExt.minRelY));
  const interStaveOffset = Math.max(
    minInterStaveOffset,
    Math.ceil(trebleExt.maxRelY - bassExt.minRelY + minInnerClearance)
  );
  const bottomStaveY = topStaveY + interStaveOffset;
  const height = Math.max(minHeight, Math.ceil(bottomStaveY + bassExt.maxRelY + padBottom));

  return {
    clef,
    width,
    height,
    staveX,
    staveWidth,
    topStaveY,
    bottomStaveY,
  };
}

/**
 * Expands the SVG viewBox only when rendered content exceeds the precomputed canvas bounds,
 * keeping steady dimensions for normal ranges while preventing clipping at any extreme pitch.
 */
export function computeExpandedViewBox(
  baseWidth: number,
  baseHeight: number,
  bbox: SvgBox | null,
  paddingX = 8,
  paddingY = 10
): SvgBox {
  if (
    !bbox ||
    !Number.isFinite(bbox.x) ||
    !Number.isFinite(bbox.y) ||
    !Number.isFinite(bbox.width) ||
    !Number.isFinite(bbox.height) ||
    bbox.width <= 0 ||
    bbox.height <= 0
  ) {
    return { x: 0, y: 0, width: baseWidth, height: baseHeight };
  }

  const minX = Math.min(0, Math.floor(bbox.x - paddingX));
  const minY = Math.min(0, Math.floor(bbox.y - paddingY));
  const maxX = Math.max(baseWidth, Math.ceil(bbox.x + bbox.width + paddingX));
  const maxY = Math.max(baseHeight, Math.ceil(bbox.y + bbox.height + paddingY));

  return {
    x: minX,
    y: minY,
    width: maxX - minX,
    height: maxY - minY,
  };
}

export function formatJianpuOctaveDots(octaveDots: number): { upper: string; lower: string } {
  if (octaveDots > 0) {
    return { upper: '•'.repeat(Math.min(MAX_JIANPU_OCTAVE_DOTS, octaveDots)), lower: '' };
  }
  if (octaveDots < 0) {
    return {
      upper: '',
      lower: '•'.repeat(Math.min(MAX_JIANPU_OCTAVE_DOTS, Math.abs(octaveDots))),
    };
  }
  return { upper: '', lower: '' };
}
