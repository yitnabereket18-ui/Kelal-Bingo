import React, { useMemo, useState } from 'react';
import { Ban, Lock, Search, Trash2, X } from 'lucide-react';
import { BLOCKED_CARTELA_IDS, getBlockedCardReason, isCardBlocked } from '../utils/cartelaDeck';

interface CartelaPickerModalProps {
  open: boolean;
  unlockedIds: number[];
  initialSelected: number[];
  totalDeckSize: number;
  onClose: () => void;
  onConfirm: (selected: number[]) => void;
}

export const CartelaPickerModal: React.FC<CartelaPickerModalProps> = ({
  open,
  unlockedIds,
  initialSelected,
  totalDeckSize,
  onClose,
  onConfirm,
}) => {
  const [selected, setSelected] = useState<Set<number>>(
    () => new Set(initialSelected.filter((id) => !isCardBlocked(id))),
  );
  const [search, setSearch] = useState('');

  React.useEffect(() => {
    if (open) {
      setSelected(new Set(initialSelected.filter((id) => !isCardBlocked(id))));
      setSearch('');
    }
  }, [open, initialSelected]);

  const unlockedSet = useMemo(() => {
    const all = Array.from({ length: totalDeckSize }, (_, i) => i + 1);
    return new Set([...all, ...unlockedIds]);
  }, [unlockedIds, totalDeckSize]);

  const filteredIds = useMemo(() => {
    const q = search.trim();
    const all = Array.from({ length: totalDeckSize }, (_, i) => i + 1);
    if (!q) return all;
    return all.filter((id) => String(id).includes(q));
  }, [search, totalDeckSize]);

  if (!open) return null;

  const toggle = (id: number) => {
    if (!unlockedSet.has(id) || isCardBlocked(id)) return;
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectRange = (count: number) => {
    const next = new Set(selected);
    for (let id = 1; id <= count && id <= totalDeckSize; id++) {
      if (unlockedSet.has(id) && !isCardBlocked(id)) next.add(id);
    }
    setSelected(next);
  };

  const selectedSorted = Array.from(selected)
    .filter((id) => !isCardBlocked(id))
    .sort((a, b) => a - b);

  return (
    <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center overflow-y-auto bg-slate-950/65 p-3 sm:p-5 backdrop-blur-sm">
      <div className="my-auto flex max-h-[92vh] max-h-[92dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-[var(--fg)] shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] px-5 py-4">
          <div>
            <h2 className="text-lg font-extrabold">Pick Cartelas</h2>
            <p className="text-xs text-[var(--fg-muted)]">
              <span className="font-mono-num font-semibold">{unlockedSet.size}</span> of{' '}
              <span className="font-mono-num">{totalDeckSize}</span> unlocked ·{' '}
              <span className="font-mono-num font-semibold text-[var(--brand)]">{selectedSorted.length}</span> selected
              {BLOCKED_CARTELA_IDS.length > 0 && (
                <>
                  {' · '}
                  <span className="text-red-600 dark:text-red-400">
                    Blocked until reprinted: {BLOCKED_CARTELA_IDS.map((id) => `#${id}`).join(', ')}
                  </span>
                </>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-[var(--fg-muted)] hover:bg-slate-200/50 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Toolbar */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--surface-raised)] px-5 py-3">
          <div className="relative flex-1 min-w-[180px] max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--fg-muted)]" />
            <input
              type="text"
              inputMode="numeric"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Find cartela #..."
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] py-2 pl-9 pr-3 text-sm focus:border-[var(--brand)] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {[10, 20, 50, 100].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => selectRange(n)}
                className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-200/50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
              >
                + 1–{n}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setSelected(new Set())}
              className="inline-flex items-center gap-1 rounded-lg border border-red-500/30 px-2.5 py-1.5 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-500/10 cursor-pointer whitespace-nowrap"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear All
            </button>
          </div>
        </div>

        {/* Selected Preview Strip */}
        {selectedSorted.length > 0 && (
          <div className="border-b border-[var(--border)] px-5 py-2 text-xs text-[var(--fg-muted)] truncate">
            Selected:{' '}
            <span className="font-mono-num font-semibold text-[var(--fg)]">
              {selectedSorted.slice(0, 30).join(', ')}
              {selectedSorted.length > 30 ? ` … (+${selectedSorted.length - 30} more)` : ''}
            </span>
          </div>
        )}

        {/* Grid */}
        <div className="flex-1 overflow-y-auto p-5">
          <div className="grid grid-cols-5 gap-2 sm:grid-cols-8 md:grid-cols-10">
            {filteredIds.map((id) => {
              const isUnlocked = unlockedSet.has(id);
              const isBlocked = isCardBlocked(id);
              const blockedReason = isBlocked ? getBlockedCardReason(id) : null;
              const isSelected = selected.has(id) && !isBlocked;
              const disabled = !isUnlocked || isBlocked;
              return (
                <button
                  key={id}
                  type="button"
                  disabled={disabled}
                  title={
                    isBlocked
                      ? blockedReason ?? `Cartela #${id} is blocked until reprinted`
                      : !isUnlocked
                        ? `Cartela #${id} is locked`
                        : undefined
                  }
                  onClick={() => toggle(id)}
                  className={`font-mono-num relative flex h-12 flex-col items-center justify-center rounded-xl border text-sm font-bold transition ${
                    isBlocked
                      ? 'border-red-500/50 bg-red-500/10 text-red-700 dark:text-red-300 cursor-not-allowed opacity-85'
                      : !isUnlocked
                        ? 'border-dashed border-[var(--border)] bg-slate-200/35 text-[var(--fg-muted)] opacity-50 cursor-not-allowed dark:bg-slate-800/40'
                        : isSelected
                          ? 'border-red-600 bg-red-600 text-white shadow-md shadow-red-900/20 scale-[1.03] cursor-pointer'
                          : 'border-[var(--border)] bg-[var(--surface-raised)] text-[var(--fg)] hover:border-amber-500 hover:bg-amber-500/10 cursor-pointer'
                  }`}
                >
                  {isBlocked ? (
                    <>
                      <span className="inline-flex items-center gap-0.5 text-[11px] leading-none">
                        <Ban className="h-3 w-3 shrink-0" />
                        {id}
                      </span>
                      <span className="text-[9px] font-extrabold uppercase tracking-tight leading-none mt-0.5">
                        Blocked
                      </span>
                    </>
                  ) : isUnlocked ? (
                    id
                  ) : (
                    <span className="inline-flex items-center gap-0.5 text-[11px]">
                      <Lock className="h-3 w-3" />
                      {id}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          {unlockedSet.size < totalDeckSize && (
            <p className="mt-4 text-center text-xs text-[var(--fg-muted)]">
              Locked cartelas can be unlocked anytime by uploading a single-use <strong className="font-mono-num">.kmtf</strong> package in Settings.
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-end gap-3 border-t border-[var(--border)] bg-[var(--surface-raised)] px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[var(--border)] px-4 py-2 text-sm font-semibold hover:bg-slate-200/50 dark:hover:bg-slate-800 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onConfirm(selectedSorted)}
            className="rounded-lg bg-[var(--brand)] px-5 py-2 text-sm font-bold text-white shadow-sm hover:bg-[var(--brand-hover)] cursor-pointer whitespace-nowrap"
          >
            Done ({selectedSorted.length})
          </button>
        </div>
      </div>
    </div>
  );
};
