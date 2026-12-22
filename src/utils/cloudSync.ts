import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, isCurrentUserAdmin, OperationType } from '../firebase';
import { IssuedPackageRecord, RoundRecord, UsedPackageRecord } from '../types/bingo';

function sanitizeId(raw: string, maxLen = 64): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, maxLen);
}

function clampStr(raw: string | undefined, maxLen: number, fallback = ''): string {
  const v = (raw ?? fallback).trim();
  return v.slice(0, maxLen) || fallback;
}

function normalizeHallIdForCloud(raw: string | undefined): string {
  const trimmed = (raw ?? '*').trim().toUpperCase();
  if (!trimmed || trimmed === '*') return '*';
  if (/^HB-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(trimmed)) return trimmed;
  return '*';
}

/** Check whether a signed package or recharge code ID has already been redeemed in the cloud */
export async function checkPackageUsedInCloud(pkgId: string): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return false;
  const safeId = sanitizeId(pkgId);
  const path = `redeemedPackages/${safeId}`;
  try {
    const snap = await getDoc(doc(db, 'redeemedPackages', safeId));
    return snap.exists();
  } catch (error) {
    // Gracefully fall back if offline; surface permission errors cleanly
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.toLowerCase().includes('offline') || msg.toLowerCase().includes('unavailable')) {
      return false;
    }
    handleFirestoreError(error, OperationType.GET, path);
  }
}

/** Permanently record a redeemed package ID in Firestore (append-only anti-replay proof) */
export async function syncRedeemedPackageToCloud(
  rec: UsedPackageRecord,
  hallId: string,
): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return false;
  const safeId = sanitizeId(rec.pkgId);
  const path = `redeemedPackages/${safeId}`;
  try {
    await setDoc(doc(db, 'redeemedPackages', safeId), {
      pkgId: safeId,
      kind: rec.kind,
      hallId: normalizeHallIdForCloud(hallId),
      ownerUid: user.uid,
      redeemedBy: clampStr(rec.redeemedBy, 64, 'operator'),
      summary: clampStr(rec.summary, 200, 'Redeemed package'),
      redeemedAt: serverTimestamp(),
    });
    return true;
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.toLowerCase().includes('offline') || msg.toLowerCase().includes('unavailable')) {
      return false;
    }
    console.warn('[CloudSync] Could not sync redeemed package:', msg);
    return false;
  }
}

/** Load redeemed package history scoped to current user (or all for verified developer admin) */
export async function fetchRedeemedPackagesFromCloud(): Promise<UsedPackageRecord[]> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return [];
  const path = 'redeemedPackages';
  try {
    const q = isCurrentUserAdmin()
      ? query(collection(db, path), orderBy('redeemedAt', 'desc'), limit(150))
      : query(collection(db, path), where('ownerUid', '==', user.uid), limit(150));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data() as Record<string, unknown>;
        const ts = data.redeemedAt as { toDate?: () => Date } | undefined;
        return {
          pkgId: String(data.pkgId || d.id),
          kind: (data.kind as UsedPackageRecord['kind']) || 'code',
          redeemedAt: ts?.toDate ? ts.toDate().toISOString() : new Date().toISOString(),
          redeemedBy: String(data.redeemedBy || ''),
          summary: String(data.summary || ''),
        };
      })
      .sort((a, b) => b.redeemedAt.localeCompare(a.redeemedAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/** Record a developer-issued package in the cloud sales log (admin only) */
export async function syncIssuedPackageToCloud(rec: IssuedPackageRecord): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !isCurrentUserAdmin()) return false;
  const safeId = sanitizeId(rec.pkgId);
  const path = `issuedPackages/${safeId}`;
  try {
    const payload: Record<string, unknown> = {
      pkgId: safeId,
      kind: rec.kind,
      targetUsername: clampStr(rec.targetUsername, 64, '*'),
      hallId: normalizeHallIdForCloud(rec.hallId),
      summary: clampStr(rec.summary, 200, 'Issued package'),
      codeOrFileName: clampStr(rec.codeOrFileName, 120, safeId),
      issuerUid: user.uid,
      issuedAt: serverTimestamp(),
    };
    if (rec.commissionNote && rec.commissionNote.trim()) {
      payload.commissionNote = clampStr(rec.commissionNote, 160);
    }
    await setDoc(doc(db, 'issuedPackages', safeId), payload);
    return true;
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.toLowerCase().includes('offline') || msg.toLowerCase().includes('unavailable')) {
      return false;
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/** Fetch developer sales & issuance ledger from Firestore (admin only) */
export async function fetchIssuedPackagesFromCloud(): Promise<IssuedPackageRecord[]> {
  const user = auth.currentUser;
  if (!user || !isCurrentUserAdmin()) return [];
  const path = 'issuedPackages';
  try {
    const q = query(collection(db, path), orderBy('issuedAt', 'desc'), limit(120));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      const ts = data.issuedAt as { toDate?: () => Date } | undefined;
      return {
        pkgId: String(data.pkgId || d.id),
        kind: (data.kind as IssuedPackageRecord['kind']) || 'kmtf',
        issuedAt: ts?.toDate ? ts.toDate().toISOString() : new Date().toISOString(),
        targetUsername: String(data.targetUsername || '*'),
        hallId: String(data.hallId || '*'),
        commissionNote: data.commissionNote ? String(data.commissionNote) : undefined,
        summary: String(data.summary || ''),
        codeOrFileName: String(data.codeOrFileName || d.id),
        rawPayload: '',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/** Back up a completed round report to Firestore (supports split or single payout) */
export async function syncRoundReportToCloud(
  record: RoundRecord,
  hallId: string,
): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return false;
  const safeId = sanitizeId(record.id);
  const path = `roundReports/${safeId}`;
  const cardIds =
    record.winningCardIds && record.winningCardIds.length > 0
      ? record.winningCardIds.slice(0, 50).map((n) => Math.max(1, Math.min(200, Math.round(n))))
      : [Math.max(1, Math.min(200, Math.round(record.winningCardId)))];
  try {
    await setDoc(doc(db, 'roundReports', safeId), {
      id: safeId,
      roundNumber: Math.max(1, Math.round(record.roundNumber)),
      dateKey: /^\d{4}-\d{2}-\d{2}$/.test(record.dateKey) ? record.dateKey : new Date().toISOString().slice(0, 10),
      timestampIso: clampStr(record.timestamp, 40, new Date().toISOString()),
      stakePerCard: Math.max(0, Number(record.stakePerCard) || 0),
      playerCount: Math.max(1, Math.round(record.playerCount || 1)),
      totalPot: Math.max(0, Number(record.totalPot) || 0),
      deductionPercent: Math.max(0, Math.min(100, Number(record.deductionPercent) || 0)),
      houseIncome: Math.max(0, Number(record.houseIncome) || 0),
      winnerPayout: Math.max(0, Number(record.winnerPayout) || 0),
      winningCardId: cardIds[0],
      winningCardIds: cardIds,
      payoutMode: record.payoutMode === 'split' ? 'split' : 'single',
      payoutPerWinner: Math.max(0, Number(record.payoutPerWinner ?? record.winnerPayout) || 0),
      winningPattern: clampStr(record.winningPattern, 80, 'Winning Pattern'),
      patternMode: record.patternMode,
      ballsCalled: Math.max(1, Math.min(75, Math.round(record.ballsCalled || 1))),
      operatorUsername: clampStr(record.operatorUsername, 64, 'operator'),
      hallId: normalizeHallIdForCloud(hallId),
      ownerUid: user.uid,
      createdAt: serverTimestamp(),
    });
    return true;
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.toLowerCase().includes('offline') || msg.toLowerCase().includes('unavailable')) {
      return false;
    }
    console.warn('[CloudSync] Could not sync round report:', msg);
    return false;
  }
}

/** Pull saved round reports from Firestore (scoped to owner, or all for verified admin) */
export async function fetchRoundReportsFromCloud(): Promise<RoundRecord[]> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return [];
  const path = 'roundReports';
  try {
    const q = isCurrentUserAdmin()
      ? query(collection(db, path), orderBy('createdAt', 'desc'), limit(150))
      : query(collection(db, path), where('ownerUid', '==', user.uid), limit(150));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data() as Record<string, unknown>;
        const rawIds = Array.isArray(data.winningCardIds)
          ? data.winningCardIds.map((v) => Number(v)).filter((n) => Number.isFinite(n))
          : [];
        const winningCardId = Number(data.winningCardId) || rawIds[0] || 1;
        return {
          id: String(data.id || d.id),
          roundNumber: Number(data.roundNumber) || 1,
          dateKey: String(data.dateKey || ''),
          timestamp: String(data.timestampIso || new Date().toISOString()),
          stakePerCard: Number(data.stakePerCard) || 0,
          playerCount: Number(data.playerCount) || 1,
          totalPot: Number(data.totalPot) || 0,
          deductionPercent: Number(data.deductionPercent) || 0,
          houseIncome: Number(data.houseIncome) || 0,
          winnerPayout: Number(data.winnerPayout) || 0,
          winningCardId,
          winningCardIds: rawIds.length > 0 ? rawIds : [winningCardId],
          payoutMode: (data.payoutMode === 'split' ? 'split' : 'single') as 'single' | 'split',
          payoutPerWinner: Number(data.payoutPerWinner ?? data.winnerPayout) || 0,
          winningPattern: String(data.winningPattern || 'Winning Pattern'),
          patternMode: (data.patternMode as RoundRecord['patternMode']) || 'any_line',
          ballsCalled: Number(data.ballsCalled) || 1,
          operatorUsername: String(data.operatorUsername || ''),
        };
      })
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
