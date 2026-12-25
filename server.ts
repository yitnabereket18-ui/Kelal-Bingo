import express, { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

// ---------------------------------------------------------------------------
// 1. Asymmetric ECDSA P-256 Developer Signing Keypair (Server-Only Private Key)
// ---------------------------------------------------------------------------
function initSigningKeys(): {
  privateKey: crypto.KeyObject;
  publicKey: crypto.KeyObject;
  publicJwk: JsonWebKey;
  codeSecret: Buffer;
  keyFingerprint: string;
  ephemeral: boolean;
} {
  const envPemRaw = process.env.DEVELOPER_PRIVATE_KEY_PEM?.trim();
  let privateKey: crypto.KeyObject | null = null;
  let publicKey: crypto.KeyObject | null = null;
  let ephemeral = false;

  if (envPemRaw) {
    try {
      const stripped = envPemRaw.replace(/^["']|["']$/g, '').trim();
      const normalizedPem = stripped.replace(/\\r\\n/g, '\n').replace(/\\n/g, '\n').replace(/\r\n/g, '\n');
      if (!/-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/.test(normalizedPem)) {
        throw new Error('Value is not a PEM-encoded private key');
      }
      const parsedPriv = crypto.createPrivateKey({ key: normalizedPem, format: 'pem' });
      const parsedPub = crypto.createPublicKey(parsedPriv);
      if (
        parsedPriv.asymmetricKeyType !== 'ec' ||
        (parsedPriv.asymmetricKeyDetails?.namedCurve &&
          parsedPriv.asymmetricKeyDetails.namedCurve !== 'prime256v1')
      ) {
        throw new Error(`Expected EC prime256v1 (P-256) key, received ${parsedPriv.asymmetricKeyType}`);
      }
      privateKey = parsedPriv;
      publicKey = parsedPub;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(
        `[License] Ignoring invalid DEVELOPER_PRIVATE_KEY_PEM (${msg}). Falling back to ephemeral in-memory ECDSA P-256 keypair.`,
      );
    }
  }

  if (!privateKey || !publicKey) {
    const pair = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    privateKey = pair.privateKey;
    publicKey = pair.publicKey;
    ephemeral = true;
    console.warn(
      isProd
        ? '[License] DEVELOPER_PRIVATE_KEY_PEM is missing or invalid. Server will start, but package signing/code verification endpoints are disabled (503) until a valid EC P-256 PEM key is configured.'
        : '[License] DEV ONLY: Generated ephemeral ECDSA P-256 signing keypair in memory. Set DEVELOPER_PRIVATE_KEY_PEM for persistent keys.',
    );
  }

  const publicJwk = publicKey.export({ format: 'jwk' }) as JsonWebKey;
  const derPriv = privateKey.export({ format: 'der', type: 'pkcs8' });
  const codeSecret = crypto.createHmac('sha256', derPriv).update('HB_CODE_HMAC_V2').digest();
  const derPub = publicKey.export({ format: 'der', type: 'spki' });
  const keyFingerprint = crypto.createHash('sha256').update(derPub).digest('hex').slice(0, 16).toUpperCase();

  return { privateKey, publicKey, publicJwk, codeSecret, keyFingerprint, ephemeral };
}

const SIGNING = initSigningKeys();
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? Buffer.from(process.env.SESSION_SECRET, 'utf8')
    : crypto.randomBytes(32);

function signCanonicalPayload(canonical: string): string {
  const sig = crypto.sign('sha256', Buffer.from(canonical, 'utf8'), {
    key: SIGNING.privateKey,
    dsaEncoding: 'ieee-p1363',
  });
  return sig.toString('base64url');
}

function randomCode(prefix: string, len = 8): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(len);
  let part = '';
  for (let i = 0; i < len; i++) {
    part += alphabet[bytes[i] % alphabet.length];
  }
  return prefix ? `${prefix}-${part}` : part;
}

function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a, 'utf8');
  const bb = Buffer.from(b, 'utf8');
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

// ---------------------------------------------------------------------------
// 2. Persistent Server-Only Store & Rate Limiting (outside public/ and dist/)
// ---------------------------------------------------------------------------
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'data'));
const ADMIN_AUTH_FILE = path.join(DATA_DIR, 'admin-auth.json');
const USED_PACKAGES_FILE = path.join(DATA_DIR, 'used-packages.json');

function ensureDataDir() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
    }
  } catch {
    // Ignore if filesystem is read-only; falls back to in-memory only
  }
}

function writeJsonAtomic(filePath: string, data: unknown) {
  try {
    ensureDataDir();
    const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { mode: 0o600 });
    fs.renameSync(tmp, filePath);
  } catch (err) {
    console.warn(`[Store] Could not persist ${path.basename(filePath)}:`, err instanceof Error ? err.message : err);
  }
}

function readJsonFile<T>(filePath: string): T | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
  } catch {
    return null;
  }
}

const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function checkRateLimit(bucket: string, key: string, maxRequests: number, windowMs: number): boolean {
  const fullKey = `${bucket}:${key}`;
  const now = Date.now();
  const rec = rateBuckets.get(fullKey);
  if (!rec || rec.resetAt < now) {
    if (rateBuckets.size > 10_000) {
      for (const [k, v] of rateBuckets.entries()) {
        if (v.resetAt < now) rateBuckets.delete(k);
      }
    }
    rateBuckets.set(fullKey, { count: 1, resetAt: now + windowMs });
    return false;
  }
  rec.count += 1;
  return rec.count > maxRequests;
}

function getClientIp(req: Request): string {
  return req.ip || req.socket.remoteAddress || 'unknown';
}

// ---------------------------------------------------------------------------
// 3. Developer Admin Authentication (Env Passkey or Protected First-Run Claim)
// ---------------------------------------------------------------------------
interface ClaimedCredential {
  saltHex: string;
  hashHex: string;
  claimedAt?: string;
}

let claimedAdminCredential: ClaimedCredential | null = (() => {
  const loaded = readJsonFile<ClaimedCredential>(ADMIN_AUTH_FILE);
  if (loaded && typeof loaded.saltHex === 'string' && typeof loaded.hashHex === 'string') {
    return loaded;
  }
  return null;
})();

const revokedTokenIds = new Set<string>();
const TOKEN_TTL_MS = 4 * 60 * 60 * 1000; // 4 hours

function getEnvPasskey(): string | null {
  const raw = process.env.DEVELOPER_ADMIN_PASSKEY?.trim();
  return raw && raw.length >= 8 ? raw : null;
}

function getEnvSetupToken(): string | null {
  const raw = process.env.DEVELOPER_SETUP_TOKEN?.trim();
  return raw && raw.length >= 8 ? raw : null;
}

function hashPasswordScrypt(password: string, saltHex: string): string {
  return crypto
    .scryptSync(password, Buffer.from(saltHex, 'hex'), 32, { N: 16384, r: 8, p: 1 })
    .toString('hex');
}

function issueAdminToken(): { token: string; expiresAt: string } {
  const jti = crypto.randomBytes(12).toString('hex');
  const exp = Date.now() + TOKEN_TTL_MS;
  const payload = Buffer.from(JSON.stringify({ sub: 'developer', jti, exp }), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return {
    token: `${payload}.${sig}`,
    expiresAt: new Date(exp).toISOString(),
  };
}

function verifyAdminToken(token: string): { ok: true; jti: string } | { ok: false } {
  const parts = token.split('.');
  if (parts.length !== 2) return { ok: false };
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  if (!safeEqual(sig, expectedSig)) return { ok: false };
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      sub?: string;
      jti?: string;
      exp?: number;
    };
    if (parsed.sub !== 'developer' || !parsed.jti || !parsed.exp) return { ok: false };
    if (parsed.exp < Date.now()) return { ok: false };
    if (revokedTokenIds.has(parsed.jti)) return { ok: false };
    return { ok: true, jti: parsed.jti };
  } catch {
    return { ok: false };
  }
}

function requireDeveloperAuth(req: Request, res: Response, next: NextFunction) {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Developer authentication required. Please sign in.' });
    return;
  }
  const token = auth.slice(7).trim();
  const check = verifyAdminToken(token);
  if (!check.ok) {
    res.status(401).json({ error: 'Your developer session expired or is invalid. Please sign in again.' });
    return;
  }
  (req as Request & { devJti?: string }).devJti = check.jti;
  next();
}

// Simple in-memory rate limit for admin login attempts
const loginAttempts = new Map<string, { count: number; resetAt: number }>();
function isLoginRateLimited(ip: string): boolean {
  const now = Date.now();
  const rec = loginAttempts.get(ip);
  if (!rec || rec.resetAt < now) {
    loginAttempts.set(ip, { count: 1, resetAt: now + 5 * 60 * 1000 });
    return false;
  }
  rec.count += 1;
  return rec.count > 12;
}

// Track used recharge codes & packages server-side (persisted to disk, bounded)
const serverUsedPackages = new Map<string, string>(
  Object.entries(readJsonFile<Record<string, string>>(USED_PACKAGES_FILE) || {}),
);

function recordServerUsedPackage(pkgId: string, hallId: string) {
  if (serverUsedPackages.size > 20000) {
    const firstKey = serverUsedPackages.keys().next().value;
    if (firstKey) serverUsedPackages.delete(firstKey);
  }
  serverUsedPackages.set(pkgId, `${hallId}|${new Date().toISOString()}`);
  writeJsonAtomic(USED_PACKAGES_FILE, Object.fromEntries(serverUsedPackages.entries()));
}

function verifySignedPackagePayload(pkg: unknown): { ok: true; pkgId: string; hallId: string } | { ok: false; error: string } {
  if (!pkg || typeof pkg !== 'object') {
    return { ok: false, error: 'Missing signed package payload.' };
  }
  const p = pkg as Record<string, unknown>;
  const format = typeof p.format === 'string' ? p.format : '';
  const pkgId = typeof p.pkgId === 'string' ? p.pkgId.trim() : '';
  const issuedAt = typeof p.issuedAt === 'string' ? p.issuedAt : '';
  const signature = typeof p.signature === 'string' ? p.signature : '';
  const hall = typeof p.hallId === 'string' && p.hallId.trim() ? p.hallId.trim().toUpperCase() : '*';
  const expiresAt = typeof p.expiresAt === 'string' ? p.expiresAt : '';

  if (p.alg !== 'ECDSA-P256' || !pkgId || !issuedAt || !signature) {
    return { ok: false, error: 'Package is missing signature metadata.' };
  }

  let canonical = '';
  if (format === 'HAPPY_BINGO_KMTF_V1') {
    const targetUsername = typeof p.targetUsername === 'string' ? p.targetUsername : '';
    const cartelaIds = Array.isArray(p.cartelaIds) ? p.cartelaIds.map(Number) : [];
    if (!targetUsername || cartelaIds.length === 0) return { ok: false, error: 'Invalid .kmtf fields.' };
    canonical = `KMTF2|${pkgId}|${issuedAt}|${targetUsername}|${hall}|${cartelaIds.join(',')}|${expiresAt}`;
  } else if (format === 'HAPPY_BINGO_BMN_V1') {
    const targetUsername = typeof p.targetUsername === 'string' ? p.targetUsername : '';
    const coins = Number(p.coins);
    if (!targetUsername || !Number.isFinite(coins) || coins <= 0) return { ok: false, error: 'Invalid .bmn fields.' };
    canonical = `BMN2|${pkgId}|${issuedAt}|${targetUsername}|${hall}|${coins}|${expiresAt}`;
  } else if (format === 'HAPPY_BINGO_HBA_V1') {
    const username = typeof p.username === 'string' ? p.username : '';
    const initialCoins = Number(p.initialCoins);
    const initialCartelas = Array.isArray(p.initialCartelas) ? p.initialCartelas.map(Number) : [];
    if (!username || !Number.isFinite(initialCoins) || initialCoins < 0) return { ok: false, error: 'Invalid .hba fields.' };
    canonical = `HBA2|${pkgId}|${issuedAt}|${username}|${hall}|${initialCoins}|${initialCartelas.join(',')}`;
  } else {
    return { ok: false, error: 'Unsupported package format.' };
  }

  try {
    const sigBuf = Buffer.from(signature, 'base64url');
    if (sigBuf.length !== 64) return { ok: false, error: 'Invalid signature length.' };
    const valid = crypto.verify(
      'sha256',
      Buffer.from(canonical, 'utf8'),
      { key: SIGNING.publicKey, dsaEncoding: 'ieee-p1363' },
      sigBuf,
    );
    if (!valid) return { ok: false, error: 'Package signature does not match this server key.' };
    return { ok: true, pkgId, hallId: hall };
  } catch {
    return { ok: false, error: 'Could not verify package signature.' };
  }
}

function normalizeHallId(raw: unknown): string {
  if (typeof raw !== 'string') return '*';
  const trimmed = raw.trim().toUpperCase();
  if (!trimmed || trimmed === '*') return '*';
  if (/^HB-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(trimmed)) return trimmed;
  return '*';
}

function isStrictHallId(raw: unknown): raw is string {
  return typeof raw === 'string' && /^HB-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(raw.trim().toUpperCase());
}

function sanitizeNote(raw: unknown, maxLen = 120): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\r\n\t]/g, ' ').trim().slice(0, maxLen);
}

function sanitizeUsername(raw: unknown, allowWildcard = false): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().toLowerCase();
  if (allowWildcard && (trimmed === '' || trimmed === '*')) return '*';
  if (!/^[a-z0-9_.-]{3,32}$/.test(trimmed)) return null;
  return trimmed;
}

function computeCodeSig(coins: number, hallShort: string, nonce: string): string {
  return crypto
    .createHmac('sha256', SIGNING.codeSecret)
    .update(`HB2|${coins}|${hallShort}|${nonce}`)
    .digest('hex')
    .slice(0, 12)
    .toUpperCase();
}

function hallShortId(hallId: string): string {
  if (hallId === '*') return 'ALL';
  const stripped = hallId.replace(/^HB-/, '').replace(/[^A-Z0-9]/g, '');
  return stripped.slice(0, 8) || 'ALL';
}

// ---------------------------------------------------------------------------
// 3. Host-Locked Read-Only Live Spectator Rooms (In-Memory, Bounded + TTL)
// ---------------------------------------------------------------------------
interface LastFinishedRoundSummary {
  roundNumber: number;
  dateKey: string;
  winningCardIds: number[];
  winningPattern: string | null;
  finishedAt: string;
}

interface LiveRoomSnapshot {
  roomCode: string;
  hallName: string;
  hallLogoDataUrl: string | null;
  phase: 'PRE_GAME' | 'SHUFFLING' | 'RUNNING' | 'PAUSED' | 'WINNER_SHOWN';
  roundNumber: number;
  roundDate: string;
  roundStartedAt: string | null;
  calledNumbers: number[];
  selectedCount: number;
  stakePerCard: number;
  deductionPercent: number;
  patternMode:
    | 'any_line'
    | 'two_lines'
    | 'four_corners'
    | 'x_pattern'
    | 't_pattern'
    | 'plus_pattern'
    | 'line_or_corners'
    | 'full_house';
  winningCardIds: number[];
  winningPattern: string | null;
  lastFinishedRound: LastFinishedRoundSummary | null;
  showAmharicNicknames: boolean;
  updatedAt: string;
}

interface LiveRoomRecord {
  hostSecret: string;
  createdAt: number;
  expiresAt: number;
  snapshot: LiveRoomSnapshot;
}

const liveRooms = new Map<string, LiveRoomRecord>();
const ROOM_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const MAX_ROOMS = 200;

function pruneExpiredRooms() {
  const now = Date.now();
  for (const [code, rec] of liveRooms.entries()) {
    if (rec.expiresAt < now) liveRooms.delete(code);
  }
}

function generateRoomCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 10; attempt++) {
    const bytes = crypto.randomBytes(6);
    let code = '';
    for (let i = 0; i < 6; i++) code += alphabet[bytes[i] % alphabet.length];
    if (!liveRooms.has(code)) return code;
  }
  return randomCode('', 6);
}

// ---------------------------------------------------------------------------
// 4. Dedicated v1beta Gemini 3.8 TTS Client
// ---------------------------------------------------------------------------
const audioAi = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' },
      },
    })
  : null;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Basic security headers for API responses
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // ---- License Public Key (safe to expose publicly) ----
  app.get('/api/license/public-key', (_req, res) => {
    res.json({
      alg: 'ECDSA-P256',
      hash: 'SHA-256',
      jwk: SIGNING.publicJwk,
      fingerprint: SIGNING.keyFingerprint,
      ephemeral: SIGNING.ephemeral,
    });
  });

  // ---- Developer Admin Auth Routes ----
  app.get('/api/admin/status', (_req, res) => {
    const configuredViaEnv = getEnvPasskey() !== null;
    const setupTokenRequired = getEnvSetupToken() !== null;
    const claimingDisabledInProd = isProd && !configuredViaEnv && !setupTokenRequired;
    res.json({
      configuredViaEnv,
      needsSetup: !configuredViaEnv && claimedAdminCredential === null && !claimingDisabledInProd,
      setupTokenRequired,
      claimingDisabledInProd,
      keyFingerprint: SIGNING.keyFingerprint,
      ephemeralKey: SIGNING.ephemeral,
      usedPackagesCount: serverUsedPackages.size,
    });
  });

  app.post('/api/admin/claim', (req, res) => {
    const ip = getClientIp(req);
    if (checkRateLimit('admin_claim', ip, 10, 10 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many setup attempts. Please wait and try again.' });
      return;
    }
    if (getEnvPasskey() !== null || claimedAdminCredential !== null) {
      res.status(409).json({ error: 'Developer password is already configured.' });
      return;
    }
    const envSetupToken = getEnvSetupToken();
    if (envSetupToken !== null) {
      const provided =
        typeof req.body?.setupToken === 'string'
          ? req.body.setupToken.trim()
          : typeof req.headers['x-setup-token'] === 'string'
            ? req.headers['x-setup-token'].trim()
            : '';
      if (!provided || !safeEqual(provided, envSetupToken)) {
        res.status(403).json({ error: 'Valid DEVELOPER_SETUP_TOKEN is required to claim first-run setup.' });
        return;
      }
    } else if (isProd) {
      res.status(403).json({
        error: 'First-run claiming is disabled in production. Set DEVELOPER_ADMIN_PASSKEY or DEVELOPER_SETUP_TOKEN.',
      });
      return;
    }

    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Developer password must be between 8 and 128 characters.' });
      return;
    }
    const saltHex = crypto.randomBytes(16).toString('hex');
    const hashHex = hashPasswordScrypt(password, saltHex);
    claimedAdminCredential = { saltHex, hashHex, claimedAt: new Date().toISOString() };
    writeJsonAtomic(ADMIN_AUTH_FILE, claimedAdminCredential);
    const session = issueAdminToken();
    res.json({ ok: true, ...session });
  });

  app.post('/api/admin/login', (req, res) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    if (isLoginRateLimited(ip)) {
      res.status(429).json({ error: 'Too many login attempts. Please wait a few minutes and try again.' });
      return;
    }
    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    if (!password) {
      res.status(400).json({ error: 'Please enter the developer password.' });
      return;
    }

    const envPasskey = getEnvPasskey();
    let valid = false;
    if (envPasskey !== null) {
      const expectedHash = crypto.createHash('sha256').update(envPasskey).digest('hex');
      const givenHash = crypto.createHash('sha256').update(password).digest('hex');
      valid = safeEqual(expectedHash, givenHash);
    } else if (claimedAdminCredential !== null) {
      const computed = hashPasswordScrypt(password, claimedAdminCredential.saltHex);
      valid = safeEqual(computed, claimedAdminCredential.hashHex);
    } else {
      res.status(409).json({ error: 'Developer password has not been set up yet.' });
      return;
    }

    if (!valid) {
      res.status(401).json({ error: 'Incorrect developer password.' });
      return;
    }
    loginAttempts.delete(ip);
    const session = issueAdminToken();
    res.json({ ok: true, ...session });
  });

  app.post('/api/admin/logout', requireDeveloperAuth, (req, res) => {
    const jti = (req as Request & { devJti?: string }).devJti;
    if (jti) {
      if (revokedTokenIds.size > 5000) revokedTokenIds.clear();
      revokedTokenIds.add(jti);
    }
    res.json({ ok: true });
  });

  const requirePersistentSigningKey = (_req: Request, res: Response, next: NextFunction) => {
    if (isProd && SIGNING.ephemeral) {
      res.status(503).json({
        ok: false,
        error: 'Signing is disabled until a valid DEVELOPER_PRIVATE_KEY_PEM (EC P-256 PEM) is configured on the server.',
      });
      return;
    }
    next();
  };

  // ---- Protected Developer Package Signing Routes ----
  app.post('/api/admin/sign/kmtf', requireDeveloperAuth, requirePersistentSigningKey, (req, res) => {
    const targetUsername = sanitizeUsername(req.body?.targetUsername ?? '*', true);
    if (!targetUsername) {
      res.status(400).json({ error: 'Target username must be "*" or 3-32 letters/numbers.' });
      return;
    }
    const rawIds: unknown[] = Array.isArray(req.body?.cartelaIds) ? req.body.cartelaIds : [];
    const sortedIds = Array.from(
      new Set(rawIds.map((v) => Number(v)).filter((n) => Number.isInteger(n) && n >= 1 && n <= 200)),
    ).sort((a, b) => a - b);

    if (sortedIds.length === 0) {
      res.status(400).json({ error: 'Select at least one valid cartela ID (1-200).' });
      return;
    }

    const hallId = normalizeHallId(req.body?.hallId);
    const label = sanitizeNote(req.body?.label, 80) || `${sortedIds.length} Cartelas`;
    const commissionNote = sanitizeNote(req.body?.commissionNote, 120) || undefined;
    const expiresDays = Number(req.body?.expiresDays);
    const expiresAt =
      Number.isFinite(expiresDays) && expiresDays > 0 && expiresDays <= 3650
        ? new Date(Date.now() + expiresDays * 86400_000).toISOString()
        : undefined;

    const pkgId = randomCode('KMTF');
    const issuedAt = new Date().toISOString();
    const canonical = `KMTF2|${pkgId}|${issuedAt}|${targetUsername}|${hallId}|${sortedIds.join(',')}|${expiresAt ?? ''}`;
    const signature = signCanonicalPayload(canonical);

    res.json({
      format: 'HAPPY_BINGO_KMTF_V1',
      alg: 'ECDSA-P256',
      pkgId,
      issuedAt,
      targetUsername,
      hallId,
      cartelaIds: sortedIds,
      label,
      commissionNote,
      expiresAt,
      signature,
    });
  });

  app.post('/api/admin/sign/bmn', requireDeveloperAuth, requirePersistentSigningKey, (req, res) => {
    const targetUsername = sanitizeUsername(req.body?.targetUsername ?? '*', true);
    if (!targetUsername) {
      res.status(400).json({ error: 'Target username must be "*" or 3-32 letters/numbers.' });
      return;
    }
    const coins = Math.round(Number(req.body?.coins));
    if (!Number.isFinite(coins) || coins < 1 || coins > 10_000_000) {
      res.status(400).json({ error: 'Coin amount must be a whole number between 1 and 10,000,000.' });
      return;
    }

    const hallId = normalizeHallId(req.body?.hallId);
    const label = sanitizeNote(req.body?.label, 80) || `${coins.toLocaleString()} ETB Recharge`;
    const commissionNote = sanitizeNote(req.body?.commissionNote, 120) || undefined;
    const expiresDays = Number(req.body?.expiresDays);
    const expiresAt =
      Number.isFinite(expiresDays) && expiresDays > 0 && expiresDays <= 3650
        ? new Date(Date.now() + expiresDays * 86400_000).toISOString()
        : undefined;

    const pkgId = randomCode('BMN');
    const issuedAt = new Date().toISOString();
    const canonical = `BMN2|${pkgId}|${issuedAt}|${targetUsername}|${hallId}|${coins}|${expiresAt ?? ''}`;
    const signature = signCanonicalPayload(canonical);

    res.json({
      format: 'HAPPY_BINGO_BMN_V1',
      alg: 'ECDSA-P256',
      pkgId,
      issuedAt,
      targetUsername,
      hallId,
      coins,
      label,
      commissionNote,
      expiresAt,
      signature,
    });
  });

  app.post('/api/admin/sign/code', requireDeveloperAuth, requirePersistentSigningKey, (req, res) => {
    const coins = Math.round(Number(req.body?.coins));
    if (!Number.isFinite(coins) || coins < 10 || coins > 10_000_000) {
      res.status(400).json({ error: 'Amount must be between 10 and 10,000,000 ETB.' });
      return;
    }
    const hallId = normalizeHallId(req.body?.hallId);
    const hallShort = hallShortId(hallId);
    const nonce = randomCode('', 6);
    const sig12 = computeCodeSig(coins, hallShort, nonce);
    const code = `HB2-${coins}-${hallShort}-${nonce}-${sig12}`;
    const commissionNote = sanitizeNote(req.body?.commissionNote, 120) || undefined;

    res.json({
      code,
      pkgId: `CODE2-${coins}-${hallShort}-${nonce}`,
      coins,
      hallId,
      commissionNote,
      issuedAt: new Date().toISOString(),
    });
  });

  app.post('/api/admin/sign/hba', requireDeveloperAuth, requirePersistentSigningKey, (req, res) => {
    const username = sanitizeUsername(req.body?.username, false);
    if (!username) {
      res.status(400).json({ error: 'Username must be 3-32 lowercase letters, numbers, dots, or underscores.' });
      return;
    }
    const displayName = sanitizeNote(req.body?.displayName, 60) || username;
    const initialCoins = Math.round(Number(req.body?.initialCoins));
    if (!Number.isFinite(initialCoins) || initialCoins < 0 || initialCoins > 10_000_000) {
      res.status(400).json({ error: 'Starting coins must be between 0 and 10,000,000.' });
      return;
    }
    const rawIds: unknown[] = Array.isArray(req.body?.initialCartelas) ? req.body.initialCartelas : [];
    const initialCartelas = Array.from(
      new Set(rawIds.map((v) => Number(v)).filter((n) => Number.isInteger(n) && n >= 1 && n <= 200)),
    ).sort((a, b) => a - b);

    const hallId = normalizeHallId(req.body?.hallId);
    const commissionNote = sanitizeNote(req.body?.commissionNote, 120) || undefined;
    const pkgId = randomCode('HBA');
    const issuedAt = new Date().toISOString();
    const canonical = `HBA2|${pkgId}|${issuedAt}|${username}|${hallId}|${initialCoins}|${initialCartelas.join(',')}`;
    const signature = signCanonicalPayload(canonical);

    res.json({
      format: 'HAPPY_BINGO_HBA_V1',
      alg: 'ECDSA-P256',
      pkgId,
      issuedAt,
      username,
      displayName,
      hallId,
      initialCoins,
      initialCartelas,
      commissionNote,
      signature,
    });
  });

  // ---- Server Verification for Compact Recharge Codes & Online Replay Guard ----
  app.post('/api/packages/verify-code', requirePersistentSigningKey, (req, res) => {
    if (checkRateLimit('verify_code', getClientIp(req), 20, 5 * 60 * 1000)) {
      res.status(429).json({ ok: false, error: 'Too many code verification attempts. Please wait.' });
      return;
    }
    const rawCode = typeof req.body?.code === 'string' ? req.body.code : '';
    const clientHallId = normalizeHallId(req.body?.hallId);
    const normalized = rawCode.trim().toUpperCase().replace(/\s+/g, '');
    const match = /^HB2-(\d+)-(ALL|[A-Z0-9]{1,8})-([A-Z0-9]{6})-([A-F0-9]{12})$/.exec(normalized);
    if (!match) {
      res.status(400).json({
        ok: false,
        error: 'Invalid recharge code format. Expected a developer-issued HB2-... code.',
      });
      return;
    }
    const coins = Number(match[1]);
    const hallShort = match[2];
    const nonce = match[3];
    const providedSig = match[4];

    if (!Number.isFinite(coins) || coins < 10 || coins > 10_000_000) {
      res.status(400).json({ ok: false, error: 'Invalid coin amount inside code.' });
      return;
    }

    const expectedSig = computeCodeSig(coins, hallShort, nonce);
    if (!safeEqual(expectedSig, providedSig)) {
      res.status(403).json({
        ok: false,
        error: 'This code was not signed by the authorized developer. Please contact support.',
      });
      return;
    }

    if (hallShort !== 'ALL') {
      const clientShort = hallShortId(clientHallId);
      if (clientShort !== hallShort) {
        res.status(403).json({
          ok: false,
          error: 'This recharge code is locked to a different Hall Device ID.',
        });
        return;
      }
    }

    const pkgId = `CODE2-${coins}-${hallShort}-${nonce}`;
    if (serverUsedPackages.has(pkgId)) {
      res.status(409).json({ ok: false, error: 'This recharge code has already been redeemed.' });
      return;
    }

    recordServerUsedPackage(pkgId, clientHallId);
    res.json({ ok: true, coins, pkgId, normalizedCode: normalized });
  });

  app.post('/api/packages/mark-used', (req, res) => {
    if (checkRateLimit('mark_used', getClientIp(req), 30, 5 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many requests. Please wait.' });
      return;
    }
    if (!isStrictHallId(req.body?.hallId)) {
      res.status(400).json({ error: 'A valid Hall Device ID (HB-XXXX-XXXX) is required.' });
      return;
    }
    const hallId = req.body.hallId.trim().toUpperCase();

    // Allow either authenticated developer Bearer token OR cryptographically verified signed package payload
    const authHeader = req.headers.authorization;
    const isDevAuthed =
      typeof authHeader === 'string' && authHeader.startsWith('Bearer ') && verifyAdminToken(authHeader.slice(7).trim()).ok;

    let verifiedPkgId = '';
    if (isDevAuthed) {
      const rawId = typeof req.body?.pkgId === 'string' ? req.body.pkgId.trim().slice(0, 64) : '';
      if (!/^(KMTF|BMN|HBA|CODE2)-[A-Z0-9-]+$/.test(rawId)) {
        res.status(400).json({ error: 'Invalid package ID format.' });
        return;
      }
      verifiedPkgId = rawId;
    } else {
      const verified = verifySignedPackagePayload(req.body?.pkg);
      if (!verified.ok) {
        res.status(403).json({ error: `Refused unsigned mark-used request: ${verified.error}` });
        return;
      }
      verifiedPkgId = verified.pkgId;
    }

    if (serverUsedPackages.has(verifiedPkgId)) {
      res.json({ ok: true, alreadyUsed: true });
      return;
    }
    recordServerUsedPackage(verifiedPkgId, hallId);
    res.json({ ok: true, alreadyUsed: false });
  });

  // ---- Read-Only Live Spectator Room Endpoints ----
  app.post('/api/live/create', (req, res) => {
    if (checkRateLimit('live_create', getClientIp(req), 15, 10 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many live rooms created recently. Please wait.' });
      return;
    }
    if (!isStrictHallId(req.body?.hallId)) {
      res.status(400).json({ error: 'A valid Hall Device ID (HB-XXXX-XXXX) is required to open a live room.' });
      return;
    }
    pruneExpiredRooms();
    if (liveRooms.size >= MAX_ROOMS) {
      res.status(429).json({ error: 'Live spectator room capacity reached. Try again later.' });
      return;
    }
    const roomCode = generateRoomCode();
    const hostSecret = crypto.randomBytes(24).toString('hex');
    const hallName = sanitizeNote(req.body?.hallName, 60) || 'Kelal Bingo';
    const rawLogo = typeof req.body?.hallLogoDataUrl === 'string' ? req.body.hallLogoDataUrl : null;
    const hallLogoDataUrl =
      rawLogo && /^data:image\/(png|jpeg|webp);base64,/i.test(rawLogo) && rawLogo.length < 350_000
        ? rawLogo
        : null;

    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const snapshot: LiveRoomSnapshot = {
      roomCode,
      hallName,
      hallLogoDataUrl,
      phase: 'PRE_GAME',
      roundNumber: 1,
      roundDate: nowIso.slice(0, 10),
      roundStartedAt: null,
      calledNumbers: [],
      selectedCount: 0,
      stakePerCard: 0,
      deductionPercent: 20,
      patternMode: 'any_line',
      winningCardIds: [],
      winningPattern: null,
      lastFinishedRound: null,
      showAmharicNicknames: true,
      updatedAt: nowIso,
    };

    liveRooms.set(roomCode, {
      hostSecret,
      createdAt: now,
      expiresAt: now + ROOM_TTL_MS,
      snapshot,
    });

    res.json({ roomCode, hostSecret, snapshot });
  });

  app.post('/api/live/update', (req, res) => {
    if (checkRateLimit('live_update', getClientIp(req), 180, 60 * 1000)) {
      res.status(429).json({ error: 'Rate limit exceeded for live updates.' });
      return;
    }
    const roomCode = typeof req.body?.roomCode === 'string' ? req.body.roomCode.trim().toUpperCase() : '';
    const authHeader = req.headers.authorization;
    const bearerSecret = typeof authHeader === 'string' && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const hostSecret = bearerSecret || (typeof req.body?.hostSecret === 'string' ? req.body.hostSecret.trim() : '');
    const rec = liveRooms.get(roomCode);
    if (!rec || rec.expiresAt < Date.now()) {
      res.status(404).json({ error: 'Live room not found or expired.' });
      return;
    }
    if (!hostSecret || !safeEqual(rec.hostSecret, hostSecret)) {
      res.status(403).json({ error: 'Unauthorized room update.' });
      return;
    }

    const allowedPhases = new Set(['PRE_GAME', 'SHUFFLING', 'RUNNING', 'PAUSED', 'WINNER_SHOWN']);
    const allowedPatterns = new Set([
      'any_line',
      'two_lines',
      'four_corners',
      'x_pattern',
      't_pattern',
      'plus_pattern',
      'line_or_corners',
      'full_house',
    ]);

    const phase = allowedPhases.has(req.body?.phase) ? req.body.phase : rec.snapshot.phase;
    const patternMode = allowedPatterns.has(req.body?.patternMode) ? req.body.patternMode : rec.snapshot.patternMode;
    const calledNumbers = Array.isArray(req.body?.calledNumbers)
      ? Array.from(
          new Set<number>(
            req.body.calledNumbers
              .map((n: unknown) => Number(n))
              .filter((n: number) => Number.isInteger(n) && n >= 1 && n <= 75),
          ),
        ).slice(0, 75)
      : rec.snapshot.calledNumbers;

    const winningCardIds = Array.isArray(req.body?.winningCardIds)
      ? Array.from(
          new Set<number>(
            req.body.winningCardIds
              .map((n: unknown) => Number(n))
              .filter((n: number) => Number.isInteger(n) && n >= 1 && n <= 200),
          ),
        ).slice(0, 50)
      : rec.snapshot.winningCardIds;

    const rawRoundDate = typeof req.body?.roundDate === 'string' ? req.body.roundDate.trim() : '';
    const roundDate = /^\d{4}-\d{2}-\d{2}$/.test(rawRoundDate)
      ? rawRoundDate
      : rec.snapshot.roundDate || new Date().toISOString().slice(0, 10);

    const rawStartedAt = req.body?.roundStartedAt;
    const roundStartedAt =
      rawStartedAt === null
        ? null
        : typeof rawStartedAt === 'string' && rawStartedAt.length <= 40 && !Number.isNaN(Date.parse(rawStartedAt))
          ? rawStartedAt
          : rec.snapshot.roundStartedAt;

    let lastFinishedRound = rec.snapshot.lastFinishedRound;
    if (req.body?.lastFinishedRound === null) {
      lastFinishedRound = null;
    } else if (req.body?.lastFinishedRound && typeof req.body.lastFinishedRound === 'object') {
      const lfr = req.body.lastFinishedRound as Record<string, unknown>;
      const lfrDate = typeof lfr.dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(lfr.dateKey.trim())
        ? lfr.dateKey.trim()
        : roundDate;
      const lfrFinishedAt =
        typeof lfr.finishedAt === 'string' && lfr.finishedAt.length <= 40 && !Number.isNaN(Date.parse(lfr.finishedAt))
          ? lfr.finishedAt
          : new Date().toISOString();
      const lfrWinningCardIds = Array.isArray(lfr.winningCardIds)
        ? Array.from(
            new Set<number>(
              lfr.winningCardIds
                .map((n: unknown) => Number(n))
                .filter((n: number) => Number.isInteger(n) && n >= 1 && n <= 200),
            ),
          ).slice(0, 50)
        : [];
      lastFinishedRound = {
        roundNumber: Math.max(1, Math.min(99999, Math.round(Number(lfr.roundNumber ?? 1)))),
        dateKey: lfrDate,
        winningCardIds: lfrWinningCardIds,
        winningPattern: sanitizeNote(lfr.winningPattern, 60) || null,
        finishedAt: lfrFinishedAt,
      };
    }

    const hallName = sanitizeNote(req.body?.hallName, 60) || rec.snapshot.hallName;
    const rawLogo = req.body?.hallLogoDataUrl;
    const hallLogoDataUrl =
      rawLogo === null
        ? null
        : typeof rawLogo === 'string' && /^data:image\/(png|jpeg|webp);base64,/i.test(rawLogo) && rawLogo.length < 350_000
          ? rawLogo
          : rec.snapshot.hallLogoDataUrl;

    rec.snapshot = {
      roomCode,
      hallName,
      hallLogoDataUrl,
      phase,
      roundNumber: Math.max(1, Math.min(99999, Math.round(Number(req.body?.roundNumber ?? rec.snapshot.roundNumber)))),
      roundDate,
      roundStartedAt,
      calledNumbers,
      selectedCount: Math.max(0, Math.min(200, Math.round(Number(req.body?.selectedCount ?? rec.snapshot.selectedCount)))),
      stakePerCard: Math.max(0, Math.min(100_000, Math.round(Number(req.body?.stakePerCard ?? rec.snapshot.stakePerCard)))),
      deductionPercent: Math.max(0, Math.min(80, Math.round(Number(req.body?.deductionPercent ?? rec.snapshot.deductionPercent)))),
      patternMode,
      winningCardIds,
      winningPattern: sanitizeNote(req.body?.winningPattern, 60) || null,
      lastFinishedRound,
      showAmharicNicknames: Boolean(req.body?.showAmharicNicknames ?? rec.snapshot.showAmharicNicknames),
      updatedAt: new Date().toISOString(),
    };
    rec.expiresAt = Date.now() + ROOM_TTL_MS;

    res.json({ ok: true, updatedAt: rec.snapshot.updatedAt });
  });

  app.get('/api/live/:roomCode', (req, res) => {
    if (checkRateLimit('live_get', getClientIp(req), 240, 60 * 1000)) {
      res.status(429).json({ error: 'Too many requests.' });
      return;
    }
    const roomCode = (req.params.roomCode || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(roomCode)) {
      res.status(400).json({ error: 'Invalid room code.' });
      return;
    }
    const rec = liveRooms.get(roomCode);
    if (!rec || rec.expiresAt < Date.now()) {
      res.status(404).json({ error: 'This live hall link is inactive or expired.' });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json(rec.snapshot);
  });

  // ---- Check whether HD natural voice synthesis is configured on the server ----
  app.get('/api/tts/status', (_req, res) => {
    res.json({
      configured: Boolean(process.env.GEMINI_API_KEY),
      model: 'gemini-3.8-flash-lite-tts',
    });
  });

  // Server-side realistic Amharic / English TTS proxy via Gemini 3.8 Flash-Lite TTS
  app.post('/api/tts', async (req, res) => {
    if (checkRateLimit('tts', getClientIp(req), 60, 60 * 1000)) {
      res.status(429).json({ error: 'Too many voice requests. Please slow down.' });
      return;
    }
    if (!audioAi) {
      res.status(503).json({ error: 'Natural HD voice synthesis is not configured on this server.' });
      return;
    }

    const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    const language = req.body?.language === 'am-ET' ? 'am-ET' : 'en-US';
    const gender = req.body?.gender === 'male' ? 'male' : 'female';
    const style = typeof req.body?.style === 'string' ? req.body.style.slice(0, 220) : 'Clear, warm bingo hall announcer';
    const allowedVoices = new Set(['Kore', 'Charon', 'Puck', 'Fenrir']);
    const requestedVoice = typeof req.body?.voice === 'string' ? req.body.voice : '';

    if (!rawText || rawText.length > 320) {
      res.status(400).json({ error: 'Text must be between 1 and 320 characters.' });
      return;
    }

    const voice = allowedVoices.has(requestedVoice) ? requestedVoice : gender === 'male' ? 'Charon' : 'Kore';

    try {
      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.8-flash-lite-tts',
        input: [
          {
            type: 'text',
            text: rawText,
            annotations: [
              {
                type: 'speech_metadata',
                style,
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language,
              voice,
            },
          ],
        },
        store: false,
      });

      const audio = interaction.output_audio;
      if (!audio?.data) {
        res.status(502).json({ error: 'No audio returned from TTS service.' });
        return;
      }

      const wavBuffer = Buffer.from(audio.data, 'base64');
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(wavBuffer);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'TTS generation failed';
      console.error('[TTS]', message);
      res.status(502).json({ error: message });
    }
  });

  if (!isProd) {
    // Serve a zero-WebSocket /@vite/client shim because HMR is disabled in this environment
    // and Vite 8's default client unconditionally opens a WebSocket that closes with an error.
    app.get(['/@vite/client', '/Kelal-Bingo/@vite/client'], (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  const hot = {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
    decline() {},
  };
  return hot;
}
export function injectQuery(url, queryToInject) {
  if (!url || (!url.startsWith('.') && !url.startsWith('/'))) return url;
  const [pathname, search] = url.split('?');
  const [pathOnly, hash] = (search || '').split('#');
  const nextQuery = pathOnly ? queryToInject + '&' + pathOnly : queryToInject;
  return pathname + '?' + nextQuery + (hash ? '#' + hash : '');
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use('/Kelal-Bingo', express.static(distDir));
      app.use(express.static(distDir));
      app.get('/{*splat}', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Kelal Bingo server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
