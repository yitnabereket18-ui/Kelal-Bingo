import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  HardDriveDownload,
  KeyRound,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Wifi,
  WifiOff,
  AlertTriangle,
} from 'lucide-react';
import { ARADA_CLIP_MANIFEST_URL } from '../data/constants';
import { countCachedTtsClips, listCustomClipKeys } from '../utils/audioEngine';
import { getCachedKeyFingerprint, syncDeveloperPublicKey } from '../utils/packageCrypto';

interface OfflineDiagnosticsCardProps {
  hallId: string;
  usedPackageCount: number;
  onNotify: (text: string, tone?: 'success' | 'info' | 'error') => void;
}

type CheckState = 'pass' | 'warn' | 'fail' | 'idle';

interface DiagnosticsReport {
  checkedAt: number;
  online: boolean;
  swStatus: CheckState;
  swSummary: string;
  cacheBuckets: number;
  cacheEntries: number;
  audioStatus: CheckState;
  aradaClipCount: number;
  customClipCount: number;
  cachedTtsCount: number;
  cryptoStatus: CheckState;
  cryptoSummary: string;
  keyFingerprint: string | null;
}

async function runOfflineCryptoSelfTest(): Promise<{ state: CheckState; summary: string }> {
  if (typeof window === 'undefined' || !window.crypto?.subtle) {
    return { state: 'fail', summary: 'Web Crypto API unavailable in this browser' };
  }
  try {
    const pair = await window.crypto.subtle.generateKey(
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['sign', 'verify']
    );
    const enc = new TextEncoder();
    const payload = enc.encode('happy-bingo-offline-integrity-check');
    const tampered = enc.encode('happy-bingo-offline-integrity-tampered');

    const sig = await window.crypto.subtle.sign(
      { name: 'ECDSA', hash: 'SHA-256' },
      pair.privateKey,
      payload
    );
    const validOk = await window.crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      pair.publicKey,
      sig,
      payload
    );
    const tamperRejected = !(await window.crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      pair.publicKey,
      sig,
      tampered
    ));

    if (validOk && tamperRejected) {
      return {
        state: 'pass',
        summary: 'ECDSA P-256 signature verification & tamper rejection passed offline',
      };
    }
    return { state: 'fail', summary: 'Integrity check failed unexpected verification result' };
  } catch (err) {
    return {
      state: 'fail',
      summary: `Offline crypto error: ${err instanceof Error ? err.message : 'Unknown'}`,
    };
  }
}

export const OfflineDiagnosticsCard: React.FC<OfflineDiagnosticsCardProps> = ({
  hallId,
  usedPackageCount,
  onNotify,
}) => {
  const [online, setOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [running, setRunning] = useState(false);
  const [syncingKey, setSyncingKey] = useState(false);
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
      // 1. Service Worker & Cache API inspection
      let swStatus: CheckState = 'warn';
      let swSummary = 'Service worker not registered yet (active in production/installed builds)';
      let cacheBuckets = 0;
      let cacheEntries = 0;

      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        try {
          const regs = await navigator.serviceWorker.getRegistrations();
          const activeReg = regs.find((r) => r.active);
          if (activeReg) {
            swStatus = 'pass';
            swSummary = `Active offline worker (${activeReg.active?.state ?? 'activated'})`;
          } else if (regs.length > 0) {
            swStatus = 'warn';
            swSummary = `Worker registered (${regs[0].installing ? 'installing' : 'waiting'})`;
          }
        } catch {
          swStatus = 'warn';
          swSummary = 'Could not inspect service worker registrations';
        }
      } else {
        swStatus = 'warn';
        swSummary = 'Service workers not supported in this browser';
      }

      if (typeof window !== 'undefined' && 'caches' in window) {
        try {
          const keys = await window.caches.keys();
          cacheBuckets = keys.length;
          for (const k of keys) {
            const c = await window.caches.open(k);
            const items = await c.keys();
            cacheEntries += items.length;
          }
          if (swStatus !== 'pass' && cacheEntries > 0) {
            swStatus = 'pass';
            swSummary = `${cacheEntries} files cached across ${cacheBuckets} bucket(s)`;
          }
        } catch {
          // ignore cache inspection failures in restricted contexts
        }
      }

      // 2. Offline Audio Clips inspection
      let aradaClipCount = 0;
      try {
        const res = await fetch(ARADA_CLIP_MANIFEST_URL, { cache: 'default' });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data)) aradaClipCount = data.length;
          else if (Array.isArray(data?.clips)) aradaClipCount = data.clips.length;
          else if (data && typeof data === 'object') aradaClipCount = Object.keys(data).length;
        }
      } catch {
        aradaClipCount = 0;
      }
      const [customKeys, cachedTtsCount] = await Promise.all([
        listCustomClipKeys(),
        countCachedTtsClips(),
      ]);
      const audioStatus: CheckState =
        aradaClipCount >= 70 || customKeys.length > 0 ? 'pass' : 'warn';

      // 3. Package Crypto Integrity self-test (100% offline)
      const cryptoTest = await runOfflineCryptoSelfTest();
      const keyFingerprint = getCachedKeyFingerprint();
      const cryptoStatus: CheckState =
        cryptoTest.state === 'pass'
          ? keyFingerprint
            ? 'pass'
            : 'warn'
          : 'fail';
      const cryptoSummary = keyFingerprint
        ? cryptoTest.summary
        : `${cryptoTest.summary} · Public key not synced yet (connect once to cache it)`;

      setReport({
        checkedAt: Date.now(),
        online: typeof navigator !== 'undefined' ? navigator.onLine : true,
        swStatus,
        swSummary,
        cacheBuckets,
        cacheEntries,
        audioStatus,
        aradaClipCount,
        customClipCount: customKeys.length,
        cachedTtsCount,
        cryptoStatus,
        cryptoSummary,
        keyFingerprint,
      });

      if (showToast) {
        onNotify('Offline diagnostics completed', cryptoStatus === 'fail' ? 'error' : 'success');
      }
    } finally {
      setRunning(false);
    }
  }, [onNotify]);

  useEffect(() => {
    runDiagnostics(false);
  }, [runDiagnostics]);

  const handleSyncKey = async () => {
    setSyncingKey(true);
    try {
      const res = await syncDeveloperPublicKey();
      if (res.ok && res.fingerprint) {
        onNotify(`Developer public key cached (${res.fingerprint})`, 'success');
      } else {
        onNotify('Could not reach licensing server — using cached key if available', 'error');
      }
      await runDiagnostics(false);
    } finally {
      setSyncingKey(false);
    }
  };

  const renderBadge = (state: CheckState) => {
    if (state === 'pass') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 className="h-3.5 w-3.5" />
          Ready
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
        Issue
      </span>
    );
  };

  return (
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-extrabold">
            <HardDriveDownload className="h-5 w-5 text-amber-500" />
            Offline Diagnostics &amp; Integrity
          </h2>
          <p className="mt-0.5 text-xs text-[var(--fg-muted)]">
            Verify service worker cache, offline audio packs, and package signature checks without internet.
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
            onClick={handleSyncKey}
            disabled={syncingKey}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-1.5 text-xs font-bold hover:border-amber-500 disabled:opacity-50 cursor-pointer"
          >
            <KeyRound className="h-3.5 w-3.5 text-amber-500" />
            {syncingKey ? 'Syncing...' : 'Sync Key'}
          </button>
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

      <div className="grid gap-3 md:grid-cols-3">
        {/* Service Worker & Cache */}
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold">Service Worker Cache</span>
            {report ? renderBadge(report.swStatus) : null}
          </div>
          <div className="font-mono-num text-xl font-extrabold">
            {report ? `${report.cacheEntries}` : '—'}{' '}
            <span className="text-xs font-semibold text-[var(--fg-muted)]">cached files</span>
          </div>
          <p className="text-[11px] leading-relaxed text-[var(--fg-muted)]">
            {report ? `${report.swSummary} · ${report.cacheBuckets} cache bucket(s)` : 'Inspecting offline storage...'}
          </p>
        </div>

        {/* Offline Audio Assets */}
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold">Offline Audio Clips</span>
            {report ? renderBadge(report.audioStatus) : null}
          </div>
          <div className="font-mono-num text-xl font-extrabold">
            {report ? `${report.aradaClipCount}` : '—'}{' '}
            <span className="text-xs font-semibold text-[var(--fg-muted)]">Arada clips</span>
          </div>
          <p className="text-[11px] leading-relaxed text-[var(--fg-muted)]">
            {report
              ? `Amharic Female MP3: ${report.customClipCount} · Cached HD voices: ${report.cachedTtsCount}`
              : 'Counting local audio assets...'}
          </p>
        </div>

        {/* Package Verification Integrity */}
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold">Package Integrity</span>
            {report ? renderBadge(report.cryptoStatus) : null}
          </div>
          <div className="flex items-center gap-1.5 font-mono-num text-sm font-extrabold">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-500" />
            <span className="truncate">
              {report?.keyFingerprint ? report.keyFingerprint : 'No cached key'}
            </span>
          </div>
          <p className="text-[11px] leading-relaxed text-[var(--fg-muted)]">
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
