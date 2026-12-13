import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Bell,
  CalendarPlus,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Coffee,
  Flame,
  Moon,
  Sparkles,
  Sun,
  Trophy,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { STAGES } from '../data/curriculum';
import {
  buildHeatmapCells,
  computeStreakStats,
  getStudyDayInfo,
  isDayCheckedIn,
  isDayFullStar,
} from '../lib/schedule';
import { downloadReminderIcs } from '../lib/icsExport';
import type { StageId } from '../types';

export const TodayPage: React.FC = () => {
  const {
    data,
    todayStr,
    activeStage,
    setActiveTab,
    toggleTaskComplete,
    toggleTodayRestDay,
    updateSettings,
    showToast,
  } = useAppStore();

  const [expandedStage, setExpandedStage] = useState<StageId | null>(activeStage);

  const studyDay = useMemo(
    () => getStudyDayInfo(data.settings.startDate, todayStr),
    [data.settings.startDate, todayStr]
  );

  const streak = useMemo(
    () => computeStreakStats(data.dailyLogs, todayStr),
    [data.dailyLogs, todayStr]
  );

  const heatmap = useMemo(
    () => buildHeatmapCells(data.dailyLogs, data.settings.dailyGoalMinutes, 12, todayStr),
    [data.dailyLogs, data.settings.dailyGoalMinutes, todayStr]
  );

  const todayLog = data.dailyLogs[todayStr];
  const checkedIn = isDayCheckedIn(todayLog);
  const fullStar = isDayFullStar(todayLog, data.settings.dailyGoalMinutes);
  const todayMinutes = todayLog?.minutes ?? 0;
  const progressPct = Math.min(100, Math.round((todayMinutes / data.settings.dailyGoalMinutes) * 100));

  const stage = STAGES.find((s) => s.id === activeStage) ?? STAGES[0];
  const completedIds = new Set(todayLog?.completedTaskIds ?? []);

  const handleDownloadIcs = () => {
    downloadReminderIcs(data.settings);
    showToast(`已生成每日 ${data.settings.eveningReminderTime} 提醒日历 (.ics)，打开即可导入手机/电脑日历`);
  };

  return (
    <div className="space-y-6 animate-pop">
      {/* Pre-start friendly banner (e.g. today 2026-12-13, tomorrow 2026-12-14 is Day 1) */}
      {studyDay.isPreStart && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-emerald-200 bg-gradient-to-r from-emerald-50 via-teal-50 to-sky-50 p-4 shadow-xs">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-500 text-white">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-emerald-900">
                计划将于 {data.settings.startDate}（{studyDay.daysUntilStart === 1 ? '明天' : `${studyDay.daysUntilStart} 天后`}）正式开启 Day 1
              </h2>
              <p className="mt-0.5 text-xs text-emerald-800/80">
                今天可以先熟悉钢琴键盘、试听练耳或把每晚 {data.settings.eveningReminderTime} 的提醒导入手机日历，提前热身同样会记录打卡！
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleDownloadIcs}
            className="btn-tactile inline-flex items-center gap-1.5 rounded-2xl bg-emerald-500 border-b-4 border-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-600"
          >
            <CalendarPlus className="h-4 w-4" />
            导入 {data.settings.eveningReminderTime} 日历提醒
          </button>
        </div>
      )}

      {/* Hero Stats & Daily Progress Card */}
      <section className="rounded-3xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-emerald-100 px-3 py-0.5 text-xs font-bold text-emerald-800">
                {studyDay.isPreStart ? '热身日' : `Day ${studyDay.dayNumber}`}
              </span>
              <span className="rounded-full bg-slate-100 px-3 py-0.5 text-xs font-semibold text-slate-600">
                阶段 {stage.id} · {stage.shortTitle}
              </span>
              {fullStar && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-700">
                  <Trophy className="h-3.5 w-3.5" /> 今日满星
                </span>
              )}
            </div>
            <h2 className="mt-2.5 text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900">
              每天 {data.settings.dailyGoalMinutes} 分钟，轻松把乐理刻进耳朵
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-slate-500">{stage.goal}</p>
          </div>

          <div className="flex items-center gap-3">
            <div className="rounded-2xl bg-amber-50 border border-amber-100 px-4 py-2.5 text-center">
              <div className="flex items-center justify-center gap-1 text-lg font-extrabold text-amber-600">
                <Flame className="h-5 w-5 fill-amber-500 text-amber-500" />
                {streak.currentStreak}
              </div>
              <div className="text-[11px] font-semibold text-amber-700/80">连续打卡</div>
            </div>
            <div className="rounded-2xl bg-sky-50 border border-sky-100 px-4 py-2.5 text-center">
              <div className="text-lg font-extrabold text-sky-600">{streak.totalCheckInDays}</div>
              <div className="text-[11px] font-semibold text-sky-700/80">累计天数</div>
            </div>
          </div>
        </div>

        {/* Daily Progress Bar */}
        <div className="mt-5">
          <div className="mb-1.5 flex items-center justify-between text-xs font-semibold">
            <span className="text-slate-600">
              今日进度：{todayMinutes} / {data.settings.dailyGoalMinutes} 分钟
              {checkedIn ? '（已点亮今日打卡 ✓）' : '（完成任意 1 项即保底打卡）'}
            </span>
            <span className="text-emerald-600 font-bold">{progressPct}%</span>
          </div>
          <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-emerald-500 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Quick action bar */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Bell className="h-3.5 w-3.5 text-emerald-500" />
            <span>
              每日提醒：晚间 <strong>{data.settings.eveningReminderTime}</strong>
              {data.settings.morningReminderEnabled ? ` / 晨间 ${data.settings.morningReminderTime}` : ''}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadIcs}
              className="inline-flex items-center gap-1 rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-emerald-50 hover:text-emerald-700 transition"
            >
              <CalendarPlus className="h-3.5 w-3.5" />
              导出提醒日历
            </button>
            <button
              type="button"
              onClick={() => {
                toggleTodayRestDay();
                showToast(todayLog?.isRestDay ? '已取消今日休息日' : '已启用今日免断签休息日，好好放松！');
              }}
              className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                todayLog?.isRestDay
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-slate-100 text-slate-600 hover:bg-amber-50 hover:text-amber-700'
              }`}
            >
              <Coffee className="h-3.5 w-3.5" />
              {todayLog?.isRestDay ? '今日为休息日 ✓' : `休息日免断签 (本周已用 ${streak.restDaysUsedThisWeek}/1)`}
            </button>
          </div>
        </div>
      </section>

      {/* Morning & Evening Split Tasks */}
      <section className="grid gap-4 md:grid-cols-2">
        {/* Morning Lightweight Card */}
        <div className="rounded-3xl border border-sky-200/80 bg-white p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-3 py-1 text-xs font-bold text-sky-700">
                <Sun className="h-3.5 w-3.5" />
                晨间敏耳 · 早上状态好
              </span>
              <span className="text-xs font-semibold text-slate-400">约 {stage.morningTask.minutes} 分钟</span>
            </div>

            <div className="mt-4 flex items-start gap-3">
              <button
                type="button"
                onClick={() => toggleTaskComplete(stage.morningTask.id, stage.morningTask.minutes)}
                className="mt-0.5 text-emerald-500 hover:scale-110 transition"
                aria-label="切换晨间任务完成状态"
              >
                {completedIds.has(stage.morningTask.id) ? (
                  <CheckCircle2 className="h-6 w-6 fill-emerald-500 text-white" />
                ) : (
                  <Circle className="h-6 w-6 text-slate-300" />
                )}
              </button>
              <div className="flex-1">
                <h3
                  className={`text-sm font-bold ${
                    completedIds.has(stage.morningTask.id)
                      ? 'line-through text-slate-400'
                      : 'text-slate-800'
                  }`}
                >
                  {stage.morningTask.title}
                </h3>
                <p className="mt-1 text-xs text-slate-500 leading-relaxed">
                  {stage.morningTask.detail}
                </p>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab(stage.morningTask.targetTab)}
            className="btn-tactile mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-sky-500 border-b-4 border-sky-600 py-2.5 text-sm font-bold text-white hover:bg-sky-600"
          >
            开始 5 分钟听音热身
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        {/* Evening Core Card */}
        <div className="rounded-3xl border border-emerald-200/80 bg-white p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
                <Moon className="h-3.5 w-3.5" />
                晚间轻练 · {data.settings.eveningReminderTime} 提醒
              </span>
              <span className="text-xs font-semibold text-slate-400">
                约 {stage.eveningTasks.reduce((a, b) => a + b.minutes, 0)} 分钟
              </span>
            </div>

            <div className="mt-4 space-y-3">
              {stage.eveningTasks.map((task) => {
                const done = completedIds.has(task.id);
                return (
                  <div
                    key={task.id}
                    className="flex items-start gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 p-3"
                  >
                    <button
                      type="button"
                      onClick={() => toggleTaskComplete(task.id, task.minutes)}
                      className="mt-0.5 text-emerald-500 hover:scale-110 transition"
                      aria-label={`切换${task.title}`}
                    >
                      {done ? (
                        <CheckCircle2 className="h-5 w-5 fill-emerald-500 text-white" />
                      ) : (
                        <Circle className="h-5 w-5 text-slate-300" />
                      )}
                    </button>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <h3
                          className={`text-sm font-bold truncate ${
                            done ? 'line-through text-slate-400' : 'text-slate-800'
                          }`}
                        >
                          {task.title}
                        </h3>
                        <button
                          type="button"
                          onClick={() => setActiveTab(task.targetTab)}
                          className="shrink-0 rounded-lg bg-white border border-slate-200 px-2.5 py-1 text-[11px] font-bold text-emerald-700 hover:border-emerald-300 hover:bg-emerald-50"
                        >
                          去练习 →
                        </button>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">{task.detail}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab('sight')}
            className="btn-tactile mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 border-b-4 border-emerald-600 py-2.5 text-sm font-bold text-white hover:bg-emerald-600"
          >
            打开双谱视唱校准
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </section>

      {/* 12-Week Activity Heatmap */}
      <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-sm font-extrabold text-slate-800">近 12 周打卡热力图</h3>
            <p className="text-xs text-slate-400">
              累计练习 {streak.totalMinutes} 分钟 · 已通关 {data.passedMelodyIds.length} 条视唱 · 掌握 {data.masteredCardIds.length} 张乐理卡
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <span>少</span>
            <span className="h-3 w-3 rounded-[4px] bg-slate-100" />
            <span className="h-3 w-3 rounded-[4px] bg-amber-200" title="休息日" />
            <span className="h-3 w-3 rounded-[4px] bg-emerald-200" />
            <span className="h-3 w-3 rounded-[4px] bg-emerald-400" />
            <span className="h-3 w-3 rounded-[4px] bg-emerald-600" />
            <span>多</span>
          </div>
        </div>

        <div className="overflow-x-auto piano-scroll pb-1">
          <div className="grid grid-flow-col grid-rows-7 gap-1.5 w-max">
            {heatmap.map((cell) => {
              const colorMap = [
                'bg-slate-100',
                'bg-amber-200',
                'bg-emerald-200',
                'bg-emerald-400',
                'bg-emerald-600',
              ];
              return (
                <div
                  key={cell.date}
                  title={`${cell.date} · ${
                    cell.isRestDay && cell.minutes === 0
                      ? '休息日免断签'
                      : cell.minutes > 0
                      ? `练习 ${cell.minutes} 分钟`
                      : '未打卡'
                  }`}
                  className={`h-3.5 w-3.5 sm:h-4 sm:w-4 rounded-[4px] transition ${colorMap[cell.level]} ${
                    cell.isToday ? 'ring-2 ring-slate-800 ring-offset-1' : ''
                  }`}
                />
              );
            })}
          </div>
        </div>
      </section>

      {/* 5-Stage Roadmap */}
      <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-extrabold text-slate-900">5 阶段循序渐进路线图</h3>
            <p className="text-xs text-slate-400">可随日期自动推进，也可随时手动切换当前主攻阶段</p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={data.settings.autoStageByDate}
              onChange={(e) => updateSettings({ autoStageByDate: e.target.checked })}
              className="rounded border-slate-300 text-emerald-500 focus:ring-emerald-500"
            />
            按开始日期自动推进阶段
          </label>
        </div>

        <div className="space-y-2.5">
          {STAGES.map((st) => {
            const isCurrent = st.id === activeStage;
            const isOpen = expandedStage === st.id;
            return (
              <div
                key={st.id}
                className={`rounded-2xl border transition ${
                  isCurrent
                    ? 'border-emerald-300 bg-emerald-50/40'
                    : 'border-slate-200/80 bg-white'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setExpandedStage(isOpen ? null : st.id)}
                  className="flex w-full items-center justify-between gap-3 p-3.5 text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-extrabold ${
                        isCurrent
                          ? 'bg-emerald-500 text-white'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {st.id}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-800">{st.name}</span>
                        {isCurrent && (
                          <span className="rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-bold text-white">
                            当前主攻
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-slate-400">
                        建议周期：第 {st.startDay}–{st.endDay} 天（约 {Math.round(st.durationDays / 7)} 周）
                      </span>
                    </div>
                  </div>
                  {isOpen ? (
                    <ChevronUp className="h-4 w-4 text-slate-400 shrink-0" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />
                  )}
                </button>

                {isOpen && (
                  <div className="border-t border-slate-200/60 px-4 py-3.5 text-xs space-y-3">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <div className="font-bold text-slate-700 mb-1">📘 乐理核心</div>
                        <ul className="space-y-1 text-slate-600 list-disc pl-4">
                          {st.theoryTopics.map((t) => (
                            <li key={t}>{t}</li>
                          ))}
                        </ul>
                      </div>
                      <div>
                        <div className="font-bold text-slate-700 mb-1">🎧 视唱练耳重点</div>
                        <ul className="space-y-1 text-slate-600 list-disc pl-4">
                          {st.earTopics.map((t) => (
                            <li key={t}>{t}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/90 border border-slate-200/70 px-3 py-2">
                      <span className="text-slate-600">
                        <strong className="text-emerald-700">通关检验：</strong>
                        {st.milestone}
                      </span>
                      {!isCurrent && (
                        <button
                          type="button"
                          onClick={() => {
                            updateSettings({ autoStageByDate: false, selectedStage: st.id });
                            showToast(`已切换当前主攻为阶段 ${st.id}`);
                          }}
                          className="rounded-lg bg-emerald-500 px-3 py-1 font-bold text-white hover:bg-emerald-600"
                        >
                          切换到此阶段
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
