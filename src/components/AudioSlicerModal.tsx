import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Play,
  Save,
  Scissors,
  Square,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  AMHARIC_NUMBERS,
  ARADA_NICKNAMES,
  REFERENCE_ARADA_AUDIO_URL,
  getLetterForNumber,
} from '../data/constants';
import { listCustomClipKeys, saveCustomClip } from '../utils/audioEngine';
import {
  computePeaks,
  decodeAudioFromFile,
  decodeAudioFromUrl,
  formatTimeSec,
  sliceBufferToWavBlob,
} from '../utils/audioSlicer';
import { downloadTextFile } from '../utils/packageCrypto';

interface AudioSlicerModalProps {
  open: boolean;
  onClose: () => void;
  onClipSaved: (totalCount: number) => void;
  onNotify: (text: string, tone?: 'success' | 'info' | 'error') => void;
}

const ALL_CLIP_KEYS: string[] = [
  'START',
  'WIN',
  'NOWIN',
  ...Array.from({ length: 75 }, (_, i) => `${getLetterForNumber(i + 1)}${i + 1}`),
];

function describeClipKey(key: string): string {
  if (key === 'START') return 'ጨዋታው ተጀምሯል (Start)';
  if (key === 'WIN') return 'ይህ ካርቴላ አሸንፏል (Winner)';
  if (key === 'NOWIN') return 'ይህ ካርቴላ አላሸነፈም (Not Winner)';
  const num = Number(key.slice(1));
  const nick = ARADA_NICKNAMES[num];
  return nick ? `${AMHARIC_NUMBERS[num]} · ${nick.am}` : AMHARIC_NUMBERS[num] || key;
}

export const AudioSlicerModal: React.FC<AudioSlicerModalProps> = ({
  open,
  onClose,
  onClipSaved,
  onNotify,
}) => {
  const [sourceName, setSourceName] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [buffer, setBuffer] = useState<AudioBuffer | null>(null);
  const [peaks, setPeaks] = useState<Float32Array | null>(null);

  const [selectedKey, setSelectedKey] = useState<string>('START');
  const [savedKeys, setSavedKeys] = useState<Set<string>>(new Set());

  const [zoom, setZoom] = useState<number>(1);
  const [viewOffset, setViewOffset] = useState<number>(0); // seconds
  const [startSec, setStartSec] = useState<number>(0);
  const [endSec, setEndSec] = useState<number>(2.5);
  const [playheadSec, setPlayheadSec] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const playCtxRef = useRef<AudioContext | null>(null);
  const playSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const playTimerRef = useRef<number | null>(null);
  const playStartedAtRef = useRef<number>(0);

  const stopPlayback = () => {
    if (playSourceRef.current) {
      try {
        playSourceRef.current.stop();
      } catch {
        // ignore
      }
      playSourceRef.current = null;
    }
    if (playTimerRef.current) {
      window.cancelAnimationFrame(playTimerRef.current);
      playTimerRef.current = null;
    }
    setIsPlaying(false);
  };

  useEffect(() => {
    if (!open) {
      stopPlayback();
      return;
    }
    listCustomClipKeys().then((keys) => setSavedKeys(new Set(keys)));
  }, [open]);

  useEffect(() => {
    return () => {
      stopPlayback();
      if (playCtxRef.current) {
        playCtxRef.current.close().catch(() => {});
      }
    };
  }, []);

  const duration = buffer?.duration ?? 0;
  const visibleWindow = duration > 0 ? duration / zoom : 0;

  // Keep viewOffset clamped
  useEffect(() => {
    if (duration === 0) return;
    const maxOff = Math.max(0, duration - visibleWindow);
    if (viewOffset > maxOff) setViewOffset(maxOff);
  }, [duration, visibleWindow, viewOffset]);

  const loadBuiltIn = async () => {
    stopPlayback();
    setLoading(true);
    setError(null);
    try {
      const buf = await decodeAudioFromUrl(REFERENCE_ARADA_AUDIO_URL);
      setBuffer(buf);
      setPeaks(computePeaks(buf, 3200));
      setSourceName('Bingo_1.mp3 (Built-in Arada Recording)');
      setStartSec(0);
      setEndSec(Math.min(buf.duration, 2.5));
      setPlayheadSec(0);
      setZoom(8);
      setViewOffset(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to decode built-in recording.');
    } finally {
      setLoading(false);
    }
  };

  const handleUploadFile = async (file: File | undefined) => {
    if (!file) return;
    stopPlayback();
    setLoading(true);
    setError(null);
    try {
      const buf = await decodeAudioFromFile(file);
      setBuffer(buf);
      setPeaks(computePeaks(buf, 3200));
      setSourceName(file.name);
      setStartSec(0);
      setEndSec(Math.min(buf.duration, 2.5));
      setPlayheadSec(0);
      setZoom(Math.max(1, Math.min(8, Math.round(buf.duration / 30))));
      setViewOffset(0);
    } catch {
      setError('Could not decode this audio file. Try MP3, WAV, or OGG.');
    } finally {
      setLoading(false);
    }
  };

  // Draw waveform canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !peaks || duration <= 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const mid = h / 2;
    ctx.clearRect(0, 0, w, h);

    // Background
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);

    const winEnd = viewOffset + visibleWindow;

    // Selected region tint
    const sx = ((startSec - viewOffset) / visibleWindow) * w;
    const ex = ((endSec - viewOffset) / visibleWindow) * w;
    ctx.fillStyle = 'rgba(245, 158, 11, 0.22)';
    ctx.fillRect(Math.max(0, sx), 0, Math.min(w, ex) - Math.max(0, sx), h);

    // Waveform bars
    const totalBuckets = peaks.length;
    const barW = 2;
    for (let x = 0; x < w; x += barW + 1) {
      const t = viewOffset + (x / w) * visibleWindow;
      const bi = Math.floor((t / duration) * totalBuckets);
      const amp = bi >= 0 && bi < totalBuckets ? peaks[bi] : 0;
      const barH = Math.max(2, amp * h * 0.88);
      const inside = t >= startSec && t <= endSec;
      ctx.fillStyle = inside ? '#fbbf24' : '#475569';
      ctx.fillRect(x, mid - barH / 2, barW, barH);
    }

    // Center baseline
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(0, mid, w, 1);

    // Start marker
    if (startSec >= viewOffset && startSec <= winEnd) {
      ctx.fillStyle = '#10b981';
      ctx.fillRect(sx - 1, 0, 3, h);
    }
    // End marker
    if (endSec >= viewOffset && endSec <= winEnd) {
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(ex - 1, 0, 3, h);
    }
    // Playhead
    if (playheadSec >= viewOffset && playheadSec <= winEnd) {
      const px = ((playheadSec - viewOffset) / visibleWindow) * w;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(px, 0, 2, h);
    }
  }, [peaks, duration, viewOffset, visibleWindow, startSec, endSec, playheadSec]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!buffer || duration <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const clickedTime = viewOffset + ratio * visibleWindow;
    setPlayheadSec(clickedTime);

    // Shift-click or right half sets end, regular click sets nearest boundary or start
    if (e.shiftKey) {
      setEndSec(Math.max(startSec + 0.1, clickedTime));
    } else if (Math.abs(clickedTime - endSec) < Math.abs(clickedTime - startSec)) {
      setEndSec(Math.max(startSec + 0.1, clickedTime));
    } else {
      setStartSec(Math.min(endSec - 0.1, clickedTime));
    }
  };

  const playSelection = () => {
    if (!buffer) return;
    stopPlayback();
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!playCtxRef.current) playCtxRef.current = new Ctx();
    const ctx = playCtxRef.current;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ctx.destination);
    const len = Math.max(0.1, endSec - startSec);
    src.start(0, startSec, len);
    playSourceRef.current = src;
    playStartedAtRef.current = performance.now();
    setIsPlaying(true);

    const tick = () => {
      const elapsed = (performance.now() - playStartedAtRef.current) / 1000;
      if (elapsed >= len) {
        setPlayheadSec(startSec);
        setIsPlaying(false);
        return;
      }
      setPlayheadSec(startSec + elapsed);
      playTimerRef.current = window.requestAnimationFrame(tick);
    };
    playTimerRef.current = window.requestAnimationFrame(tick);
    src.onended = () => {
      setIsPlaying(false);
    };
  };

  const handleSaveSlice = async (advanceNext: boolean) => {
    if (!buffer) return;
    const blob = sliceBufferToWavBlob(buffer, startSec, endSec);
    const ok = await saveCustomClip(selectedKey, blob);
    if (!ok) {
      onNotify('Could not save clip to offline storage.', 'error');
      return;
    }
    const nextSaved = new Set(savedKeys);
    nextSaved.add(selectedKey);
    setSavedKeys(nextSaved);
    onClipSaved(nextSaved.size);
    onNotify(`Saved ${selectedKey} (${(endSec - startSec).toFixed(2)}s)`, 'success');

    if (advanceNext) {
      const idx = ALL_CLIP_KEYS.indexOf(selectedKey);
      if (idx >= 0 && idx < ALL_CLIP_KEYS.length - 1) {
        const nextKey = ALL_CLIP_KEYS[idx + 1];
        setSelectedKey(nextKey);
        // Conveniently shift window forward by the slice length!
        const len = Math.max(0.8, Math.min(4, endSec - startSec));
        const nextStart = Math.min(duration - 0.5, endSec + 0.05);
        const nextEnd = Math.min(duration, nextStart + len);
        setStartSec(nextStart);
        setEndSec(nextEnd);
        if (nextEnd > viewOffset + visibleWindow) {
          setViewOffset(Math.max(0, Math.min(duration - visibleWindow, nextStart - 1)));
        }
      }
    }
  };

  const handleDownloadSlice = () => {
    if (!buffer) return;
    const blob = sliceBufferToWavBlob(buffer, startSec, endSec);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selectedKey}.wav`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const selectedIndex = ALL_CLIP_KEYS.indexOf(selectedKey);
  const progressCount = useMemo(() => ALL_CLIP_KEYS.filter((k) => savedKeys.has(k)).length, [savedKeys]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 sm:p-5 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-[var(--fg)] shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Scissors className="h-5 w-5 text-amber-500" />
            <div>
              <h2 className="text-lg font-extrabold">In-App Audio Slicer</h2>
              <p className="text-xs text-[var(--fg-muted)]">
                Cut individual announcer clips from Bingo_1.mp3 or any recording — saved 100% offline.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="font-mono-num text-xs font-bold text-emerald-600 dark:text-emerald-400">
              {progressCount} / {ALL_CLIP_KEYS.length} clips saved
            </span>
            <button
              type="button"
              onClick={() => {
                stopPlayback();
                onClose();
              }}
              className="rounded-lg p-1.5 text-[var(--fg-muted)] hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Close slicer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Source loader */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={loading}
              onClick={loadBuiltIn}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-400 disabled:opacity-50 cursor-pointer"
            >
              <Play className="h-3.5 w-3.5" />
              {loading ? 'Decoding...' : 'Load Bingo_1.mp3 (Arada Track)'}
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                handleUploadFile(f);
              }}
            />
            <button
              type="button"
              disabled={loading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-4 py-2 text-xs font-bold hover:border-amber-500 cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" />
              Load Other Audio File
            </button>

            {sourceName && (
              <span className="text-xs text-[var(--fg-muted)] truncate">
                Loaded: <strong className="text-[var(--fg)]">{sourceName}</strong> ({formatTimeSec(duration)})
              </span>
            )}
          </div>

          {error && (
            <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-xs font-semibold text-red-600 dark:text-red-300">
              {error}
            </div>
          )}

          {buffer && (
            <div className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-raised)] p-4">
              {/* Target clip banner */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={selectedIndex <= 0}
                    onClick={() => setSelectedKey(ALL_CLIP_KEYS[selectedIndex - 1])}
                    className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-1.5 disabled:opacity-35 cursor-pointer"
                    aria-label="Previous clip"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-num text-lg font-extrabold text-[var(--brand)]">
                        {selectedKey}
                      </span>
                      {savedKeys.has(selectedKey) && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                          <Check className="h-3.5 w-3.5" /> Saved
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-[var(--fg-muted)]">{describeClipKey(selectedKey)}</div>
                  </div>
                  <button
                    type="button"
                    disabled={selectedIndex >= ALL_CLIP_KEYS.length - 1}
                    onClick={() => setSelectedKey(ALL_CLIP_KEYS[selectedIndex + 1])}
                    className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-1.5 disabled:opacity-35 cursor-pointer"
                    aria-label="Next clip"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>

                {/* Zoom controls */}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.max(1, z / 2))}
                    className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-1.5 cursor-pointer"
                    aria-label="Zoom out"
                  >
                    <ZoomOut className="h-3.5 w-3.5" />
                  </button>
                  <span className="font-mono-num w-9 text-center text-xs font-bold">{zoom}×</span>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(32, z * 2))}
                    className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-1.5 cursor-pointer"
                    aria-label="Zoom in"
                  >
                    <ZoomIn className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Waveform Canvas */}
              <div className="space-y-2">
                <canvas
                  ref={canvasRef}
                  width={960}
                  height={160}
                  onClick={handleCanvasClick}
                  className="h-36 w-full cursor-crosshair rounded-xl border border-slate-700"
                />
                {/* Scroll timeline slider when zoomed */}
                {zoom > 1 && (
                  <div className="flex items-center gap-3 text-[11px] text-[var(--fg-muted)]">
                    <span className="font-mono-num">{formatTimeSec(viewOffset)}</span>
                    <input
                      type="range"
                      min={0}
                      max={Math.max(0.01, duration - visibleWindow)}
                      step={0.1}
                      value={viewOffset}
                      onChange={(e) => setViewOffset(Number(e.target.value))}
                      className="flex-1 accent-amber-500"
                    />
                    <span className="font-mono-num">{formatTimeSec(viewOffset + visibleWindow)}</span>
                  </div>
                )}
              </div>

              {/* Precision start/end controls */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <label className="flex items-center gap-1.5 font-semibold text-emerald-600 dark:text-emerald-400">
                    Start
                    <input
                      type="number"
                      step={0.05}
                      min={0}
                      max={Math.max(0, endSec - 0.1)}
                      value={Number(startSec.toFixed(2))}
                      onChange={(e) => setStartSec(Math.max(0, Math.min(endSec - 0.1, Number(e.target.value) || 0)))}
                      className="font-mono-num w-20 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[var(--fg)]"
                    />
                  </label>
                  <label className="flex items-center gap-1.5 font-semibold text-red-600 dark:text-red-400">
                    End
                    <input
                      type="number"
                      step={0.05}
                      min={startSec + 0.1}
                      max={duration}
                      value={Number(endSec.toFixed(2))}
                      onChange={(e) => setEndSec(Math.min(duration, Math.max(startSec + 0.1, Number(e.target.value) || 0)))}
                      className="font-mono-num w-20 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[var(--fg)]"
                    />
                  </label>
                  <span className="font-mono-num text-[var(--fg-muted)]">
                    Length: {(endSec - startSec).toFixed(2)}s
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={isPlaying ? stopPlayback : playSelection}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-700 cursor-pointer"
                  >
                    {isPlaying ? <Square className="h-3.5 w-3.5 fill-current" /> : <Play className="h-3.5 w-3.5 fill-current" />}
                    {isPlaying ? 'Stop' : 'Play Slice'}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadSlice}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold hover:border-amber-500 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    .WAV
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSaveSlice(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500 cursor-pointer"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Save &amp; Next
                  </button>
                </div>
              </div>
              <p className="text-[11px] text-[var(--fg-muted)]">
                Tip: Click on the waveform to move the nearest green (Start) or red (End) marker. Hold Shift+Click to force the End marker.
              </p>
            </div>
          )}

          {/* Quick Jump Grid for all 78 clips */}
          <div>
            <div className="mb-2 text-xs font-bold text-[var(--fg-muted)]">Select target clip</div>
            <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-10 md:grid-cols-[repeat(13,minmax(0,1fr))]">
              {ALL_CLIP_KEYS.map((key) => {
                const isSelected = key === selectedKey;
                const isSaved = savedKeys.has(key);
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSelectedKey(key)}
                    className={`font-mono-num rounded-lg border py-1.5 text-[11px] font-bold transition cursor-pointer ${
                      isSelected
                        ? 'border-amber-500 bg-amber-500 text-slate-950'
                        : isSaved
                          ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'border-[var(--border)] bg-[var(--surface-raised)] text-[var(--fg-muted)] hover:border-slate-400'
                    }`}
                  >
                    {key}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
