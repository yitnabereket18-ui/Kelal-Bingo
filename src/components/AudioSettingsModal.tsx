import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Coins,
  Mic,
  Minus,
  Music2,
  Play,
  Plus,
  Scissors,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AMBIENCE_PRESETS, VOICE_PACKS } from '../data/constants';
import { AmbienceStyle, AppSettings, VoicePackId } from '../types/bingo';
import {
  announceBallCall,
  announceGameStart,
  announceWinnerResult,
  extractAnnounceConfig,
  listCustomClipKeys,
  playShuffleDrum,
  playTone,
  warmVoiceClips,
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
  const [customCount, setCustomCount] = useState(0);
  const [packsExpanded, setPacksExpanded] = useState(false);

  useEffect(() => {
    if (!open) return;
    listCustomClipKeys().then((k) => setCustomCount(k.length));
    warmVoiceClips(settings.voicePack);
  }, [open, settings.voicePack]);

  if (!open) return null;

  const cfg = extractAnnounceConfig(settings);
  const activePack = VOICE_PACKS.find((v) => v.id === settings.voicePack);

  const testPhrases = [
    { label: 'Start', run: () => announceGameStart(cfg) },
    { label: 'B-1', run: () => announceBallCall(1, cfg) },
    { label: 'I-30', run: () => announceBallCall(30, cfg) },
    { label: 'O-75', run: () => announceBallCall(75, cfg) },
    { label: 'Winner', run: () => announceWinnerResult(true, 12, cfg) },
    { label: 'Not Win', run: () => announceWinnerResult(false, 12, cfg) },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center overflow-y-auto bg-slate-950/75 p-3 sm:p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="my-auto flex max-h-[92vh] max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-[var(--fg)] shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--border)] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-500">
              <SlidersHorizontal className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-extrabold leading-tight">Sound &amp; Voice</h2>
              <p className="text-xs text-[var(--fg-muted)]">
                Simple volume and voice controls.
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
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* Volume Mixer */}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-4 space-y-3.5">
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
                title="Toggle voice"
              >
                {settings.soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              </button>
              <div className="w-24 shrink-0 text-xs font-bold">Voice</div>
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

            {/* Sound Effects (Master Jingles & SFX toggle) */}
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => onUpdateSettings({ sfxEnabled: !settings.sfxEnabled })}
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border cursor-pointer ${
                  settings.sfxEnabled
                    ? 'border-amber-500/40 bg-amber-500/15 text-amber-600 dark:text-amber-400'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--fg-muted)]'
                }`}
                title="Toggle sound effects"
              >
                <Coins className="h-4 w-4" />
              </button>
              <div className="w-24 shrink-0 text-xs font-bold">Sound Effects</div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.sfxVolume}
                onChange={(e) => onUpdateSettings({ sfxVolume: Number(e.target.value) })}
                onMouseUp={() => playTone('coin', true, settings.sfxVolume)}
                onTouchEnd={() => playTone('coin', true, settings.sfxVolume)}
                aria-label="Sound effects volume"
                className="flex-1 accent-amber-500"
              />
              <span className="font-mono-num w-10 text-right text-xs font-bold">
                {Math.round(settings.sfxVolume * 100)}%
              </span>
            </div>

            {/* Independent Drum Roll & Ball Pop SFX fine-tuning */}
            <div className="space-y-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 pl-3 sm:ml-12">
              <div className="flex items-center gap-2.5">
                <div className="w-20 shrink-0 text-[11px] font-bold text-[var(--fg-muted)]">Drum Roll</div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  disabled={!settings.sfxEnabled}
                  value={settings.drumVolume ?? settings.sfxVolume}
                  onChange={(e) => onUpdateSettings({ drumVolume: Number(e.target.value) })}
                  onMouseUp={() => playShuffleDrum(true, settings.drumVolume ?? settings.sfxVolume, 1100)}
                  onTouchEnd={() => playShuffleDrum(true, settings.drumVolume ?? settings.sfxVolume, 1100)}
                  aria-label="Drum roll volume"
                  className="flex-1 accent-orange-500 disabled:opacity-45"
                />
                <span className="font-mono-num w-9 text-right text-[11px] font-bold">
                  {Math.round((settings.drumVolume ?? settings.sfxVolume) * 100)}%
                </span>
                <button
                  type="button"
                  disabled={!settings.sfxEnabled}
                  onClick={() => playShuffleDrum(true, settings.drumVolume ?? settings.sfxVolume, 1200)}
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] hover:border-orange-500 disabled:opacity-40 cursor-pointer"
                  title="Preview drum roll"
                  aria-label="Preview drum roll"
                >
                  <Play className="h-3 w-3 text-orange-500" />
                </button>
              </div>

              <div className="flex items-center gap-2.5">
                <div className="w-20 shrink-0 text-[11px] font-bold text-[var(--fg-muted)]">Ball Pop</div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  disabled={!settings.sfxEnabled}
                  value={settings.ballPopVolume ?? settings.sfxVolume}
                  onChange={(e) => onUpdateSettings({ ballPopVolume: Number(e.target.value) })}
                  onMouseUp={() => playTone('draw', true, settings.ballPopVolume ?? settings.sfxVolume)}
                  onTouchEnd={() => playTone('draw', true, settings.ballPopVolume ?? settings.sfxVolume)}
                  aria-label="Ball pop sound volume"
                  className="flex-1 accent-teal-500 disabled:opacity-45"
                />
                <span className="font-mono-num w-9 text-right text-[11px] font-bold">
                  {Math.round((settings.ballPopVolume ?? settings.sfxVolume) * 100)}%
                </span>
                <button
                  type="button"
                  disabled={!settings.sfxEnabled}
                  onClick={() => playTone('draw', true, settings.ballPopVolume ?? settings.sfxVolume)}
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] hover:border-teal-500 disabled:opacity-40 cursor-pointer"
                  title="Preview ball pop"
                  aria-label="Preview ball pop"
                >
                  <Play className="h-3 w-3 text-teal-500" />
                </button>
              </div>
            </div>

            {/* Background Sound */}
            <div className="space-y-2">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ ambienceEnabled: !settings.ambienceEnabled })}
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border cursor-pointer ${
                    settings.ambienceEnabled && settings.ambienceStyle !== 'off'
                      ? 'border-sky-500/40 bg-sky-500/15 text-sky-600 dark:text-sky-400'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--fg-muted)]'
                  }`}
                  title="Toggle background sound"
                >
                  <Music2 className="h-4 w-4" />
                </button>
                <div className="w-24 shrink-0 text-xs font-bold">Background</div>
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

              <div className="flex flex-wrap gap-1.5 pl-12">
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
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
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

          {/* Compact Collapsible Voice Pack Toggle (+ / -) */}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setPacksExpanded((v) => !v)}
                className="inline-flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/12 px-3 py-1.5 text-xs font-extrabold text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 cursor-pointer"
              >
                <span>Voice Pack</span>
                <span className="font-normal opacity-80">· {activePack?.name ?? settings.voicePack}</span>
                {packsExpanded ? <Minus className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              </button>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAudioSlicer();
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1.5 text-[11px] font-extrabold text-slate-950 hover:bg-amber-400 cursor-pointer"
                >
                  <Scissors className="h-3 w-3" />
                  Slice ({customCount})
                </button>
                {onOpenVoiceRecorder && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenVoiceRecorder();
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1.5 text-[11px] font-extrabold text-white hover:bg-red-500 cursor-pointer"
                  >
                    <Mic className="h-3 w-3" />
                    Record
                  </button>
                )}
              </div>
            </div>

            {packsExpanded && (
              <div className="grid grid-cols-2 gap-1.5 pt-1 sm:grid-cols-3 md:grid-cols-4">
                {VOICE_PACKS.map((vp) => {
                  const active = settings.voicePack === vp.id;
                  return (
                    <button
                      key={vp.id}
                      type="button"
                      onClick={() => onUpdateSettings({ voicePack: vp.id as VoicePackId })}
                      title={vp.description}
                      className={`flex items-center justify-between gap-1.5 rounded-lg border px-2.5 py-2 text-left transition cursor-pointer ${
                        active
                          ? 'border-emerald-500 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200'
                          : 'border-[var(--border)] bg-[var(--surface)] hover:border-amber-500/60'
                      }`}
                    >
                      <span className="truncate text-xs font-bold">{vp.name}</span>
                      {active ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                      ) : (
                        <span className="shrink-0 text-[9px] font-semibold text-[var(--fg-muted)]">
                          {vp.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Quick Sound Test */}
          <div className="flex flex-wrap items-center gap-1.5">
            {testPhrases.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => p.run()}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-2.5 py-1.5 text-xs font-bold hover:border-amber-500 cursor-pointer"
              >
                <Play className="h-3 w-3 text-amber-500" />
                {p.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => playShuffleDrum(true, settings.drumVolume ?? settings.sfxVolume, 1650)}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-2.5 py-1.5 text-xs font-bold hover:border-amber-500 cursor-pointer"
            >
              <Play className="h-3 w-3 text-sky-500" />
              Drum
            </button>
            <button
              type="button"
              onClick={() => playTone('draw', true, settings.ballPopVolume ?? settings.sfxVolume)}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-2.5 py-1.5 text-xs font-bold hover:border-teal-500 cursor-pointer"
            >
              <Play className="h-3 w-3 text-teal-500" />
              Pop
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-end border-t border-[var(--border)] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-[var(--brand)] px-6 py-2 text-sm font-bold text-white hover:bg-[var(--brand-hover)] cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
