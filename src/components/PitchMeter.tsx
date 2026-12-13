import React from 'react';
import { CheckCircle2, Mic } from 'lucide-react';
import { midiToJianpu, midiToNoteName, type PitchMatchResult } from '../lib/musicTheory';

interface PitchMeterProps {
  targetMidi: number;
  tonicMidi: number;
  match: PitchMatchResult | null;
  listening: boolean;
  holdProgress: number; // 0..1
  historyCents: number[];
}

export const PitchMeter: React.FC<PitchMeterProps> = ({
  targetMidi,
  tonicMidi,
  match,
  listening,
  holdProgress,
  historyCents,
}) => {
  const jp = midiToJianpu(targetMidi, tonicMidi);
  const clampedCents = match ? Math.max(-50, Math.min(50, match.centsError)) : 0;
  const needlePercent = 50 + clampedCents; // 0..100

  const statusText = !listening
    ? '点击“开始麦克风校准”开口跟唱'
    : !match
    ? '正在聆听你的声音...'
    : match.matched
    ? '音准命中！保持一下'
    : match.direction === 'flat'
    ? `略微偏低 (${match.centsError} 音分)，轻轻提一点`
    : `略微偏高 (+${match.centsError} 音分)，放松降一点`;

  return (
    <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <div
            className={`flex h-12 w-12 items-center justify-center rounded-2xl text-lg font-extrabold transition-colors ${
              match?.matched
                ? 'bg-emerald-500 text-white shadow-sm'
                : listening
                ? 'bg-sky-50 text-sky-700 border border-sky-200'
                : 'bg-slate-100 text-slate-500'
            }`}
          >
            {jp.display}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-slate-800">
                目标音：{midiToNoteName(targetMidi)} ({jp.solfege})
              </span>
              {match?.matched && <CheckCircle2 className="h-4 w-4 text-emerald-500" />}
            </div>
            <p
              className={`text-xs font-medium ${
                match?.matched
                  ? 'text-emerald-600'
                  : match
                  ? 'text-amber-600'
                  : 'text-slate-400'
              }`}
            >
              {statusText}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {match && (
            <span className="rounded-xl bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
              当前唱出：{match.detectedNote}
            </span>
          )}
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
              listening ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
            }`}
          >
            <Mic className="h-3.5 w-3.5" />
            {listening ? '收音中' : '未收音'}
          </span>
        </div>
      </div>

      {/* Horizontal Tuner Gauge */}
      <div className="mt-4">
        <div className="relative h-5 overflow-hidden rounded-full bg-slate-100">
          {/* Green in-tune target zone (±30 cents -> 20%..80% visually mapped to 30%..70% sweet spot) */}
          <div className="absolute inset-y-0 left-[22%] right-[22%] bg-emerald-100/80" />
          {/* Center tick */}
          <div className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-emerald-500/60" />
          {/* Live needle */}
          {match && (
            <div
              className={`absolute top-0.5 bottom-0.5 w-3 -translate-x-1/2 rounded-full transition-all duration-75 ${
                match.matched ? 'bg-emerald-500 shadow-sm' : 'bg-amber-500'
              }`}
              style={{ left: `${needlePercent}%` }}
            />
          )}
        </div>
        <div className="mt-1 flex justify-between text-[10px] font-medium text-slate-400">
          <span>偏低 (-50¢)</span>
          <span className="text-emerald-600">精准区</span>
          <span>偏高 (+50¢)</span>
        </div>
      </div>

      {/* Hold-to-pass progress bar */}
      <div className="mt-3 flex items-center gap-3">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-emerald-500 transition-all duration-100"
            style={{ width: `${Math.round(holdProgress * 100)}%` }}
          />
        </div>
        <span className="text-[11px] font-semibold text-slate-500">
          稳住 {Math.round(holdProgress * 100)}%
        </span>
      </div>

      {/* Mini pitch stability trail */}
      {historyCents.length > 2 && (
        <div className="mt-3 h-10 w-full rounded-xl bg-slate-50 px-2 py-1">
          <svg viewBox="0 0 240 32" className="h-full w-full" preserveAspectRatio="none">
            <line x1="0" y1="16" x2="240" y2="16" stroke="#A7F3D0" strokeWidth="1.5" strokeDasharray="3 3" />
            <polyline
              fill="none"
              stroke="#10B981"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={historyCents
                .map((c, idx) => {
                  const x = (idx / Math.max(1, historyCents.length - 1)) * 240;
                  const y = 16 - (Math.max(-50, Math.min(50, c)) / 50) * 14;
                  return `${x.toFixed(1)},${y.toFixed(1)}`;
                })
                .join(' ')}
            />
          </svg>
        </div>
      )}
    </div>
  );
};
