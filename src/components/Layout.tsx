import React from 'react';
import {
  CalendarCheck2,
  Cloud,
  CloudOff,
  Flame,
  Headphones,
  Loader2,
  Mic,
  Music,
  Piano,
  SlidersHorizontal,
} from 'lucide-react';
import type { TabId } from '../types';
import { useAppStore } from '../store/useAppStore';
import { computeStreakStats } from '../lib/schedule';
import { STAGES } from '../data/curriculum';

const NAV_ITEMS: Array<{ id: TabId; label: string; shortLabel: string; icon: React.FC<{ className?: string }> }> = [
  { id: 'today', label: '今日计划', shortLabel: '今日', icon: CalendarCheck2 },
  { id: 'ear', label: '听音训练', shortLabel: '练耳', icon: Headphones },
  { id: 'sight', label: '视唱校准', shortLabel: '视唱', icon: Mic },
  { id: 'piano', label: '钢琴实验室', shortLabel: '钢琴', icon: Piano },
  { id: 'settings', label: '外练与设置', shortLabel: '设置', icon: SlidersHorizontal },
];

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    data,
    todayStr,
    activeStage,
    activeTab,
    setActiveTab,
    syncConfig,
    syncStatus,
    triggerSyncNow,
    toastMessage,
  } = useAppStore();

  const streak = computeStreakStats(data.dailyLogs, todayStr);
  const stageDef = STAGES.find((s) => s.id === activeStage) ?? STAGES[0];

  const syncBadge = () => {
    if (!syncConfig.token) {
      return (
        <button
          type="button"
          onClick={() => setActiveTab('settings')}
          className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-500 hover:bg-slate-200 transition"
          title="配置 GitHub Gist 双端同步"
        >
          <CloudOff className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">仅本地</span>
        </button>
      );
    }
    if (syncStatus === 'syncing') {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-2.5 py-1 text-xs font-medium text-sky-600">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          <span className="hidden sm:inline">同步中</span>
        </span>
      );
    }
    if (syncStatus === 'error') {
      return (
        <button
          type="button"
          onClick={() => void triggerSyncNow()}
          className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-600 hover:bg-rose-100"
        >
          <CloudOff className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">同步重试</span>
        </button>
      );
    }
    return (
      <button
        type="button"
        onClick={() => void triggerSyncNow()}
        className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100 transition"
        title="点击立即同步进度"
      >
        <Cloud className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">云同步就绪</span>
      </button>
    );
  };

  return (
    <div className="min-h-screen bg-[#F7FAF9] text-slate-800 md:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 border-r border-slate-200/80 bg-white px-4 py-6">
        <div className="flex items-center gap-3 px-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400 to-emerald-600 text-white shadow-sm">
            <Music className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-extrabold tracking-tight text-slate-900">乐理轻练</h1>
            <p className="text-[11px] font-medium text-slate-400">钢琴 · 视唱练耳助手</p>
          </div>
        </div>

        <div className="mt-5 rounded-2xl bg-emerald-50/70 p-3 border border-emerald-100">
          <div className="flex items-center justify-between text-xs font-semibold text-emerald-800">
            <span>当前阶段 {stageDef.id}/5</span>
            <span className="inline-flex items-center gap-1 text-amber-600">
              <Flame className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
              {streak.currentStreak} 天
            </span>
          </div>
          <p className="mt-1 text-xs text-emerald-700/90 font-medium">{stageDef.shortTitle}</p>
        </div>

        <nav className="mt-6 flex-1 space-y-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-semibold transition ${
                  active
                    ? 'bg-emerald-500 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4.5 w-4.5" />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4 px-1">
          <span className="text-[11px] text-slate-400">
            默认{data.settings.voiceRange === 'male' ? '男声' : data.settings.voiceRange === 'female' ? '女声' : '自适应'} · {data.settings.dailyGoalMinutes}分/天
          </span>
          {syncBadge()}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 md:pl-64 flex flex-col min-h-screen">
        {/* Mobile Top Header */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200/80 bg-white/95 backdrop-blur-md px-4 py-3 md:hidden">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-emerald-600 text-white">
              <Music className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-sm font-extrabold text-slate-900 leading-tight">乐理轻练</h1>
              <p className="text-[10px] font-medium text-emerald-600">
                阶段 {stageDef.id} · {stageDef.shortTitle}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-600">
              <Flame className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
              {streak.currentStreak}
            </span>
            {syncBadge()}
          </div>
        </header>

        {/* Page Container */}
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-5 pb-24 md:px-8 md:py-7">
          {children}
        </main>

        {/* Mobile Fixed Bottom Navigation */}
        <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200/90 bg-white/95 backdrop-blur-md md:hidden pb-safe">
          <div className="grid grid-cols-5 px-1 pt-1.5 pb-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-1 text-[11px] font-semibold transition ${
                    active ? 'text-emerald-600' : 'text-slate-400 hover:text-slate-600'
                  }`}
                >
                  <div
                    className={`flex h-7 w-11 items-center justify-center rounded-full transition ${
                      active ? 'bg-emerald-50' : ''
                    }`}
                  >
                    <Icon className="h-4.5 w-4.5" />
                  </div>
                  <span>{item.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>

      {/* Floating Toast */}
      {toastMessage && (
        <div className="fixed top-4 left-1/2 z-50 -translate-x-1/2 animate-pop rounded-full bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-lg">
          {toastMessage}
        </div>
      )}
    </div>
  );
};
