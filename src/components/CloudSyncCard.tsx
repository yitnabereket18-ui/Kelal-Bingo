import React from 'react';
import { CloudOff } from 'lucide-react';
import { FIREBASE_ENABLED } from '../firebase';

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
  compact = false,
}) => {
  if (!FIREBASE_ENABLED) {
    return (
      <div
        className={`rounded-2xl border border-[var(--border)] bg-[var(--surface)] ${
          compact ? 'p-4' : 'p-5'
        }`}
      >
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-500/15 text-[var(--fg-muted)]">
            <CloudOff className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-extrabold">{title}</h3>
            <p className="mt-0.5 text-xs text-[var(--fg-muted)]">
              Disabled during Phase 1 review. The game runs completely locally without Firebase or cloud access.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return null;
};
