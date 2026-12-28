import React, { useMemo, useState } from 'react';
import { AlertCircle, ArrowLeft, CheckCircle2, Search, Star, Trophy, Users, X } from 'lucide-react';
import { BINGO_LETTERS } from '../data/constants';
import { Cartela, WinPatternMode, WinnerCheckResult } from '../types/bingo';
import { checkCartelaWinnerWithClaimInfo, calculateWinnerPayouts } from '../utils/gameRules';
import { getBlockedCardReason, isCardBlocked } from '../utils/cartelaDeck';
import { AppLang, getTranslations } from '../utils/i18n';
import { ConfettiBurst } from './ConfettiBurst';

const CSS_CONFETTI_PIECES = Array.from({ length: 32 }, (_, idx) => {
  const colors = ['#f59e0b', '#fbbf24', '#10b981', '#34d399', '#ef4444', '#38bdf8', '#f472b6', '#ffffff'];
  const shapes: Array<'ribbon' | 'square' | 'dot'> = ['ribbon', 'square', 'dot'];
  const shape = shapes[idx % shapes.length];
  const left = 4 + ((idx * 29) % 92);
  const dx = ((idx % 2 === 0 ? 1 : -1) * (16 + ((idx * 17) % 58)));
  const dy = 260 + ((idx * 31) % 240);
  const rot = (idx % 2 === 0 ? 1 : -1) * (360 + ((idx * 47) % 420));
  const dur = 1.9 + ((idx * 13) % 11) * 0.14;
  const delay = (idx * 65) % 950;
  return {
    id: idx,
    color: colors[idx % colors.length],
    shape,
    left: `${left}%`,
    dx: `${dx}px`,
    dy: `${dy}px`,
    rot: `${rot}deg`,
    dur: `${dur.toFixed(2)}s`,
    delay: `${delay}ms`,
  };
});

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
  language?: AppLang;
  onClose: () => void;
  onCheckAnnounce: (result: WinnerCheckResult) => void;
  onAcceptedAnnounce?: (primaryCardId: number) => void;
  onAcceptWinner: (
    winners: WinnerCheckResult[],
    payoutMode: 'single' | 'split',
    payoutPerWinner: number,
    allowLateOverride?: boolean,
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
  language = 'en',
  onClose,
  onCheckAnnounce,
  onAcceptedAnnounce,
  onAcceptWinner,
}) => {
  const t = getTranslations(language);
  const [inputId, setInputId] = useState('');
  const [result, setResult] = useState<WinnerCheckResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [payoutMode, setPayoutMode] = useState<'single' | 'split'>('split');
  const [selectedWinIds, setSelectedWinIds] = useState<number[]>([]);
  const [acceptedState, setAcceptedState] = useState<{
    winners: WinnerCheckResult[];
    payoutMode: 'single' | 'split';
    payoutPerWinner: number;
    allowLateOverride: boolean;
    burstKey: string;
  } | null>(null);
  const acceptTimerRef = React.useRef<number | null>(null);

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
      if (acceptTimerRef.current) {
        window.clearTimeout(acceptTimerRef.current);
        acceptTimerRef.current = null;
      }
      setAcceptedState(null);
      setError(null);
      const liveIds = liveWinners.map((w) => w.cardId);
      setSelectedWinIds(liveIds.length > 0 ? liveIds : initialCardId ? [initialCardId] : []);
      if (initialCardId) {
        setInputId(String(initialCardId));
        if (isCardBlocked(initialCardId)) {
          setResult(null);
          setError(
            `${t.blockedCardPrefix}: ${getBlockedCardReason(initialCardId) ?? `Cartela #${initialCardId} is blocked until reprinted.`}`,
          );
          return;
        }
        const card = activeCards.find((c) => c.id === initialCardId);
        if (card) {
          const r = checkCartelaWinnerWithClaimInfo(card, calledNumbers, patternMode, everCalledNumbers);
          setResult(r);
          // Stay silent during late-claim review and wait for host confirmation before announcing a win
          if (!r.isWinner && r.invalidClaimReason !== 'missed_ball') {
            onCheckAnnounce(r);
          }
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
    return () => {
      if (acceptTimerRef.current) {
        window.clearTimeout(acceptTimerRef.current);
        acceptTimerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialCardId]);

  if (!open) return null;

  const calledSet = new Set(calledNumbers);

  const finalizeAccepted = (payload: {
    winners: WinnerCheckResult[];
    payoutMode: 'single' | 'split';
    payoutPerWinner: number;
    allowLateOverride: boolean;
  }) => {
    if (acceptTimerRef.current) {
      window.clearTimeout(acceptTimerRef.current);
      acceptTimerRef.current = null;
    }
    setAcceptedState(null);
    onAcceptWinner(payload.winners, payload.payoutMode, payload.payoutPerWinner, payload.allowLateOverride);
  };

  const triggerAcceptCelebration = (
    winners: WinnerCheckResult[],
    mode: 'single' | 'split',
    perWinner: number,
    allowLateOverride = false,
  ) => {
    if (acceptedState || winners.length === 0) return;
    const payload = { winners, payoutMode: mode, payoutPerWinner: perWinner, allowLateOverride };
    onAcceptedAnnounce?.(winners[0].cardId);
    setAcceptedState({
      ...payload,
      burstKey: `accepted-${winners.map((w) => w.cardId).join('-')}-${Date.now()}`,
    });
    acceptTimerRef.current = window.setTimeout(() => {
      finalizeAccepted(payload);
    }, 2200);
  };

  const runCheck = (targetId: number) => {
    setError(null);
    if (isCardBlocked(targetId)) {
      setResult(null);
      setInputId(String(targetId));
      setError(
        `${t.blockedCardPrefix}: ${getBlockedCardReason(targetId) ?? `Cartela #${targetId} is blocked until reprinted.`}`,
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
    // Stay silent during late-claim review and wait for host confirmation before announcing a win
    if (!r.isWinner && r.invalidClaimReason !== 'missed_ball') {
      onCheckAnnounce(r);
    }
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
  const winBurstKey = acceptedState
    ? acceptedState.burstKey
    : result?.isWinner
      ? `${result.cardId}-${calledNumbers.length}-${open}`
      : false;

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
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center overflow-y-auto bg-slate-950/75 p-3 sm:p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget && !acceptedState) onClose();
      }}
    >
      <ConfettiBurst
        triggerKey={winBurstKey}
        intensity={acceptedState ? 'celebration' : 'normal'}
      />
      <div className="animate-modal-pop-in relative z-10 flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-[var(--fg)] shadow-2xl">
        {/* Celebratory Acceptance Overlay with CSS Particle Confetti & Floating Winner Card Badges */}
        {acceptedState && (
          <div className="animate-winner-overlay-in absolute inset-0 z-30 flex flex-col items-center justify-center gap-4 overflow-hidden bg-slate-950/84 p-6 text-center backdrop-blur-sm animate-win-gold">
            {/* Pure CSS GPU-accelerated particle confetti shower */}
            <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
              {CSS_CONFETTI_PIECES.map((piece) => (
                <span
                  key={`acc-css-c-${piece.id}`}
                  className={`css-confetti-piece ${
                    piece.shape === 'ribbon'
                      ? 'h-3.5 w-1.5 rounded-full'
                      : piece.shape === 'square'
                        ? 'h-2.5 w-2.5 rounded-[2px]'
                        : 'h-2 w-2 rounded-full'
                  }`}
                  style={
                    {
                      left: piece.left,
                      backgroundColor: piece.color,
                      boxShadow: `0 0 8px ${piece.color}88`,
                      '--confetti-dx': piece.dx,
                      '--confetti-dy': piece.dy,
                      '--confetti-rot': piece.rot,
                      '--confetti-dur': piece.dur,
                      '--confetti-delay': piece.delay,
                    } as React.CSSProperties
                  }
                />
              ))}
            </div>
            {/* Floating winner card badges */}
            <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
              {acceptedState.winners.slice(0, 4).map((w, idx) => {
                const posClasses = [
                  'left-4 top-6 sm:left-8 sm:top-10',
                  'right-4 top-8 sm:right-8 sm:top-12',
                  'left-5 bottom-16 sm:left-10 sm:bottom-20',
                  'right-5 bottom-14 sm:right-10 sm:bottom-18',
                ];
                const badgeGradients = [
                  'from-amber-400 to-orange-500 text-slate-950 border-amber-200',
                  'from-emerald-400 to-teal-500 text-slate-950 border-emerald-200',
                  'from-sky-400 to-indigo-500 text-white border-sky-200',
                  'from-pink-400 to-rose-500 text-white border-pink-200',
                ];
                return (
                  <div
                    key={`float-win-${w.cardId}`}
                    className={`animate-float-badge absolute flex items-center gap-1.5 rounded-xl border-2 bg-gradient-to-br px-3 py-1.5 shadow-2xl ${posClasses[idx % posClasses.length]} ${badgeGradients[idx % badgeGradients.length]}`}
                    style={{ animationDelay: `${idx * 180}ms` }}
                  >
                    <Trophy className="h-4 w-4 shrink-0" />
                    <span className="font-mono-num text-xs sm:text-sm font-black">
                      Cartela #{w.cardId}
                    </span>
                  </div>
                );
              })}
              <div
                className="animate-float-badge absolute left-1/4 top-1/4 rounded-lg border border-amber-300/80 bg-amber-400/90 px-2.5 py-1 text-[11px] font-black text-slate-950 shadow-xl"
                style={{ animationDelay: '120ms' }}
              >
                ★ WINNER
              </div>
              <div
                className="animate-float-badge absolute right-1/4 bottom-1/4 rounded-lg border border-emerald-300/80 bg-emerald-500/90 px-2.5 py-1 text-[11px] font-black text-white shadow-xl"
                style={{ animationDelay: '300ms' }}
              >
                ቢንጎ!
              </div>
            </div>

            <div className="relative z-10 flex h-20 w-20 items-center justify-center">
              <span
                aria-hidden="true"
                className="animate-winner-ring-pulse absolute inset-0 rounded-full border-4 border-amber-300"
              />
              <div className="relative flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-amber-300 via-amber-400 to-emerald-500 text-slate-950 shadow-[0_0_45px_rgba(251,191,36,0.7)] animate-bounce">
                <Trophy className="h-10 w-10" />
              </div>
            </div>
            <div className="relative z-10">
              <div className="text-3xl sm:text-4xl font-black tracking-wide text-amber-300 drop-shadow">
                ቢንጎ! BINGO!
              </div>
              <div className="mt-1.5 text-lg sm:text-xl font-extrabold text-white">
                ይህ ካርቴላ አሸንፏል!
              </div>
              <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2">
                {acceptedState.winners.map((w) => (
                  <span
                    key={`badge-${w.cardId}`}
                    className="font-mono-num inline-flex items-center gap-1.5 rounded-xl border border-amber-300/70 bg-emerald-600/90 px-3 py-1 text-sm font-black text-white shadow-lg"
                  >
                    <Star className="h-3.5 w-3.5 fill-amber-300 text-amber-300" />
                    #{w.cardId}
                  </span>
                ))}
              </div>
              <div className="mt-2 font-mono-num text-base font-bold text-emerald-300">
                {acceptedState.payoutMode === 'split'
                  ? `${acceptedState.payoutPerWinner.toLocaleString()} ብር each`
                  : `${acceptedState.payoutPerWinner.toLocaleString()} ብር`}
              </div>
            </div>
            <button
              type="button"
              onClick={() => finalizeAccepted(acceptedState)}
              className="relative z-10 mt-2 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 px-6 text-sm font-extrabold text-white shadow-lg hover:bg-emerald-500 cursor-pointer"
            >
              <CheckCircle2 className="h-4 w-4" />
              Done
            </button>
          </div>
        )}
        {/* Always-visible Sticky Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border)] px-5 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] text-[var(--fg-muted)] hover:text-[var(--fg)] cursor-pointer"
              aria-label={t.backLabel}
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h2 className="truncate text-lg font-extrabold leading-tight">{t.winnerCheckerTitle}</h2>
              <p className="truncate text-sm text-[var(--fg-muted)]">
                {t.prizePool}:{' '}
                <strong className="font-mono-num text-amber-600 dark:text-amber-400">
                  {winnerPayout.toLocaleString()} ብር
                </strong>{' '}
                · {t.activeCardsLabel}: <strong className="font-mono-num">{activeCards.length}</strong> ·{' '}
                <strong>{gameStatusLabel}</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl text-[var(--fg-muted)] hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Fast Input Check */}
          <form onSubmit={handleSubmit} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-[var(--fg-muted)]" />
              <input
                type="text"
                inputMode="numeric"
                autoFocus
                value={inputId}
                onChange={(e) => setInputId(e.target.value)}
                placeholder={t.typeCardNumber}
                className="font-mono-num min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] py-2.5 pl-11 pr-3 text-base font-bold focus:border-[var(--brand)] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="min-h-[48px] rounded-xl bg-[var(--brand)] px-6 text-sm font-bold text-white hover:bg-[var(--brand-hover)] cursor-pointer whitespace-nowrap"
            >
              {t.checkButton}
            </button>
          </form>

          {/* Multiple Winning Cards — Mandatory Equal Split Rule */}
          {availableWinners.length > 1 && (
            <div className="rounded-2xl border-2 border-amber-400/60 bg-amber-500/12 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-extrabold text-amber-800 dark:text-amber-300">
                  <Users className="h-5 w-5" />
                  {availableWinners.length} Winning Cartelas — Even Split
                </div>
                <span className="rounded-lg bg-emerald-600 px-2.5 py-1 text-sm font-bold text-white">
                  Floor split
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                {availableWinners.map((w) => (
                  <button
                    key={w.cardId}
                    type="button"
                    onClick={() => runCheck(w.cardId)}
                    className="font-mono-num inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-emerald-500 bg-emerald-600 px-4 text-sm font-extrabold text-white cursor-pointer"
                  >
                    <Trophy className="h-4 w-4" />#{w.cardId}
                  </button>
                ))}
              </div>

              <div className="text-sm font-semibold text-[var(--fg)]">
                Split evenly across <strong className="font-mono-num">{chosenWinners.length}</strong> tied cards:{' '}
                <strong className="font-mono-num text-emerald-600 dark:text-emerald-400">
                  {payoutPerWinner.toLocaleString()} ብር each
                </strong>
                {remainder > 0 ? ` (+${remainder} ብር remainder to house)` : ''}
              </div>
              <p className="text-sm text-[var(--fg-muted)]">{t.splitRuleNote}</p>
            </div>
          )}

          {/* Quick-tap active cartela buttons */}
          {activeCards.length <= 24 && (
            <div>
              <div className="mb-2 text-sm font-semibold text-[var(--fg-muted)]">Quick select</div>
              <div className="flex flex-wrap gap-2">
                {activeCards.map((c) => {
                  const isLiveWin = liveWinners.some((w) => w.cardId === c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => runCheck(c.id)}
                      className={`font-mono-num min-h-[44px] min-w-[52px] rounded-xl border px-3 text-sm font-bold transition cursor-pointer ${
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
            <div className="flex items-center gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm font-semibold text-red-600 dark:text-red-300">
              <AlertCircle className="h-5 w-5 shrink-0" />
              {error}
            </div>
          )}

          {/* Result card — Large clear card + highlighted line + bilingual message */}
          {result && checkedCard && (
            <div
              key={`res-${result.cardId}-${result.isWinner ? 'win' : 'no'}`}
              className={`animate-winner-card-reveal relative overflow-hidden rounded-2xl border-2 p-5 transition-all ${
                result.isWinner
                  ? 'animate-win-gold border-emerald-500 bg-emerald-500/15'
                  : result.invalidClaimReason === 'missed_ball'
                    ? 'border-amber-500 bg-amber-500/12'
                    : 'border-red-500/50 bg-red-500/8'
              }`}
            >
              {result.isWinner && (
                <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
                  {CSS_CONFETTI_PIECES.slice(0, 14).map((piece) => (
                    <span
                      key={`card-css-c-${piece.id}`}
                      className={`css-confetti-piece ${
                        piece.shape === 'ribbon'
                          ? 'h-3 w-1 rounded-full'
                          : piece.shape === 'square'
                            ? 'h-2 w-2 rounded-[2px]'
                            : 'h-1.5 w-1.5 rounded-full'
                      }`}
                      style={
                        {
                          left: piece.left,
                          backgroundColor: piece.color,
                          opacity: 0.85,
                          '--confetti-dx': piece.dx,
                          '--confetti-dy': '240px',
                          '--confetti-rot': piece.rot,
                          '--confetti-dur': piece.dur,
                          '--confetti-delay': piece.delay,
                        } as React.CSSProperties
                      }
                    />
                  ))}
                </div>
              )}
              <div className="relative z-10 mb-4 flex items-start gap-3">
                {result.isWinner ? (
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-md">
                    <Trophy className="h-6 w-6" />
                  </div>
                ) : (
                  <div
                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-white ${
                      result.invalidClaimReason === 'missed_ball' ? 'bg-amber-600' : 'bg-red-600'
                    }`}
                  >
                    <AlertCircle className="h-6 w-6" />
                  </div>
                )}
                <div>
                  <div
                    className={`text-xl font-extrabold leading-tight ${
                      result.isWinner
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : result.invalidClaimReason === 'missed_ball'
                          ? 'text-amber-800 dark:text-amber-300'
                          : 'text-red-700 dark:text-red-300'
                    }`}
                  >
                    {result.isWinner
                      ? `${t.winnerHeading} · Cartela #${result.cardId}`
                      : result.invalidClaimReason === 'missed_ball'
                        ? `${t.invalidLateHeading} · #${result.cardId}`
                        : `${t.notWinnerHeading} · #${result.cardId}`}
                  </div>
                  <div className="mt-1 text-sm font-semibold text-[var(--fg)]">
                    {result.isWinner
                      ? `${result.patternName}${
                          lastBallNumber !== null ? ` (last ball ${lastBallNumber})` : ''
                        } — ይህ ካርቴላ አሸንፏል!`
                      : result.invalidClaimReason === 'missed_ball'
                        ? `Completed earlier on ball ${result.winningBallNumber ?? '?'} (last ball was ${
                            lastBallNumber ?? '?'
                          }). The owner or caller can decide below.`
                        : `${result.missingForClosestLine} away from winning line — ይህ ካርቴላ አላሸነፈም`}
                  </div>
                </div>
              </div>

              {/* LARGE 5x5 Visual verification grid */}
              <div
                className={`relative z-10 mx-auto max-w-md rounded-2xl p-3 ${
                  result.isWinner ? 'border-2 border-amber-400 bg-amber-400/15' : 'bg-[var(--surface)]/60'
                }`}
              >
                <div className="grid grid-cols-5 gap-2 text-center">
                  {BINGO_LETTERS.map((l) => (
                    <div key={l} className="pb-1 text-lg font-extrabold text-[var(--brand)]">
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
                          className={`font-mono-num flex h-14 sm:h-16 items-center justify-center rounded-xl text-lg sm:text-xl font-extrabold transition ${
                            isFree && isWin
                              ? 'bg-amber-400 text-slate-950 ring-4 ring-emerald-500 shadow-xl scale-[1.03]'
                              : isFree
                                ? 'bg-amber-400 text-slate-950'
                                : isWin
                                  ? 'bg-emerald-500 text-white ring-4 ring-amber-300 shadow-xl scale-[1.03]'
                                  : isMatched
                                    ? 'bg-emerald-600/80 text-white'
                                    : 'bg-[#16223c] text-white/95 dark:bg-slate-900'
                          }`}
                        >
                          {isFree ? <Star className="h-6 w-6 fill-slate-950" /> : val}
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
            className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-5 text-sm font-bold hover:bg-slate-200/50 dark:hover:bg-slate-800 cursor-pointer"
          >
            {result?.invalidClaimReason === 'missed_ball' ? t.rejectLateClaim : t.continueGame}
          </button>
          {result?.invalidClaimReason === 'missed_ball' && !result.isWinner && (
            <button
              type="button"
              disabled={Boolean(acceptedState)}
              onClick={() => {
                triggerAcceptCelebration(
                  [{ ...result, isWinner: true, isLateClaim: true }],
                  'single',
                  winnerPayout,
                  true,
                );
              }}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-amber-500 px-5 text-sm font-extrabold text-slate-950 shadow-lg hover:bg-amber-400 cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 className="h-5 w-5" />
              {t.approveLateClaim}
            </button>
          )}
          {(result?.isWinner || chosenWinners.length > 0) && (
            <button
              type="button"
              disabled={Boolean(acceptedState)}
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
                triggerAcceptCelebration(
                  finalWinners,
                  finalWinners.length > 1 ? 'split' : 'single',
                  per,
                  false,
                );
              }}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 px-5 text-sm font-bold text-white shadow-lg shadow-emerald-900/25 hover:bg-emerald-500 cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 className="h-5 w-5" />
              {effectiveMode === 'split'
                ? `${t.acceptSplitWinners} (${chosenWinners.length})`
                : t.acceptSingleWinner}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
