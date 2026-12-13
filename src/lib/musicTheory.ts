import type { VoiceRange } from '../types';

const NOTE_NAMES_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const NOTE_NAMES_FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

const SOLFEGE_BY_SEMITONE: Record<number, { num: string; accidental: '' | '#' | 'b'; solfege: string }> = {
  0: { num: '1', accidental: '', solfege: 'do' },
  1: { num: '1', accidental: '#', solfege: 'di' },
  2: { num: '2', accidental: '', solfege: 're' },
  3: { num: '3', accidental: 'b', solfege: 'me' },
  4: { num: '3', accidental: '', solfege: 'mi' },
  5: { num: '4', accidental: '', solfege: 'fa' },
  6: { num: '4', accidental: '#', solfege: 'fi' },
  7: { num: '5', accidental: '', solfege: 'sol' },
  8: { num: '6', accidental: 'b', solfege: 'le' },
  9: { num: '6', accidental: '', solfege: 'la' },
  10: { num: '7', accidental: 'b', solfege: 'te' },
  11: { num: '7', accidental: '', solfege: 'si' },
};

export interface JianpuInfo {
  num: string;
  accidental: '' | '#' | 'b';
  octaveDots: number; // +1 means dot above, -1 means dot below, 0 means middle octave
  solfege: string;
  display: string;
}

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function freqToMidiFloat(freq: number): number {
  if (freq <= 0) return 0;
  return 69 + 12 * Math.log2(freq / 440);
}

export function midiToNoteName(midi: number, preferFlat = false): string {
  const rounded = Math.round(midi);
  const pc = ((rounded % 12) + 12) % 12;
  const octave = Math.floor(rounded / 12) - 1;
  const names = preferFlat ? NOTE_NAMES_FLAT : NOTE_NAMES_SHARP;
  return `${names[pc]}${octave}`;
}

export function isBlackKey(midi: number): boolean {
  const pc = ((midi % 12) + 12) % 12;
  return pc === 1 || pc === 3 || pc === 6 || pc === 8 || pc === 10;
}

export function midiToVexKey(midi: number, preferFlat = false): { key: string; accidental?: '#' | 'b' } {
  const rounded = Math.round(midi);
  const pc = ((rounded % 12) + 12) % 12;
  const octave = Math.floor(rounded / 12) - 1;
  const names = preferFlat ? NOTE_NAMES_FLAT : NOTE_NAMES_SHARP;
  const raw = names[pc];
  const letter = raw[0].toLowerCase();
  const accidental = raw.length > 1 ? (raw[1] as '#' | 'b') : undefined;
  return {
    key: `${letter}${accidental ?? ''}/${octave}`,
    accidental,
  };
}

export function midiToJianpu(midi: number, tonicMidi = 60): JianpuInfo {
  const diff = Math.round(midi) - Math.round(tonicMidi);
  const octaveDots = Math.floor(diff / 12);
  const semitone = ((diff % 12) + 12) % 12;
  const base = SOLFEGE_BY_SEMITONE[semitone];
  const display = `${base.accidental}${base.num}`;
  return {
    num: base.num,
    accidental: base.accidental,
    octaveDots,
    solfege: base.solfege,
    display,
  };
}

/**
 * Transpose a canonical melody pitch (around C4-C5) to comfortable singing pitch.
 * Male voice defaults to 1 octave down (C3-C4, MIDI 48-60).
 */
export function transposeForVoice(midi: number, voiceRange: VoiceRange): number {
  if (voiceRange === 'male') return midi - 12;
  return midi;
}

export interface PitchMatchResult {
  matched: boolean;
  centsError: number; // positive = sharp, negative = flat
  detectedNote: string;
  direction: 'flat' | 'sharp' | 'in-tune';
}

export function evaluatePitchMatch(
  detectedFreq: number,
  targetMidi: number,
  toleranceCents = 30,
  allowOctaveEquivalence = true
): PitchMatchResult {
  const detectedMidi = freqToMidiFloat(detectedFreq);
  const detectedNote = midiToNoteName(detectedMidi);

  let diffSemitones = detectedMidi - targetMidi;
  if (allowOctaveEquivalence) {
    // Wrap difference into [-6, +6] semitones so singing an octave off still matches the pitch class
    diffSemitones = ((((diffSemitones + 6) % 12) + 12) % 12) - 6;
  }
  const centsError = Math.round(diffSemitones * 100);
  const matched = Math.abs(centsError) <= toleranceCents;
  const direction = matched ? 'in-tune' : centsError < 0 ? 'flat' : 'sharp';
  return { matched, centsError, detectedNote, direction };
}

export interface IntervalDef {
  semitones: number;
  name: string;
  shortName: string;
  stage: 1 | 2 | 3;
  character: string;
  anchorSong: string;
}

export const INTERVAL_DEFS: IntervalDef[] = [
  { semitones: 1, name: '小二度', shortName: 'm2', stage: 2, character: '紧张、半音贴近', anchorSong: '《大白鲨》主题 / 3-4、7-1' },
  { semitones: 2, name: '大二度', shortName: 'M2', stage: 1, character: '自然级进、明亮', anchorSong: '《生日快乐》开头 5-5-6' },
  { semitones: 3, name: '小三度', shortName: 'm3', stage: 2, character: '柔和、微忧伤', anchorSong: '《致爱丽丝》或 6-1' },
  { semitones: 4, name: '大三度', shortName: 'M3', stage: 1, character: '阳光、温暖开阔', anchorSong: '《义勇军进行曲》/ 1-3' },
  { semitones: 5, name: '纯四度', shortName: 'P4', stage: 1, character: '庄重、推进感', anchorSong: '《婚礼进行曲》开头 5-1' },
  { semitones: 6, name: '增四/减五度', shortName: 'TT', stage: 3, character: '悬疑、三全音张力', anchorSong: '《辛普森一家》开头' },
  { semitones: 7, name: '纯五度', shortName: 'P5', stage: 1, character: '空灵、极度稳固', anchorSong: '《小星星》1-1-5-5' },
  { semitones: 8, name: '小六度', shortName: 'm6', stage: 3, character: '深情、略带叹息', anchorSong: '《爱的罗曼史》/ 3-1(高)' },
  { semitones: 9, name: '大六度', shortName: 'M6', stage: 2, character: '抒情、舒展浪漫', anchorSong: '《我的太阳》/ 5-3(高)' },
  { semitones: 10, name: '小七度', shortName: 'm7', stage: 3, character: '爵士感、柔和悬停', anchorSong: '《Somewhere》开头' },
  { semitones: 11, name: '大七度', shortName: 'M7', stage: 3, character: '梦幻、尖锐倾向主音', anchorSong: '《Take On Me》副歌跳进' },
  { semitones: 12, name: '纯八度', shortName: 'P8', stage: 1, character: '融合、高一层的共鸣', anchorSong: '《Over the Rainbow》1-1(高)' },
];

export interface ChordTypeDef {
  id: string;
  name: string;
  symbol: string;
  category: 'triad' | 'seventh';
  intervals: number[];
  stage: 3 | 4;
  color: string;
}

export const CHORD_TYPES: ChordTypeDef[] = [
  { id: 'major', name: '大三和弦', symbol: 'Maj', category: 'triad', intervals: [0, 4, 7], stage: 3, color: '明亮、开朗、稳定' },
  { id: 'minor', name: '小三和弦', symbol: 'm', category: 'triad', intervals: [0, 3, 7], stage: 3, color: '柔和、抒情、偏暗' },
  { id: 'dim', name: '减三和弦', symbol: 'dim', category: 'triad', intervals: [0, 3, 6], stage: 3, color: '紧张、收缩、迫切想解决' },
  { id: 'aug', name: '增三和弦', symbol: 'aug', category: 'triad', intervals: [0, 4, 8], stage: 3, color: '奇幻、漂浮、神秘' },
  { id: 'dom7', name: '属七和弦', symbol: '7', category: 'seventh', intervals: [0, 4, 7, 10], stage: 4, color: '强烈属功能张力，渴望回到主和弦' },
  { id: 'maj7', name: '大七和弦', symbol: 'Maj7', category: 'seventh', intervals: [0, 4, 7, 11], stage: 4, color: '清新、都市、温柔梦幻' },
  { id: 'min7', name: '小七和弦', symbol: 'm7', category: 'seventh', intervals: [0, 3, 7, 10], stage: 4, color: '丝滑、复古、流行/R&B 常用' },
  { id: 'm7b5', name: '半减七和弦', symbol: 'm7b5', category: 'seventh', intervals: [0, 3, 6, 10], stage: 4, color: '细腻忧郁，小调 ii 级常用' },
];

export const MAJOR_SCALE_SEMITONES = [0, 2, 4, 5, 7, 9, 11];
export const NATURAL_MINOR_SEMITONES = [0, 2, 3, 5, 7, 8, 10];

export const SCALE_DEGREES = [
  { degree: 1, semitone: 0, jianpu: '1', solfege: 'do', name: '主音 (I)', feel: '最稳定的“家”' },
  { degree: 2, semitone: 2, jianpu: '2', solfege: 're', name: '上主音 (II)', feel: '微向前推，常回 1 或去 3' },
  { degree: 3, semitone: 4, jianpu: '3', solfege: 'mi', name: '中音 (III)', feel: '决定大调明亮色彩' },
  { degree: 4, semitone: 5, jianpu: '4', solfege: 'fa', name: '下属音 (IV)', feel: '柔和倾向，常下行回 3' },
  { degree: 5, semitone: 7, jianpu: '5', solfege: 'sol', name: '属音 (V)', feel: '强有力的支撑音' },
  { degree: 6, semitone: 9, jianpu: '6', solfege: 'la', name: '下中音 (VI)', feel: '关系小调主音，抒情色彩' },
  { degree: 7, semitone: 11, jianpu: '7', solfege: 'si', name: '导音 (VII)', feel: '强烈渴望上行解决到高音 1' },
];

export interface CircleKeyInfo {
  major: string;
  minor: string;
  accidentals: string;
  tonicMidi: number;
  preferFlat: boolean;
  scaleMidis: number[];
}

export const CIRCLE_OF_FIFTHS: CircleKeyInfo[] = [
  { major: 'C 大调', minor: 'a 小调', accidentals: '无升降号', tonicMidi: 60, preferFlat: false, scaleMidis: [60, 62, 64, 65, 67, 69, 71, 72] },
  { major: 'G 大调', minor: 'e 小调', accidentals: '1 升 (#F)', tonicMidi: 67, preferFlat: false, scaleMidis: [55, 57, 59, 60, 62, 64, 66, 67] },
  { major: 'D 大调', minor: 'b 小调', accidentals: '2 升 (#F #C)', tonicMidi: 62, preferFlat: false, scaleMidis: [62, 64, 66, 67, 69, 71, 73, 74] },
  { major: 'A 大调', minor: '#f 小调', accidentals: '3 升 (#F #C #G)', tonicMidi: 57, preferFlat: false, scaleMidis: [57, 59, 61, 62, 64, 66, 68, 69] },
  { major: 'E 大调', minor: '#c 小调', accidentals: '4 升', tonicMidi: 64, preferFlat: false, scaleMidis: [64, 66, 68, 69, 71, 73, 75, 76] },
  { major: 'F 大调', minor: 'd 小调', accidentals: '1 降 (bB)', tonicMidi: 65, preferFlat: true, scaleMidis: [53, 55, 57, 58, 60, 62, 64, 65] },
  { major: 'bB 大调', minor: 'g 小调', accidentals: '2 降 (bB bE)', tonicMidi: 58, preferFlat: true, scaleMidis: [58, 60, 62, 63, 65, 67, 69, 70] },
  { major: 'bE 大调', minor: 'c 小调', accidentals: '3 降 (bB bE bA)', tonicMidi: 63, preferFlat: true, scaleMidis: [63, 65, 67, 68, 70, 72, 74, 75] },
];

export const COMMON_PROGRESSIONS = [
  {
    id: 'I-V-vi-IV',
    name: 'I - V - vi - IV (流行万能进行)',
    roman: ['I (C)', 'V (G)', 'vi (Am)', 'IV (F)'],
    chords: [
      [48, 60, 64, 67],
      [43, 59, 62, 67],
      [45, 60, 64, 69],
      [41, 60, 65, 69],
    ],
    feel: '阳光、大气，华语与欧美流行副歌高频出现',
  },
  {
    id: 'I-vi-IV-V',
    name: 'I - vi - IV - V (复古抒情进行)',
    roman: ['I (C)', 'vi (Am)', 'IV (F)', 'V (G)'],
    chords: [
      [48, 60, 64, 67],
      [45, 60, 64, 69],
      [41, 60, 65, 69],
      [43, 59, 62, 67],
    ],
    feel: '温暖怀旧、推进自然',
  },
  {
    id: 'IV-V-iii-vi',
    name: 'IV - V - iii - vi (华语抒情 4536)',
    roman: ['IV (F)', 'V (G)', 'iii (Em)', 'vi (Am)'],
    chords: [
      [41, 60, 65, 69],
      [43, 59, 62, 67],
      [40, 59, 64, 67],
      [45, 60, 64, 69],
    ],
    feel: '细腻深情，极常见于中文流行副歌',
  },
  {
    id: 'ii-V-I',
    name: 'ii7 - V7 - Imaj7 (爵士/现代终止)',
    roman: ['ii7 (Dm7)', 'V7 (G7)', 'Imaj7 (Cmaj7)'],
    chords: [
      [50, 60, 65, 69],
      [43, 59, 65, 67],
      [48, 60, 64, 71],
    ],
    feel: '丝滑高级的属解决进行',
  },
];
