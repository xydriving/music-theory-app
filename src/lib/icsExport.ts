import type { UserSettings } from '../types';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatIcsDateTime(dateStr: string, timeStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  return `${y}${pad2(m)}${pad2(d)}T${pad2(hh)}${pad2(mm)}00`;
}

function addMinutesToTime(timeStr: string, addMin: number): string {
  const [hh, mm] = timeStr.split(':').map(Number);
  const total = (hh * 60 + mm + addMin) % (24 * 60);
  return `${pad2(Math.floor(total / 60))}:${pad2(total % 60)}`;
}

/**
 * Generates an RFC 5545 .ics calendar file for Android & Windows system calendar reminders.
 * Uses floating local time so reminders always fire at the user's local 19:00 regardless of timezone quirks.
 */
export function buildReminderIcs(settings: UserSettings, appUrl?: string): string {
  const nowStamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const urlLine = appUrl ? `URL:${appUrl}\r\n` : '';
  const events: string[] = [];

  if (settings.eveningReminderEnabled) {
    const start = formatIcsDateTime(settings.startDate, settings.eveningReminderTime);
    const end = formatIcsDateTime(
      settings.startDate,
      addMinutesToTime(settings.eveningReminderTime, settings.dailyGoalMinutes)
    );
    events.push(
      [
        'BEGIN:VEVENT',
        `UID:music-theory-evening-${settings.startDate}@solfegelab`,
        `DTSTAMP:${nowStamp}`,
        `DTSTART:${start}`,
        `DTEND:${end}`,
        'RRULE:FREQ=DAILY',
        `SUMMARY:🎹 乐理轻练 · 每日 ${settings.dailyGoalMinutes} 分钟视唱练耳`,
        `DESCRIPTION:每天一点点，贵在坚持！打开「乐理轻练」完成今日听音/视唱与钢琴乐理打卡。${appUrl ? `\\n访问地址: ${appUrl}` : ''}`,
        ...(urlLine ? [urlLine.trimEnd()] : []),
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        'DESCRIPTION:该进行今天的 15 分钟视唱练耳打卡啦！',
        'TRIGGER:PT0M',
        'END:VALARM',
        'END:VEVENT',
      ].join('\r\n')
    );
  }

  if (settings.morningReminderEnabled) {
    const start = formatIcsDateTime(settings.startDate, settings.morningReminderTime);
    const end = formatIcsDateTime(
      settings.startDate,
      addMinutesToTime(settings.morningReminderTime, 5)
    );
    events.push(
      [
        'BEGIN:VEVENT',
        `UID:music-theory-morning-${settings.startDate}@solfegelab`,
        `DTSTAMP:${nowStamp}`,
        `DTSTART:${start}`,
        `DTEND:${end}`,
        'RRULE:FREQ=DAILY',
        'SUMMARY:🎧 乐理轻练 · 晨间 5 分钟敏耳热身',
        `DESCRIPTION:早上大脑清醒、耳朵最灵敏，戴上耳机做 5 题听音热身！${appUrl ? `\\n访问地址: ${appUrl}` : ''}`,
        ...(urlLine ? [urlLine.trimEnd()] : []),
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        'DESCRIPTION:晨间 5 分钟敏耳热身时间到！',
        'TRIGGER:PT0M',
        'END:VALARM',
        'END:VEVENT',
      ].join('\r\n')
    );
  }

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//SolfegeLab//Music Theory App//ZH',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:乐理轻练每日提醒',
    ...events,
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}

export function downloadReminderIcs(settings: UserSettings): void {
  const url = typeof window !== 'undefined' ? window.location.href.split('#')[0] : undefined;
  const content = buildReminderIcs(settings, url);
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = '乐理轻练-每日提醒.ics';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(link.href);
}
