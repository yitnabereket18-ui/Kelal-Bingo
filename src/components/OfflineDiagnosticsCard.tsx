import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  HardDriveDownload,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Wifi,
  WifiOff,
  XCircle,
} from 'lucide-react';
import {
  DRUM_SHUFFLE_SFX_URL,
  RECORDED_VOICE_PACK_IDS,
  THEME_PRESETS,
  appAssetUrl,
  getVoiceManifestUrl,
} from '../data/constants';
import { countCachedTtsClips, listCustomClipKeys } from '../utils/audioEngine';
import { idbHealthCheck } from '../utils/indexedDb';
import {
  getCachedKeyFingerprint,
  hasBuiltInDeveloperPublicKey,
  syncDeveloperPublicKey,
} from '../utils/packageCrypto';

interface OfflineDiagnosticsCardProps {
  hallId: string;
  usedPackageCount: number;
  onNotify: (text: string, tone?: 'success' | 'info' | 'error') => void;
}

type CheckState = 'pass' | 'warn' | 'fail';

interface DiagnosticsReport {
  checkedAt: number;
  online: boolean;
  offlineReady: boolean;
  missingReasons: string[];
  swActive: boolean;
  swSummary: string;
  cacheBuckets: number;
  cacheEntries: number;
  aradaCached: number;
  aradaTotal: number;
  themeImagesCached: number;
  themeImagesTotal: number;
  fontsCached: number;
  customClipCount: number;
  cachedTtsCount: number;
  idbOk: boolean;
  idbSummary: string;
  quotaLabel: string | null;
  cryptoStatus: CheckState;
  cryptoSummary: string;
  keyFingerprint: string | null;
}

const REQUIRED_THEME_IMAGES = THEME_PRESETS.map((t) => t.image).filter((x): x is string => Boolean(x));

async function runOfflineCryptoSelfTest(): Promise<{ state: CheckState; summary: string }> {
  if (typeof window === 'undefined' || !window.crypto?.subtle) {
    return { state: 'fail', summary: 'Web Crypto API unavailable in this browser' };
  }
  try {
    const pair = await window.crypto.subtle.generateKey(
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['sign', 'verify'],
    );
    const enc = new TextEncoder();
    const payload = enc.encode('kelal-bingo-offline-integrity-check');
    const tampered = enc.encode('kelal-bingo-offline-integrity-tampered');

    const sig = await window.crypto.subtle.sign(
      { name: 'ECDSA', hash: 'SHA-256' },
      pair.privateKey,
      payload,
    );
    const validOk = await window.crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      pair.publicKey,
      sig,
      payload,
    );
    const tamperRejected = !(await window.crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      pair.publicKey,
      sig,
      tampered,
    ));

    if (validOk && tamperRejected) {
      return {
        state: 'pass',
        summary: 'ECDSA P-256 signature verification & tamper rejection passed offline',
      };
    }
    return { state: 'fail', summary: 'Integrity check produced unexpected verification result' };
  } catch (err) {
    return {
      state: 'fail',
      summary: `Offline crypto error: ${err instanceof Error ? err.message : 'Unknown'}`,
    };
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const OfflineDiagnosticsCard: React.FC<OfflineDiagnosticsCardProps> = ({
  hallId,
  usedPackageCount,
  onNotify,
}) => {
  const [online, setOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [running, setRunning] = useState(false);
  const [report, setReport] = useState<DiagnosticsReport | null>(null);

  useEffect(() => {
    const onUp = () => setOnline(true);
    const onDown = () => setOnline(false);
    window.addEventListener('online', onUp);
    window.addEventListener('offline', onDown);
    return () => {
      window.removeEventListener('online', onUp);
      window.removeEventListener('offline', onDown);
    };
  }, []);

  const runDiagnostics = useCallback(async (showToast = false) => {
    setRunning(true);
    try {
      const missingReasons: string[] = [];

      // 1. Service Worker registration
      let swActive = false;
      let swSummary = 'Service worker not active yet (install or reload once online)';
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        try {
          const regs = await navigator.serviceWorker.getRegistrations();
          const activeReg = regs.find((r) => r.active);
          if (activeReg) {
            swActive = true;
            swSummary = `Active worker (${activeReg.active?.state ?? 'activated'})`;
          } else if (regs.length > 0) {
            swSummary = `Worker ${regs[0].installing ? 'installing' : 'waiting'} — reload to activate`;
          }
        } catch {
          swSummary = 'Could not inspect service worker registrations';
        }
      } else {
        swSummary = 'Service workers not supported in this browser';
      }
      if (!swActive) missingReasons.push('Active service worker is missing');

      // 2. Gather exact cached pathname set from Cache API
      let cacheBuckets = 0;
      let cacheEntries = 0;
      const cachedPaths = new Set<string>();
      const fontPaths = new Set<string>();
      if (typeof window !== 'undefined' && 'caches' in window) {
        try {
          const keys = await window.caches.keys();
          cacheBuckets = keys.length;
          for (const k of keys) {
            const c = await window.caches.open(k);
            const items = await c.keys();
            cacheEntries += items.length;
            for (const req of items) {
              try {
                const pathname = new URL(req.url).pathname;
                cachedPaths.add(pathname);
                if (/\.(woff2?|ttf)$/i.test(pathname)) {
                  fontPaths.add(pathname);
                }
              } catch {
                // ignore malformed url
              }
            }
          }
        } catch {
          // restricted context
        }
      }

      // 3. Check ALL 4 recorded voice packs + real drum shuffle SFX are stored in Cache API
      const expectedClipPaths: string[] = [DRUM_SHUFFLE_SFX_URL];
      for (const packId of RECORDED_VOICE_PACK_IDS) {
        try {
          const res = await fetch(getVoiceManifestUrl(packId), { cache: 'default' });
          if (res.ok) {
            const data = (await res.json()) as { clips?: Array<{ url: string }> };
            if (Array.isArray(data?.clips)) {
              for (const c of data.clips) {
                expectedClipPaths.push(appAssetUrl(c.url));
              }
            }
          }
        } catch {
          // offline or manifest unavailable
        }
      }

      const aradaTotal = expectedClipPaths.length || 310;
      let aradaCached = 0;
      for (const clipPath of expectedClipPaths) {
        if (cachedPaths.has(clipPath)) aradaCached += 1;
      }
      if (aradaCached < aradaTotal) {
        missingReasons.push(`Voice clips cached: ${aradaCached}/${aradaTotal}`);
      }

      // 4. Check ALL theme background images are actually stored in Cache API
      const themeImagesTotal = REQUIRED_THEME_IMAGES.length;
      let themeImagesCached = 0;
      for (const imgPath of REQUIRED_THEME_IMAGES) {
        if (cachedPaths.has(imgPath)) themeImagesCached += 1;
      }
      if (themeImagesCached < themeImagesTotal) {
        missingReasons.push(`Theme images cached: ${themeImagesCached}/${themeImagesTotal}`);
      }

      // 5. Check self-hosted fonts (.woff2) are stored in Cache API
      const fontsCached = fontPaths.size;
      if (fontsCached < 6) {
        missingReasons.push(`Self-hosted fonts cached: ${fontsCached}/6`);
      }

      // 6. IndexedDB health & quota
      const idb = await idbHealthCheck();
      if (!idb.ok) {
        missingReasons.push(`IndexedDB unavailable: ${idb.summary}`);
      }
      const quotaLabel =
        idb.quotaUsedBytes !== null && idb.quotaLimitBytes !== null
          ? `${formatBytes(idb.quotaUsedBytes)} / ${formatBytes(idb.quotaLimitBytes)}`
          : null;

      // 7. Extra audio counts (informational)
      const [customKeys, cachedTtsCount] = await Promise.all([
        listCustomClipKeys(),
        countCachedTtsClips(),
      ]);

      // 8. Package Crypto Integrity (compile-time built-in public key)
      await syncDeveloperPublicKey();
      const cryptoTest = await runOfflineCryptoSelfTest();
      const keyFingerprint = getCachedKeyFingerprint();
      const hasBuiltInKey = hasBuiltInDeveloperPublicKey();
      const cryptoStatus: CheckState =
        cryptoTest.state === 'fail' ? 'fail' : hasBuiltInKey && keyFingerprint ? 'pass' : 'warn';
      const cryptoSummary =
        cryptoTest.state === 'fail'
          ? cryptoTest.summary
          : hasBuiltInKey && keyFingerprint
            ? `Built-in public key verified · ${cryptoTest.summary}`
            : 'No compile-time public key bundled (set VITE_DEVELOPER_PUBLIC_KEY_JWK at build time)';

      const offlineReady =
        swActive &&
        aradaTotal >= 200 &&
        aradaCached === aradaTotal &&
        themeImagesCached === themeImagesTotal &&
        fontsCached >= 6 &&
        idb.ok;

      setReport({
        checkedAt: Date.now(),
        online: typeof navigator !== 'undefined' ? navigator.onLine : true,
        offlineReady,
        missingReasons,
        swActive,
        swSummary,
        cacheBuckets,
        cacheEntries,
        aradaCached,
        aradaTotal,
        themeImagesCached,
        themeImagesTotal,
        fontsCached,
        customClipCount: customKeys.length,
        cachedTtsCount,
        idbOk: idb.ok,
        idbSummary: idb.summary,
        quotaLabel,
        cryptoStatus,
        cryptoSummary,
        keyFingerprint,
      });

      if (showToast) {
        onNotify(
          offlineReady
            ? 'Offline Ready — all voice clips, images, fonts, and IndexedDB verified!'
            : `Not offline ready yet (${missingReasons.length} item(s) missing)`,
          offlineReady ? 'success' : 'error',
        );
      }
    } finally {
      setRunning(false);
    }
  }, [onNotify]);

  useEffect(() => {
    runDiagnostics(false);
  }, [runDiagnostics]);

  const renderBadge = (state: CheckState, passText = 'Ready') => {
    if (state === 'pass') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 className="h-3.5 w-3.5" />
          {passText}
        </span>
      );
    }
    if (state === 'warn') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-600 dark:text-amber-400">
          <AlertTriangle className="h-3.5 w-3.5" />
          Notice
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-red-600 dark:text-red-400">
        <ShieldAlert className="h-3.5 w-3.5" />
        Missing
      </span>
    );
  };

  return (
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-extrabold">
            <HardDriveDownload className="h-5 w-5 text-amber-500" />
            Offline Ready Check &amp; Integrity
          </h2>
          <p className="mt-0.5 text-xs text-[var(--fg-muted)]">
            Passes only when all 4 recorded voice packs, drum shuffle SFX, theme images, self-hosted fonts, service worker, and IndexedDB are verified stored locally.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold ${
              online
                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
            }`}
          >
            {online ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
            {online ? 'Online' : 'Offline Mode'}
          </span>
          <button
            type="button"
            onClick={() => runDiagnostics(true)}
            disabled={running}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-extrabold text-slate-950 hover:bg-amber-400 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${running ? 'animate-spin' : ''}`} />
            {running ? 'Checking...' : 'Run Check'}
          </button>
        </div>
      </div>

      {/* Binary Offline Ready Banner */}
      {report && (
        <div
          className={`flex flex-wrap items-start justify-between gap-3 rounded-xl border p-4 ${
            report.offlineReady
              ? 'border-emerald-500/50 bg-emerald-500/12 text-emerald-800 dark:text-emerald-200'
              : 'border-amber-500/50 bg-amber-500/12 text-amber-900 dark:text-amber-200'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {report.offlineReady ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
            )}
            <div>
              <div className="text-sm font-extrabold">
                {report.offlineReady ? 'Offline Ready — Safe for Airplane Mode' : 'Not Offline Ready Yet'}
              </div>
              <p className="mt-0.5 text-xs opacity-90">
                {report.offlineReady
                  ? 'All required files are verified cached locally and IndexedDB is writable.'
                  : report.missingReasons.join(' · ')}
              </p>
            </div>
          </div>
        </div>
      )}

      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
        {/* Voice Clips */}
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-4 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold">Voice Clips</span>
            {report
              ? renderBadge(report.aradaCached === report.aradaTotal && report.aradaTotal >= 200 ? 'pass' : 'fail')
              : null}
          </div>
          <div className="font-mono-num text-xl font-extrabold">
            {report ? `${report.aradaCached}/${report.aradaTotal}` : '—'}
          </div>
          <p className="text-[11px] text-[var(--fg-muted)]">
            {report
              ? `Custom: ${report.customClipCount} · Cached HD: ${report.cachedTtsCount}`
              : 'Checking cache...'}
          </p>
        </div>

        {/* Images & Fonts */}
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-4 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold">Images &amp; Fonts</span>
            {report
              ? renderBadge(
                  report.themeImagesCached === report.themeImagesTotal && report.fontsCached >= 6
                    ? 'pass'
                    : 'fail',
                )
              : null}
          </div>
          <div className="font-mono-num text-xl font-extrabold">
            {report ? `${report.themeImagesCached}/${report.themeImagesTotal}` : '—'}{' '}
            <span className="text-xs font-semibold text-[var(--fg-muted)]">img</span> ·{' '}
            {report ? `${report.fontsCached}` : '—'}{' '}
            <span className="text-xs font-semibold text-[var(--fg-muted)]">fonts</span>
          </div>
          <p className="text-[11px] text-[var(--fg-muted)]">
            {report ? `${report.cacheEntries} total cached entries` : 'Inspecting Cache API...'}
          </p>
        </div>

        {/* Service Worker & IndexedDB */}
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-4 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1 text-xs font-extrabold">
              <Database className="h-3.5 w-3.5 text-sky-500" />
              Storage &amp; SW
            </span>
            {report ? renderBadge(report.swActive && report.idbOk ? 'pass' : 'fail') : null}
          </div>
          <div className="text-xs font-bold leading-snug">
            {report ? (report.idbOk ? 'IndexedDB OK' : 'IndexedDB Error') : '—'}
          </div>
          <p className="text-[11px] text-[var(--fg-muted)]">
            {report ? `${report.swSummary}${report.quotaLabel ? ` · ${report.quotaLabel}` : ''}` : 'Testing database...'}
          </p>
        </div>

        {/* Built-in Public Key & Crypto */}
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-4 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold">Signing Key</span>
            {report ? renderBadge(report.cryptoStatus, 'Built-in') : null}
          </div>
          <div className="flex items-center gap-1.5 font-mono-num text-xs font-extrabold">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-500" />
            <span className="truncate">
              {report?.keyFingerprint ? report.keyFingerprint : 'Unset at build'}
            </span>
          </div>
          <p className="text-[11px] text-[var(--fg-muted)]">
            {report ? report.cryptoSummary : 'Running Web Crypto self-test...'}
          </p>
        </div>
      </div>

      {/* Footer summary line */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3 text-[11px] text-[var(--fg-muted)]">
        <span>
          Hall ID: <strong className="font-mono-num text-[var(--fg)]">{hallId}</strong> · Redeemed packages:{' '}
          <strong className="font-mono-num text-[var(--fg)]">{usedPackageCount}</strong>
        </span>
        {report && (
          <span className="font-mono-num">
            Last checked {new Date(report.checkedAt).toLocaleTimeString()}
          </span>
        )}
      </div>
    </div>
  );
};
