import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, Download, FileCheck2, Printer, ShieldCheck, Trash2 } from 'lucide-react';
import { RoundRecord } from '../types/bingo';
import { formatPercentDecimal, parsePercentInput } from '../utils/gameRules';
import { AppLang, getTranslations } from '../utils/i18n';
import { downloadTextFile } from '../utils/packageCrypto';
import { exportSignedAuditReceiptPdf } from '../utils/signedReceiptPdf';
import { getTodayDateKey } from '../utils/storage';
import { ShuffleProofModal } from './RoundActionModals';

interface ReportsViewProps {
  rounds: RoundRecord[];
  canClearRounds: boolean;
  language?: AppLang;
  hallName?: string;
  hallCity?: string;
  hallAddress?: string;
  contactPhone?: string;
  hallId?: string;
  exportedBy?: string;
  deductionPercent?: number;
  remainingBalance?: number;
  canEditSettings?: boolean;
  isRoundActive?: boolean;
  onUpdatePercent?: (nextPercent: number) => void;
  onNotify?: (msg: string, tone?: 'success' | 'info' | 'warning' | 'error') => void;
  onClearRounds: () => void;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  rounds,
  canClearRounds,
  language = 'en',
  hallName = 'Kelal Bingo',
  hallCity = '',
  hallAddress = '',
  contactPhone = '',
  hallId,
  exportedBy,
  deductionPercent = 20,
  remainingBalance,
  canEditSettings = false,
  isRoundActive = false,
  onUpdatePercent,
  onNotify,
  onClearRounds,
}) => {
  const t = getTranslations(language);
  const [dateFilter, setDateFilter] = useState<'today' | 'all' | 'custom'>('today');
  const [customDate, setCustomDate] = useState(getTodayDateKey());
  const [confirmClear, setConfirmClear] = useState(false);
  const [proofRound, setProofRound] = useState<RoundRecord | null>(null);
  const [percentDraft, setPercentDraft] = useState<string>(formatPercentDecimal(deductionPercent));
  const [exportingPdf, setExportingPdf] = useState(false);
  const [lastReceiptHash, setLastReceiptHash] = useState<string | null>(null);

  useEffect(() => {
    setPercentDraft(formatPercentDecimal(deductionPercent));
  }, [deductionPercent]);

  const percentEditable = Boolean(onUpdatePercent && canEditSettings && !isRoundActive);

  const reportPeriodLabel =
    dateFilter === 'today' ? getTodayDateKey() : dateFilter === 'custom' ? customDate : t.allTime;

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
    const summaryRow = [
      'TOTAL',
      reportPeriodLabel,
      '',
      '',
      '',
      stats.pot,
      '',
      '',
      `"${stats.rounds} completed / ${stats.cancelled} cancelled"`,
      stats.payout,
      stats.income,
      '',
      'summary',
      '',
      stats.refunded,
      '',
    ].join(',');
    const fileStamp = dateFilter === 'all' ? 'all' : dateFilter === 'custom' ? customDate : getTodayDateKey();
    downloadTextFile(
      `kelal-bingo-daily-close-${fileStamp}.csv`,
      [header.join(','), ...rows, summaryRow].join('\n'),
      'text/csv',
    );
  };

  const handlePrint = () => {
    window.print();
  };

  const handleExportSignedPdf = async () => {
    if (exportingPdf) return;
    setExportingPdf(true);
    try {
      const res = await exportSignedAuditReceiptPdf({
        rounds: filtered,
        hallName,
        hallCity,
        hallAddress,
        contactPhone,
        hallId,
        periodLabel: reportPeriodLabel,
        deductionPercent,
        remainingBalance,
        exportedBy,
      });
      setLastReceiptHash(res.receiptHash);
      onNotify?.(
        `Signed PDF saved (${res.receiptHash.slice(0, 10)}...)`,
        'success',
      );
    } catch (err) {
      console.error('Failed to export signed PDF receipt:', err);
      onNotify?.('Could not generate signed PDF receipt.', 'error');
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div
      id="printable-daily-close"
      className="mx-auto w-full max-w-[1280px] space-y-6 px-4 py-6 sm:px-6 print:max-w-none print:space-y-4 print:bg-white print:p-0 print:text-slate-950"
    >
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border)] pb-5">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{t.reportsTitle}</h1>
          <p className="mt-1 text-sm text-[var(--fg-muted)]">
            {hallName} · {reportPeriodLabel} — {t.reportsSubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <div className="flex rounded-xl bg-slate-200/70 p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setDateFilter('today')}
              className={`min-h-[44px] rounded-lg px-3.5 text-sm font-bold cursor-pointer ${
                dateFilter === 'today' ? 'bg-[var(--surface)] text-[var(--fg)] shadow-sm' : 'text-[var(--fg-muted)]'
              }`}
            >
              {t.today}
            </button>
            <button
              type="button"
              onClick={() => setDateFilter('all')}
              className={`min-h-[44px] rounded-lg px-3.5 text-sm font-bold cursor-pointer ${
                dateFilter === 'all' ? 'bg-[var(--surface)] text-[var(--fg)] shadow-sm' : 'text-[var(--fg-muted)]'
              }`}
            >
              {t.allTime}
            </button>
            <button
              type="button"
              onClick={() => setDateFilter('custom')}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-3.5 text-sm font-bold cursor-pointer ${
                dateFilter === 'custom' ? 'bg-[var(--surface)] text-[var(--fg)] shadow-sm' : 'text-[var(--fg-muted)]'
              }`}
            >
              <Calendar className="h-4 w-4" />
              {t.customDate}
            </button>
          </div>

          {dateFilter === 'custom' && (
            <input
              type="date"
              value={customDate}
              onChange={(e) => setCustomDate(e.target.value)}
              className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm font-semibold"
            />
          )}

          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-bold hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <Printer className="h-4 w-4" />
            {t.printDailyClose}
          </button>

          <button
            type="button"
            onClick={handleExportSignedPdf}
            disabled={exportingPdf || filtered.length === 0}
            title="Download a SHA-256 and HMAC-signed PDF receipt of all rounds, audit logs, and payout splits"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-sm font-bold text-white hover:bg-emerald-500 disabled:opacity-40 cursor-pointer whitespace-nowrap shadow-sm"
          >
            <FileCheck2 className="h-4 w-4" />
            {exportingPdf ? 'Signing PDF...' : 'Signed PDF'}
          </button>

          <button
            type="button"
            onClick={exportCsv}
            disabled={filtered.length === 0}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--brand)] px-4 text-sm font-bold text-white hover:bg-[var(--brand-hover)] disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            <Download className="h-4 w-4" />
            {t.exportCsv}
          </button>
        </div>
      </div>

      {lastReceiptHash && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 print:hidden">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>
              Signed PDF receipt exported · SHA-256:{' '}
              <code className="font-mono-num font-bold">{lastReceiptHash.slice(0, 18)}...</code>
            </span>
          </div>
          <button
            type="button"
            onClick={() => setLastReceiptHash(null)}
            className="text-xs font-bold underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Hall Summary Bar (matches traditional Bingo hall account strip with inline editable Percent) */}
      <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left text-sm">
            <thead className="bg-sky-700 text-white">
              <tr>
                <th className="px-4 py-2.5 font-bold">Name</th>
                <th className="px-4 py-2.5 font-bold">City</th>
                <th className="px-4 py-2.5 font-bold">Address</th>
                <th className="px-4 py-2.5 font-bold">Phone No</th>
                <th className="px-4 py-2.5 text-right font-bold">Income</th>
                <th className="px-4 py-2.5 text-center font-bold">Percent</th>
                <th className="px-4 py-2.5 text-right font-bold">Total Commission</th>
              </tr>
            </thead>
            <tbody className="bg-[var(--surface)]">
              <tr className="border-t border-[var(--border)] font-semibold">
                <td className="px-4 py-3">{hallName}</td>
                <td className="px-4 py-3 text-[var(--fg-muted)]">{hallCity || '—'}</td>
                <td className="px-4 py-3 text-[var(--fg-muted)]">{hallAddress || '—'}</td>
                <td className="font-mono-num px-4 py-3">{contactPhone || '—'}</td>
                <td className="font-mono-num px-4 py-3 text-right">{stats.income.toLocaleString()}</td>
                <td className="px-4 py-2 text-center">
                  {percentEditable ? (
                    <div className="inline-flex flex-col items-center">
                      <input
                        type="text"
                        inputMode="decimal"
                        aria-label="Edit commission percent"
                        value={percentDraft}
                        onChange={(e) => {
                          const raw = e.target.value;
                          setPercentDraft(raw);
                          const parsed = parsePercentInput(raw);
                          if (parsed !== null && onUpdatePercent) {
                            onUpdatePercent(parsed);
                          }
                        }}
                        onBlur={() => {
                          const parsed = parsePercentInput(percentDraft);
                          if (parsed !== null && onUpdatePercent) {
                            onUpdatePercent(parsed);
                            setPercentDraft(formatPercentDecimal(parsed));
                          } else {
                            setPercentDraft(formatPercentDecimal(deductionPercent));
                          }
                        }}
                        className="font-mono-num w-20 rounded-lg border-2 border-amber-500 bg-amber-500/10 px-2 py-1 text-center text-sm font-extrabold text-[var(--fg)] focus:outline-none focus:ring-2 focus:ring-amber-400"
                        title="Type 0.2 or 20% to update house commission"
                      />
                      <span className="mt-0.5 text-[10px] font-medium text-[var(--fg-muted)]">
                        {deductionPercent}%
                      </span>
                    </div>
                  ) : (
                    <span className="font-mono-num inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-2.5 py-1 text-sm font-bold">
                      {formatPercentDecimal(deductionPercent)}
                      <span className="text-[11px] font-medium text-[var(--fg-muted)]">
                        ({deductionPercent}%)
                      </span>
                    </span>
                  )}
                </td>
                <td className="font-mono-num px-4 py-3 text-right font-extrabold text-emerald-700 dark:text-emerald-400">
                  {stats.income.toLocaleString()}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        {typeof remainingBalance === 'number' && (
          <div className="flex flex-wrap items-center justify-center gap-2 border-t border-[var(--border)] bg-emerald-500/8 px-4 py-3">
            <span className="text-lg font-extrabold text-emerald-700 dark:text-emerald-400">
              ቀሪ ብር፡ <span className="font-mono-num">{remainingBalance.toLocaleString()}</span>
            </span>
          </div>
        )}
      </div>

      {/* Daily Close Summary Card */}
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-extrabold">{t.dailyCloseTitle}</h2>
          <span className="font-mono-num text-sm font-semibold text-[var(--fg-muted)]">
            {hallName} · {reportPeriodLabel}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-3.5">
            <div className="text-sm font-semibold text-[var(--fg-muted)]">{t.totalRounds}</div>
            <div className="mt-1 font-mono-num text-2xl font-extrabold">{stats.rounds}</div>
          </div>
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-3.5">
            <div className="text-sm font-semibold text-[var(--fg-muted)]">{t.cancelledRounds}</div>
            <div className="mt-1 font-mono-num text-2xl font-extrabold text-amber-600 dark:text-amber-400">
              {stats.cancelled}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-3.5">
            <div className="text-sm font-semibold text-[var(--fg-muted)]">{t.refundedFees}</div>
            <div className="mt-1 font-mono-num text-2xl font-extrabold">
              {stats.refunded.toLocaleString()} <span className="text-sm font-bold text-[var(--fg-muted)]">ETB</span>
            </div>
          </div>
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-3.5">
            <div className="text-sm font-semibold text-[var(--fg-muted)]">{t.totalPot}</div>
            <div className="mt-1 font-mono-num text-2xl font-extrabold">
              {stats.pot.toLocaleString()} <span className="text-sm font-bold text-[var(--fg-muted)]">ETB</span>
            </div>
          </div>
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-3.5">
            <div className="text-sm font-semibold text-[var(--fg-muted)]">{t.totalPayouts}</div>
            <div className="mt-1 font-mono-num text-2xl font-extrabold">
              {stats.payout.toLocaleString()} <span className="text-sm font-bold text-[var(--fg-muted)]">ETB</span>
            </div>
          </div>
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3.5">
            <div className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">
              {t.netHouseIncome}
            </div>
            <div className="mt-1 font-mono-num text-2xl font-extrabold text-emerald-700 dark:text-emerald-400">
              {stats.income.toLocaleString()} <span className="text-sm font-bold">ETB</span>
            </div>
          </div>
        </div>

        {/* Print-only sign-off lines for physical cash close */}
        <div className="mt-6 hidden grid-cols-2 gap-8 border-t border-[var(--border)] pt-6 print:grid">
          <div>
            <div className="border-b border-slate-500 pb-6" />
            <div className="mt-1.5 text-sm font-semibold">{t.operatorSignature}</div>
          </div>
          <div>
            <div className="border-b border-slate-500 pb-6" />
            <div className="mt-1.5 text-sm font-semibold">{t.ownerSignature}</div>
          </div>
        </div>
      </div>

      {/* Compact Recent Income Chart */}
      {filtered.length > 0 && (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 print:hidden">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-bold">Income per Recent Round</h2>
            <span className="text-sm text-[var(--fg-muted)]">Last {Math.min(14, filtered.length)} rounds</span>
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
                    <span className="font-mono-num text-sm text-[var(--fg-muted)]">#{r.roundNumber}</span>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
        {filtered.length === 0 ? (
          <div className="py-14 text-center px-4">
            <p className="text-base font-semibold text-[var(--fg)]">{t.noRoundsYet}</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--border)] bg-[var(--surface-raised)] text-sm font-bold text-[var(--fg-muted)]">
                <tr>
                  <th className="px-4 py-3">{t.colRound}</th>
                  <th className="px-4 py-3">{t.colDateTime}</th>
                  <th className="px-4 py-3 text-right">{t.colPrice}</th>
                  <th className="px-4 py-3 text-right">{t.colPlayers}</th>
                  <th className="px-4 py-3">{t.colWinner}</th>
                  <th className="px-4 py-3 text-right">{t.colPrize}</th>
                  <th className="px-4 py-3 text-right">{t.colIncome}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {filtered.map((r) => {
                  const isCancelled = r.status === 'cancelled';
                  return (
                    <tr key={r.id} className="hover:bg-slate-200/30 dark:hover:bg-slate-800/40">
                      <td className="font-mono-num px-4 py-3 font-bold">#{r.roundNumber}</td>
                      <td className="px-4 py-3 text-sm text-[var(--fg-muted)] whitespace-nowrap">
                        {r.dateKey} ·{' '}
                        {new Date(r.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </td>
                      <td className="font-mono-num px-4 py-3 text-right">{r.stakePerCard.toLocaleString()}</td>
                      <td className="font-mono-num px-4 py-3 text-right">{r.playerCount}</td>
                      <td className="px-4 py-3 text-sm">
                        {isCancelled ? (
                          <div>
                            <span className="inline-flex rounded bg-red-500/15 px-2 py-0.5 font-bold text-red-600 dark:text-red-400">
                              {t.cancelledRounds}
                            </span>{' '}
                            <span className="text-[var(--fg-muted)]">
                              · {r.cancelReason || 'No reason'} ({t.refundedFees}:{' '}
                              {(r.refundedFee ?? 0).toLocaleString()} ETB)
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
                            className="mt-1 inline-flex items-center gap-1 font-mono-num text-sm font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer print:hidden"
                          >
                            <ShieldCheck className="h-4 w-4" />
                            Verify shuffle ({r.shuffleCommitHash.slice(0, 8)})
                          </button>
                        )}
                      </td>
                      <td className="font-mono-num px-4 py-3 text-right font-semibold">
                        {isCancelled ? '0' : r.winnerPayout.toLocaleString()} ETB
                      </td>
                      <td className="font-mono-num px-4 py-3 text-right font-bold text-emerald-600 dark:text-emerald-400">
                        {isCancelled ? '0' : r.houseIncome.toLocaleString()} ETB
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="border-t-2 border-[var(--border)] bg-[var(--surface-raised)] font-bold">
                <tr>
                  <td colSpan={6} className="px-4 py-3.5 text-right text-sm">
                    {t.netHouseIncome}
                  </td>
                  <td className="font-mono-num px-4 py-3.5 text-right text-base text-emerald-600 dark:text-emerald-400">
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
        <div className="flex justify-end print:hidden">
          {confirmClear ? (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-[var(--fg-muted)]">Delete all saved report history?</span>
              <button
                type="button"
                onClick={() => {
                  onClearRounds();
                  setConfirmClear(false);
                }}
                className="min-h-[44px] rounded-xl bg-red-600 px-4 font-bold text-white cursor-pointer"
              >
                Confirm Clear
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="min-h-[44px] rounded-xl border border-[var(--border)] px-4 font-semibold cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-red-600 dark:text-red-400 hover:underline cursor-pointer"
            >
              <Trash2 className="h-4 w-4" />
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
