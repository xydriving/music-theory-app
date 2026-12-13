import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Compass,
  Music2,
  Plus,
  Sparkles,
  Trash2,
  Volume2,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { DEFAULT_SONG_ANCHORS, THEORY_CARDS } from '../data/curriculum';
import { CIRCLE_OF_FIFTHS, type CircleKeyInfo } from '../lib/musicTheory';
import { pianoAudio } from '../lib/pianoAudio';
import { PianoKeyboard } from '../components/PianoKeyboard';
import { DualNotation } from '../components/DualNotation';
import type { MelodyNote, StageId, TheoryCard } from '../types';

export const PianoLabPage: React.FC = () => {
  const {
    data,
    activeStage,
    updateSettings,
    toggleCardMastered,
    addCustomAnchor,
    deleteCustomAnchor,
    showToast,
  } = useAppStore();

  const [stageFilter, setStageFilter] = useState<StageId | 0>(activeStage);
  const [highlightedMidis, setHighlightedMidis] = useState<number[]>([60, 64, 67]);
  const [previewNotes, setPreviewNotes] = useState<MelodyNote[]>([
    { midi: 60, beats: 1 },
    { midi: 62, beats: 1 },
    { midi: 64, beats: 1 },
    { midi: 65, beats: 1 },
    { midi: 67, beats: 1 },
    { midi: 69, beats: 1 },
    { midi: 71, beats: 1 },
    { midi: 72, beats: 1 },
  ]);
  const [previewKeyName, setPreviewKeyName] = useState('C 大调');
  const [previewTonic, setPreviewTonic] = useState(60);
  const [previewPreferFlat, setPreviewPreferFlat] = useState(false);

  // Add custom song anchor state
  const [anchorConcept, setAnchorConcept] = useState('');
  const [anchorSong, setAnchorSong] = useState('');
  const [anchorTip, setAnchorTip] = useState('');

  const visibleCards = useMemo(
    () => (stageFilter === 0 ? THEORY_CARDS : THEORY_CARDS.filter((c) => c.stage === stageFilter)),
    [stageFilter]
  );

  const allAnchors = useMemo(
    () => [...data.customAnchors, ...DEFAULT_SONG_ANCHORS],
    [data.customAnchors]
  );

  const playTheoryCard = (card: TheoryCard) => {
    pianoAudio.unlock();
    setPreviewTonic(card.tonicMidi ?? 60);
    setPreviewKeyName(card.title);
    setPreviewPreferFlat(false);

    if (card.demoSequence && card.demoSequence.length > 0) {
      setHighlightedMidis(card.demoSequence[0]);
      setPreviewNotes(card.demoSequence[0].map((m) => ({ midi: m, beats: 1 })));
      pianoAudio.playProgression(card.demoSequence, 1.05, (idx) => {
        if (idx >= 0 && card.demoSequence?.[idx]) {
          setHighlightedMidis(card.demoSequence[idx]);
          setPreviewNotes(card.demoSequence[idx].map((m) => ({ midi: m, beats: 1 })));
        }
      });
    } else {
      setHighlightedMidis(card.demoMidis);
      setPreviewNotes(card.demoMidis.map((m) => ({ midi: m, beats: 1 })));
      if (card.demoType === 'chord') {
        pianoAudio.playChord(card.demoMidis, 1.6, 0.04);
      } else {
        pianoAudio.playScale(card.demoMidis, 0.34, (idx) => {
          if (idx >= 0) setHighlightedMidis([card.demoMidis[idx]]);
          else setHighlightedMidis(card.demoMidis);
        });
      }
    }
  };

  const playCircleKey = (info: CircleKeyInfo) => {
    pianoAudio.unlock();
    setPreviewKeyName(`${info.major} / ${info.minor} (${info.accidentals})`);
    setPreviewTonic(info.scaleMidis[0]);
    setPreviewPreferFlat(info.preferFlat);
    setHighlightedMidis(info.scaleMidis);
    setPreviewNotes(info.scaleMidis.map((m) => ({ midi: m, beats: 1 })));
    pianoAudio.playScale(info.scaleMidis, 0.28);
  };

  const handleAddAnchor = (e: React.FormEvent) => {
    e.preventDefault();
    if (!anchorConcept.trim() || !anchorSong.trim()) return;
    addCustomAnchor({
      concept: anchorConcept.trim(),
      category: 'interval',
      songTitle: anchorSong.trim(),
      tip: anchorTip.trim() || '自定义记忆锚点',
      sampleMidis: highlightedMidis.slice(0, 4).length > 0 ? highlightedMidis.slice(0, 4) : [60, 67],
    });
    setAnchorConcept('');
    setAnchorSong('');
    setAnchorTip('');
  };

  return (
    <div className="space-y-6 animate-pop">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">钢琴乐理实验室</h2>
          <p className="text-xs text-slate-500">
            点卡片即在琴键和双谱上同步亮灯发声 · 支持电脑键盘与实体 MIDI 电钢直连
          </p>
        </div>
        <label className="inline-flex items-center gap-2 rounded-xl bg-white border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 cursor-pointer">
          <input
            type="checkbox"
            checked={data.settings.pianoShowLabels}
            onChange={(e) => updateSettings({ pianoShowLabels: e.target.checked })}
            className="rounded border-slate-300 text-emerald-500"
          />
          显示琴键音名/简谱
        </label>
      </div>

      {/* Live Interactive Piano + Synced Dual Notation */}
      <div className="space-y-3">
        <PianoKeyboard
          startOctave={3}
          octaveCount={2}
          highlightedMidis={highlightedMidis}
          tonicMidi={previewTonic}
          showLabels={data.settings.pianoShowLabels}
          onPlayNote={(midi) => {
            setHighlightedMidis([midi]);
            setPreviewNotes((prev) => [...prev.slice(-7), { midi, beats: 1 }]);
          }}
        />

        <DualNotation
          notes={previewNotes}
          tonicMidi={previewTonic}
          clef={previewNotes.every((n) => n.midi < 58) ? 'bass' : 'treble'}
          keyName={previewKeyName}
          mode={data.settings.notationMode}
          onModeChange={(m) => updateSettings({ notationMode: m })}
          preferFlat={previewPreferFlat}
          compact
          onNoteClick={(n) => {
            pianoAudio.unlock();
            pianoAudio.playNote(n.midi, 0.9, 0, 0.78);
            setHighlightedMidis([n.midi]);
          }}
        />
      </div>

      {/* Interactive Piano Theory Cards */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <BookOpen className="h-4.5 w-4.5 text-emerald-500" />
            声画联动乐理卡片
          </h3>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setStageFilter(0)}
              className={`rounded-xl px-2.5 py-1 text-xs font-bold ${
                stageFilter === 0 ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-600'
              }`}
            >
              全部
            </button>
            {([1, 2, 3, 4, 5] as StageId[]).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStageFilter(st)}
                className={`rounded-xl px-2.5 py-1 text-xs font-bold ${
                  stageFilter === st
                    ? 'bg-emerald-500 text-white'
                    : 'bg-white border border-slate-200 text-slate-600 hover:border-emerald-300'
                }`}
              >
                阶段 {st}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          {visibleCards.map((card) => {
            const mastered = data.masteredCardIds.includes(card.id);
            return (
              <div
                key={card.id}
                className={`rounded-3xl border p-4 shadow-xs flex flex-col justify-between transition ${
                  mastered
                    ? 'border-emerald-200 bg-emerald-50/35'
                    : 'border-slate-200/80 bg-white'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-violet-50 px-2.5 py-0.5 text-[11px] font-bold text-violet-700">
                      阶段 {card.stage} · {card.tag}
                    </span>
                    {mastered && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600">
                        <CheckCircle2 className="h-3.5 w-3.5" /> 已掌握
                      </span>
                    )}
                  </div>
                  <h4 className="mt-2 text-sm font-extrabold text-slate-900">{card.title}</h4>
                  <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">{card.summary}</p>
                  <div className="mt-2.5 rounded-xl bg-amber-50/70 border border-amber-100 px-3 py-2 text-[11px] text-amber-900">
                    <strong>🎹 钢琴手感：</strong>
                    {card.pianoTip}
                  </div>
                </div>

                <div className="mt-3.5 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => playTheoryCard(card)}
                    className="btn-tactile flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 border-b-2 border-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-600"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    听声音并亮键
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      toggleCardMastered(card.id);
                      if (!mastered) showToast('已标记掌握并计入今日钢琴乐理打卡 ✓');
                    }}
                    className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                      mastered
                        ? 'border-emerald-300 bg-emerald-100 text-emerald-800'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {mastered ? '已掌握' : '标记掌握'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Interactive Circle of Fifths */}
      <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <div className="mb-3">
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
            <Compass className="h-4 w-4 text-sky-500" />
            常用调性与五度圈速查（点击立即在钢琴上听音阶）
          </h3>
          <p className="text-xs text-slate-400">
            先熟 C / G / F，再拓展 D / bB / A / bE，覆盖 90% 流行与入门古典钢琴曲
          </p>
        </div>
        <div className="grid gap-2 grid-cols-2 sm:grid-cols-4">
          {CIRCLE_OF_FIFTHS.map((k) => (
            <button
              key={k.major}
              type="button"
              onClick={() => playCircleKey(k)}
              className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3 text-left hover:border-sky-300 hover:bg-sky-50/50 transition"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-extrabold text-slate-800">{k.major}</span>
                <Volume2 className="h-3.5 w-3.5 text-sky-500" />
              </div>
              <div className="mt-0.5 text-[11px] font-semibold text-emerald-700">关系 {k.minor}</div>
              <div className="mt-0.5 text-[10px] text-slate-400">{k.accidentals}</div>
            </button>
          ))}
        </div>
      </section>

      {/* Personal Song Memory Anchors */}
      <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4">
        <div>
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
            <Music2 className="h-4 w-4 text-amber-500" />
            歌曲记忆锚点库（把乐理和日常听歌挂钩）
          </h3>
          <p className="text-xs text-slate-400">
            听到喜欢的歌里有某个音程或和弦进行，随时记在这里，耳朵记忆翻倍
          </p>
        </div>

        <form onSubmit={handleAddAnchor} className="grid gap-2 sm:grid-cols-4">
          <input
            type="text"
            placeholder="概念（如：大六度 / 4536）"
            value={anchorConcept}
            onChange={(e) => setAnchorConcept(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-emerald-400 focus:outline-none"
          />
          <input
            type="text"
            placeholder="对应歌曲名与片段"
            value={anchorSong}
            onChange={(e) => setAnchorSong(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-emerald-400 focus:outline-none"
          />
          <input
            type="text"
            placeholder="听感提示（选填）"
            value={anchorTip}
            onChange={(e) => setAnchorTip(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-emerald-400 focus:outline-none"
          />
          <button
            type="submit"
            className="btn-tactile inline-flex items-center justify-center gap-1 rounded-xl bg-amber-500 border-b-2 border-amber-600 px-3 py-2 text-xs font-bold text-white hover:bg-amber-600"
          >
            <Plus className="h-3.5 w-3.5" /> 添加我的锚点
          </button>
        </form>

        <div className="grid gap-2 sm:grid-cols-2">
          {allAnchors.map((a) => (
            <div
              key={a.id}
              className="flex items-start justify-between gap-2 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-3"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-extrabold text-emerald-700">{a.concept}</span>
                  {a.isCustom && (
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-700">
                      <Sparkles className="h-2.5 w-2.5" /> 自定义
                    </span>
                  )}
                </div>
                <div className="mt-0.5 text-xs font-semibold text-slate-800">{a.songTitle}</div>
                <div className="mt-0.5 text-[11px] text-slate-500">{a.tip}</div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    pianoAudio.unlock();
                    setHighlightedMidis(a.sampleMidis);
                    pianoAudio.playScale(a.sampleMidis, 0.45);
                  }}
                  className="rounded-xl bg-white border border-slate-200 p-2 text-emerald-600 hover:bg-emerald-50"
                  title="试听声音"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                </button>
                {a.isCustom && (
                  <button
                    type="button"
                    onClick={() => deleteCustomAnchor(a.id)}
                    className="rounded-xl bg-white border border-slate-200 p-2 text-slate-400 hover:text-rose-500"
                    title="删除"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
