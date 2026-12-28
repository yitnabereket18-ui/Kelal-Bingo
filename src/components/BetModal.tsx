import React, { useState } from 'react';
import { ArrowLeft, Check, Coins, LayoutGrid, Play, X } from 'lucide-react';
import { PATTERN_OPTIONS, QUICK_BET_AMOUNTS } from '../data/constants';
import { DerashRoundingMode, WinPatternMode } from '../types/bingo';
import { calculateRoundEconomics, formatPercentDecimal } from '../utils/gameRules';
import { AppLang, getTranslations } from '../utils/i18n';

interface BetModalProps {
  open: boolean;
  playerCount: number;
  currentBalance: number;
  deductionPercent: number;
  derashRounding?: DerashRoundingMode;
  defaultPatternMode: WinPatternMode;
  language?: AppLang;
  ledgerErrorMessage?: string | null;
  canRepairLedgerKey?: boolean;
  repairingLedger?: boolean;
  onRepairLedgerKey?: () => void;
  onOpenPicker?: () => void;
  onClose: () => void;
  onConfirmStart: (stakePerCard: number, patternMode: WinPatternMode) => void;
}

type StartStep = 'cards' | 'bet' | 'confirm';

export const BetModal: React.FC<BetModalProps> = ({
  open,
  playerCount,
  currentBalance,
  deductionPercent,
  derashRounding = 'nearest_10',
  defaultPatternMode,
  language = 'en',
  ledgerErrorMessage = null,
  canRepairLedgerKey = false,
  repairingLedger = false,
  onRepairLedgerKey,
  onOpenPicker,
  onClose,
  onConfirmStart,
}) => {
  const t = getTranslations(language);
  const [step, setStep] = useState<StartStep>('cards');
  const [stake, setStake] = useState<number>(20);
  const [patternMode, setPatternMode] = useState<WinPatternMode>(defaultPatternMode);

  React.useEffect(() => {
    if (open) {
      setStep('cards');
      setPatternMode(defaultPatternMode);
    }
  }, [open, defaultPatternMode]);

  if (!open) return null;

  const safeStake = Math.max(0, Math.round(stake));
  const econ = calculateRoundEconomics(safeStake, playerCount, deductionPercent, derashRounding);
  const totalPot = econ.totalPot;
  const deductionCoins = econ.houseIncome;
  const winnerPayout = econ.winnerPayout;
  const balanceAfter = currentBalance - totalPot;
  const insufficient = totalPot > currentBalance;
  const pctDecimal = formatPercentDecimal(deductionPercent);

  const steps: { id: StartStep; label: string }[] = [
    { id: 'cards', label: t.step1Short },
    { id: 'bet', label: t.step2Short },
    { id: 'confirm', label: t.step3Short },
  ];
  const currentIdx = steps.findIndex((s) => s.id === step);

  const stepTitle =
    step === 'cards' ? t.step1Title : step === 'bet' ? t.step2Title : t.step3Title;

  const goBack = () => {
    if (step === 'confirm') setStep('bet');
    else if (step === 'bet') setStep('cards');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center overflow-y-auto bg-slate-950/65 p-3 sm:p-4 backdrop-blur-sm">
      <div className="my-auto flex max-h-[92vh] max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-[var(--fg)] shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--border)] px-5 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            {step !== 'cards' && (
              <button
                type="button"
                onClick={goBack}
                className="inline-flex min-h-[42px] min-w-[42px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
                aria-label={t.backLabel}
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
            )}
            <h2 className="text-lg font-extrabold">{stepTitle}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[42px] min-w-[42px] items-center justify-center rounded-xl text-[var(--fg-muted)] hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 3-Step Indicator */}
        <div className="grid shrink-0 grid-cols-3 gap-2 border-b border-[var(--border)] bg-[var(--surface-raised)] px-5 py-2.5 sm:px-6">
          {steps.map((s, idx) => {
            const done = idx < currentIdx;
            const active = idx === currentIdx;
            return (
              <button
                key={s.id}
                type="button"
                disabled={idx > 0 && playerCount === 0}
                onClick={() => {
                  if (idx === 0 || (idx === 1 && playerCount > 0) || (idx === 2 && playerCount > 0 && safeStake > 0)) {
                    setStep(s.id);
                  }
                }}
                className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-2 text-sm font-bold transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                  active
                    ? 'border-[var(--brand)] bg-[var(--brand)] text-white shadow-sm'
                    : done
                      ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--fg-muted)]'
                }`}
              >
                {done && <Check className="h-4 w-4 shrink-0" />}
                <span className="truncate">{s.label}</span>
              </button>
            );
          })}
        </div>

        {step === 'cards' && (
          <div className="flex flex-1 flex-col overflow-hidden">
            <div className="flex-1 space-y-5 overflow-y-auto p-5 sm:p-6">
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-raised)] p-5 text-center">
                <div className="text-sm font-semibold text-[var(--fg-muted)]">{t.selectedCartelas}</div>
                <div className="font-mono-num mt-1 text-5xl font-extrabold text-[var(--fg)]">
                  {playerCount}
                </div>
                {onOpenPicker && (
                  <button
                    type="button"
                    onClick={onOpenPicker}
                    className="mt-4 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border-2 border-[var(--brand)] bg-[var(--surface)] px-5 text-sm font-bold text-[var(--brand)] transition hover:bg-[var(--brand)] hover:text-white cursor-pointer"
                  >
                    <LayoutGrid className="h-5 w-5" />
                    {t.pickOrChangeCartelas}
                  </button>
                )}
              </div>

              {playerCount > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-[var(--fg-muted)]">
                      Quick Preset Stake
                    </span>
                    <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
                      One tap → confirm
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                    {[10, 20, 30, 50, 100].map((amt) => (
                      <button
                        key={`fast-${amt}`}
                        type="button"
                        onClick={() => {
                          setStake(amt);
                          setStep('confirm');
                        }}
                        className={`font-mono-num min-h-[46px] rounded-xl border text-sm font-extrabold transition cursor-pointer ${
                          safeStake === amt
                            ? 'border-amber-500 bg-amber-500 text-slate-950 shadow-sm'
                            : 'border-[var(--border)] bg-[var(--surface-raised)] hover:border-amber-500 hover:bg-amber-500/10'
                        }`}
                      >
                        {amt} ETB
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {playerCount === 0 && (
                <p className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm font-semibold text-amber-800 dark:text-amber-300">
                  {t.needAtLeastOneCard}
                </p>
              )}
            </div>

            <div className="shrink-0 border-t border-[var(--border)] bg-[var(--surface)] px-5 py-3.5 sm:px-6">
              <button
                type="button"
                disabled={playerCount <= 0}
                onClick={() => setStep('bet')}
                className="min-h-[48px] w-full rounded-xl bg-[var(--brand)] py-3 text-sm font-bold text-white transition hover:bg-[var(--brand-hover)] disabled:opacity-40 cursor-pointer"
              >
                {t.continueLabel}
              </button>
            </div>
          </div>
        )}

        {step === 'bet' && (
          <div className="flex flex-1 flex-col overflow-hidden">
            <div className="flex-1 space-y-4 overflow-y-auto p-5 sm:p-6">
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-[var(--fg-muted)]">
                {t.betPerCartela}
              </label>
              <div className="relative">
                <Coins className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-amber-500" />
                <input
                  type="number"
                  min={1}
                  value={stake || ''}
                  onChange={(e) => setStake(Number(e.target.value) || 0)}
                  className="font-mono-num min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] py-2.5 pl-11 pr-14 text-lg font-bold focus:border-[var(--brand)] focus:outline-none"
                />
                <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm font-bold text-[var(--fg-muted)]">
                  ETB
                </span>
              </div>
            </div>

            {/* Quick-action Preset Buttons + Fine-grained Custom Slider side-by-side */}
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-raised)] p-4 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--fg-muted)]">
                  Quick Stake Presets
                </span>
                <span className="font-mono-num text-sm font-extrabold text-amber-600 dark:text-amber-400">
                  {safeStake.toLocaleString()} ETB / card
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {Array.from(new Set([10, 20, 30, 50, 100, 200, ...QUICK_BET_AMOUNTS]))
                  .sort((a, b) => a - b)
                  .slice(0, 6)
                  .map((amt) => (
                    <button
                      key={`preset-${amt}`}
                      type="button"
                      onClick={() => setStake(amt)}
                      className={`font-mono-num min-h-[46px] rounded-xl border text-sm font-extrabold transition cursor-pointer ${
                        safeStake === amt
                          ? 'border-amber-500 bg-amber-500 text-slate-950 shadow-md'
                          : 'border-[var(--border)] bg-[var(--surface)] text-[var(--fg)] hover:border-amber-500 hover:bg-amber-500/10'
                      }`}
                    >
                      {amt}
                      <span className="ml-0.5 text-[10px] font-bold opacity-80">Br</span>
                    </button>
                  ))}
              </div>

              <div className="border-t border-[var(--border)] pt-3 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-bold text-[var(--fg-muted)]">
                  <span>Custom Slider</span>
                  <span className="font-mono-num">
                    {Math.min(500, Math.max(10, safeStake || 10)).toLocaleString()} ETB
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={500}
                  step={5}
                  value={Math.min(500, Math.max(10, safeStake || 10))}
                  onChange={(e) => setStake(Number(e.target.value))}
                  aria-label="Stake per cartela slider"
                  className="h-3 w-full cursor-pointer appearance-none rounded-lg bg-slate-300 accent-[var(--brand)] dark:bg-slate-700"
                />
                <div className="flex justify-between font-mono-num text-[11px] font-semibold text-[var(--fg-muted)]">
                  <span>10 ETB</span>
                  <span>100</span>
                  <span>250</span>
                  <span>500 ETB</span>
                </div>
              </div>
            </div>

            {/* Win pattern */}
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-[var(--fg-muted)]">
                {t.winPattern}
              </label>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {PATTERN_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPatternMode(opt.id)}
                    className={`min-h-[52px] rounded-xl border px-2.5 py-2 text-left transition cursor-pointer ${
                      patternMode === opt.id
                        ? 'border-amber-500 bg-amber-500/12 text-[var(--fg)]'
                        : 'border-[var(--border)] bg-[var(--surface-raised)] text-[var(--fg-muted)] hover:border-slate-400'
                    }`}
                  >
                    <div className="text-xs font-extrabold leading-tight">{opt.label}</div>
                    <div className="mt-0.5 text-[11px] opacity-80 leading-tight">{opt.amharic}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Live pot, fee, prize preview */}
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-4">
              <div className="flex items-center justify-between text-sm">
                <span className="font-semibold text-[var(--fg-muted)]">{t.winnerPrize}</span>
                <span className="font-mono-num text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
                  {winnerPayout.toLocaleString()} ብር
                </span>
              </div>
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-sm text-[var(--fg-muted)]">
                <span>
                  {t.totalPot}:{' '}
                  <strong className="font-mono-num text-[var(--fg)]">
                    {totalPot.toLocaleString()} ETB
                  </strong>
                </span>
                <span>
                  {t.houseFee} ({pctDecimal} / {deductionPercent}%):{' '}
                  <strong className="font-mono-num text-[var(--fg)]">
                    {deductionCoins.toLocaleString()} ETB
                  </strong>
                </span>
              </div>
              {derashRounding === 'nearest_10' && (
                <div className="mt-1.5 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                  Derash rounded to nearest 10 ETB (change in Settings)
                </div>
              )}
            </div>

            </div>

            <div className="flex shrink-0 gap-2 border-t border-[var(--border)] bg-[var(--surface)] px-5 py-3.5 sm:px-6">
              <button
                type="button"
                onClick={goBack}
                className="min-h-[48px] rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-5 text-sm font-bold cursor-pointer"
              >
                {t.backLabel}
              </button>
              <button
                type="button"
                disabled={safeStake <= 0 || playerCount <= 0}
                onClick={() => setStep('confirm')}
                className="min-h-[48px] flex-1 rounded-xl bg-[var(--brand)] py-3 text-sm font-bold text-white transition hover:bg-[var(--brand-hover)] disabled:opacity-40 cursor-pointer"
              >
                {t.continueLabel}
              </button>
            </div>
          </div>
        )}

        {step === 'confirm' && (
          <div className="flex flex-1 flex-col overflow-hidden">
            <div className="flex-1 space-y-4 overflow-y-auto p-5 sm:p-6">
              <div className="space-y-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-4 text-sm">
                <div className="flex justify-between">
                  <span className="text-[var(--fg-muted)]">{t.betPerCartela}</span>
                  <span className="font-mono-num font-bold">{safeStake.toLocaleString()} ETB</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--fg-muted)]">{t.selectedCartelas}</span>
                  <span className="font-mono-num font-bold">{playerCount}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--fg-muted)]">{t.totalPot}</span>
                  <span className="font-mono-num font-bold">{totalPot.toLocaleString()} ETB</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--fg-muted)]">
                    {t.houseFee} ({pctDecimal} / {deductionPercent}%)
                  </span>
                  <span className="font-mono-num font-bold text-amber-600 dark:text-amber-400">
                    {deductionCoins.toLocaleString()} ETB
                  </span>
                </div>
                <div className="flex justify-between border-t border-[var(--border)] pt-2.5">
                  <span className="font-bold">{t.winnerPrize}</span>
                  <span className="font-mono-num text-xl font-extrabold text-emerald-600 dark:text-emerald-400">
                    {winnerPayout.toLocaleString()} ብር
                  </span>
                </div>
              </div>

              <div className="space-y-2 rounded-xl border border-[var(--border)] p-4 text-sm">
                <div className="flex justify-between">
                  <span className="text-[var(--fg-muted)]">{t.currentBalance}</span>
                  <span className="font-mono-num font-bold">{currentBalance.toLocaleString()} ብር</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--fg-muted)]">{t.totalBetDeducted}</span>
                  <span className="font-mono-num font-bold text-red-600 dark:text-red-400">
                    -{totalPot.toLocaleString()} ብር
                  </span>
                </div>
                <div className="flex justify-between border-t border-[var(--border)] pt-2">
                  <span className="font-semibold">{t.balanceAfter}</span>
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
                <p className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm font-semibold text-red-600 dark:text-red-300">
                  {t.insufficientBalance}
                </p>
              )}

              {ledgerErrorMessage && (
                <div className="space-y-2.5 rounded-xl border border-red-500/50 bg-red-600/15 px-4 py-3 text-xs font-semibold text-red-200">
                  <div>{ledgerErrorMessage}</div>
                  {canRepairLedgerKey && onRepairLedgerKey && (
                    <button
                      type="button"
                      disabled={repairingLedger}
                      onClick={onRepairLedgerKey}
                      className="inline-flex min-h-[38px] items-center justify-center rounded-lg bg-emerald-500 px-4 py-1.5 text-xs font-extrabold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-55 cursor-pointer"
                    >
                      {repairingLedger ? 'Verifying & Repairing...' : 'Repair Device Key Now'}
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="flex shrink-0 gap-2 border-t border-[var(--border)] bg-[var(--surface)] px-5 py-3.5 sm:px-6">
              <button
                type="button"
                onClick={goBack}
                className="min-h-[48px] rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-5 text-sm font-bold cursor-pointer"
              >
                {t.backLabel}
              </button>
              <button
                type="button"
                disabled={insufficient || playerCount <= 0 || safeStake <= 0}
                onClick={() => onConfirmStart(safeStake, patternMode)}
                className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white shadow-lg shadow-emerald-900/25 transition hover:bg-emerald-500 disabled:opacity-40 cursor-pointer"
              >
                <Play className="h-5 w-5 fill-current" />
                {t.confirmStart}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
