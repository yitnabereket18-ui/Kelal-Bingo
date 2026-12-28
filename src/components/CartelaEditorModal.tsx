import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Save,
  Shuffle,
  Star,
  X,
} from 'lucide-react';
import { BINGO_LETTERS, LETTER_RANGES } from '../data/constants';
import { Cartela } from '../types/bingo';

interface CartelaEditorModalProps {
  open: boolean;
  deck: Cartela[];
  onClose: () => void;
  onSaveCard: (card: Cartela) => void;
  onNotify: (text: string, tone?: 'success' | 'info' | 'error') => void;
}

function cloneGrid(grid: number[][]): number[][] {
  return grid.map((row) => [...row]);
}

function randomCardGrid(): number[][] {
  const cols = BINGO_LETTERS.map((l) => {
    const [min, max] = LETTER_RANGES[l];
    const pool = Array.from({ length: max - min + 1 }, (_, i) => min + i);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool.slice(0, 5);
  });
  return Array.from({ length: 5 }, (_, r) =>
    Array.from({ length: 5 }, (_, c) => (r === 2 && c === 2 ? 0 : cols[c][r])),
  );
}

export const CartelaEditorModal: React.FC<CartelaEditorModalProps> = ({
  open,
  deck,
  onClose,
  onSaveCard,
  onNotify,
}) => {
  const [cardId, setCardId] = useState(1);
  const [draftGrid, setDraftGrid] = useState<number[][]>(() =>
    deck[0] ? cloneGrid(deck[0].grid) : randomCardGrid(),
  );
  const [dirty, setDirty] = useState(false);

  const loadCardById = (id: number) => {
    const clamped = Math.max(1, Math.min(Math.max(200, deck.length), id));
    const found = deck.find((c) => c.id === clamped);
    setCardId(clamped);
    setDraftGrid(found ? cloneGrid(found.grid) : randomCardGrid());
    setDirty(false);
  };

  React.useEffect(() => {
    if (open) {
      loadCardById(cardId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const cellIssues = useMemo(() => {
    const errors = new Map<string, string>();
    const counts = new Map<number, number>();
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 5; c++) {
        if (r === 2 && c === 2) continue;
        const val = draftGrid[r][c];
        counts.set(val, (counts.get(val) ?? 0) + 1);
      }
    }
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 5; c++) {
        if (r === 2 && c === 2) continue;
        const letter = BINGO_LETTERS[c];
        const [min, max] = LETTER_RANGES[letter];
        const val = draftGrid[r][c];
        if (!Number.isInteger(val) || val < min || val > max) {
          errors.set(`${r}-${c}`, `${letter} must be ${min}–${max}`);
        } else if ((counts.get(val) ?? 0) > 1) {
          errors.set(`${r}-${c}`, `Duplicate ${val}`);
        }
      }
    }
    return errors;
  }, [draftGrid]);

  if (!open) return null;

  const setCell = (r: number, c: number, raw: string) => {
    const num = raw.trim() === '' ? 0 : Number(raw);
    setDraftGrid((prev) => {
      const next = cloneGrid(prev);
      next[r][c] = Number.isFinite(num) ? Math.trunc(num) : 0;
      return next;
    });
    setDirty(true);
  };

  const handleSave = () => {
    if (cellIssues.size > 0) {
      onNotify('Fix highlighted cell errors before saving this card.', 'error');
      return;
    }
    const clean = cloneGrid(draftGrid);
    clean[2][2] = 0;
    onSaveCard({ id: cardId, grid: clean });
    setDirty(false);
    onNotify(`Saved Card #${cardId} to your active deck`, 'success');
  };

  const issueList = Array.from(cellIssues.values());
  const existsInDeck = deck.some((c) => c.id === cardId);

  return (
    <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center overflow-y-auto bg-slate-950/75 p-2 sm:p-4 backdrop-blur-sm">
      <div className="my-auto flex max-h-[94vh] max-h-[94dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-[var(--fg)] shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--border)] px-5 py-3">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold leading-tight">Visual Cartela Editor</h2>
            <p className="text-xs text-[var(--fg-muted)]">
              Type exact numbers from your physical printed cards with instant validation.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[var(--fg-muted)] hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close editor"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3.5">
          {/* Card navigator */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={cardId <= 1}
                onClick={() => loadCardById(cardId - 1)}
                className="rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] p-2 disabled:opacity-35 cursor-pointer"
                aria-label="Previous card"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <label className="flex items-center gap-1.5 text-sm font-bold">
                Card #
                <input
                  type="number"
                  min={1}
                  max={250}
                  value={cardId}
                  onChange={(e) => loadCardById(Number(e.target.value) || 1)}
                  className="font-mono-num w-20 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-2.5 py-1.5 text-center text-sm font-extrabold"
                />
              </label>
              <button
                type="button"
                onClick={() => loadCardById(cardId + 1)}
                className="rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] p-2 cursor-pointer"
                aria-label="Next card"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              {!existsInDeck && (
                <span className="text-xs font-semibold text-amber-600 dark:text-amber-400">New card</span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setDraftGrid(randomCardGrid());
                  setDirty(true);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-2.5 py-1.5 text-xs font-semibold hover:border-amber-500 cursor-pointer"
              >
                <Shuffle className="h-3.5 w-3.5" />
                Fill
              </button>
              <button
                type="button"
                onClick={() => loadCardById(cardId)}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-2.5 py-1.5 text-xs font-semibold hover:border-slate-400 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Revert
              </button>
            </div>
          </div>

          {/* 5x5 Physical Card Editor Grid */}
          <div
            className="mx-auto max-w-[360px] rounded-2xl p-3 sm:p-3.5 shadow-inner"
            style={{ background: 'linear-gradient(160deg, #b91c1c 0%, #dc2626 55%, #7f1d1d 100%)' }}
          >
            <div className="mb-1.5 grid grid-cols-5 gap-1.5 text-center text-white">
              {BINGO_LETTERS.map((letter) => {
                const [min, max] = LETTER_RANGES[letter];
                return (
                  <div key={letter}>
                    <div className="text-lg font-black leading-none">{letter}</div>
                    <div className="font-mono-num mt-0.5 text-[10px] font-semibold text-amber-200">
                      {min}–{max}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-5 gap-1.5">
              {draftGrid.map((row, r) =>
                row.map((val, c) => {
                  const isFree = r === 2 && c === 2;
                  const errMsg = cellIssues.get(`${r}-${c}`);
                  if (isFree) {
                    return (
                      <div
                        key="free"
                        className="flex h-12 sm:h-13 w-full flex-col items-center justify-center rounded-xl bg-amber-300 text-slate-950 shadow-inner"
                      >
                        <Star className="h-5 w-5 fill-slate-950" />
                        <span className="text-[9px] font-black">FREE</span>
                      </div>
                    );
                  }
                  return (
                    <input
                      key={`${r}-${c}`}
                      type="number"
                      value={val === 0 ? '' : val}
                      onChange={(e) => setCell(r, c, e.target.value)}
                      title={errMsg || `${BINGO_LETTERS[c]} column`}
                      className={`font-mono-num h-12 sm:h-13 w-full rounded-xl text-center text-base sm:text-lg font-extrabold focus:outline-none ${
                        errMsg
                          ? 'bg-red-100 text-red-700 ring-2 ring-amber-300'
                          : 'bg-white text-[#16223c] focus:ring-2 focus:ring-amber-300'
                      }`}
                    />
                  );
                }),
              )}
            </div>
            <div className="mt-2.5 flex items-center justify-between text-xs font-extrabold text-amber-300">
              <span>{dirty ? 'Unsaved changes' : 'Ready'}</span>
              <span className="font-mono-num">Card No {cardId}</span>
            </div>
          </div>

          {/* Live validation status */}
          {issueList.length === 0 ? (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              Valid 75-ball cartela — zero duplicates or out-of-range values.
            </div>
          ) : (
            <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-xs text-red-700 dark:text-red-300 space-y-1">
              <div className="flex items-center gap-1.5 font-bold">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {issueList.length} error(s) found on Card #{cardId}:
              </div>
              <div className="text-[11px]">{issueList.slice(0, 4).join(' · ')}</div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-[var(--border)] bg-[var(--surface-raised)] px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-semibold hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            disabled={issueList.length > 0}
            onClick={handleSave}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-bold text-white hover:bg-emerald-500 disabled:opacity-40 cursor-pointer"
          >
            <Save className="h-4 w-4" />
            Save Card #{cardId}
          </button>
        </div>
      </div>
    </div>
  );
};
