import {
  DEFAULT_INVITE_MAX_USES,
  DEFAULT_INVITE_TTL_DAYS,
  DEFAULT_MAX_FILE_BYTES,
  DEFAULT_USER_QUOTA_BYTES,
  MAX_SINGLE_FILE_BYTES,
  PAIRING_TTL_MS,
  PAIRING_TTL_SECONDS,
  PROTOCOL_VERSION,
  base64UrlToBytes,
  bytesToBase64Url,
  hmacSha256Bytes,
  utf8ToBytes,
  type AdminCreateInviteRequest,
  type AdminListInvitesResponse,
  type AdminListUsersResponse,
  type AdminResetUserRequest,
  type AdminRevokeInviteResponse,
  type AdminUpdateQuotaRequest,
  type AdminUpdateQuotaResponse,
  type AdminUserSummary,
  type AuthSaltResponse,
  type BootstrapRequest,
  type BootstrapResponse,
  type CreatePairingRequest,
  type CreatePairingResponse,
  type ExchangePairingRequest,
  type ExchangePairingResponse,
  type InviteRecord,
  type InviteRegisterRequest,
  type InviteRegisterResponse,
  type LoginRequest,
  type LoginResponse,
  type ReinitVaultRequest,
  type ReinitVaultResponse,
  type ServerStatusResponse,
  type SessionKind,
  type UserProfile,
  type UserRole,
  type UserStatus,
} from '@edge-sync/protocol';
import {
  hashAuthSecret,
  hashPasswordPBKDF2,
  hashSessionToken,
  randomBase64Url,
  randomId,
  randomShortCode,
  tryNormalizeUsername,
  verifyAuthSecretHash,
  verifyPasswordPBKDF2,
} from './crypto';
import type { DOStateLike, Env } from './env';
import { errorResponse, jsonResponse, parseJsonBody } from './http';
import {
  ADMIN_SESSION_TTL_MS,
  DEVICE_SESSION_TTL_MS,
  SESSION_SLIDING_RENEW_INTERVAL_MS,
  SESSION_TTL_MS,
  type VerifiedSession,
} from './types';

interface UserRow extends Record<string, unknown> {
  id: string;
  username: string;
  vault_id: string;
  role: string;
  auth_mode: string;
  auth_hash: string;
  auth_salt: string;
  kdf_salt: string;
  key_check: string;
  wrapped_vault_key: string | null;
  recovery_wrapped_vault_key: string | null;
  quota_bytes: number;
  max_file_bytes: number;
  used_bytes: number;
  last_active_at: number;
  created_at: number;
  status: string;
}

interface InviteRow extends Record<string, unknown> {
  code: string;
  created_by: string;
  max_uses: number;
  used_count: number;
  quota_bytes: number;
  max_file_bytes: number;
  expires_at: number;
  revoked: number;
  target_username: string | null;
  note: string | null;
  created_at: number;
}

interface SessionRow extends Record<string, unknown> {
  token_hash: string;
  role: string;
  user_id: string;
  vault_id: string;
  username: string;
  device_id: string;
  device_name: string | null;
  session_kind?: string;
  ttl_ms?: number;
  expires_at: number;
  created_at: number;
}

interface PairingRow extends Record<string, unknown> {
  code: string;
  user_id: string;
  vault_id: string;
  username: string;
  encrypted_payload: string | null;
  expires_at: number;
  consumed: number;
  created_at: number;
}

interface RateLimitRow extends Record<string, unknown> {
  key: string;
  count: number;
  window_start: number;
  locked_until: number;
}

interface MetaRow extends Record<string, unknown> {
  key: string;
  value: string;
}

const USERNAME_RE = /^[a-z0-9][a-z0-9._-]{1,31}$/;
const MIN_QUOTA_BYTES = 1024;
const MAX_QUOTA_BYTES = 5 * 1024 * 1024 * 1024; // 5 GiB
const MIN_MAX_FILE_BYTES = 1024;
const WEB_SESSION_DEVICE_NAMES = new Set([
  'Web Portal',
  'Admin Web',
  'Admin Self Pair',
  'Invite Web',
]);

// Anti-brute-force rate limit parameters
const LOGIN_FREE_ATTEMPTS = 5;
const LOGIN_COOLDOWN_SCHEDULE_SECONDS = [30, 120, 300, 900] as const; // max 15m
const LOGIN_FAILURE_DECAY_MS = 60 * 60 * 1000; // 1 hour inactivity decay
const SALT_IP_MAX_PER_MIN = 20;
const INVITE_IP_MAX_PER_MIN = 15;
const PAIRING_IP_MAX_PER_MIN = 15;
const RATE_WINDOW_MS = 60 * 1000;

function validateQuotaBounds(quotaBytes: number, maxFileBytes: number): string | null {
  if (!Number.isFinite(quotaBytes) || quotaBytes < MIN_QUOTA_BYTES || quotaBytes > MAX_QUOTA_BYTES) {
    return '个人空间配额须在 1 KB 至 5 GB 之间';
  }
  if (
    !Number.isFinite(maxFileBytes) ||
    maxFileBytes < MIN_MAX_FILE_BYTES ||
    maxFileBytes > MAX_SINGLE_FILE_BYTES
  ) {
    return '单文件上限须在 1 KB 至 200 MB 之间';
  }
  if (maxFileBytes > quotaBytes) {
    return '单文件上限不能超过个人空间配额';
  }
  return null;
}

function getClientIp(request: Request): string {
  const internalIp = request.headers.get('X-Client-IP')?.trim();
  if (internalIp) return internalIp;
  const cf = request.headers.get('CF-Connecting-IP')?.trim();
  if (cf) return cf;
  const xff = request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim();
  if (xff) return xff;
  return 'unknown';
}

export class AuthDO {
  private readonly state: DOStateLike;
  private initialized = false;

  constructor(state: DOStateLike, _env?: Env) {
    this.state = state;
  }

  private ensureInitialized(): void {
    if (this.initialized) return;
    const sql = this.state.storage.sql;
    sql.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL UNIQUE,
        vault_id TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'user',
        auth_mode TEXT NOT NULL DEFAULT 'auth_secret',
        auth_hash TEXT NOT NULL,
        auth_salt TEXT NOT NULL,
        kdf_salt TEXT NOT NULL,
        key_check TEXT NOT NULL,
        wrapped_vault_key TEXT,
        recovery_wrapped_vault_key TEXT,
        quota_bytes INTEGER NOT NULL,
        max_file_bytes INTEGER NOT NULL,
        used_bytes INTEGER NOT NULL DEFAULT 0,
        last_active_at INTEGER NOT NULL,
        created_at INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'active'
      )
    `);
    sql.exec(`
      CREATE TABLE IF NOT EXISTS sessions (
        token_hash TEXT PRIMARY KEY,
        role TEXT NOT NULL,
        user_id TEXT NOT NULL,
        vault_id TEXT NOT NULL,
        username TEXT NOT NULL,
        device_id TEXT NOT NULL,
        device_name TEXT,
        session_kind TEXT NOT NULL DEFAULT 'device',
        ttl_ms INTEGER NOT NULL DEFAULT 0,
        expires_at INTEGER NOT NULL,
        created_at INTEGER NOT NULL
      )
    `);
    const sessionCols = new Set(
      sql
        .exec<{ name: string }>('PRAGMA table_info(sessions)')
        .toArray()
        .map((c) => c.name),
    );
    if (!sessionCols.has('session_kind')) {
      sql.exec(`ALTER TABLE sessions ADD COLUMN session_kind TEXT NOT NULL DEFAULT 'device'`);
      sql.exec(
        `UPDATE sessions
         SET session_kind = 'web'
         WHERE device_name IN ('Web Portal', 'Admin Web', 'Admin Self Pair', 'Invite Web')`,
      );
    }
    if (!sessionCols.has('ttl_ms')) {
      sql.exec(`ALTER TABLE sessions ADD COLUMN ttl_ms INTEGER NOT NULL DEFAULT 0`);
      sql.exec(
        `UPDATE sessions
         SET ttl_ms = CASE
           WHEN session_kind = 'device' THEN ?
           ELSE MAX(0, expires_at - created_at)
         END`,
        DEVICE_SESSION_TTL_MS,
      );
    }
    sql.exec(`
      CREATE TABLE IF NOT EXISTS invites (
        code TEXT PRIMARY KEY,
        created_by TEXT NOT NULL,
        max_uses INTEGER NOT NULL,
        used_count INTEGER NOT NULL DEFAULT 0,
        quota_bytes INTEGER NOT NULL,
        max_file_bytes INTEGER NOT NULL,
        expires_at INTEGER NOT NULL,
        revoked INTEGER NOT NULL DEFAULT 0,
        target_username TEXT,
        note TEXT,
        created_at INTEGER NOT NULL
      )
    `);
    sql.exec(`
      CREATE TABLE IF NOT EXISTS pairing_sessions (
        code TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        vault_id TEXT NOT NULL,
        username TEXT NOT NULL,
        encrypted_payload TEXT,
        expires_at INTEGER NOT NULL,
        consumed INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
      )
    `);
    sql.exec(`
      CREATE TABLE IF NOT EXISTS meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      )
    `);
    sql.exec(`
      CREATE TABLE IF NOT EXISTS rate_limits (
        key TEXT PRIMARY KEY,
        count INTEGER NOT NULL,
        window_start INTEGER NOT NULL,
        locked_until INTEGER NOT NULL DEFAULT 0
      )
    `);
    sql.exec(`CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id)`);
    sql.exec(`CREATE INDEX IF NOT EXISTS idx_pairing_expires ON pairing_sessions(expires_at)`);
    this.initialized = true;
  }

  private getOrCreateFakeSaltSecret(): string {
    const rows = this.state.storage.sql
      .exec<MetaRow>("SELECT value FROM meta WHERE key = 'fake_salt_secret'")
      .toArray();
    if (rows.length > 0 && rows[0].value) {
      return rows[0].value;
    }
    const secret = randomBase64Url(32);
    this.state.storage.sql.exec(
      "INSERT OR IGNORE INTO meta (key, value) VALUES ('fake_salt_secret', ?)",
      secret,
    );
    const saved = this.state.storage.sql
      .exec<MetaRow>("SELECT value FROM meta WHERE key = 'fake_salt_secret'")
      .toArray();
    return saved[0]?.value ?? secret;
  }

  /**
   * Computes a deterministic 16-byte base64url fake salt indistinguishable from real per-user salts,
   * preventing username enumeration via /api/auth/salt.
   */
  private async computeFakeSalt(username: string): Promise<string> {
    const secretB64 = this.getOrCreateFakeSaltSecret();
    const keyBytes = base64UrlToBytes(secretB64);
    const mac = await hmacSha256Bytes(keyBytes, utf8ToBytes(`edge-sync:fake-salt:v1:${username}`));
    return bytesToBase64Url(mac.subarray(0, 16));
  }

  /**
   * Fixed/sliding 60-second window IP rate limiter stored in SQLite `rate_limits`.
   * Returns `retryAfterSeconds` if limit exceeded, otherwise `null`.
   */
  private checkWindowRateLimit(
    key: string,
    maxRequests: number,
    windowMs: number,
    now: number,
  ): number | null {
    const rows = this.state.storage.sql
      .exec<RateLimitRow>('SELECT * FROM rate_limits WHERE key = ?', key)
      .toArray();
    if (rows.length === 0) {
      this.state.storage.sql.exec(
        'INSERT INTO rate_limits (key, count, window_start, locked_until) VALUES (?, 1, ?, 0)',
        key,
        now,
      );
      return null;
    }
    const row = rows[0];
    const windowStart = Number(row.window_start);
    const count = Number(row.count);
    if (now - windowStart >= windowMs) {
      this.state.storage.sql.exec(
        'UPDATE rate_limits SET count = 1, window_start = ?, locked_until = 0 WHERE key = ?',
        now,
        key,
      );
      return null;
    }
    if (count >= maxRequests) {
      const remainingMs = Math.max(1000, windowStart + windowMs - now);
      return Math.ceil(remainingMs / 1000);
    }
    this.state.storage.sql.exec(
      'UPDATE rate_limits SET count = count + 1 WHERE key = ?',
      key,
    );
    return null;
  }

  /**
   * Checks dual-dimension login lockout (IP + username).
   */
  private checkLoginLockout(ip: string, username: string, now: number): number | null {
    const keys = [`login:ip:${ip}`, `login:user:${username}`];
    let maxWaitMs = 0;
    for (const key of keys) {
      const rows = this.state.storage.sql
        .exec<RateLimitRow>('SELECT * FROM rate_limits WHERE key = ?', key)
        .toArray();
      if (rows.length === 0) continue;
      const lockedUntil = Number(rows[0].locked_until);
      if (lockedUntil > now) {
        maxWaitMs = Math.max(maxWaitMs, lockedUntil - now);
      }
    }
    return maxWaitMs > 0 ? Math.max(1, Math.ceil(maxWaitMs / 1000)) : null;
  }

  /**
   * Records a failed login attempt across both IP and username dimensions.
   * Attempts 1..5: no cooldown (0s). Attempt 6+: exponential 30s -> 120s -> 300s -> 900s (15m cap).
   */
  private recordLoginFailure(ip: string, username: string, now: number): number {
    const keys = [`login:ip:${ip}`, `login:user:${username}`];
    let maxCooldownSec = 0;

    for (const key of keys) {
      const rows = this.state.storage.sql
        .exec<RateLimitRow>('SELECT * FROM rate_limits WHERE key = ?', key)
        .toArray();
      let nextCount = 1;
      if (rows.length > 0) {
        const row = rows[0];
        const expiredDecay =
          now - Number(row.window_start) > LOGIN_FAILURE_DECAY_MS &&
          Number(row.locked_until) <= now;
        nextCount = expiredDecay ? 1 : Number(row.count) + 1;
      }

      let cooldownSec = 0;
      if (nextCount > LOGIN_FREE_ATTEMPTS) {
        const idx = Math.min(
          nextCount - LOGIN_FREE_ATTEMPTS - 1,
          LOGIN_COOLDOWN_SCHEDULE_SECONDS.length - 1,
        );
        cooldownSec = LOGIN_COOLDOWN_SCHEDULE_SECONDS[idx];
      }
      const lockedUntil = cooldownSec > 0 ? now + cooldownSec * 1000 : 0;

      this.state.storage.sql.exec(
        `INSERT INTO rate_limits (key, count, window_start, locked_until)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET
           count = excluded.count,
           window_start = excluded.window_start,
           locked_until = excluded.locked_until`,
        key,
        nextCount,
        now,
        lockedUntil,
      );
      maxCooldownSec = Math.max(maxCooldownSec, cooldownSec);
    }

    return maxCooldownSec;
  }

  private clearLoginFailures(ip: string, username: string): void {
    this.state.storage.sql.exec('DELETE FROM rate_limits WHERE key = ?', `login:ip:${ip}`);
    this.state.storage.sql.exec('DELETE FROM rate_limits WHERE key = ?', `login:user:${username}`);
  }

  private hasAdmin(): boolean {
    const rows = this.state.storage.sql
      .exec<{ c: number }>("SELECT COUNT(*) AS c FROM users WHERE role = 'admin'")
      .toArray();
    return Number(rows[0]?.c ?? 0) > 0;
  }

  private getUserByUsername(username: string): UserRow | null {
    const rows = this.state.storage.sql
      .exec<UserRow>('SELECT * FROM users WHERE username = ?', username)
      .toArray();
    return rows.length > 0 ? rows[0] : null;
  }

  private getUserById(id: string): UserRow | null {
    const rows = this.state.storage.sql
      .exec<UserRow>('SELECT * FROM users WHERE id = ?', id)
      .toArray();
    return rows.length > 0 ? rows[0] : null;
  }

  private toUserProfile(row: UserRow): UserProfile {
    return {
      userId: row.id,
      username: row.username,
      vaultId: row.vault_id,
      role: row.role === 'admin' ? 'admin' : 'user',
      quotaBytes: Number(row.quota_bytes),
      maxFileBytes: Number(row.max_file_bytes),
      usedBytes: Number(row.used_bytes),
      createdAt: Number(row.created_at),
      lastActiveAt: Number(row.last_active_at),
    };
  }

  private toAdminUserSummary(row: UserRow): AdminUserSummary {
    const status: UserStatus = row.status === 'reset_pending' ? 'reset_pending' : 'active';
    return {
      ...this.toUserProfile(row),
      status,
    };
  }

  private toInviteRecord(row: InviteRow): InviteRecord {
    return {
      code: row.code,
      createdAt: Number(row.created_at),
      expiresAt: Number(row.expires_at),
      maxUses: Number(row.max_uses),
      usedCount: Number(row.used_count),
      revoked: Number(row.revoked) === 1,
      quotaBytes: Number(row.quota_bytes),
      maxFileBytes: Number(row.max_file_bytes),
      ...(row.note ? { note: row.note } : {}),
    };
  }

  private async issueSession(params: {
    user: UserRow;
    deviceId?: string;
    deviceName?: string;
    sessionKind?: SessionKind;
    ttlMs?: number;
    now: number;
  }): Promise<{ token: string; deviceId: string; expiresAt: number; ttlMs: number; sessionKind: SessionKind }> {
    this.state.storage.sql.exec('DELETE FROM sessions WHERE expires_at < ?', params.now);
    const token = randomBase64Url(32);
    const tokenHash = await hashSessionToken(token);
    const deviceId = params.deviceId?.trim() || randomId('dev');
    const sessionKind: SessionKind = params.sessionKind ?? 'device';
    const ttlMs =
      params.ttlMs ??
      (sessionKind === 'device'
        ? DEVICE_SESSION_TTL_MS
        : params.user.role === 'admin'
          ? ADMIN_SESSION_TTL_MS
          : SESSION_TTL_MS);
    const expiresAt = params.now + ttlMs;
    this.state.storage.sql.exec(
      `INSERT INTO sessions (token_hash, role, user_id, vault_id, username, device_id, device_name, session_kind, ttl_ms, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      tokenHash,
      params.user.role,
      params.user.id,
      params.user.vault_id,
      params.user.username,
      deviceId,
      params.deviceName ?? null,
      sessionKind,
      ttlMs,
      expiresAt,
      params.now,
    );
    return { token, deviceId, expiresAt, ttlMs, sessionKind };
  }

  async fetch(request: Request): Promise<Response> {
    this.ensureInitialized();
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method.toUpperCase();
    const now = Date.now();
    const clientIp = getClientIp(request);

    try {
      // GET /status
      if (method === 'GET' && path === '/status') {
        const res: ServerStatusResponse = {
          bootstrapped: this.hasAdmin(),
          protocolVersion: PROTOCOL_VERSION,
        };
        return jsonResponse(res);
      }

      // POST /bootstrap (one-time admin initialization)
      if (method === 'POST' && path === '/bootstrap') {
        if (this.hasAdmin()) {
          return errorResponse(409, 'ALREADY_BOOTSTRAPPED', '管理员已完成初始化，无法重复初始化');
        }
        const body = await parseJsonBody<
          Partial<BootstrapRequest> & { password?: string }
        >(request);
        if (!body || typeof body.username !== 'string') {
          return errorResponse(400, 'BAD_REQUEST', '请提供管理员用户名与认证凭据');
        }
        const username = tryNormalizeUsername(body.username);
        if (!username || !USERNAME_RE.test(username)) {
          return errorResponse(
            400,
            'BAD_REQUEST',
            '用户名需为 2-32 位小写字母、数字或 . _ -',
          );
        }

        const userId = randomId('usr');
        const vaultId = randomId('vlt');
        const authSalt = randomBase64Url(16);
        let authMode: 'auth_secret' | 'pbkdf2' = 'auth_secret';
        let authHash = '';
        let kdfSalt = '';
        let keyCheck = '';

        if (typeof body.authSecret === 'string' && body.authSecret.length > 0) {
          if (typeof body.salt !== 'string' || !body.salt || typeof body.keyCheck !== 'string' || !body.keyCheck) {
            return errorResponse(400, 'BAD_REQUEST', '缺少 salt 或 keyCheck 参数');
          }
          authHash = await hashAuthSecret(body.authSecret, authSalt);
          kdfSalt = body.salt;
          keyCheck = body.keyCheck;
        } else if (typeof body.password === 'string' && body.password.length >= 8) {
          authMode = 'pbkdf2';
          authHash = await hashPasswordPBKDF2(body.password, authSalt);
          kdfSalt = randomBase64Url(16);
          keyCheck = '';
        } else {
          return errorResponse(400, 'BAD_REQUEST', '请提供有效的 authSecret 或至少 8 位密码');
        }

        this.state.storage.sql.exec(
          `INSERT INTO users (
             id, username, vault_id, role, auth_mode, auth_hash, auth_salt, kdf_salt,
             key_check, wrapped_vault_key, recovery_wrapped_vault_key,
             quota_bytes, max_file_bytes, used_bytes, last_active_at, created_at, status
           ) VALUES (?, ?, ?, 'admin', ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, 'active')`,
          userId,
          username,
          vaultId,
          authMode,
          authHash,
          authSalt,
          kdfSalt,
          keyCheck,
          body.wrappedVaultKey ?? null,
          body.recoveryWrappedVaultKey ?? null,
          DEFAULT_USER_QUOTA_BYTES,
          DEFAULT_MAX_FILE_BYTES,
          now,
          now,
        );

        const admin = this.getUserById(userId)!;
        const session = await this.issueSession({
          user: admin,
          deviceName: body.deviceName ?? 'Admin Web',
          sessionKind: 'web',
          ttlMs: SESSION_TTL_MS,
          now,
        });

        const res: BootstrapResponse = {
          user: this.toUserProfile(admin),
          token: session.token,
          deviceId: session.deviceId,
        };
        return jsonResponse(res, 201);
      }

      // GET /salt?username=<username> (IP rate-limited + deterministic fake salt anti-enumeration)
      if (method === 'GET' && path === '/salt') {
        const retryAfter = this.checkWindowRateLimit(
          `rl:salt:ip:${clientIp}`,
          SALT_IP_MAX_PER_MIN,
          RATE_WINDOW_MS,
          now,
        );
        if (retryAfter !== null) {
          return errorResponse(
            429,
            'RATE_LIMITED',
            `请求过于频繁，请 ${retryAfter} 秒后重试`,
            undefined,
            retryAfter,
          );
        }
        const rawUser = url.searchParams.get('username');
        const username = rawUser ? tryNormalizeUsername(rawUser) : null;
        if (!username) {
          return errorResponse(400, 'BAD_REQUEST', '请提供 username 参数');
        }
        const user = this.getUserByUsername(username);
        if (!user || user.status !== 'active') {
          const fakeSalt = await this.computeFakeSalt(username);
          const res: AuthSaltResponse = { username, salt: fakeSalt };
          return jsonResponse(res);
        }
        const res: AuthSaltResponse = {
          username: user.username,
          salt: user.kdf_salt,
        };
        return jsonResponse(res);
      }

      // GET /invite/:code (IP rate-limited 15/min)
      if (method === 'GET' && path.startsWith('/invite/')) {
        const retryAfter = this.checkWindowRateLimit(
          `rl:invite:ip:${clientIp}`,
          INVITE_IP_MAX_PER_MIN,
          RATE_WINDOW_MS,
          now,
        );
        if (retryAfter !== null) {
          return errorResponse(
            429,
            'RATE_LIMITED',
            `请求过于频繁，请 ${retryAfter} 秒后重试`,
            undefined,
            retryAfter,
          );
        }
        const code = decodeURIComponent(path.slice('/invite/'.length)).trim();
        const rows = this.state.storage.sql
          .exec<InviteRow>('SELECT * FROM invites WHERE code = ?', code)
          .toArray();
        if (rows.length === 0) {
          return errorResponse(404, 'INVALID_INVITE', '邀请码不存在');
        }
        const inv = rows[0];
        const expired = Number(inv.expires_at) < now;
        const exhausted = Number(inv.used_count) >= Number(inv.max_uses);
        const revoked = Number(inv.revoked) === 1;
        return jsonResponse({
          valid: !expired && !exhausted && !revoked,
          expired,
          exhausted,
          revoked,
          quotaBytes: Number(inv.quota_bytes),
          maxFileBytes: Number(inv.max_file_bytes),
          expiresAt: Number(inv.expires_at),
          targetUsername: inv.target_username ?? null,
        });
      }

      // POST /register (invite-based multi-tenant registration, also supports reset_pending slot)
      if (method === 'POST' && path === '/register') {
        const body = await parseJsonBody<Partial<InviteRegisterRequest>>(request);
        if (
          !body ||
          !body.inviteCode ||
          !body.username ||
          !body.authSecret ||
          !body.salt ||
          !body.keyCheck
        ) {
          return errorResponse(400, 'BAD_REQUEST', '注册参数不完整');
        }
        const username = tryNormalizeUsername(body.username);
        if (!username || !USERNAME_RE.test(username)) {
          return errorResponse(
            400,
            'BAD_REQUEST',
            '用户名需为 2-32 位小写字母、数字或 . _ -',
          );
        }

        const invRows = this.state.storage.sql
          .exec<InviteRow>('SELECT * FROM invites WHERE code = ?', body.inviteCode.trim())
          .toArray();
        if (invRows.length === 0) {
          return errorResponse(404, 'INVALID_INVITE', '邀请码无效');
        }
        const inv = invRows[0];
        if (Number(inv.revoked) === 1) {
          return errorResponse(410, 'INVALID_INVITE', '该邀请链接已被管理员撤销');
        }
        if (Number(inv.expires_at) < now) {
          return errorResponse(410, 'INVITE_EXPIRED', '该邀请链接已过期');
        }
        if (Number(inv.used_count) >= Number(inv.max_uses)) {
          return errorResponse(410, 'INVALID_INVITE', '该邀请链接可用名额已满');
        }
        if (inv.target_username && inv.target_username !== username) {
          return errorResponse(
            403,
            'INVALID_INVITE',
            `该重置链接仅限用户 ${inv.target_username} 使用`,
          );
        }

        const existing = this.getUserByUsername(username);
        const authSalt = randomBase64Url(16);
        const authHash = await hashAuthSecret(body.authSecret, authSalt);

        let user: UserRow;
        if (existing) {
          if (existing.status !== 'reset_pending') {
            return errorResponse(409, 'USER_EXISTS', '该用户名已被占用');
          }
          this.state.storage.sql.exec(
            `UPDATE users
             SET auth_mode = 'auth_secret', auth_hash = ?, auth_salt = ?, kdf_salt = ?,
                 key_check = ?, wrapped_vault_key = ?, recovery_wrapped_vault_key = ?,
                 used_bytes = 0, last_active_at = ?, status = 'active'
             WHERE id = ?`,
            authHash,
            authSalt,
            body.salt,
            body.keyCheck,
            body.wrappedVaultKey ?? null,
            body.recoveryWrappedVaultKey ?? null,
            now,
            existing.id,
          );
          user = this.getUserById(existing.id)!;
        } else {
          const userId = randomId('usr');
          const vaultId = randomId('vlt');
          this.state.storage.sql.exec(
            `INSERT INTO users (
               id, username, vault_id, role, auth_mode, auth_hash, auth_salt, kdf_salt,
               key_check, wrapped_vault_key, recovery_wrapped_vault_key,
               quota_bytes, max_file_bytes, used_bytes, last_active_at, created_at, status
             ) VALUES (?, ?, ?, 'user', 'auth_secret', ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, 'active')`,
            userId,
            username,
            vaultId,
            authHash,
            authSalt,
            body.salt,
            body.keyCheck,
            body.wrappedVaultKey ?? null,
            body.recoveryWrappedVaultKey ?? null,
            Number(inv.quota_bytes),
            Number(inv.max_file_bytes),
            now,
            now,
          );
          user = this.getUserById(userId)!;
        }

        this.state.storage.sql.exec(
          'UPDATE invites SET used_count = used_count + 1 WHERE code = ?',
          inv.code,
        );

        const session = await this.issueSession({
          user,
          deviceName: body.deviceName ?? 'Web',
          sessionKind: 'device',
          ttlMs: DEVICE_SESSION_TTL_MS,
          now,
        });

        const res: InviteRegisterResponse = {
          user: this.toUserProfile(user),
          token: session.token,
          deviceId: session.deviceId,
        };
        return jsonResponse(res, 201);
      }

      // POST /reinit (re-initialize a slot after admin reset)
      if (method === 'POST' && path === '/reinit') {
        const body = await parseJsonBody<Partial<ReinitVaultRequest>>(request);
        if (!body || !body.username || !body.authSecret || !body.salt || !body.keyCheck) {
          return errorResponse(400, 'BAD_REQUEST', '重设参数不完整');
        }
        const username = tryNormalizeUsername(body.username);
        if (!username) {
          return errorResponse(400, 'BAD_REQUEST', '无效用户名');
        }
        const existing = this.getUserByUsername(username);
        if (!existing) {
          return errorResponse(404, 'NOT_FOUND', '用户不存在');
        }
        if (existing.status !== 'reset_pending') {
          return errorResponse(409, 'CONFLICT', '该账号当前未处于待重设状态');
        }

        if (body.inviteCode) {
          const invRows = this.state.storage.sql
            .exec<InviteRow>('SELECT * FROM invites WHERE code = ?', body.inviteCode.trim())
            .toArray();
          if (invRows.length === 0) {
            return errorResponse(404, 'INVALID_INVITE', '重设邀请码无效');
          }
          const inv = invRows[0];
          if (Number(inv.revoked) === 1 || Number(inv.used_count) >= Number(inv.max_uses)) {
            return errorResponse(410, 'INVALID_INVITE', '重设邀请码已失效');
          }
          if (Number(inv.expires_at) < now) {
            return errorResponse(410, 'INVITE_EXPIRED', '重设邀请码已过期');
          }
          if (inv.target_username && inv.target_username !== username) {
            return errorResponse(403, 'INVALID_INVITE', '重设邀请码与用户名不匹配');
          }
          this.state.storage.sql.exec(
            'UPDATE invites SET used_count = used_count + 1 WHERE code = ?',
            inv.code,
          );
        }

        const authSalt = randomBase64Url(16);
        const authHash = await hashAuthSecret(body.authSecret, authSalt);
        this.state.storage.sql.exec(
          `UPDATE users
           SET auth_mode = 'auth_secret', auth_hash = ?, auth_salt = ?, kdf_salt = ?,
               key_check = ?, wrapped_vault_key = ?, recovery_wrapped_vault_key = ?,
               used_bytes = 0, last_active_at = ?, status = 'active'
           WHERE id = ?`,
          authHash,
          authSalt,
          body.salt,
          body.keyCheck,
          body.wrappedVaultKey ?? null,
          body.recoveryWrappedVaultKey ?? null,
          now,
          existing.id,
        );

        const updated = this.getUserById(existing.id)!;
        const session = await this.issueSession({
          user: updated,
          deviceName: body.deviceName ?? 'Reinit Device',
          sessionKind: 'device',
          ttlMs: DEVICE_SESSION_TTL_MS,
          now,
        });

        const res: ReinitVaultResponse = {
          user: this.toUserProfile(updated),
          token: session.token,
          deviceId: session.deviceId,
        };
        return jsonResponse(res, 200);
      }

      // POST /login (dual-dimension IP + username exponential backoff, uniform 401 anti-enumeration)
      if (method === 'POST' && path === '/login') {
        const body = await parseJsonBody<
          Partial<LoginRequest> & { password?: string; rememberMe?: boolean; skipCookie?: boolean }
        >(request);
        if (!body || !body.username) {
          return errorResponse(400, 'BAD_REQUEST', '请提供用户名和认证密钥');
        }
        const username = tryNormalizeUsername(body.username);
        if (!username) {
          return errorResponse(400, 'BAD_REQUEST', '用户名格式错误');
        }

        const lockedSec = this.checkLoginLockout(clientIp, username, now);
        if (lockedSec !== null) {
          return errorResponse(
            429,
            'RATE_LIMITED',
            `登录尝试过多，请 ${lockedSec} 秒后重试`,
            undefined,
            lockedSec,
          );
        }

        const user = this.getUserByUsername(username);
        let valid = false;
        if (user && user.status === 'active') {
          if (user.auth_mode === 'pbkdf2' && typeof body.password === 'string') {
            valid = await verifyPasswordPBKDF2(body.password, user.auth_salt, user.auth_hash);
          } else if (typeof body.authSecret === 'string' && body.authSecret.length > 0) {
            valid = await verifyAuthSecretHash(body.authSecret, user.auth_salt, user.auth_hash);
          }
        }

        if (!user || !valid) {
          const cooldownSec = this.recordLoginFailure(clientIp, username, now);
          if (cooldownSec > 0) {
            return errorResponse(
              429,
              'RATE_LIMITED',
              `登录尝试过多，请 ${cooldownSec} 秒后重试`,
              undefined,
              cooldownSec,
            );
          }
          return errorResponse(401, 'UNAUTHORIZED', '用户名或主密码错误');
        }

        // Login succeeded -> clear failure counters immediately
        this.clearLoginFailures(clientIp, username);
        this.state.storage.sql.exec('UPDATE users SET last_active_at = ? WHERE id = ?', now, user.id);
        const refreshed = this.getUserById(user.id)!;
        const trimmedDeviceName = typeof body.deviceName === 'string' ? body.deviceName.trim() : '';
        const isExplicitWeb =
          body.sessionKind === 'web' ||
          typeof body.rememberMe === 'boolean' ||
          body.skipCookie === true ||
          WEB_SESSION_DEVICE_NAMES.has(trimmedDeviceName);
        const sessionKind: SessionKind =
          body.sessionKind === 'device'
            ? 'device'
            : isExplicitWeb
              ? 'web'
              : trimmedDeviceName.length > 0
                ? 'device'
                : 'web';
        const ttlMs =
          sessionKind === 'device'
            ? DEVICE_SESSION_TTL_MS
            : refreshed.role === 'admin' && body.rememberMe !== true
              ? ADMIN_SESSION_TTL_MS
              : SESSION_TTL_MS;
        const session = await this.issueSession({
          user: refreshed,
          deviceName: trimmedDeviceName || 'Device',
          sessionKind,
          ttlMs,
          now,
        });

        const res: LoginResponse = {
          user: this.toUserProfile(refreshed),
          token: session.token,
          deviceId: session.deviceId,
          salt: refreshed.kdf_salt,
          keyCheck: refreshed.key_check,
          ...(refreshed.wrapped_vault_key ? { wrappedVaultKey: refreshed.wrapped_vault_key } : {}),
          ...(refreshed.recovery_wrapped_vault_key
            ? { recoveryWrappedVaultKey: refreshed.recovery_wrapped_vault_key }
            : {}),
        };
        return jsonResponse(res);
      }

      // POST /logout
      if (method === 'POST' && path === '/logout') {
        const body = await parseJsonBody<{ token?: string }>(request);
        if (body?.token) {
          const tokenHash = await hashSessionToken(body.token);
          this.state.storage.sql.exec('DELETE FROM sessions WHERE token_hash = ?', tokenHash);
        }
        return jsonResponse({ ok: true });
      }

      // POST /verify (internal session check called by Worker)
      if (method === 'POST' && path === '/verify') {
        const body = await parseJsonBody<{ token?: string; requiredRole?: UserRole }>(request);
        if (!body?.token) {
          return errorResponse(401, 'UNAUTHORIZED', '缺少认证令牌');
        }
        const tokenHash = await hashSessionToken(body.token);
        const rows = this.state.storage.sql
          .exec<SessionRow>('SELECT * FROM sessions WHERE token_hash = ?', tokenHash)
          .toArray();
        if (rows.length === 0) {
          return errorResponse(401, 'AUTH_REVOKED', '会话已失效或已被重置，请重新登录');
        }
        const session = rows[0];
        if (Number(session.expires_at) < now) {
          this.state.storage.sql.exec('DELETE FROM sessions WHERE token_hash = ?', tokenHash);
          return errorResponse(401, 'UNAUTHORIZED', '会话已过期，请重新登录');
        }
        const user = this.getUserById(session.user_id);
        if (!user || user.status !== 'active') {
          this.state.storage.sql.exec('DELETE FROM sessions WHERE token_hash = ?', tokenHash);
          return errorResponse(401, 'AUTH_REVOKED', '账号槽位已被重置，请重新初始化连接');
        }
        if (body.requiredRole === 'admin' && user.role !== 'admin') {
          return errorResponse(403, 'FORBIDDEN', '仅管理员可执行此操作');
        }
        const sessionKind: SessionKind = session.session_kind === 'web' ? 'web' : 'device';
        const storedTtlMs = Number(session.ttl_ms ?? 0);
        const inferredTtlMs =
          storedTtlMs > 0 ? storedTtlMs : Math.max(0, Number(session.expires_at) - Number(session.created_at));
        const slidingTtlMs =
          sessionKind === 'device'
            ? DEVICE_SESSION_TTL_MS
            : inferredTtlMs >= SESSION_TTL_MS
              ? SESSION_TTL_MS
              : 0;
        let renewed = false;
        if (
          slidingTtlMs > 0 &&
          Number(session.expires_at) < now + slidingTtlMs - SESSION_SLIDING_RENEW_INTERVAL_MS
        ) {
          const nextExpiresAt = now + slidingTtlMs;
          this.state.storage.sql.exec(
            'UPDATE sessions SET expires_at = ?, ttl_ms = ? WHERE token_hash = ?',
            nextExpiresAt,
            slidingTtlMs,
            tokenHash,
          );
          renewed = true;
        }
        const verified: VerifiedSession = {
          role: user.role === 'admin' ? 'admin' : 'user',
          userId: user.id,
          vaultId: user.vault_id,
          username: user.username,
          deviceId: session.device_id,
          quotaBytes: Number(user.quota_bytes),
          maxFileBytes: Number(user.max_file_bytes),
          sessionKind,
          ...(renewed
            ? { renewed: true, ttlSeconds: Math.floor(slidingTtlMs / 1000) }
            : {}),
        };
        return jsonResponse(verified);
      }

      // GET /pairing/status/:code (read-only status for zero-knowledge /p/:code landing page)
      if (method === 'GET' && path.startsWith('/pairing/status/')) {
        const code = decodeURIComponent(path.slice('/pairing/status/'.length)).trim().toUpperCase();
        const rows = this.state.storage.sql
          .exec<PairingRow>('SELECT * FROM pairing_sessions WHERE code = ?', code)
          .toArray();
        if (rows.length === 0) {
          return jsonResponse({ valid: false, expired: false });
        }
        const row = rows[0];
        const expiresAt = Number(row.expires_at);
        const expired = expiresAt < now;
        const consumed = Number(row.consumed) === 1;
        return jsonResponse({
          valid: !expired && !consumed,
          expired,
          expiresAt,
        });
      }

      // POST /pairing/create (5-minute one-time short code)
      if (method === 'POST' && path === '/pairing/create') {
        const body = await parseJsonBody<CreatePairingRequest & { userId?: string }>(request);
        if (!body?.userId) {
          return errorResponse(400, 'BAD_REQUEST', '缺少 userId');
        }
        const user = this.getUserById(body.userId);
        if (!user || user.status !== 'active') {
          return errorResponse(401, 'AUTH_REVOKED', '用户状态无效');
        }
        this.state.storage.sql.exec(
          'DELETE FROM pairing_sessions WHERE expires_at < ? OR consumed = 1',
          now,
        );
        const pairingCode = randomShortCode(8);
        const expiresAt = now + PAIRING_TTL_MS;
        this.state.storage.sql.exec(
          `INSERT INTO pairing_sessions (code, user_id, vault_id, username, encrypted_payload, expires_at, consumed, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
          pairingCode,
          user.id,
          user.vault_id,
          user.username,
          body.encryptedPayload ?? null,
          expiresAt,
          now,
        );
        const res: CreatePairingResponse = {
          pairingCode,
          expiresAt,
          ttlSeconds: PAIRING_TTL_SECONDS,
        };
        return jsonResponse(res, 201);
      }

      // POST /pairing/exchange (IP rate-limited 15/min, single-use redemption -> destroys code)
      if (method === 'POST' && path === '/pairing/exchange') {
        const retryAfter = this.checkWindowRateLimit(
          `rl:pair:ip:${clientIp}`,
          PAIRING_IP_MAX_PER_MIN,
          RATE_WINDOW_MS,
          now,
        );
        if (retryAfter !== null) {
          return errorResponse(
            429,
            'RATE_LIMITED',
            `配对请求过于频繁，请 ${retryAfter} 秒后重试`,
            undefined,
            retryAfter,
          );
        }
        const body = await parseJsonBody<Partial<ExchangePairingRequest>>(request);
        if (!body?.pairingCode) {
          return errorResponse(400, 'BAD_REQUEST', '请提供配对短码');
        }
        const code = body.pairingCode.trim().toUpperCase();
        const rows = this.state.storage.sql
          .exec<PairingRow>('SELECT * FROM pairing_sessions WHERE code = ?', code)
          .toArray();
        if (rows.length === 0) {
          return errorResponse(404, 'PAIRING_INVALID', '配对码无效或已被使用');
        }
        const row = rows[0];
        this.state.storage.sql.exec('DELETE FROM pairing_sessions WHERE code = ?', code);
        if (Number(row.consumed) === 1) {
          return errorResponse(410, 'PAIRING_INVALID', '配对码已被使用，请重新生成');
        }
        if (Number(row.expires_at) < now) {
          return errorResponse(410, 'PAIRING_EXPIRED', '配对码已超过 5 分钟有效期，请重新生成');
        }

        const user = this.getUserById(row.user_id);
        if (!user || user.status !== 'active') {
          return errorResponse(401, 'AUTH_REVOKED', '关联账号已失效');
        }

        this.state.storage.sql.exec('UPDATE users SET last_active_at = ? WHERE id = ?', now, user.id);
        const refreshed = this.getUserById(user.id)!;
        const session = await this.issueSession({
          user: refreshed,
          deviceName: body.deviceName ?? 'Paired Device',
          sessionKind: 'device',
          ttlMs: DEVICE_SESSION_TTL_MS,
          now,
        });

        const res: ExchangePairingResponse = {
          user: this.toUserProfile(refreshed),
          token: session.token,
          deviceId: session.deviceId,
          salt: refreshed.kdf_salt,
          keyCheck: refreshed.key_check,
          ...(refreshed.wrapped_vault_key ? { wrappedVaultKey: refreshed.wrapped_vault_key } : {}),
          ...(refreshed.recovery_wrapped_vault_key
            ? { recoveryWrappedVaultKey: refreshed.recovery_wrapped_vault_key }
            : {}),
          ...(row.encrypted_payload ? { encryptedPayload: row.encrypted_payload } : {}),
        };
        return jsonResponse(res);
      }

      // GET /admin/users (strictly metadata only — NEVER any filenames or note contents)
      if (method === 'GET' && path === '/admin/users') {
        const rows = this.state.storage.sql
          .exec<UserRow>('SELECT * FROM users ORDER BY created_at DESC')
          .toArray();
        const users = rows.map((r) => this.toAdminUserSummary(r));
        const totalUsedBytes = users.reduce((sum, u) => sum + u.usedBytes, 0);
        const res: AdminListUsersResponse = { users, totalUsedBytes };
        return jsonResponse(res);
      }

      // PATCH /admin/users/:userId/quota
      if (method === 'PATCH' && path.startsWith('/admin/users/') && path.endsWith('/quota')) {
        const userId = decodeURIComponent(path.slice('/admin/users/'.length, -'/quota'.length));
        const user = this.getUserById(userId);
        if (!user) {
          return errorResponse(404, 'NOT_FOUND', '用户不存在');
        }
        const body = await parseJsonBody<AdminUpdateQuotaRequest>(request);
        if (!body) {
          return errorResponse(400, 'BAD_REQUEST', '无效请求体');
        }
        if (body.quotaBytes !== undefined && (typeof body.quotaBytes !== 'number' || !Number.isFinite(body.quotaBytes))) {
          return errorResponse(400, 'BAD_REQUEST', '个人空间配额必须为有效数字');
        }
        if (body.maxFileBytes !== undefined && (typeof body.maxFileBytes !== 'number' || !Number.isFinite(body.maxFileBytes))) {
          return errorResponse(400, 'BAD_REQUEST', '单文件上限必须为有效数字');
        }
        const quotaBytes =
          body.quotaBytes !== undefined ? Math.floor(body.quotaBytes) : Number(user.quota_bytes);
        const maxFileBytes =
          body.maxFileBytes !== undefined
            ? Math.floor(body.maxFileBytes)
            : Number(user.max_file_bytes);

        const boundsErr = validateQuotaBounds(quotaBytes, maxFileBytes);
        if (boundsErr) {
          return errorResponse(400, 'BAD_REQUEST', boundsErr);
        }

        this.state.storage.sql.exec(
          'UPDATE users SET quota_bytes = ?, max_file_bytes = ? WHERE id = ?',
          quotaBytes,
          maxFileBytes,
          userId,
        );
        const updated = this.getUserById(userId)!;
        const res: AdminUpdateQuotaResponse = { user: this.toAdminUserSummary(updated) };
        return jsonResponse(res);
      }

      // POST /admin/users/:userId/reset
      if (method === 'POST' && path.startsWith('/admin/users/') && path.endsWith('/reset')) {
        const userId = decodeURIComponent(path.slice('/admin/users/'.length, -'/reset'.length));
        const user = this.getUserById(userId);
        if (!user) {
          return errorResponse(404, 'NOT_FOUND', '用户不存在');
        }
        const body = (await parseJsonBody<AdminResetUserRequest>(request)) ?? {};
        const countRows = this.state.storage.sql
          .exec<{ c: number }>('SELECT COUNT(*) AS c FROM sessions WHERE user_id = ?', userId)
          .toArray();
        const revokedSessions = Number(countRows[0]?.c ?? 0);

        this.state.storage.sql.exec('DELETE FROM sessions WHERE user_id = ?', userId);
        this.state.storage.sql.exec('DELETE FROM pairing_sessions WHERE user_id = ?', userId);

        let inviteCode: string | undefined;
        const oldVaultId = user.vault_id;
        if (body.deleteUser) {
          this.state.storage.sql.exec('DELETE FROM users WHERE id = ?', userId);
        } else {
          const newVaultId = randomId('vlt');
          this.state.storage.sql.exec(
            `UPDATE users
             SET vault_id = ?, auth_hash = '', auth_salt = '', kdf_salt = '', key_check = '',
                 wrapped_vault_key = NULL, recovery_wrapped_vault_key = NULL,
                 used_bytes = 0, status = 'reset_pending', last_active_at = ?
             WHERE id = ?`,
            newVaultId,
            now,
            userId,
          );
          inviteCode = randomShortCode(10);
          const expiresAt = now + DEFAULT_INVITE_TTL_DAYS * 24 * 60 * 60 * 1000;
          this.state.storage.sql.exec(
            `INSERT INTO invites (code, created_by, max_uses, used_count, quota_bytes, max_file_bytes, expires_at, revoked, target_username, note, created_at)
             VALUES (?, 'admin', 1, 0, ?, ?, ?, 0, ?, ?, ?)`,
            inviteCode,
            Number(user.quota_bytes),
            Number(user.max_file_bytes),
            expiresAt,
            user.username,
            `重置专用 (${user.username})`,
            now,
          );
        }

        return jsonResponse({
          userId: user.id,
          username: user.username,
          vaultId: oldVaultId,
          freedBytes: Number(user.used_bytes),
          revokedSessions,
          ...(inviteCode ? { inviteCode } : {}),
        });
      }

      // GET /admin/invites
      if (method === 'GET' && path === '/admin/invites') {
        const rows = this.state.storage.sql
          .exec<InviteRow>('SELECT * FROM invites ORDER BY created_at DESC')
          .toArray();
        const res: AdminListInvitesResponse = {
          invites: rows.map((r) => this.toInviteRecord(r)),
        };
        return jsonResponse(res);
      }

      // POST /admin/invites
      if (method === 'POST' && path === '/admin/invites') {
        const body =
          (await parseJsonBody<AdminCreateInviteRequest & { createdBy?: string }>(request)) ?? {};
        if (body.quotaBytes !== undefined && (typeof body.quotaBytes !== 'number' || !Number.isFinite(body.quotaBytes))) {
          return errorResponse(400, 'BAD_REQUEST', '单人空间配额必须为有效数字');
        }
        if (body.maxFileBytes !== undefined && (typeof body.maxFileBytes !== 'number' || !Number.isFinite(body.maxFileBytes))) {
          return errorResponse(400, 'BAD_REQUEST', '单文件上限必须为有效数字');
        }
        const maxUses = Math.max(
          1,
          Math.min(100, Math.floor(body.maxUses ?? DEFAULT_INVITE_MAX_USES)),
        );
        const expiresInDays = Math.max(
          1,
          Math.min(365, Math.floor(body.expiresInDays ?? DEFAULT_INVITE_TTL_DAYS)),
        );
        const quotaBytes = Math.floor(body.quotaBytes ?? DEFAULT_USER_QUOTA_BYTES);
        const maxFileBytes = Math.floor(body.maxFileBytes ?? DEFAULT_MAX_FILE_BYTES);
        const boundsErr = validateQuotaBounds(quotaBytes, maxFileBytes);
        if (boundsErr) {
          return errorResponse(400, 'BAD_REQUEST', boundsErr);
        }

        const code = randomShortCode(10);
        const expiresAt = now + expiresInDays * 24 * 60 * 60 * 1000;
        this.state.storage.sql.exec(
          `INSERT INTO invites (code, created_by, max_uses, used_count, quota_bytes, max_file_bytes, expires_at, revoked, target_username, note, created_at)
           VALUES (?, ?, ?, 0, ?, ?, ?, 0, NULL, ?, ?)`,
          code,
          body.createdBy ?? 'admin',
          maxUses,
          quotaBytes,
          maxFileBytes,
          expiresAt,
          body.note ?? null,
          now,
        );
        const row = this.state.storage.sql
          .exec<InviteRow>('SELECT * FROM invites WHERE code = ?', code)
          .toArray()[0];
        return jsonResponse({ invite: this.toInviteRecord(row) }, 201);
      }

      // DELETE /admin/invites/inactive or POST /admin/invites/prune
      if (
        (method === 'DELETE' && path === '/admin/invites/inactive') ||
        (method === 'POST' && path === '/admin/invites/prune')
      ) {
        const result = this.state.storage.sql.exec(
          'DELETE FROM invites WHERE revoked = 1 OR expires_at < ? OR used_count >= max_uses',
          now,
        );
        return jsonResponse({ deletedCount: Number(result.rowsWritten ?? 0) });
      }

      // DELETE /admin/invites/:code (physical deletion)
      if (method === 'DELETE' && path.startsWith('/admin/invites/')) {
        const code = decodeURIComponent(path.slice('/admin/invites/'.length));
        this.state.storage.sql.exec('DELETE FROM invites WHERE code = ?', code);
        const res: AdminRevokeInviteResponse = { code, revoked: true };
        return jsonResponse(res);
      }

      // POST /_internal/usage
      if (method === 'POST' && path === '/_internal/usage') {
        const body = await parseJsonBody<{ userId?: string; usedBytes?: number; activeAt?: number }>(
          request,
        );
        if (body?.userId) {
          if (typeof body.usedBytes === 'number' && Number.isFinite(body.usedBytes)) {
            this.state.storage.sql.exec(
              'UPDATE users SET used_bytes = ?, last_active_at = ? WHERE id = ?',
              Math.max(0, Math.floor(body.usedBytes)),
              body.activeAt ?? now,
              body.userId,
            );
          } else {
            this.state.storage.sql.exec(
              'UPDATE users SET last_active_at = ? WHERE id = ?',
              body.activeAt ?? now,
              body.userId,
            );
          }
        }
        return jsonResponse({ ok: true });
      }

      return errorResponse(404, 'NOT_FOUND', 'AuthDO route not found');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Internal error';
      return errorResponse(500, 'INTERNAL_ERROR', message);
    }
  }
}
