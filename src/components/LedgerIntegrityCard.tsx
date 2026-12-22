import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Lock,
  RefreshCw,
  ShieldAlert,
  Smartphone,
} from 'lucide-react';
import { LedgerIntegrityReport } from '../utils/ledger';

interface LedgerIntegrityCardProps {
  report: LedgerIntegrityReport | null;
  anchorMaxSeq: number;
  onRecheck: () => void;
  checking?: boolean;
}

export const LedgerIntegrityCard: React.FC<LedgerIntegrityCardProps> = ({
  report,
  anchorMaxSeq,
  onRecheck,
  checking = false,
}) => {
  const ok = report?.ok ?? true;
  const hasRollback = report?.issues.some((i) => i.code === 'rollback_detected') ?? false;

  return (
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-extrabold">
            {ok ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-500" />
            ) : (
              <ShieldAlert className="h-5 w-5 text-red-500" />
            )}
            Signed Balance Ledger &amp; Browser Security Limits
          </h2>
          <p className="mt-0.5 text-xs text-[var(--fg-muted)]">
            Every coin credit, fee deduction, refund, and unlock is recorded in a hash-chained, device-signed append-only ledger.
          </p>
        </div>

        <button
          type="button"
          onClick={onRecheck}
          disabled={checking}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-3.5 py-1.5 text-xs font-bold hover:border-amber-500 disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
          {checking ? 'Verifying...' : 'Verify Ledger'}
        </button>
      </div>

      {/* Status banner */}
      {report && (
        <div
          className={`rounded-xl border p-4 ${
            ok
              ? 'border-emerald-500/45 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
              : 'border-red-500/50 bg-red-500/12 text-red-900 dark:text-red-200'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-extrabold">
              {ok
                ? 'Ledger Verified — No Editing or Rollback Detected'
                : hasRollback
                  ? 'Rollback Detected — Ledger Rewound or Truncated'
                  : 'Tamper Warning — Balance Ledger Mismatch'}
            </span>
            <span className="font-mono-num text-[11px] opacity-85">
              Entries: {report.entryCount} · Anchor: #{anchorMaxSeq} · Signed: {report.signedCount}
            </span>
          </div>
          <div className="mt-1.5 font-mono-num text-[11px] opacity-80 break-all">
            Head Hash: {report.headHash}
          </div>
          {!ok && report.issues.length > 0 && (
            <ul className="mt-2.5 space-y-1 text-xs font-semibold list-disc pl-5">
              {report.issues.slice(0, 5).map((issue, idx) => (
                <li key={`${issue.code}-${idx}`}>{issue.message}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Honest browser-only limitations & wrapper recommendation */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-amber-500/35 bg-amber-500/8 p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs font-extrabold text-amber-800 dark:text-amber-300">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            What a browser-only app CANNOT prevent
          </div>
          <ul className="space-y-1.5 text-xs text-[var(--fg-muted)] leading-relaxed list-disc pl-4">
            <li>
              Someone with full device access can clear <strong>all</strong> browser storage (IndexedDB and localStorage together) to wipe the local ledger and anchor.
            </li>
            <li>
              OS-level disk snapshots or cloning an entire browser profile can rewind local history offline.
            </li>
            <li>
              Browser DevTools can inspect or modify JavaScript running in memory, or load an edited copy of the web app.
            </li>
          </ul>
        </div>

        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs font-extrabold">
            <Smartphone className="h-4 w-4 shrink-0 text-sky-500" />
            Recommended upgrade for high-trust money halls
          </div>
          <p className="text-xs text-[var(--fg-muted)] leading-relaxed">
            For stronger protection against local rollback and edited app code, wrap this same web app inside a signed{' '}
            <strong>Android app (Kotlin WebView / TWA + Android Keystore)</strong> or{' '}
            <strong>Desktop app (Tauri / Electron with local SQLite + OS keychain)</strong>, and sync signed round receipts to a hosted server whenever the hall connects to the internet.
          </p>
          <div className="flex items-center gap-1.5 pt-1 text-[11px] font-semibold text-[var(--fg-muted)]">
            <Lock className="h-3.5 w-3.5 text-emerald-500" />
            Device HMAC key is stored non-extractable inside IndexedDB.
          </div>
        </div>
      </div>
    </div>
  );
};
