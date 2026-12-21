import React, { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Search, Star, Trophy, X } from 'lucide-react';
import { BINGO_LETTERS } from '../data/constants';
import { Cartela, WinPatternMode, WinnerCheckResult } from '../types/bingo';
import { checkCartelaWinner } from '../utils/cartelaDeck';
import { ConfettiBurst } from './ConfettiBurst';

interface WinnerCheckerModalProps {
  open: boolean;
  activeCards: Cartela[];
  calledNumbers: number[];
  patternMode: WinPatternMode;
  initialCardId?: number | null;
  gameStatusLabel: string;
  onClose: () => void;
  onCheckAnnounce: (result: WinnerCheckResult) => void;
  onAcceptWinner: (result: WinnerCheckResult) => void;
}

export const WinnerCheckerModal: React.FC<WinnerCheckerModalProps> = ({
  open,
  activeCards,
  calledNumbers,
  patternMode,
  initialCardId,
  gameStatusLabel,
  onClose,
  onCheckAnnounce,
  onAcceptWinner,
}) => {
  const [inputId, setInputId] = useState('');
  const [result, setResult] = useState<WinnerCheckResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const calledSet = useMemo(() => new Set(calledNumbers), [calledNumbers]);

  React.useEffect(() => {
    if (open) {
      setError(null);
      if (initialCardId) {
        setInputId(String(initialCardId));
        const card = activeCards.find((c) => c.id === initialCardId);
        if (card) {
          const r = checkCartelaWinner(card, calledSet, patternMode);
          setResult(r);
          onCheckAnnounce(r);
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

  const runCheck = (targetId: number) => {
    setError(null);
    const card = activeCards.find((c) => c.id === targetId);
    if (!card) {
      setResult(null);
      setError(`Cartela #${targetId} is not in this round's active list.`);
      return;
    }
    const r = checkCartelaWinner(card, calledSet, patternMode);
    setInputId(String(targetId));
    setResult(r);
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
      <ConfettiBurst triggerKey={winBurstKey} />
      <div className="relative z-10 flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-[var(--fg)] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border)] px-6 py-4">
          <div>
            <h2 className="text-lg font-extrabold">Winner Checker</h2>
            <p className="text-xs text-[var(--fg-muted)]">
              Active cartelas: <strong className="font-mono-num">{activeCards.length}</strong> · Status:{' '}
              <strong>{gameStatusLabel}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[var(--fg-muted)] hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-6 space-y-5">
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

          {/* Quick-tap active cartela buttons */}
          {activeCards.length <= 24 && (
            <div>
              <div className="mb-1.5 text-[11px] font-semibold text-[var(--fg-muted)]">Quick select</div>
              <div className="flex flex-wrap gap-1.5">
                {activeCards.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => runCheck(c.id)}
                    className={`font-mono-num rounded-lg border px-2.5 py-1 text-xs font-bold transition cursor-pointer ${
                      result?.cardId === c.id
                        ? 'border-amber-500 bg-amber-500 text-slate-950'
                        : 'border-[var(--border)] bg-[var(--surface-raised)] hover:border-amber-500'
                    }`}
                  >
                    #{c.id}
                  </button>
                ))}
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
                      {result.isWinner ? `WINNER · Cartela #${result.cardId}` : `Not a Winner · #${result.cardId}`}
                    </div>
                    <div className="text-xs text-[var(--fg-muted)]">
                      {result.isWinner
                        ? `${result.patternName} — ይህ ካርቴላ አሸንፏል`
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

              {/* Action buttons */}
              <div className="mt-5 flex flex-wrap justify-end gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-sm font-semibold hover:bg-slate-200/50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Continue Game
                </button>
                {result.isWinner && (
                  <button
                    type="button"
                    onClick={() => onAcceptWinner(result)}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-emerald-900/25 hover:bg-emerald-500 cursor-pointer"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Good Bingo! End Round
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
