import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Award,
  CheckCircle2,
  Drum,
  Headphones,
  Piano,
  RotateCcw,
  Sparkles,
  Target,
  Volume2,
  XCircle,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import {
  CHORD_TYPES,
  COMMON_PROGRESSIONS,
  INTERVAL_DEFS,
  SCALE_DEGREES,
  midiToNoteName,
} from '../lib/musicTheory';
import { pianoAudio } from '../lib/pianoAudio';
import type { MistakeStat } from '../types';

type EarDrillMode = 'degree' | 'interval' | 'triad' | 'seventh' | 'rhythm';

interface EarQuestion {
  key: string;
  label: string;
  category: 'degree' | 'interval' | 'triad' | 'seventh';
  rootMidi: number;
  answerId: string;
  hint: string;
  isWeakFocus: boolean;
  playTarget: () => void;
  playOption: (optionId: string) => void;
  options: Array<{ id: string; title: string; sub: string }>;
}

function pickWeighted<T>(items: T[], getWeight: (item: T) => number): { picked: T; isWeak: boolean } {
  const weights = items.map((it) => Math.max(1, getWeight(it)));
  const total = weights.reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (let i = 0; i < items.length; i++) {
    r -= weights[i];
    if (r <= 0) {
      return { picked: items[i], isWeak: weights[i] > 1.8 };
    }
  }
  return { picked: items[0], isWeak: false };
}

function weaknessWeight(stats: Record<string, MistakeStat>, key: string): number {
  const s = stats[key];
  if (!s || s.correct + s.wrong === 0) return 1.2;
  const errRate = (s.wrong + 0.5) / (s.correct + s.wrong + 1);
  return 1 + errRate * 4;
}

export const EarTrainingPage: React.FC = () => {
  const { data, activeStage, recordEarAnswer, recordPracticeMinutes, showToast } = useAppStore();

  const defaultMode: EarDrillMode =
    activeStage === 1 ? 'degree' : activeStage === 2 ? 'interval' : activeStage === 3 ? 'triad' : 'seventh';

  const [mode, setMode] = useState<EarDrillMode>(defaultMode);
  const [intervalPlayStyle, setIntervalPlayStyle] = useState<'melodic' | 'harmonic'>('melodic');
  const [question, setQuestion] = useState<EarQuestion | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [combo, setCombo] = useState(0);
  const [roundCount, setRoundCount] = useState(0);
  const [roundCorrect, setRoundCorrect] = useState(0);

  // Rhythm tap test state
  const [rhythmBpm, setRhythmBpm] = useState(76);
  const [rhythmActive, setRhythmActive] = useState(false);
  const [rhythmBeat, setRhythmBeat] = useState(-1);
  const [tapOffsets, setTapOffsets] = useState<number[]>([]);
  const lastBeatTimeRef = useRef<number>(0);
  const rhythmIntervalRef = useRef<number | null>(null);

  const buildQuestion = useCallback(
    (targetMode: EarDrillMode): EarQuestion | null => {
      if (targetMode === 'rhythm') return null;

      if (targetMode === 'degree') {
        const tonic = 60; // C4
        const { picked, isWeak } = pickWeighted(SCALE_DEGREES, (d) =>
          weaknessWeight(data.mistakeStats, `degree:${d.degree}`)
        );
        return {
          key: `degree:${picked.degree}`,
          label: `音级 ${picked.jianpu} (${picked.solfege})`,
          category: 'degree',
          rootMidi: tonic,
          answerId: String(picked.degree),
          hint: `${picked.name}：${picked.feel}`,
          isWeakFocus: isWeak,
          playTarget: () => {
            pianoAudio.playTonicCadence(tonic);
            pianoAudio.playNote(tonic + picked.semitone, 1.3, 1.25, 0.8);
          },
          playOption: (optId) => {
            const deg = SCALE_DEGREES.find((d) => String(d.degree) === optId);
            if (deg) pianoAudio.playNote(tonic + deg.semitone, 1.1, 0, 0.78);
          },
          options: SCALE_DEGREES.map((d) => ({
            id: String(d.degree),
            title: d.jianpu,
            sub: d.solfege,
          })),
        };
      }

      if (targetMode === 'interval') {
        const maxStage = activeStage <= 1 ? 1 : activeStage === 2 ? 2 : 3;
        const pool = INTERVAL_DEFS.filter((iv) => iv.stage <= maxStage);
        const { picked, isWeak } = pickWeighted(pool, (iv) =>
          weaknessWeight(data.mistakeStats, `interval:${iv.semitones}`)
        );
        const roots = [55, 57, 60, 62, 64, 65];
        const root = roots[Math.floor(Math.random() * roots.length)];
        return {
          key: `interval:${picked.semitones}`,
          label: picked.name,
          category: 'interval',
          rootMidi: root,
          answerId: String(picked.semitones),
          hint: `${picked.character} · 锚点：${picked.anchorSong}`,
          isWeakFocus: isWeak,
          playTarget: () => pianoAudio.playInterval(root, picked.semitones, intervalPlayStyle),
          playOption: (optId) => pianoAudio.playInterval(root, Number(optId), intervalPlayStyle),
          options: pool.map((iv) => ({
            id: String(iv.semitones),
            title: iv.name,
            sub: `${iv.semitones} 半音`,
          })),
        };
      }

      if (targetMode === 'triad') {
        const pool = CHORD_TYPES.filter((c) => c.category === 'triad');
        const { picked, isWeak } = pickWeighted(pool, (c) =>
          weaknessWeight(data.mistakeStats, `triad:${c.id}`)
        );
        const roots = [53, 55, 57, 60, 62, 64];
        const root = roots[Math.floor(Math.random() * roots.length)];
        return {
          key: `triad:${picked.id}`,
          label: picked.name,
          category: 'triad',
          rootMidi: root,
          answerId: picked.id,
          hint: `根音 ${midiToNoteName(root)} · 色彩：${picked.color}`,
          isWeakFocus: isWeak,
          playTarget: () =>
            pianoAudio.playChord(
              picked.intervals.map((iv) => root + iv),
              1.6,
              0.045
            ),
          playOption: (optId) => {
            const c = pool.find((x) => x.id === optId);
            if (c) pianoAudio.playChord(c.intervals.map((iv) => root + iv), 1.4, 0.045);
          },
          options: pool.map((c) => ({
            id: c.id,
            title: c.name,
            sub: c.symbol,
          })),
        };
      }

      // Seventh chords & classic progressions
      const pool = CHORD_TYPES.filter((c) => c.category === 'seventh');
      const { picked, isWeak } = pickWeighted(pool, (c) =>
        weaknessWeight(data.mistakeStats, `seventh:${c.id}`)
      );
      const roots = [53, 55, 57, 60, 62];
      const root = roots[Math.floor(Math.random() * roots.length)];
      return {
        key: `seventh:${picked.id}`,
        label: picked.name,
        category: 'seventh',
        rootMidi: root,
        answerId: picked.id,
        hint: `根音 ${midiToNoteName(root)} · ${picked.color}`,
        isWeakFocus: isWeak,
        playTarget: () =>
          pianoAudio.playChord(
            picked.intervals.map((iv) => root + iv),
            1.7,
            0.04
          ),
        playOption: (optId) => {
          const c = pool.find((x) => x.id === optId);
          if (c) pianoAudio.playChord(c.intervals.map((iv) => root + iv), 1.5, 0.04);
        },
        options: pool.map((c) => ({
          id: c.id,
          title: c.name,
          sub: c.symbol,
        })),
      };
    },
    [activeStage, data.mistakeStats, intervalPlayStyle]
  );

  const nextQuestion = useCallback(
    (autoPlay = true, targetMode: EarDrillMode = mode) => {
      pianoAudio.stopScheduled();
      const q = buildQuestion(targetMode);
      setQuestion(q);
      setSelectedId(null);
      if (q && autoPlay) {
        window.setTimeout(() => q.playTarget(), 120);
      }
    },
    [buildQuestion, mode]
  );

  useEffect(() => {
    if (mode !== 'rhythm') {
      const q = buildQuestion(mode);
      setQuestion(q);
      setSelectedId(null);
    }
    return () => {
      if (rhythmIntervalRef.current) window.clearInterval(rhythmIntervalRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, intervalPlayStyle]);

  const handleSelectOption = (optionId: string) => {
    if (!question || selectedId !== null) return;
    setSelectedId(optionId);
    const isCorrect = optionId === question.answerId;
    recordEarAnswer(question.key, question.label, question.category, isCorrect);
    setRoundCount((c) => c + 1);
    if (isCorrect) {
      setRoundCorrect((c) => c + 1);
      setCombo((c) => c + 1);
      pianoAudio.playFeedback('correct');
    } else {
      setCombo(0);
      pianoAudio.playFeedback('wrong');
    }

    if (roundCount + 1 === 5) {
      showToast('完成 5 题快速练耳！已自动点亮今日晨间任务 ✓');
    }
  };

  const handleCompareWrong = () => {
    if (!question || !selectedId) return;
    question.playOption(selectedId);
    window.setTimeout(() => {
      question.playTarget();
    }, 1150);
  };

  // Rhythm Tap Trainer
  const startRhythm = () => {
    pianoAudio.unlock();
    if (rhythmActive) {
      if (rhythmIntervalRef.current) window.clearInterval(rhythmIntervalRef.current);
      setRhythmActive(false);
      setRhythmBeat(-1);
      return;
    }
    setTapOffsets([]);
    setRhythmActive(true);
    let beatIdx = 0;
    const periodMs = 60000 / rhythmBpm;
    const tick = () => {
      lastBeatTimeRef.current = performance.now();
      const pos = beatIdx % 4;
      setRhythmBeat(pos);
      pianoAudio.playMetronomeClick(pos === 0);
      beatIdx++;
    };
    tick();
    rhythmIntervalRef.current = window.setInterval(tick, periodMs);
  };

  const handleRhythmTap = useCallback(() => {
    if (!rhythmActive || lastBeatTimeRef.current === 0) return;
    const periodMs = 60000 / rhythmBpm;
    const elapsed = performance.now() - lastBeatTimeRef.current;
    // Distance to nearest beat (previous or next)
    const offset = elapsed > periodMs / 2 ? elapsed - periodMs : elapsed;
    setTapOffsets((prev) => {
      const next = [...prev, Math.round(offset)].slice(-12);
      if (next.length === 8) {
        recordPracticeMinutes(3, 'morning-ear');
        showToast('节奏跟拍完成 8 拍，已计入今日打卡！');
      }
      return next;
    });
  }, [rhythmActive, rhythmBpm, recordPracticeMinutes, showToast]);

  useEffect(() => {
    if (mode !== 'rhythm') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        handleRhythmTap();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, handleRhythmTap]);

  const weakItems = useMemo(() => {
    return Object.values(data.mistakeStats)
      .filter((s) => s.wrong > 0)
      .sort((a, b) => b.wrong / (b.correct + b.wrong) - a.wrong / (a.correct + a.wrong))
      .slice(0, 5);
  }, [data.mistakeStats]);

  const avgTapAbs =
    tapOffsets.length > 0
      ? Math.round(tapOffsets.reduce((acc, v) => acc + Math.abs(v), 0) / tapOffsets.length)
      : null;

  return (
    <div className="space-y-5 animate-pop">
      {/* Header + Mode Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">听音与节奏训练</h2>
          <p className="text-xs text-slate-500">每天 5 题自动完成晨间敏耳 · 系统自动加权薄弱项</p>
        </div>
        <div className="flex items-center gap-2 text-xs font-bold">
          <span className="rounded-full bg-emerald-50 px-3 py-1 text-emerald-700">
            本轮 {roundCorrect}/{roundCount}
          </span>
          {combo >= 2 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-amber-700 animate-pop">
              <Sparkles className="h-3.5 w-3.5" /> {combo} 连击
            </span>
          )}
        </div>
      </div>

      {/* Mode Pills */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            ['degree', '音级 (1–7)', '阶段 1'],
            ['interval', '音程听辨', '阶段 1–3'],
            ['triad', '三和弦色彩', '阶段 3'],
            ['seventh', '七和弦听辨', '阶段 4+'],
            ['rhythm', '节奏跟拍', '全阶段'],
          ] as const
        ).map(([id, label, hint]) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              if (rhythmIntervalRef.current) window.clearInterval(rhythmIntervalRef.current);
              setRhythmActive(false);
              setMode(id);
            }}
            className={`rounded-2xl border px-3.5 py-2 text-xs font-bold transition ${
              mode === id
                ? 'border-emerald-500 bg-emerald-500 text-white shadow-xs'
                : 'border-slate-200 bg-white text-slate-600 hover:border-emerald-300 hover:bg-emerald-50/40'
            }`}
          >
            <span>{label}</span>
            <span className={`ml-1.5 text-[10px] ${mode === id ? 'text-emerald-100' : 'text-slate-400'}`}>
              {hint}
            </span>
          </button>
        ))}
      </div>

      {/* Main Quiz Area */}
      {mode !== 'rhythm' && question && (
        <section className="rounded-3xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-3 py-1 text-xs font-bold text-sky-700">
                <Headphones className="h-3.5 w-3.5" />
                {mode === 'degree'
                  ? '先听主音定调，再辨认随后的单音'
                  : mode === 'interval'
                  ? '听辨两个音之间的音程距离'
                  : mode === 'triad'
                  ? '听辨三和弦的明暗色彩'
                  : '听辨四类常见七和弦'}
              </span>
              {question.isWeakFocus && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-700">
                  <Target className="h-3 w-3" /> 薄弱项强化
                </span>
              )}
            </div>

            {mode === 'interval' && (
              <div className="inline-flex rounded-xl bg-slate-100 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setIntervalPlayStyle('melodic')}
                  className={`rounded-lg px-2.5 py-1 font-semibold ${
                    intervalPlayStyle === 'melodic' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-500'
                  }`}
                >
                  旋律音程 (先后)
                </button>
                <button
                  type="button"
                  onClick={() => setIntervalPlayStyle('harmonic')}
                  className={`rounded-lg px-2.5 py-1 font-semibold ${
                    intervalPlayStyle === 'harmonic' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-500'
                  }`}
                >
                  和声音程 (同时)
                </button>
              </div>
            )}
          </div>

          {/* Playback controls */}
          <div className="flex flex-wrap items-center justify-center gap-3 py-4">
            <button
              type="button"
              onClick={() => {
                pianoAudio.unlock();
                question.playTarget();
              }}
              className="btn-tactile inline-flex items-center gap-2.5 rounded-2xl bg-sky-500 border-b-4 border-sky-600 px-7 py-3.5 text-base font-extrabold text-white shadow-sm hover:bg-sky-600"
            >
              <Volume2 className="h-5 w-5" />
              播放本题声音
            </button>

            {mode === 'degree' && (
              <button
                type="button"
                onClick={() => {
                  pianoAudio.unlock();
                  pianoAudio.playTonicCadence(question.rootMidi);
                }}
                className="btn-tactile inline-flex items-center gap-1.5 rounded-2xl border border-slate-200 border-b-4 bg-white px-4 py-3.5 text-sm font-bold text-slate-700 hover:bg-slate-50"
              >
                <Piano className="h-4 w-4 text-emerald-500" />
                再听 C 大调定调
              </button>
            )}
          </div>

          {/* Options Grid */}
          <div
            className={`mt-4 grid gap-2.5 ${
              question.options.length <= 4
                ? 'grid-cols-2 sm:grid-cols-4'
                : question.options.length <= 7
                ? 'grid-cols-4 sm:grid-cols-7'
                : 'grid-cols-2 sm:grid-cols-4'
            }`}
          >
            {question.options.map((opt) => {
              const isPicked = selectedId === opt.id;
              const isAnswer = opt.id === question.answerId;
              let style =
                'border-slate-200 border-b-4 bg-white text-slate-800 hover:border-emerald-400 hover:bg-emerald-50/40';
              if (selectedId !== null) {
                if (isAnswer) {
                  style = 'border-emerald-500 border-b-4 bg-emerald-500 text-white';
                } else if (isPicked) {
                  style = 'border-rose-500 border-b-4 bg-rose-500 text-white';
                } else {
                  style = 'border-slate-100 bg-slate-50 text-slate-400 opacity-70';
                }
              }
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    if (selectedId === null) {
                      handleSelectOption(opt.id);
                    } else {
                      question.playOption(opt.id);
                    }
                  }}
                  className={`btn-tactile flex flex-col items-center justify-center rounded-2xl border px-3 py-3.5 font-bold transition ${style}`}
                >
                  <span className="text-base">{opt.title}</span>
                  <span
                    className={`mt-0.5 text-[11px] font-medium ${
                      selectedId !== null && (isAnswer || isPicked) ? 'text-white/90' : 'text-slate-400'
                    }`}
                  >
                    {opt.sub}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Instant Feedback + Wrong Answer Contrast */}
          {selectedId !== null && (
            <div
              className={`mt-5 rounded-2xl border p-4 animate-pop ${
                selectedId === question.answerId
                  ? 'border-emerald-200 bg-emerald-50/70'
                  : 'border-rose-200 bg-rose-50/70'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  {selectedId === question.answerId ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <div className="text-sm font-extrabold text-slate-800">
                      {selectedId === question.answerId
                        ? `答对了！正是 ${question.label}`
                        : `正确答案是：${question.label}`}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-600">{question.hint}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {selectedId !== question.answerId && (
                    <button
                      type="button"
                      onClick={handleCompareWrong}
                      className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-amber-500 border-b-2 border-amber-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-amber-600"
                    >
                      <ArrowLeftRight className="h-3.5 w-3.5" />
                      对比试听（你的选择 vs 正确）
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => nextQuestion(true)}
                    className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 border-b-2 border-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-600"
                  >
                    下一题 →
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Rhythm Tap Mode */}
      {mode === 'rhythm' && (
        <section className="rounded-3xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                <Drum className="h-5 w-5 text-emerald-500" />
                稳拍节奏跟打测试
              </h3>
              <p className="text-xs text-slate-500">
                启动节拍器后，跟着每一拍点击下方按钮（电脑可直接按空格键 Space）
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="range"
                min={56}
                max={128}
                step={4}
                value={rhythmBpm}
                onChange={(e) => setRhythmBpm(Number(e.target.value))}
                className="w-24 accent-emerald-500"
              />
              <span className="text-xs font-bold text-slate-700 min-w-[60px]">{rhythmBpm} BPM</span>
            </div>
          </div>

          <div className="flex items-center justify-center gap-3 py-2">
            {[0, 1, 2, 3].map((b) => (
              <div
                key={b}
                className={`flex h-12 w-12 items-center justify-center rounded-2xl text-base font-extrabold transition ${
                  rhythmBeat === b
                    ? b === 0
                      ? 'bg-amber-500 text-white scale-110 shadow-sm'
                      : 'bg-emerald-500 text-white scale-110 shadow-sm'
                    : 'bg-slate-100 text-slate-400'
                }`}
              >
                {b + 1}
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={startRhythm}
              className={`btn-tactile rounded-2xl border-b-4 px-6 py-3 text-sm font-bold text-white ${
                rhythmActive
                  ? 'bg-amber-500 border-amber-600'
                  : 'bg-emerald-500 border-emerald-600 hover:bg-emerald-600'
              }`}
            >
              {rhythmActive ? '停止节拍' : '启动节拍器'}
            </button>
            <button
              type="button"
              disabled={!rhythmActive}
              onPointerDown={(e) => {
                e.preventDefault();
                handleRhythmTap();
              }}
              className="btn-tactile rounded-2xl bg-sky-500 border-b-4 border-sky-600 px-10 py-3 text-base font-extrabold text-white disabled:opacity-40"
            >
              打拍！（或按 Space）
            </button>
          </div>

          {tapOffsets.length > 0 && (
            <div className="rounded-2xl bg-slate-50 p-4 text-center space-y-2">
              <div className="text-sm font-bold text-slate-700">
                最近 {tapOffsets.length} 拍平均偏差：
                <span
                  className={
                    (avgTapAbs ?? 999) <= 45
                      ? 'text-emerald-600'
                      : (avgTapAbs ?? 999) <= 85
                      ? 'text-amber-600'
                      : 'text-rose-600'
                  }
                >
                  {' '}
                  ±{avgTapAbs} ms
                </span>
                <span className="ml-2 text-xs text-slate-500">
                  {(avgTapAbs ?? 999) <= 45
                    ? '非常稳！'
                    : (avgTapAbs ?? 999) <= 85
                    ? '不错，继续贴近拍点'
                    : '试着慢一点放轻呼吸'}
                </span>
              </div>
              <div className="flex flex-wrap justify-center gap-1.5">
                {tapOffsets.map((off, i) => (
                  <span
                    key={i}
                    className={`rounded-lg px-2 py-0.5 text-[11px] font-semibold ${
                      Math.abs(off) <= 45
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-amber-100 text-amber-700'
                    }`}
                  >
                    {off > 0 ? `晚+${off}` : `早${off}`}ms
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Quick Progression Listening Strip (Stage 3-5 ear familiarity) */}
      <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <h3 className="text-sm font-extrabold text-slate-800 mb-1">🎹 常见流行/爵士和声进行随手听</h3>
        <p className="text-xs text-slate-400 mb-3">平时多听低音线条 (Bass) 走向，很快就能在日常听歌里直接听出级数</p>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {COMMON_PROGRESSIONS.map((prog) => (
            <button
              key={prog.id}
              type="button"
              onClick={() => {
                pianoAudio.unlock();
                pianoAudio.playProgression(prog.chords, 1.05);
              }}
              className="flex items-start justify-between gap-2 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3 text-left hover:border-emerald-300 hover:bg-emerald-50/40 transition"
            >
              <div>
                <div className="text-xs font-extrabold text-slate-800">{prog.name}</div>
                <div className="mt-1 flex flex-wrap gap-1">
                  {prog.roman.map((r) => (
                    <span
                      key={r}
                      className="rounded-md bg-white border border-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700"
                    >
                      {r}
                    </span>
                  ))}
                </div>
                <p className="mt-1 text-[11px] text-slate-500">{prog.feel}</p>
              </div>
              <Volume2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
            </button>
          ))}
        </div>
      </section>

      {/* Weakness Radar */}
      {weakItems.length > 0 && (
        <section className="rounded-3xl border border-amber-200/70 bg-amber-50/40 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-extrabold text-amber-900 flex items-center gap-1.5">
              <Award className="h-4 w-4 text-amber-600" />
              你的薄弱项雷达（出题时已自动加权强化）
            </h3>
            <button
              type="button"
              onClick={() => nextQuestion(true)}
              className="inline-flex items-center gap-1 text-xs font-bold text-amber-700 hover:underline"
            >
              <RotateCcw className="h-3.5 w-3.5" /> 立即来一题
            </button>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {weakItems.map((item) => {
              const total = item.correct + item.wrong;
              const acc = Math.round((item.correct / Math.max(1, total)) * 100);
              return (
                <div
                  key={item.key}
                  className="flex items-center justify-between rounded-xl bg-white border border-amber-100 px-3 py-2 text-xs"
                >
                  <span className="font-bold text-slate-700">{item.label}</span>
                  <span className="font-semibold text-amber-700">
                    正确率 {acc}% ({item.correct}/{total})
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
