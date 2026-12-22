import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { Cloud, CloudOff, LogIn, LogOut, RefreshCw, ShieldCheck } from 'lucide-react';
import { auth, DEVELOPER_ADMIN_EMAIL, googleProvider, isCurrentUserAdmin } from '../firebase';

interface CloudSyncCardProps {
  title?: string;
  description?: string;
  onSyncNow?: () => Promise<void>;
  lastSyncSummary?: string | null;
  compact?: boolean;
  onNotify?: (text: string, tone?: 'success' | 'info' | 'error') => void;
}

export const CloudSyncCard: React.FC<CloudSyncCardProps> = ({
  title = 'Cloud Licensing & Backup',
  description = 'Sign in with Google to permanently sync redeemed codes, developer sales logs, and completed round reports.',
  onSyncNow,
  lastSyncSummary,
  compact = false,
  onNotify,
}) => {
  const [user, setUser] = useState<User | null>(auth.currentUser);
  const [authReady, setAuthReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const handleSignIn = async () => {
    setBusy(true);
    setError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      onNotify?.(`Cloud sync connected as ${cred.user.email || cred.user.displayName}`, 'success');
      if (onSyncNow) {
        setSyncing(true);
        await onSyncNow();
        setSyncing(false);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in cancelled';
      if (!msg.includes('popup-closed')) {
        setError('Could not complete Google sign-in. You can keep working offline.');
      }
    } finally {
      setBusy(false);
      setSyncing(false);
    }
  };

  const handleSignOut = async () => {
    setBusy(true);
    try {
      await signOut(auth);
      onNotify?.('Disconnected from cloud sync (offline mode active)', 'info');
    } finally {
      setBusy(false);
    }
  };

  const handleManualSync = async () => {
    if (!onSyncNow || !user) return;
    setSyncing(true);
    setError(null);
    try {
      await onSyncNow();
    } catch {
      setError('Sync failed. Check internet connection and try again.');
    } finally {
      setSyncing(false);
    }
  };

  const isAdmin = isCurrentUserAdmin();

  return (
    <div
      className={`rounded-2xl border border-[var(--border)] bg-[var(--surface)] ${
        compact ? 'p-4' : 'p-5'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
              user
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                : 'bg-slate-500/15 text-[var(--fg-muted)]'
            }`}
          >
            {user ? <Cloud className="h-5 w-5" /> : <CloudOff className="h-5 w-5" />}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-extrabold">{title}</h3>
              {user && isAdmin && (
                <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                  <ShieldCheck className="h-3 w-3" />
                  Developer Admin
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-[var(--fg-muted)]">
              {user
                ? `Connected as ${user.email || user.displayName}${
                    isAdmin ? ' · Full sales & anti-replay access' : ' · Hall backup & anti-replay active'
                  }`
                : description}
            </p>
            {lastSyncSummary && (
              <p className="mt-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                {lastSyncSummary}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!authReady ? (
            <span className="text-xs text-[var(--fg-muted)]">Checking...</span>
          ) : user ? (
            <>
              {onSyncNow && (
                <button
                  type="button"
                  onClick={handleManualSync}
                  disabled={syncing}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 text-xs font-bold hover:border-emerald-500 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                  {syncing ? 'Syncing...' : 'Sync Now'}
                </button>
              )}
              <button
                type="button"
                onClick={handleSignOut}
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] px-3 py-2 text-xs font-semibold text-[var(--fg-muted)] hover:text-red-500 cursor-pointer whitespace-nowrap"
              >
                <LogOut className="h-3.5 w-3.5" />
                Disconnect
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={handleSignIn}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--brand)] px-4 py-2 text-xs font-bold text-white hover:bg-[var(--brand-hover)] disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <LogIn className="h-3.5 w-3.5" />
              {busy ? 'Connecting...' : 'Sign in with Google'}
            </button>
          )}
        </div>
      </div>

      {!user && (
        <div className="mt-3 text-[11px] text-[var(--fg-muted)]">
          Offline play still works anytime. Developer admin cloud sales ledger requires signing in with{' '}
          <strong className="font-mono-num text-[var(--fg)]">{DEVELOPER_ADMIN_EMAIL}</strong>.
        </div>
      )}

      {error && (
        <div className="mt-3 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-600 dark:text-red-300">
          {error}
        </div>
      )}
    </div>
  );
};
