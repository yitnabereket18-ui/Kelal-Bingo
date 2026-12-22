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

export async function hashPassword(password: string): Promise<string> {
  return sha256Hex(`HB_PW|${password}`);
}

/** Seed default offline accounts on first launch so app is immediately usable */
export async function ensureSeedUsers(): Promise<UserAccount[]> {
  const existing = readJSON<UserAccount[]>(KEYS.users, []);
  if (existing.length > 0) return existing;

  const all200 = Array.from({ length: 200 }, (_, i) => i + 1);
  const starter50 = Array.from({ length: 50 }, (_, i) => i + 1);
  const now = new Date().toISOString();

  const seeded: UserAccount[] = [
    {
      username: 'bereket',
      passwordHash: await hashPassword('1234'),
      displayName: 'Bereket Hall',
      role: 'owner',
      balance: 20000,
      unlockedCartelas: all200,
      createdAt: now,
      active: true,
    },
    {
      username: 'client006',
      passwordHash: await hashPassword('1234'),
      displayName: 'Client 006',
      role: 'player',
      balance: 500,
      unlockedCartelas: starter50,
      createdAt: now,
      active: true,
    },
  ];
  writeJSON(KEYS.users, seeded);
  return seeded;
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

