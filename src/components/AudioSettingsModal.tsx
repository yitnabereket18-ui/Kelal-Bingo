import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Coins,
  Mic,
  Music2,
  Play,
  Scissors,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AMBIENCE_PRESETS, VOICE_PACKS } from '../data/constants';
import { isComedyPack } from '../data/comedyCallouts';
import { AmbienceStyle, AppSettings, VoicePackId } from '../types/bingo';
import {
  announceBallCall,
  announceGameStart,
  announceWinnerResult,
  checkAiTtsStatus,
  countCachedTtsClips,
  extractAnnounceConfig,
  getRankedVoices,
  listCustomClipKeys,
  playTone,
  warmAradaClips,
} from '../utils/audioEngine';

interface AudioSettingsModalProps {
  open: boolean;
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onOpenAudioSlicer: () => void;
  onOpenVoiceRecorder?: () => void;
  onClose: () => void;
}

export const AudioSettingsModal: React.FC<AudioSettingsModalProps> = ({
  open,
  settings,
  onUpdateSettings,
  onOpenAudioSlicer,
  onOpenVoiceRecorder,
  onClose,
}) => {
  const [aiAvailable, setAiAvailable] = useState<boolean | null>(null);
  const [cachedTtsCount, setCachedTtsCount] = useState(0);
  const [customCount, setCustomCount] = useState(0);
  const [enVoices, setEnVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [amVoices, setAmVoices] = useState<SpeechSynthesisVoice[]>([]);

  useEffect(() => {
    if (!open) return;
    checkAiTtsStatus().then(setAiAvailable);
    countCachedTtsClips().then(setCachedTtsCount);
    listCustomClipKeys().then((k) => setCustomCount(k.length));
    warmAradaClips();

    const loadVoices = () => {
      setEnVoices(getRankedVoices('en'));
      setAmVoices(getRankedVoices('am'));
    };
    loadVoices();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.addEventListener('voiceschanged', loadVoices);
      return () => window.speechSynthesis.removeEventListener('voiceschanged', loadVoices);
    }
  }, [open]);

  if (!open) return null;

  const cfg = extractAnnounceConfig(settings);

  const testPhrases = [
    { label: 'Game Start', run: () => announceGameStart(cfg) },
    { label: 'B-1 (Wondelatew)', run: () => announceBallCall(1, cfg) },
    { label: 'N-39 (McTominay)', run: () => announceBallCall(39, cfg) },
    { label: 'I-30 (Payday)', run: () => announceBallCall(30, cfg) },
    { label: 'O-75 (Shimagilew)', run: () => announceBallCall(75, cfg) },
    { label: 'Winner!', run: () => announceWinnerResult(true, 12, cfg) },
    { label: 'Not Winner', run: () => announceWinnerResult(false, 12, cfg) },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 sm:p-6 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-[var(--fg)] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-500">
              <SlidersHorizontal className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold leading-tight">Audio &amp; Voice Studio</h2>
              <p className="text-xs text-[var(--fg-muted)]">
                Preview real Amharic Arada clips, mix 3 channels, and customize voices.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[var(--fg-muted)] hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close audio settings"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
          {/* 3-Channel Volume Mixer */}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-4 space-y-4">
            <div className="flex items-center justify-between">
              <div className="text-xs font-extrabold tracking-wide text-[var(--fg)]">3-Channel Volume Mixer</div>
              <span className="text-[11px] text-[var(--fg-muted)]">Instant live control</span>
            </div>

            {/* Voice Callouts */}
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => onUpdateSettings({ soundEnabled: !settings.soundEnabled })}
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border cursor-pointer ${
                  settings.soundEnabled
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--fg-muted)]'
                }`}
                title="Toggle voice callouts"
              >
                {settings.soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              </button>
              <div className="w-28 shrink-0">
                <div className="text-xs font-bold">Voice Callouts</div>
                <div className="text-[10px] text-[var(--fg-muted)]">Numbers &amp; wins</div>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.voiceVolume}
                onChange={(e) => onUpdateSettings({ voiceVolume: Number(e.target.value), volume: Number(e.target.value) })}
                className="flex-1 accent-emerald-500"
              />
              <span className="font-mono-num w-10 text-right text-xs font-bold">
                {Math.round(settings.voiceVolume * 100)}%
              </span>
            </div>

            {/* Coin Jingles & SFX */}
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => onUpdateSettings({ sfxEnabled: !settings.sfxEnabled })}
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border cursor-pointer ${
                  settings.sfxEnabled
                    ? 'border-amber-500/40 bg-amber-500/15 text-amber-600 dark:text-amber-400'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--fg-muted)]'
                }`}
                title="Toggle coin jingles & SFX"
              >
                <Coins className="h-4 w-4" />
              </button>
              <div className="w-28 shrink-0">
                <div className="text-xs font-bold">Coins &amp; SFX</div>
                <div className="text-[10px] text-[var(--fg-muted)]">Shuffle, chime, win</div>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.sfxVolume}
                onChange={(e) => onUpdateSettings({ sfxVolume: Number(e.target.value) })}
                onMouseUp={() => playTone('coin', true, settings.sfxVolume)}
                className="flex-1 accent-amber-500"
              />
              <span className="font-mono-num w-10 text-right text-xs font-bold">
                {Math.round(settings.sfxVolume * 100)}%
              </span>
            </div>

            {/* Background Hall Atmosphere */}
            <div className="space-y-2.5">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ ambienceEnabled: !settings.ambienceEnabled })}
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border cursor-pointer ${
                    settings.ambienceEnabled && settings.ambienceStyle !== 'off'
                      ? 'border-sky-500/40 bg-sky-500/15 text-sky-600 dark:text-sky-400'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--fg-muted)]'
                  }`}
                  title="Toggle background hall atmosphere"
                >
                  <Music2 className="h-4 w-4" />
                </button>
                <div className="w-28 shrink-0">
                  <div className="text-xs font-bold">Hall Atmosphere</div>
                  <div className="text-[10px] text-[var(--fg-muted)]">Background bed</div>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.ambienceVolume}
                  onChange={(e) => onUpdateSettings({ ambienceVolume: Number(e.target.value) })}
                  className="flex-1 accent-sky-500"
                />
                <span className="font-mono-num w-10 text-right text-xs font-bold">
                  {Math.round(settings.ambienceVolume * 100)}%
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5 pl-12 sm:grid-cols-4">
                {AMBIENCE_PRESETS.map((ap) => {
                  const active = settings.ambienceStyle === ap.id && (ap.id === 'off' || settings.ambienceEnabled);
                  return (
                    <button
                      key={ap.id}
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          ambienceStyle: ap.id as AmbienceStyle,
                          ambienceEnabled: ap.id !== 'off',
                        })
                      }
                      className={`rounded-lg border px-2 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                        active
                          ? 'border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                          : 'border-[var(--border)] bg-[var(--surface)] text-[var(--fg-muted)] hover:border-sky-500/50'
                      }`}
                    >
                      {ap.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Voice Pack Selector */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-extrabold">Voice Pack</div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAudioSlicer();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-extrabold text-slate-950 hover:bg-amber-400 cursor-pointer"
                >
                  <Scissors className="h-3.5 w-3.5" />
                  MP3 Slicer ({customCount})
                </button>
                {onOpenVoiceRecorder && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenVoiceRecorder();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-red-500 cursor-pointer"
                  >
                    <Mic className="h-3.5 w-3.5" />
                    Record Pack
                  </button>
                )}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {VOICE_PACKS.map((vp) => {
                const active = settings.voicePack === vp.id;
                return (
                  <button
                    key={vp.id}
                    type="button"
                    onClick={() => onUpdateSettings({ voicePack: vp.id as VoicePackId })}
                    className={`flex h-full flex-col overflow-hidden rounded-xl border p-3.5 text-left transition cursor-pointer ${
                      active
                        ? 'border-emerald-500 bg-emerald-500/10'
                        : 'border-[var(--border)] bg-[var(--surface-raised)] hover:border-amber-500/60'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
                      <span className="min-w-0 text-sm font-bold leading-snug">{vp.name}</span>
                      <span
                        className={`inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-bold whitespace-nowrap ${
                          active
                            ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                            : 'bg-white/60 text-emerald-700 dark:bg-white/8 dark:text-emerald-400'
                        }`}
                      >
                        {active && <CheckCircle2 className="h-3 w-3" />}
                        {active ? 'Active' : vp.badge}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-[var(--fg-muted)] leading-relaxed">{vp.description}</p>
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] leading-relaxed text-[var(--fg-muted)]">
              Tip: <strong>Arada Male</strong> plays 76 real human MP3 recordings bundled offline. Since no free multi-accent comedy bingo pack is hosted publicly online, you can also drop or slice any real human recordings into <strong>Amharic Female Host</strong> via the MP3 Slicer.
            </p>
          </div>

          {/* Realistic Voice Tuning */}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-extrabold">Realistic Voice Engine</div>
                <div className="text-[11px] text-[var(--fg-muted)]">
                  {settings.voicePack === 'arada_male'
                    ? 'Playing real sliced & cleaned recordings from Bingo_1.mp3 (76/76 clips bundled offline).'
                    : settings.voicePack === 'custom_clips'
                      ? `Amharic Female Host — playing ${customCount} custom MP3 clip(s) saved offline.`
                      : isComedyPack(settings.voicePack)
                        ? aiAvailable
                          ? `Comedy caller active · HD voice + offline cache (${cachedTtsCount} cached) with playful lines on every ball.`
                          : `Comedy caller active · using expressive fallback voice (${cachedTtsCount} cached offline).`
                        : aiAvailable
                          ? `Natural HD voices ready · ${cachedTtsCount} phrase(s) cached offline.`
                          : 'Using smart neural-ranked browser voices offline.'}
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.aiVoiceEnabled}
                  onChange={(e) => onUpdateSettings({ aiVoiceEnabled: e.target.checked })}
                  className="h-4 w-4 accent-emerald-600"
                />
                HD Natural Voice Cache
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[var(--fg-muted)]">Fallback English Voice</label>
                <select
                  value={settings.preferredEnVoiceName}
                  onChange={(e) => onUpdateSettings({ preferredEnVoiceName: e.target.value })}
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-semibold"
                >
                  <option value="">Auto-pick best neural voice</option>
                  {enVoices.map((v) => (
                    <option key={v.name} value={v.name}>
                      {v.name} ({v.lang})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[var(--fg-muted)]">Fallback Amharic Voice</label>
                <select
                  value={settings.preferredAmVoiceName}
                  onChange={(e) => onUpdateSettings({ preferredAmVoiceName: e.target.value })}
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-semibold"
                >
                  <option value="">{amVoices.length > 0 ? 'Auto-pick best Amharic' : 'No OS Amharic voice'}</option>
                  {amVoices.map((v) => (
                    <option key={v.name} value={v.name}>
                      {v.name} ({v.lang})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Live Phrase Preview Pad */}
          <div className="space-y-2">
            <div className="text-xs font-extrabold text-[var(--fg-muted)]">Preview Active Voice Pack &amp; SFX</div>
            <div className="flex flex-wrap gap-2">
              {testPhrases.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    p.run();
                    setTimeout(() => countCachedTtsClips().then(setCachedTtsCount), 1800);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 text-xs font-bold transition hover:border-amber-500 cursor-pointer"
                >
                  <Play className="h-3 w-3 text-amber-500" />
                  {p.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => playTone('shuffle', true, settings.sfxVolume)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 text-xs font-bold transition hover:border-amber-500 cursor-pointer"
              >
                <Play className="h-3 w-3 text-sky-500" />
                Drum Shuffle SFX
              </button>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end border-t border-[var(--border)] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-[var(--brand)] px-5 py-2 text-xs font-bold text-white hover:bg-[var(--brand-hover)] cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
