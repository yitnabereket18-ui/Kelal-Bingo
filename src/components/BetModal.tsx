import React, { useState } from 'react';
import { ArrowLeft, Coins, Play, X } from 'lucide-react';
import { PATTERN_OPTIONS, QUICK_BET_AMOUNTS } from '../data/constants';
import { WinPatternMode } from '../types/bingo';

interface BetModalProps {
  open: boolean;
  playerCount: number;
  currentBalance: number;
  deductionPercent: number;
  defaultPatternMode: WinPatternMode;
  onClose: () => void;
  onConfirmStart: (stakePerCard: number, patternMode: WinPatternMode) => void;
}

export const BetModal: React.FC<BetModalProps> = ({
  open,
  playerCount,
  currentBalance,
  deductionPercent,
  defaultPatternMode,
  onClose,
  onConfirmStart,
}) => {
  const [step, setStep] = useState<'bet' | 'confirm'>('bet');
  const [stake, setStake] = useState<number>(30);
  const [patternMode, setPatternMode] = useState<WinPatternMode>(defaultPatternMode);

  React.useEffect(() => {
    if (open) {
      setStep('bet');
      setPatternMode(defaultPatternMode);
    }
  }, [open, defaultPatternMode]);

  if (!open) return null;

  const safeStake = Math.max(0, Math.round(stake));
  const totalPot = safeStake * playerCount;
  const deductionCoins = Math.round((totalPot * deductionPercent) / 100);
  const winnerPayout = Math.max(0, totalPot - deductionCoins);
  const balanceAfter = currentBalance - deductionCoins;
  const insufficient = deductionCoins > currentBalance;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-[var(--fg)] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border)] px-6 py-4">
          <div className="flex items-center gap-2.5">
            {step === 'confirm' && (
              <button
                type="button"
                onClick={() => setStep('bet')}
                className="rounded-lg p-1.5 hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Back"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            )}
            <h2 className="text-lg font-extrabold">
              {step === 'bet' ? 'Set Bet Amount' : 'Confirm Round'}
            </h2>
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

        {step === 'bet' ? (
          <div className="space-y-5 p-6">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[var(--fg-muted)]">
                Bet amount per cartela (ETB)
              </label>
              <div className="relative">
                <Coins className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-amber-500" />
                <input
                  type="number"
                  min={1}
                  value={stake || ''}
                  onChange={(e) => setStake(Number(e.target.value) || 0)}
                  className="font-mono-num w-full rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] py-2.5 pl-10 pr-14 text-lg font-bold focus:border-[var(--brand)] focus:outline-none"
                />
                <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-[var(--fg-muted)]">
                  ETB
                </span>
              </div>
            </div>

            {/* Quick amount buttons */}
            <div className="grid grid-cols-4 gap-2">
              {QUICK_BET_AMOUNTS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setStake(amt)}
                  className={`font-mono-num rounded-lg border py-2 text-xs font-bold transition cursor-pointer ${
                    safeStake === amt
                      ? 'border-[var(--brand)] bg-[var(--brand)] text-white'
                      : 'border-[var(--border)] bg-[var(--surface-raised)] hover:border-amber-500'
                  }`}
                >
                  {amt} ETB
                </button>
              ))}
            </div>

            {/* Win pattern */}
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[var(--fg-muted)]">
                Winning pattern for this round
              </label>
              <div className="grid grid-cols-3 gap-2">
                {PATTERN_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPatternMode(opt.id)}
                    className={`rounded-xl border px-2.5 py-2.5 text-left transition cursor-pointer ${
                      patternMode === opt.id
                        ? 'border-amber-500 bg-amber-500/12 text-[var(--fg)]'
                        : 'border-[var(--border)] bg-[var(--surface-raised)] text-[var(--fg-muted)] hover:border-slate-400'
                    }`}
                  >
                    <div className="text-xs font-bold leading-tight">{opt.label}</div>
                    <div className="mt-0.5 text-[10px] opacity-80">{opt.amharic}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Live payout preview */}
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-4">
              <div className="flex items-center justify-between text-sm">
                <span className="text-[var(--fg-muted)]">Winner payout (ደራሽ)</span>
                <span className="font-mono-num text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
                  {winnerPayout.toLocaleString()} ብር
                </span>
              </div>
              <div className="mt-2.5 flex items-center justify-between text-xs text-[var(--fg-muted)]">
                <span>
                  Total pot: <strong className="font-mono-num text-[var(--fg)]">{totalPot.toLocaleString()} ETB</strong>
                </span>
                <span>
                  House fee ({deductionPercent}%):{' '}
                  <strong className="font-mono-num text-[var(--fg)]">{deductionCoins.toLocaleString()} ETB</strong>
                </span>
              </div>
            </div>

            <button
              type="button"
              disabled={safeStake <= 0}
              onClick={() => setStep('confirm')}
              className="w-full rounded-xl bg-[var(--brand)] py-3 text-sm font-bold text-white transition hover:bg-[var(--brand-hover)] disabled:opacity-40 cursor-pointer"
            >
              Continue
            </button>
          </div>
        ) : (
          <div className="space-y-4 p-6">
            <div className="space-y-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-4 text-sm">
              <div className="flex justify-between">
                <span className="text-[var(--fg-muted)]">Bet per cartela</span>
                <span className="font-mono-num font-bold">{safeStake.toLocaleString()} ETB</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--fg-muted)]">Selected cartelas</span>
                <span className="font-mono-num font-bold">{playerCount}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--fg-muted)]">Total pot</span>
                <span className="font-mono-num font-bold">{totalPot.toLocaleString()} ETB</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--fg-muted)]">House deduction ({deductionPercent}%)</span>
                <span className="font-mono-num font-bold text-red-600 dark:text-red-400">
                  -{deductionCoins.toLocaleString()} ETB
                </span>
              </div>
              <div className="flex justify-between border-t border-[var(--border)] pt-2.5">
                <span className="font-bold">Winner payout (ደራሽ)</span>
                <span className="font-mono-num text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
                  {winnerPayout.toLocaleString()} ብር
                </span>
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-[var(--border)] p-4 text-sm">
              <div className="flex justify-between">
                <span className="text-[var(--fg-muted)]">Current coin balance</span>
                <span className="font-mono-num font-bold">{currentBalance.toLocaleString()} ብር</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--fg-muted)]">Coins to deduct</span>
                <span className="font-mono-num font-bold text-amber-600 dark:text-amber-400">
                  -{deductionCoins.toLocaleString()} ብር
                </span>
              </div>
              <div className="flex justify-between border-t border-[var(--border)] pt-2">
                <span className="font-semibold">Balance after start</span>
                <span
                  className={`font-mono-num font-extrabold ${
                    insufficient ? 'text-red-600 dark:text-red-400' : 'text-[var(--fg)]'
                  }`}
                >
                  {balanceAfter.toLocaleString()} ብር
                </span>
              </div>
            </div>

            {insufficient && (
              <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-3.5 py-2 text-xs font-semibold text-red-600 dark:text-red-300">
                Insufficient coin balance for house deduction. Recharge via code or .bmn file in Settings.
              </p>
            )}

            <button
              type="button"
              disabled={insufficient}
              onClick={() => onConfirmStart(safeStake, patternMode)}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white shadow-lg shadow-emerald-900/25 transition hover:bg-emerald-500 disabled:opacity-40 cursor-pointer"
            >
              <Play className="h-4 w-4 fill-current" />
              Confirm &amp; Start Game
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
