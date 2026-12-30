/**
 * Shared REST API DTOs and WebSocket frame contracts for Obsidian Edge Sync.
 * Consumed by both `@edge-sync/server` (Cloudflare Workers + DO) and `@edge-sync/plugin` (Obsidian).
 */

export type ApiErrorCode =
  | 'UNAUTHORIZED'
  | 'AUTH_REVOKED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'BAD_REQUEST'
  | 'CONFLICT'
  | 'QUOTA_EXCEEDED'
  | 'FILE_TOO_LARGE'
  | 'INVALID_INVITE'
  | 'INVITE_EXPIRED'
  | 'PAIRING_INVALID'
  | 'PAIRING_EXPIRED'
  | 'ALREADY_BOOTSTRAPPED'
  | 'NOT_BOOTSTRAPPED'
  | 'USER_EXISTS'
  | 'RATE_LIMITED'
  | 'INTERNAL_ERROR';

export interface ApiErrorResponse {
  error: {
    code: ApiErrorCode;
    message: string;
    retryAfterSeconds?: number;
    details?: Record<string, unknown>;
  };
}

export function isApiErrorResponse(value: unknown): value is ApiErrorResponse {
  if (!value || typeof value !== 'object') return false;
  const err = (value as { error?: unknown }).error;
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: unknown; message?: unknown };
  return typeof e.code === 'string' && typeof e.message === 'string';
}

// ============================================================================
// Auth, Bootstrap, Invite Registration, Login & Device Pairing DTOs
// ============================================================================

export type UserRole = 'admin' | 'user';
export type UserStatus = 'active' | 'reset_pending';

export interface UserProfile {
  userId: string;
  username: string;
  vaultId: string;
  role: UserRole;
  quotaBytes: number;
  maxFileBytes: number;
  usedBytes: number;
  createdAt: number;
  lastActiveAt: number;
}

/** GET /api/status */
export interface ServerStatusResponse {
  bootstrapped: boolean;
  protocolVersion: number;
}

/** GET /api/version */
export interface VersionInfoResponse {
  currentVersion: string;
  latestVersion: string | null;
  releaseUrl: string;
  checkedAt: number;
  updateAvailable: boolean;
}

/** POST /api/bootstrap */
export interface BootstrapRequest {
  username: string;
  /** Client-derived HKDF authSecret (never plaintext masterPassword). */
  authSecret: string;
  /** Per-user 16-byte random salt encoded as base64url. */
  salt: string;
  /** AES-256-GCM encrypted keyCheck string created with vaultKey. */
  keyCheck: string;
  /** Optional vaultKey wrapped with masterKey. */
  wrappedVaultKey?: string;
  /** vaultKey wrapped with user's 32-byte Base32 Recovery Key. */
  recoveryWrappedVaultKey?: string;
  deviceName?: string;
}

export interface BootstrapResponse {
  user: UserProfile;
  token: string;
  deviceId: string;
}

/** GET /api/auth/salt?username=<username> */
export interface AuthSaltResponse {
  username: string;
  salt: string;
}

/** POST /api/auth/register (invite-based multi-tenant registration) */
export interface InviteRegisterRequest {
  inviteCode: string;
  username: string;
  authSecret: string;
  salt: string;
  keyCheck: string;
  wrappedVaultKey?: string;
  recoveryWrappedVaultKey?: string;
  deviceName?: string;
}

export interface InviteRegisterResponse {
  user: UserProfile;
  token: string;
  deviceId: string;
}

/** Distinguishes long-lived Obsidian sync device sessions from browser web sessions. */
export type SessionKind = 'device' | 'web';

/** POST /api/auth/login */
export interface LoginRequest {
  username: string;
  authSecret: string;
  deviceName?: string;
  /** Optional persistence flag for Web/PWA admin login (30 days vs 24 hours). */
  rememberMe?: boolean;
  /** Session category: `'device'` for Obsidian sync clients, `'web'` for browser sessions. */
  sessionKind?: SessionKind;
}

export interface LoginResponse {
  user: UserProfile;
  token: string;
  deviceId: string;
  salt: string;
  keyCheck: string;
  wrappedVaultKey?: string;
  recoveryWrappedVaultKey?: string;
}

/** POST /api/auth/reinit (re-initialize a slot after admin reset) */
export interface ReinitVaultRequest {
  username: string;
  inviteCode?: string;
  authSecret: string;
  salt: string;
  keyCheck: string;
  wrappedVaultKey?: string;
  recoveryWrappedVaultKey?: string;
  deviceName?: string;
}

export interface ReinitVaultResponse {
  user: UserProfile;
  token: string;
  deviceId: string;
}

/** POST /api/pairing/create (authenticated device creates 5-minute short pairing code) */
export interface CreatePairingRequest {
  deviceName?: string;
  /** Optional opaque client-encrypted payload carried through pairing exchange. */
  encryptedPayload?: string;
}

export interface CreatePairingResponse {
  pairingCode: string;
  expiresAt: number;
  ttlSeconds: number;
}

/** POST /api/pairing/exchange (new device redeems short pairing code once and destroys it) */
export interface ExchangePairingRequest {
  pairingCode: string;
  deviceName?: string;
}

export interface ExchangePairingResponse {
  user: UserProfile;
  token: string;
  deviceId: string;
  salt: string;
  keyCheck: string;
  wrappedVaultKey?: string;
  recoveryWrappedVaultKey?: string;
  encryptedPayload?: string;
}

// ============================================================================
// Vault Sync DTOs
// ============================================================================

/**
 * Server-stored opaque file record. Contains zero plaintext filenames or content.
 */
export interface VaultFileRecord {
  /** Deterministic HMAC-SHA256 hex of normalized vault path. */
  pathId: string;
  /** Monotonically increasing revision number within the user's VaultDO. */
  rev: number;
  /** AES-256-GCM encrypted FileMetadata envelope. */
  encMeta: string;
  /** Ordered SHA-256 hex hashes of 512KB encrypted chunks. */
  chunkHashes: string[];
  /** Stored byte size of the file record. */
  size: number;
  /** Soft-delete tombstone flag. */
  deleted: boolean;
  /** Server write timestamp in epoch milliseconds. */
  updatedAt: number;
}

/** GET /api/vault/changes?since=<rev> */
export interface VaultChangesResponse {
  currentRev: number;
  changes: VaultFileRecord[];
  usedBytes: number;
  quotaBytes: number;
  maxFileBytes: number;
  hasMore?: boolean;
}

/** POST /api/vault/chunks/exists */
export interface ChunksExistsRequest {
  hashes: string[];
}

export interface ChunksExistsResponse {
  existing: string[];
  missing: string[];
}

/** PUT /api/vault/chunks/:hash */
export interface ChunkUploadResponse {
  hash: string;
  size: number;
  deduplicated: boolean;
  usedBytes: number;
  quotaBytes: number;
}

/** POST /api/vault/batch */
export interface VaultBatchItem {
  pathId: string;
  /** Optimistic concurrency lock: 0 for brand-new pathId, or last synced server rev. */
  baseRev: number;
  encMeta: string;
  chunkHashes: string[];
  size: number;
  deleted: boolean;
}

export interface VaultBatchRequest {
  deviceId?: string;
  items: VaultBatchItem[];
}

export interface VaultBatchAccepted {
  pathId: string;
  rev: number;
}

export interface VaultBatchConflict {
  pathId: string;
  baseRev: number;
  serverRecord: VaultFileRecord;
}

export interface VaultBatchResponse {
  currentRev: number;
  accepted: VaultBatchAccepted[];
  conflicts: VaultBatchConflict[];
  usedBytes: number;
  quotaBytes: number;
}

/** GET /api/vault/history/:pathId */
export interface VaultHistoryEntry {
  id: number;
  pathId: string;
  rev: number;
  encMeta: string;
  chunkHashes: string[];
  size: number;
  deleted: boolean;
  createdAt: number;
}

export interface VaultHistoryResponse {
  pathId: string;
  versions: VaultHistoryEntry[];
}

/** GET /api/vault/quota */
export interface VaultQuotaResponse {
  usedBytes: number;
  quotaBytes: number;
  maxFileBytes: number;
  currentRev: number;
}

// ============================================================================
// Admin API DTOs (/api/admin/*)
// ============================================================================

/**
 * Admin-visible user summary. Strictly excludes any note filenames or contents.
 */
export interface AdminUserSummary {
  userId: string;
  username: string;
  vaultId: string;
  role: UserRole;
  usedBytes: number;
  quotaBytes: number;
  maxFileBytes: number;
  createdAt: number;
  lastActiveAt: number;
  status: UserStatus;
}

/** GET /api/admin/users */
export interface AdminListUsersResponse {
  users: AdminUserSummary[];
  totalUsedBytes: number;
}

export interface InviteRecord {
  code: string;
  createdAt: number;
  expiresAt: number;
  maxUses: number;
  usedCount: number;
  revoked: boolean;
  quotaBytes: number;
  maxFileBytes: number;
  note?: string;
}

/** POST /api/admin/invites */
export interface AdminCreateInviteRequest {
  expiresInDays?: number;
  maxUses?: number;
  quotaBytes?: number;
  maxFileBytes?: number;
  note?: string;
}

export interface AdminCreateInviteResponse {
  invite: InviteRecord;
  inviteUrl: string;
}

/** GET /api/admin/invites */
export interface AdminListInvitesResponse {
  invites: InviteRecord[];
}

/** DELETE /api/admin/invites/:code */
export interface AdminRevokeInviteResponse {
  code: string;
  revoked: boolean;
}

/** PATCH /api/admin/users/:userId/quota */
export interface AdminUpdateQuotaRequest {
  quotaBytes?: number;
  maxFileBytes?: number;
}

export interface AdminUpdateQuotaResponse {
  user: AdminUserSummary;
}

/** POST /api/admin/users/:userId/reset */
export interface AdminResetUserRequest {
  /** When true, deletes user slot completely; otherwise clears VaultDO and marks slot reset_pending. */
  deleteUser?: boolean;
}

export interface AdminResetUserResponse {
  userId: string;
  username: string;
  freedBytes: number;
  revokedSessions: number;
  inviteCode?: string;
  inviteUrl?: string;
}

// ============================================================================
// WebSocket Message Frames (Cloudflare DO Hibernation API)
// ============================================================================

export interface WsSyncNotifyMessage {
  type: 'sync_notify';
  rev: number;
  sourceDeviceId?: string;
  timestamp?: number;
}

export interface WsPingMessage {
  type: 'ping';
  ts?: number;
}

export interface WsPongMessage {
  type: 'pong';
  ts?: number;
}

export interface WsQuotaExceededMessage {
  type: 'quota_exceeded';
  usedBytes: number;
  quotaBytes: number;
  message?: string;
}

export type AuthRevokedReason =
  | 'admin_reset'
  | 'session_revoked'
  | 'password_changed'
  | 'unknown';

export interface WsAuthRevokedMessage {
  type: 'auth_revoked';
  reason: AuthRevokedReason;
  message?: string;
}

export type WsServerMessage =
  | WsSyncNotifyMessage
  | WsPongMessage
  | WsQuotaExceededMessage
  | WsAuthRevokedMessage;

export type WsClientMessage = WsPingMessage;

export type WsMessage = WsServerMessage | WsClientMessage;

export function serializeWsMessage(msg: WsMessage): string {
  return JSON.stringify(msg);
}

/**
 * Safely parses an incoming WebSocket JSON text frame into a validated `WsMessage`.
 * Returns `null` if malformed or unrecognized.
 */
export function parseWsMessage(raw: string): WsMessage | null {
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || typeof parsed.type !== 'string') {
      return null;
    }

    switch (parsed.type) {
      case 'sync_notify':
        if (typeof parsed.rev !== 'number' || !Number.isFinite(parsed.rev)) {
          return null;
        }
        return {
          type: 'sync_notify',
          rev: parsed.rev,
          sourceDeviceId:
            typeof parsed.sourceDeviceId === 'string' ? parsed.sourceDeviceId : undefined,
          timestamp: typeof parsed.timestamp === 'number' ? parsed.timestamp : undefined,
        };

      case 'ping':
        return {
          type: 'ping',
          ts: typeof parsed.ts === 'number' ? parsed.ts : undefined,
        };

      case 'pong':
        return {
          type: 'pong',
          ts: typeof parsed.ts === 'number' ? parsed.ts : undefined,
        };

      case 'quota_exceeded':
        if (
          typeof parsed.usedBytes !== 'number' ||
          typeof parsed.quotaBytes !== 'number'
        ) {
          return null;
        }
        return {
          type: 'quota_exceeded',
          usedBytes: parsed.usedBytes,
          quotaBytes: parsed.quotaBytes,
          message: typeof parsed.message === 'string' ? parsed.message : undefined,
        };

      case 'auth_revoked': {
        const validReasons: AuthRevokedReason[] = [
          'admin_reset',
          'session_revoked',
          'password_changed',
          'unknown',
        ];
        const reason = validReasons.includes(parsed.reason as AuthRevokedReason)
          ? (parsed.reason as AuthRevokedReason)
          : 'unknown';
        return {
          type: 'auth_revoked',
          reason,
          message: typeof parsed.message === 'string' ? parsed.message : undefined,
        };
      }

      default:
        return null;
    }
  } catch {
    return null;
  }
}
