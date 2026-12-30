import type { SessionKind, UserRole } from '@edge-sync/protocol';

export const GC_INTERVAL_MS = 24 * 60 * 60 * 1000; // 24 hours
export const ORPHAN_UPLOAD_GRACE_MS = 24 * 60 * 60 * 1000; // 24 hours (protects resumed multi-100MB uploads)
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days (remembered Web / PWA sessions)
export const ADMIN_SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours (non-remembered Web admin sessions)
export const DEVICE_SESSION_TTL_MS = 180 * 24 * 60 * 60 * 1000; // 180 days (Obsidian sync devices, sliding)
export const SESSION_SLIDING_RENEW_INTERVAL_MS = 24 * 60 * 60 * 1000; // Throttle sliding writes to once per 24h

export interface VerifiedSession {
  role: UserRole;
  userId: string;
  vaultId: string;
  username: string;
  deviceId: string;
  quotaBytes: number;
  maxFileBytes: number;
  sessionKind?: SessionKind;
  renewed?: boolean;
  ttlSeconds?: number;
}

export interface GcResult {
  prunedHistory: number;
  prunedTombstones: number;
  prunedChunks: number;
  freedBytes: number;
  totalBytes: number;
}
