import {
  createKeyCheck,
  deriveMasterKeys,
  generateSalt,
  hashAuthSecret,
  verifyAuthSecretHash,
  type AuthSaltResponse,
  type ChunkUploadResponse,
  type ChunksExistsRequest,
  type ChunksExistsResponse,
  type CreatePairingResponse,
  type ExchangePairingRequest,
  type ExchangePairingResponse,
  type LoginRequest,
  type LoginResponse,
  type VaultBatchRequest,
  type VaultBatchResponse,
  type VaultChangesResponse,
  type VaultFileRecord,
  type VaultHistoryEntry,
  type VaultHistoryResponse,
} from "@edge-sync/protocol";
import type { HttpRequestOptions, HttpResponseData, HttpTransport } from "../src/api-client";
import type { VaultFileStat, VaultIO, VaultListResult } from "../src/vault-fs";

export interface MemoryFileEntry {
  data: Uint8Array;
  mtime: number;
}

/**
 * In-memory VaultIO that mimics Obsidian's app.vault.adapter and optionally invokes
 * event hooks on write/remove to test anti-ping-pong (`internalWrites`) faithfully.
 */
export class MemoryVaultIO implements VaultIO {
  readonly files = new Map<string, MemoryFileEntry>();
  private clock: () => number;
  onDiskEvent?: (kind: "create" | "modify" | "delete", path: string) => void;

  constructor(clock: () => number = () => Date.now()) {
    this.clock = clock;
  }

  async exists(path: string): Promise<boolean> {
    if (this.files.has(path)) return true;
    const prefix = path.endsWith("/") ? path : `${path}/`;
    for (const k of this.files.keys()) {
      if (k.startsWith(prefix)) return true;
    }
    return false;
  }

  async readBinary(path: string): Promise<Uint8Array> {
    const entry = this.files.get(path);
    if (!entry) throw new Error(`ENOENT: ${path}`);
    return new Uint8Array(entry.data);
  }

  async writeBinary(path: string, data: Uint8Array): Promise<void> {
    const existed = this.files.has(path);
    this.files.set(path, {
      data: new Uint8Array(data),
      mtime: this.clock(),
    });
    this.onDiskEvent?.(existed ? "modify" : "create", path);
  }

  async remove(path: string): Promise<void> {
    if (this.files.delete(path)) {
      this.onDiskEvent?.("delete", path);
    }
  }

  async stat(path: string): Promise<VaultFileStat | null> {
    const entry = this.files.get(path);
    if (entry) {
      return { size: entry.data.byteLength, mtime: entry.mtime, type: "file" };
    }
    const prefix = path.endsWith("/") ? path : `${path}/`;
    for (const k of this.files.keys()) {
      if (k.startsWith(prefix)) {
        return { size: 0, mtime: 0, type: "folder" };
      }
    }
    return null;
  }

  async list(dir: string): Promise<VaultListResult> {
    const normDir = dir.replace(/^\/+|\/+$/g, "");
    const prefix = normDir ? `${normDir}/` : "";
    const files: string[] = [];
    const folderSet = new Set<string>();

    for (const fullPath of this.files.keys()) {
      if (!fullPath.startsWith(prefix)) continue;
      const rel = fullPath.slice(prefix.length);
      const slashIdx = rel.indexOf("/");
      if (slashIdx < 0) {
        files.push(fullPath);
      } else {
        folderSet.add(`${prefix}${rel.slice(0, slashIdx)}`);
      }
    }
    return { files, folders: Array.from(folderSet) };
  }

  async mkdir(_dir: string): Promise<void> {
    // Directories are implicit in MemoryVaultIO
  }

  setFileText(path: string, text: string, triggerEvent = false): void {
    const existed = this.files.has(path);
    this.files.set(path, {
      data: new TextEncoder().encode(text),
      mtime: this.clock(),
    });
    if (triggerEvent) {
      this.onDiskEvent?.(existed ? "modify" : "create", path);
    }
  }

  getFileText(path: string): string | undefined {
    const entry = this.files.get(path);
    if (!entry) return undefined;
    return new TextDecoder().decode(entry.data);
  }
}

interface MockUser {
  userId: string;
  username: string;
  vaultId: string;
  salt: string;
  serverSalt: string;
  authHash: string;
  keyCheck: string;
  quotaBytes: number;
  maxFileBytes: number;
}

/**
 * Stateful in-memory Edge Sync server implementing `@edge-sync/protocol` REST endpoints.
 */
export class MockEdgeSyncServer implements HttpTransport {
  readonly users = new Map<string, MockUser>();
  readonly tokens = new Map<string, { username: string; deviceId: string }>();
  readonly pairings = new Map<string, { username: string; expiresAt: number }>();

  readonly files = new Map<string, VaultFileRecord>();
  readonly history = new Map<string, VaultHistoryEntry[]>();
  readonly chunks = new Map<string, Uint8Array>();

  currentRev = 0;
  quotaBytes = 1024 * 1024 * 1024;
  maxFileBytes = 20 * 1024 * 1024;
  revokedAll = false;
  tamperKeyCheck: string | null = null;
  rateLimitRetryAfter: number | null = null;
  rateLimitHeaderOnly = false;

  chunkPutCalls = 0;
  batchCalls = 0;
  changesCalls = 0;
  logoutCalls = 0;
  lastLoginPayload: LoginRequest | null = null;
  failNextBatchError: { status: number; code: string; message: string } | null = null;
  failNextChunkPutErrors: Array<{ status: number; code: string; message: string }> = [];
  onChangesRequest?: () => Promise<void> | void;
  onBatchRequest?: (body: VaultBatchRequest) => Promise<void> | void;
  onChunkPut?: (hash: string, putIndex: number) => Promise<void> | void;

  private historySeq = 0;
  private pairingSeq = 0;

  get usedBytes(): number {
    let total = 0;
    for (const c of this.chunks.values()) total += c.byteLength;
    return total;
  }

  async seedUser(
    username: string,
    masterPassword: string,
    opts?: { quotaBytes?: number; maxFileBytes?: number }
  ): Promise<{ token: string; vaultKey: Uint8Array; salt: string; keyCheck: string }> {
    const salt = generateSalt();
    const serverSalt = generateSalt();
    const derived = await deriveMasterKeys({ username, masterPassword, salt });
    const authHash = await hashAuthSecret(derived.authSecret, serverSalt);
    const keyCheck = await createKeyCheck(derived.vaultKey);

    const user: MockUser = {
      userId: `usr-${username}`,
      username: username.toLowerCase(),
      vaultId: `vault-${username}`,
      salt,
      serverSalt,
      authHash,
      keyCheck,
      quotaBytes: opts?.quotaBytes ?? this.quotaBytes,
      maxFileBytes: opts?.maxFileBytes ?? this.maxFileBytes,
    };
    this.users.set(user.username, user);
    const token = `tok-${username}-initial`;
    this.tokens.set(token, { username: user.username, deviceId: "dev-seed" });
    return { token, vaultKey: derived.vaultKey, salt, keyCheck };
  }

  private jsonResp(status: number, body: unknown): HttpResponseData {
    const text = JSON.stringify(body);
    return {
      status,
      headers: { "content-type": "application/json" },
      text,
      arrayBuffer: new TextEncoder().encode(text).buffer as ArrayBuffer,
      json: body,
    };
  }

  private errorResp(
    status: number,
    code: string,
    message: string,
    extra?: { retryAfterSeconds?: number; headers?: Record<string, string> }
  ): HttpResponseData {
    const body = {
      error: {
        code,
        message,
        ...(extra?.retryAfterSeconds !== undefined
          ? { retryAfterSeconds: extra.retryAfterSeconds }
          : {}),
      },
    };
    const text = JSON.stringify(body);
    return {
      status,
      headers: { "content-type": "application/json", ...(extra?.headers ?? {}) },
      text,
      arrayBuffer: new TextEncoder().encode(text).buffer as ArrayBuffer,
      json: body,
    };
  }

  private authenticate(headers?: Record<string, string>): MockUser | null {
    if (this.revokedAll) return null;
    const auth = headers?.["Authorization"] ?? headers?.["authorization"];
    if (!auth?.startsWith("Bearer ")) return null;
    const token = auth.slice(7);
    const sess = this.tokens.get(token);
    if (!sess) return null;
    return this.users.get(sess.username) ?? null;
  }

  async request(options: HttpRequestOptions): Promise<HttpResponseData> {
    const url = new URL(options.url);
    const path = url.pathname;
    const method = options.method;

    // GET /api/auth/salt
    if (method === "GET" && path === "/api/auth/salt") {
      const u = (url.searchParams.get("username") ?? "").toLowerCase();
      const user = this.users.get(u);
      if (!user) return this.errorResp(404, "NOT_FOUND", "用户不存在");
      const resp: AuthSaltResponse = { username: user.username, salt: user.salt };
      return this.jsonResp(200, resp);
    }

    // POST /api/auth/login
    if (method === "POST" && path === "/api/auth/login") {
      if (this.rateLimitRetryAfter !== null) {
        const sec = this.rateLimitRetryAfter;
        return this.errorResp(429, "RATE_LIMITED", `请求过于频繁，请等待 ${sec} 秒`, {
          retryAfterSeconds: this.rateLimitHeaderOnly ? undefined : sec,
          headers: { "Retry-After": String(sec) },
        });
      }
      const body = JSON.parse(options.body as string) as LoginRequest;
      this.lastLoginPayload = body;
      const user = this.users.get(body.username.toLowerCase());
      if (!user) return this.errorResp(401, "UNAUTHORIZED", "用户名或密码错误");
      const ok = await verifyAuthSecretHash(body.authSecret, user.serverSalt, user.authHash);
      if (!ok) return this.errorResp(401, "UNAUTHORIZED", "用户名或密码错误");
      const token = `tok-${user.username}-${Math.random().toString(36).slice(2)}`;
      const deviceId = `dev-${Math.random().toString(36).slice(2, 8)}`;
      this.tokens.set(token, { username: user.username, deviceId });
      const resp: LoginResponse = {
        user: {
          userId: user.userId,
          username: user.username,
          vaultId: user.vaultId,
          role: "user",
          quotaBytes: user.quotaBytes,
          maxFileBytes: user.maxFileBytes,
          usedBytes: this.usedBytes,
          createdAt: 1,
          lastActiveAt: Date.now(),
        },
        token,
        deviceId,
        salt: user.salt,
        keyCheck: this.tamperKeyCheck ?? user.keyCheck,
      };
      return this.jsonResp(200, resp);
    }

    // POST /api/auth/logout
    if (method === "POST" && path === "/api/auth/logout") {
      this.logoutCalls++;
      const auth = options.headers?.["Authorization"] ?? options.headers?.["authorization"];
      if (auth?.startsWith("Bearer ")) {
        this.tokens.delete(auth.slice(7));
      }
      return this.jsonResp(200, { ok: true });
    }

    // POST /api/pairing/create
    if (method === "POST" && path === "/api/pairing/create") {
      const user = this.authenticate(options.headers);
      if (!user) return this.errorResp(401, "AUTH_REVOKED", "会话已失效");
      const code = `PAIR${++this.pairingSeq}`;
      const expiresAt = Date.now() + 300_000;
      this.pairings.set(code, { username: user.username, expiresAt });
      const resp: CreatePairingResponse = {
        pairingCode: code,
        expiresAt,
        ttlSeconds: 300,
      };
      return this.jsonResp(201, resp);
    }

    // POST /api/pairing/exchange
    if (method === "POST" && path === "/api/pairing/exchange") {
      if (this.rateLimitRetryAfter !== null) {
        const sec = this.rateLimitRetryAfter;
        return this.errorResp(429, "RATE_LIMITED", `请求过于频繁，请等待 ${sec} 秒`, {
          retryAfterSeconds: this.rateLimitHeaderOnly ? undefined : sec,
          headers: { "Retry-After": String(sec) },
        });
      }
      const body = JSON.parse(options.body as string) as ExchangePairingRequest;
      const entry = this.pairings.get(body.pairingCode);
      if (!entry) return this.errorResp(404, "PAIRING_INVALID", "配对码无效或已使用");
      this.pairings.delete(body.pairingCode); // one-time
      if (Date.now() > entry.expiresAt) {
        return this.errorResp(410, "PAIRING_EXPIRED", "配对码已过期");
      }
      const user = this.users.get(entry.username)!;
      const token = `tok-pair-${Math.random().toString(36).slice(2)}`;
      const deviceId = `dev-pair-${Math.random().toString(36).slice(2, 8)}`;
      this.tokens.set(token, { username: user.username, deviceId });
      const resp: ExchangePairingResponse = {
        user: {
          userId: user.userId,
          username: user.username,
          vaultId: user.vaultId,
          role: "user",
          quotaBytes: user.quotaBytes,
          maxFileBytes: user.maxFileBytes,
          usedBytes: this.usedBytes,
          createdAt: 1,
          lastActiveAt: Date.now(),
        },
        token,
        deviceId,
        salt: user.salt,
        keyCheck: this.tamperKeyCheck ?? user.keyCheck,
      };
      return this.jsonResp(200, resp);
    }

    // Authenticated Vault endpoints
    const user = this.authenticate(options.headers);
    if (!user) return this.errorResp(401, "AUTH_REVOKED", "账号已被重置或会话已失效");

    // GET /api/vault/changes
    if (method === "GET" && path === "/api/vault/changes") {
      this.changesCalls++;
      if (this.onChangesRequest) {
        await this.onChangesRequest();
      }
      const since = Number(url.searchParams.get("since") ?? "0");
      const changes = Array.from(this.files.values())
        .filter((f) => f.rev > since)
        .sort((a, b) => a.rev - b.rev);
      const resp: VaultChangesResponse = {
        currentRev: this.currentRev,
        changes,
        usedBytes: this.usedBytes,
        quotaBytes: this.quotaBytes,
        maxFileBytes: this.maxFileBytes,
      };
      return this.jsonResp(200, resp);
    }

    // POST /api/vault/chunks/exists
    if (method === "POST" && path === "/api/vault/chunks/exists") {
      const body = JSON.parse(options.body as string) as ChunksExistsRequest;
      const existing: string[] = [];
      const missing: string[] = [];
      for (const h of body.hashes) {
        if (this.chunks.has(h)) existing.push(h);
        else missing.push(h);
      }
      const resp: ChunksExistsResponse = { existing, missing };
      return this.jsonResp(200, resp);
    }

    // PUT /api/vault/chunks/:hash
    if (method === "PUT" && path.startsWith("/api/vault/chunks/")) {
      this.chunkPutCalls++;
      const hash = decodeURIComponent(path.slice("/api/vault/chunks/".length));
      if (this.onChunkPut) {
        await this.onChunkPut(hash, this.chunkPutCalls);
      }
      if (this.failNextChunkPutErrors.length > 0) {
        const err = this.failNextChunkPutErrors.shift()!;
        return this.errorResp(err.status, err.code, err.message);
      }
      const data = new Uint8Array(options.body as ArrayBuffer);
      const already = this.chunks.has(hash);
      if (!already && this.usedBytes + data.byteLength > this.quotaBytes) {
        return this.errorResp(413, "QUOTA_EXCEEDED", "超出个人存储配额");
      }
      if (!already) {
        this.chunks.set(hash, data);
      }
      const resp: ChunkUploadResponse = {
        hash,
        size: data.byteLength,
        deduplicated: already,
        usedBytes: this.usedBytes,
        quotaBytes: this.quotaBytes,
      };
      return this.jsonResp(200, resp);
    }

    // GET /api/vault/chunks/:hash
    if (method === "GET" && path.startsWith("/api/vault/chunks/")) {
      const hash = decodeURIComponent(path.slice("/api/vault/chunks/".length));
      const data = this.chunks.get(hash);
      if (!data) return this.errorResp(404, "NOT_FOUND", "分块不存在");
      const copy = new ArrayBuffer(data.byteLength);
      new Uint8Array(copy).set(data);
      return {
        status: 200,
        headers: { "content-type": "application/octet-stream" },
        text: "",
        arrayBuffer: copy,
        json: undefined,
      };
    }

    // POST /api/vault/batch
    if (method === "POST" && path === "/api/vault/batch") {
      this.batchCalls++;
      const body = JSON.parse(options.body as string) as VaultBatchRequest;
      if (this.onBatchRequest) {
        await this.onBatchRequest(body);
      }
      if (this.failNextBatchError) {
        const err = this.failNextBatchError;
        this.failNextBatchError = null;
        return this.errorResp(err.status, err.code, err.message);
      }
      const accepted: VaultBatchResponse["accepted"] = [];
      const conflicts: VaultBatchResponse["conflicts"] = [];

      for (const item of body.items) {
        const existing = this.files.get(item.pathId);
        const serverRev = existing?.rev ?? 0;
        if (serverRev > item.baseRev) {
          conflicts.push({
            pathId: item.pathId,
            baseRev: item.baseRev,
            serverRecord: existing!,
          });
          continue;
        }

        const nextRev = ++this.currentRev;
        const now = Date.now();
        const record: VaultFileRecord = {
          pathId: item.pathId,
          rev: nextRev,
          encMeta: item.encMeta,
          chunkHashes: item.chunkHashes,
          size: item.size,
          deleted: item.deleted,
          updatedAt: now,
        };
        this.files.set(item.pathId, record);

        const histList = this.history.get(item.pathId) ?? [];
        histList.unshift({
          id: ++this.historySeq,
          pathId: item.pathId,
          rev: nextRev,
          encMeta: item.encMeta,
          chunkHashes: item.chunkHashes,
          size: item.size,
          deleted: item.deleted,
          createdAt: now,
        });
        this.history.set(item.pathId, histList.slice(0, 10));
        accepted.push({ pathId: item.pathId, rev: nextRev });
      }

      const resp: VaultBatchResponse = {
        currentRev: this.currentRev,
        accepted,
        conflicts,
        usedBytes: this.usedBytes,
        quotaBytes: this.quotaBytes,
      };
      return this.jsonResp(200, resp);
    }

    // GET /api/vault/history/:pathId
    if (method === "GET" && path.startsWith("/api/vault/history/")) {
      const pathId = decodeURIComponent(path.slice("/api/vault/history/".length));
      const resp: VaultHistoryResponse = {
        pathId,
        versions: this.history.get(pathId) ?? [],
      };
      return this.jsonResp(200, resp);
    }

    return this.errorResp(404, "NOT_FOUND", `Route not found: ${method} ${path}`);
  }
}
