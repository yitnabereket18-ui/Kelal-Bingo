import React, { useEffect, useState } from 'react';
import { ArrowLeft, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { IssuedPackageRecord } from '../types/bingo';
import { CloudSyncCard } from './CloudSyncCard';
import { LogoGeneratorTool } from './LogoGeneratorTool';
import { PackageStudioView } from './PackageStudioView';

interface AdminGeneratorPageProps {
  hallName: string;
  currentLogoDataUrl: string | null;
  onApplyLogo: (dataUrl: string | null) => void;
  issuedPackages: IssuedPackageRecord[];
  onRecordIssued: (rec: IssuedPackageRecord) => void;
  onCloudSyncNow?: () => Promise<void>;
  lastCloudSyncSummary?: string | null;
  onBackToApp: () => void;
  onNotify: (text: string, tone?: 'success' | 'info' | 'error') => void;
}

interface AdminStatus {
  configuredViaEnv: boolean;
  needsSetup: boolean;
  setupTokenRequired?: boolean;
  claimingDisabledInProd?: boolean;
  keyFingerprint: string;
  ephemeralKey: boolean;
}

export const AdminGeneratorPage: React.FC<AdminGeneratorPageProps> = ({
  hallName,
  currentLogoDataUrl,
  onApplyLogo,
  issuedPackages,
  onRecordIssued,
  onCloudSyncNow,
  lastCloudSyncSummary,
  onBackToApp,
  onNotify,
}) => {
  // Strictly in-memory session token — NEVER written to localStorage or sessionStorage
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [status, setStatus] = useState<AdminStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);

  const [passwordInput, setPasswordInput] = useState('');
  const [confirmInput, setConfirmInput] = useState('');
  const [setupTokenInput, setSetupTokenInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const loadStatus = async () => {
    setLoadingStatus(true);
    try {
      const res = await fetch('/api/admin/status', { cache: 'no-store' });
      if (!res.ok) throw new Error('Could not reach licensing server.');
      const data = (await res.json()) as AdminStatus;
      setStatus(data);
      setAuthError(null);
    } catch {
      setStatus(null);
      setAuthError('The developer licensing server is offline. Connect to issue signed packages.');
    } finally {
      setLoadingStatus(false);
    }
  };

  useEffect(() => {
    loadStatus();
  }, []);

  const handleClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    const pw = passwordInput.trim();
    if (pw.length < 8) {
      setAuthError('Choose a developer password of at least 8 characters.');
      return;
    }
    if (pw !== confirmInput.trim()) {
      setAuthError('Passwords do not match.');
      return;
    }
    if (status?.setupTokenRequired && !setupTokenInput.trim()) {
      setAuthError('Enter the DEVELOPER_SETUP_TOKEN configured on the server.');
      return;
    }
    setBusy(true);
    setAuthError(null);
    try {
      const res = await fetch('/api/admin/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          password: pw,
          ...(setupTokenInput.trim() ? { setupToken: setupTokenInput.trim() } : {}),
        }),
      });
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        setAuthError(data.error || 'Could not save developer password.');
        return;
      }
      setAuthToken(data.token);
      setPasswordInput('');
      setConfirmInput('');
      setSetupTokenInput('');
      setStatus((prev) => (prev ? { ...prev, needsSetup: false } : prev));
      onNotify('Developer password saved and portal unlocked', 'success');
    } catch {
      setAuthError('Could not connect to the licensing server.');
    } finally {
      setBusy(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordInput.trim()) return;
    setBusy(true);
    setAuthError(null);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: passwordInput.trim() }),
      });
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        setAuthError(data.error || 'Incorrect developer password.');
        return;
      }
      setAuthToken(data.token);
      setPasswordInput('');
      onNotify('Developer Portal unlocked', 'success');
    } catch {
      setAuthError('Could not connect to the licensing server.');
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    if (authToken) {
      try {
        await fetch('/api/admin/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${authToken}` },
        });
      } catch {
        // ignore network error on lock
      }
    }
    setAuthToken(null);
    onNotify('Developer Portal locked', 'info');
  };

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg)] text-[var(--fg)]">
      {/* Standalone Developer Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-[var(--border)] bg-[var(--surface)]/95 px-4 py-3 backdrop-blur-md sm:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackToApp}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs font-bold hover:bg-slate-200/50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Player App
          </button>
          <div className="flex items-center gap-2">
            {currentLogoDataUrl && (
              <img src={currentLogoDataUrl} alt={hallName} className="h-7 w-7 rounded-md object-cover" />
            )}
            <span className="text-sm font-extrabold tracking-tight sm:text-base whitespace-nowrap">
              {hallName} — Developer Licensing Portal
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {authToken && (
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-700 cursor-pointer whitespace-nowrap"
            >
              <Lock className="h-3.5 w-3.5" />
              Lock Portal
            </button>
          )}
        </div>
      </header>

      {!authToken ? (
        <div className="flex flex-1 items-center justify-center p-6">
          <div className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 shadow-xl">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--brand)] text-white">
              {status?.needsSetup ? <KeyRound className="h-6 w-6" /> : <ShieldCheck className="h-6 w-6" />}
            </div>

            {loadingStatus ? (
              <div className="mt-4 text-sm text-[var(--fg-muted)]">Checking developer security status...</div>
            ) : status?.needsSetup ? (
              <>
                <h1 className="mt-4 text-2xl font-extrabold tracking-tight">Set Developer Password</h1>
                <p className="mt-1.5 text-sm text-[var(--fg-muted)]">
                  Create your private password once to protect package signing. Only someone with this password can issue valid cartela unlocks, coin files, or recharge codes.
                </p>

                <form onSubmit={handleClaim} className="mt-6 space-y-4">
                  {status.setupTokenRequired && (
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[var(--fg-muted)]">
                        One-Time Setup Token
                      </label>
                      <input
                        type="password"
                        value={setupTokenInput}
                        onChange={(e) => setSetupTokenInput(e.target.value)}
                        placeholder="Enter DEVELOPER_SETUP_TOKEN"
                        className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-4 py-2.5 text-sm font-semibold focus:border-[var(--brand)] focus:outline-none"
                      />
                    </div>
                  )}
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[var(--fg-muted)]">
                      New Developer Password (min 8 characters)
                    </label>
                    <input
                      type="password"
                      autoFocus
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      placeholder="Enter a strong password"
                      className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-4 py-2.5 text-sm font-semibold focus:border-[var(--brand)] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[var(--fg-muted)]">
                      Confirm Password
                    </label>
                    <input
                      type="password"
                      value={confirmInput}
                      onChange={(e) => setConfirmInput(e.target.value)}
                      placeholder="Repeat your password"
                      className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-4 py-2.5 text-sm font-semibold focus:border-[var(--brand)] focus:outline-none"
                    />
                  </div>
                  {authError && (
                    <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-600 dark:text-red-300">
                      {authError}
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full rounded-xl bg-[var(--brand)] py-3 text-sm font-bold text-white transition hover:bg-[var(--brand-hover)] disabled:opacity-50 cursor-pointer"
                  >
                    {busy ? 'Saving...' : 'Claim Developer Portal'}
                  </button>
                </form>
              </>
            ) : (
              <>
                <h1 className="mt-4 text-2xl font-extrabold tracking-tight">Developer Sign-In</h1>
                <p className="mt-1.5 text-sm text-[var(--fg-muted)]">
                  Packages are digitally signed on the server with your private certificate so no hall operator can add coins or cartelas without permission.
                </p>

                <form onSubmit={handleLogin} className="mt-6 space-y-4">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[var(--fg-muted)]">
                      Developer Password
                    </label>
                    <input
                      type="password"
                      autoFocus
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      placeholder="Enter developer password"
                      className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-4 py-2.5 text-sm font-semibold focus:border-[var(--brand)] focus:outline-none"
                    />
                  </div>
                  {authError && (
                    <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-600 dark:text-red-300">
                      {authError}
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={busy || !status}
                    className="w-full rounded-xl bg-[var(--brand)] py-3 text-sm font-bold text-white transition hover:bg-[var(--brand-hover)] disabled:opacity-50 cursor-pointer"
                  >
                    {busy ? 'Verifying...' : 'Unlock Developer Portal'}
                  </button>
                </form>
              </>
            )}

            {status && (
              <div className="mt-5 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-3.5 py-2.5 text-[11px] text-[var(--fg-muted)]">
                Signing Certificate ID:{' '}
                <strong className="font-mono-num text-[var(--fg)]">{status.keyFingerprint}</strong>
                {status.ephemeralKey && (
                  <div className="mt-1 text-amber-600 dark:text-amber-400">
                    Temporary session key active. Add <strong>DEVELOPER_PRIVATE_KEY_PEM</strong> and{' '}
                    <strong>DEVELOPER_ADMIN_PASSKEY</strong> in project Secrets before deploying to halls.
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="flex-1 pb-12 space-y-6">
          {status?.ephemeralKey && (
            <div className="mx-auto mt-4 max-w-[1160px] px-4 sm:px-6">
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-200">
                <strong>Reminder for live deployment:</strong> This preview uses an in-memory signing key (
                <span className="font-mono-num">{status.keyFingerprint}</span>). Set{' '}
                <strong>DEVELOPER_ADMIN_PASSKEY</strong> and <strong>DEVELOPER_PRIVATE_KEY_PEM</strong> in Secrets so issued packages stay valid after server restarts.
              </div>
            </div>
          )}

          <div className="mx-auto mt-4 max-w-[1160px] px-4 sm:px-6">
            <CloudSyncCard
              compact
              title="Developer Cloud Sales Ledger"
              description="Sign in with your verified developer Google account to permanently back up issued package sales logs and global anti-replay records."
              onSyncNow={onCloudSyncNow}
              lastSyncSummary={lastCloudSyncSummary}
              onNotify={onNotify}
            />
          </div>

          <PackageStudioView
            authToken={authToken}
            issuedPackages={issuedPackages}
            onRecordIssued={onRecordIssued}
            onSessionExpired={() => {
              setAuthToken(null);
              onNotify('Developer session expired. Please sign in again.', 'error');
            }}
            onNotify={onNotify}
          />

          <div className="mx-auto max-w-[1160px] px-4 sm:px-6">
            <LogoGeneratorTool
              hallName={hallName}
              currentLogoDataUrl={currentLogoDataUrl}
              onApplyLogo={onApplyLogo}
              onNotify={onNotify}
            />
          </div>
        </div>
      )}
    </div>
  );
};
