import React, { useMemo, useState } from 'react';
import { Star, Trophy, X } from 'lucide-react';
import { BINGO_LETTERS } from '../data/constants';
import { Cartela, WinPatternMode } from '../types/bingo';
import { checkCartelaWinner } from '../utils/cartelaDeck';

interface CartelaViewerModalProps {
  open: boolean;
  cards: Cartela[];
  calledNumbers: number[];
  patternMode: WinPatternMode;
  onClose: () => void;
  onCheckCard?: (cardId: number) => void;
}

export const CartelaViewerModal: React.FC<CartelaViewerModalProps> = ({
  open,
  cards,
  calledNumbers,
  patternMode,
  onClose,
  onCheckCard,
}) => {
  const [filter, setFilter] = useState<'all' | 'closest'>('all');
  const [search, setSearch] = useState('');

  const calledSet = useMemo(() => new Set(calledNumbers), [calledNumbers]);

  const evaluated = useMemo(() => {
    return cards.map((card) => ({
      card,
      result: checkCartelaWinner(card, calledSet, patternMode),
    }));
  }, [cards, calledSet, patternMode]);

  const visible = useMemo(() => {
    let list = evaluated;
    if (search.trim()) {
      list = list.filter((x) => String(x.card.id).includes(search.trim()));
    }
    if (filter === 'closest') {
      list = [...list].sort((a, b) => a.result.missingForClosestLine - b.result.missingForClosestLine);
    }
    return list;
  }, [evaluated, filter, search]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center overflow-y-auto bg-slate-950/70 p-3 sm:p-5 backdrop-blur-sm">
      <div className="my-auto flex max-h-[92vh] max-h-[92dvh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-[var(--fg)] shadow-2xl">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] px-5 py-4">
          <div>
            <h2 className="text-lg font-extrabold">Selected Cartelas ({cards.length})</h2>
            <p className="text-xs text-[var(--fg-muted)]">
              Called: <strong className="font-mono-num">{calledNumbers.length} / 75</strong> · Unseen:{' '}
              <strong className="font-mono-num">{75 - calledNumbers.length}</strong>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              inputMode="numeric"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Card #..."
              className="w-24 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-2.5 py-1.5 text-xs focus:border-[var(--brand)] focus:outline-none"
            />
            <div className="flex rounded-lg bg-slate-200/70 p-0.5 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setFilter('all')}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                  filter === 'all' ? 'bg-[var(--surface)] text-[var(--fg)] shadow-sm' : 'text-[var(--fg-muted)]'
                }`}
              >
                Order
              </button>
              <button
                type="button"
                onClick={() => setFilter('closest')}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                  filter === 'closest' ? 'bg-[var(--surface)] text-[var(--fg)] shadow-sm' : 'text-[var(--fg-muted)]'
                }`}
              >
                Closest
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-[var(--fg-muted)] hover:bg-slate-200/50 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Close"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {visible.length === 0 ? (
            <p className="py-12 text-center text-sm text-[var(--fg-muted)]">No matching cartelas.</p>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {visible.map(({ card, result }) => {
                const winCellSet = new Set(result.winningCells.map(([r, c]) => `${r}-${c}`));
                return (
                  <div
                    key={card.id}
                    className={`rounded-xl border-2 p-3.5 transition ${
                      result.isWinner
                        ? 'animate-win-gold border-amber-400 bg-emerald-500/12'
                        : 'border-[var(--border)] bg-[var(--surface-raised)]'
                    }`}
                  >
                    <div className="mb-2.5 flex items-center justify-between gap-2">
                      <span className="font-mono-num text-sm font-extrabold">Cartela #{card.id}</span>
                      {result.isWinner ? (
                        <button
                          type="button"
                          onClick={() => onCheckCard?.(card.id)}
                          className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2 py-0.5 text-[11px] font-bold text-white cursor-pointer"
                        >
                          <Trophy className="h-3 w-3" />
                          WINNER
                        </button>
                      ) : calledNumbers.length > 0 ? (
                        <span className="text-[11px] font-medium text-[var(--fg-muted)]">
                          {result.missingForClosestLine === 1
                            ? '1 away from line'
                            : `${result.matchedCount} matched`}
                        </span>
                      ) : null}
                    </div>

                    <div className="grid grid-cols-5 gap-1 text-center">
                      {BINGO_LETTERS.map((l) => (
                        <div key={l} className="pb-1 text-xs font-extrabold text-[var(--brand)]">
                          {l}
                        </div>
                      ))}
                      {card.grid.map((row, r) =>
                        row.map((val, c) => {
                          const isFree = r === 2 && c === 2;
                          const isMatched = isFree || calledSet.has(val);
                          const isWinCell = winCellSet.has(`${r}-${c}`);
                          return (
                            <div
                              key={`${r}-${c}`}
                              className={`font-mono-num flex h-10 items-center justify-center rounded-lg text-sm font-bold ${
                                isFree
                                  ? 'bg-amber-400 text-slate-950'
                                  : isWinCell
                                    ? 'bg-emerald-600 text-white ring-2 ring-amber-300'
                                    : isMatched
                                      ? 'bg-emerald-600/85 text-white'
                                      : 'bg-[#16223c] text-white/95 dark:bg-slate-900'
                              }`}
                            >
                              {isFree ? <Star className="h-4 w-4 fill-slate-950" /> : val}
                            </div>
                          );
                        }),
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center justify-end border-t border-[var(--border)] bg-[var(--surface-raised)] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[var(--fg)] px-4 py-2 text-sm font-semibold text-[var(--bg)] cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
