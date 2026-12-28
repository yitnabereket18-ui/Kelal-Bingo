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

export const IDB_NAME = 'kelal_happy_bingo_v1';
export const IDB_VERSION = 1;
export const IDB_STORE = 'kv';
export const BACKUP_FORMAT = 'KELAL_BACKUP_V1' as const;

export interface StorageErrorEvent {
  operation: 'open' | 'read' | 'write' | 'delete' | 'backup' | 'restore';
  key?: string;
  message: string;
  timestamp: string;
}

export interface BackupDataBundle {
  users: UserAccount[];
  settings: AppSettings;
  rounds: RoundRecord[];
  ledger: LedgerEntry[];
  ledgerAnchor?: LedgerAnchor | null;
  usedPkgs: UsedPackageRecord[];
  issuedPkgs: IssuedPackageRecord[];
  customDeck: Cartela[] | null;
  activeGame: ActiveGameSnapshot | null;
  hallId: string | null;
}

export interface BackupEnvelope {
  format: typeof BACKUP_FORMAT;
  version: 1;
  exportedAt: string;
  hallId: string;
  checksum: string;
  data: BackupDataBundle;
}

type ErrorListener = (err: StorageErrorEvent) => void;

const errorListeners = new Set<ErrorListener>();
let lastError: StorageErrorEvent | null = null;
let dbPromise: Promise<IDBDatabase> | null = null;

function emitError(ev: Omit<StorageErrorEvent, 'timestamp'>) {
  const full: StorageErrorEvent = { ...ev, timestamp: new Date().toISOString() };
  lastError = full;
  for (const listener of errorListeners) {
    try {
      listener(full);
    } catch {
      // ignore listener errors
    }
  }
}

export function onStorageError(listener: ErrorListener): () => void {
  errorListeners.add(listener);
  return () => {
    errorListeners.delete(listener);
  };
}

export function getLastStorageError(): StorageErrorEvent | null {
  return lastError;
}

export function clearLastStorageError() {
  lastError = null;
}

export function isIndexedDbAvailable(): boolean {
  return typeof globalThis !== 'undefined' && typeof globalThis.indexedDB !== 'undefined' && globalThis.indexedDB !== null;
}

function openDb(): Promise<IDBDatabase> {
  if (!isIndexedDbAvailable()) {
    return Promise.reject(new Error('IndexedDB is unavailable in this browser.'));
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    let req: IDBOpenDBRequest;
    try {
      req = globalThis.indexedDB.open(IDB_NAME, IDB_VERSION);
    } catch (err) {
      dbPromise = null;
      const msg = err instanceof Error ? err.message : 'Failed to open IndexedDB';
      emitError({ operation: 'open', message: msg });
      reject(err);
      return;
    }

    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };

    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };

    req.onerror = () => {
      dbPromise = null;
      const msg = req.error?.message || 'IndexedDB open request failed';
      emitError({ operation: 'open', message: msg });
      reject(new Error(msg));
    };

    req.onblocked = () => {
      emitError({
        operation: 'open',
        message: 'Database upgrade blocked by another open tab. Close extra tabs and reload.',
      });
    };
  });

  return dbPromise;
}

export async function idbGet<T>(
  key: string,
): Promise<{ found: true; value: T } | { found: false; readError?: boolean }> {
  if (!isIndexedDbAvailable()) return { found: false };
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(key);
      req.onsuccess = () => {
        if (req.result === undefined) resolve({ found: false });
        else resolve({ found: true, value: req.result as T });
      };
      req.onerror = () => reject(req.error || new Error(`Failed reading "${key}"`));
    });
  } catch (err) {
    emitError({
      operation: 'read',
      key,
      message: err instanceof Error ? err.message : `Failed to read "${key}" from IndexedDB.`,
    });
    return { found: false, readError: true };
  }
}

export async function idbSet<T>(key: string, value: T): Promise<boolean> {
  if (!isIndexedDbAvailable()) return false;
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put(value, key);
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error || new Error(`Write transaction aborted for "${key}"`));
      tx.onerror = () => reject(tx.error || new Error(`Failed saving "${key}" to IndexedDB`));
    });
    return true;
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    const isQuota = /quota|full|space/i.test(rawMsg);
    emitError({
      operation: 'write',
      key,
      message: isQuota
        ? 'Device storage is full — export a backup immediately and free disk space.'
        : `Failed saving "${key}" to IndexedDB: ${rawMsg}`,
    });
    return false;
  }
}

export async function idbDelete(key: string): Promise<boolean> {
  if (!isIndexedDbAvailable()) return false;
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.delete(key);
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error || new Error(`Delete transaction aborted for "${key}"`));
      tx.onerror = () => reject(tx.error || new Error(`Failed deleting "${key}" from IndexedDB`));
    });
    return true;
  } catch (err) {
    emitError({
      operation: 'delete',
      key,
      message: err instanceof Error ? err.message : `Failed deleting "${key}" from IndexedDB.`,
    });
    return false;
  }
}

export async function idbHealthCheck(): Promise<{
  ok: boolean;
  summary: string;
  keyCount: number;
  quotaUsedBytes: number | null;
  quotaLimitBytes: number | null;
}> {
  if (!isIndexedDbAvailable()) {
    return {
      ok: false,
      summary: 'IndexedDB not supported in this browser',
      keyCount: 0,
      quotaUsedBytes: null,
      quotaLimitBytes: null,
    };
  }
  try {
    const db = await openDb();
    const probeKey = '__health_probe__';
    const stamp = Date.now();

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(stamp, probeKey);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Health write failed'));
    });

    const keyCount = await new Promise<number>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).count();
      req.onsuccess = () => resolve(Math.max(0, req.result - 1));
      req.onerror = () => reject(req.error || new Error('Health count failed'));
    });

    let quotaUsedBytes: number | null = null;
    let quotaLimitBytes: number | null = null;
    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      try {
        const est = await navigator.storage.estimate();
        quotaUsedBytes = typeof est.usage === 'number' ? est.usage : null;
        quotaLimitBytes = typeof est.quota === 'number' ? est.quota : null;
      } catch {
        // ignore estimate failure
      }
    }

    return {
      ok: true,
      summary: `IndexedDB writable · ${keyCount} record store(s)`,
      keyCount,
      quotaUsedBytes,
      quotaLimitBytes,
    };
  } catch (err) {
    return {
      ok: false,
      summary: err instanceof Error ? err.message : 'IndexedDB health check failed',
      keyCount: 0,
      quotaUsedBytes: null,
      quotaLimitBytes: null,
    };
  }
}

async function computeBackupChecksum(data: BackupDataBundle): Promise<string> {
  if (typeof globalThis.crypto === 'undefined' || !globalThis.crypto.subtle) {
    throw new Error('Web Crypto SHA-256 is required for backup checksum verification.');
  }
  const canonical = JSON.stringify(data);
  const digest = await globalThis.crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`KELAL_BACKUP_V1|${canonical}`),
  );
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function buildBackupPayload(hallId: string, data: BackupDataBundle): Promise<BackupEnvelope> {
  const checksum = await computeBackupChecksum(data);
  return {
    format: BACKUP_FORMAT,
    version: 1,
    exportedAt: new Date().toISOString(),
    hallId,
    checksum,
    data,
  };
}

export async function validateAndParseBackup(
  rawText: string,
): Promise<{ ok: true; backup: BackupEnvelope } | { ok: false; error: string }> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'Backup file is not valid JSON.' };
  }
  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Backup file structure is invalid.' };
  }
  const env = parsed as Partial<BackupEnvelope>;
  if (env.format !== BACKUP_FORMAT || env.version !== 1 || !env.checksum || !env.data) {
    return { ok: false, error: 'Unsupported backup format. Expected a KELAL_BACKUP_V1 JSON file.' };
  }
  const d = env.data;
  if (
    !Array.isArray(d.users) ||
    !Array.isArray(d.rounds) ||
    !Array.isArray(d.ledger) ||
    !Array.isArray(d.usedPkgs) ||
    !Array.isArray(d.issuedPkgs) ||
    !d.settings ||
    typeof d.settings !== 'object'
  ) {
    return { ok: false, error: 'Backup file is missing required data collections.' };
  }
  const expected = await computeBackupChecksum(d);
  if (expected.toLowerCase() !== env.checksum.toLowerCase()) {
    return { ok: false, error: 'Backup checksum mismatch — this file may be corrupted or edited.' };
  }
  return { ok: true, backup: env as BackupEnvelope };
}

/**
 * Validate and normalize an active game snapshot recovered after power loss.
 * Guarantees safe PAUSED state, zero duplicate balls, and intact 1..75 draw partition.
 */
export function normalizeRecoveredActiveGame(
  snap: ActiveGameSnapshot | null | undefined,
): { snapshot: ActiveGameSnapshot | null; recoveredWarning: string | null } {
  if (!snap || snap.phase === 'PRE_GAME') {
    return { snapshot: null, recoveredWarning: null };
  }
  if (!Array.isArray(snap.calledNumbers) || !Array.isArray(snap.selectedCartelaIds)) {
    return {
      snapshot: null,
      recoveredWarning: 'Saved active round snapshot was corrupted and could not be restored.',
    };
  }

  const calledSeen = new Set<number>();
  const cleanCalled: number[] = [];
  for (const n of snap.calledNumbers) {
    if (Number.isInteger(n) && n >= 1 && n <= 75 && !calledSeen.has(n)) {
      calledSeen.add(n);
      cleanCalled.push(n);
    }
  }

  const cleanRemaining: number[] = [];
  const remSeen = new Set<number>();
  if (Array.isArray(snap.remainingNumbers)) {
    for (const n of snap.remainingNumbers) {
      if (Number.isInteger(n) && n >= 1 && n <= 75 && !calledSeen.has(n) && !remSeen.has(n)) {
        remSeen.add(n);
        cleanRemaining.push(n);
      }
    }
  }
  // Ensure every uncalled ball 1..75 is still in the draw queue even if power cut mid-write
  for (let n = 1; n <= 75; n++) {
    if (!calledSeen.has(n) && !remSeen.has(n)) {
      cleanRemaining.push(n);
    }
  }

  const warnings: string[] = [];
  if (cleanCalled.length !== snap.calledNumbers.length) {
    warnings.push('Duplicate or invalid ball entries were cleaned during recovery.');
  }
  if (Array.isArray(snap.remainingNumbers) && cleanRemaining.length !== snap.remainingNumbers.length) {
    warnings.push('Missing uncalled balls were restored to preserve the 75-ball draw queue.');
  }

  const safePhase =
    snap.phase === 'RUNNING' || snap.phase === 'SHUFFLING' ? ('PAUSED' as const) : snap.phase;

  return {
    snapshot: {
      ...snap,
      phase: safePhase,
      calledNumbers: cleanCalled,
      remainingNumbers: cleanRemaining,
      callLog: Array.isArray(snap.callLog) ? snap.callLog : [],
      auditLog: Array.isArray(snap.auditLog) ? snap.auditLog : [],
      deductedFee: Number.isFinite(snap.deductedFee) ? Math.max(0, snap.deductedFee!) : 0,
    },
    recoveredWarning: warnings.length > 0 ? warnings.join(' ') : null,
  };
}
