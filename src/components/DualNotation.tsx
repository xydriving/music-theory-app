import React, { useEffect, useRef } from 'react';
import { Accidental, Dot, Formatter, Renderer, Stave, StaveNote, Voice } from 'vexflow';
import type { MelodyNote, NotationMode } from '../types';
import { midiToJianpu, midiToNoteName, midiToVexKey } from '../lib/musicTheory';

interface DualNotationProps {
  notes: MelodyNote[];
  tonicMidi?: number;
  clef?: 'treble' | 'bass';
  timeSignature?: string;
  keyName?: string;
  mode: NotationMode;
  onModeChange?: (mode: NotationMode) => void;
  activeIndex?: number;
  passedIndices?: Set<number>;
  onNoteClick?: (note: MelodyNote, index: number) => void;
  preferFlat?: boolean;
  compact?: boolean;
}

function beatsToVexDuration(beats: number): { duration: string; dotted: boolean } {
  if (beats >= 4) return { duration: 'w', dotted: false };
  if (beats >= 3) return { duration: 'h', dotted: true };
  if (beats >= 2) return { duration: 'h', dotted: false };
  if (beats >= 1.5) return { duration: 'q', dotted: true };
  if (beats >= 1) return { duration: 'q', dotted: false };
  return { duration: '8', dotted: false };
}

function jianpuDurationSuffix(beats: number): string {
  if (beats >= 4) return ' - - -';
  if (beats >= 3) return ' - -';
  if (beats >= 2) return ' -';
  if (beats >= 1.5) return '.';
  return '';
}

export const DualNotation: React.FC<DualNotationProps> = ({
  notes,
  tonicMidi = 60,
  clef = 'treble',
  timeSignature,
  keyName,
  mode,
  onModeChange,
  activeIndex = -1,
  passedIndices,
  onNoteClick,
  preferFlat = false,
  compact = false,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (mode === 'jianpu' || !containerRef.current || notes.length === 0) return;

    const el = containerRef.current;
    el.innerHTML = '';

    const noteSpacing = compact ? 44 : 52;
    const width = Math.max(320, notes.length * noteSpacing + 92);
    const height = compact ? 114 : 130;

    try {
      const renderer = new Renderer(el, Renderer.Backends.SVG);
      renderer.resize(width, height);
      const context = renderer.getContext();

      const stave = new Stave(12, compact ? 8 : 14, width - 24);
      stave.addClef(clef);
      if (timeSignature) {
        stave.addTimeSignature(timeSignature);
      }
      stave.setContext(context).draw();

      const vexNotes = notes.map((n, idx) => {
        const { duration, dotted } = beatsToVexDuration(n.beats);
        if (n.rest) {
          return new StaveNote({
            clef,
            keys: [clef === 'bass' ? 'd/3' : 'b/4'],
            duration: `${duration}r`,
          });
        }
        const { key, accidental } = midiToVexKey(n.midi, preferFlat);
        const staveNote = new StaveNote({
          clef,
          keys: [key],
          duration,
        });
        if (accidental) {
          staveNote.addModifier(new Accidental(accidental), 0);
        }
        if (dotted) {
          Dot.buildAndAttach([staveNote], { all: true });
        }
        if (idx === activeIndex) {
          staveNote.setStyle({ fillStyle: '#059669', strokeStyle: '#059669' });
        } else if (passedIndices?.has(idx)) {
          staveNote.setStyle({ fillStyle: '#10B981', strokeStyle: '#10B981' });
        } else {
          staveNote.setStyle({ fillStyle: '#1E293B', strokeStyle: '#1E293B' });
        }
        return staveNote;
      });

      const voice = new Voice({ num_beats: 4, beat_value: 4 }).setStrict(false);
      voice.addTickables(vexNotes);

      new Formatter().joinVoices([voice]).format([voice], width - 110);
      voice.draw(context, stave);
    } catch {
      // Fallback safely if container unmounts mid-render
    }
  }, [notes, clef, timeSignature, mode, activeIndex, passedIndices, preferFlat, compact]);

  return (
    <div className="rounded-2xl border border-slate-200/90 bg-white p-3 sm:p-4 shadow-xs">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
          {keyName && (
            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-emerald-700 font-semibold">
              {keyName}
            </span>
          )}
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-600">
            {clef === 'bass' ? '低音谱号 (钢琴左手)' : '高音谱号'}
          </span>
          {timeSignature && (
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">
              {timeSignature} 拍
            </span>
          )}
        </div>

        {onModeChange && (
          <div className="inline-flex rounded-xl bg-slate-100 p-0.5 text-xs">
            {(
              [
                ['dual', '双谱对照'],
                ['staff', '五线谱'],
                ['jianpu', '简谱'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => onModeChange(val)}
                className={`rounded-lg px-2.5 py-1 font-medium transition ${
                  mode === val
                    ? 'bg-white text-emerald-700 shadow-xs'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Standard VexFlow Five-Line Staff */}
      {mode !== 'jianpu' && (
        <div className="overflow-x-auto piano-scroll pb-1">
          <div ref={containerRef} className="min-w-[300px]" />
        </div>
      )}

      {/* Movable-Do Jianpu & Solfege strip */}
      {mode !== 'staff' && (
        <div className="mt-1 overflow-x-auto piano-scroll">
          <div className="flex items-stretch gap-1.5 pb-1">
            {notes.map((n, idx) => {
              const jp = midiToJianpu(n.midi, tonicMidi);
              const isActive = idx === activeIndex;
              const isPassed = passedIndices?.has(idx);
              const isEighth = n.beats < 1;

              return (
                <button
                  key={`${idx}-${n.midi}`}
                  type="button"
                  onClick={() => onNoteClick?.(n, idx)}
                  title={`点击试听 ${midiToNoteName(n.midi, preferFlat)}`}
                  className={`group flex min-w-[44px] flex-col items-center justify-center rounded-xl border px-2 py-1.5 transition ${
                    isActive
                      ? 'border-emerald-500 bg-emerald-50 text-emerald-800 ring-2 ring-emerald-200 scale-[1.03]'
                      : isPassed
                      ? 'border-emerald-200 bg-emerald-50/50 text-emerald-700'
                      : 'border-slate-200/80 bg-slate-50/70 text-slate-700 hover:border-emerald-300 hover:bg-emerald-50/40'
                  }`}
                >
                  {/* Upper octave dot */}
                  <span className="h-2 text-[10px] leading-none text-emerald-600">
                    {jp.octaveDots > 0 ? '•'.repeat(Math.min(2, jp.octaveDots)) : ''}
                  </span>
                  <span
                    className={`text-base font-bold leading-tight ${
                      isEighth ? 'underline decoration-2 underline-offset-2' : ''
                    }`}
                  >
                    {n.rest ? '0' : `${jp.display}${jianpuDurationSuffix(n.beats)}`}
                  </span>
                  {/* Lower octave dot */}
                  <span className="h-2 text-[10px] leading-none text-emerald-600">
                    {jp.octaveDots < 0 ? '•'.repeat(Math.min(2, Math.abs(jp.octaveDots))) : ''}
                  </span>
                  <span className="mt-0.5 text-[11px] font-medium text-slate-400 group-hover:text-emerald-600">
                    {n.rest ? '休' : jp.solfege}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
