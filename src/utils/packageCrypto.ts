import {
  ActivationPackage,
  CartelaUnlockPackage,
  CoinRechargePackage,
} from '../types/bingo';

/**
 * Client-side public-key-only package verifier.
 * Private signing keys NEVER exist in the browser — only the developer server can sign packages.
 */
const PUBKEY_CACHE_KEY = 'hb_dev_public_key_v1';

interface CachedPublicKey {
  jwk: JsonWebKey;
  fingerprint: string;
  fetchedAt: string;
}

let cachedCryptoKey: CryptoKey | null = null;
let cachedFingerprint: string | null = null;

export async function sha256Hex(input: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    try {
      const data = new TextEncoder().encode(input);
      const buf = await crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      // Fallback below if subtle is unavailable
    }
  }
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}

function base64UrlToBytes(input: string): Uint8Array | null {
  try {
    const padded = input.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (padded.length % 4)) % 4;
    const binary = atob(padded + '='.repeat(padLen));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

function readCachedPublicKey(): CachedPublicKey | null {
  try {
    const raw = localStorage.getItem(PUBKEY_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedPublicKey;
    if (parsed?.jwk && parsed?.fingerprint) return parsed;
    return null;
  } catch {
    return null;
  }
}

/** Sync the developer's public ECDSA P-256 verification key for offline verification */
export async function syncDeveloperPublicKey(): Promise<{ ok: boolean; fingerprint: string | null }> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    return { ok: false, fingerprint: null };
  }
  try {
    const res = await fetch('/api/license/public-key', { cache: 'no-store' });
    if (res.ok) {
      const data = (await res.json()) as { jwk: JsonWebKey; fingerprint: string };
      if (data?.jwk && data?.fingerprint) {
        const key = await crypto.subtle.importKey(
          'jwk',
          data.jwk,
          { name: 'ECDSA', namedCurve: 'P-256' },
          false,
          ['verify'],
        );
        cachedCryptoKey = key;
        cachedFingerprint = data.fingerprint;
        try {
          const entry: CachedPublicKey = {
            jwk: data.jwk,
            fingerprint: data.fingerprint,
            fetchedAt: new Date().toISOString(),
          };
          localStorage.setItem(PUBKEY_CACHE_KEY, JSON.stringify(entry));
        } catch {
          // ignore storage quota
        }
        return { ok: true, fingerprint: data.fingerprint };
      }
    }
  } catch {
    // Offline fallback: use cached public key
  }

  const cached = readCachedPublicKey();
  if (cached) {
    try {
      cachedCryptoKey = await crypto.subtle.importKey(
        'jwk',
        cached.jwk,
        { name: 'ECDSA', namedCurve: 'P-256' },
        false,
        ['verify'],
      );
      cachedFingerprint = cached.fingerprint;
      return { ok: true, fingerprint: cached.fingerprint };
    } catch {
      return { ok: false, fingerprint: null };
    }
  }
  return { ok: false, fingerprint: null };
}

export function getCachedKeyFingerprint(): string | null {
  if (cachedFingerprint) return cachedFingerprint;
  return readCachedPublicKey()?.fingerprint ?? null;
}

async function getVerificationKey(): Promise<CryptoKey | null> {
  if (cachedCryptoKey) return cachedCryptoKey;
  await syncDeveloperPublicKey();
  return cachedCryptoKey;
}

async function verifyEcdsaSignature(canonical: string, signatureB64Url: string): Promise<boolean> {
  if (typeof crypto === 'undefined' || !crypto.subtle) return false;
  const sigBytes = base64UrlToBytes(signatureB64Url);
  if (!sigBytes || sigBytes.length !== 64) return false;
  const pubKey = await getVerificationKey();
  if (!pubKey) return false;
  const data = new TextEncoder().encode(canonical);
  try {
    return await crypto.subtle.verify(
      { name: 'ECDSA', hash: { name: 'SHA-256' } },
      pubKey,
      sigBytes as BufferSource,
      data as BufferSource,
    );
  } catch {
    return false;
  }
}

function checkHallMatch(pkgHallId: string | undefined, activeHallId: string): boolean {
  const locked = (pkgHallId || '*').trim().toUpperCase();
  if (locked === '*') return true;
  return locked === activeHallId.trim().toUpperCase();
}

/** Notify server that a package ID was redeemed (best-effort online replay guard) */
export async function markPackageUsedOnServer(pkgId: string, hallId: string): Promise<void> {
  try {
    await fetch('/api/packages/mark-used', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pkgId, hallId }),
    });
  } catch {
    // Offline mode keeps local replay protection in localStorage
  }
}

/** Verify a developer-signed .kmtf cartela unlock package offline via ECDSA P-256 */
export async function verifyCartelaPackage(
  rawText: string,
  activeUsername: string,
  activeHallId: string,
): Promise<{ ok: true; pkg: CartelaUnlockPackage } | { ok: false; error: string }> {
  let pkg: CartelaUnlockPackage;
  try {
    pkg = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'This file is not a valid .kmtf cartela package.' };
  }
  if (
    pkg?.format !== 'HAPPY_BINGO_KMTF_V1' ||
    pkg.alg !== 'ECDSA-P256' ||
    !pkg.pkgId ||
    !Array.isArray(pkg.cartelaIds) ||
    !pkg.signature
  ) {
    return {
      ok: false,
      error: 'This package is not signed with the authorized developer certificate.',
    };
  }
  if (pkg.expiresAt && new Date(pkg.expiresAt).getTime() < Date.now()) {
    return { ok: false, error: 'This cartela package has expired.' };
  }
  if (pkg.targetUsername !== '*' && pkg.targetUsername.toLowerCase() !== activeUsername.toLowerCase()) {
    return { ok: false, error: `This package is issued for account "${pkg.targetUsername}".` };
  }
  if (!checkHallMatch(pkg.hallId, activeHallId)) {
    return { ok: false, error: `This package is locked to Hall Device ID "${pkg.hallId}".` };
  }
  const hall = (pkg.hallId || '*').trim().toUpperCase();
  const canonical = `KMTF2|${pkg.pkgId}|${pkg.issuedAt}|${pkg.targetUsername}|${hall}|${pkg.cartelaIds.join(',')}|${pkg.expiresAt ?? ''}`;
  const valid = await verifyEcdsaSignature(canonical, pkg.signature);
  if (!valid) {
    return {
      ok: false,
      error: 'Developer signature verification failed. This file may be forged, altered, or issued by a different key.',
    };
  }
  return { ok: true, pkg };
}

/** Verify a developer-signed .bmn coin recharge file offline via ECDSA P-256 */
export async function verifyCoinPackage(
  rawText: string,
  activeUsername: string,
  activeHallId: string,
): Promise<{ ok: true; pkg: CoinRechargePackage } | { ok: false; error: string }> {
  let pkg: CoinRechargePackage;
  try {
    pkg = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'This file is not a valid .bmn recharge package.' };
  }
  if (
    pkg?.format !== 'HAPPY_BINGO_BMN_V1' ||
    pkg.alg !== 'ECDSA-P256' ||
    !pkg.pkgId ||
    !Number.isFinite(pkg.coins) ||
    pkg.coins <= 0 ||
    !pkg.signature
  ) {
    return {
      ok: false,
      error: 'This recharge file is not signed with the authorized developer certificate.',
    };
  }
  if (pkg.expiresAt && new Date(pkg.expiresAt).getTime() < Date.now()) {
    return { ok: false, error: 'This recharge package has expired.' };
  }
  if (pkg.targetUsername !== '*' && pkg.targetUsername.toLowerCase() !== activeUsername.toLowerCase()) {
    return { ok: false, error: `This recharge file is issued for account "${pkg.targetUsername}".` };
  }
  if (!checkHallMatch(pkg.hallId, activeHallId)) {
    return { ok: false, error: `This recharge file is locked to Hall Device ID "${pkg.hallId}".` };
  }
  const hall = (pkg.hallId || '*').trim().toUpperCase();
  const canonical = `BMN2|${pkg.pkgId}|${pkg.issuedAt}|${pkg.targetUsername}|${hall}|${pkg.coins}|${pkg.expiresAt ?? ''}`;
  const valid = await verifyEcdsaSignature(canonical, pkg.signature);
  if (!valid) {
    return {
      ok: false,
      error: 'Developer signature verification failed. This recharge file may be forged or altered.',
    };
  }
  return { ok: true, pkg };
}

/** Verify a short developer-issued HB2 recharge code via the developer server */
export async function verifyRechargeCodeOnline(
  inputCode: string,
  activeHallId: string,
): Promise<{ ok: true; coins: number; pkgId: string; normalizedCode: string } | { ok: false; error: string }> {
  const normalized = inputCode.trim().toUpperCase().replace(/\s+/g, '');
  if (!normalized.startsWith('HB2-')) {
    return {
      ok: false,
      error: 'Invalid code format. Enter a developer-issued HB2-... code or upload a signed .bmn file for offline top-up.',
    };
  }
  try {
    const res = await fetch('/api/packages/verify-code', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: normalized, hallId: activeHallId }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      coins?: number;
      pkgId?: string;
      normalizedCode?: string;
      error?: string;
    };
    if (!res.ok || !data.ok || !data.coins || !data.pkgId) {
      return {
        ok: false,
        error: data.error || 'Could not verify this recharge code. Please double-check every character.',
      };
    }
    return {
      ok: true,
      coins: data.coins,
      pkgId: data.pkgId,
      normalizedCode: data.normalizedCode || normalized,
    };
  } catch {
    return {
      ok: false,
      error: 'Short recharge codes need a quick internet connection to verify. Use a signed .bmn file for 100% offline top-ups.',
    };
  }
}

/** Verify a developer-signed .hba activation package offline via ECDSA P-256 */
export async function verifyActivationPackage(
  rawText: string,
  activeHallId: string,
): Promise<{ ok: true; pkg: ActivationPackage } | { ok: false; error: string }> {
  let pkg: ActivationPackage;
  try {
    pkg = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'Invalid .hba activation package.' };
  }
  if (
    pkg?.format !== 'HAPPY_BINGO_HBA_V1' ||
    pkg.alg !== 'ECDSA-P256' ||
    !pkg.username ||
    !pkg.pkgId ||
    !pkg.signature
  ) {
    return {
      ok: false,
      error: 'This activation file is not signed with the authorized developer certificate.',
    };
  }
  if (!checkHallMatch(pkg.hallId, activeHallId)) {
    return { ok: false, error: `This activation package is locked to Hall Device ID "${pkg.hallId}".` };
  }
  const hall = (pkg.hallId || '*').trim().toUpperCase();
  const canonical = `HBA2|${pkg.pkgId}|${pkg.issuedAt}|${pkg.username}|${hall}|${pkg.initialCoins}|${pkg.initialCartelas.join(',')}`;
  const valid = await verifyEcdsaSignature(canonical, pkg.signature);
  if (!valid) {
    return { ok: false, error: 'Activation package developer signature check failed.' };
  }
  return { ok: true, pkg };
}

/** Trigger browser download of a text/JSON package file */
export function downloadTextFile(filename: string, content: string, mime = 'application/json') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Helper to format cartela ranges neatly, e.g. [1,2,3,4,5,10,11] -> "1–5, 10–11" */
export function formatIdRanges(ids: number[]): string {
  if (ids.length === 0) return 'None';
  const sorted = Array.from(new Set(ids)).sort((a, b) => a - b);
  const ranges: string[] = [];
  let start = sorted[0];
  let end = sorted[0];
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === end + 1) {
      end = sorted[i];
    } else {
      ranges.push(start === end ? `${start}` : `${start}–${end}`);
      start = sorted[i];
      end = sorted[i];
    }
  }
  ranges.push(start === end ? `${start}` : `${start}–${end}`);
  return ranges.join(', ');
}
