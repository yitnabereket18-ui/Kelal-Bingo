import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { DEFAULT_SETTINGS } from '../src/data/constants';
import { ActiveGameSnapshot } from '../src/types/bingo';
import {
  BACKUP_FORMAT,
  buildBackupPayload,
  normalizeRecoveredActiveGame,
  validateAndParseBackup,
} from '../src/utils/indexedDb';

describe('Phase 2 — Backup/Restore checksum integrity & tamper detection', () => {
  it('round-trips a full backup envelope and rejects tampered or malformed backups', async () => {
    const sampleData = {
      users: [],
      settings: DEFAULT_SETTINGS,
      rounds: [
        {
          id: 'R-1',
          roundNumber: 1,
          timestamp: '2026-12-22T10:00:00Z',
          dateKey: '2026-12-22',
          stakePerCard: 20,
          playerCount: 10,
          totalPot: 200,
          deductionPercent: 20,
          houseIncome: 40,
          winnerPayout: 160,
          winningCardId: 5,
          winningPattern: 'Horizontal Line 1',
          patternMode: 'any_line' as const,
          ballsCalled: 12,
          operatorUsername: 'owner',
        },
      ],
      ledger: [],
      usedPkgs: [],
      issuedPkgs: [],
      customDeck: null,
      activeGame: null,
      hallId: 'HB-ABCD-1234',
    };

    const envelope = await buildBackupPayload('HB-ABCD-1234', sampleData);
    assert.equal(envelope.format, BACKUP_FORMAT);
    assert.equal(envelope.version, 1);
    assert.match(envelope.checksum, /^[0-9a-f]{64}$/);

    const okRes = await validateAndParseBackup(JSON.stringify(envelope));
    assert.equal(okRes.ok, true);
    if (okRes.ok) {
      assert.deepEqual(okRes.backup.data, sampleData);
    }

    // Tamper with winner payout -> SHA-256 checksum must reject!
    const tampered = structuredClone(envelope);
    tampered.data.rounds[0].winnerPayout = 9999;
    const badRes = await validateAndParseBackup(JSON.stringify(tampered));
    assert.equal(badRes.ok, false);
    if (!badRes.ok) assert.match(badRes.error, /checksum mismatch/i);

    // Reject invalid JSON & wrong format
    assert.equal((await validateAndParseBackup('{not-json')).ok, false);
    assert.equal((await validateAndParseBackup(JSON.stringify({ format: 'OTHER', version: 1 }))).ok, false);
  });
});

describe('Phase 2 — Exact power-loss active game recovery', () => {
  it('pauses RUNNING/SHUFFLING snapshots safely and restores exact 75-ball partition', () => {
    const snap: ActiveGameSnapshot = {
      phase: 'RUNNING',
      selectedCartelaIds: [1, 2, 3],
      calledNumbers: [10, 22, 10, 99, 35], // duplicate 10 & invalid 99
      remainingNumbers: [1, 2, 3], // missing most uncalled balls
      stakePerCard: 50,
      deductionPercent: 20,
      patternMode: 'any_line',
      roundNumber: 7,
      autoPlayEnabled: true,
      startedAt: '2026-12-22T12:00:00Z',
      lastCheck: null,
      deductedFee: 30,
      shuffleCommitHash: 'a'.repeat(64),
      shuffleNonce: 'b'.repeat(32),
      fullShuffledOrder: Array.from({ length: 75 }, (_, i) => i + 1),
      callLog: [],
      auditLog: [],
    };

    const { snapshot, recoveredWarning } = normalizeRecoveredActiveGame(snap);
    assert.ok(snapshot);
    assert.equal(snapshot.phase, 'PAUSED');
    assert.deepEqual(snapshot.calledNumbers, [10, 22, 35]);
    assert.equal(snapshot.remainingNumbers.length, 72);
    assert.equal(snapshot.roundNumber, 7);
    assert.equal(snapshot.deductedFee, 30);
    assert.equal(snapshot.shuffleCommitHash, 'a'.repeat(64));

    const union = new Set([...snapshot.calledNumbers, ...snapshot.remainingNumbers]);
    assert.equal(union.size, 75);
    for (const n of snapshot.calledNumbers) {
      assert.equal(snapshot.remainingNumbers.includes(n), false);
    }
    assert.ok(recoveredWarning && recoveredWarning.length > 0);

    // Corrupted non-array snapshot rejected safely
    const corrupt = normalizeRecoveredActiveGame({
      ...snap,
      calledNumbers: 'corrupt' as unknown as number[],
    });
    assert.equal(corrupt.snapshot, null);
    assert.ok(corrupt.recoveredWarning);

    // PRE_GAME returns null cleanly
    assert.deepEqual(normalizeRecoveredActiveGame({ ...snap, phase: 'PRE_GAME' }), {
      snapshot: null,
      recoveredWarning: null,
    });
  });
});

describe('Phase 2 — Lean public/ folder & zero external font CDNs', () => {
  it('removes unused public/assets/aistudio directory and external Google Fonts links', () => {
    const unusedDir = path.resolve(process.cwd(), 'public/assets/aistudio');
    assert.equal(fs.existsSync(unusedDir), false, 'public/assets/aistudio should be removed');

    const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
    assert.equal(/fonts\.googleapis\.com|fonts\.gstatic\.com/i.test(html), false);
  });
});
