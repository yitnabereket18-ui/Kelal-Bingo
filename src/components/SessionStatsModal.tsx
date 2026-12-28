import React from 'react';
import { ArrowLeft, BarChart3, Clock, Flame, Hash, Trophy, X, Zap } from 'lucide-react';
import { getLetterForNumber } from '../data/constants';
import { SessionStats } from '../types/bingo';

interface SessionStatsModalProps {
  open: boolean;
  stats: SessionStats;
  roundNumber: number;
  autoPlaySeconds: number;
  onClose: () => void;
}

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return m > 0 ? `${m}m ${rem.toString().padStart(2, '0')}s` : `${rem}s`;
}

export const SessionStatsModal: React.FC<SessionStatsModalProps> = ({
  open,
  stats,
  roundNumber,
  autoPlaySeconds,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center overflow-y-auto bg-slate-950/75 p-3 sm:p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-[var(--fg)] shadow-2xl">
        {/* Always-visible Sticky Header with Back + X */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--border)] px-5 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] p-1.5 text-[var(--fg-muted)] hover:text-[var(--fg)] cursor-pointer"
              aria-label="Back to Caller Board"
              title="Back"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-500">
              <BarChart3 className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-base sm:text-lg font-extrabold leading-tight">
                Quick Session Stats
              </h2>
              <p className="truncate text-xs text-[var(--fg-muted)]">
                Live pace &amp; activity for this session · Round #{roundNumber}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-lg p-1.5 text-[var(--fg-muted)] hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close session stats"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {/* Primary KPIs */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-4">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--fg-muted)]">
                <Trophy className="h-3.5 w-3.5 text-amber-500" />
                Rounds Played
              </div>
              <div className="mt-1 font-mono-num text-3xl font-extrabold text-amber-600 dark:text-amber-400">
                {stats.roundsPlayed}
              </div>
              <div className="mt-0.5 text-[11px] text-[var(--fg-muted)]">This session</div>
            </div>

            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-4">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--fg-muted)]">
                <Clock className="h-3.5 w-3.5 text-emerald-500" />
                Avg Call Time
              </div>
              <div className="mt-1 font-mono-num text-3xl font-extrabold text-emerald-600 dark:text-emerald-400">
                {stats.avgCallTimeSec !== null ? `${stats.avgCallTimeSec.toFixed(1)}s` : `${autoPlaySeconds}.0s`}
              </div>
              <div className="mt-0.5 text-[11px] text-[var(--fg-muted)]">
                {stats.avgCallTimeSec !== null ? 'Measured live' : 'Auto target pace'}
              </div>
            </div>

            <div className="col-span-2 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-4 sm:col-span-1">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--fg-muted)]">
                <Hash className="h-3.5 w-3.5 text-sky-500" />
                Balls Called
              </div>
              <div className="mt-1 font-mono-num text-3xl font-extrabold">
                {stats.totalBallsCalled}
              </div>
              <div className="mt-0.5 text-[11px] text-[var(--fg-muted)]">Across session</div>
            </div>
          </div>

          {/* Secondary Pace & Money Strip */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-3.5 py-2.5">
              <div className="flex items-center gap-1 text-[10px] font-semibold text-[var(--fg-muted)]">
                <Zap className="h-3 w-3 text-amber-500" />
                Fastest Call
              </div>
              <div className="mt-0.5 font-mono-num text-sm font-extrabold">
                {stats.fastestCallSec !== null ? `${stats.fastestCallSec.toFixed(1)}s` : '--'}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-3.5 py-2.5">
              <div className="text-[10px] font-semibold text-[var(--fg-muted)]">Slowest Call</div>
              <div className="mt-0.5 font-mono-num text-sm font-extrabold">
                {stats.slowestCallSec !== null ? `${stats.slowestCallSec.toFixed(1)}s` : '--'}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-3.5 py-2.5">
              <div className="text-[10px] font-semibold text-[var(--fg-muted)]">Round Time</div>
              <div className="mt-0.5 font-mono-num text-sm font-extrabold">
                {stats.currentRoundDurationSec > 0 ? formatDuration(stats.currentRoundDurationSec) : '--'}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-3.5 py-2.5">
              <div className="text-[10px] font-semibold text-[var(--fg-muted)]">House Cut</div>
              <div className="mt-0.5 font-mono-num text-sm font-extrabold text-emerald-600 dark:text-emerald-400">
                {stats.sessionHouseIncome.toLocaleString()} ብር
              </div>
            </div>
          </div>

          {/* Hot Balls from Last 3 Rounds */}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-extrabold">
                <Flame className="h-4 w-4 text-amber-500" />
                Last 3 Rounds Hot Balls
              </div>
              <span className="text-[11px] text-[var(--fg-muted)]">
                Glowing on your ticker &amp; board
              </span>
            </div>

            {stats.hotBallCounts.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {stats.hotBallCounts.slice(0, 14).map(({ num, count }) => (
                  <div
                    key={num}
                    className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/50 bg-amber-500/12 px-2.5 py-1 text-xs font-bold"
                  >
                    <span className="font-mono-num text-amber-600 dark:text-amber-300">
                      {getLetterForNumber(num)}-{num}
                    </span>
                    <span className="font-mono-num text-[10px] text-[var(--fg-muted)]">×{count}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[var(--fg-muted)]">
                Complete a round to start tracking hot balls drawn across your last 3 rounds.
              </p>
            )}
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="flex shrink-0 items-center justify-end border-t border-[var(--border)] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-[var(--fg)] px-5 py-2 text-xs font-bold text-[var(--bg)] hover:opacity-90 cursor-pointer"
          >
            Back to Board
          </button>
        </div>
      </div>
    </div>
  );
};
