import React, { useMemo, useState } from 'react';
import { Calendar, Download, ShieldCheck, Trash2 } from 'lucide-react';
import { RoundRecord } from '../types/bingo';
import { downloadTextFile } from '../utils/packageCrypto';
import { getTodayDateKey } from '../utils/storage';
import { ShuffleProofModal } from './RoundActionModals';

interface ReportsViewProps {
  rounds: RoundRecord[];
  canClearRounds: boolean;
  onClearRounds: () => void;
}

export const ReportsView: React.FC<ReportsViewProps> = ({ rounds, canClearRounds, onClearRounds }) => {
  const [dateFilter, setDateFilter] = useState<'today' | 'all' | 'custom'>('all');
  const [customDate, setCustomDate] = useState(getTodayDateKey());
  const [confirmClear, setConfirmClear] = useState(false);
  const [proofRound, setProofRound] = useState<RoundRecord | null>(null);

  const filtered = useMemo(() => {
    const today = getTodayDateKey();
    if (dateFilter === 'today') return rounds.filter((r) => r.dateKey === today);
    if (dateFilter === 'custom') return rounds.filter((r) => r.dateKey === customDate);
    return rounds;
  }, [rounds, dateFilter, customDate]);

  const stats = useMemo(() => {
    return filtered.reduce(
      (acc, r) => {
        if (r.status === 'cancelled') {
          acc.cancelled += 1;
          acc.refunded += r.refundedFee ?? 0;
          return acc;
        }
        acc.rounds += 1;
        acc.pot += r.totalPot;
        acc.payout += r.winnerPayout;
        acc.income += r.houseIncome;
        return acc;
      },
      { rounds: 0, cancelled: 0, refunded: 0, pot: 0, payout: 0, income: 0 },
    );
  }, [filtered]);

  const maxIncome = useMemo(
    () => Math.max(1, ...filtered.slice(0, 14).map((r) => r.houseIncome)),
    [filtered],
  );

  const exportCsv = () => {
    const header = [
      'Round',
      'Date',
      'Time',
      'Stake (ETB)',
      'Players',
      'Total Pot (ETB)',
      'Deduction %',
      'Winner Card',
      'Pattern',
      'Winner Payout (ETB)',
      'House Income (ETB)',
      'Balls Called',
      'Status',
      'Cancel Reason',
      'Refunded Fee (ETB)',
      'Shuffle Commit Hash',
    ];
    const rows = filtered.map((r) => {
      const dt = new Date(r.timestamp);
      const isCancelled = r.status === 'cancelled';
      return [
        r.roundNumber,
        r.dateKey,
        dt.toLocaleTimeString(),
        r.stakePerCard,
        r.playerCount,
        r.totalPot,
        r.deductionPercent,
        isCancelled
          ? '—'
          : r.winningCardIds && r.winningCardIds.length > 1
            ? `"${r.winningCardIds.map((id) => `#${id}`).join(' ')}"`
            : r.winningCardId,
        `"${isCancelled ? 'Cancelled' : r.winningPattern}${!isCancelled && r.payoutMode === 'split' ? ' (split)' : ''}"`,
        isCancelled ? 0 : r.winnerPayout,
        isCancelled ? 0 : r.houseIncome,
        r.ballsCalled,
        isCancelled ? 'cancelled' : 'completed',
        `"${(r.cancelReason ?? '').replace(/"/g, '""')}"`,
        isCancelled ? r.refundedFee ?? 0 : 0,
        r.shuffleCommitHash ?? '',
      ].join(',');
    });
    downloadTextFile(`happy-bingo-report-${customDate}.csv`, [header.join(','), ...rows].join('\n'), 'text/csv');
  };

  return (
    <div className="mx-auto w-full max-w-[1280px] space-y-6 px-4 py-6 sm:px-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border)] pb-5">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Game Reports</h1>
          <p className="mt-1 text-sm text-[var(--fg-muted)]">
            Daily round ledger, prize payouts, and net house income stored locally offline.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl bg-slate-200/70 p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setDateFilter('today')}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                dateFilter === 'today' ? 'bg-[var(--surface)] text-[var(--fg)] shadow-sm' : 'text-[var(--fg-muted)]'
              }`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setDateFilter('all')}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                dateFilter === 'all' ? 'bg-[var(--surface)] text-[var(--fg)] shadow-sm' : 'text-[var(--fg-muted)]'
              }`}
            >
              All Time
            </button>
            <button
              type="button"
              onClick={() => setDateFilter('custom')}
              className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                dateFilter === 'custom' ? 'bg-[var(--surface)] text-[var(--fg)] shadow-sm' : 'text-[var(--fg-muted)]'
              }`}
            >
              <Calendar className="h-3.5 w-3.5" />
              Date
            </button>
          </div>

          {dateFilter === 'custom' && (
            <input
              type="date"
              value={customDate}
              onChange={(e) => setCustomDate(e.target.value)}
              className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold"
            />
          )}

          <button
            type="button"
            onClick={exportCsv}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--brand)] px-4 py-2 text-xs font-bold text-white hover:bg-[var(--brand-hover)] disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="text-xs font-semibold text-[var(--fg-muted)]">Total Rounds</div>
          <div className="mt-1 font-mono-num text-3xl font-extrabold">{stats.rounds}</div>
        </div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="text-xs font-semibold text-[var(--fg-muted)]">Total Pot</div>
          <div className="mt-1 font-mono-num text-3xl font-extrabold">
            {stats.pot.toLocaleString()} <span className="text-sm font-bold text-[var(--fg-muted)]">ETB</span>
          </div>
        </div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="text-xs font-semibold text-[var(--fg-muted)]">Winner Payouts</div>
          <div className="mt-1 font-mono-num text-3xl font-extrabold">
            {stats.payout.toLocaleString()} <span className="text-sm font-bold text-[var(--fg-muted)]">ETB</span>
          </div>
        </div>
        <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-5">
          <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">Total Income</div>
          <div className="mt-1 font-mono-num text-3xl font-extrabold text-emerald-700 dark:text-emerald-400">
            {stats.income.toLocaleString()} <span className="text-sm font-bold">ETB</span>
          </div>
        </div>
      </div>

      {/* Compact Recent Income Chart */}
      {filtered.length > 0 && (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-bold">Income per Recent Round</h2>
            <span className="text-xs text-[var(--fg-muted)]">Last {Math.min(14, filtered.length)} rounds</span>
          </div>
          <div className="flex h-28 items-end gap-2">
            {filtered
              .slice(0, 14)
              .reverse()
              .map((r) => {
                const pct = Math.max(8, (r.houseIncome / maxIncome) * 100);
                return (
                  <div key={r.id} className="group flex flex-1 flex-col items-center gap-1">
                    <div
                      className="w-full rounded-t-md bg-gradient-to-t from-emerald-600 to-emerald-400 transition group-hover:from-amber-500 group-hover:to-amber-300"
                      style={{ height: `${pct}%` }}
                      title={`Round #${r.roundNumber}: ${r.houseIncome} ETB`}
                    />
                    <span className="font-mono-num text-[10px] text-[var(--fg-muted)]">#{r.roundNumber}</span>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
        {filtered.length === 0 ? (
          <div className="py-16 text-center">
            <p className="text-sm font-semibold text-[var(--fg)]">No completed rounds yet</p>
            <p className="mt-1 text-xs text-[var(--fg-muted)]">
              Finish a round by confirming a winner in the Winner Checker to populate your ledger.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--border)] bg-[var(--surface-raised)] text-xs font-bold text-[var(--fg-muted)]">
                <tr>
                  <th className="px-5 py-3">Round</th>
                  <th className="px-5 py-3">Date &amp; Time</th>
                  <th className="px-5 py-3 text-right">Price</th>
                  <th className="px-5 py-3 text-right">Players</th>
                  <th className="px-5 py-3">Winner Card</th>
                  <th className="px-5 py-3 text-right">Winner Prize</th>
                  <th className="px-5 py-3 text-right">Income</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {filtered.map((r) => {
                  const isCancelled = r.status === 'cancelled';
                  return (
                    <tr key={r.id} className="hover:bg-slate-200/30 dark:hover:bg-slate-800/40">
                      <td className="font-mono-num px-5 py-3 font-bold">#{r.roundNumber}</td>
                      <td className="px-5 py-3 text-xs text-[var(--fg-muted)] whitespace-nowrap">
                        {r.dateKey} · {new Date(r.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </td>
                      <td className="font-mono-num px-5 py-3 text-right">{r.stakePerCard.toLocaleString()}</td>
                      <td className="font-mono-num px-5 py-3 text-right">{r.playerCount}</td>
                      <td className="px-5 py-3 text-xs">
                        {isCancelled ? (
                          <div>
                            <span className="inline-flex rounded bg-red-500/15 px-1.5 py-0.5 font-bold text-red-600 dark:text-red-400">
                              Cancelled
                            </span>{' '}
                            <span className="text-[var(--fg-muted)]">
                              · {r.cancelReason || 'No reason'} (Refund: {(r.refundedFee ?? 0).toLocaleString()} ETB)
                            </span>
                          </div>
                        ) : (
                          <div>
                            <span className="font-mono-num font-bold">
                              {r.winningCardIds && r.winningCardIds.length > 1
                                ? r.winningCardIds.map((id) => `#${id}`).join(', ')
                                : `#${r.winningCardId}`}
                            </span>{' '}
                            <span className="text-[var(--fg-muted)]">
                              · {r.winningPattern}
                              {r.payoutMode === 'split' && r.payoutPerWinner
                                ? ` (Split: ${r.payoutPerWinner.toLocaleString()} each${
                                    r.roundingRemainder ? `, +${r.roundingRemainder} house` : ''
                                  })`
                                : ''}
                            </span>
                          </div>
                        )}
                        {r.shuffleCommitHash && (
                          <button
                            type="button"
                            onClick={() => setProofRound(r)}
                            className="mt-1 inline-flex items-center gap-1 font-mono-num text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                          >
                            <ShieldCheck className="h-3 w-3" />
                            Verify shuffle ({r.shuffleCommitHash.slice(0, 8)})
                          </button>
                        )}
                      </td>
                      <td className="font-mono-num px-5 py-3 text-right font-semibold">
                        {isCancelled ? '0' : r.winnerPayout.toLocaleString()} ETB
                      </td>
                      <td className="font-mono-num px-5 py-3 text-right font-bold text-emerald-600 dark:text-emerald-400">
                        {isCancelled ? '0' : r.houseIncome.toLocaleString()} ETB
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="border-t-2 border-[var(--border)] bg-[var(--surface-raised)] font-bold">
                <tr>
                  <td colSpan={6} className="px-5 py-3.5 text-right text-sm">
                    Total Income
                  </td>
                  <td className="font-mono-num px-5 py-3.5 text-right text-base text-emerald-600 dark:text-emerald-400">
                    {stats.income.toLocaleString()} ETB
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      {/* Danger action: clear history (owner only) */}
      {rounds.length > 0 && canClearRounds && (
        <div className="flex justify-end">
          {confirmClear ? (
            <div className="flex items-center gap-2 text-xs">
              <span className="text-[var(--fg-muted)]">Delete all saved report history?</span>
              <button
                type="button"
                onClick={() => {
                  onClearRounds();
                  setConfirmClear(false);
                }}
                className="rounded-lg bg-red-600 px-3 py-1.5 font-bold text-white cursor-pointer"
              >
                Confirm Clear
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="rounded-lg border border-[var(--border)] px-3 py-1.5 font-semibold cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-600 dark:text-red-400 hover:underline cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear Report History
            </button>
          )}
        </div>
      )}

      <ShuffleProofModal
        open={proofRound !== null}
        roundNumber={proofRound?.roundNumber ?? 0}
        commitHash={proofRound?.shuffleCommitHash}
        nonce={proofRound?.shuffleNonce}
        revealedOrder={proofRound?.revealedOrder}
        isRoundActive={false}
        onClose={() => setProofRound(null)}
      />
    </div>
  );
};
