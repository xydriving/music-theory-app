import type { DailyLog, StageId } from '../types';

export function formatLocalDate(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDays(dateStr: string, delta: number): string {
  const dt = parseLocalDate(dateStr);
  dt.setDate(dt.getDate() + delta);
  return formatLocalDate(dt);
}

export function diffDays(fromDateStr: string, toDateStr: string): number {
  const a = parseLocalDate(fromDateStr);
  const b = parseLocalDate(toDateStr);
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((utcB - utcA) / 86400000);
}

/**
 * Default plan start date: tomorrow (2026-12-14) when first opened on 2026-12-13,
 * or the actual installation date if first opened on/after 2026-12-14.
 */
export function getDefaultStartDate(todayStr: string = formatLocalDate()): string {
  return todayStr < '2026-12-14' ? '2026-12-14' : todayStr;
}

export interface StudyDayInfo {
  dayNumber: number; // <= 0 means before startDate (warm-up preview)
  isPreStart: boolean;
  daysUntilStart: number;
  recommendedStage: StageId;
}

export function getStudyDayInfo(startDate: string, todayStr: string = formatLocalDate()): StudyDayInfo {
  const delta = diffDays(startDate, todayStr);
  if (delta < 0) {
    return {
      dayNumber: 0,
      isPreStart: true,
      daysUntilStart: Math.abs(delta),
      recommendedStage: 1,
    };
  }
  const dayNumber = delta + 1;
  let recommendedStage: StageId = 1;
  if (dayNumber <= 28) recommendedStage = 1;
  else if (dayNumber <= 90) recommendedStage = 2;
  else if (dayNumber <= 180) recommendedStage = 3;
  else if (dayNumber <= 270) recommendedStage = 4;
  else recommendedStage = 5;

  return {
    dayNumber,
    isPreStart: false,
    daysUntilStart: 0,
    recommendedStage,
  };
}

export function isDayCheckedIn(log?: DailyLog): boolean {
  if (!log) return false;
  return log.completedTaskIds.length > 0 || log.minutes > 0;
}

export function isDayFullStar(log?: DailyLog, goalMinutes = 15): boolean {
  if (!log) return false;
  return log.completedTaskIds.length >= 2 || log.minutes >= goalMinutes;
}

export interface StreakStats {
  currentStreak: number;
  totalCheckInDays: number;
  totalMinutes: number;
  restDaysUsedThisWeek: number;
}

/**
 * Computes consecutive check-in streak with gentle forgiveness:
 * - Today does not break the streak if not done yet (checks up to yesterday if today is empty).
 * - Explicit rest days (isRestDay) keep the streak alive without incrementing it.
 */
export function computeStreakStats(
  dailyLogs: Record<string, DailyLog>,
  todayStr: string = formatLocalDate()
): StreakStats {
  let totalCheckInDays = 0;
  let totalMinutes = 0;

  for (const log of Object.values(dailyLogs)) {
    if (isDayCheckedIn(log)) totalCheckInDays++;
    totalMinutes += log.minutes || 0;
  }

  // Count rest days used in the current ISO week (Mon-Sun)
  const todayDate = parseLocalDate(todayStr);
  const dayOfWeek = (todayDate.getDay() + 6) % 7; // 0=Mon..6=Sun
  const weekStart = addDays(todayStr, -dayOfWeek);
  let restDaysUsedThisWeek = 0;
  for (let i = 0; i <= dayOfWeek; i++) {
    const d = addDays(weekStart, i);
    if (dailyLogs[d]?.isRestDay) restDaysUsedThisWeek++;
  }

  // Walk backwards from today (or yesterday if today not yet completed)
  let cursor = todayStr;
  if (!isDayCheckedIn(dailyLogs[todayStr]) && !dailyLogs[todayStr]?.isRestDay) {
    cursor = addDays(todayStr, -1);
  }

  let currentStreak = 0;
  for (let i = 0; i < 400; i++) {
    const log = dailyLogs[cursor];
    if (isDayCheckedIn(log)) {
      currentStreak++;
      cursor = addDays(cursor, -1);
    } else if (log?.isRestDay) {
      cursor = addDays(cursor, -1);
    } else {
      break;
    }
  }

  return {
    currentStreak,
    totalCheckInDays,
    totalMinutes,
    restDaysUsedThisWeek,
  };
}

export interface HeatmapCell {
  date: string;
  level: 0 | 1 | 2 | 3 | 4; // 0=none, 1=rest, 2=partial, 3=goal met, 4=super
  minutes: number;
  isToday: boolean;
  isRestDay: boolean;
}

export function buildHeatmapCells(
  dailyLogs: Record<string, DailyLog>,
  goalMinutes = 15,
  weeks = 12,
  todayStr: string = formatLocalDate()
): HeatmapCell[] {
  const totalDays = weeks * 7;
  const start = addDays(todayStr, -(totalDays - 1));
  const cells: HeatmapCell[] = [];
  for (let i = 0; i < totalDays; i++) {
    const date = addDays(start, i);
    const log = dailyLogs[date];
    let level: 0 | 1 | 2 | 3 | 4 = 0;
    if (log?.isRestDay && !isDayCheckedIn(log)) {
      level = 1;
    } else if (isDayCheckedIn(log)) {
      if ((log?.minutes ?? 0) >= goalMinutes * 1.5 || (log?.completedTaskIds.length ?? 0) >= 3) {
        level = 4;
      } else if (isDayFullStar(log, goalMinutes)) {
        level = 3;
      } else {
        level = 2;
      }
    }
    cells.push({
      date,
      level,
      minutes: log?.minutes ?? 0,
      isToday: date === todayStr,
      isRestDay: Boolean(log?.isRestDay),
    });
  }
  return cells;
}
