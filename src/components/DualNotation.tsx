import React, { useEffect, useRef } from 'react';
import {
  Accidental,
  Dot,
  Formatter,
  GhostNote,
  Renderer,
  Stave,
  StaveConnector,
  StaveNote,
  Voice,
} from 'vexflow';
import type { MelodyNote, NotationMode } from '../types';
import { midiToJianpu, midiToNoteName, midiToVexKey } from '../lib/musicTheory';
import {
  assignNoteToStaff,
  beatsToVexDuration,
  computeExpandedViewBox,
  computeStaffLayout,
  formatJianpuOctaveDots,
  type SingleStaffClef,
  type StaffClef,
  type SvgBox,
} from '../lib/staffLayout';

interface DualNotationProps {
  notes: MelodyNote[];
  tonicMidi?: number;
  clef?: StaffClef;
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

function createVexNote(
  note: MelodyNote,
  idx: number,
  clef: SingleStaffClef,
  preferFlat: boolean,
  activeIndex: number,
  passedIndices?: Set<number>
): StaveNote {
  const { duration, dotted } = beatsToVexDuration(note.beats);
  const vexDuration = dotted ? `${duration}d` : duration;

  if (note.rest) {
    const restNote = new StaveNote({
      clef,
      keys: [clef === 'bass' ? 'd/3' : 'b/4'],
      duration: `${vexDuration}r`,
    });
    if (dotted) {
      Dot.buildAndAttach([restNote], { all: true });
    }
    return restNote;
  }

  const { key, accidental } = midiToVexKey(note.midi, preferFlat);
  const staveNote = new StaveNote({
    clef,
    keys: [key],
    duration: vexDuration,
    auto_stem: true,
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
}

function jianpuDurationSuffix(beats: number): string {
  if (beats >= 4) return ' - - -';
  if (beats >= 3) return ' - -';
  if (beats >= 2) return ' -';
  if (beats >= 1.5) return '.';
  return '';
}

function getClefLabel(clef: StaffClef): string {
  if (clef === 'grand') return '钢琴大谱表 (高低音)';
  if (clef === 'bass') return '低音谱号 (钢琴左手)';
  return '高音谱号';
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
    if (mode === 'jianpu' || !containerRef.current) return;

    const el = containerRef.current;
    el.innerHTML = '';
    if (notes.length === 0) return;

    const layout = computeStaffLayout(notes, clef, {
      compact,
      preferFlat,
      hasTimeSignature: Boolean(timeSignature),
    });

    try {
      const renderer = new Renderer(el, Renderer.Backends.SVG);
      renderer.resize(layout.width, layout.height);
      const context = renderer.getContext();

      if (clef === 'grand' && layout.bottomStaveY !== null) {
        const trebleStave = new Stave(layout.staveX, layout.topStaveY, layout.staveWidth);
        trebleStave.addClef('treble');
        if (timeSignature) {
          trebleStave.addTimeSignature(timeSignature);
        }

        const bassStave = new Stave(layout.staveX, layout.bottomStaveY, layout.staveWidth);
        bassStave.addClef('bass');
        if (timeSignature) {
          bassStave.addTimeSignature(timeSignature);
        }

        const noteStartX = Math.max(trebleStave.getNoteStartX(), bassStave.getNoteStartX());
        trebleStave.setNoteStartX(noteStartX);
        bassStave.setNoteStartX(noteStartX);

        trebleStave.setContext(context).draw();
        bassStave.setContext(context).draw();

        new StaveConnector(trebleStave, bassStave)
          .setType(StaveConnector.type.BRACE)
          .setContext(context)
          .draw();
        new StaveConnector(trebleStave, bassStave)
          .setType(StaveConnector.type.SINGLE_LEFT)
          .setContext(context)
          .draw();
        new StaveConnector(trebleStave, bassStave)
          .setType(StaveConnector.type.SINGLE_RIGHT)
          .setContext(context)
          .draw();

        const trebleTickables: Array<StaveNote | GhostNote> = [];
        const bassTickables: Array<StaveNote | GhostNote> = [];

        notes.forEach((n, idx) => {
          const { duration, dotted } = beatsToVexDuration(n.beats);
          const vexDuration = dotted ? `${duration}d` : duration;

          if (n.rest) {
            trebleTickables.push(
              createVexNote(n, idx, 'treble', preferFlat, activeIndex, passedIndices)
            );
            bassTickables.push(
              createVexNote(n, idx, 'bass', preferFlat, activeIndex, passedIndices)
            );
            return;
          }

          if (assignNoteToStaff(n.midi, 'grand') === 'treble') {
            trebleTickables.push(
              createVexNote(n, idx, 'treble', preferFlat, activeIndex, passedIndices)
            );
            bassTickables.push(new GhostNote({ duration: vexDuration }));
          } else {
            trebleTickables.push(new GhostNote({ duration: vexDuration }));
            bassTickables.push(
              createVexNote(n, idx, 'bass', preferFlat, activeIndex, passedIndices)
            );
          }
        });

        const trebleVoice = new Voice({ num_beats: 4, beat_value: 4 })
          .setStrict(false)
          .setStave(trebleStave)
          .addTickables(trebleTickables)
          .preFormat();

        const bassVoice = new Voice({ num_beats: 4, beat_value: 4 })
          .setStrict(false)
          .setStave(bassStave)
          .addTickables(bassTickables)
          .preFormat();

        const noteEndX = Math.min(trebleStave.getNoteEndX(), bassStave.getNoteEndX());
        const formatWidth = Math.max(140, noteEndX - noteStartX - 18);

        new Formatter()
          .joinVoices([trebleVoice])
          .joinVoices([bassVoice])
          .format([trebleVoice, bassVoice], formatWidth);

        trebleVoice.draw(context, trebleStave);
        bassVoice.draw(context, bassStave);
      } else {
        const singleClef: SingleStaffClef = clef === 'bass' ? 'bass' : 'treble';
        const stave = new Stave(layout.staveX, layout.topStaveY, layout.staveWidth);
        stave.addClef(singleClef);
        if (timeSignature) {
          stave.addTimeSignature(timeSignature);
        }
        stave.setContext(context).draw();

        const vexNotes = notes.map((n, idx) =>
          createVexNote(n, idx, singleClef, preferFlat, activeIndex, passedIndices)
        );

        const voice = new Voice({ num_beats: 4, beat_value: 4 })
          .setStrict(false)
          .setStave(stave)
          .addTickables(vexNotes)
          .preFormat();

        const formatWidth = Math.max(140, stave.getNoteEndX() - stave.getNoteStartX() - 18);
        new Formatter().joinVoices([voice]).format([voice], formatWidth);
        voice.draw(context, stave);
      }

      const svg = el.querySelector('svg');
      if (svg) {
        svg.style.display = 'block';
        let bbox: SvgBox | null = null;
        try {
          const raw = svg.getBBox();
          bbox = { x: raw.x, y: raw.y, width: raw.width, height: raw.height };
        } catch {
          bbox = null;
        }
        const viewBox = computeExpandedViewBox(
          layout.width,
          layout.height,
          bbox,
          8,
          compact ? 10 : 12
        );
        svg.setAttribute(
          'viewBox',
          `${viewBox.x} ${viewBox.y} ${viewBox.width} ${viewBox.height}`
        );
        svg.setAttribute('width', String(viewBox.width));
        svg.setAttribute('height', String(viewBox.height));
        svg.style.width = `${viewBox.width}px`;
        svg.style.height = `${viewBox.height}px`;
      }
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
            {getClefLabel(clef)}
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
              const dots = n.rest ? { upper: '', lower: '' } : formatJianpuOctaveDots(jp.octaveDots);
              const isActive = idx === activeIndex;
              const isPassed = passedIndices?.has(idx);
              const isEighth = n.beats < 1;

              return (
                <button
                  key={`${idx}-${n.midi}`}
                  type="button"
                  onClick={() => onNoteClick?.(n, idx)}
                  title={n.rest ? '休止符' : `点击试听 ${midiToNoteName(n.midi, preferFlat)}`}
                  className={`group flex min-w-[44px] flex-col items-center justify-center rounded-xl border px-2 py-1.5 transition ${
                    isActive
                      ? 'border-emerald-500 bg-emerald-50 text-emerald-800 ring-2 ring-emerald-200 scale-[1.03]'
                      : isPassed
                      ? 'border-emerald-200 bg-emerald-50/50 text-emerald-700'
                      : 'border-slate-200/80 bg-slate-50/70 text-slate-700 hover:border-emerald-300 hover:bg-emerald-50/40'
                  }`}
                >
                  {/* Upper octave dot */}
                  <span className="h-2.5 whitespace-nowrap text-[10px] leading-none tracking-[-0.04em] text-emerald-600">
                    {dots.upper}
                  </span>
                  <span
                    className={`text-base font-bold leading-tight ${
                      isEighth ? 'underline decoration-2 underline-offset-2' : ''
                    }`}
                  >
                    {n.rest ? '0' : `${jp.display}${jianpuDurationSuffix(n.beats)}`}
                  </span>
                  {/* Lower octave dot */}
                  <span className="h-2.5 whitespace-nowrap text-[10px] leading-none tracking-[-0.04em] text-emerald-600">
                    {dots.lower}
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
