import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Coins,
  Copy,
  FileUp,
  Image as ImageIcon,
  LogOut,
  Mic,
  Moon,
  Music2,
  Play,
  Printer,
  RotateCcw,
  Scissors,
  ShieldCheck,
  SlidersHorizontal,
  SquarePen,
  Sun,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  AMBIENCE_PRESETS,
  PATTERN_OPTIONS,
  THEME_PRESETS,
  VOICE_PACKS,
} from '../data/constants';
import {
  AmbienceStyle,
  AppSettings,
  Cartela,
  DeckValidationReport,
  UsedPackageRecord,
  UserAccount,
  VoicePackId,
} from '../types/bingo';
import {
  announceBallCall,
  clearCustomClips,
  extractAnnounceConfig,
  listCustomClipKeys,
  normalizeClipKey,
  playTone,
  saveCustomClip,
} from '../utils/audioEngine';
import { parseCustomDeckJson, serializeDeckJson, validateDeck } from '../utils/cartelaDeck';
import { downloadTextFile } from '../utils/packageCrypto';
import { LedgerIntegrityReport } from '../utils/ledger';
import { BackupRestoreCard } from './BackupRestoreCard';
import { CloudSyncCard } from './CloudSyncCard';
import { LedgerIntegrityCard } from './LedgerIntegrityCard';
import { LogoGeneratorTool } from './LogoGeneratorTool';
import { OfflineDiagnosticsCard } from './OfflineDiagnosticsCard';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  user: UserAccount;
  hallId: string;
  settings: AppSettings;
  deck: Cartela[];
  usingCustomDeck: boolean;
  usedPackages: UsedPackageRecord[];
  isRoundActive: boolean;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onLogout: () => void;
  onOpenRecharge: () => void;
  onUploadCartelaPackage: (rawText: string, fileName: string) => Promise<{ ok: boolean; message: string }>;
  onImportCustomDeck: (deck: Cartela[]) => void;
  onResetDeck: () => void;
  onOpenPrintableDeck: () => void;
  onOpenCartelaEditor: () => void;
  onOpenAudioSlicer: () => void;
  onOpenVoiceRecorder: () => void;
  onOpenAudioSettings: () => void;
  onOpenAdminGenerator: () => void;
  onCloudSyncNow?: () => Promise<void>;
  lastCloudSyncSummary?: string | null;
  audioClipsVersion?: number;
  roundsCount?: number;
  usersCount?: number;
  onBackupRestored?: () => void;
  ledgerIntegrity?: LedgerIntegrityReport | null;
  ledgerAnchorMaxSeq?: number;
  checkingLedger?: boolean;
  onVerifyLedger?: () => void;
  onNotify: (text: string, tone?: 'success' | 'info' | 'error') => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  user,
  hallId,
  settings,
  deck,
  usingCustomDeck,
  usedPackages,
  isRoundActive,
  onUpdateSettings,
  onLogout,
  onOpenRecharge,
  onUploadCartelaPackage,
  onImportCustomDeck,
  onResetDeck,
  onOpenPrintableDeck,
  onOpenCartelaEditor,
  onOpenAudioSlicer,
  onOpenVoiceRecorder,
  onOpenAudioSettings,
  onOpenAdminGenerator,
  onCloudSyncNow,
  lastCloudSyncSummary,
  audioClipsVersion = 0,
  roundsCount = 0,
  usersCount = 1,
  onBackupRestored,
  ledgerIntegrity = null,
  ledgerAnchorMaxSeq = 0,
  checkingLedger = false,
  onVerifyLedger,
  onNotify,
}) => {
  const kmtfRef = useRef<HTMLInputElement>(null);
  const bgRef = useRef<HTMLInputElement>(null);
  const deckRef = useRef<HTMLInputElement>(null);
  const clipsRef = useRef<HTMLInputElement>(null);

  const [kmtfMsg, setKmtfMsg] = useState<{ ok: boolean; message: string } | null>(null);
  const [validationReport, setValidationReport] = useState<DeckValidationReport | null>(null);
  const [customClipCount, setCustomClipCount] = useState(0);

  useEffect(() => {
    listCustomClipKeys().then((keys) => setCustomClipCount(keys.length));
  }, [audioClipsVersion]);

  const handleKmtfFile = async (file: File | undefined) => {
    if (!file) return;
    setKmtfMsg(null);
    const text = await file.text();
    const res = await onUploadCartelaPackage(text, file.name);
    setKmtfMsg(res);
  };

  const handleCustomBg = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUpdateSettings({ themeId: 'custom', customBgDataUrl: reader.result });
        onNotify('Custom wallpaper applied', 'success');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDeckUpload = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    const parsed = parseCustomDeckJson(text);
    if (parsed.error) {
      onNotify(parsed.error, 'error');
      return;
    }
    const report = validateDeck(parsed.deck, parsed.deck.length);
    setValidationReport(report);
    onImportCustomDeck(parsed.deck);
    onNotify(`Imported ${parsed.deck.length} cartelas (${report.issues.length} notices)`, 'success');
  };

  const handleClipsUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    let saved = 0;
    for (const file of Array.from(files)) {
      const key = normalizeClipKey(file.name);
      if (key) {
        const ok = await saveCustomClip(key, file);
        if (ok) saved++;
      }
    }
    const allKeys = await listCustomClipKeys();
    setCustomClipCount(allKeys.length);
    if (saved > 0) {
      onUpdateSettings({ voicePack: 'custom_clips' });
      onNotify(`Saved ${saved} audio clip(s) offline (${allKeys.length} total)`, 'success');
    } else {
      onNotify('No matching filenames found (use B1.mp3–O75.mp3, start.mp3, win.mp3, nowin.mp3)', 'error');
    }
  };

  const unlockPct = Math.round((user.unlockedCartelas.length / deck.length) * 100);
  const isOwner = user.role === 'owner';
  const rulesLocked = !isOwner || isRoundActive;

  return (
    <div className="mx-auto w-full max-w-[1160px] space-y-6 px-4 py-6 sm:px-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border)] pb-5">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Coins &amp; Settings</h1>
          <p className="mt-1 text-sm text-[var(--fg-muted)]">
            Manage your wallet, unlock cartela packages, customize themes, and tune voice packs.
          </p>
        </div>
        <PWAInstallButton variant="settings" />
      </div>

      {/* Top Row: Profile + Coin Wallet */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 lg:col-span-5">
          <div>
            <div className="text-xs font-semibold text-[var(--fg-muted)]">Signed-in Account</div>
            <div className="mt-1 text-2xl font-extrabold">{user.displayName}</div>
            <div className="mt-0.5 text-xs text-[var(--fg-muted)]">
              @{user.username} ·{' '}
              {user.role === 'owner'
                ? 'Hall Owner'
                : user.role === 'operator'
                  ? 'Hall Operator'
                  : 'Player Account'}
            </div>
            <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2">
              <div className="min-w-0">
                <div className="text-[10px] font-semibold text-[var(--fg-muted)]">Hall Device ID</div>
                <div className="font-mono-num text-xs font-extrabold tracking-wide">{hallId}</div>
              </div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(hallId).catch(() => {});
                  onNotify('Hall Device ID copied — share with developer for locked packages', 'info');
                }}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-bold hover:border-amber-500 cursor-pointer"
              >
                <Copy className="h-3 w-3" />
                Copy
              </button>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex w-fit items-center gap-2 rounded-lg border border-red-500/35 px-4 py-2 text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-500/10 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
            {isOwner && (
              <button
                type="button"
                onClick={onOpenAdminGenerator}
                className="inline-flex w-fit items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-xs font-bold text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 cursor-pointer"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Open Admin Generator
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 lg:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--fg-muted)]">
                <Coins className="h-3.5 w-3.5 text-amber-500" />
                Current Coin Balance
              </div>
              <div className="mt-1 font-mono-num text-4xl font-extrabold text-amber-600 dark:text-amber-400">
                {user.balance.toLocaleString()} <span className="text-lg font-bold">ብር</span>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenRecharge}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-emerald-500 cursor-pointer"
            >
              <Coins className="h-4 w-4" />
              Recharge Coins
            </button>
          </div>
          <p className="mt-4 text-xs text-[var(--fg-muted)]">
            Accepts only developer-signed <strong>.bmn</strong> offline files and verified <strong>HB2</strong> recharge codes.
          </p>
        </div>
      </div>

      {/* Cartela Package Unlock + Deck Validator + Print */}
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-extrabold">Cartela Deck &amp; Unlock Packages</h2>
            <p className="mt-0.5 text-xs text-[var(--fg-muted)]">
              Unlocked cartelas: <strong className="font-mono-num">{user.unlockedCartelas.length} / {deck.length}</strong>{' '}
              · Locked: <strong className="font-mono-num">{Math.max(0, deck.length - user.unlockedCartelas.length)}</strong>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={rulesLocked}
              onClick={onOpenCartelaEditor}
              title={isRoundActive ? 'Locked while a round is active' : !isOwner ? 'Owner only' : undefined}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-400 disabled:opacity-45 cursor-pointer"
            >
              <SquarePen className="h-3.5 w-3.5" />
              Edit Cards
            </button>
            <button
              type="button"
              onClick={onOpenPrintableDeck}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-3.5 py-2 text-xs font-bold hover:border-amber-500 cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              Print Cartelas
            </button>
            <button
              type="button"
              onClick={() => {
                setValidationReport(validateDeck(deck, deck.length));
                onNotify('Deck validation complete', 'info');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-3.5 py-2 text-xs font-bold hover:border-amber-500 cursor-pointer"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
              Validate Deck
            </button>
          </div>
        </div>

        {/* Unlock progress bar */}
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
          <div
            className="h-full rounded-full bg-gradient-to-r from-amber-500 to-emerald-500 transition-all"
            style={{ width: `${Math.min(100, unlockPct)}%` }}
          />
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {/* Upload .kmtf */}
          <div>
            <input
              ref={kmtfRef}
              type="file"
              accept=".kmtf,.json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                handleKmtfFile(f);
              }}
            />
            <button
              type="button"
              onClick={() => kmtfRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                handleKmtfFile(e.dataTransfer.files?.[0]);
              }}
              className="flex w-full items-center gap-3 rounded-xl border-2 border-dashed border-[var(--border)] bg-[var(--surface-raised)] px-4 py-4 text-left transition hover:border-amber-500 cursor-pointer"
            >
              <FileUp className="h-6 w-6 shrink-0 text-amber-500" />
              <div>
                <div className="text-sm font-bold">Upload Cartela Unlock File (.kmtf)</div>
                <div className="text-xs text-[var(--fg-muted)]">File-based single-use offline unlock</div>
              </div>
            </button>
            {kmtfMsg && (
              <p
                className={`mt-2 text-xs font-semibold ${
                  kmtfMsg.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                }`}
              >
                {kmtfMsg.message}
              </p>
            )}
          </div>

          {/* Custom Deck JSON */}
          <div className="flex flex-col justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-4">
            <div className="text-xs font-semibold text-[var(--fg-muted)]">
              Active deck: <strong className="text-[var(--fg)]">{usingCustomDeck ? 'Custom imported deck' : 'Built-in validated 200-card deck'}</strong>
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                ref={deckRef}
                type="file"
                accept=".json,.hbd"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  handleDeckUpload(f);
                }}
              />
              <button
                type="button"
                disabled={rulesLocked}
                onClick={() => deckRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold hover:bg-slate-200/50 dark:hover:bg-slate-800 disabled:opacity-45 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                Import JSON Deck
              </button>
              <button
                type="button"
                onClick={() => downloadTextFile('happy-bingo-deck-200.json', serializeDeckJson(deck))}
                className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold hover:bg-slate-200/50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Export JSON
              </button>
              {usingCustomDeck && (
                <button
                  type="button"
                  disabled={rulesLocked}
                  onClick={() => {
                    onResetDeck();
                    setValidationReport(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-500/10 disabled:opacity-45 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Deck validation report */}
        {validationReport && (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-4 text-xs">
            <div className="flex items-center gap-2 font-bold">
              <CheckCircle2 className={`h-4 w-4 ${validationReport.issues.length === 0 ? 'text-emerald-500' : 'text-amber-500'}`} />
              <span>
                Validation: {validationReport.validCards}/{validationReport.totalCards} valid cards ·{' '}
                {validationReport.issues.length} issue(s)
              </span>
            </div>
            {validationReport.issues.slice(0, 6).map((issue, idx) => (
              <div key={idx} className="mt-1 text-[var(--fg-muted)]">
                Card #{issue.cardId}: {issue.message}
              </div>
            ))}
          </div>
        )}

        {/* Recent redeemed packages */}
        {usedPackages.length > 0 && (
          <div className="border-t border-[var(--border)] pt-4">
            <div className="mb-2 text-xs font-bold text-[var(--fg-muted)]">Redeemed Package History ({usedPackages.length})</div>
            <div className="max-h-36 space-y-1.5 overflow-y-auto text-xs">
              {usedPackages.slice(0, 10).map((p) => (
                <div key={p.pkgId} className="flex items-center justify-between gap-2 text-[var(--fg-muted)]">
                  <span>
                    <strong className="font-mono-num uppercase text-[var(--fg)]">{p.kind}</strong> · {p.summary}
                  </span>
                  <span className="font-mono-num shrink-0">
                    {new Date(p.redeemedAt).toLocaleDateString()}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Theme & Wallpaper Gallery */}
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-extrabold">Appearance &amp; Wallpapers</h2>
            <p className="text-xs text-[var(--fg-muted)]">Choose light/dark mode and a crisp background theme.</p>
          </div>
          <div className="flex rounded-xl bg-slate-200/70 p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => onUpdateSettings({ colorMode: 'light' })}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold cursor-pointer ${
                settings.colorMode === 'light' ? 'bg-[var(--surface)] text-[var(--fg)] shadow-sm' : 'text-[var(--fg-muted)]'
              }`}
            >
              <Sun className="h-3.5 w-3.5" />
              Light
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ colorMode: 'dark' })}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold cursor-pointer ${
                settings.colorMode === 'dark' ? 'bg-[var(--surface)] text-[var(--fg)] shadow-sm' : 'text-[var(--fg-muted)]'
              }`}
            >
              <Moon className="h-3.5 w-3.5" />
              Dark
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {THEME_PRESETS.map((preset) => {
            const active = settings.themeId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() =>
                  onUpdateSettings({
                    themeId: preset.id,
                    colorMode: preset.defaultDark ? 'dark' : 'light',
                  })
                }
                className={`group overflow-hidden rounded-xl border text-left transition cursor-pointer ${
                  active ? 'border-amber-500 ring-2 ring-amber-500/40' : 'border-[var(--border)] hover:border-slate-400'
                }`}
              >
                <div
                  className="h-20 w-full bg-cover bg-center"
                  style={
                    preset.image
                      ? { backgroundImage: `url(${preset.image})` }
                      : { backgroundColor: preset.solidColor }
                  }
                />
                <div className="bg-[var(--surface-raised)] px-3 py-2">
                  <div className="truncate text-xs font-bold">{preset.name}</div>
                  <div className="truncate text-[10px] text-[var(--fg-muted)]">{preset.subtitle}</div>
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={bgRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              handleCustomBg(f);
            }}
          />
          <button
            type="button"
            onClick={() => bgRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-3.5 py-2 text-xs font-semibold hover:border-amber-500 cursor-pointer"
          >
            <ImageIcon className="h-3.5 w-3.5" />
            Upload Custom Background
          </button>
          <button
            type="button"
            onClick={() => onUpdateSettings({ themeId: 'midnight_gold', colorMode: 'dark', customBgDataUrl: null })}
            className="rounded-lg px-3 py-2 text-xs font-semibold text-[var(--fg-muted)] hover:text-[var(--fg)] cursor-pointer"
          >
            Reset to Default
          </button>
        </div>
      </div>

      {/* Custom Branded Hall Logo Generator */}
      <LogoGeneratorTool
        hallName={settings.hallName || 'Happy Bingo'}
        currentLogoDataUrl={settings.customLogoDataUrl}
        onApplyLogo={(dataUrl) => onUpdateSettings({ customLogoDataUrl: dataUrl })}
        onNotify={onNotify}
      />

      {/* Dedicated Audio Volume Mixer Card */}
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-extrabold">Audio Volume Mixer</h2>
            <p className="text-xs text-[var(--fg-muted)]">
              Independently balance voice callouts, coin jingles &amp; sound effects, and background hall atmosphere.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenAudioSettings}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3.5 py-2 text-xs font-bold text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 cursor-pointer"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Open Audio Studio
          </button>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {/* Voice Callouts Channel */}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-sm font-bold">Voice Callouts</div>
              <button
                type="button"
                onClick={() => onUpdateSettings({ soundEnabled: !settings.soundEnabled })}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                  settings.soundEnabled
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {settings.soundEnabled ? <Volume2 className="h-3 w-3" /> : <VolumeX className="h-3 w-3" />}
                {settings.soundEnabled ? 'On' : 'Muted'}
              </button>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.voiceVolume}
              onChange={(e) => onUpdateSettings({ voiceVolume: Number(e.target.value), volume: Number(e.target.value) })}
              className="w-full accent-emerald-500"
            />
            <div className="flex items-center justify-between text-xs text-[var(--fg-muted)]">
              <span>Numbers, Start &amp; Win</span>
              <span className="font-mono-num font-bold text-[var(--fg)]">{Math.round(settings.voiceVolume * 100)}%</span>
            </div>
          </div>

          {/* Coin Jingles & SFX Channel */}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-sm font-bold">Coins &amp; SFX</div>
              <button
                type="button"
                onClick={() => onUpdateSettings({ sfxEnabled: !settings.sfxEnabled })}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                  settings.sfxEnabled
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                <Coins className="h-3 w-3" />
                {settings.sfxEnabled ? 'On' : 'Muted'}
              </button>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.sfxVolume}
              onChange={(e) => onUpdateSettings({ sfxVolume: Number(e.target.value) })}
              onMouseUp={() => playTone('coin', true, settings.sfxVolume)}
              className="w-full accent-amber-500"
            />
            <div className="flex items-center justify-between text-xs text-[var(--fg-muted)]">
              <span>Shuffle, chimes &amp; coins</span>
              <span className="font-mono-num font-bold text-[var(--fg)]">{Math.round(settings.sfxVolume * 100)}%</span>
            </div>
          </div>

          {/* Hall Atmosphere Channel */}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-sm font-bold">Hall Atmosphere</div>
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({
                    ambienceEnabled: !settings.ambienceEnabled,
                    ambienceStyle: settings.ambienceStyle === 'off' ? 'hall_hum' : settings.ambienceStyle,
                  })
                }
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                  settings.ambienceEnabled && settings.ambienceStyle !== 'off'
                    ? 'bg-sky-600 text-white'
                    : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                <Music2 className="h-3 w-3" />
                {settings.ambienceEnabled && settings.ambienceStyle !== 'off' ? 'On' : 'Off'}
              </button>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.ambienceVolume}
              onChange={(e) => onUpdateSettings({ ambienceVolume: Number(e.target.value) })}
              className="w-full accent-sky-500"
            />
            <div className="flex items-center justify-between gap-2 text-xs text-[var(--fg-muted)]">
              <select
                value={settings.ambienceStyle}
                onChange={(e) => {
                  const val = e.target.value as AmbienceStyle;
                  onUpdateSettings({ ambienceStyle: val, ambienceEnabled: val !== 'off' });
                }}
                className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--fg)]"
              >
                {AMBIENCE_PRESETS.map((ap) => (
                  <option key={ap.id} value={ap.id}>
                    {ap.label}
                  </option>
                ))}
              </select>
              <span className="font-mono-num font-bold text-[var(--fg)]">{Math.round(settings.ambienceVolume * 100)}%</span>
            </div>
          </div>
        </div>
      </div>

      {/* Sound Effects & Voice Packs */}
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-extrabold">Voice Packs &amp; Custom Clips</h2>
            <p className="text-xs text-[var(--fg-muted)]">
              Arada Male plays 76 real sliced MP3s, Amharic Female Host uses your custom MP3 pack, and comedy accents use cached HD voices offline.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => announceBallCall(1, extractAnnounceConfig(settings))}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-1.5 text-xs font-bold hover:border-amber-500 cursor-pointer"
            >
              <Play className="h-3.5 w-3.5" />
              Test Call (B-1)
            </button>
          </div>
        </div>

        {/* Voice Pack cards */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {VOICE_PACKS.map((vp) => {
            const active = settings.voicePack === vp.id;
            return (
              <button
                key={vp.id}
                type="button"
                onClick={() => {
                  onUpdateSettings({ voicePack: vp.id as VoicePackId });
                  onNotify(`Voice pack switched to ${vp.name}`, 'info');
                }}
                className={`flex h-full flex-col overflow-hidden rounded-xl border p-4 text-left transition cursor-pointer ${
                  active ? 'border-emerald-500 bg-emerald-500/10' : 'border-[var(--border)] bg-[var(--surface-raised)] hover:border-amber-500/60'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
                  <span className="min-w-0 text-sm font-bold leading-snug">{vp.name}</span>
                  <span
                    className={`inline-flex shrink-0 items-center rounded-md px-1.5 py-0.5 text-[10px] font-bold whitespace-nowrap ${
                      active
                        ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                        : 'bg-white/60 text-emerald-700 dark:bg-white/8 dark:text-emerald-400'
                    }`}
                  >
                    {active ? 'Active' : vp.badge}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-[var(--fg-muted)] leading-relaxed">{vp.description}</p>
              </button>
            );
          })}
        </div>

        {/* Show nicknames toggle + Custom MP3 uploader */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
          <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={settings.showAmharicNicknames}
              onChange={(e) => onUpdateSettings({ showAmharicNicknames: e.target.checked })}
              className="h-4 w-4 accent-amber-500"
            />
            Show Amharic &amp; Arada nickname subtitles beneath current ball
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenAudioSlicer}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-extrabold text-slate-950 hover:bg-amber-400 cursor-pointer"
            >
              <Scissors className="h-3.5 w-3.5" />
              Slice Audio (MP3)
            </button>
            <button
              type="button"
              onClick={onOpenVoiceRecorder}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-red-500 cursor-pointer"
            >
              <Mic className="h-3.5 w-3.5" />
              Record / Share Pack
            </button>
            <input
              ref={clipsRef}
              type="file"
              multiple
              accept="audio/*"
              className="hidden"
              onChange={(e) => {
                handleClipsUpload(e.target.files);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => clipsRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-1.5 text-xs font-semibold hover:border-amber-500 cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" />
              Upload Female Host MP3s ({customClipCount})
            </button>
            {customClipCount > 0 && (
              <button
                type="button"
                onClick={async () => {
                  await clearCustomClips();
                  setCustomClipCount(0);
                  onNotify('Cleared custom voice clips', 'info');
                }}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-500/10 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear
              </button>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-4">
          <div className="text-xs font-bold">Offline Arada Voice Pack Ready</div>
          <div className="mt-0.5 text-[11px] text-[var(--fg-muted)]">
            All 76 sliced clips (Start + B1–O75, ~1.6 MB total) are bundled and precached directly for airplane-mode play. The original 12 MB raw track was removed from <span className="font-mono-num">public/</span> to keep downloads fast.
          </div>
        </div>
      </div>

      {/* Game Rules & Hall Identity */}
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-extrabold">Game Rules &amp; Hall Details</h2>
          {rulesLocked && (
            <span className="rounded-md border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-xs font-bold text-amber-700 dark:text-amber-300">
              {isRoundActive ? 'Locked while round is active' : 'Owner access required'}
            </span>
          )}
        </div>
        <div className="grid gap-5 md:grid-cols-2">
          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs font-semibold">
              <span className="text-[var(--fg-muted)]">House Deduction Percentage</span>
              <span className="font-mono-num font-bold text-amber-600 dark:text-amber-400">
                {settings.deductionPercent}%
              </span>
            </div>
            <input
              type="range"
              min={10}
              max={50}
              step={5}
              disabled={rulesLocked}
              value={settings.deductionPercent}
              onChange={(e) => onUpdateSettings({ deductionPercent: Number(e.target.value) })}
              className="w-full accent-amber-500 disabled:opacity-45"
            />
            <div className="mt-1 flex justify-between text-[11px] text-[var(--fg-muted)]">
              <span>10%</span>
              <button
                type="button"
                disabled={rulesLocked}
                onClick={() => onUpdateSettings({ deductionPercent: 20 })}
                className="font-semibold hover:text-[var(--fg)] disabled:opacity-45 cursor-pointer"
              >
                Reset to 20%
              </button>
              <span>50%</span>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[var(--fg-muted)]">Default Win Pattern</label>
            <select
              disabled={rulesLocked}
              value={settings.defaultPatternMode}
              onChange={(e) => onUpdateSettings({ defaultPatternMode: e.target.value as AppSettings['defaultPatternMode'] })}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 text-sm font-semibold disabled:opacity-45"
            >
              {PATTERN_OPTIONS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label} — {p.amharic}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[var(--fg-muted)]">Hall Name (shown on printed cards)</label>
            <input
              type="text"
              disabled={rulesLocked}
              value={settings.hallName}
              onChange={(e) => onUpdateSettings({ hallName: e.target.value })}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 text-sm font-semibold disabled:opacity-45"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[var(--fg-muted)]">Support Phone Number</label>
            <input
              type="text"
              disabled={rulesLocked}
              value={settings.contactPhone}
              onChange={(e) => onUpdateSettings({ contactPhone: e.target.value })}
              className="font-mono-num w-full rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 text-sm font-semibold disabled:opacity-45"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-6 border-t border-[var(--border)] pt-4">
          <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
            <input
              type="checkbox"
              disabled={rulesLocked}
              checked={settings.autoAlertOnWin}
              onChange={(e) => onUpdateSettings({ autoAlertOnWin: e.target.checked })}
              className="h-4 w-4 accent-emerald-600"
            />
            Show live Bingo Alert banner when an active card wins
          </label>
          <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
            <input
              type="checkbox"
              disabled={rulesLocked}
              checked={settings.autoPauseOnWin}
              onChange={(e) => onUpdateSettings({ autoPauseOnWin: e.target.checked })}
              className="h-4 w-4 accent-amber-500"
            />
            Automatically pause auto-draw when a winner is detected
          </label>
          <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
            <input
              type="checkbox"
              disabled={rulesLocked}
              checked={settings.manualCallingEnabled}
              onChange={(e) => onUpdateSettings({ manualCallingEnabled: e.target.checked })}
              className="h-4 w-4 accent-red-500"
            />
            Allow owner manual ball calling (off by default; requires confirmation &amp; logged)
          </label>
        </div>
      </div>

      {/* Permanent Cloud Database Sync for Redeemed Codes & Round Reports */}
      <CloudSyncCard
        onSyncNow={onCloudSyncNow}
        lastSyncSummary={lastCloudSyncSummary}
        onNotify={onNotify}
      />

      {/* One-Click Checksum-Verified Backup & Restore (IndexedDB) */}
      <BackupRestoreCard
        hallId={hallId}
        roundsCount={roundsCount}
        usersCount={usersCount}
        hasActiveRound={isRoundActive}
        onRestored={() => onBackupRestored?.()}
        onNotify={onNotify}
      />

      {/* Signed Append-Only Balance Ledger & Browser Security Limits */}
      <LedgerIntegrityCard
        report={ledgerIntegrity}
        anchorMaxSeq={ledgerAnchorMaxSeq}
        checking={checkingLedger}
        onRecheck={() => onVerifyLedger?.()}
      />

      {/* Offline Service Worker, Audio & Package Integrity Diagnostics */}
      <OfflineDiagnosticsCard
        hallId={hallId}
        usedPackageCount={usedPackages.length}
        onNotify={onNotify}
      />
    </div>
  );
};
