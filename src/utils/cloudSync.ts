import { FIREBASE_ENABLED } from '../firebase';
import { IssuedPackageRecord, RoundRecord, UsedPackageRecord } from '../types/bingo';

/**
 * Cloud sync is intentionally disabled while FIREBASE_ENABLED is false.
 * All records remain 100% local on the device during Phase 1.
 */

export async function checkPackageUsedInCloud(_pkgId: string): Promise<boolean> {
  if (!FIREBASE_ENABLED) return false;
  return false;
}

export async function syncRedeemedPackageToCloud(
  _rec: UsedPackageRecord,
  _hallId: string,
): Promise<boolean> {
  if (!FIREBASE_ENABLED) return false;
  return false;
}

export async function fetchRedeemedPackagesFromCloud(): Promise<UsedPackageRecord[]> {
  if (!FIREBASE_ENABLED) return [];
  return [];
}

export async function syncIssuedPackageToCloud(_rec: IssuedPackageRecord): Promise<boolean> {
  if (!FIREBASE_ENABLED) return false;
  return false;
}

export async function fetchIssuedPackagesFromCloud(): Promise<IssuedPackageRecord[]> {
  if (!FIREBASE_ENABLED) return [];
  return [];
}

export async function syncRoundReportToCloud(
  _record: RoundRecord,
  _hallId: string,
): Promise<boolean> {
  if (!FIREBASE_ENABLED) return false;
  return false;
}

export async function fetchRoundReportsFromCloud(): Promise<RoundRecord[]> {
  if (!FIREBASE_ENABLED) return [];
  return [];
}
