export type VoiceRange = 'male' | 'female' | 'auto';
export type NotationMode = 'dual' | 'staff' | 'jianpu';
export type StageId = 1 | 2 | 3 | 4 | 5;
export type TabId = 'today' | 'ear' | 'sight' | 'piano' | 'settings';

export interface UserSettings {
  startDate: string; // YYYY-MM-DD, defaults to tomorrow (2026-12-14) or install day
  dailyGoalMinutes: 10 | 15 | 20 | 30;
  voiceRange: VoiceRange;
  notationMode: NotationMode;
  eveningReminderTime: string; // HH:mm, default 19:00
  eveningReminderEnabled: boolean;
  morningReminderTime: string; // HH:mm, default 08:30
  morningReminderEnabled: boolean;
  selectedStage: StageId;
  autoStageByDate: boolean;
  pianoShowLabels: boolean;
  showOctaveTolerance: boolean;
}

export interface DailyLog {
  date: string; // YYYY-MM-DD
  completedTaskIds: string[];
  minutes: number;
  earCorrect: number;
  earTotal: number;
  sightPassed: number;
  isRestDay?: boolean;
  updatedAt: number;
}

export interface MistakeStat {
  key: string;
  label: string;
  category: 'degree' | 'interval' | 'triad' | 'seventh';
  correct: number;
  wrong: number;
  lastSeen: number;
}

export interface ExternalPracticeLog {
  id: string;
  date: string; // YYYY-MM-DD
  toolName: string;
  minutes: number;
  accuracy?: number;
  note: string;
  createdAt: number;
}

export interface SongAnchor {
  id: string;
  concept: string;
  category: 'interval' | 'chord' | 'progression';
  songTitle: string;
  tip: string;
  sampleMidis: number[];
  isCustom?: boolean;
}

export interface ExternalToolLink {
  id: string;
  name: string;
  url: string;
  description: string;
  stageHint: string;
  isCustom?: boolean;
}

export interface AppProgressData {
  version: number;
  updatedAt: number;
  settings: UserSettings;
  dailyLogs: Record<string, DailyLog>;
  mistakeStats: Record<string, MistakeStat>;
  externalLogs: ExternalPracticeLog[];
  customAnchors: SongAnchor[];
  customTools: ExternalToolLink[];
  masteredCardIds: string[];
  passedMelodyIds: string[];
}

export interface GistSyncConfig {
  token: string;
  gistId: string;
  autoSync: boolean;
  lastSyncedAt: number | null;
}

export interface MelodyNote {
  midi: number; // Canonical pitch around C4 (60) - C5 (72)
  beats: number; // 1 = quarter, 2 = half, 0.5 = eighth, 1.5 = dotted quarter, 4 = whole
  rest?: boolean;
}

export interface SightMelody {
  id: string;
  stage: StageId;
  title: string;
  subtitle: string;
  keyName: string; // e.g. 'C', 'G', 'F', 'Am'
  tonicMidi: number; // e.g. 60 for C4
  timeSignature: '2/4' | '3/4' | '4/4' | '6/8';
  clef: 'treble' | 'bass';
  bpm: number;
  notes: MelodyNote[];
  tip: string;
}

export interface TheoryCard {
  id: string;
  stage: StageId;
  title: string;
  tag: string;
  summary: string;
  pianoTip: string;
  demoType: 'scale' | 'interval' | 'chord' | 'progression' | 'melody';
  demoMidis: number[];
  demoSequence?: number[][];
  tonicMidi?: number;
  clef?: 'treble' | 'bass' | 'grand';
}

export interface StageDefinition {
  id: StageId;
  name: string;
  shortTitle: string;
  durationDays: number;
  startDay: number; // 1-based inclusive
  endDay: number;
  goal: string;
  theoryTopics: string[];
  earTopics: string[];
  milestone: string;
  morningTask: {
    id: string;
    title: string;
    minutes: number;
    detail: string;
    targetTab: TabId;
  };
  eveningTasks: Array<{
    id: string;
    title: string;
    minutes: number;
    detail: string;
    targetTab: TabId;
  }>;
}
