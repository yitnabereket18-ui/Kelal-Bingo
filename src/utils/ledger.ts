import { LedgerAnchor, LedgerEntry, UserAccount } from '../types/bingo';
import { idbGet, idbSet, isIndexedDbAvailable } from './indexedDb';
import { sha256Hex } from './packageCrypto';

export const LEDGER_GENESIS_HASH = 'GENESIS';
export const LEDGER_KEY_IDB_KEY = 'kelal_ledger_hmac_key_v1';

export type LedgerIssueCode =
  | 'broken_chain'
  | 'tampered_entry'
  | 'invalid_signature'
  | 'balance_mismatch'
  | 'rollback_detected'
  | 'legacy_unhashed';

export interface LedgerIntegrityIssue {
  code: LedgerIssueCode;
  seq?: number;
  username?: string;
  message: string;
}

export interface LedgerIntegrityReport {
  ok: boolean;
  entryCount: number;
  headHash: string;
  maxSeq: number;
  signedCount: number;
  issues: LedgerIntegrityIssue[];
  computedBalances: Record<string, number>;
  checkedAt: string;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array | null {
  if (!hex || hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function canonicalLedgerEntryString(entry: {
  seq: number;
  id: string;
  timestamp: string;
  username: string;
  type: LedgerEntry['type'];
  amount: number;
  balanceAfter: number;
  reference: string;
  note: string;
  prevHash: string;
}): string {
  return [
    'HB_LEDGER_V1',
    entry.seq,
    entry.id,
    entry.timestamp,
    entry.username.toLowerCase(),
    entry.type,
    entry.amount,
    entry.balanceAfter,
    entry.reference,
    entry.note.replace(/[\r\n|]/g, ' '),
    entry.prevHash,
  ].join('|');
}

export async function computeLedgerEntryHash(entry: {
  seq: number;
  id: string;
  timestamp: string;
  username: string;
  type: LedgerEntry['type'];
  amount: number;
  balanceAfter: number;
  reference: string;
  note: string;
  prevHash: string;
}): Promise<string> {
  return sha256Hex(canonicalLedgerEntryString(entry));
}

let cachedHmacKey: CryptoKey | null = null;
let keyLoadPromise: Promise<CryptoKey | null> | null = null;

/**
 * Retrieve or generate a non-extractable device HMAC-SHA256 CryptoKey stored in IndexedDB.
 * Non-extractable means scripts/DevTools cannot export the raw secret bytes.
 * Uses an in-flight singleton promise so concurrent boot/save calls never race
 * and overwrite IndexedDB with two conflicting keys.
 */
export async function getOrCreateLedgerHmacKey(): Promise<CryptoKey | null> {
  if (cachedHmacKey) return cachedHmacKey;
  if (keyLoadPromise) return keyLoadPromise;
  if (typeof globalThis.crypto === 'undefined' || !globalThis.crypto.subtle) return null;

  keyLoadPromise = (async () => {
    if (isIndexedDbAvailable()) {
      const existing = await idbGet<CryptoKey>(LEDGER_KEY_IDB_KEY);
      if (existing.found && existing.value) {
        cachedHmacKey = existing.value;
        return cachedHmacKey;
      }
      // Do NOT generate and overwrite a potentially valid stored key on a transient read error
      if (!existing.found && existing.readError) {
        return null;
      }
      try {
        const key = await globalThis.crypto.subtle.generateKey(
          { name: 'HMAC', hash: 'SHA-256' },
          false, // non-extractable
          ['sign', 'verify'],
        );
        const saved = await idbSet(LEDGER_KEY_IDB_KEY, key);
        if (saved) {
          cachedHmacKey = key;
          return cachedHmacKey;
        }
      } catch {
        return null;
      }
    }
    return null;
  })();

  try {
    return await keyLoadPromise;
  } finally {
    keyLoadPromise = null;
  }
}

export async function signLedgerHash(hash: string, key: CryptoKey | null): Promise<string | undefined> {
  if (!key || typeof globalThis.crypto === 'undefined' || !globalThis.crypto.subtle) return undefined;
  try {
    const sig = await globalThis.crypto.subtle.sign(
      'HMAC',
      key,
      new TextEncoder().encode(`SIG_V1|${hash}`),
    );
    return bytesToHex(new Uint8Array(sig));
  } catch {
    return undefined;
  }
}

export async function verifyLedgerHashSignature(
  hash: string,
  sigHex: string,
  key: CryptoKey,
): Promise<boolean> {
  const sigBytes = hexToBytes(sigHex);
  if (!sigBytes || sigBytes.length === 0) return false;
  try {
    return await globalThis.crypto.subtle.verify(
      'HMAC',
      key,
      sigBytes as BufferSource,
      new TextEncoder().encode(`SIG_V1|${hash}`),
    );
  } catch {
    return false;
  }
}

export function buildLedgerAnchor(entries: LedgerEntry[], users: UserAccount[]): LedgerAnchor {
  const last = entries.length > 0 ? entries[entries.length - 1] : null;
  const balanceByUser: Record<string, number> = {};
  for (const u of users) {
    balanceByUser[u.username.toLowerCase()] = u.balance;
  }
  return {
    maxSeq: last?.seq ?? 0,
    headHash: last?.hash ?? LEDGER_GENESIS_HASH,
    balanceByUser,
    updatedAt: new Date().toISOString(),
  };
}

export interface AppendLedgerInput {
  currentLedger: LedgerEntry[];
  users: UserAccount[];
  username: string;
  type: LedgerEntry['type'];
  amount: number;
  balanceAfter: number;
  reference: string;
  note: string;
  hmacKey?: CryptoKey | null;
  id?: string;
  timestamp?: string;
}

/**
 * Append a new hash-chained, HMAC-signed entry to the append-only balance ledger.
 * Never mutates existing entries.
 */
export async function appendSignedLedgerEntry(input: AppendLedgerInput): Promise<{
  nextLedger: LedgerEntry[];
  entry: LedgerEntry;
  nextAnchor: LedgerAnchor;
}> {
  const prev = input.currentLedger.length > 0 ? input.currentLedger[input.currentLedger.length - 1] : null;
  const seq = (prev?.seq ?? input.currentLedger.length) + 1;
  const prevHash = prev?.hash ?? LEDGER_GENESIS_HASH;
  const uname = input.username.toLowerCase();
  const id = input.id || `L-${seq}-${Date.now()}`;
  const timestamp = input.timestamp || new Date().toISOString();

  const core = {
    seq,
    id,
    timestamp,
    username: uname,
    type: input.type,
    amount: input.amount,
    balanceAfter: input.balanceAfter,
    reference: input.reference,
    note: input.note,
    prevHash,
  };

  const hash = await computeLedgerEntryHash(core);
  const key = input.hmacKey !== undefined ? input.hmacKey : await getOrCreateLedgerHmacKey();
  const deviceSig = await signLedgerHash(hash, key);

  const entry: LedgerEntry = {
    ...core,
    hash,
    ...(deviceSig ? { deviceSig } : {}),
  };

  const nextLedger = [...input.currentLedger, entry];
  const updatedUsers = input.users.map((u) =>
    u.username.toLowerCase() === uname ? { ...u, balance: input.balanceAfter } : u,
  );
  const nextAnchor = buildLedgerAnchor(nextLedger, updatedUsers);
  return { nextLedger, entry, nextAnchor };
}

/**
 * Verify the complete append-only ledger against:
 *  1. Contiguous sequence numbers and previous-hash links (edits, deletes, reorders)
 *  2. SHA-256 entry hashes (tampered amounts, notes, refs, or timestamps)
 *  3. Device HMAC-SHA256 signatures (when non-extractable device key is available)
 *  4. Replayed per-user balances vs stored UserAccount.balance
 *  5. Dual-stored rollback anchor (detects restoring older backups or rewinding storage)
 */
export async function verifyLedgerIntegrity(
  entries: LedgerEntry[],
  users: UserAccount[],
  anchor: LedgerAnchor | null,
  hmacKey?: CryptoKey | null,
): Promise<LedgerIntegrityReport> {
  const issues: LedgerIntegrityIssue[] = [];
  const computedBalances: Record<string, number> = {};
  let signedCount = 0;

  const key = hmacKey !== undefined ? hmacKey : await getOrCreateLedgerHmacKey();

  let expectedPrevHash = LEDGER_GENESIS_HASH;
  let lastSeq = 0;
  let headHash = LEDGER_GENESIS_HASH;

  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    const expectedSeq = i + 1;

    if (
      typeof e.seq !== 'number' ||
      !e.username ||
      !e.prevHash ||
      !e.hash
    ) {
      issues.push({
        code: 'legacy_unhashed',
        seq: expectedSeq,
        message: `Ledger entry #${expectedSeq} is missing hash-chain fields.`,
      });
      continue;
    }

    if (e.seq !== expectedSeq || e.prevHash !== expectedPrevHash) {
      issues.push({
        code: 'broken_chain',
        seq: e.seq,
        username: e.username,
        message: `Ledger chain broken at entry #${e.seq} (expected #${expectedSeq} linked to ${expectedPrevHash.slice(0, 8)}…).`,
      });
    }

    const expectedHash = await computeLedgerEntryHash({
      seq: e.seq,
      id: e.id,
      timestamp: e.timestamp,
      username: e.username,
      type: e.type,
      amount: e.amount,
      balanceAfter: e.balanceAfter,
      reference: e.reference,
      note: e.note,
      prevHash: e.prevHash,
    });

    if (!constantTimeEqual(expectedHash.toLowerCase(), e.hash.toLowerCase())) {
      issues.push({
        code: 'tampered_entry',
        seq: e.seq,
        username: e.username,
        message: `Ledger entry #${e.seq} was edited after it was recorded (hash mismatch).`,
      });
    }

    if (e.deviceSig) {
      signedCount += 1;
      if (key) {
        const sigValid = await verifyLedgerHashSignature(e.hash, e.deviceSig, key);
        if (!sigValid) {
          issues.push({
            code: 'invalid_signature',
            seq: e.seq,
            username: e.username,
            message: `Ledger entry #${e.seq} failed its device HMAC signature check.`,
          });
        }
      }
    }

    const uname = e.username.toLowerCase();
    const prior = computedBalances[uname] ?? 0;
    const expectedBal = e.type === 'activation' ? e.amount : prior + e.amount;
    if (e.balanceAfter !== expectedBal) {
      issues.push({
        code: 'balance_mismatch',
        seq: e.seq,
        username: uname,
        message: `Entry #${e.seq} balanceAfter (${e.balanceAfter} ETB) does not match running total (${expectedBal} ETB) for ${uname}.`,
      });
    }
    computedBalances[uname] = e.balanceAfter;

    expectedPrevHash = e.hash;
    lastSeq = e.seq;
    headHash = e.hash;
  }

  // Reconcile stored user balances against ledger totals
  if (entries.length > 0 || anchor !== null) {
    for (const u of users) {
      const uname = u.username.toLowerCase();
      const ledgerBal = computedBalances[uname] ?? 0;
      if (u.balance !== ledgerBal) {
        issues.push({
          code: 'balance_mismatch',
          username: uname,
          message: `Account "${u.username}" shows ${u.balance.toLocaleString()} ETB, but the signed ledger total is ${ledgerBal.toLocaleString()} ETB.`,
        });
      }
    }
  }

  // Rollback check against dual-stored checkpoint anchor
  if (anchor && anchor.maxSeq > 0) {
    if (lastSeq < anchor.maxSeq) {
      issues.push({
        code: 'rollback_detected',
        seq: lastSeq,
        message: `Rollback detected: ledger has ${lastSeq} entries, but checkpoint anchor expects at least ${anchor.maxSeq}.`,
      });
    } else {
      const anchorEntry = entries[anchor.maxSeq - 1];
      if (!anchorEntry || !anchorEntry.hash || !constantTimeEqual(anchorEntry.hash.toLowerCase(), anchor.headHash.toLowerCase())) {
        issues.push({
          code: 'rollback_detected',
          seq: anchor.maxSeq,
          message: `Rollback or history rewrite detected at checkpoint entry #${anchor.maxSeq}.`,
        });
      }
    }
  }

  return {
    ok: issues.length === 0,
    entryCount: entries.length,
    headHash,
    maxSeq: lastSeq,
    signedCount,
    issues,
    computedBalances,
    checkedAt: new Date().toISOString(),
  };
}

/**
 * Pick the furthest / highest-sequence anchor when dual storage (IndexedDB + localStorage)
 * holds two copies — prevents rolling back only one store.
 */
export function selectStrongestAnchor(
  a: LedgerAnchor | null,
  b: LedgerAnchor | null,
): { anchor: LedgerAnchor | null; conflict: boolean } {
  if (!a && !b) return { anchor: null, conflict: false };
  if (a && !b) return { anchor: a, conflict: false };
  if (!a && b) return { anchor: b, conflict: false };
  if (a!.maxSeq === b!.maxSeq) {
    const conflict = a!.headHash.toLowerCase() !== b!.headHash.toLowerCase();
    return { anchor: a, conflict };
  }
  // If one copy is behind, keep the higher-sequence anchor (stronger anti-rollback watermark)
  return { anchor: a!.maxSeq > b!.maxSeq ? a : b, conflict: false };
}

/**
 * Returns true strictly when every integrity issue is a device HMAC key mismatch
 * (`invalid_signature`), meaning the SHA-256 hash chain, running totals, user
 * balances, and rollback anchor are all completely intact.
 */
export function hasOnlySignatureIssues(report: LedgerIntegrityReport | null): boolean {
  if (!report || report.ok || report.issues.length === 0) return false;
  return report.issues.every((issue) => issue.code === 'invalid_signature');
}

/**
 * Re-sign ledger entry hashes with the current non-extractable device HMAC key
 * ONLY if every single SHA-256 hash, prevHash link, balanceAfter total, account
 * balance, and rollback anchor check passes. Refuses to re-sign tampered history.
 */
export async function reSignLedgerIfHashChainValid(
  entries: LedgerEntry[],
  users: UserAccount[],
  anchor: LedgerAnchor | null,
  hmacKey?: CryptoKey | null,
): Promise<
  | { ok: true; nextLedger: LedgerEntry[]; nextAnchor: LedgerAnchor }
  | { ok: false; error: string }
> {
  const key = hmacKey !== undefined ? hmacKey : await getOrCreateLedgerHmacKey();
  if (!key) {
    return { ok: false, error: 'Device signing key is unavailable in this browser.' };
  }
  const current = await verifyLedgerIntegrity(entries, users, anchor, key);
  if (current.ok) {
    return { ok: true, nextLedger: entries, nextAnchor: anchor ?? buildLedgerAnchor(entries, users) };
  }
  if (!hasOnlySignatureIssues(current)) {
    return {
      ok: false,
      error: 'Cannot repair device key because hash, chain, balance, or rollback issues were detected.',
    };
  }
  const nextLedger: LedgerEntry[] = [];
  for (const e of entries) {
    if (!e.hash) {
      return { ok: false, error: `Ledger entry #${e.seq ?? '?'} is missing its SHA-256 hash.` };
    }
    const deviceSig = await signLedgerHash(e.hash, key);
    nextLedger.push({
      ...e,
      ...(deviceSig ? { deviceSig } : {}),
    });
  }
  const nextAnchor = buildLedgerAnchor(nextLedger, users);
  const rechecked = await verifyLedgerIntegrity(nextLedger, users, nextAnchor, key);
  if (!rechecked.ok) {
    return { ok: false, error: rechecked.issues[0]?.message ?? 'Re-verification failed after re-signing.' };
  }
  return { ok: true, nextLedger, nextAnchor };
}
