import {
  BallCallEvent,
  Cartela,
  DerashRoundingMode,
  GamePhase,
  UserRole,
  WinPatternMode,
  WinnerCheckResult,
} from '../types/bingo';
import { checkCartelaWinner } from './cartelaDeck';

export const ROUNDING_RULE = 'floor_remainder_to_house' as const;
export const LATE_CLAIM_RULE = 'last_ball_only' as const;
export const CANCEL_REFUND_RULE = 'refund_if_under_5_balls_and_no_winner' as const;

/**
 * Unbiased cryptographic integer in [0, maxExclusive) using crypto.getRandomValues
 * with rejection sampling to eliminate modulo bias.
 */
export function cryptoRandomInt(maxExclusive: number): number {
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
    throw new Error(`maxExclusive must be a positive integer, got ${maxExclusive}`);
  }
  if (typeof globalThis.crypto === 'undefined' || typeof globalThis.crypto.getRandomValues !== 'function') {
    throw new Error('Cryptographic random generator (crypto.getRandomValues) is unavailable.');
  }
  if (maxExclusive === 1) return 0;

  const range = 0x1_0000_0000; // 2^32
  const limit = range - (range % maxExclusive);
  const buf = new Uint32Array(1);
  let value: number;
  do {
    globalThis.crypto.getRandomValues(buf);
    value = buf[0];
  } while (value >= limit);
  return value % maxExclusive;
}

/** Cryptographically unbiased Fisher-Yates shuffle */
export function cryptoShuffleNumbers(list: number[]): number[] {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = cryptoRandomInt(i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/** Generate a 128-bit random hex nonce for commit-reveal shuffle hashing */
export function generateShuffleNonce(): string {
  if (typeof globalThis.crypto === 'undefined' || typeof globalThis.crypto.getRandomValues !== 'function') {
    throw new Error('Cryptographic random generator (crypto.getRandomValues) is unavailable.');
  }
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/** Canonical pre-round commit payload hashed with SHA-256 */
export function buildShuffleCommitPayload(order: number[], nonce: string): string {
  return `KELAL_SHUFFLE_V1|${nonce}|${order.join(',')}`;
}

/** Compute SHA-256 hex digest of the shuffled 75-ball order + nonce */
export async function computeShuffleCommitHash(order: number[], nonce: string): Promise<string> {
  if (typeof globalThis.crypto === 'undefined' || !globalThis.crypto.subtle) {
    throw new Error('Web Crypto SHA-256 (crypto.subtle) is unavailable.');
  }
  const payload = buildShuffleCommitPayload(order, nonce);
  const data = new TextEncoder().encode(payload);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/** Verify that a revealed ball order and nonce match the pre-round SHA-256 commitment */
export async function verifyShuffleCommit(
  order: number[],
  nonce: string,
  expectedHashHex: string,
): Promise<boolean> {
  if (!Array.isArray(order) || order.length !== 75) return false;
  const unique = new Set(order);
  if (unique.size !== 75) return false;
  for (const n of order) {
    if (!Number.isInteger(n) || n < 1 || n > 75) return false;
  }
  if (!nonce || !expectedHashHex) return false;
  const computed = await computeShuffleCommitHash(order, nonce);
  return computed.toLowerCase() === expectedHashHex.toLowerCase();
}

export interface RoundEconomics {
  totalPot: number;
  houseIncome: number;
  winnerPayout: number;
}

/**
 * Exact integer round pot/fee/prize calculation.
 * When roundingMode === 'nearest_10', the winner payout (Derash) is rounded to the nearest 10 ETB
 * (matching the Ethiopian hall wall chart for percent = 0.2), while houseIncome = totalPot - winnerPayout
 * so the pot always balances to the exact birr.
 */
export function calculateRoundEconomics(
  stakePerCard: number,
  cardCount: number,
  deductionPercent: number,
  roundingMode: DerashRoundingMode = 'exact',
): RoundEconomics {
  const safeStake = Math.max(0, Math.round(stakePerCard));
  const safeCards = Math.max(0, Math.round(cardCount));
  const safePct = Math.max(0, Math.min(90, deductionPercent));
  const totalPot = safeStake * safeCards;
  if (totalPot === 0) {
    return { totalPot: 0, houseIncome: 0, winnerPayout: 0 };
  }
  if (roundingMode === 'nearest_10') {
    const rawPayout = totalPot * (1 - safePct / 100);
    const roundedPayout = Math.max(0, Math.min(totalPot, Math.round(rawPayout / 10) * 10));
    return {
      totalPot,
      winnerPayout: roundedPayout,
      houseIncome: Math.max(0, totalPot - roundedPayout),
    };
  }
  const houseIncome = Math.round((totalPot * safePct) / 100);
  const winnerPayout = Math.max(0, totalPot - houseIncome);
  return { totalPot, houseIncome, winnerPayout };
}

/**
 * Parse editable commission input accepting EITHER decimal (e.g. "0.2", "0.25")
 * OR percentage (e.g. "20", "20%", "15.5"). Returns percentage in [0, 90], or null if invalid.
 */
export function parsePercentInput(raw: string): number | null {
  const cleaned = raw.trim().replace('%', '').trim();
  if (!cleaned) return null;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0) return null;
  const pct = num > 0 && num < 1 && !raw.includes('%') ? num * 100 : num;
  if (pct > 90) return null;
  return Math.round(pct * 100) / 100;
}

/** Format a percentage like 20 -> "0.2" or 15 -> "0.15" for the hall account summary bar */
export function formatPercentDecimal(deductionPercent: number): string {
  const dec = Math.max(0, Math.min(1, deductionPercent / 100));
  return Number(dec.toFixed(4)).toString();
}

/**
 * Reshuffle ONLY the uncalled remaining balls in the middle of a round,
 * preserving every already-called ball in exact order with zero duplicates or losses.
 */
export function reshuffleRemainingBalls(
  calledNumbers: number[],
  remainingNumbers: number[],
): { newRemaining: number[]; newFullOrder: number[] } {
  const newRemaining = cryptoShuffleNumbers(remainingNumbers);
  return {
    newRemaining,
    newFullOrder: [...calledNumbers, ...newRemaining],
  };
}

export interface SplitPayoutResult {
  payoutMode: 'single' | 'split';
  winnerCount: number;
  payoutPerWinner: number;
  totalPaidOut: number;
  remainderToHouse: number;
  roundingRule: typeof ROUNDING_RULE;
}

/**
 * Owner-confirmed split rule:
 * - Multiple simultaneous winners split the prize pool evenly.
 * - Fractional birr are floored per winner; the remainder stays with the house.
 */
export function calculateWinnerPayouts(
  winnerPayout: number,
  winnerCount: number,
): SplitPayoutResult {
  const safePool = Math.max(0, Math.floor(winnerPayout));
  const safeCount = Math.max(0, Math.floor(winnerCount));
  if (safeCount === 0) {
    return {
      payoutMode: 'single',
      winnerCount: 0,
      payoutPerWinner: 0,
      totalPaidOut: 0,
      remainderToHouse: safePool,
      roundingRule: ROUNDING_RULE,
    };
  }
  if (safeCount === 1) {
    return {
      payoutMode: 'single',
      winnerCount: 1,
      payoutPerWinner: safePool,
      totalPaidOut: safePool,
      remainderToHouse: 0,
      roundingRule: ROUNDING_RULE,
    };
  }
  const payoutPerWinner = Math.floor(safePool / safeCount);
  const totalPaidOut = payoutPerWinner * safeCount;
  const remainderToHouse = Math.max(0, safePool - totalPaidOut);
  return {
    payoutMode: 'split',
    winnerCount: safeCount,
    payoutPerWinner,
    totalPaidOut,
    remainderToHouse,
    roundingRule: ROUNDING_RULE,
  };
}

/**
 * Cancellation refund rule:
 * Refund 100% of the deducted house fee ONLY if fewer than 5 balls were called
 * AND no active card has already completed a winning pattern.
 */
export function calculateCancelRefund(
  deductedFee: number,
  ballsCalled: number,
  hasWinningCard: boolean,
): {
  refundAmount: number;
  eligible: boolean;
  reason: string;
  rule: typeof CANCEL_REFUND_RULE;
} {
  const safeFee = Math.max(0, Math.round(deductedFee));
  const safeBalls = Math.max(0, Math.floor(ballsCalled));
  const eligible = safeBalls < 5 && !hasWinningCard;
  const reason = hasWinningCard
    ? 'No refund: a card has already won this round.'
    : safeBalls >= 5
      ? `No refund: ${safeBalls} balls called (must be fewer than 5 balls).`
      : 'Eligible: fewer than 5 balls called and no card has won.';
  return {
    refundAmount: eligible ? safeFee : 0,
    eligible,
    reason,
    rule: CANCEL_REFUND_RULE,
  };
}

/**
 * Returns true if any cell of the winning pattern contains targetBall.
 * Used to guarantee a valid winning claim includes the last ball called.
 */
export function winningCellsContainBall(
  card: Cartela,
  winningCells: Array<[number, number]>,
  targetBall: number,
): boolean {
  return winningCells.some(([r, c]) => !(r === 2 && c === 2) && card.grid[r][c] === targetBall);
}

/**
 * Strict last-ball winning check:
 * - A card is a VALID winner ONLY if it completes for the first time on the LAST ball called
 *   AND its winning line/pattern includes that last ball.
 * - If the card already completed on an earlier ball, the claim is INVALID
 *   (isWinner: false, isLateClaim: true, invalidClaimReason: 'missed_ball').
 * - Therefore, only cards completing on the exact SAME last ball can tie and split the pot.
 */
export function checkCartelaWinnerWithClaimInfo(
  card: Cartela,
  calledNumbers: number[],
  patternMode: WinPatternMode,
  everCalledNumbers?: number[],
): WinnerCheckResult {
  const calledSet = new Set(calledNumbers);
  const res = checkCartelaWinner(card, calledSet, patternMode);
  if (!res.isWinner || calledNumbers.length === 0) {
    return {
      ...res,
      isLateClaim: false,
      invalidClaimReason: null,
    };
  }

  const lastIndex = calledNumbers.length - 1;
  const lastBall = calledNumbers[lastIndex];

  // Check every ball ever drawn (including undone ones) if provided, to prevent undo-dodging a late claim.
  if (everCalledNumbers && everCalledNumbers.length > 0) {
    const everProg = new Set<number>();
    for (let i = 0; i < everCalledNumbers.length; i++) {
      everProg.add(everCalledNumbers[i]);
      if (i < 3) continue;
      const everStep = checkCartelaWinner(card, everProg, patternMode);
      if (everStep.isWinner) {
        const everWinBall = everCalledNumbers[i];
        const wasFollowedByAnotherBall = i < everCalledNumbers.length - 1;
        if (everWinBall !== lastBall || wasFollowedByAnotherBall) {
          return {
            ...everStep,
            isWinner: false,
            matchedCount: res.matchedCount,
            winningBallIndex: i,
            winningBallNumber: everWinBall,
            isLateClaim: true,
            invalidClaimReason: 'missed_ball',
          };
        }
        break;
      }
    }
  }

  // Scan chronologically to find the earliest ball that completed a winning pattern on this card
  const progressive = new Set<number>();
  let earliestWinIndex = lastIndex;
  let earliestWinBall = lastBall;
  let earliestWinRes = res;

  for (let i = 0; i < calledNumbers.length; i++) {
    progressive.add(calledNumbers[i]);
    if (i < 3) continue; // Minimum 4 balls needed (e.g. 4 corners or line using FREE)
    const stepRes = checkCartelaWinner(card, progressive, patternMode);
    if (stepRes.isWinner) {
      earliestWinIndex = i;
      earliestWinBall = calledNumbers[i];
      earliestWinRes = stepRes;
      break;
    }
  }

  // If the card already completed before the last ball, OR the winning line does not include lastBall -> invalid claim
  const completedEarlier = earliestWinIndex < lastIndex;
  const includesLastBall = winningCellsContainBall(card, earliestWinRes.winningCells, lastBall);
  if (completedEarlier || !includesLastBall) {
    return {
      ...earliestWinRes,
      isWinner: false,
      matchedCount: res.matchedCount,
      winningBallIndex: earliestWinIndex,
      winningBallNumber: earliestWinBall,
      isLateClaim: true,
      invalidClaimReason: 'missed_ball',
    };
  }

  return {
    ...earliestWinRes,
    isWinner: true,
    matchedCount: res.matchedCount,
    winningBallIndex: lastIndex,
    winningBallNumber: lastBall,
    isLateClaim: false,
    invalidClaimReason: null,
  };
}

/** Collect every unique ball number ever drawn in a round, including undone calls */
export function getAllEverDrawnNumbers(
  callLog: BallCallEvent[],
  currentCalledNumbers: number[] = [],
): number[] {
  const seen = new Set<number>();
  const out: number[] = [];
  for (const ev of callLog) {
    if (!seen.has(ev.num)) {
      seen.add(ev.num);
      out.push(ev.num);
    }
  }
  for (const n of currentCalledNumbers) {
    if (!seen.has(n)) {
      seen.add(n);
      out.push(n);
    }
  }
  return out;
}

/**
 * Evaluate cancel fee refund using EVERY ball ever drawn (including undone balls)
 * so undoing a ball can never reopen the <5-ball refund window or erase a prior winner.
 */
export function evaluateCancelRefundFromLog(
  deductedFee: number,
  activeCards: Cartela[],
  callLog: BallCallEvent[],
  currentCalledNumbers: number[],
  patternMode: WinPatternMode,
): {
  refundAmount: number;
  eligible: boolean;
  reason: string;
  rule: typeof CANCEL_REFUND_RULE;
  everDrawnCount: number;
  hasAnyEverWinner: boolean;
} {
  const everDrawn = getAllEverDrawnNumbers(callLog, currentCalledNumbers);
  const everDrawnCount = Math.max(callLog.length, currentCalledNumbers.length, everDrawn.length);
  const hasAnyEverWinner = hasAnyCardWonSoFar(activeCards, everDrawn, patternMode);
  const base = calculateCancelRefund(deductedFee, everDrawnCount, hasAnyEverWinner);
  return {
    ...base,
    everDrawnCount,
    hasAnyEverWinner,
  };
}

/**
 * Undo is strictly limited to correcting the most recent MANUAL ball call by the owner.
 * Auto/CSPRNG-drawn balls cannot be undone.
 */
export function canUndoLastBallEvent(
  role: UserRole,
  calledNumbers: number[],
  callLog: BallCallEvent[],
): boolean {
  if (!isOwnerRole(role) || calledNumbers.length === 0) return false;
  const lastBall = calledNumbers[calledNumbers.length - 1];
  for (let i = callLog.length - 1; i >= 0; i--) {
    const ev = callLog[i];
    if (ev.undone) continue;
    return ev.num === lastBall && ev.source === 'manual';
  }
  return false;
}

/** Return only valid winners that completed on the exact same last ball called */
export function findValidWinnersOnLastBall(
  cards: Cartela[],
  calledNumbers: number[],
  patternMode: WinPatternMode,
  everCalledNumbers?: number[],
): WinnerCheckResult[] {
  if (calledNumbers.length === 0 || cards.length === 0) return [];
  const lastIndex = calledNumbers.length - 1;
  const winners: WinnerCheckResult[] = [];
  for (const card of cards) {
    const res = checkCartelaWinnerWithClaimInfo(card, calledNumbers, patternMode, everCalledNumbers);
    if (res.isWinner && res.winningBallIndex === lastIndex) {
      winners.push(res);
    }
  }
  return winners;
}

/** Returns true if any active card has already completed a winning pattern on any called ball */
export function hasAnyCardWonSoFar(
  cards: Cartela[],
  calledNumbers: number[],
  patternMode: WinPatternMode,
): boolean {
  if (calledNumbers.length === 0 || cards.length === 0) return false;
  const calledSet = new Set(calledNumbers);
  return cards.some((card) => checkCartelaWinner(card, calledSet, patternMode).isWinner);
}

/** Validate a non-empty cancellation reason */
export function validateCancelReason(raw: string): { ok: true; reason: string } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (trimmed.length < 3) {
    return { ok: false, error: 'Please enter a short reason (at least 3 characters) to cancel the round.' };
  }
  return { ok: true, reason: trimmed.slice(0, 200) };
}

// ---------------------------------------------------------------------------
// Role & Active-Round Lock Enforcement
// ---------------------------------------------------------------------------

export function isRoundActivePhase(phase: GamePhase): boolean {
  return phase === 'SHUFFLING' || phase === 'RUNNING' || phase === 'PAUSED' || phase === 'WINNER_SHOWN';
}

export function isOwnerRole(role: UserRole): boolean {
  return role === 'owner';
}

export function canOperateCaller(role: UserRole): boolean {
  return role === 'owner' || role === 'operator';
}

export function canEditDeckOrRules(role: UserRole, phase: GamePhase): boolean {
  return isOwnerRole(role) && !isRoundActivePhase(phase);
}

export function canToggleManualCalling(role: UserRole, phase: GamePhase): boolean {
  return isOwnerRole(role) && !isRoundActivePhase(phase);
}

export function canChangeCartelasOrStake(role: UserRole, phase: GamePhase): boolean {
  return canOperateCaller(role) && !isRoundActivePhase(phase);
}

export function canManualCallBall(role: UserRole, manualCallingEnabled: boolean, phase: GamePhase): boolean {
  return isOwnerRole(role) && manualCallingEnabled && (phase === 'RUNNING' || phase === 'PAUSED');
}
