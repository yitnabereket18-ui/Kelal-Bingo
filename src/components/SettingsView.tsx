import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Coins,
  Copy,
  Download,
  Eye,
  FileText,
  FileUp,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  LogOut,
  Mic,
  Minus,
  Moon,
  Music2,
  Palette,
  Play,
  Plus,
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
  X,
} from 'lucide-react';
import {
  AMBIENCE_PRESETS,
  BINGO_COLUMN_THEMES,
  BINGO_LETTERS,
  PATTERN_OPTIONS,
  THEME_PRESETS,
  VOICE_PACKS,
  getBingoColumnTheme,
} from '../data/constants';
import {
  AmbienceStyle,
  AppSettings,
  BingoColumnThemeId,
  Cartela,
  DeckValidationReport,
  DerashRoundingMode,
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
import {
  SavedCartelaFile,
  deleteCartelaFile,
  detectCartelaMediaKind,
  formatFileSize,
  loadSavedCartelaFiles,
  saveCartelaFile,
} from '../utils/cartelaFiles';
import { formatPercentDecimal, parsePercentInput } from '../utils/gameRules';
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
  const [percentDraft, setPercentDraft] = useState<string>(formatPercentDecimal(settings.deductionPercent));
  const [voicePacksOpen, setVoicePacksOpen] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [savedFiles, setSavedFiles] = useState<SavedCartelaFile[]>([]);
  const [previewFile, setPreviewFile] = useState<SavedCartelaFile | null>(null);
  const [activeSection, setActiveSection] = useState<
    'wallet' | 'cards' | 'themes' | 'sound' | 'rules' | 'backup' | 'all'
  >(() => {
    try {
      const saved = sessionStorage.getItem('kelal_settings_tab');
      if (
        saved === 'wallet' ||
        saved === 'cards' ||
        saved === 'themes' ||
        saved === 'sound' ||
        saved === 'rules' ||
        saved === 'backup' ||
        saved === 'all'
      ) {
        return saved;
      }
    } catch {
      // ignore storage access issues
    }
    return 'wallet';
  });

  useEffect(() => {
    try {
      sessionStorage.setItem('kelal_settings_tab', activeSection);
    } catch {
      // ignore storage access issues
    }
  }, [activeSection]);

  const showSection = (id: 'wallet' | 'cards' | 'themes' | 'sound' | 'rules' | 'backup') =>
    activeSection === 'all' || activeSection === id;

  const settingsTabs: Array<{
    id: 'wallet' | 'cards' | 'themes' | 'sound' | 'rules' | 'backup' | 'all';
    label: string;
    subtitle: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'wallet',
      label: 'Account & Wallet',
      subtitle: `${user.balance.toLocaleString()} ብር`,
      icon: <Coins className="h-4 w-4 shrink-0" />,
    },
    {
      id: 'cards',
      label: 'Cards & Deck',
      subtitle: `${user.unlockedCartelas.length}/${deck.length} unlocked`,
      icon: <LayoutGrid className="h-4 w-4 shrink-0" />,
    },
    {
      id: 'themes',
      label: 'Themes & Logo',
      subtitle: 'Colors & hall badge',
      icon: <Palette className="h-4 w-4 shrink-0" />,
    },
    {
      id: 'sound',
      label: 'Voice & Sound',
      subtitle: 'Volume & packs',
      icon: <Volume2 className="h-4 w-4 shrink-0" />,
    },
    {
      id: 'rules',
      label: 'Game Rules',
      subtitle: `${settings.deductionPercent}% cut · hall info`,
      icon: <SlidersHorizontal className="h-4 w-4 shrink-0" />,
    },
    {
      id: 'backup',
      label: 'Backup & Info',
      subtitle: 'Save & diagnostics',
      icon: <ShieldCheck className="h-4 w-4 shrink-0" />,
    },
    {
      id: 'all',
      label: 'Show All',
      subtitle: 'View every section',
      icon: <Layers className="h-4 w-4 shrink-0" />,
    },
  ];

  useEffect(() => {
    setPercentDraft(formatPercentDecimal(settings.deductionPercent));
  }, [settings.deductionPercent]);

  useEffect(() => {
    listCustomClipKeys().then((keys) => setCustomClipCount(keys.length));
  }, [audioClipsVersion]);

  useEffect(() => {
    loadSavedCartelaFiles().then(setSavedFiles);
  }, []);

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
    const mediaKind = detectCartelaMediaKind(file);
    if (mediaKind) {
      const res = await saveCartelaFile(file);
      if (!res.ok) {
        onNotify(res.error, 'error');
        return;
      }
      setSavedFiles(res.list);
      onNotify(`Saved ${mediaKind.toUpperCase()} cartela "${file.name}" offline`, 'success');
      return;
    }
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
    <div className="mx-auto w-full max-w-[1280px] space-y-5 px-4 py-5 sm:px-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border)] pb-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Coins &amp; Settings</h1>
          <p className="mt-1 text-sm text-[var(--fg-muted)]">
            Choose a category from the column to quickly manage wallet, cards, colors, sound, rules, or backups.
          </p>
        </div>
        <PWAInstallButton variant="settings" />
      </div>

      {/* Mobile & Tablet Horizontal Tab Bar */}
      <div
        role="tablist"
        aria-label="Settings categories"
        className="flex gap-2 overflow-x-auto pb-1.5 lg:hidden"
      >
        {settingsTabs.map((tab) => {
          const active = activeSection === tab.id;
          return (
            <button
              key={`mob-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveSection(tab.id)}
              className={`inline-flex min-h-[42px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                active
                  ? 'border-[var(--brand)] bg-[var(--brand)] text-white shadow-sm'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--fg-muted)] hover:border-amber-500/60 hover:text-[var(--fg)]'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Two-Column Settings Layout: Sticky Category Column (Desktop) + Active Panel */}
      <div className="flex flex-col gap-5 lg:grid lg:grid-cols-[236px_minmax(0,1fr)] lg:items-start">
        <nav
          role="tablist"
          aria-label="Settings categories"
          className="hidden lg:sticky lg:top-[68px] lg:flex lg:flex-col gap-1.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-2.5 shadow-sm"
        >
          {settingsTabs.map((tab) => {
            const active = activeSection === tab.id;
            const isAll = tab.id === 'all';
            return (
              <React.Fragment key={`desk-${tab.id}`}>
                {isAll && <div className="my-1 border-t border-[var(--border)]" />}
                <button
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveSection(tab.id)}
                  className={`flex min-h-[46px] w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition cursor-pointer ${
                    active
                      ? 'border-[var(--brand)]/40 bg-[var(--brand)]/12 text-[var(--brand)] shadow-xs'
                      : 'border-transparent text-[var(--fg-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--fg)]'
                  }`}
                >
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                      active
                        ? 'bg-[var(--brand)] text-white'
                        : 'bg-[var(--surface-raised)] text-[var(--fg-muted)]'
                    }`}
                  >
                    {tab.icon}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-extrabold leading-tight">
                      {tab.label}
                    </span>
                    <span className="mt-0.5 block truncate text-[10px] font-medium opacity-75">
                      {tab.subtitle}
                    </span>
                  </span>
                </button>
              </React.Fragment>
            );
          })}
        </nav>

        <div className="min-w-0 flex-1 space-y-5">
      {/* Top Row: Profile + Coin Wallet */}
      {showSection('wallet') && (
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
      )}

      {/* Cartela Package Unlock + Deck Validator + Print */}
      {showSection('cards') && (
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

          {/* Upload Cartela File (PNG / JPG / PDF / JSON) */}
          <div className="flex flex-col justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-4">
            <div className="text-xs font-semibold text-[var(--fg-muted)]">
              Active deck: <strong className="text-[var(--fg)]">{usingCustomDeck ? 'Custom imported deck' : `Built-in validated ${deck.length}-card deck`}</strong>
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                ref={deckRef}
                type="file"
                accept=".json,.hbd,.pdf,.png,.jpg,.jpeg,.webp,image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  handleDeckUpload(f);
                }}
              />
              <button
                type="button"
                onClick={() => deckRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold hover:bg-slate-200/50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                Upload PNG / JPG / PDF / JSON
              </button>
              <button
                type="button"
                onClick={() => downloadTextFile('kelal-bingo-deck-200.json', serializeDeckJson(deck))}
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
            <div className="text-[11px] text-[var(--fg-muted)]">
              JSON loads playable 5×5 grids. PNG, JPG, WebP &amp; PDF files are saved offline to view and print.
            </div>
          </div>
        </div>

        {/* Saved PNG / Image / PDF Cartela Sheets */}
        {savedFiles.length > 0 && (
          <div className="border-t border-[var(--border)] pt-4 space-y-2.5">
            <div className="text-xs font-bold text-[var(--fg-muted)]">
              Saved Image &amp; PDF Cartela Sheets ({savedFiles.length})
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {savedFiles.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-2.5"
                >
                  {item.kind === 'image' ? (
                    <img
                      src={item.dataUrl}
                      alt={item.name}
                      className="h-12 w-12 shrink-0 rounded-lg border border-[var(--border)] object-cover bg-white"
                    />
                  ) : (
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400">
                      <FileText className="h-6 w-6" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-bold">{item.name}</div>
                    <div className="text-[11px] text-[var(--fg-muted)]">
                      {item.kind.toUpperCase()} · {formatFileSize(item.size)}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setPreviewFile(item)}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[11px] font-bold hover:border-amber-500 cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      View
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${item.name}`}
                      onClick={async () => {
                        const next = await deleteCartelaFile(item.id);
                        setSavedFiles(next);
                        if (previewFile?.id === item.id) setPreviewFile(null);
                        onNotify(`Removed "${item.name}"`, 'info');
                      }}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-red-600 dark:text-red-400 hover:bg-red-500/10 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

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
      )}

      {/* Theme & Wallpaper Gallery */}
      {showSection('themes') && (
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

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
          {THEME_PRESETS.map((preset) => {
            const active = settings.themeId === preset.id;
            const liveCol = getBingoColumnTheme(settings.bingoColumnTheme);
            const previewStyle: React.CSSProperties = preset.syncsWithBalls
              ? { background: liveCol.stageBg }
              : preset.gradientBg
                ? { background: preset.gradientBg }
                : preset.image
                  ? { backgroundImage: `url(${preset.image})` }
                  : { backgroundColor: preset.solidColor };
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
                  className="relative h-20 w-full bg-cover bg-center"
                  style={previewStyle}
                >
                  {preset.syncsWithBalls && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-black/15 p-2">
                      <div className="flex items-center gap-1">
                        {BINGO_LETTERS.map((letter) => (
                          <span
                            key={`sync-dot-${letter}`}
                            className="h-3.5 w-3.5 rounded-full ring-1 ring-white/40"
                            style={{ background: liveCol.letters[letter].accentHex }}
                          />
                        ))}
                      </div>
                      <span className="rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-extrabold text-amber-300 backdrop-blur-sm">
                        Auto-Sync
                      </span>
                    </div>
                  )}
                </div>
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
            onClick={() =>
              onUpdateSettings({
                themeId: 'midnight_gold',
                colorMode: 'dark',
                customBgDataUrl: null,
                bingoColumnTheme: 'classic_gold',
              })
            }
            className="rounded-lg px-3 py-2 text-xs font-semibold text-[var(--fg-muted)] hover:text-[var(--fg)] cursor-pointer"
          >
            Reset to Default
          </button>
        </div>

        {/* B-I-N-G-O Ball Column Color Theme Picker */}
        <div className="border-t border-[var(--border)] pt-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-extrabold">
                <Palette className="h-4 w-4 text-amber-500" />
                <span>B-I-N-G-O Ball Column Color Theme</span>
              </h3>
              <p className="text-xs text-[var(--fg-muted)]">
                Customize the colors for B, I, N, G, and O headers and called balls on both the Caller Board and TV Display.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onUpdateSettings({ themeId: 'sync_ball_theme', colorMode: 'dark' });
                  onNotify?.('Background now auto-syncs with your ball colors', 'success');
                }}
                className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                  settings.themeId === 'sync_ball_theme'
                    ? 'border-amber-500 bg-amber-500/15 text-amber-600 dark:text-amber-300'
                    : 'border-[var(--border)] bg-[var(--surface-raised)] text-[var(--fg)] hover:border-amber-500'
                }`}
              >
                {settings.themeId === 'sync_ball_theme' ? 'Background Synced ✓' : 'Sync Background'}
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ bingoColumnTheme: 'classic_gold' })}
                className="rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-[var(--fg-muted)] hover:text-[var(--fg)] cursor-pointer"
              >
                Reset Colors
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {BINGO_COLUMN_THEMES.map((colPreset) => {
              const activeColTheme = getBingoColumnTheme(settings.bingoColumnTheme);
              const isSelected = activeColTheme.id === colPreset.id;
              const sampleNums = [7, 24, 38, 52, 71];
              return (
                <button
                  key={colPreset.id}
                  type="button"
                  onClick={() => {
                    onUpdateSettings({ bingoColumnTheme: colPreset.id as BingoColumnThemeId });
                    onNotify?.(`Column colors set to ${colPreset.name}`, 'success');
                  }}
                  className={`group flex flex-col gap-2.5 overflow-hidden rounded-xl border bg-[var(--surface-raised)] p-3 text-left transition cursor-pointer ${
                    isSelected
                      ? 'border-amber-500 ring-2 ring-amber-500/40'
                      : 'border-[var(--border)] hover:border-slate-400'
                  }`}
                >
                  {/* Mini B-I-N-G-O letter header + sample called ball preview */}
                  <div className="grid grid-cols-5 gap-1.5 rounded-lg bg-slate-950/85 p-2">
                    {BINGO_LETTERS.map((letter, idx) => {
                      const s = colPreset.letters[letter];
                      return (
                        <div key={`${colPreset.id}-${letter}`} className="flex flex-col items-center gap-1">
                          <span
                            style={{ background: s.headerBg, color: s.headerText }}
                            className="flex h-6 w-full items-center justify-center rounded-md text-[11px] font-black shadow-sm"
                          >
                            {letter}
                          </span>
                          <span
                            style={{
                              background: s.calledBg,
                              color: s.calledText,
                              boxShadow: s.calledShadow,
                            }}
                            className="font-mono-num flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-black"
                          >
                            {sampleNums[idx]}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-xs font-extrabold">{colPreset.name}</div>
                      <div className="truncate text-[10px] text-[var(--fg-muted)]">
                        {colPreset.subtitle}
                      </div>
                    </div>
                    {isSelected && (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-amber-500" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
      )}

      {/* Custom Branded Hall Logo Generator */}
      {showSection('themes') && (
      <LogoGeneratorTool
        hallName={settings.hallName || 'Kelal Bingo'}
        currentLogoDataUrl={settings.customLogoDataUrl}
        onApplyLogo={(dataUrl) => onUpdateSettings({ customLogoDataUrl: dataUrl })}
        onNotify={onNotify}
      />
      )}

      {/* Dedicated Audio Volume Mixer Card */}
      {showSection('sound') && (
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
      )}

      {/* Compact Collapsible Voice Packs */}
      {showSection('sound') && (
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setVoicePacksOpen((v) => !v)}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-amber-500/45 bg-amber-500/12 px-3.5 py-1.5 text-sm font-extrabold text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 cursor-pointer"
            >
              <span>Voice Packs</span>
              <span className="text-xs font-semibold opacity-80">
                · {VOICE_PACKS.find((v) => v.id === settings.voicePack)?.name ?? settings.voicePack}
              </span>
              {voicePacksOpen ? <Minus className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => announceBallCall(1, extractAnnounceConfig(settings))}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-1.5 text-xs font-bold hover:border-amber-500 cursor-pointer"
            >
              <Play className="h-3.5 w-3.5" />
              Test (B-1)
            </button>
          </div>
        </div>

        {voicePacksOpen && (
          <>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-5">
              {VOICE_PACKS.map((vp) => {
                const active = settings.voicePack === vp.id;
                return (
                  <button
                    key={vp.id}
                    type="button"
                    onClick={() => {
                      onUpdateSettings({ voicePack: vp.id as VoicePackId });
                      onNotify(`Voice switched to ${vp.name}`, 'info');
                    }}
                    title={vp.description}
                    className={`flex items-center justify-between gap-1.5 rounded-lg border px-2.5 py-2 text-left transition cursor-pointer ${
                      active
                        ? 'border-emerald-500 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200'
                        : 'border-[var(--border)] bg-[var(--surface-raised)] hover:border-amber-500/60'
                    }`}
                  >
                    <span className="truncate text-xs font-bold">{vp.name}</span>
                    <span
                      className={`shrink-0 rounded px-1 py-0.5 text-[9px] font-bold ${
                        active
                          ? 'bg-emerald-500/25 text-emerald-700 dark:text-emerald-300'
                          : 'text-[var(--fg-muted)]'
                      }`}
                    >
                      {active ? 'On' : vp.badge}
                    </span>
                  </button>
                );
              })}
            </div>
          </>
        )}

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
              Upload Brukti ❤️ MP3s ({customClipCount})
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
          <div className="text-xs font-bold">Offline Voice Packs &amp; Drum Shuffle Ready</div>
          <div className="mt-0.5 text-[11px] text-[var(--fg-muted)]">
            Nigus, Bereket, Arada Formal, and Aradaa packs (~2.8 MB total including the mechanical drum shuffle sound effect) are bundled and cached for offline play. If a clip is missing in Aradaa (N38/G57), it automatically plays Arada Formal.
          </div>
        </div>
      </div>
      )}

      {/* Game Rules & Hall Identity */}
      {showSection('rules') && (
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
            <div className="mb-1.5 flex items-center justify-between gap-2 text-xs font-semibold">
              <span className="text-[var(--fg-muted)]">House Percent (Decimal or %)</span>
              <span className="font-mono-num font-bold text-amber-600 dark:text-amber-400">
                {formatPercentDecimal(settings.deductionPercent)} ({settings.deductionPercent}%)
              </span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                inputMode="decimal"
                disabled={rulesLocked}
                value={percentDraft}
                onChange={(e) => {
                  const raw = e.target.value;
                  setPercentDraft(raw);
                  const parsed = parsePercentInput(raw);
                  if (parsed !== null) {
                    onUpdateSettings({ deductionPercent: parsed });
                  }
                }}
                onBlur={() => {
                  const parsed = parsePercentInput(percentDraft);
                  if (parsed !== null) {
                    onUpdateSettings({ deductionPercent: parsed });
                    setPercentDraft(formatPercentDecimal(parsed));
                  } else {
                    setPercentDraft(formatPercentDecimal(settings.deductionPercent));
                  }
                }}
                placeholder="0.2 or 20%"
                className="font-mono-num w-28 shrink-0 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 text-sm font-bold disabled:opacity-45"
              />
              <input
                type="range"
                min={0}
                max={60}
                step={1}
                disabled={rulesLocked}
                value={Math.min(60, Math.round(settings.deductionPercent))}
                onChange={(e) => onUpdateSettings({ deductionPercent: Number(e.target.value) })}
                className="flex-1 accent-amber-500 disabled:opacity-45"
              />
            </div>
            <div className="mt-1 flex items-center justify-between text-[11px] text-[var(--fg-muted)]">
              <span>Type 0.2 or 20%</span>
              <button
                type="button"
                disabled={rulesLocked}
                onClick={() => onUpdateSettings({ deductionPercent: 20 })}
                className="font-semibold hover:text-[var(--fg)] disabled:opacity-45 cursor-pointer"
              >
                Reset to 0.2 (20%)
              </button>
              <span>60%</span>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[var(--fg-muted)]">
              Derash (Prize) Rounding
            </label>
            <select
              disabled={rulesLocked}
              value={settings.derashRounding ?? 'nearest_10'}
              onChange={(e) =>
                onUpdateSettings({ derashRounding: e.target.value as DerashRoundingMode })
              }
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 text-sm font-semibold disabled:opacity-45"
            >
              <option value="nearest_10">Nearest 10 ETB (Hall Chart · 7×10 → 60)</option>
              <option value="exact">Exact ETB (Standard Math · 7×10 → 56)</option>
            </select>
            <p className="mt-1 text-[11px] text-[var(--fg-muted)]">
              House income absorbs the small rounding difference so prize + house always equals the total pot.
            </p>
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
            <label className="mb-1.5 block text-xs font-semibold text-[var(--fg-muted)]">City</label>
            <input
              type="text"
              disabled={rulesLocked}
              value={settings.hallCity ?? ''}
              onChange={(e) => onUpdateSettings({ hallCity: e.target.value })}
              placeholder="e.g. Addis Ababa"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 text-sm font-semibold disabled:opacity-45"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[var(--fg-muted)]">Address</label>
            <input
              type="text"
              disabled={rulesLocked}
              value={settings.hallAddress ?? ''}
              onChange={(e) => onUpdateSettings({ hallAddress: e.target.value })}
              placeholder="e.g. Bole Road"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 text-sm font-semibold disabled:opacity-45"
            />
          </div>

          <div className="md:col-span-2">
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
      )}

      {/* One-Click Checksum-Verified Backup & Restore (IndexedDB) */}
      {showSection('backup') && (
      <BackupRestoreCard
        hallId={hallId}
        roundsCount={roundsCount}
        usersCount={usersCount}
        hasActiveRound={isRoundActive}
        onRestored={() => onBackupRestored?.()}
        onNotify={onNotify}
      />

      )}

      {/* Technical / Advanced diagnostics tucked away so everyday hall screens stay simple */}
      {showSection('backup') && (
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          className="flex w-full items-center justify-between gap-2 text-left text-sm font-bold text-[var(--fg-muted)] hover:text-[var(--fg)] cursor-pointer"
        >
          <span>Advanced / Technical Info</span>
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface-raised)]">
            {showAdvanced ? <Minus className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          </span>
        </button>

        {showAdvanced && (
          <div className="mt-4 space-y-5">
            <CloudSyncCard
              onSyncNow={onCloudSyncNow}
              lastSyncSummary={lastCloudSyncSummary}
              onNotify={onNotify}
            />
            <LedgerIntegrityCard
              report={ledgerIntegrity}
              anchorMaxSeq={ledgerAnchorMaxSeq}
              checking={checkingLedger}
              onRecheck={() => onVerifyLedger?.()}
            />
            <OfflineDiagnosticsCard
              hallId={hallId}
              usedPackageCount={usedPackages.length}
              onNotify={onNotify}
            />
          </div>
        )}
      </div>
      )}
        </div>
      </div>

      {/* Uploaded Image / PDF Cartela Preview & Print Modal */}
      {previewFile && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center overflow-y-auto bg-slate-950/75 p-3 sm:p-4 backdrop-blur-sm">
          <div className="my-auto flex max-h-[92vh] max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-[var(--fg)] shadow-2xl">
            <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] px-5 py-3.5">
              <div className="min-w-0">
                <h3 className="truncate text-sm font-extrabold">{previewFile.name}</h3>
                <p className="text-[11px] text-[var(--fg-muted)]">
                  {previewFile.kind.toUpperCase()} · {formatFileSize(previewFile.size)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={previewFile.dataUrl}
                  download={previewFile.name}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-1.5 text-xs font-bold hover:border-amber-500"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download
                </a>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--brand)] px-3 py-1.5 text-xs font-bold text-white hover:bg-[var(--brand-hover)] cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewFile(null)}
                  className="rounded-lg p-1.5 text-[var(--fg-muted)] hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
                  aria-label="Close preview"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div
              id="printable-cartela-media"
              className="flex flex-1 items-center justify-center overflow-auto bg-slate-100 p-4 dark:bg-slate-900"
            >
              {previewFile.kind === 'image' ? (
                <img
                  src={previewFile.dataUrl}
                  alt={previewFile.name}
                  className="max-h-[75vh] w-auto max-w-full rounded-lg object-contain bg-white shadow print:max-h-screen print:shadow-none"
                />
              ) : (
                <iframe
                  src={previewFile.dataUrl}
                  title={previewFile.name}
                  className="h-[75vh] w-full rounded-lg border border-[var(--border)] bg-white"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
