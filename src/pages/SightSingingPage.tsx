import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  CircleDot,
  Mic,
  MicOff,
  Play,
  SkipForward,
  Square,
  Volume2,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { SIGHT_MELODIES } from '../data/curriculum';
import { DualNotation } from '../components/DualNotation';
import { MetronomeBar } from '../components/MetronomeBar';
import { PitchMeter } from '../components/PitchMeter';
import { pianoAudio } from '../lib/pianoAudio';
import {
  evaluatePitchMatch,
  midiToNoteName,
  transposeForVoice,
  type PitchMatchResult,
} from '../lib/musicTheory';
import { PitchSmoother, detectPitchYIN } from '../lib/pitchDetector';
import type { StageId, VoiceRange } from '../types';

export const SightSingingPage: React.FC = () => {
  const { data, activeStage, updateSettings, recordSightPass, showToast } = useAppStore();

  const [stageFilter, setStageFilter] = useState<StageId>(activeStage);
  const filteredMelodies = useMemo(
    () => SIGHT_MELODIES.filter((m) => m.stage === stageFilter),
    [stageFilter]
  );

  const [selectedId, setSelectedId] = useState<string>(
    () => SIGHT_MELODIES.find((m) => m.stage === activeStage)?.id ?? SIGHT_MELODIES[0].id
  );

  const melody = useMemo(
    () => SIGHT_MELODIES.find((m) => m.id === selectedId) ?? filteredMelodies[0] ?? SIGHT_MELODIES[0],
    [selectedId, filteredMelodies]
  );

  const [bpm, setBpm] = useState(melody.bpm);
  const [activeIndex, setActiveIndex] = useState(0);
  const [passedIndices, setPassedIndices] = useState<Set<number>>(new Set());
  const [demoPlaying, setDemoPlaying] = useState(false);

  // Microphone live pitch state
  const [listening, setListening] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [pitchMatch, setPitchMatch] = useState<PitchMatchResult | null>(null);
  const [holdProgress, setHoldProgress] = useState(0);
  const [historyCents, setHistoryCents] = useState<number[]>([]);

  // Optional self-check recording
  const [recording, setRecording] = useState(false);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);

  // AudioContext refs for live pitch analysis
  const audioCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const smootherRef = useRef(new PitchSmoother(5));
  const holdStartRef = useRef<number | null>(null);
  const activeIdxRef = useRef(activeIndex);
  activeIdxRef.current = activeIndex;

  // Reset state when switching melody
  useEffect(() => {
    setBpm(melody.bpm);
    setActiveIndex(0);
    setPassedIndices(new Set());
    setPitchMatch(null);
    setHoldProgress(0);
    setHistoryCents([]);
    holdStartRef.current = null;
  }, [melody]);

  // Compute singing target MIDI (default male drops treble melodies down 1 octave to C3-C4; bass clef melodies stay as-is)
  const getSingingMidi = useCallback(
    (canonicalMidi: number): number => {
      if (melody.clef === 'bass') return canonicalMidi;
      return transposeForVoice(canonicalMidi, data.settings.voiceRange);
    },
    [melody.clef, data.settings.voiceRange]
  );

  const currentNote = melody.notes[Math.min(activeIndex, melody.notes.length - 1)];
  const currentTargetMidi = getSingingMidi(currentNote.midi);
  const singingTonicMidi = getSingingMidi(melody.tonicMidi);

  const stopMicrophone = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close();
      audioCtxRef.current = null;
    }
    setListening(false);
    setPitchMatch(null);
    setHoldProgress(0);
    holdStartRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      stopMicrophone();
      pianoAudio.stopScheduled();
    };
  }, [stopMicrophone]);

  const advanceToNextNote = useCallback(
    (idx: number) => {
      setPassedIndices((prev) => {
        const next = new Set(prev);
        next.add(idx);
        return next;
      });
      holdStartRef.current = null;
      setHoldProgress(0);

      if (idx + 1 >= melody.notes.length) {
        pianoAudio.playFeedback('complete');
        stopMicrophone();
        recordSightPass(melody.id, 6);
        setActiveIndex(0);
      } else {
        pianoAudio.playFeedback('correct');
        setActiveIndex(idx + 1);
      }
    },
    [melody.id, melody.notes.length, recordSightPass, stopMicrophone]
  );

  const startMicrophone = async () => {
    setMicError(null);
    pianoAudio.unlock();
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicError('当前浏览器不支持麦克风采集，请在 Chrome/Edge 且 HTTPS 环境下打开。');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
      streamRef.current = stream;

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;

      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      source.connect(analyser);

      const buffer = new Float32Array(analyser.fftSize);
      smootherRef.current.reset();
      setListening(true);

      // Play reference pitch for the first note so the user hears their starting pitch
      pianoAudio.playNote(getSingingMidi(melody.notes[activeIdxRef.current].midi), 0.9, 0, 0.72);

      const HOLD_MS = 420;
      let frameCount = 0;

      const loop = () => {
        if (!audioCtxRef.current) return;
        analyser.getFloatTimeDomainData(buffer);
        const raw = detectPitchYIN(buffer, ctx.sampleRate, {
          minFreq: 75,
          maxFreq: 980,
          threshold: 0.17,
          minRms: 0.012,
        });

        const idx = activeIdxRef.current;
        const note = melody.notes[idx];
        if (!note) {
          stopMicrophone();
          return;
        }
        const targetMidi = getSingingMidi(note.midi);

        if (raw && raw.clarity > 0.7) {
          const smoothedFreq = smootherRef.current.push(raw.frequency);
          const allowOctave =
            data.settings.voiceRange === 'auto' || data.settings.showOctaveTolerance;
          const result = evaluatePitchMatch(smoothedFreq, targetMidi, 32, allowOctave);
          setPitchMatch(result);

          frameCount++;
          if (frameCount % 3 === 0) {
            setHistoryCents((prev) => [...prev.slice(-39), result.centsError]);
          }

          if (result.matched) {
            if (holdStartRef.current === null) {
              holdStartRef.current = performance.now();
            }
            const elapsed = performance.now() - holdStartRef.current;
            const ratio = Math.min(1, elapsed / HOLD_MS);
            setHoldProgress(ratio);
            if (ratio >= 1) {
              advanceToNextNote(idx);
              // Give a short pause before checking the next note
              smootherRef.current.reset();
            }
          } else {
            holdStartRef.current = null;
            setHoldProgress((p) => Math.max(0, p - 0.12));
          }
        } else {
          holdStartRef.current = null;
          setHoldProgress((p) => Math.max(0, p - 0.08));
        }

        rafRef.current = requestAnimationFrame(loop);
      };

      rafRef.current = requestAnimationFrame(loop);
    } catch {
      setMicError('无法访问麦克风，请允许浏览器麦克风权限（手机端需通过 HTTPS 访问）。');
      stopMicrophone();
    }
  };

  const playDemoMelody = () => {
    pianoAudio.unlock();
    pianoAudio.stopScheduled();
    setDemoPlaying(true);

    const beatSec = 60 / bpm;
    let offset = 0;
    melody.notes.forEach((n, idx) => {
      const dur = n.beats * beatSec;
      if (!n.rest) {
        pianoAudio.playNote(getSingingMidi(n.midi), dur * 0.95, offset, 0.72);
      }
      window.setTimeout(() => setActiveIndex(idx), Math.round(offset * 1000));
      offset += dur;
    });
    window.setTimeout(() => {
      setDemoPlaying(false);
      setActiveIndex(0);
    }, Math.round((offset + 0.3) * 1000));
  };

  const toggleSelfRecording = async () => {
    if (recording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecording(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      showToast('当前浏览器不支持录音回放');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      recordedChunksRef.current = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordedChunksRef.current.push(ev.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(recordedChunksRef.current, { type: 'audio/webm' });
        if (recordedUrl) URL.revokeObjectURL(recordedUrl);
        setRecordedUrl(URL.createObjectURL(blob));
        showToast('录音已保存，点击下方播放器即可自查音准');
      };
      mediaRecorderRef.current = rec;
      rec.start();
      setRecording(true);
    } catch {
      showToast('请允许麦克风权限以使用录音自查');
    }
  };

  const preferFlat = melody.keyName.includes('F') || melody.keyName.includes('b');
  const beatsPerBar = Number(melody.timeSignature.split('/')[0]) || 4;

  return (
    <div className="space-y-5 animate-pop">
      {/* Header + Voice Range Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">双谱视唱校准</h2>
          <p className="text-xs text-slate-500">
            五线谱 + 简谱实时对照 · 点击任意简谱音符可单独试听
          </p>
        </div>

        <div className="inline-flex items-center rounded-2xl border border-slate-200 bg-white p-1 text-xs shadow-xs">
          {(
            [
              ['male', '男声 (C3)'],
              ['female', '女声 (C4)'],
              ['auto', '任意八度'],
            ] as Array<[VoiceRange, string]>
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => updateSettings({ voiceRange: val })}
              className={`rounded-xl px-3 py-1.5 font-bold transition ${
                data.settings.voiceRange === val
                  ? 'bg-emerald-500 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Stage Filter & Melody Selector */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap gap-1.5">
          {([1, 2, 3, 4, 5] as StageId[]).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => {
                setStageFilter(st);
                const first = SIGHT_MELODIES.find((m) => m.stage === st);
                if (first) setSelectedId(first.id);
              }}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                stageFilter === st
                  ? 'bg-slate-900 text-white'
                  : 'bg-white border border-slate-200 text-slate-600 hover:border-emerald-300'
              }`}
            >
              阶段 {st}
            </button>
          ))}
        </div>

        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {filteredMelodies.map((m) => {
            const selected = m.id === melody.id;
            const passed = data.passedMelodyIds.includes(m.id);
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setSelectedId(m.id)}
                className={`flex items-start justify-between gap-2 rounded-2xl border p-3 text-left transition ${
                  selected
                    ? 'border-emerald-500 bg-emerald-50/70 ring-1 ring-emerald-200'
                    : 'border-slate-200/80 bg-white hover:border-emerald-300'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-slate-800 truncate">{m.title}</div>
                  <div className="mt-0.5 text-[11px] text-slate-500 line-clamp-1">{m.subtitle}</div>
                </div>
                {passed && <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Dual Notation Viewer */}
      <DualNotation
        notes={melody.notes}
        tonicMidi={melody.tonicMidi}
        clef={melody.clef}
        timeSignature={melody.timeSignature}
        keyName={melody.keyName}
        mode={data.settings.notationMode}
        onModeChange={(mode) => updateSettings({ notationMode: mode })}
        activeIndex={activeIndex}
        passedIndices={passedIndices}
        preferFlat={preferFlat}
        onNoteClick={(n, idx) => {
          pianoAudio.unlock();
          setActiveIndex(idx);
          if (!n.rest) pianoAudio.playNote(getSingingMidi(n.midi), 0.9, 0, 0.78);
        }}
      />

      {/* Tip strip */}
      <div className="rounded-2xl bg-amber-50/70 border border-amber-100 px-4 py-2.5 text-xs text-amber-900">
        <strong>视唱要点：</strong>
        {melody.tip}（当前示范音高：
        <strong>{midiToNoteName(singingTonicMidi)}</strong> 主音基准）
      </div>

      {/* Metronome */}
      <MetronomeBar bpm={bpm} onBpmChange={setBpm} beatsPerBar={beatsPerBar} />

      {/* Control Buttons */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => {
            if (listening) stopMicrophone();
            else void startMicrophone();
          }}
          className={`btn-tactile inline-flex items-center gap-2 rounded-2xl border-b-4 px-5 py-3 text-sm font-extrabold text-white shadow-xs ${
            listening
              ? 'bg-rose-500 border-rose-600 hover:bg-rose-600'
              : 'bg-emerald-500 border-emerald-600 hover:bg-emerald-600'
          }`}
        >
          {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          {listening ? '停止麦克风校准' : '开始麦克风校准'}
        </button>

        <button
          type="button"
          disabled={demoPlaying}
          onClick={playDemoMelody}
          className="btn-tactile inline-flex items-center gap-2 rounded-2xl bg-sky-500 border-b-4 border-sky-600 px-4 py-3 text-sm font-bold text-white hover:bg-sky-600 disabled:opacity-50"
        >
          <Play className="h-4 w-4" />
          {demoPlaying ? '正在示范...' : '钢琴示范全曲'}
        </button>

        <button
          type="button"
          onClick={() => {
            pianoAudio.unlock();
            pianoAudio.playNote(currentTargetMidi, 1.1, 0, 0.8);
          }}
          className="btn-tactile inline-flex items-center gap-1.5 rounded-2xl border border-slate-200 border-b-4 bg-white px-4 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50"
        >
          <Volume2 className="h-4 w-4 text-emerald-500" />
          听当前音
        </button>

        <button
          type="button"
          onClick={() => advanceToNextNote(activeIndex)}
          className="btn-tactile inline-flex items-center gap-1.5 rounded-2xl border border-slate-200 border-b-4 bg-white px-3.5 py-3 text-xs font-bold text-slate-600 hover:bg-slate-50"
          title="跳过这一音继续下一音"
        >
          <SkipForward className="h-4 w-4" />
          下一音
        </button>

        <button
          type="button"
          onClick={() => void toggleSelfRecording()}
          className={`btn-tactile inline-flex items-center gap-1.5 rounded-2xl border border-b-4 px-3.5 py-3 text-xs font-bold ${
            recording
              ? 'border-rose-600 bg-rose-500 text-white'
              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
          }`}
        >
          {recording ? <Square className="h-3.5 w-3.5" /> : <CircleDot className="h-3.5 w-3.5 text-rose-500" />}
          {recording ? '停止录音' : '录音自查'}
        </button>

        <button
          type="button"
          onClick={() => recordSightPass(melody.id, 6)}
          className="ml-auto rounded-xl bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700 hover:bg-emerald-100"
        >
          ✓ 手动打卡本曲
        </button>
      </div>

      {micError && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
          {micError}
        </div>
      )}

      {/* Live Pitch Tuner Meter */}
      <PitchMeter
        targetMidi={currentTargetMidi}
        tonicMidi={singingTonicMidi}
        match={pitchMatch}
        listening={listening}
        holdProgress={holdProgress}
        historyCents={historyCents}
      />

      {/* Self-check recorded audio player */}
      {recordedUrl && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <span className="text-xs font-bold text-slate-700">🎧 刚才的视唱录音回放：</span>
          <audio src={recordedUrl} controls className="h-9 max-w-full" />
        </div>
      )}
    </div>
  );
};
