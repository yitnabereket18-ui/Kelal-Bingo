import React, { useState } from 'react';
import { Download, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ variant?: 'compact' | 'settings' }> = ({ variant = 'compact' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    if (variant === 'settings') {
      return <span className="text-sm font-medium text-emerald-600 dark:text-emerald-400">Installed as desktop app</span>;
    }
    return null;
  }

  if (isInstallable) {
    return (
      <button
        onClick={install}
        className={
          variant === 'settings'
            ? 'inline-flex items-center gap-2 rounded-lg bg-[var(--brand)] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[var(--brand-hover)] whitespace-nowrap shrink-0 cursor-pointer'
            : 'inline-flex items-center gap-1.5 rounded-lg bg-[var(--brand)] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[var(--brand-hover)] whitespace-nowrap shrink-0 cursor-pointer'
        }
      >
        <Download className="h-3.5 w-3.5" />
        Install App
      </button>
    );
  }

  if (isIOS || variant === 'settings') {
    return (
      <>
        <button
          onClick={() => setShowGuide(true)}
          className={
            variant === 'settings'
              ? 'inline-flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-4 py-2 text-sm font-semibold text-[var(--fg)] transition hover:bg-slate-200/60 dark:hover:bg-slate-700/60 whitespace-nowrap shrink-0 cursor-pointer'
              : 'inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs font-semibold text-[var(--fg)] transition hover:bg-slate-200/50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer'
          }
        >
          <Download className="h-3.5 w-3.5" />
          Install Offline
        </button>

        {showGuide && (
          <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center overflow-y-auto bg-slate-950/60 p-3 sm:p-4 backdrop-blur-sm">
            <div className="my-auto max-h-[92vh] max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 text-[var(--fg)] shadow-2xl">
              <div className="flex items-start justify-between gap-4">
                <h3 className="text-lg font-bold">Install Kelal Bingo on Your Device</h3>
                <button
                  onClick={() => setShowGuide(false)}
                  className="rounded-lg p-1.5 text-[var(--fg-muted)] hover:bg-slate-200/50 dark:hover:bg-slate-800 cursor-pointer"
                  aria-label="Close install guide"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-4 space-y-3 text-sm text-[var(--fg-muted)] leading-relaxed">
                {isIOS ? (
                  <>
                    <p>1. Tap the <strong>Share</strong> button in Safari.</p>
                    <p>2. Scroll down and select <strong>Add to Home Screen</strong>.</p>
                    <p>3. Launch Kelal Bingo anytime — it works completely offline.</p>
                  </>
                ) : (
                  <>
                    <p><strong>Windows / Mac (Chrome or Edge):</strong> Click the install icon in your browser address bar, then choose <strong>Install</strong> to run it like standalone PC software.</p>
                    <p><strong>Offline play:</strong> Once opened once, the board, 200 cartelas, voice engine, packages, and reports work without internet.</p>
                  </>
                )}
              </div>
              <button
                onClick={() => setShowGuide(false)}
                className="mt-5 w-full rounded-lg bg-[var(--brand)] py-2.5 text-sm font-semibold text-white hover:bg-[var(--brand-hover)] cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-40 inline-flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-600/95 px-3 py-1.5 text-xs font-semibold text-white shadow-lg">
      <WifiOff className="h-3.5 w-3.5" />
      Offline Mode — Running locally
    </div>
  );
};
