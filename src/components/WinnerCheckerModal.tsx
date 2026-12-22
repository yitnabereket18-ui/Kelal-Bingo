import React, { useMemo, useState } from 'react';
import { AlertCircle, ArrowLeft, CheckCircle2, Search, Star, Trophy, Users, X } from 'lucide-react';
import { BINGO_LETTERS } from '../data/constants';
import { Cartela, WinPatternMode, WinnerCheckResult } from '../types/bingo';
import { checkCartelaWinnerWithClaimInfo, calculateWinnerPayouts } from '../utils/gameRules';
import { getBlockedCardReason, isCardBlocked } from '../utils/cartelaDeck';
import { ConfettiBurst } from './ConfettiBurst';

interface WinnerCheckerModalProps {
  open: boolean;
  activeCards: Cartela[];
  calledNumbers: number[];
  everCalledNumbers?: number[];
  patternMode: WinPatternMode;
  winnerPayout: number;
  liveWinners: WinnerCheckResult[];
  initialCardId?: number | null;
  gameStatusLabel: string;
  onClose: () => void;
  onCheckAnnounce: (result: WinnerCheckResult) => void;
  onAcceptWinner: (
    winners: WinnerCheckResult[],
    payoutMode: 'single' | 'split',
    payoutPerWinner: number,
  ) => void;
}

export const WinnerCheckerModal: React.FC<WinnerCheckerModalProps> = ({
  open,
  activeCards,
  calledNumbers,
  everCalledNumbers,
  patternMode,
  winnerPayout,
  liveWinners,
  initialCardId,
  gameStatusLabel,
  onClose,
  onCheckAnnounce,
  onAcceptWinner,
}) => {
  const [inputId, setInputId] = useState('');
  const [result, setResult] = useState<WinnerCheckResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [payoutMode, setPayoutMode] = useState<'single' | 'split'>('split');
  const [selectedWinIds, setSelectedWinIds] = useState<number[]>([]);

  const lastBallIndex = calledNumbers.length - 1;
  const lastBallNumber = calledNumbers.length > 0 ? calledNumbers[lastBallIndex] : null;

  // All unique VALID winning cards completing on the exact SAME last ball called
  const availableWinners = useMemo(() => {
    const map = new Map<number, WinnerCheckResult>();
    for (const w of liveWinners) {
      if (w.isWinner && w.winningBallIndex === lastBallIndex) {
        map.set(w.cardId, w);
      }
    }
    if (result?.isWinner && result.winningBallIndex === lastBallIndex) {
      map.set(result.cardId, result);
    }
    return Array.from(map.values()).sort((a, b) => a.cardId - b.cardId);
  }, [liveWinners, result, lastBallIndex]);

  React.useEffect(() => {
    if (open) {
      setError(null);
      const liveIds = liveWinners.map((w) => w.cardId);
      setSelectedWinIds(liveIds.length > 0 ? liveIds : initialCardId ? [initialCardId] : []);
      if (initialCardId) {
        setInputId(String(initialCardId));
        if (isCardBlocked(initialCardId)) {
          setResult(null);
          setError(
            `Blocked — Misprinted PDF: ${getBlockedCardReason(initialCardId) ?? `Cartela #${initialCardId} is blocked until reprinted.`}`,
          );
          return;
        }
        const card = activeCards.find((c) => c.id === initialCardId);
        if (card) {
          const r = checkCartelaWinnerWithClaimInfo(card, calledNumbers, patternMode, everCalledNumbers);
          setResult(r);
          onCheckAnnounce(r);
          if (r.isWinner && !liveIds.includes(r.cardId)) {
            setSelectedWinIds([...liveIds, r.cardId]);
          }
        } else {
          setResult(null);
        }
      } else {
        setInputId('');
        setResult(null);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialCardId]);

  if (!open) return null;

  const calledSet = new Set(calledNumbers);

  const runCheck = (targetId: number) => {
    setError(null);
    if (isCardBlocked(targetId)) {
      setResult(null);
      setInputId(String(targetId));
      setError(
        `Blocked — Misprinted PDF: ${getBlockedCardReason(targetId) ?? `Cartela #${targetId} is blocked until reprinted.`}`,
      );
      return;
    }
    const card = activeCards.find((c) => c.id === targetId);
    if (!card) {
      setResult(null);
      setError(`Cartela #${targetId} is not in this round's active list.`);
      return;
    }
    const r = checkCartelaWinnerWithClaimInfo(card, calledNumbers, patternMode, everCalledNumbers);
    setInputId(String(targetId));
    setResult(r);
    if (r.isWinner) {
      setSelectedWinIds((prev) => (prev.includes(r.cardId) ? prev : [...prev, r.cardId]));
    }
    onCheckAnnounce(r);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(inputId.trim());
    if (!Number.isInteger(num) || num <= 0) {
      setError('Enter a valid cartela number.');
      return;
    }
    runCheck(num);
  };

  const checkedCard = result ? activeCards.find((c) => c.id === result.cardId) : null;
  const winCellSet = new Set(result?.winningCells.map(([r, c]) => `${r}-${c}`) ?? []);
  const winBurstKey = result?.isWinner ? `${result.cardId}-${calledNumbers.length}-${open}` : false;

  // Owner-confirmed rule: simultaneous ties split evenly across all winning cards.
  const hasMultipleTiedWinners = availableWinners.length > 1;
  const chosenWinners = hasMultipleTiedWinners
    ? availableWinners
    : availableWinners.length > 0
      ? availableWinners
      : result?.isWinner
        ? [result]
        : [];
  const payoutCalc = calculateWinnerPayouts(winnerPayout, chosenWinners.length);
  const effectiveMode: 'single' | 'split' = payoutCalc.payoutMode;
  const payoutPerWinner = payoutCalc.payoutPerWinner;
  const remainder = payoutCalc.remainderToHouse;
  void payoutMode;
  void setPayoutMode;
  void selectedWinIds;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 sm:p-5 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <ConfettiBurst triggerKey={winBurstKey} />
      <div className="relative z-10 flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-[var(--fg)] shadow-2xl">
        {/* Always-visible Sticky Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border)] px-5 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] p-1.5 text-[var(--fg-muted)] hover:text-[var(--fg)] cursor-pointer"
              aria-label="Back"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <h2 className="truncate text-lg font-extrabold leading-tight">Winner Checker</h2>
              <p className="truncate text-xs text-[var(--fg-muted)]">
                Prize Pool: <strong className="font-mono-num text-amber-600 dark:text-amber-400">{winnerPayout.toLocaleString()} ብር</strong> · Active:{' '}
                <strong className="font-mono-num">{activeCards.length}</strong> · <strong>{gameStatusLabel}</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-lg p-1.5 text-[var(--fg-muted)] hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Fast Input Check */}
          <form onSubmit={handleSubmit} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--fg-muted)]" />
              <input
                type="text"
                inputMode="numeric"
                autoFocus
                value={inputId}
                onChange={(e) => setInputId(e.target.value)}
                placeholder="Type cartela number (e.g. 12)"
                className="font-mono-num w-full rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] py-2.5 pl-10 pr-3 text-sm font-bold focus:border-[var(--brand)] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl bg-[var(--brand)] px-5 py-2.5 text-sm font-bold text-white hover:bg-[var(--brand-hover)] cursor-pointer whitespace-nowrap"
            >
              Check Winner
            </button>
          </form>

          {/* Multiple Winning Cards — Mandatory Equal Split Rule */}
          {availableWinners.length > 1 && (
            <div className="rounded-2xl border border-amber-400/50 bg-amber-500/10 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-extrabold text-amber-800 dark:text-amber-300">
                  <Users className="h-4 w-4" />
                  {availableWinners.length} Winning Cartelas Detected — Even Split
                </div>
                <span className="rounded-md bg-emerald-600 px-2 py-0.5 text-[11px] font-bold text-white">
                  Floor / remainder to house
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                {availableWinners.map((w) => (
                  <button
                    key={w.cardId}
                    type="button"
                    onClick={() => runCheck(w.cardId)}
                    className="font-mono-num inline-flex items-center gap-1.5 rounded-lg border border-emerald-500 bg-emerald-600 px-3 py-1.5 text-xs font-extrabold text-white cursor-pointer"
                  >
                    <Trophy className="h-3.5 w-3.5" />
                    #{w.cardId}
                    {w.isLateClaim && w.winningBallNumber ? (
                      <span className="text-[10px] text-amber-200">(ball {w.winningBallNumber})</span>
                    ) : null}
                  </button>
                ))}
              </div>

              <div className="text-xs font-semibold text-[var(--fg)]">
                Split evenly across <strong className="font-mono-num">{chosenWinners.length}</strong> tied cards:{' '}
                <strong className="font-mono-num text-emerald-600 dark:text-emerald-400">
                  {payoutPerWinner.toLocaleString()} ብር each
                </strong>
                {remainder > 0 ? ` (+${remainder} ብር rounding remainder to house)` : ''}
              </div>
              <p className="text-[11px] text-[var(--fg-muted)]">
                Rule: only cards completing on the exact same last ball called split the prize pot evenly.
                Any claim missing the last ball is invalid.
              </p>
            </div>
          )}

          {/* Quick-tap active cartela buttons */}
          {activeCards.length <= 24 && (
            <div>
              <div className="mb-1.5 text-[11px] font-semibold text-[var(--fg-muted)]">Quick select</div>
              <div className="flex flex-wrap gap-1.5">
                {activeCards.map((c) => {
                  const isLiveWin = liveWinners.some((w) => w.cardId === c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => runCheck(c.id)}
                      className={`font-mono-num rounded-lg border px-2.5 py-1 text-xs font-bold transition cursor-pointer ${
                        result?.cardId === c.id
                          ? 'border-amber-500 bg-amber-500 text-slate-950'
                          : isLiveWin
                            ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'border-[var(--border)] bg-[var(--surface-raised)] hover:border-amber-500'
                      }`}
                    >
                      #{c.id}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {error && (
            <div className="flex items-center gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs font-semibold text-red-600 dark:text-red-300">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {error}
            </div>
          )}

          {/* Result card */}
          {result && checkedCard && (
            <div
              className={`rounded-2xl border-2 p-5 transition-all ${
                result.isWinner
                  ? 'animate-win-gold border-amber-400 bg-emerald-500/12'
                  : 'border-[var(--border)] bg-[var(--surface-raised)]'
              }`}
            >
              <div className="mb-4 flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  {result.isWinner ? (
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white">
                      <Trophy className="h-5 w-5" />
                    </div>
                  ) : (
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-500/20 text-[var(--fg-muted)]">
                      <AlertCircle className="h-5 w-5" />
                    </div>
                  )}
                  <div>
                    <div className={`text-lg font-extrabold ${result.isWinner ? 'text-emerald-600 dark:text-emerald-400' : ''}`}>
                      {result.isWinner
                        ? `WINNER · Cartela #${result.cardId}`
                        : result.invalidClaimReason === 'missed_ball'
                          ? `Invalid Late Claim · #${result.cardId}`
                          : `Not a Winner · #${result.cardId}`}
                    </div>
                    <div className="text-xs text-[var(--fg-muted)]">
                      {result.isWinner
                        ? `${result.patternName}${
                            lastBallNumber !== null ? ` (completed on last ball ${lastBallNumber})` : ''
                          } — ይህ ካርቴላ አሸንፏል`
                        : result.invalidClaimReason === 'missed_ball'
                          ? `Invalid claim: ${result.patternName || 'line'} completed earlier on ball ${
                              result.winningBallNumber ?? '?'
                            } and does not include the last ball called (${
                              lastBallNumber ?? '?'
                            }).`
                          : `This cartela has not won yet (${result.missingForClosestLine} away from line) — ይህ ካርቴላ አላሸነፈም`}
                    </div>
                  </div>
                </div>
              </div>

              {/* 5x5 Visual verification grid */}
              <div
                className={`mx-auto max-w-sm rounded-2xl p-2 ${
                  result.isWinner ? 'border-2 border-amber-400/80 bg-amber-400/10' : ''
                }`}
              >
                <div className="grid grid-cols-5 gap-1.5 text-center">
                  {BINGO_LETTERS.map((l) => (
                    <div key={l} className="pb-1 text-sm font-extrabold text-[var(--brand)]">
                      {l}
                    </div>
                  ))}
                  {checkedCard.grid.map((row, r) =>
                    row.map((val, c) => {
                      const isFree = r === 2 && c === 2;
                      const isMatched = isFree || calledSet.has(val);
                      const isWin = winCellSet.has(`${r}-${c}`);
                      return (
                        <div
                          key={`${r}-${c}`}
                          className={`font-mono-num flex h-12 items-center justify-center rounded-xl text-base font-bold transition ${
                            isFree
                              ? 'bg-amber-400 text-slate-950'
                              : isWin
                                ? 'bg-emerald-500 text-white ring-2 ring-amber-300 shadow-lg'
                                : isMatched
                                  ? 'bg-emerald-600/80 text-white'
                                  : 'bg-[#16223c] text-white/95 dark:bg-slate-900'
                          }`}
                        >
                          {isFree ? <Star className="h-5 w-5 fill-slate-950" /> : val}
                        </div>
                      );
                    }),
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Footer */}
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2.5 border-t border-[var(--border)] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-xs font-semibold hover:bg-slate-200/50 dark:hover:bg-slate-800 cursor-pointer"
          >
            Continue Game
          </button>
          {(result?.isWinner || chosenWinners.length > 0) && (
            <button
              type="button"
              onClick={() => {
                const finalWinners =
                  effectiveMode === 'split'
                    ? chosenWinners
                    : [
                        result?.isWinner
                          ? result
                          : chosenWinners[0] ?? availableWinners[0],
                      ].filter(Boolean);
                if (finalWinners.length === 0) return;
                const per =
                  finalWinners.length > 1
                    ? Math.floor(winnerPayout / finalWinners.length)
                    : winnerPayout;
                onAcceptWinner(
                  finalWinners,
                  finalWinners.length > 1 ? 'split' : 'single',
                  per,
                );
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white shadow-lg shadow-emerald-900/25 hover:bg-emerald-500 cursor-pointer"
            >
              <CheckCircle2 className="h-4 w-4" />
              {effectiveMode === 'split'
                ? `Split & End Round (${chosenWinners.length} Winners)`
                : 'Good Bingo! End Round'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
