import { DEFAULT_SETTINGS } from '../data/constants';
import {
  ActiveGameSnapshot,
  AppSettings,
  Cartela,
  IssuedPackageRecord,
  LedgerAnchor,
  LedgerEntry,
  RoundRecord,
  UsedPackageRecord,
  UserAccount,
} from '../types/bingo';
import { getDefaultDeck } from './cartelaDeck';
import { selectStrongestAnchor } from './ledger';
import { sha256Hex } from './packageCrypto';

import {
  BackupDataBundle,
  BackupEnvelope,
  buildBackupPayload,
  idbDelete,
  idbGet,
  idbSet,
  isIndexedDbAvailable,
  onStorageError,
  validateAndParseBackup,
} from './indexedDb';

const KEYS = {
  users: 'hb_users_v1',
  session: 'hb_session_v1',
  settings: 'hb_settings_v1',
  rounds: 'hb_rounds_v1',
  ledger: 'hb_ledger_v1',
  ledgerAnchor: 'hb_ledger_anchor_v1',
  usedPkgs: 'hb_used_pkgs_v1',
  issuedPkgs: 'hb_issued_pkgs_v1',
  customDeck: 'hb_custom_deck_v1',
  activeGame: 'hb_active_game_v1',
  hallId: 'hb_hall_id_v1',
};

const ALL_STORAGE_KEYS = Object.values(KEYS);
const memoryCache = new Map<string, unknown>();
let idbHydrated = false;
const localFallbackErrorListeners = new Set<(message: string) => void>();

export function subscribeStorageSaveErrors(cb: (message: string) => void): () => void {
  const unsubIdb = onStorageError((ev) => {
    cb(ev.message);
  });
  localFallbackErrorListeners.add(cb);
  return () => {
    unsubIdb();
    localFallbackErrorListeners.delete(cb);
  };
}

function notifySaveError(message: string) {
  for (const cb of localFallbackErrorListeners) {
    try {
      cb(message);
    } catch {
      // ignore
    }
  }
}

/**
 * Hydrate the in-memory mirror from IndexedDB on app boot,
 * automatically migrating any pre-existing localStorage records into IndexedDB.
 */
export async function hydrateStorageFromIndexedDb(): Promise<{
  migratedCount: number;
  usedIndexedDb: boolean;
}> {
  if (!isIndexedDbAvailable()) {
    idbHydrated = true;
    return { migratedCount: 0, usedIndexedDb: false };
  }
  let migratedCount = 0;
  for (const key of ALL_STORAGE_KEYS) {
    const existing = await idbGet<unknown>(key);
    if (existing.found) {
      memoryCache.set(key, existing.value);
      continue;
    }
    // Check legacy localStorage to migrate once into IndexedDB
    try {
      const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
      if (raw !== null) {
        const value =
          key === KEYS.session || key === KEYS.hallId ? raw : (JSON.parse(raw) as unknown);
        memoryCache.set(key, value);
        const ok = await idbSet(key, value);
        if (ok) migratedCount += 1;
      }
    } catch (err) {
      notifySaveError(
        `Could not migrate "${key}" from browser storage: ${err instanceof Error ? err.message : 'Unknown error'}`,
      );
    }
  }
  idbHydrated = true;
  return { migratedCount, usedIndexedDb: true };
}

function readJSON<T>(key: string, fallback: T): T {
  if (idbHydrated && memoryCache.has(key)) {
    return memoryCache.get(key) as T;
  }
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as T;
    if (idbHydrated) memoryCache.set(key, parsed);
    return parsed;
  } catch {
    return fallback;
  }
}

function writeJSON<T>(key: string, value: T) {
  memoryCache.set(key, value);
  if (isIndexedDbAvailable()) {
    // Primary durable store: IndexedDB (surfaces visible errors via onStorageError)
    void idbSet(key, value);
  }
  // Keep lightweight mirror in localStorage when possible for instant pre-hydration reads
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    if (!isIndexedDbAvailable()) {
      notifySaveError(
        `Could not save "${key}": ${err instanceof Error ? err.message : 'Storage quota exceeded'}`,
      );
    }
  }
}

function removeStoredKey(key: string) {
  memoryCache.delete(key);
  if (isIndexedDbAvailable()) {
    void idbDelete(key);
  }
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore mirror removal error
  }
}

function readStringKey(key: string): string | null {
  if (idbHydrated && memoryCache.has(key)) {
    const v = memoryCache.get(key);
    return typeof v === 'string' ? v : null;
  }
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStringKey(key: string, value: string | null) {
  if (value === null) {
    removeStoredKey(key);
    return;
  }
  memoryCache.set(key, value);
  if (isIndexedDbAvailable()) {
    void idbSet(key, value);
  }
  try {
    localStorage.setItem(key, value);
  } catch (err) {
    if (!isIndexedDbAvailable()) {
      notifySaveError(
        `Could not save "${key}": ${err instanceof Error ? err.message : 'Storage quota exceeded'}`,
      );
    }
  }
}

export async function exportFullBackup(hallId: string): Promise<BackupEnvelope> {
  const data: BackupDataBundle = {
    users: loadUsers(),
    settings: loadSettings(),
    rounds: loadRounds(),
    ledger: loadLedger(),
    ledgerAnchor: loadLedgerAnchor(),
    usedPkgs: loadUsedPackages(),
    issuedPkgs: loadIssuedPackages(),
    customDeck: isUsingCustomDeck() ? loadDeck() : null,
    activeGame: loadActiveGame(),
    hallId,
  };
  return buildBackupPayload(hallId, data);
}

export async function restoreFullBackup(
  rawText: string,
  options?: { allowRollback?: boolean },
): Promise<{ ok: true; backup: BackupEnvelope } | { ok: false; error: string }> {
  const parsed = await validateAndParseBackup(rawText);
  if (!parsed.ok) return parsed;
  const { data } = parsed.backup;

  // Guard against silently restoring an older backup to roll back spent balances
  const existingAnchor = loadLedgerAnchor();
  const incomingMaxSeq = data.ledger.length > 0 ? (data.ledger[data.ledger.length - 1]?.seq ?? data.ledger.length) : 0;
  if (
    existingAnchor &&
    existingAnchor.maxSeq > 0 &&
    incomingMaxSeq < existingAnchor.maxSeq &&
    !options?.allowRollback
  ) {
    return {
      ok: false,
      error: `Rollback blocked: this backup only has ${incomingMaxSeq} ledger entries, but this device has already recorded ${existingAnchor.maxSeq}.`,
    };
  }

  saveUsers(data.users);
  saveSettings(data.settings);
  saveRounds(data.rounds);
  saveLedger(data.ledger);
  if (data.ledgerAnchor) {
    saveLedgerAnchor(data.ledgerAnchor);
  }
  saveUsedPackages(data.usedPkgs);
  saveIssuedPackages(data.issuedPkgs);
  saveCustomDeck(data.customDeck);
  saveActiveGame(data.activeGame);
  if (data.hallId && /^HB-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(data.hallId)) {
    writeStringKey(KEYS.hallId, data.hallId);
  }
  return { ok: true, backup: parsed.backup };
}

export const PBKDF2_ITERATIONS = 120_000;
export const MIN_PASSWORD_LENGTH = 8;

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

function constantTimeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Hash a password using salted, slow PBKDF2-SHA256 (Web Crypto API).
 * Format: pbkdf2$<iterations>$<saltHex>$<derivedHex>
 */
export async function hashPassword(password: string): Promise<string> {
  if (typeof globalThis.crypto === 'undefined' || !globalThis.crypto.subtle || !globalThis.crypto.getRandomValues) {
    throw new Error('Secure Web Crypto API is required for password hashing.');
  }
  const salt = new Uint8Array(16);
  globalThis.crypto.getRandomValues(salt);
  const keyMaterial = await globalThis.crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const derived = await globalThis.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256,
  );
  return `pbkdf2$${PBKDF2_ITERATIONS}$${bytesToHex(salt)}$${bytesToHex(new Uint8Array(derived))}`;
}

/** Verify a password against a salted PBKDF2 hash (rejects legacy unsalted demo hashes) */
export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  if (!password || !storedHash) return false;
  if (storedHash.startsWith('pbkdf2$')) {
    const parts = storedHash.split('$');
    if (parts.length !== 4) return false;
    const iterations = Number(parts[1]);
    const salt = hexToBytes(parts[2]);
    const expectedHex = parts[3].toLowerCase();
    if (!Number.isInteger(iterations) || iterations < 10_000 || !salt || !expectedHex) return false;
    if (typeof globalThis.crypto === 'undefined' || !globalThis.crypto.subtle) return false;
    const keyMaterial = await globalThis.crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(password),
      'PBKDF2',
      false,
      ['deriveBits'],
    );
    const derived = await globalThis.crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: salt as BufferSource,
        iterations,
        hash: 'SHA-256',
      },
      keyMaterial,
      256,
    );
    return constantTimeEqualHex(bytesToHex(new Uint8Array(derived)), expectedHex);
  }
  return false;
}

/**
 * No demo accounts are ever seeded. On first run an empty array is returned
 * so LoginScreen enforces creating a new owner account and password.
 * Any legacy seeded accounts using the old unsalted hash of "1234" are purged.
 */
export async function ensureSeedUsers(): Promise<UserAccount[]> {
  const existing = readJSON<UserAccount[]>(KEYS.users, []);
  if (existing.length === 0) return [];
  const legacyDemoHash = await sha256Hex('HB_PW|1234');
  const cleaned = existing.filter((u) => {
    const isDemoCred =
      (u.username.toLowerCase() === 'bereket' || u.username.toLowerCase() === 'client006') &&
      u.passwordHash === legacyDemoHash;
    return !isDemoCred;
  });
  if (cleaned.length !== existing.length) {
    writeJSON(KEYS.users, cleaned);
  }
  return cleaned;
}

export function loadUsers(): UserAccount[] {
  const users = readJSON<UserAccount[]>(KEYS.users, []);
  if (users.length === 0) return users;

  const allDeckIds = loadDeck().map((c) => c.id);
  const allDeckIdSet = new Set(allDeckIds);
  let changed = false;

  let next = users;
  if (!next.some((u) => u.role === 'owner')) {
    const firstOp = next.find((u) => u.role === 'operator');
    if (firstOp) {
      next = next.map((u) => (u.username === firstOp.username ? { ...u, role: 'owner' as const } : u));
      changed = true;
    }
  }

  next = next.map((u) => {
    const existing = Array.isArray(u.unlockedCartelas) ? u.unlockedCartelas : [];
    const existingSet = new Set(existing);
    let missingAny = false;
    for (const id of allDeckIdSet) {
      if (!existingSet.has(id)) {
        missingAny = true;
        break;
      }
    }
    if (!missingAny) return u;
    changed = true;
    return {
      ...u,
      unlockedCartelas: Array.from(new Set([...existing, ...allDeckIds])).sort((a, b) => a - b),
    };
  });

  if (changed) {
    writeJSON(KEYS.users, next);
  }
  return next;
}

export function saveUsers(users: UserAccount[]) {
  writeJSON(KEYS.users, users);
}

export function loadSessionUsername(): string | null {
  return readStringKey(KEYS.session);
}

export function saveSessionUsername(username: string | null) {
  writeStringKey(KEYS.session, username);
}

export function loadSettings(): AppSettings {
  const merged = { ...DEFAULT_SETTINGS, ...readJSON<Partial<AppSettings>>(KEYS.settings, {}) };
  if ((merged.voicePack as string) === 'female_am') {
    merged.voicePack = 'custom_clips';
  }
  if ((merged.voicePack as string) === 'arada_male') {
    merged.voicePack = 'nigus';
  }
  if (!merged.derashRounding) {
    merged.derashRounding = 'nearest_10';
  }
  if (typeof merged.manualCallingEnabled !== 'boolean') {
    merged.manualCallingEnabled = false;
  }
  if (!merged.hallName || merged.hallName.trim().toLowerCase() === 'happy bingo') {
    merged.hallName = 'Kelal Bingo';
  }
  if (!merged.contactPhone || merged.contactPhone.replace(/\s+/g, '') === '0975900091') {
    merged.contactPhone = '0946558060';
  }
  return merged;
}

export function saveSettings(settings: AppSettings) {
  writeJSON(KEYS.settings, settings);
}

export function loadRounds(): RoundRecord[] {
  return readJSON<RoundRecord[]>(KEYS.rounds, []);
}

export function saveRounds(rounds: RoundRecord[]) {
  writeJSON(KEYS.rounds, rounds);
}

export function loadLedger(): LedgerEntry[] {
  return readJSON<LedgerEntry[]>(KEYS.ledger, []);
}

export function saveLedger(entries: LedgerEntry[]) {
  writeJSON(KEYS.ledger, entries);
}

/**
 * Dual-anchor reader: compares the checkpoint stored in IndexedDB/memory
 * against the independent copy in localStorage and always keeps the furthest watermark.
 */
export function loadLedgerAnchor(): LedgerAnchor | null {
  const idbAnchor = idbHydrated && memoryCache.has(KEYS.ledgerAnchor)
    ? (memoryCache.get(KEYS.ledgerAnchor) as LedgerAnchor | null)
    : null;
  let lsAnchor: LedgerAnchor | null = null;
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEYS.ledgerAnchor) : null;
    if (raw) lsAnchor = JSON.parse(raw) as LedgerAnchor;
  } catch {
    lsAnchor = null;
  }
  const { anchor } = selectStrongestAnchor(idbAnchor, lsAnchor);
  return anchor;
}

export function saveLedgerAnchor(anchor: LedgerAnchor | null) {
  if (!anchor) removeStoredKey(KEYS.ledgerAnchor);
  else writeJSON(KEYS.ledgerAnchor, anchor);
}

export function loadUsedPackages(): UsedPackageRecord[] {
  return readJSON<UsedPackageRecord[]>(KEYS.usedPkgs, []);
}

export function saveUsedPackages(records: UsedPackageRecord[]) {
  writeJSON(KEYS.usedPkgs, records);
}

export function loadIssuedPackages(): IssuedPackageRecord[] {
  return readJSON<IssuedPackageRecord[]>(KEYS.issuedPkgs, []);
}

export function saveIssuedPackages(records: IssuedPackageRecord[]) {
  writeJSON(KEYS.issuedPkgs, records);
}

export function loadDeck(): Cartela[] {
  const custom = readJSON<Cartela[] | null>(KEYS.customDeck, null);
  if (custom && Array.isArray(custom) && custom.length > 0) return custom;
  return getDefaultDeck(200);
}

export function saveCustomDeck(deck: Cartela[] | null) {
  if (!deck) removeStoredKey(KEYS.customDeck);
  else writeJSON(KEYS.customDeck, deck);
}

export function isUsingCustomDeck(): boolean {
  if (idbHydrated) {
    return memoryCache.has(KEYS.customDeck) && memoryCache.get(KEYS.customDeck) !== null;
  }
  try {
    return localStorage.getItem(KEYS.customDeck) !== null;
  } catch {
    return false;
  }
}

export function loadActiveGame(): ActiveGameSnapshot | null {
  return readJSON<ActiveGameSnapshot | null>(KEYS.activeGame, null);
}

export function saveActiveGame(snapshot: ActiveGameSnapshot | null) {
  if (!snapshot) removeStoredKey(KEYS.activeGame);
  else writeJSON(KEYS.activeGame, snapshot);
}

export function getTodayDateKey(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Generate and persist a unique Hall Device ID (e.g. HB-7K4M-9P2X) for device-locked packages */
export function getOrCreateHallId(): string {
  const existing = readStringKey(KEYS.hallId);
  if (existing && /^HB-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(existing)) {
    return existing;
  }
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(8);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    throw new Error('Cryptographic random generator is unavailable in this browser.');
  }
  let raw = '';
  for (let i = 0; i < 8; i++) raw += alphabet[bytes[i] % alphabet.length];
  const id = `HB-${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
  writeStringKey(KEYS.hallId, id);
  return id;
}

