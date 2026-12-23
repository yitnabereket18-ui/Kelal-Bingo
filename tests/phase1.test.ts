import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { DEFAULT_SETTINGS } from '../src/data/constants';
import { FIREBASE_ENABLED, auth, db, isCurrentUserAdmin, testConnection } from '../src/firebase';
import { Cartela } from '../src/types/bingo';
import {
  BLOCKED_CARTELA_IDS,
  OFFICIAL_DECK_COUNT,
  OFFICIAL_DECK_FORMAT,
  OFFICIAL_DECK_MISSING_IDS,
  OFFICIAL_DECK_SOURCE,
  OFFICIAL_DECK_VERSION,
  checkCartelaWinner,
  getBlockedCardReason,
  getDefaultDeck,
  isCardBlocked,
  validateDeck,
} from '../src/utils/cartelaDeck';
import {
  checkPackageUsedInCloud,
  fetchIssuedPackagesFromCloud,
  fetchRedeemedPackagesFromCloud,
  fetchRoundReportsFromCloud,
  syncIssuedPackageToCloud,
  syncRedeemedPackageToCloud,
  syncRoundReportToCloud,
} from '../src/utils/cloudSync';
import {
  CANCEL_REFUND_RULE,
  LATE_CLAIM_RULE,
  ROUNDING_RULE,
  calculateCancelRefund,
  calculateRoundEconomics,
  calculateWinnerPayouts,
  canChangeCartelasOrStake,
  canEditDeckOrRules,
  canManualCallBall,
  canOperateCaller,
  canToggleManualCalling,
  canUndoLastBallEvent,
  checkCartelaWinnerWithClaimInfo,
  computeShuffleCommitHash,
  cryptoRandomInt,
  cryptoShuffleNumbers,
  evaluateCancelRefundFromLog,
  findValidWinnersOnLastBall,
  generateShuffleNonce,
  getAllEverDrawnNumbers,
  hasAnyCardWonSoFar,
  isOwnerRole,
  isRoundActivePhase,
  validateCancelReason,
  verifyShuffleCommit,
} from '../src/utils/gameRules';
import {
  hasBuiltInDeveloperPublicKey,
  sha256Hex,
  syncDeveloperPublicKey,
} from '../src/utils/packageCrypto';
import {
  MIN_PASSWORD_LENGTH,
  PBKDF2_ITERATIONS,
  ensureSeedUsers,
  hashPassword,
  verifyPassword,
} from '../src/utils/storage';
import { decodeCartelaGrid, encodeCartelaGrid } from '../src/utils/qrLinks';

const OFFICIAL_DECK_PATH = path.resolve(process.cwd(), 'src/data/officialDeck.json');

describe('Phase 1 — Official PDF deck (Happy_Bingo_Cartela_print150_d6742f48.pdf)', () => {
  it('loads the exact 149 cards extracted from the printed PDF and lists cards 150–200 as missing', () => {
    const raw = JSON.parse(fs.readFileSync(OFFICIAL_DECK_PATH, 'utf8'));
    assert.equal(OFFICIAL_DECK_FORMAT, 'KELAL_OFFICIAL_DECK_V1');
    assert.equal(OFFICIAL_DECK_VERSION, 2);
    assert.equal(OFFICIAL_DECK_SOURCE, 'Happy_Bingo_Cartela_print150_d6742f48.pdf');
    assert.equal(OFFICIAL_DECK_COUNT, 149);
    assert.equal(raw.cards.length, 149);

    const expectedMissing = Array.from({ length: 51 }, (_, i) => 150 + i);
    assert.deepEqual([...OFFICIAL_DECK_MISSING_IDS], expectedMissing);

    const deck = getDefaultDeck(200);
    assert.equal(deck.length, 149);
    assert.deepEqual(deck, raw.cards);
  });

  it('matches eye-verified printed PDF grids for Cards #1, #2, #44, and #149', () => {
    const deck = getDefaultDeck(200);
    const byId = new Map(deck.map((c) => [c.id, c.grid]));

    assert.deepEqual(byId.get(1), [
      [10, 18, 34, 46, 67],
      [15, 23, 32, 53, 62],
      [12, 16, 0, 47, 68],
      [2, 17, 45, 60, 69],
      [13, 24, 37, 52, 70],
    ]);
    assert.deepEqual(byId.get(2), [
      [14, 17, 39, 56, 64],
      [10, 21, 33, 49, 72],
      [11, 27, 0, 54, 74],
      [7, 18, 35, 51, 63],
      [1, 30, 32, 59, 61],
    ]);
    assert.deepEqual(byId.get(44), [
      [7, 27, 39, 54, 67],
      [14, 17, 34, 58, 66],
      [11, 26, 0, 59, 65],
      [12, 24, 35, 46, 71],
      [2, 30, 32, 51, 63],
    ]);
    assert.deepEqual(byId.get(149), [
      [14, 17, 34, 54, 63],
      [10, 28, 43, 55, 70],
      [7, 16, 0, 58, 71],
      [15, 24, 41, 59, 69],
      [6, 29, 36, 57, 64],
    ]);
  });

  it('documents the exact 4 printed PDF defects and round-trips all 146 valid cards through QR', () => {
    const deck = getDefaultDeck(200);
    const report = validateDeck(deck, 149);
    assert.equal(report.totalCards, 149);
    assert.equal(report.missingIds.length, 0);

    const defectCardIds = new Set([4, 37, 76]);
    const defectMessages = report.issues.map((i) => `#${i.cardId}:${i.message}`).join('\n');
    assert.match(defectMessages, /#4:Duplicate number 50/);
    assert.match(defectMessages, /#37:Column O row 2 has out-of-range value 77/);
    assert.match(defectMessages, /#60:Card #60 has the exact same layout as Card #28/);
    assert.match(defectMessages, /#76:Column B row 2 has out-of-range value 17/);

    for (const card of deck) {
      const encoded = encodeCartelaGrid(card.grid);
      const decoded = decodeCartelaGrid(encoded);
      if (defectCardIds.has(card.id)) {
        // Strict QR decoder rejects the 3 physically misprinted PDF cards
        assert.equal(decoded, null, `Expected strict QR decode to reject misprinted card #${card.id}`);
      } else {
        assert.ok(decoded !== null, `QR decode failed for valid PDF card #${card.id}`);
        assert.deepEqual(decoded, card.grid, `QR grid mismatch for card #${card.id}`);
      }
    }
  });

  it('returns cloned cards so mutating caller state never mutates the official deck', () => {
    const a = getDefaultDeck(200);
    const originalVal = a[0].grid[0][0];
    a[0].grid[0][0] = 999;
    const b = getDefaultDeck(200);
    assert.equal(b[0].grid[0][0], originalVal);
  });
});

describe('Phase 1 — Win patterns, last-ball rule & exact tie detection', () => {
  const card = getDefaultDeck(1)[0];

  it('detects horizontal, vertical, diagonal, four corners, and full house wins', () => {
    const row0 = card.grid[0];
    assert.equal(checkCartelaWinner(card, new Set(row0), 'any_line').isWinner, true);
    assert.equal(checkCartelaWinner(card, new Set(row0.slice(0, 4)), 'any_line').isWinner, false);

    const col0 = card.grid.map((r) => r[0]);
    assert.equal(checkCartelaWinner(card, new Set(col0), 'any_line').isWinner, true);

    const diag1 = [card.grid[0][0], card.grid[1][1], card.grid[3][3], card.grid[4][4]];
    assert.equal(checkCartelaWinner(card, new Set(diag1), 'any_line').isWinner, true);

    const diag2 = [card.grid[0][4], card.grid[1][3], card.grid[3][1], card.grid[4][0]];
    assert.equal(checkCartelaWinner(card, new Set(diag2), 'any_line').isWinner, true);

    const corners = [card.grid[0][0], card.grid[0][4], card.grid[4][0], card.grid[4][4]];
    assert.equal(checkCartelaWinner(card, new Set(corners), 'any_line').isWinner, false);
    assert.equal(checkCartelaWinner(card, new Set(corners), 'line_or_corners').isWinner, true);

    const all24 = card.grid.flat().filter((n) => n !== 0);
    assert.equal(checkCartelaWinner(card, new Set(all24.slice(0, 23)), 'full_house').isWinner, false);
    assert.equal(checkCartelaWinner(card, new Set(all24.slice(0, 23)), 'full_house').missingForClosestLine, 1);
    assert.equal(checkCartelaWinner(card, new Set(all24), 'full_house').isWinner, true);

    // Four Corners Only (a single row does NOT win four_corners)
    assert.equal(checkCartelaWinner(card, new Set(row0), 'four_corners').isWinner, false);
    assert.equal(checkCartelaWinner(card, new Set(corners), 'four_corners').isWinner, true);

    // Two Lines (one row does NOT win; two rows win)
    const row1 = card.grid[1];
    assert.equal(checkCartelaWinner(card, new Set(row0), 'two_lines').isWinner, false);
    assert.equal(checkCartelaWinner(card, new Set([...row0, ...row1]), 'two_lines').isWinner, true);

    // X Pattern (both diagonals through FREE)
    const xNums = [...diag1, ...diag2];
    assert.equal(checkCartelaWinner(card, new Set(diag1), 'x_pattern').isWinner, false);
    assert.equal(checkCartelaWinner(card, new Set(xNums), 'x_pattern').isWinner, true);

    // T Pattern (top row + middle column N)
    const col2 = card.grid.map((r) => r[2]).filter((n) => n !== 0);
    assert.equal(checkCartelaWinner(card, new Set(row0), 't_pattern').isWinner, false);
    assert.equal(checkCartelaWinner(card, new Set([...row0, ...col2]), 't_pattern').isWinner, true);

    // Cross (+) Pattern (middle row + middle column N)
    const row2 = card.grid[2].filter((n) => n !== 0);
    assert.equal(checkCartelaWinner(card, new Set(row2), 'plus_pattern').isWinner, false);
    assert.equal(checkCartelaWinner(card, new Set([...row2, ...col2]), 'plus_pattern').isWinner, true);
  });

  it('never ties cards completed on different balls (card 1 on ball 5, card 2 on ball 9)', () => {
    assert.equal(LATE_CLAIM_RULE, 'last_ball_only');

    // Card 1 row 0 completes on ball #5 (index 4): 1,16,31,46,61
    const card1: Cartela = {
      id: 1,
      grid: [
        [1, 16, 31, 46, 61],
        [2, 17, 32, 47, 62],
        [3, 18, 0, 48, 63],
        [4, 19, 34, 49, 64],
        [5, 20, 35, 50, 65],
      ],
    };
    // Card 2 row 0 completes on ball #9 (index 8): 11,26,41,56,71
    const card2: Cartela = {
      id: 2,
      grid: [
        [11, 26, 41, 56, 71],
        [12, 27, 42, 57, 72],
        [13, 28, 0, 58, 73],
        [14, 29, 44, 59, 74],
        [15, 30, 45, 60, 75],
      ],
    };

    const called9 = [1, 16, 31, 46, 61, 11, 26, 41, 56]; // wait: add 71 at ball #9 (index 8)
    void called9;
    const draw9 = [1, 16, 31, 46, 61, 11, 26, 41, 71];
    // Complete card 2 on ball 9 by having 56 in center row FREE or use diagonal: [11,27,FREE,59,71]
    const card2Diag: Cartela = {
      id: 2,
      grid: [
        [11, 26, 41, 56, 70],
        [12, 27, 42, 57, 72],
        [13, 28, 0, 58, 73],
        [14, 29, 44, 59, 74],
        [15, 30, 45, 60, 71],
      ],
    };
    const draw = [1, 16, 31, 46, 61, 11, 27, 59, 71]; // ball 5 = 61 finishes card1, ball 9 = 71 finishes card2Diag

    const c1AtBall5 = checkCartelaWinnerWithClaimInfo(card1, draw.slice(0, 5), 'any_line');
    assert.equal(c1AtBall5.isWinner, true);
    assert.equal(c1AtBall5.winningBallIndex, 4);
    assert.equal(c1AtBall5.winningBallNumber, 61);
    assert.equal(c1AtBall5.invalidClaimReason, null);

    // On ball 9, card1 missed its winning ball (61) -> INVALID claim!
    const c1AtBall9 = checkCartelaWinnerWithClaimInfo(card1, draw, 'any_line');
    assert.equal(c1AtBall9.isWinner, false);
    assert.equal(c1AtBall9.isLateClaim, true);
    assert.equal(c1AtBall9.invalidClaimReason, 'missed_ball');
    assert.equal(c1AtBall9.winningBallNumber, 61);

    // On ball 9, card2Diag completes on the exact last ball (71) -> VALID sole winner!
    const c2AtBall9 = checkCartelaWinnerWithClaimInfo(card2Diag, draw, 'any_line');
    assert.equal(c2AtBall9.isWinner, true);
    assert.equal(c2AtBall9.winningBallIndex, 8);
    assert.equal(c2AtBall9.winningBallNumber, 71);

    const winnersAtBall9 = findValidWinnersOnLastBall([card1, card2Diag], draw, 'any_line');
    assert.deepEqual(winnersAtBall9.map((w) => w.cardId), [2]);
  });

  it('rejects a claim when the winning line does not include the last ball called', () => {
    const row0 = [...card.grid[0]];
    const rowSet = new Set(row0);
    const extras = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].filter((n) => !rowSet.has(n)).slice(0, 2);
    const lateWin = checkCartelaWinnerWithClaimInfo(card, [...row0, ...extras], 'any_line');
    assert.equal(lateWin.isWinner, false);
    assert.equal(lateWin.isLateClaim, true);
    assert.equal(lateWin.invalidClaimReason, 'missed_ball');
    assert.equal(lateWin.winningBallIndex, 4);
    assert.equal(lateWin.winningBallNumber, row0[4]);
  });

  it('splits the pot only when two or more cards complete on the exact same last ball', () => {
    const cardA: Cartela = {
      id: 10,
      grid: [
        [1, 16, 31, 46, 61],
        [2, 17, 32, 47, 62],
        [3, 18, 0, 48, 63],
        [4, 19, 34, 49, 64],
        [5, 20, 35, 50, 65],
      ],
    };
    const cardB: Cartela = {
      id: 20,
      grid: [
        [6, 21, 36, 51, 61],
        [7, 22, 37, 52, 66],
        [8, 23, 0, 53, 67],
        [9, 24, 39, 54, 68],
        [10, 25, 40, 55, 69],
      ],
    };
    // Both cards finish on ball #9 (61): cardA row 0 = [1,16,31,46,61], cardB row 0 = [6,21,36,51,61]
    const draw = [1, 16, 31, 46, 6, 21, 36, 51, 61];
    const winners = findValidWinnersOnLastBall([cardA, cardB], draw, 'any_line');
    assert.deepEqual(winners.map((w) => w.cardId), [10, 20]);
    const split = calculateWinnerPayouts(101, winners.length);
    assert.equal(split.payoutMode, 'split');
    assert.equal(split.payoutPerWinner, 50);
    assert.equal(split.remainderToHouse, 1);
  });
});

describe('Phase 1 — Payout rounding & cancellation refund rule', () => {
  it('computes pot, house fee, and winner prize pool cleanly', () => {
    const econ = calculateRoundEconomics(20, 10, 15);
    assert.deepEqual(econ, { totalPot: 200, houseIncome: 30, winnerPayout: 170 });
  });

  it('enforces single payout, even split, and floor-remainder-to-house on ties', () => {
    assert.equal(ROUNDING_RULE, 'floor_remainder_to_house');
    assert.deepEqual(calculateWinnerPayouts(170, 0), {
      payoutMode: 'single',
      winnerCount: 0,
      payoutPerWinner: 0,
      totalPaidOut: 0,
      remainderToHouse: 170,
      roundingRule: 'floor_remainder_to_house',
    });
    assert.deepEqual(calculateWinnerPayouts(170, 1), {
      payoutMode: 'single',
      winnerCount: 1,
      payoutPerWinner: 170,
      totalPaidOut: 170,
      remainderToHouse: 0,
      roundingRule: 'floor_remainder_to_house',
    });
    assert.deepEqual(calculateWinnerPayouts(170, 2), {
      payoutMode: 'split',
      winnerCount: 2,
      payoutPerWinner: 85,
      totalPaidOut: 170,
      remainderToHouse: 0,
      roundingRule: 'floor_remainder_to_house',
    });
    assert.deepEqual(calculateWinnerPayouts(100, 3), {
      payoutMode: 'split',
      winnerCount: 3,
      payoutPerWinner: 33,
      totalPaidOut: 99,
      remainderToHouse: 1,
      roundingRule: 'floor_remainder_to_house',
    });
  });

  it('refunds house fee ONLY when fewer than 5 balls called AND no card has won', () => {
    assert.equal(CANCEL_REFUND_RULE, 'refund_if_under_5_balls_and_no_winner');

    // Eligible: 0–4 balls, no winner
    assert.equal(calculateCancelRefund(35, 0, false).refundAmount, 35);
    assert.equal(calculateCancelRefund(35, 4, false).refundAmount, 35);
    assert.equal(calculateCancelRefund(35, 4, false).eligible, true);

    // Not eligible: 5+ balls
    assert.equal(calculateCancelRefund(35, 5, false).refundAmount, 0);
    assert.equal(calculateCancelRefund(35, 12, false).eligible, false);

    // Not eligible: fewer than 5 balls BUT a card already won
    assert.equal(calculateCancelRefund(35, 4, true).refundAmount, 0);
    assert.equal(calculateCancelRefund(35, 4, true).eligible, false);

    // Check hasAnyCardWonSoFar detects an early 4-ball diagonal win
    const card = getDefaultDeck(1)[0];
    const diag = [card.grid[0][0], card.grid[1][1], card.grid[3][3], card.grid[4][4]];
    assert.equal(hasAnyCardWonSoFar([card], diag, 'any_line'), true);
    assert.equal(hasAnyCardWonSoFar([card], diag.slice(0, 3), 'any_line'), false);

    // Required cancel reason
    assert.equal(validateCancelReason('').ok, false);
    assert.equal(validateCancelReason('  ab  ').ok, false);
    const valid = validateCancelReason('  Power cut in hall  ');
    assert.equal(valid.ok, true);
    if (valid.ok) assert.equal(valid.reason, 'Power cut in hall');
  });
});

describe('Phase 1 — Firebase disabled', () => {
  it('keeps Firebase disabled so the game runs 100% locally', async () => {
    assert.equal(FIREBASE_ENABLED, false);
    assert.equal(auth, null);
    assert.equal(db, null);
    assert.equal(isCurrentUserAdmin(), false);
    assert.equal(await testConnection(), false);
    assert.equal(await checkPackageUsedInCloud('PKG-1'), false);
    assert.deepEqual(await fetchRedeemedPackagesFromCloud(), []);
    assert.deepEqual(await fetchIssuedPackagesFromCloud(), []);
    assert.deepEqual(await fetchRoundReportsFromCloud(), []);
    assert.equal(
      await syncRedeemedPackageToCloud(
        { pkgId: 'X', kind: 'code', redeemedAt: new Date().toISOString(), redeemedBy: 'op', summary: 's' },
        'HB-0000-0000',
      ),
      false,
    );
    assert.equal(
      await syncIssuedPackageToCloud({
        pkgId: 'X',
        kind: 'code',
        issuedAt: new Date().toISOString(),
        targetUsername: '*',
        summary: 's',
        codeOrFileName: 'c',
        rawPayload: '',
      }),
      false,
    );
    assert.equal(
      await syncRoundReportToCloud(
        {
          id: 'R1',
          roundNumber: 1,
          timestamp: new Date().toISOString(),
          dateKey: '2026-12-22',
          stakePerCard: 10,
          playerCount: 2,
          totalPot: 20,
          deductionPercent: 10,
          houseIncome: 2,
          winnerPayout: 18,
          winningCardId: 1,
          winningPattern: 'Horizontal Line 1',
          patternMode: 'any_line',
          ballsCalled: 5,
          operatorUsername: 'op',
        },
        'HB-0000-0000',
      ),
      false,
    );
  });
});

describe('Phase 1 — Manual calling default, roles & active-round locks', () => {
  it('defaults manualCallingEnabled to false and enforces role/round locks', () => {
    assert.equal(DEFAULT_SETTINGS.manualCallingEnabled, false);
    assert.equal(isRoundActivePhase('PRE_GAME'), false);
    assert.equal(isRoundActivePhase('SHUFFLING'), true);
    assert.equal(isRoundActivePhase('RUNNING'), true);
    assert.equal(isRoundActivePhase('PAUSED'), true);
    assert.equal(isRoundActivePhase('WINNER_SHOWN'), true);

    assert.equal(isOwnerRole('owner'), true);
    assert.equal(isOwnerRole('operator'), false);
    assert.equal(isOwnerRole('player'), false);

    assert.equal(canOperateCaller('player'), false);
    assert.equal(canEditDeckOrRules('player', 'PRE_GAME'), false);
    assert.equal(canToggleManualCalling('player', 'PRE_GAME'), false);
    assert.equal(canChangeCartelasOrStake('player', 'PRE_GAME'), false);
    assert.equal(canManualCallBall('player', true, 'RUNNING'), false);

    assert.equal(canOperateCaller('operator'), true);
    assert.equal(canChangeCartelasOrStake('operator', 'PRE_GAME'), true);
    assert.equal(canChangeCartelasOrStake('operator', 'RUNNING'), false);
    assert.equal(canEditDeckOrRules('operator', 'PRE_GAME'), false);
    assert.equal(canToggleManualCalling('operator', 'PRE_GAME'), false);
    assert.equal(canManualCallBall('operator', true, 'RUNNING'), false);

    assert.equal(canEditDeckOrRules('owner', 'PRE_GAME'), true);
    assert.equal(canEditDeckOrRules('owner', 'SHUFFLING'), false);
    assert.equal(canEditDeckOrRules('owner', 'RUNNING'), false);
    assert.equal(canEditDeckOrRules('owner', 'PAUSED'), false);
    assert.equal(canToggleManualCalling('owner', 'PRE_GAME'), true);
    assert.equal(canToggleManualCalling('owner', 'RUNNING'), false);
    assert.equal(canChangeCartelasOrStake('owner', 'PAUSED'), false);

    assert.equal(canManualCallBall('owner', false, 'RUNNING'), false);
    assert.equal(canManualCallBall('owner', true, 'PRE_GAME'), false);
    assert.equal(canManualCallBall('owner', true, 'SHUFFLING'), false);
    assert.equal(canManualCallBall('owner', true, 'RUNNING'), true);
    assert.equal(canManualCallBall('owner', true, 'PAUSED'), true);
  });
});

describe('Phase 1 — CSPRNG shuffle & SHA-256 commit-reveal', () => {
  it('generates unbiased in-range integers, full permutations, and tamper-evident SHA-256 proofs', async () => {
    for (let i = 0; i < 200; i++) {
      const n = cryptoRandomInt(75);
      assert.ok(Number.isInteger(n) && n >= 0 && n < 75);
    }

    const base = Array.from({ length: 75 }, (_, i) => i + 1);
    const s1 = cryptoShuffleNumbers(base);
    const s2 = cryptoShuffleNumbers(base);
    assert.equal(s1.length, 75);
    assert.equal(new Set(s1).size, 75);
    assert.deepEqual([...s1].sort((a, b) => a - b), base);
    assert.notDeepEqual(s1, s2);

    const nonce = generateShuffleNonce();
    assert.match(nonce, /^[0-9a-f]{32}$/);
    const hash = await computeShuffleCommitHash(s1, nonce);
    assert.match(hash, /^[0-9a-f]{64}$/);
    assert.equal(await verifyShuffleCommit(s1, nonce, hash), true);

    const tampered = [...s1];
    [tampered[0], tampered[1]] = [tampered[1], tampered[0]];
    assert.equal(await verifyShuffleCommit(tampered, nonce, hash), false);
    assert.equal(await verifyShuffleCommit(s1, generateShuffleNonce(), hash), false);
  });
});

describe('Pre-Phase 2 — Card availability, manual-only undo & ever-drawn checks', () => {
  it('keeps all PDF cards usable while cartelas are not yet physically printed', () => {
    assert.deepEqual([...BLOCKED_CARTELA_IDS], []);
    for (const id of [1, 4, 28, 37, 60, 76, 149]) {
      assert.equal(isCardBlocked(id), false, `Expected card #${id} to be usable`);
      assert.equal(getBlockedCardReason(id), null);
    }
  });

  it('limits undo strictly to owner correcting the most recent manual ball call', () => {
    const manualLog = [
      { num: 10, seq: 1, source: 'auto' as const, calledAt: '2026-12-22T00:00:00Z', calledBy: 'owner' },
      { num: 22, seq: 2, source: 'manual' as const, calledAt: '2026-12-22T00:00:05Z', calledBy: 'owner' },
    ];
    assert.equal(canUndoLastBallEvent('owner', [10, 22], manualLog), true);
    assert.equal(canUndoLastBallEvent('operator', [10, 22], manualLog), false);
    assert.equal(canUndoLastBallEvent('player', [10, 22], manualLog), false);

    // Cannot undo an auto/CSPRNG call
    const autoLog = [
      { num: 10, seq: 1, source: 'auto' as const, calledAt: '2026-12-22T00:00:00Z', calledBy: 'owner' },
      { num: 22, seq: 2, source: 'auto' as const, calledAt: '2026-12-22T00:00:05Z', calledBy: 'owner' },
    ];
    assert.equal(canUndoLastBallEvent('owner', [10, 22], autoLog), false);

    // After the manual call is marked undone, the underlying auto ball still cannot be undone
    const afterUndoLog = [
      manualLog[0],
      { ...manualLog[1], undone: true, undoneAt: '2026-12-22T00:00:06Z', undoneBy: 'owner' },
    ];
    assert.equal(canUndoLastBallEvent('owner', [10], afterUndoLog), false);
    assert.equal(canUndoLastBallEvent('owner', [], manualLog), false);
  });

  it('counts undone balls toward the 5-ball cancel refund limit and prior-win check', () => {
    const card = getDefaultDeck(1)[0];
    const safeBalls = [1, 3, 4, 5].filter((n) => !card.grid.flat().includes(n));
    const fifthBall = [6, 7, 8, 9, 11].find((n) => !card.grid.flat().includes(n))!;

    // 4 balls remain on board, but a 5th ball was drawn and undone -> NO refund!
    const callLog5 = [
      ...safeBalls.map((num, idx) => ({
        num,
        seq: idx + 1,
        source: 'auto' as const,
        calledAt: '2026-12-22T00:00:00Z',
        calledBy: 'owner',
      })),
      {
        num: fifthBall,
        seq: 5,
        source: 'manual' as const,
        calledAt: '2026-12-22T00:00:05Z',
        calledBy: 'owner',
        undone: true,
      },
    ];
    const ever5 = getAllEverDrawnNumbers(callLog5, safeBalls);
    assert.equal(ever5.length, 5);
    const eval5 = evaluateCancelRefundFromLog(50, [card], callLog5, safeBalls, 'any_line');
    assert.equal(eval5.everDrawnCount, 5);
    assert.equal(eval5.eligible, false);
    assert.equal(eval5.refundAmount, 0);

    // Only 4 balls ever drawn, and the 4th ball completed a diagonal before being undone -> NO refund!
    const diag = [card.grid[0][0], card.grid[1][1], card.grid[3][3], card.grid[4][4]];
    const diagLog = diag.map((num, idx) => ({
      num,
      seq: idx + 1,
      source: idx === 3 ? ('manual' as const) : ('auto' as const),
      calledAt: '2026-12-22T00:00:00Z',
      calledBy: 'owner',
      undone: idx === 3,
    }));
    const evalWin = evaluateCancelRefundFromLog(50, [card], diagLog, diag.slice(0, 3), 'any_line');
    assert.equal(evalWin.everDrawnCount, 4);
    assert.equal(evalWin.hasAnyEverWinner, true);
    assert.equal(evalWin.eligible, false);
    assert.equal(evalWin.refundAmount, 0);
  });

  it('rejects late claims when a winning line or trailing ball occurred in ever-drawn history', () => {
    const card: Cartela = {
      id: 1,
      grid: [
        [1, 16, 31, 46, 61],
        [2, 17, 32, 47, 62],
        [3, 18, 0, 48, 63],
        [4, 19, 34, 49, 64],
        [5, 20, 35, 50, 65],
      ],
    };

    // Card won on 61, then manual ball 70 was called and undone. Trying to claim 61 must fail.
    const currentCalled = [1, 16, 31, 46, 61];
    const everCalledWithTrailing = [1, 16, 31, 46, 61, 70];
    const trailingRes = checkCartelaWinnerWithClaimInfo(card, currentCalled, 'any_line', everCalledWithTrailing);
    assert.equal(trailingRes.isWinner, false);
    assert.equal(trailingRes.isLateClaim, true);
    assert.equal(trailingRes.invalidClaimReason, 'missed_ball');

    // Card won on 61, ball 16 undone, ball 70 drawn, ball 16 redrawn -> still missed ball 61!
    const redrawnCalled = [1, 31, 46, 61, 70, 16];
    const everRedrawn = [1, 16, 31, 46, 61, 70];
    const redrawnRes = checkCartelaWinnerWithClaimInfo(card, redrawnCalled, 'any_line', everRedrawn);
    assert.equal(redrawnRes.isWinner, false);
    assert.equal(redrawnRes.isLateClaim, true);
    assert.equal(redrawnRes.invalidClaimReason, 'missed_ball');

    // Early typo ball 70 drawn & undone BEFORE card ever completed on 61 -> VALID winner!
    const everEarlyTypo = [70, 1, 16, 31, 46, 61];
    const validRes = checkCartelaWinnerWithClaimInfo(card, currentCalled, 'any_line', everEarlyTypo);
    assert.equal(validRes.isWinner, true);
    assert.equal(validRes.invalidClaimReason, null);
    assert.equal(validRes.winningBallNumber, 61);
  });
});

describe('Pre-Phase 2 — Salted PBKDF2 passwords, zero demo accounts & built-in key', () => {
  it('hashes passwords with salted PBKDF2, rejects legacy unsalted hashes, and seeds zero users', async () => {
    assert.equal(PBKDF2_ITERATIONS >= 100_000, true);
    assert.equal(MIN_PASSWORD_LENGTH >= 8, true);

    const h1 = await hashPassword('HallOwner!2026');
    const h2 = await hashPassword('HallOwner!2026');
    assert.match(h1, /^pbkdf2\$120000\$[0-9a-f]{32}\$[0-9a-f]{64}$/);
    assert.notEqual(h1, h2);
    assert.equal(await verifyPassword('HallOwner!2026', h1), true);
    assert.equal(await verifyPassword('wrong-password', h1), false);

    // Reject legacy unsalted demo SHA-256 hash
    const legacyHash = await sha256Hex('HB_PW|1234');
    assert.equal(await verifyPassword('1234', legacyHash), false);

    // ensureSeedUsers never seeds demo accounts (mock minimal localStorage in Node)
    const store = new Map<string, string>();
    const prevStorage = (globalThis as { localStorage?: Storage }).localStorage;
    (globalThis as { localStorage?: Storage }).localStorage = {
      get length() { return store.size; },
      clear: () => store.clear(),
      getItem: (k: string) => store.get(k) ?? null,
      key: (i: number) => Array.from(store.keys())[i] ?? null,
      removeItem: (k: string) => { store.delete(k); },
      setItem: (k: string, v: string) => { store.set(k, v); },
    };
    try {
      const seededEmpty = await ensureSeedUsers();
      assert.deepEqual(seededEmpty, []);

      // Legacy bereket/client006 demo accounts with password "1234" are purged
      store.set(
        'hb_users_v1',
        JSON.stringify([
          { username: 'bereket', passwordHash: legacyHash, role: 'owner', displayName: 'B', balance: 0, unlockedCartelas: [] },
          { username: 'client006', passwordHash: legacyHash, role: 'operator', displayName: 'C', balance: 0, unlockedCartelas: [] },
          { username: 'realowner', passwordHash: h1, role: 'owner', displayName: 'R', balance: 0, unlockedCartelas: [] },
        ]),
      );
      const cleaned = await ensureSeedUsers();
      assert.deepEqual(cleaned.map((u) => u.username), ['realowner']);
    } finally {
      (globalThis as { localStorage?: Storage }).localStorage = prevStorage;
    }
  });

  it('fails closed when no compile-time developer public key is bundled', async () => {
    assert.equal(hasBuiltInDeveloperPublicKey(), false);
    const res = await syncDeveloperPublicKey();
    assert.deepEqual(res, { ok: false, fingerprint: null });
  });

  it('uses subpath-relative URLs for all 4 recorded voice packs and drum-shuffle SFX', () => {
    const packs = [
      { id: 'nigus', minClips: 75 },
      { id: 'bereket', minClips: 75 },
      { id: 'arada_formal', minClips: 75 },
      { id: 'aradaa', minClips: 73 },
    ];
    for (const pack of packs) {
      const manifestPath = path.resolve(process.cwd(), `public/assets/audio/${pack.id}/manifest.json`);
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
        clips: Array<{ id: string; url: string }>;
      };
      assert.ok(manifest.clips.length >= pack.minClips, `${pack.id} has too few clips: ${manifest.clips.length}`);
      for (const clip of manifest.clips) {
        assert.equal(clip.url.startsWith('/'), false, `Audio clip URL must be relative: ${clip.url}`);
        assert.match(clip.url, new RegExp(`^assets/audio/${pack.id}/.+\\.mp3$`));
        const diskPath = path.resolve(process.cwd(), 'public', clip.url);
        assert.ok(fs.existsSync(diskPath), `Missing audio file: ${diskPath}`);
        assert.ok(fs.statSync(diskPath).size > 0, `Empty audio file: ${diskPath}`);
      }
    }
    const shufflePath = path.resolve(process.cwd(), 'public/assets/audio/sfx/drum-shuffle.mp3');
    assert.ok(fs.existsSync(shufflePath), 'Missing drum-shuffle.mp3');
    assert.ok(fs.statSync(shufflePath).size > 1000, 'drum-shuffle.mp3 is unexpectedly small');
  });

  it('rounds Derash payouts to nearest 10 ETB while preserving pot balance and parses decimal/percent inputs', async () => {
    const {
      calculateRoundEconomics,
      parsePercentInput,
      formatPercentDecimal,
      reshuffleRemainingBalls,
    } = await import('../src/utils/gameRules');

    assert.equal(parsePercentInput('0.2'), 20);
    assert.equal(parsePercentInput('20%'), 20);
    assert.equal(parsePercentInput('20'), 20);
    assert.equal(parsePercentInput('0.15'), 15);
    assert.equal(parsePercentInput(''), null);
    assert.equal(parsePercentInput('95'), null);
    assert.equal(formatPercentDecimal(20), '0.2');
    assert.equal(formatPercentDecimal(15), '0.15');

    // User 10 ETB wall chart spot-checks at Percent = 0.2 (20%)
    const chart10: Array<[number, number]> = [
      [7, 60],
      [8, 60],
      [9, 70],
      [10, 80],
      [11, 90],
      [12, 100],
      [15, 120],
      [20, 160],
      [25, 200],
      [30, 240],
      [31, 250],
    ];
    for (const [cards, expectedDerash] of chart10) {
      const econ = calculateRoundEconomics(10, cards, 20, 'nearest_10');
      assert.equal(econ.winnerPayout, expectedDerash, `${cards}*10 Derash mismatch`);
      assert.equal(econ.winnerPayout + econ.houseIncome, econ.totalPot, 'Pot must always balance');
    }

    // Mid-round reshuffle preserves called balls in exact order and loses zero uncalled balls
    const called = [12, 4, 67, 33, 51];
    const all75 = Array.from({ length: 75 }, (_, i) => i + 1);
    const remaining = all75.filter((n) => !called.includes(n));
    const { newRemaining, newFullOrder } = reshuffleRemainingBalls(called, remaining);
    assert.equal(newRemaining.length, remaining.length);
    assert.equal(newFullOrder.length, 75);
    assert.deepEqual(newFullOrder.slice(0, called.length), called);
    assert.equal(new Set(newFullOrder).size, 75);
  });
});
