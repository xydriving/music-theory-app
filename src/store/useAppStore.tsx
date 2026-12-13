import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AppProgressData,
  DailyLog,
  ExternalPracticeLog,
  ExternalToolLink,
  GistSyncConfig,
  SongAnchor,
  StageId,
  TabId,
  UserSettings,
} from '../types';
import { formatLocalDate, getStudyDayInfo } from '../lib/schedule';
import { loadProgressData, loadSyncConfig, saveProgressData, saveSyncConfig } from '../lib/storage';
import { mergeProgressData, syncWithGitHubGist } from '../lib/gistSync';

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'error';

interface AppContextValue {
  data: AppProgressData;
  todayStr: string;
  activeStage: StageId;
  activeTab: TabId;
  setActiveTab: (tab: TabId) => void;
  syncConfig: GistSyncConfig;
  syncStatus: SyncStatus;
  syncError: string | null;
  toastMessage: string | null;
  showToast: (msg: string) => void;
  updateSettings: (partial: Partial<UserSettings>) => void;
  toggleTaskComplete: (taskId: string, estimatedMinutes: number) => void;
  recordEarAnswer: (
    key: string,
    label: string,
    category: 'degree' | 'interval' | 'triad' | 'seventh',
    correct: boolean
  ) => void;
  recordPracticeMinutes: (minutes: number, taskIdToComplete?: string) => void;
  recordSightPass: (melodyId: string, minutes?: number) => void;
  toggleCardMastered: (cardId: string) => void;
  toggleTodayRestDay: () => void;
  addExternalLog: (entry: Omit<ExternalPracticeLog, 'id' | 'createdAt'>) => void;
  deleteExternalLog: (id: string) => void;
  addCustomAnchor: (anchor: Omit<SongAnchor, 'id' | 'isCustom'>) => void;
  deleteCustomAnchor: (id: string) => void;
  addCustomTool: (tool: Omit<ExternalToolLink, 'id' | 'isCustom'>) => void;
  deleteCustomTool: (id: string) => void;
  importProgress: (incoming: AppProgressData, merge?: boolean) => void;
  updateSyncConfig: (partial: Partial<GistSyncConfig>) => void;
  triggerSyncNow: (overrideToken?: string, overrideGistId?: string) => Promise<boolean>;
}

const AppContext = createContext<AppContextValue | null>(null);

function getOrCreateTodayLog(logs: Record<string, DailyLog>, date: string): DailyLog {
  return (
    logs[date] || {
      date,
      completedTaskIds: [],
      minutes: 0,
      earCorrect: 0,
      earTotal: 0,
      sightPassed: 0,
      updatedAt: Date.now(),
    }
  );
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [data, setData] = useState<AppProgressData>(() => loadProgressData());
  const [syncConfig, setSyncConfig] = useState<GistSyncConfig>(() => loadSyncConfig());
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TabId>('today');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const todayStr = formatLocalDate();
  const dataRef = useRef(data);
  dataRef.current = data;
  const syncConfigRef = useRef(syncConfig);
  syncConfigRef.current = syncConfig;
  const syncTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const initialSyncedRef = useRef(false);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMessage(null), 2800);
  }, []);

  const triggerSyncNow = useCallback(
    async (overrideToken?: string, overrideGistId?: string): Promise<boolean> => {
      const token = (overrideToken ?? syncConfigRef.current.token).trim();
      const gistId = (overrideGistId ?? syncConfigRef.current.gistId).trim();
      if (!token) return false;

      setSyncStatus('syncing');
      setSyncError(null);
      try {
        const result = await syncWithGitHubGist(token, gistId, dataRef.current);
        setData(result.merged);
        saveProgressData(result.merged);
        const nextCfg: GistSyncConfig = {
          ...syncConfigRef.current,
          token,
          gistId: result.gistId,
          lastSyncedAt: Date.now(),
        };
        setSyncConfig(nextCfg);
        saveSyncConfig(nextCfg);
        setSyncStatus('synced');
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : '同步失败，请稍后重试';
        setSyncStatus('error');
        setSyncError(msg);
        return false;
      }
    },
    []
  );

  // Initial pull-merge when app starts if token is configured
  useEffect(() => {
    if (!initialSyncedRef.current && syncConfig.token && syncConfig.autoSync) {
      initialSyncedRef.current = true;
      void triggerSyncNow();
    }
  }, [syncConfig.token, syncConfig.autoSync, triggerSyncNow]);

  const commitData = useCallback(
    (updater: (prev: AppProgressData) => AppProgressData) => {
      setData((prev) => {
        const next = { ...updater(prev), updatedAt: Date.now() };
        saveProgressData(next);
        return next;
      });
      if (syncConfigRef.current.token && syncConfigRef.current.autoSync) {
        if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
        syncTimerRef.current = window.setTimeout(() => {
          void triggerSyncNow();
        }, 3500);
      }
    },
    [triggerSyncNow]
  );

  const studyDay = useMemo(
    () => getStudyDayInfo(data.settings.startDate, todayStr),
    [data.settings.startDate, todayStr]
  );

  const activeStage: StageId = data.settings.autoStageByDate
    ? studyDay.recommendedStage
    : data.settings.selectedStage;

  const updateSettings = useCallback(
    (partial: Partial<UserSettings>) => {
      commitData((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...partial },
      }));
    },
    [commitData]
  );

  const toggleTaskComplete = useCallback(
    (taskId: string, estimatedMinutes: number) => {
      commitData((prev) => {
        const log = getOrCreateTodayLog(prev.dailyLogs, todayStr);
        const exists = log.completedTaskIds.includes(taskId);
        const nextIds = exists
          ? log.completedTaskIds.filter((id) => id !== taskId)
          : [...log.completedTaskIds, taskId];
        const nextMinutes = exists
          ? Math.max(0, log.minutes - estimatedMinutes)
          : log.minutes + estimatedMinutes;
        return {
          ...prev,
          dailyLogs: {
            ...prev.dailyLogs,
            [todayStr]: {
              ...log,
              completedTaskIds: nextIds,
              minutes: nextMinutes,
              updatedAt: Date.now(),
            },
          },
        };
      });
    },
    [commitData, todayStr]
  );

  const recordEarAnswer = useCallback(
    (
      key: string,
      label: string,
      category: 'degree' | 'interval' | 'triad' | 'seventh',
      correct: boolean
    ) => {
      commitData((prev) => {
        const prevStat = prev.mistakeStats[key] || {
          key,
          label,
          category,
          correct: 0,
          wrong: 0,
          lastSeen: Date.now(),
        };
        const log = getOrCreateTodayLog(prev.dailyLogs, todayStr);
        const nextTotal = log.earTotal + 1;
        const completedIds = new Set(log.completedTaskIds);
        // Automatically mark morning ear task done after completing 5 ear questions
        if (nextTotal >= 5) {
          completedIds.add('morning-ear');
        }
        return {
          ...prev,
          mistakeStats: {
            ...prev.mistakeStats,
            [key]: {
              ...prevStat,
              correct: prevStat.correct + (correct ? 1 : 0),
              wrong: prevStat.wrong + (correct ? 0 : 1),
              lastSeen: Date.now(),
            },
          },
          dailyLogs: {
            ...prev.dailyLogs,
            [todayStr]: {
              ...log,
              earCorrect: log.earCorrect + (correct ? 1 : 0),
              earTotal: nextTotal,
              completedTaskIds: Array.from(completedIds),
              minutes: Math.max(log.minutes, Math.ceil(nextTotal * 0.8)),
              updatedAt: Date.now(),
            },
          },
        };
      });
    },
    [commitData, todayStr]
  );

  const recordPracticeMinutes = useCallback(
    (minutes: number, taskIdToComplete?: string) => {
      commitData((prev) => {
        const log = getOrCreateTodayLog(prev.dailyLogs, todayStr);
        const completed = new Set(log.completedTaskIds);
        if (taskIdToComplete) completed.add(taskIdToComplete);
        return {
          ...prev,
          dailyLogs: {
            ...prev.dailyLogs,
            [todayStr]: {
              ...log,
              minutes: log.minutes + minutes,
              completedTaskIds: Array.from(completed),
              updatedAt: Date.now(),
            },
          },
        };
      });
    },
    [commitData, todayStr]
  );

  const recordSightPass = useCallback(
    (melodyId: string, minutes = 6) => {
      commitData((prev) => {
        const log = getOrCreateTodayLog(prev.dailyLogs, todayStr);
        const completed = new Set(log.completedTaskIds);
        completed.add('evening-sight');
        const passed = new Set(prev.passedMelodyIds);
        passed.add(melodyId);
        return {
          ...prev,
          passedMelodyIds: Array.from(passed),
          dailyLogs: {
            ...prev.dailyLogs,
            [todayStr]: {
              ...log,
              sightPassed: log.sightPassed + 1,
              minutes: log.minutes + minutes,
              completedTaskIds: Array.from(completed),
              updatedAt: Date.now(),
            },
          },
        };
      });
      showToast('视唱通关！已自动记录到今日打卡');
    },
    [commitData, todayStr, showToast]
  );

  const toggleCardMastered = useCallback(
    (cardId: string) => {
      commitData((prev) => {
        const exists = prev.masteredCardIds.includes(cardId);
        const nextIds = exists
          ? prev.masteredCardIds.filter((id) => id !== cardId)
          : [...prev.masteredCardIds, cardId];
        const log = getOrCreateTodayLog(prev.dailyLogs, todayStr);
        const completed = new Set(log.completedTaskIds);
        if (!exists) completed.add('evening-piano');
        return {
          ...prev,
          masteredCardIds: nextIds,
          dailyLogs: {
            ...prev.dailyLogs,
            [todayStr]: {
              ...log,
              minutes: !exists ? Math.max(log.minutes, log.minutes + 4) : log.minutes,
              completedTaskIds: Array.from(completed),
              updatedAt: Date.now(),
            },
          },
        };
      });
    },
    [commitData, todayStr]
  );

  const toggleTodayRestDay = useCallback(() => {
    commitData((prev) => {
      const log = getOrCreateTodayLog(prev.dailyLogs, todayStr);
      return {
        ...prev,
        dailyLogs: {
          ...prev.dailyLogs,
          [todayStr]: {
            ...log,
            isRestDay: !log.isRestDay,
            updatedAt: Date.now(),
          },
        },
      };
    });
  }, [commitData, todayStr]);

  const addExternalLog = useCallback(
    (entry: Omit<ExternalPracticeLog, 'id' | 'createdAt'>) => {
      const id = `ext-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      commitData((prev) => {
        const log = getOrCreateTodayLog(prev.dailyLogs, entry.date);
        const completed = new Set(log.completedTaskIds);
        completed.add('external-practice');
        return {
          ...prev,
          externalLogs: [{ ...entry, id, createdAt: Date.now() }, ...prev.externalLogs],
          dailyLogs: {
            ...prev.dailyLogs,
            [entry.date]: {
              ...log,
              minutes: log.minutes + entry.minutes,
              completedTaskIds: Array.from(completed),
              updatedAt: Date.now(),
            },
          },
        };
      });
      showToast('已记录外部工具练习并计入打卡！');
    },
    [commitData, showToast]
  );

  const deleteExternalLog = useCallback(
    (id: string) => {
      commitData((prev) => ({
        ...prev,
        externalLogs: prev.externalLogs.filter((l) => l.id !== id),
      }));
    },
    [commitData]
  );

  const addCustomAnchor = useCallback(
    (anchor: Omit<SongAnchor, 'id' | 'isCustom'>) => {
      const id = `anchor-custom-${Date.now()}`;
      commitData((prev) => ({
        ...prev,
        customAnchors: [{ ...anchor, id, isCustom: true }, ...prev.customAnchors],
      }));
      showToast('已保存你的歌曲记忆锚点');
    },
    [commitData, showToast]
  );

  const deleteCustomAnchor = useCallback(
    (id: string) => {
      commitData((prev) => ({
        ...prev,
        customAnchors: prev.customAnchors.filter((a) => a.id !== id),
      }));
    },
    [commitData]
  );

  const addCustomTool = useCallback(
    (tool: Omit<ExternalToolLink, 'id' | 'isCustom'>) => {
      const id = `tool-custom-${Date.now()}`;
      commitData((prev) => ({
        ...prev,
        customTools: [...prev.customTools, { ...tool, id, isCustom: true }],
      }));
      showToast('已添加自定义外部工具');
    },
    [commitData, showToast]
  );

  const deleteCustomTool = useCallback(
    (id: string) => {
      commitData((prev) => ({
        ...prev,
        customTools: prev.customTools.filter((t) => t.id !== id),
      }));
    },
    [commitData]
  );

  const importProgress = useCallback(
    (incoming: AppProgressData, merge = true) => {
      commitData((prev) => (merge ? mergeProgressData(prev, incoming) : incoming));
      showToast(merge ? '已合并导入学习进度！' : '已恢复备份数据！');
    },
    [commitData, showToast]
  );

  const updateSyncConfig = useCallback((partial: Partial<GistSyncConfig>) => {
    setSyncConfig((prev) => {
      const next = { ...prev, ...partial };
      saveSyncConfig(next);
      return next;
    });
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      data,
      todayStr,
      activeStage,
      activeTab,
      setActiveTab,
      syncConfig,
      syncStatus,
      syncError,
      toastMessage,
      showToast,
      updateSettings,
      toggleTaskComplete,
      recordEarAnswer,
      recordPracticeMinutes,
      recordSightPass,
      toggleCardMastered,
      toggleTodayRestDay,
      addExternalLog,
      deleteExternalLog,
      addCustomAnchor,
      deleteCustomAnchor,
      addCustomTool,
      deleteCustomTool,
      importProgress,
      updateSyncConfig,
      triggerSyncNow,
    }),
    [
      data,
      todayStr,
      activeStage,
      activeTab,
      syncConfig,
      syncStatus,
      syncError,
      toastMessage,
      showToast,
      updateSettings,
      toggleTaskComplete,
      recordEarAnswer,
      recordPracticeMinutes,
      recordSightPass,
      toggleCardMastered,
      toggleTodayRestDay,
      addExternalLog,
      deleteExternalLog,
      addCustomAnchor,
      deleteCustomAnchor,
      addCustomTool,
      deleteCustomTool,
      importProgress,
      updateSyncConfig,
      triggerSyncNow,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useAppStore(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useAppStore must be used inside AppProvider');
  return ctx;
}
