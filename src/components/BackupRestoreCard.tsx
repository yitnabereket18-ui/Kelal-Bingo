import React, { useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, DatabaseBackup, Download, Upload } from 'lucide-react';
import { BackupEnvelope, validateAndParseBackup } from '../utils/indexedDb';
import { downloadTextFile } from '../utils/packageCrypto';
import { exportFullBackup, getTodayDateKey, restoreFullBackup } from '../utils/storage';

interface BackupRestoreCardProps {
  hallId: string;
  roundsCount: number;
  usersCount: number;
  hasActiveRound: boolean;
  onRestored: () => void;
  onNotify: (text: string, tone?: 'success' | 'info' | 'error') => void;
}

export const BackupRestoreCard: React.FC<BackupRestoreCardProps> = ({
  hallId,
  roundsCount,
  usersCount,
  hasActiveRound,
  onRestored,
  onNotify,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [pendingRaw, setPendingRaw] = useState<string | null>(null);
  const [pendingPreview, setPendingPreview] = useState<BackupEnvelope | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleExport = async () => {
    setBusy(true);
    setError(null);
    try {
      const envelope = await exportFullBackup(hallId);
      const filename = `kelal-bingo-backup-${getTodayDateKey()}.json`;
      downloadTextFile(filename, JSON.stringify(envelope, null, 2));
      onNotify(`Backup saved: ${filename}`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Backup export failed.';
      setError(msg);
      onNotify(msg, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSelectFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setPendingPreview(null);
    setPendingRaw(null);
    try {
      const text = await file.text();
      const check = await validateAndParseBackup(text);
      if (!check.ok) {
        setError(check.error);
        onNotify(check.error, 'error');
        return;
      }
      setPendingRaw(text);
      setPendingPreview(check.backup);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not read backup file.';
      setError(msg);
      onNotify(msg, 'error');
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingRaw) return;
    setBusy(true);
    setError(null);
    try {
      const res = await restoreFullBackup(pendingRaw);
      if (!res.ok) {
        setError(res.error);
        onNotify(res.error, 'error');
        return;
      }
      setPendingRaw(null);
      setPendingPreview(null);
      onNotify('Backup verified & restored into IndexedDB!', 'success');
      onRestored();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-extrabold">
            <DatabaseBackup className="h-5 w-5 text-sky-500" />
            Backup &amp; Restore (IndexedDB)
          </h2>
          <p className="mt-0.5 text-xs text-[var(--fg-muted)]">
            Download a checksum-verified snapshot of all accounts, rounds, settings, deck, and any active round.
            Currently storing <strong className="font-mono-num">{roundsCount}</strong> round(s) and{' '}
            <strong className="font-mono-num">{usersCount}</strong> account(s)
            {hasActiveRound ? ' (including an active round).' : '.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-sky-500 disabled:opacity-50 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            One-Click Backup
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              handleSelectFile(f);
            }}
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-3.5 py-2 text-xs font-bold hover:border-sky-500 disabled:opacity-50 cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" />
            Restore Backup
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs font-semibold text-red-700 dark:text-red-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {pendingPreview && (
        <div className="rounded-xl border border-amber-500/45 bg-amber-500/10 p-4 space-y-3 text-xs">
          <div className="flex items-center gap-2 font-extrabold text-amber-800 dark:text-amber-300">
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
            Backup SHA-256 Checksum Verified — Ready to Restore
          </div>
          <div className="text-[var(--fg)]">
            Exported <strong>{new Date(pendingPreview.exportedAt).toLocaleString()}</strong> · Hall{' '}
            <strong className="font-mono-num">{pendingPreview.hallId}</strong> ·{' '}
            <strong className="font-mono-num">{pendingPreview.data.rounds.length}</strong> rounds ·{' '}
            <strong className="font-mono-num">{pendingPreview.data.users.length}</strong> accounts ·{' '}
            <strong className="font-mono-num">{pendingPreview.data.usedPkgs.length}</strong> redeemed packages
            {pendingPreview.data.activeGame ? ' · includes active round snapshot' : ''}.
          </div>
          <p className="text-[var(--fg-muted)]">
            Restoring will replace local records with this backup immediately.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={handleConfirmRestore}
              className="rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-extrabold text-white hover:bg-emerald-500 cursor-pointer"
            >
              Confirm Restore
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setPendingRaw(null);
                setPendingPreview(null);
              }}
              className="rounded-lg border border-[var(--border)] px-3.5 py-1.5 text-xs font-semibold hover:bg-slate-200/50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
