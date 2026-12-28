import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Mic,
  MicOff,
  Play,
  RotateCcw,
  Square,
  Upload,
  X,
} from 'lucide-react';
import { AMHARIC_NUMBERS, ARADA_NICKNAMES, getLetterForNumber } from '../data/constants';
import { getCustomClip, listCustomClipKeys, saveCustomClip } from '../utils/audioEngine';
import { downloadTextFile } from '../utils/packageCrypto';

interface VoiceRecorderModalProps {
  open: boolean;
  onClose: () => void;
  onPackUpdated: (totalCount: number) => void;
  onNotify: (text: string, tone?: 'success' | 'info' | 'error') => void;
}

const ALL_KEYS: string[] = [
  'START',
  'WIN',
  'NOWIN',
  ...Array.from({ length: 75 }, (_, i) => `${getLetterForNumber(i + 1)}${i + 1}`),
];

function getPrompt(key: string): { title: string; am: string; hint: string } {
  if (key === 'START') {
    return {
      title: 'Game Start',
      am: 'ጨዋታው ተጀምሯል! መልካም እድል!',
      hint: 'Energetic hall opening announcement',
    };
  }
  if (key === 'WIN') {
    return {
      title: 'Winner Confirmed',
      am: 'ቢንጎ! ይህ ካርቴላ አሸንፏል!',
      hint: 'Exciting celebration line for valid Bingo',
    };
  }
  if (key === 'NOWIN') {
    return {
      title: 'Not a Winner',
      am: 'ይቅርታ፣ ይህ ካርቴላ አላሸነፈም።',
      hint: 'Playful friendly line for a false claim',
    };
  }
  const num = Number(key.slice(1));
  const letter = key[0];
  const nick = ARADA_NICKNAMES[num];
  return {
    title: `${letter}-${num}`,
    am: AMHARIC_NUMBERS[num] || key,
    hint: nick ? `Arada nickname: “${nick.am}” (${nick.translit})` : `Say ${letter} ${num} clearly`,
  };
}

interface ShareableVoicePack {
  format: 'HAPPY_BINGO_VOICE_PACK_V1';
  packName: string;
  exportedAt: string;
  clipCount: number;
  clips: Record<string, { mime: string; dataBase64: string }>;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const s = typeof reader.result === 'string' ? reader.result : '';
      const idx = s.indexOf(',');
      resolve(idx >= 0 ? s.slice(idx + 1) : s);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function base64ToBlob(base64: string, mime: string): Blob {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime || 'audio/webm' });
}

export const VoiceRecorderModal: React.FC<VoiceRecorderModalProps> = ({
  open,
  onClose,
  onPackUpdated,
  onNotify,
}) => {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [savedKeys, setSavedKeys] = useState<Set<string>>(new Set());
  const [recording, setRecording] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewBlob, setPreviewBlob] = useState<Blob | null>(null);
  const [packName, setPackName] = useState('My Hall Voice Pack');
  const [busyPack, setBusyPack] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const meterRafRef = useRef<number | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  const currentKey = ALL_KEYS[selectedIndex];
  const prompt = useMemo(() => getPrompt(currentKey), [currentKey]);
  const recordedCount = useMemo(
    () => ALL_KEYS.filter((k) => savedKeys.has(k)).length,
    [savedKeys],
  );

  const cleanupMic = () => {
    if (meterRafRef.current) {
      window.cancelAnimationFrame(meterRafRef.current);
      meterRafRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    mediaRecorderRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
    setRecording(false);
    setMicLevel(0);
  };

  useEffect(() => {
    if (!open) {
      cleanupMic();
      return;
    }
    listCustomClipKeys().then((keys) => {
      setSavedKeys(new Set(keys.filter((k) => !k.startsWith('TTS_'))));
    });
    return () => {
      cleanupMic();
    };
  }, [open]);

  // Clear temporary recording preview when switching keys
  useEffect(() => {
    setPreviewBlob(null);
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setMicError(null);
  }, [currentKey]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  if (!open) return null;

  const startRecording = async () => {
    setMicError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicError('Microphone recording is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      // Live mic level meter
      const ctx = new AudioContext();
      audioCtxRef.current = ctx;
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      analyserRef.current = analyser;
      const buf = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        if (!analyserRef.current) return;
        analyserRef.current.getByteTimeDomainData(buf);
        let max = 0;
        for (let i = 0; i < buf.length; i++) {
          const v = Math.abs(buf[i] - 128) / 128;
          if (v > max) max = v;
        }
        setMicLevel(Math.min(1, max * 2.4));
        meterRafRef.current = window.requestAnimationFrame(tick);
      };
      meterRafRef.current = window.requestAnimationFrame(tick);

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        setPreviewBlob(blob);
        setPreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return URL.createObjectURL(blob);
        });
        cleanupMic();
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setMicError('Microphone permission was denied. Allow mic access in your browser to record.');
      cleanupMic();
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      cleanupMic();
    }
  };

  const playClip = async (blob?: Blob | null) => {
    const target = blob ?? (await getCustomClip(currentKey));
    if (!target) {
      onNotify(`No recording saved yet for ${currentKey}`, 'info');
      return;
    }
    const url = URL.createObjectURL(target);
    const audio = new Audio(url);
    audio.onended = () => URL.revokeObjectURL(url);
    audio.play().catch(() => URL.revokeObjectURL(url));
  };

  const handleSaveAndNext = async () => {
    if (!previewBlob) return;
    const ok = await saveCustomClip(currentKey, previewBlob);
    if (!ok) {
      onNotify('Could not save clip offline.', 'error');
      return;
    }
    const nextSet = new Set(savedKeys);
    nextSet.add(currentKey);
    setSavedKeys(nextSet);
    onPackUpdated(nextSet.size);
    onNotify(`Saved ${currentKey} (${nextSet.size}/${ALL_KEYS.length})`, 'success');
    if (selectedIndex < ALL_KEYS.length - 1) {
      setSelectedIndex(selectedIndex + 1);
    }
  };

  const jumpNextMissing = () => {
    for (let offset = 1; offset <= ALL_KEYS.length; offset++) {
      const idx = (selectedIndex + offset) % ALL_KEYS.length;
      if (!savedKeys.has(ALL_KEYS[idx])) {
        setSelectedIndex(idx);
        return;
      }
    }
    onNotify('All 78 clips are recorded!', 'success');
  };

  const handleExportPack = async () => {
    if (savedKeys.size === 0) {
      onNotify('Record or slice at least one clip before exporting.', 'error');
      return;
    }
    setBusyPack(true);
    try {
      const clips: ShareableVoicePack['clips'] = {};
      for (const key of ALL_KEYS) {
        if (!savedKeys.has(key)) continue;
        const blob = await getCustomClip(key);
        if (!blob) continue;
        clips[key] = {
          mime: blob.type || 'audio/webm',
          dataBase64: await blobToBase64(blob),
        };
      }
      const pack: ShareableVoicePack = {
        format: 'HAPPY_BINGO_VOICE_PACK_V1',
        packName: packName.trim() || 'Kelal Bingo Voice Pack',
        exportedAt: new Date().toISOString(),
        clipCount: Object.keys(clips).length,
        clips,
      };
      const slug = pack.packName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32) || 'voice-pack';
      downloadTextFile(`${slug}.hbvoice.json`, JSON.stringify(pack), 'application/json');
      onNotify(`Exported ${pack.clipCount} clips as ${slug}.hbvoice.json`, 'success');
    } catch {
      onNotify('Failed to export voice pack.', 'error');
    } finally {
      setBusyPack(false);
    }
  };

  const handleImportPack = async (file: File | undefined) => {
    if (!file) return;
    setBusyPack(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as ShareableVoicePack;
      if (parsed?.format !== 'HAPPY_BINGO_VOICE_PACK_V1' || !parsed.clips) {
        onNotify('Invalid .hbvoice.json voice pack file.', 'error');
        return;
      }
      let imported = 0;
      const nextSet = new Set(savedKeys);
      for (const [rawKey, entry] of Object.entries(parsed.clips)) {
        const key = rawKey.toUpperCase();
        if (!ALL_KEYS.includes(key) || !entry?.dataBase64) continue;
        const blob = base64ToBlob(entry.dataBase64, entry.mime || 'audio/webm');
        const ok = await saveCustomClip(key, blob);
        if (ok) {
          nextSet.add(key);
          imported++;
        }
      }
      setSavedKeys(nextSet);
      onPackUpdated(nextSet.size);
      onNotify(`Imported ${imported} clip(s) from "${parsed.packName || file.name}"`, 'success');
    } catch {
      onNotify('Could not read voice pack file.', 'error');
    } finally {
      setBusyPack(false);
      if (importInputRef.current) importInputRef.current.value = '';
    }
  };

  const progressPct = Math.round((recordedCount / ALL_KEYS.length) * 100);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center overflow-y-auto bg-slate-950/78 p-3 sm:p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget && !recording) onClose();
      }}
    >
      <div className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-[var(--fg)] shadow-2xl">
        {/* Sticky Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--border)] px-5 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] p-1.5 text-[var(--fg-muted)] hover:text-[var(--fg)] cursor-pointer"
              aria-label="Back"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-500/15 text-red-500">
              <Mic className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-base sm:text-lg font-extrabold leading-tight">
                Guided Voice Pack Recorder
              </h2>
              <p className="truncate text-xs text-[var(--fg-muted)]">
                Record real human calls step-by-step and share as one offline pack
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-lg p-1.5 text-[var(--fg-muted)] hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {/* Progress bar */}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold">
                Progress:{' '}
                <span className="font-mono-num text-emerald-600 dark:text-emerald-400">
                  {recordedCount} / {ALL_KEYS.length}
                </span>{' '}
                clips ({progressPct}%)
              </span>
              <button
                type="button"
                onClick={jumpNextMissing}
                className="font-bold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
              >
                Jump to next unrecorded
              </button>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-300/60 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-500 to-emerald-500 transition-all"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          {/* Active Prompt Card */}
          <div className="rounded-2xl border-2 border-amber-400/45 bg-gradient-to-br from-slate-900 to-slate-950 p-6 text-center text-white shadow-lg">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <button
                type="button"
                onClick={() => setSelectedIndex((i) => Math.max(0, i - 1))}
                disabled={selectedIndex === 0 || recording}
                className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1 font-semibold hover:bg-white/10 disabled:opacity-35 cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Prev
              </button>
              <span className="font-mono-num font-bold text-amber-300">
                #{selectedIndex + 1} · {currentKey}
                {savedKeys.has(currentKey) ? ' ✓ Saved' : ''}
              </span>
              <button
                type="button"
                onClick={() => setSelectedIndex((i) => Math.min(ALL_KEYS.length - 1, i + 1))}
                disabled={selectedIndex === ALL_KEYS.length - 1 || recording}
                className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1 font-semibold hover:bg-white/10 disabled:opacity-35 cursor-pointer"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="mt-4 font-mono-num text-4xl sm:text-5xl font-black tracking-tight text-amber-300">
              {prompt.title}
            </div>
            <div className="mt-2 text-2xl sm:text-3xl font-extrabold text-white">{prompt.am}</div>
            <div className="mt-1.5 text-xs text-slate-300">{prompt.hint}</div>

            {/* Live Mic Level Meter */}
            <div className="mx-auto mt-5 h-2.5 w-full max-w-xs overflow-hidden rounded-full bg-white/10">
              <div
                className={`h-full rounded-full transition-all duration-75 ${
                  recording ? 'bg-gradient-to-r from-emerald-400 via-amber-400 to-red-500' : 'bg-white/15'
                }`}
                style={{ width: `${recording ? Math.max(8, Math.round(micLevel * 100)) : 0}%` }}
              />
            </div>

            {/* Controls */}
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              {!recording ? (
                <button
                  type="button"
                  onClick={startRecording}
                  className="inline-flex items-center gap-2 rounded-full bg-red-600 px-6 py-2.5 text-sm font-extrabold text-white shadow-lg shadow-red-900/35 hover:bg-red-500 cursor-pointer"
                >
                  <Mic className="h-4 w-4" />
                  {savedKeys.has(currentKey) ? 'Re-record' : 'Start Recording'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopRecording}
                  className="inline-flex items-center gap-2 rounded-full bg-amber-400 px-6 py-2.5 text-sm font-extrabold text-slate-950 shadow-lg hover:bg-amber-300 cursor-pointer"
                >
                  <Square className="h-4 w-4 fill-current" />
                  Stop Recording
                </button>
              )}

              {previewBlob && !recording && (
                <>
                  <button
                    type="button"
                    onClick={() => playClip(previewBlob)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/20 cursor-pointer"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    Preview
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveAndNext}
                    className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-5 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-500 cursor-pointer"
                  >
                    <Check className="h-4 w-4" />
                    Save &amp; Next
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewBlob(null)}
                    className="inline-flex items-center gap-1 rounded-full border border-white/20 px-3 py-2.5 text-xs text-slate-300 hover:bg-white/10 cursor-pointer"
                    title="Discard take"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                </>
              )}

              {!previewBlob && !recording && savedKeys.has(currentKey) && (
                <button
                  type="button"
                  onClick={() => playClip()}
                  className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/50 bg-emerald-500/15 px-4 py-2.5 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25 cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  Play Saved
                </button>
              )}
            </div>

            {micError && (
              <div className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-red-500/20 px-3 py-1.5 text-xs font-semibold text-red-200">
                <MicOff className="h-3.5 w-3.5" />
                {micError}
              </div>
            )}
          </div>

          {/* Quick Jump Grid */}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-3.5">
            <div className="mb-2 text-[11px] font-bold text-[var(--fg-muted)]">
              Tap any clip to record or review
            </div>
            <div className="flex max-h-32 flex-wrap gap-1 overflow-y-auto">
              {ALL_KEYS.map((key, idx) => {
                const isSelected = idx === selectedIndex;
                const isDone = savedKeys.has(key);
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => !recording && setSelectedIndex(idx)}
                    className={`font-mono-num rounded-md px-2 py-1 text-[10px] font-bold transition cursor-pointer ${
                      isSelected
                        ? 'bg-amber-500 text-slate-950'
                        : isDone
                          ? 'bg-emerald-600/25 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35'
                          : 'bg-[var(--surface)] text-[var(--fg-muted)] border border-[var(--border)]'
                    }`}
                  >
                    {key}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Shareable .hbvoice.json Export / Import */}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-extrabold">Shareable Offline Voice Pack</div>
                <div className="text-[11px] text-[var(--fg-muted)]">
                  Bundle all saved recordings into one <code className="font-mono-num">.hbvoice.json</code> file to install on any other hall PC.
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={packName}
                onChange={(e) => setPackName(e.target.value)}
                placeholder="Voice pack name"
                className="min-w-[180px] flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold focus:border-[var(--brand)] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleExportPack}
                disabled={busyPack || recordedCount === 0}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-400 disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                Export Pack ({recordedCount})
              </button>
              <button
                type="button"
                onClick={() => importInputRef.current?.click()}
                disabled={busyPack}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-xs font-bold hover:border-amber-500 disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                <Upload className="h-3.5 w-3.5" />
                Import Pack
              </button>
              <input
                ref={importInputRef}
                type="file"
                accept=".json,.hbvoice"
                className="hidden"
                onChange={(e) => handleImportPack(e.target.files?.[0])}
              />
            </div>
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="flex shrink-0 items-center justify-end border-t border-[var(--border)] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-[var(--fg)] px-5 py-2 text-xs font-bold text-[var(--bg)] hover:opacity-90 cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
