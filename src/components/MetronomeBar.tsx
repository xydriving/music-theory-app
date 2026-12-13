import React, { useEffect, useRef, useState } from 'react';
import { Minus, Pause, Play, Plus } from 'lucide-react';
import { pianoAudio } from '../lib/pianoAudio';

interface MetronomeBarProps {
  bpm: number;
  onBpmChange: (bpm: number) => void;
  beatsPerBar?: number;
  compact?: boolean;
  onBeat?: (beatIndex: number) => void;
}

export const MetronomeBar: React.FC<MetronomeBarProps> = ({
  bpm,
  onBpmChange,
  beatsPerBar = 4,
  compact = false,
  onBeat,
}) => {
  const [running, setRunning] = useState(false);
  const [currentBeat, setCurrentBeat] = useState(-1);
  const beatRef = useRef(0);
  const tapTimesRef = useRef<number[]>([]);

  useEffect(() => {
    if (!running) {
      setCurrentBeat(-1);
      beatRef.current = 0;
      return;
    }

    const tick = () => {
      const idx = beatRef.current % beatsPerBar;
      pianoAudio.playMetronomeClick(idx === 0);
      setCurrentBeat(idx);
      onBeat?.(idx);
      beatRef.current += 1;
    };

    tick();
    const intervalMs = Math.round(60000 / Math.max(40, Math.min(200, bpm)));
    const id = window.setInterval(tick, intervalMs);
    return () => window.clearInterval(id);
  }, [running, bpm, beatsPerBar, onBeat]);

  const handleTapTempo = () => {
    const now = performance.now();
    const prev = tapTimesRef.current.filter((t) => now - t < 2500);
    prev.push(now);
    tapTimesRef.current = prev.slice(-4);
    if (prev.length >= 2) {
      let sum = 0;
      for (let i = 1; i < prev.length; i++) sum += prev[i] - prev[i - 1];
      const avgMs = sum / (prev.length - 1);
      const nextBpm = Math.round(Math.max(45, Math.min(180, 60000 / avgMs)));
      onBpmChange(nextBpm);
    }
  };

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/90 bg-white ${
        compact ? 'px-3 py-2' : 'px-4 py-3'
      } shadow-xs`}
    >
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={() => {
            pianoAudio.unlock();
            setRunning((r) => !r);
          }}
          className={`btn-tactile flex h-9 w-9 items-center justify-center rounded-xl font-semibold text-white shadow-xs ${
            running
              ? 'bg-amber-500 border-b-2 border-amber-600'
              : 'bg-emerald-500 border-b-2 border-emerald-600 hover:bg-emerald-600'
          }`}
          title={running ? '暂停节拍器' : '启动节拍器'}
        >
          {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
        </button>

        <div className="flex items-center gap-1.5">
          {Array.from({ length: beatsPerBar }).map((_, idx) => (
            <span
              key={idx}
              className={`h-2.5 w-2.5 rounded-full transition-transform ${
                currentBeat === idx
                  ? idx === 0
                    ? 'bg-amber-500 scale-125'
                    : 'bg-emerald-500 scale-125'
                  : 'bg-slate-200'
              }`}
            />
          ))}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onBpmChange(Math.max(45, bpm - 4))}
          className="rounded-lg border border-slate-200 p-1 text-slate-600 hover:bg-slate-50"
          aria-label="减速"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <span className="min-w-[66px] text-center text-sm font-bold text-slate-700">
          {bpm} <span className="text-[11px] font-normal text-slate-400">BPM</span>
        </span>
        <button
          type="button"
          onClick={() => onBpmChange(Math.min(180, bpm + 4))}
          className="rounded-lg border border-slate-200 p-1 text-slate-600 hover:bg-slate-50"
          aria-label="加速"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={handleTapTempo}
          className="rounded-lg bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-200"
        >
          测速
        </button>
      </div>
    </div>
  );
};
