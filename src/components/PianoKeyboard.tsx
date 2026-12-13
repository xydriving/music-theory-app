import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Cable, ChevronLeft, ChevronRight } from 'lucide-react';
import { isBlackKey, midiToJianpu, midiToNoteName } from '../lib/musicTheory';
import { pianoAudio } from '../lib/pianoAudio';
import { connectWebMidi } from '../lib/midi';

interface PianoKeyboardProps {
  startOctave?: number; // default 3 -> C3..B4 (2 octaves)
  octaveCount?: number; // default 2
  highlightedMidis?: number[];
  tonicMidi?: number;
  showLabels?: boolean;
  onPlayNote?: (midi: number) => void;
  enableKeyboardShortcuts?: boolean;
  enableWebMidi?: boolean;
}

const QWERTY_MAP: Record<string, number> = {
  a: 0,
  w: 1,
  s: 2,
  e: 3,
  d: 4,
  f: 5,
  t: 6,
  g: 7,
  y: 8,
  h: 9,
  u: 10,
  j: 11,
  k: 12,
  o: 13,
  l: 14,
  p: 15,
  ';': 16,
};

export const PianoKeyboard: React.FC<PianoKeyboardProps> = ({
  startOctave = 3,
  octaveCount = 2,
  highlightedMidis = [],
  tonicMidi = 60,
  showLabels = true,
  onPlayNote,
  enableKeyboardShortcuts = true,
  enableWebMidi = true,
}) => {
  const [baseOctave, setBaseOctave] = useState(startOctave);
  const [pressedMidis, setPressedMidis] = useState<Set<number>>(new Set());
  const [midiDevices, setMidiDevices] = useState<string[]>([]);
  const [midiSupported, setMidiSupported] = useState(false);

  const highlightSet = useMemo(() => new Set(highlightedMidis), [highlightedMidis]);

  const startMidi = (baseOctave + 1) * 12; // C3 = 48, C4 = 60
  const endMidi = startMidi + octaveCount * 12; // inclusive of top C

  const triggerNote = useCallback(
    (midi: number, velocity = 0.74) => {
      pianoAudio.playNote(midi, 1.15, 0, velocity);
      onPlayNote?.(midi);
      setPressedMidis((prev) => {
        const next = new Set(prev);
        next.add(midi);
        return next;
      });
      window.setTimeout(() => {
        setPressedMidis((prev) => {
          const next = new Set(prev);
          next.delete(midi);
          return next;
        });
      }, 240);
    },
    [onPlayNote]
  );

  // Desktop QWERTY shortcuts (mapped to C4 octave or baseOctave+1)
  useEffect(() => {
    if (!enableKeyboardShortcuts) return;
    const shortcutBase = (Math.min(4, baseOctave + (octaveCount > 1 ? 1 : 0)) + 1) * 12;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const offset = QWERTY_MAP[e.key.toLowerCase()];
      if (offset !== undefined) {
        triggerNote(shortcutBase + offset);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enableKeyboardShortcuts, baseOctave, octaveCount, triggerNote]);

  // Web MIDI digital piano / controller connection
  useEffect(() => {
    if (!enableWebMidi) return;
    let disconnect: (() => void) | null = null;
    void connectWebMidi({
      onNoteOn: (midi, vel) => triggerNote(midi, Math.max(0.35, vel)),
      onDeviceChange: (names) => setMidiDevices(names),
    }).then((conn) => {
      setMidiSupported(conn.supported);
      setMidiDevices(conn.devices);
      disconnect = conn.disconnect;
    });
    return () => {
      disconnect?.();
    };
  }, [enableWebMidi, triggerNote]);

  const whiteKeys: number[] = [];
  for (let m = startMidi; m <= endMidi; m++) {
    if (!isBlackKey(m)) whiteKeys.push(m);
  }

  return (
    <div className="rounded-2xl border border-slate-200/90 bg-white p-3 sm:p-4 shadow-xs">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-600">
            音区：{midiToNoteName(startMidi)} – {midiToNoteName(endMidi)}
          </span>
          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50">
            <button
              type="button"
              disabled={baseOctave <= 2}
              onClick={() => setBaseOctave((o) => Math.max(2, o - 1))}
              className="p-1 text-slate-600 hover:text-emerald-600 disabled:opacity-35"
              title="低八度"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="px-1.5 text-xs font-medium text-slate-600">C{baseOctave}</span>
            <button
              type="button"
              disabled={baseOctave >= 5}
              onClick={() => setBaseOctave((o) => Math.min(5, o + 1))}
              className="p-1 text-slate-600 hover:text-emerald-600 disabled:opacity-35"
              title="高八度"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs">
          {midiDevices.length > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 font-medium text-emerald-700">
              <Cable className="h-3.5 w-3.5" />
              MIDI 已连: {midiDevices[0]}
            </span>
          ) : midiSupported ? (
            <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-500">
              <Cable className="h-3.5 w-3.5" />
              支持直连电钢/MIDI · 电脑可用 A–K 键弹奏
            </span>
          ) : (
            <span className="text-slate-400">轻触琴键即可发声</span>
          )}
        </div>
      </div>

      {/* Scrollable Piano Keys */}
      <div className="overflow-x-auto piano-scroll pb-1">
        <div
          className="relative flex select-none"
          style={{ minWidth: `${whiteKeys.length * 40}px`, height: '148px' }}
        >
          {whiteKeys.map((midi) => {
            const isPressed = pressedMidis.has(midi);
            const isHighlighted = highlightSet.has(midi);
            const hasSharpRight = isBlackKey(midi + 1) && midi + 1 <= endMidi;
            const jp = midiToJianpu(midi, tonicMidi);
            const noteName = midiToNoteName(midi);

            const blackMidi = midi + 1;
            const blackPressed = pressedMidis.has(blackMidi);
            const blackHighlighted = highlightSet.has(blackMidi);

            return (
              <div key={midi} className="relative flex-1 min-w-[40px]">
                {/* White Key */}
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    triggerNote(midi);
                  }}
                  className={`flex h-full w-full flex-col items-center justify-end rounded-b-xl border border-slate-200 pb-2 transition-colors ${
                    isPressed
                      ? 'bg-emerald-200 border-emerald-400'
                      : isHighlighted
                      ? 'bg-emerald-50 border-emerald-400 ring-1 ring-inset ring-emerald-300'
                      : 'bg-white hover:bg-slate-50'
                  }`}
                >
                  {isHighlighted && (
                    <span className="mb-1 h-2 w-2 rounded-full bg-emerald-500" />
                  )}
                  {showLabels && (
                    <>
                      <span
                        className={`text-xs font-bold leading-none ${
                          midi === 60
                            ? 'text-amber-600'
                            : isHighlighted
                            ? 'text-emerald-700'
                            : 'text-slate-700'
                        }`}
                      >
                        {jp.display}
                      </span>
                      <span className="mt-0.5 text-[10px] text-slate-400">{noteName}</span>
                    </>
                  )}
                </button>

                {/* Black Key positioned over right seam */}
                {hasSharpRight && (
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      triggerNote(blackMidi);
                    }}
                    className={`absolute top-0 -right-[32%] z-10 flex h-[60%] w-[64%] flex-col items-center justify-end rounded-b-lg border pb-1.5 shadow-sm transition-colors ${
                      blackPressed
                        ? 'bg-emerald-500 border-emerald-600 text-white'
                        : blackHighlighted
                        ? 'bg-emerald-600 border-emerald-700 text-white'
                        : 'bg-slate-800 border-slate-900 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {showLabels && (
                      <span className="text-[9px] font-medium leading-none">
                        {midiToNoteName(blackMidi).replace(/\d+$/, '')}
                      </span>
                    )}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
