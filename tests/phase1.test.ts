import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { BINGO_LETTERS, DEFAULT_SETTINGS, LETTER_RANGES } from '../src/data/constants';
import {
  OFFICIAL_DECK_FORMAT,
  OFFICIAL_DECK_VERSION,
  checkCartelaWinner,
  getDefaultDeck,
  validateDeck,
} from '../src/utils/cartelaDeck';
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
  checkCartelaWinnerWithClaimInfo,
  computeShuffleCommitHash,
  cryptoRandomInt,
  cryptoShuffleNumbers,
  generateShuffleNonce,
  isOwnerRole,
  isRoundActivePhase,
  validateCancelReason,
  verifyShuffleCommit,
} from '../src/utils/gameRules';
import { decodeCartelaGrid, encodeCartelaGrid } from '../src/utils/qrLinks';

const OFFICIAL_DECK_PATH = path.resolve(process.cwd(), 'src/data/officialDeck.json');

describe('Phase 1 — Official fixed deck & card parity', () => {
  it('loads the exact frozen official 200-card deck from JSON with zero issues', () => {
    const raw = JSON.parse(fs.readFileSync(OFFICIAL_DECK_PATH, 'utf8'));
    assert.equal(OFFICIAL_DECK_FORMAT, 'KELAL_OFFICIAL_DECK_V1');
    assert.equal(OFFICIAL_DECK_VERSION, 1);
    assert.equal(raw.cards.length, 200);

    const deck = getDefaultDeck(200);
    assert.equal(deck.length, 200);
    assert.deepEqual(deck, raw.cards);

    const report = validateDeck(deck, 200);
    assert.equal(report.totalCards, 200);
    assert.equal(report.validCards, 200);
    assert.equal(report.missingIds.length, 0);
    assert.equal(report.issues.length, 0);
  });

  it('guarantees unique IDs 1–200, valid 5x5 column ranges, center FREE=0, and unique layouts', () => {
    const deck = getDefaultDeck(200);
    const seenIds = new Set<number>();
    const seenLayouts = new Set<string>();

    for (const card of deck) {
      assert.ok(!seenIds.has(card.id), `Duplicate ID ${card.id}`);
      seenIds.add(card.id);
      assert.equal(card.grid.length, 5);
      assert.equal(card.grid[2][2], 0, `Card #${card.id} center must be FREE (0)`);

      const seenNums = new Set<number>();
      for (let col = 0; col < 5; col++) {
        const letter = BINGO_LETTERS[col];
        const [min, max] = LETTER_RANGES[letter];
        for (let row = 0; row < 5; row++) {
          if (row === 2 && col === 2) continue;
          const val = card.grid[row][col];
          assert.ok(Number.isInteger(val) && val >= min && val <= max, `Card #${card.id} ${letter} out of range: ${val}`);
          assert.ok(!seenNums.has(val), `Card #${card.id} duplicate number ${val}`);
          seenNums.add(val);
        }
      }

      const sig = card.grid.flat().join(',');
      assert.ok(!seenLayouts.has(sig), `Duplicate layout on card #${card.id}`);
      seenLayouts.add(sig);
    }

    assert.equal(seenIds.size, 200);
    assert.equal(seenLayouts.size, 200);
  });

  it('returns cloned cards so mutating caller state never mutates the official deck', () => {
    const a = getDefaultDeck(200);
    const originalVal = a[0].grid[0][0];
    a[0].grid[0][0] = 999;
    const b = getDefaultDeck(200);
    assert.equal(b[0].grid[0][0], originalVal);
  });

  it('round-trips every single official card (1–200) through QR encode/decode identically', () => {
    const deck = getDefaultDeck(200);
    for (const card of deck) {
      const encoded = encodeCartelaGrid(card.grid);
      const decoded = decodeCartelaGrid(encoded);
      assert.ok(decoded !== null, `QR decode failed for card #${card.id}`);
      assert.deepEqual(decoded, card.grid, `QR grid mismatch for card #${card.id}`);
    }
  });
});

describe('Phase 1 — Win patterns & late-claim detection', () => {
  const card = getDefaultDeck(1)[0];

  it('detects horizontal, vertical, diagonal, four corners, and full house wins', () => {
    // Horizontal row 0
    const row0 = card.grid[0];
    assert.equal(checkCartelaWinner(card, new Set(row0), 'any_line').isWinner, true);
    assert.equal(checkCartelaWinner(card, new Set(row0.slice(0, 4)), 'any_line').isWinner, false);

    // Vertical column B (0)
    const col0 = card.grid.map((r) => r[0]);
    assert.equal(checkCartelaWinner(card, new Set(col0), 'any_line').isWinner, true);

    // Diagonal TL-BR (uses FREE at [2][2])
    const diag1 = [card.grid[0][0], card.grid[1][1], card.grid[3][3], card.grid[4][4]];
    assert.equal(checkCartelaWinner(card, new Set(diag1), 'any_line').isWinner, true);

    // Diagonal TR-BL (uses FREE at [2][2])
    const diag2 = [card.grid[0][4], card.grid[1][3], card.grid[3][1], card.grid[4][0]];
    assert.equal(checkCartelaWinner(card, new Set(diag2), 'any_line').isWinner, true);

    // Four corners allowed in line_or_corners, rejected in any_line
    const corners = [card.grid[0][0], card.grid[0][4], card.grid[4][0], card.grid[4][4]];
    assert.equal(checkCartelaWinner(card, new Set(corners), 'any_line').isWinner, false);
    assert.equal(checkCartelaWinner(card, new Set(corners), 'line_or_corners').isWinner, true);

    // Full house (all 24 non-FREE numbers)
    const all24 = card.grid.flat().filter((n) => n !== 0);
    assert.equal(checkCartelaWinner(card, new Set(all24.slice(0, 23)), 'full_house').isWinner, false);
    assert.equal(checkCartelaWinner(card, new Set(all24.slice(0, 23)), 'full_house').missingForClosestLine, 1);
    assert.equal(checkCartelaWinner(card, new Set(all24), 'full_house').isWinner, true);
  });

  it('flags late claims accurately with the earliest winning ball under valid_any_called_ball', () => {
    assert.equal(LATE_CLAIM_RULE, 'valid_any_called_ball');
    const row0 = [...card.grid[0]];
    const exactWin = checkCartelaWinnerWithClaimInfo(card, row0, 'any_line');
    assert.equal(exactWin.isWinner, true);
    assert.equal(exactWin.isLateClaim, false);
    assert.equal(exactWin.winningBallIndex, 4);
    assert.equal(exactWin.winningBallNumber, row0[4]);

    // Call 2 extra unrelated numbers after row 0 already won
    const rowSet = new Set(row0);
    const extras = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].filter((n) => !rowSet.has(n)).slice(0, 2);
    const lateWin = checkCartelaWinnerWithClaimInfo(card, [...row0, ...extras], 'any_line');
    assert.equal(lateWin.isWinner, true);
    assert.equal(lateWin.isLateClaim, true);
    assert.equal(lateWin.winningBallIndex, 4);
    assert.equal(lateWin.winningBallNumber, row0[4]);
  });
});

describe('Phase 1 — Ties, payout rounding & cancellation refund', () => {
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

    // 100 / 3 => 33 each, 99 paid, 1 remainder to house
    assert.deepEqual(calculateWinnerPayouts(100, 3), {
      payoutMode: 'split',
      winnerCount: 3,
      payoutPerWinner: 33,
      totalPaidOut: 99,
      remainderToHouse: 1,
      roundingRule: 'floor_remainder_to_house',
    });
  });

  it('refunds 100% of deducted house fee on cancel and validates required reason', () => {
    assert.equal(CANCEL_REFUND_RULE, 'full_house_fee_refund');
    assert.deepEqual(calculateCancelRefund(35), {
      refundAmount: 35,
      rule: 'full_house_fee_refund',
    });
    assert.deepEqual(calculateCancelRefund(-10), {
      refundAmount: 0,
      rule: 'full_house_fee_refund',
    });

    assert.equal(validateCancelReason('').ok, false);
    assert.equal(validateCancelReason('  ab  ').ok, false);
    const valid = validateCancelReason('  Power cut in hall  ');
    assert.equal(valid.ok, true);
    if (valid.ok) assert.equal(valid.reason, 'Power cut in hall');
  });
});

describe('Phase 1 — Manual calling default, roles & active-round locks', () => {
  it('defaults manualCallingEnabled to false', () => {
    assert.equal(DEFAULT_SETTINGS.manualCallingEnabled, false);
  });

  it('enforces owner / operator / player permissions and locks during active rounds', () => {
    assert.equal(isRoundActivePhase('PRE_GAME'), false);
    assert.equal(isRoundActivePhase('SHUFFLING'), true);
    assert.equal(isRoundActivePhase('RUNNING'), true);
    assert.equal(isRoundActivePhase('PAUSED'), true);
    assert.equal(isRoundActivePhase('WINNER_SHOWN'), true);

    assert.equal(isOwnerRole('owner'), true);
    assert.equal(isOwnerRole('operator'), false);
    assert.equal(isOwnerRole('player'), false);

    // Player cannot mutate or operate anything
    assert.equal(canOperateCaller('player'), false);
    assert.equal(canEditDeckOrRules('player', 'PRE_GAME'), false);
    assert.equal(canToggleManualCalling('player', 'PRE_GAME'), false);
    assert.equal(canChangeCartelasOrStake('player', 'PRE_GAME'), false);
    assert.equal(canManualCallBall('player', true, 'RUNNING'), false);

    // Operator can operate rounds and adjust cards/stake when PRE_GAME, but not edit deck/rules or manual-call
    assert.equal(canOperateCaller('operator'), true);
    assert.equal(canChangeCartelasOrStake('operator', 'PRE_GAME'), true);
    assert.equal(canChangeCartelasOrStake('operator', 'RUNNING'), false);
    assert.equal(canEditDeckOrRules('operator', 'PRE_GAME'), false);
    assert.equal(canToggleManualCalling('operator', 'PRE_GAME'), false);
    assert.equal(canManualCallBall('operator', true, 'RUNNING'), false);

    // Owner can edit deck/rules and toggle manual calling ONLY when not active
    assert.equal(canEditDeckOrRules('owner', 'PRE_GAME'), true);
    assert.equal(canEditDeckOrRules('owner', 'SHUFFLING'), false);
    assert.equal(canEditDeckOrRules('owner', 'RUNNING'), false);
    assert.equal(canEditDeckOrRules('owner', 'PAUSED'), false);
    assert.equal(canToggleManualCalling('owner', 'PRE_GAME'), true);
    assert.equal(canToggleManualCalling('owner', 'RUNNING'), false);
    assert.equal(canChangeCartelasOrStake('owner', 'PAUSED'), false);

    // Manual call requires owner + enabled + RUNNING/PAUSED
    assert.equal(canManualCallBall('owner', false, 'RUNNING'), false);
    assert.equal(canManualCallBall('owner', true, 'PRE_GAME'), false);
    assert.equal(canManualCallBall('owner', true, 'SHUFFLING'), false);
    assert.equal(canManualCallBall('owner', true, 'RUNNING'), true);
    assert.equal(canManualCallBall('owner', true, 'PAUSED'), true);
  });
});

describe('Phase 1 — CSPRNG shuffle & SHA-256 commit-reveal', () => {
  it('generates unbiased in-range integers and full 75-ball permutations', () => {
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
    assert.notDeepEqual(s1, s2, 'Two CSPRNG shuffles should not produce identical orders');
  });

  it('commits and verifies the shuffled order with SHA-256 and rejects tampering', async () => {
    const order = cryptoShuffleNumbers(Array.from({ length: 75 }, (_, i) => i + 1));
    const nonce = generateShuffleNonce();
    assert.match(nonce, /^[0-9a-f]{32}$/);

    const hash = await computeShuffleCommitHash(order, nonce);
    assert.match(hash, /^[0-9a-f]{64}$/);
    assert.equal(await verifyShuffleCommit(order, nonce, hash), true);

    // Swapping two balls must invalidate the commitment
    const tampered = [...order];
    [tampered[0], tampered[1]] = [tampered[1], tampered[0]];
    assert.equal(await verifyShuffleCommit(tampered, nonce, hash), false);

    // Wrong nonce must invalidate the commitment
    assert.equal(await verifyShuffleCommit(order, generateShuffleNonce(), hash), false);

    // Duplicate/missing balls must be rejected
    const dupOrder = [...order];
    dupOrder[0] = dupOrder[1];
    assert.equal(await verifyShuffleCommit(dupOrder, nonce, hash), false);
  });
});
