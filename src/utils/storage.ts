import { DEFAULT_SETTINGS } from '../data/constants';
import {
  ActiveGameSnapshot,
  AppSettings,
  Cartela,
  IssuedPackageRecord,
  LedgerEntry,
  RoundRecord,
  UsedPackageRecord,
  UserAccount,
} from '../types/bingo';
import { getDefaultDeck } from './cartelaDeck';
import { sha256Hex } from './packageCrypto';

const KEYS = {
  users: 'hb_users_v1',
  session: 'hb_session_v1',
  settings: 'hb_settings_v1',
  rounds: 'hb_rounds_v1',
  ledger: 'hb_ledger_v1',
  usedPkgs: 'hb_used_pkgs_v1',
  issuedPkgs: 'hb_issued_pkgs_v1',
  customDeck: 'hb_custom_deck_v1',
  activeGame: 'hb_active_game_v1',
  hallId: 'hb_hall_id_v1',
};

function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJSON<T>(key: string, value: T) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Handle storage quota silently
  }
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
  if (users.length > 0 && !users.some((u) => u.role === 'owner')) {
    const firstOp = users.find((u) => u.role === 'operator');
    if (firstOp) {
      const migrated = users.map((u) => (u.username === firstOp.username ? { ...u, role: 'owner' as const } : u));
      writeJSON(KEYS.users, migrated);
      return migrated;
    }
  }
  return users;
}

export function saveUsers(users: UserAccount[]) {
  writeJSON(KEYS.users, users);
}

export function loadSessionUsername(): string | null {
  try {
    return localStorage.getItem(KEYS.session);
  } catch {
    return null;
  }
}

export function saveSessionUsername(username: string | null) {
  try {
    if (username) localStorage.setItem(KEYS.session, username);
    else localStorage.removeItem(KEYS.session);
  } catch {
    // ignore
  }
}

export function loadSettings(): AppSettings {
  const merged = { ...DEFAULT_SETTINGS, ...readJSON<Partial<AppSettings>>(KEYS.settings, {}) };
  if ((merged.voicePack as string) === 'female_am') {
    merged.voicePack = 'custom_clips';
  }
  if (typeof merged.manualCallingEnabled !== 'boolean') {
    merged.manualCallingEnabled = false;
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
  if (!deck) {
    try {
      localStorage.removeItem(KEYS.customDeck);
    } catch {
      // ignore
    }
  } else {
    writeJSON(KEYS.customDeck, deck);
  }
}

export function isUsingCustomDeck(): boolean {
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
  if (!snapshot) {
    try {
      localStorage.removeItem(KEYS.activeGame);
    } catch {
      // ignore
    }
  } else {
    writeJSON(KEYS.activeGame, snapshot);
  }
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
  try {
    const existing = localStorage.getItem(KEYS.hallId);
    if (existing && /^HB-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(existing)) {
      return existing;
    }
  } catch {
    // ignore storage read error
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
  try {
    localStorage.setItem(KEYS.hallId, id);
  } catch {
    // ignore storage write error
  }
  return id;
}

