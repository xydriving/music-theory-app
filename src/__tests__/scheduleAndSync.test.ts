import { describe, expect, it } from 'vitest';
import { computeStreakStats, getDefaultStartDate, getStudyDayInfo } from '../lib/schedule';
import { buildReminderIcs } from '../lib/icsExport';
import { mergeProgressData } from '../lib/gistSync';
import { createDefaultSettings, createInitialProgressData } from '../lib/storage';

describe('schedule, reminder ICS, and Gist sync merge', () => {
  it('defaults start date to 2026-12-14 on 2026-12-13 and install day afterward', () => {
    expect(getDefaultStartDate('2026-12-13')).toBe('2026-12-14');
    expect(getDefaultStartDate('2026-12-14')).toBe('2026-12-14');
    expect(getDefaultStartDate('2026-12-20')).toBe('2026-12-20');

    const pre = getStudyDayInfo('2026-12-14', '2026-12-13');
    expect(pre.isPreStart).toBe(true);
    expect(pre.daysUntilStart).toBe(1);

    const day1 = getStudyDayInfo('2026-12-14', '2026-12-14');
    expect(day1.isPreStart).toBe(false);
    expect(day1.dayNumber).toBe(1);
    expect(day1.recommendedStage).toBe(1);
  });

  it('preserves streak across a rest day without losing progress', () => {
    const stats = computeStreakStats(
      {
        '2026-12-14': {
          date: '2026-12-14',
          completedTaskIds: ['morning-ear'],
          minutes: 5,
          earCorrect: 5,
          earTotal: 5,
          sightPassed: 0,
          updatedAt: 1,
        },
        '2026-12-15': {
          date: '2026-12-15',
          completedTaskIds: [],
          minutes: 0,
          earCorrect: 0,
          earTotal: 0,
          sightPassed: 0,
          isRestDay: true,
          updatedAt: 2,
        },
        '2026-12-16': {
          date: '2026-12-16',
          completedTaskIds: ['evening-sight'],
          minutes: 10,
          earCorrect: 0,
          earTotal: 0,
          sightPassed: 1,
          updatedAt: 3,
        },
      },
      '2026-12-16'
    );
    expect(stats.currentStreak).toBe(2);
    expect(stats.restDaysUsedThisWeek).toBe(1);
  });

  it('generates valid daily 19:00 ICS calendar reminder starting from startDate', () => {
    const settings = {
      ...createDefaultSettings(),
      startDate: '2026-12-14',
      eveningReminderTime: '19:00',
      eveningReminderEnabled: true,
      dailyGoalMinutes: 15 as const,
    };
    const ics = buildReminderIcs(settings, 'https://xydriving.github.io/music-theory-app/');
    expect(ics).toContain('DTSTART:20261214T190000');
    expect(ics).toContain('DTEND:20261214T191500');
    expect(ics).toContain('RRULE:FREQ=DAILY');
    expect(ics).toContain('BEGIN:VALARM');
  });

  it('merges Windows and Android progress without overwriting distinct tasks on the same day', () => {
    const android = createInitialProgressData();
    android.dailyLogs['2026-12-14'] = {
      date: '2026-12-14',
      completedTaskIds: ['morning-ear'],
      minutes: 5,
      earCorrect: 4,
      earTotal: 5,
      sightPassed: 0,
      updatedAt: 1000,
    };

    const windows = createInitialProgressData();
    windows.dailyLogs['2026-12-14'] = {
      date: '2026-12-14',
      completedTaskIds: ['evening-sight', 'evening-piano'],
      minutes: 12,
      earCorrect: 0,
      earTotal: 0,
      sightPassed: 1,
      updatedAt: 2000,
    };
    windows.passedMelodyIds = ['s1-scale-up-down'];

    const merged = mergeProgressData(android, windows);
    expect(merged.dailyLogs['2026-12-14'].completedTaskIds).toEqual(
      expect.arrayContaining(['morning-ear', 'evening-sight', 'evening-piano'])
    );
    expect(merged.dailyLogs['2026-12-14'].minutes).toBe(12);
    expect(merged.dailyLogs['2026-12-14'].earCorrect).toBe(4);
    expect(merged.passedMelodyIds).toContain('s1-scale-up-down');
  });
});
