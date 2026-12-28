import type { UserRole } from '@edge-sync/protocol';

export const GC_INTERVAL_MS = 24 * 60 * 60 * 1000; // 24 hours
export const ORPHAN_UPLOAD_GRACE_MS = 60 * 60 * 1000; // 1 hour
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
export const ADMIN_SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

export interface VerifiedSession {
  role: UserRole;
  userId: string;
  vaultId: string;
  username: string;
  deviceId: string;
  quotaBytes: number;
  maxFileBytes: number;
}

export interface GcResult {
  prunedHistory: number;
  prunedTombstones: number;
  prunedChunks: number;
  freedBytes: number;
  totalBytes: number;
}
