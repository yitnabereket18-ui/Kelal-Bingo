import type { Auth, GoogleAuthProvider } from 'firebase/auth';
import type { Firestore } from 'firebase/firestore';

/**
 * Firebase is intentionally disabled during Phase 1 review so the game runs 100% locally
 * with zero network calls or external auth/database dependencies.
 */
export const FIREBASE_ENABLED = false;

export const db: Firestore | null = null;
export const auth: Auth | null = null;
export const googleProvider: GoogleAuthProvider | null = null;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {},
    operationType,
    path,
  };
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<boolean> {
  return false;
}

export const DEVELOPER_ADMIN_EMAIL = 'yitnabereket18@gmail.com';

export function isCurrentUserAdmin(): boolean {
  return false;
}
