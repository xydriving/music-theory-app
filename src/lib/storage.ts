import type { AppProgressData, GistSyncConfig, UserSettings } from '../types';
import { getDefaultStartDate } from './schedule';

const PROGRESS_STORAGE_KEY = 'solfegelab_progress_v1';
const SYNC_STORAGE_KEY = 'solfegelab_gist_config_v1';

export function createDefaultSettings(): UserSettings {
  return {
    startDate: getDefaultStartDate(),
    dailyGoalMinutes: 15,
    voiceRange: 'male',
    notationMode: 'dual',
    eveningReminderTime: '19:00',
    eveningReminderEnabled: true,
    morningReminderTime: '08:30',
    morningReminderEnabled: false,
    selectedStage: 1,
    autoStageByDate: true,
    pianoShowLabels: true,
    showOctaveTolerance: true,
  };
}

export function createInitialProgressData(): AppProgressData {
  return {
    version: 1,
    updatedAt: Date.now(),
    settings: createDefaultSettings(),
    dailyLogs: {},
    mistakeStats: {},
    externalLogs: [],
    customAnchors: [],
    customTools: [],
    masteredCardIds: [],
    passedMelodyIds: [],
  };
}

export function loadProgressData(): AppProgressData {
  try {
    const raw = localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return createInitialProgressData();
    const parsed = JSON.parse(raw) as Partial<AppProgressData>;
    const defaults = createInitialProgressData();
    return {
      ...defaults,
      ...parsed,
      settings: {
        ...defaults.settings,
        ...(parsed.settings || {}),
      },
      dailyLogs: parsed.dailyLogs || {},
      mistakeStats: parsed.mistakeStats || {},
      externalLogs: parsed.externalLogs || [],
      customAnchors: parsed.customAnchors || [],
      customTools: parsed.customTools || [],
      masteredCardIds: parsed.masteredCardIds || [],
      passedMelodyIds: parsed.passedMelodyIds || [],
    };
  } catch {
    return createInitialProgressData();
  }
}

export function saveProgressData(data: AppProgressData): void {
  try {
    localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore quota errors cleanly
  }
}

export function loadSyncConfig(): GistSyncConfig {
  try {
    const raw = localStorage.getItem(SYNC_STORAGE_KEY);
    if (!raw) {
      return { token: '', gistId: '', autoSync: true, lastSyncedAt: null };
    }
    const parsed = JSON.parse(raw) as Partial<GistSyncConfig>;
    return {
      token: parsed.token ?? '',
      gistId: parsed.gistId ?? '',
      autoSync: parsed.autoSync ?? true,
      lastSyncedAt: parsed.lastSyncedAt ?? null,
    };
  } catch {
    return { token: '', gistId: '', autoSync: true, lastSyncedAt: null };
  }
}

export function saveSyncConfig(config: GistSyncConfig): void {
  try {
    localStorage.setItem(SYNC_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore
  }
}

export function exportProgressJson(data: AppProgressData): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `乐理轻练-进度备份-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(link.href);
}
