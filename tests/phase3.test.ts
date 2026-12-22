import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { LedgerEntry, UserAccount } from '../src/types/bingo';
import {
  appendSignedLedgerEntry,
  selectStrongestAnchor,
  verifyLedgerIntegrity,
} from '../src/utils/ledger';
import { MIN_PASSWORD_LENGTH } from '../src/utils/storage';

async function makeTestHmacKey(): Promise<CryptoKey> {
  return globalThis.crypto.subtle.generateKey(
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
}

describe('Phase 3 — Signed append-only balance ledger & rollback detection', () => {
  it('validates a full signed chain and detects edits, balance tampering, reordering, bad signatures, and rollbacks', async () => {
    const hmacKey = await makeTestHmacKey();
    let users: UserAccount[] = [
      {
        username: 'owner1',
        passwordHash: 'pbkdf2$120000$aa$bb',
        displayName: 'Hall Owner',
        role: 'owner',
        balance: 0,
        unlockedCartelas: [1, 2, 3],
        createdAt: '2026-01-01T00:00:00.000Z',
        active: true,
      },
    ];
    let ledger: LedgerEntry[] = [];

    const append = async (
      type: LedgerEntry['type'],
      amount: number,
      balanceAfter: number,
      ref: string,
      note: string,
    ) => {
      users = [{ ...users[0], balance: balanceAfter }];
      const res = await appendSignedLedgerEntry({
        currentLedger: ledger,
        users,
        username: 'owner1',
        type,
        amount,
        balanceAfter,
        reference: ref,
        note,
        hmacKey,
      });
      ledger = res.nextLedger;
      return res.nextAnchor;
    };

    await append('activation', 0, 0, 'INIT', 'Owner created');
    await append('recharge_file', 1000, 1000, 'BMN-1', 'Offline recharge');
    await append('round_deduction', -200, 800, 'R-1', 'Round 1 fee');
    await append('refund', 200, 1000, 'RC-1', 'Cancelled before ball 5');
    const latestAnchor = await append('round_deduction', -300, 700, 'R-2', 'Round 2 fee');

    // Clean check passes
    const clean = await verifyLedgerIntegrity(ledger, users, latestAnchor, hmacKey);
    assert.equal(clean.ok, true);
    assert.equal(clean.entryCount, 5);
    assert.equal(clean.signedCount, 5);
    assert.equal(clean.computedBalances.owner1, 700);

    // 1. Direct balance edit detected
    const tamperedUsers = [{ ...users[0], balance: 9999 }];
    const balCheck = await verifyLedgerIntegrity(ledger, tamperedUsers, latestAnchor, hmacKey);
    assert.equal(balCheck.ok, false);
    assert.ok(balCheck.issues.some((i) => i.code === 'balance_mismatch'));

    // 2. Edited entry amount/note detected
    const editedLedger = ledger.map((e, i) => (i === 1 ? { ...e, amount: 5000, note: 'Inflated' } : e));
    const editCheck = await verifyLedgerIntegrity(editedLedger, users, latestAnchor, hmacKey);
    assert.equal(editCheck.ok, false);
    assert.ok(editCheck.issues.some((i) => i.code === 'tampered_entry'));

    // 3. Forged HMAC signature detected
    const badSigLedger = ledger.map((e, i) => (i === 2 ? { ...e, deviceSig: '00'.repeat(32) } : e));
    const sigCheck = await verifyLedgerIntegrity(badSigLedger, users, latestAnchor, hmacKey);
    assert.equal(sigCheck.ok, false);
    assert.ok(sigCheck.issues.some((i) => i.code === 'invalid_signature'));

    // 4. Reordered entries detected
    const reordered = [ledger[0], ledger[2], ledger[1], ledger[3], ledger[4]];
    const reorderCheck = await verifyLedgerIntegrity(reordered, users, latestAnchor, hmacKey);
    assert.equal(reorderCheck.ok, false);
    assert.ok(reorderCheck.issues.some((i) => i.code === 'broken_chain'));

    // 5. Rollback (truncating ledger back to an older state) detected against anchor
    const rolledBack = ledger.slice(0, 2);
    const rolledBackUsers = [{ ...users[0], balance: 1000 }];
    const rbCheck = await verifyLedgerIntegrity(rolledBack, rolledBackUsers, latestAnchor, hmacKey);
    assert.equal(rbCheck.ok, false);
    assert.ok(rbCheck.issues.some((i) => i.code === 'rollback_detected'));

    // 6. Dual-anchor watermark picks the highest sequence and flags same-seq conflict
    const lowerAnchor = { ...latestAnchor, maxSeq: 2, headHash: ledger[1].hash! };
    assert.equal(selectStrongestAnchor(lowerAnchor, latestAnchor).anchor?.maxSeq, 5);
    const conflictAnchor = { ...latestAnchor, headHash: 'deadbeef' };
    assert.equal(selectStrongestAnchor(latestAnchor, conflictAnchor).conflict, true);
  });
});

describe('Phase 3 — Standalone private signer CLI & client key boundaries', () => {
  it('generates an ECDSA P-256 keypair outside src/ and signs packages verifiable by public key only', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kelal-signer-test-'));
    try {
      const keyPath = path.join(tmpDir, 'dev-private.pem');
      const keyOut = JSON.parse(
        execFileSync('node', ['tools/signer-cli.mjs', 'keygen', '--out', keyPath], {
          encoding: 'utf8',
        }),
      ) as { VITE_DEVELOPER_PUBLIC_KEY_JWK: string; fingerprint: string };

      const pubJwk = JSON.parse(keyOut.VITE_DEVELOPER_PUBLIC_KEY_JWK) as JsonWebKey;
      assert.equal(pubJwk.kty, 'EC');
      assert.equal(pubJwk.crv, 'P-256');
      assert.equal('d' in pubJwk, false, 'Public JWK must never include private d parameter');

      const pubKeyObj = crypto.createPublicKey({ key: pubJwk as crypto.JsonWebKey, format: 'jwk' });

      const kmtf = JSON.parse(
        execFileSync(
          'node',
          ['tools/signer-cli.mjs', 'sign-kmtf', '--key', keyPath, '--user', '*', '--hall', 'HB-ABCD-1234', '--cards', '1-5,10'],
          { encoding: 'utf8' },
        ),
      );
      const kmtfCanonical = `KMTF2|${kmtf.pkgId}|${kmtf.issuedAt}|${kmtf.targetUsername}|${kmtf.hallId}|${kmtf.cartelaIds.join(',')}|${kmtf.expiresAt ?? ''}`;
      assert.equal(
        crypto.verify('sha256', Buffer.from(kmtfCanonical), { key: pubKeyObj, dsaEncoding: 'ieee-p1363' }, Buffer.from(kmtf.signature, 'base64url')),
        true,
      );
      // Tampered card list fails verification
      const tamperedCanonical = kmtfCanonical.replace('1,2,3,4,5,10', '1,2,3,4,5,10,11');
      assert.equal(
        crypto.verify('sha256', Buffer.from(tamperedCanonical), { key: pubKeyObj, dsaEncoding: 'ieee-p1363' }, Buffer.from(kmtf.signature, 'base64url')),
        false,
      );

      const bmn = JSON.parse(
        execFileSync(
          'node',
          ['tools/signer-cli.mjs', 'sign-bmn', '--key', keyPath, '--user', '*', '--hall', 'HB-ABCD-1234', '--coins', '2500'],
          { encoding: 'utf8' },
        ),
      );
      const bmnCanonical = `BMN2|${bmn.pkgId}|${bmn.issuedAt}|${bmn.targetUsername}|${bmn.hallId}|${bmn.coins}|${bmn.expiresAt ?? ''}`;
      assert.equal(
        crypto.verify('sha256', Buffer.from(bmnCanonical), { key: pubKeyObj, dsaEncoding: 'ieee-p1363' }, Buffer.from(bmn.signature, 'base64url')),
        true,
      );

      const hba = JSON.parse(
        execFileSync(
          'node',
          ['tools/signer-cli.mjs', 'sign-hba', '--key', keyPath, '--user', 'hall01', '--hall', 'HB-ABCD-1234', '--coins', '500', '--cards', '1-20'],
          { encoding: 'utf8' },
        ),
      );
      const hbaCanonical = `HBA2|${hba.pkgId}|${hba.issuedAt}|${hba.username}|${hba.hallId}|${hba.initialCoins}|${hba.initialCartelas.join(',')}`;
      assert.equal(
        crypto.verify('sha256', Buffer.from(hbaCanonical), { key: pubKeyObj, dsaEncoding: 'ieee-p1363' }, Buffer.from(hba.signature, 'base64url')),
        true,
      );

      const codeObj = JSON.parse(
        execFileSync(
          'node',
          ['tools/signer-cli.mjs', 'sign-code', '--key', keyPath, '--hall', 'HB-ABCD-1234', '--coins', '500'],
          { encoding: 'utf8' },
        ),
      );
      assert.match(codeObj.code, /^HB2-500-ABCD1234-[A-Z0-9]{6}-[A-F0-9]{12}$/);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('never fetches public keys from storage or runtime endpoints and enforces min 8-char passwords', () => {
    assert.ok(MIN_PASSWORD_LENGTH >= 8);
    const pkgCryptoSrc = fs.readFileSync(path.resolve('src/utils/packageCrypto.ts'), 'utf8');
    assert.equal(/localStorage\.getItem|sessionStorage\.getItem|\/api\/license\/public-key/.test(pkgCryptoSrc), false);
    assert.equal(/BEGIN [A-Z0-9 ]*PRIVATE KEY/.test(pkgCryptoSrc), false);
  });
});
