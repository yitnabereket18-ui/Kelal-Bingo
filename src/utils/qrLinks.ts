import { Cartela } from '../types/bingo';

/**
 * Compactly encode a 5x5 cartela grid (24 non-FREE numbers, row-major skipping [2][2])
 * so physical printed QR codes work 100% offline on phones even for custom-edited decks.
 */
export function encodeCartelaGrid(grid: number[][]): string {
  const nums: number[] = [];
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      if (r === 2 && c === 2) continue;
      nums.push(grid[r]?.[c] ?? 0);
    }
  }
  return nums.join(',');
}

/**
 * Strictly validate and decode a 24-number query string back into a 5x5 Cartela grid.
 * Rejects invalid ranges, column mismatches, or duplicates.
 */
export function decodeCartelaGrid(encoded: string | null): number[][] | null {
  if (!encoded) return null;
  const parts = encoded.split(',');
  if (parts.length !== 24) return null;

  const nums = parts.map((p) => Number(p));
  if (nums.some((n) => !Number.isInteger(n) || n < 1 || n > 75)) return null;
  if (new Set(nums).size !== 24) return null;

  const grid: number[][] = [];
  let idx = 0;
  for (let r = 0; r < 5; r++) {
    const row: number[] = [];
    for (let c = 0; c < 5; c++) {
      if (r === 2 && c === 2) {
        row.push(0);
      } else {
        const val = nums[idx++];
        const min = c * 15 + 1;
        const max = c * 15 + 15;
        if (val < min || val > max) return null;
        row.push(val);
      }
    }
    grid.push(row);
  }
  return grid;
}

export function isPrivateDevOrigin(origin?: string): boolean {
  const target = origin ?? (typeof window !== 'undefined' ? window.location.origin : '');
  return /^https:\/\/ais-dev-/i.test(target);
}

/**
 * Converts private authenticated ais-dev-* origins into the public shared ais-pre-*
 * preview origin so phones scanning the QR code open directly without a login wall.
 */
export function getRecommendedShareBaseUrl(): string {
  if (typeof window === 'undefined') return '';
  const origin = window.location.origin.replace(/^(https:\/\/)ais-dev-/i, '$1ais-pre-');
  return `${origin}${window.location.pathname}`;
}

export function normalizeBaseUrl(raw?: string | null): string {
  if (raw && raw.trim()) {
    const cleaned = raw.trim().replace(/#+$/, '').replace(/\/+$/, '');
    if (/^https?:\/\//i.test(cleaned)) {
      return cleaned.endsWith('.html') ? cleaned : `${cleaned}/`;
    }
  }
  return getRecommendedShareBaseUrl();
}

export function getAppOrigin(): string {
  if (typeof window === 'undefined') return '';
  return `${window.location.origin}${window.location.pathname}`;
}

export function buildSpectatorWatchUrl(roomCode: string, baseUrl?: string): string {
  const base = normalizeBaseUrl(baseUrl);
  return `${base}#/watch/${encodeURIComponent(roomCode.toUpperCase())}`;
}

export function buildCartelaPhoneUrl(opts: {
  card: Cartela;
  hallName?: string;
  roomCode?: string | null;
  baseUrl?: string;
  includeOfflineGrid?: boolean;
}): string {
  const base = normalizeBaseUrl(opts.baseUrl);
  const params = new URLSearchParams();
  // Use ultra-compact QR payload by default for built-in deck cards so any phone camera scans instantly.
  if (opts.includeOfflineGrid) {
    params.set('g', encodeCartelaGrid(opts.card.grid));
  }
  if (opts.hallName?.trim() && opts.includeOfflineGrid) {
    params.set('h', opts.hallName.trim().slice(0, 28));
  }
  if (opts.roomCode && /^[A-Z0-9]{6}$/i.test(opts.roomCode)) {
    params.set('r', opts.roomCode.toUpperCase());
  }
  const qs = params.toString();
  return `${base}#/card/${opts.card.id}${qs ? `?${qs}` : ''}`;
}

export type PhoneRoute =
  | { kind: 'watch'; roomCode: string }
  | {
      kind: 'card';
      cardId: number;
      encodedGrid: string | null;
      hallName: string | null;
      roomCode: string | null;
    }
  | null;

export function parsePhoneHashRoute(hash: string): PhoneRoute {
  const raw = hash.startsWith('#') ? hash.slice(1) : hash;
  const qIdx = raw.indexOf('?');
  const pathPart = qIdx >= 0 ? raw.slice(0, qIdx) : raw;
  const queryPart = qIdx >= 0 ? raw.slice(qIdx + 1) : '';
  const params = new URLSearchParams(queryPart);

  const watchMatch = /^\/watch\/([A-Za-z0-9]{6})$/.exec(pathPart);
  if (watchMatch) {
    return { kind: 'watch', roomCode: watchMatch[1].toUpperCase() };
  }

  const cardMatch = /^\/card\/(\d{1,3})$/.exec(pathPart);
  if (cardMatch) {
    const cardId = Number(cardMatch[1]);
    if (cardId >= 1 && cardId <= 200) {
      // Accept both short (?r=ROOM) and legacy (?room=ROOM) links
      const roomRaw = params.get('r') || params.get('room');
      const roomCode = roomRaw && /^[A-Za-z0-9]{6}$/.test(roomRaw) ? roomRaw.toUpperCase() : null;
      return {
        kind: 'card',
        cardId,
        encodedGrid: params.get('g'),
        hallName: params.get('h'),
        roomCode,
      };
    }
  }

  return null;
}
