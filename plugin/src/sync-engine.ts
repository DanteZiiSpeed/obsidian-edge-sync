import {
  base64UrlToBytes,
  buildConflictPath,
  decryptChunk,
  decryptMetadata,
  DEFAULT_MAX_FILE_BYTES,
  DEFAULT_OBSIDIAN_CONFIG_DIR,
  derivePathId,
  encryptChunk,
  encryptFileToChunks,
  encryptMetadata,
  LARGE_FILE_CHUNK_THRESHOLD_BYTES,
  normalizeVaultPath,
  selectChunkSizeForFile,
  shouldSyncPath,
  threeWayMerge,
  type FileMetadata,
  type VaultBatchItem,
  type VaultFileRecord,
} from "@edge-sync/protocol";
import { ApiError, EdgeSyncApiClient } from "./api-client";
import { bytesToUtf8, uint8Equal, utf8ToBytes } from "./format";
import {
  isPaired,
  type EdgeSyncSettings,
  type HistoryVersionItem,
  type SyncPersistentState,
  type SyncStatusState,
} from "./types";
import { listFilesRecursively, type VaultIO } from "./vault-fs";

const TEXT_EXTENSIONS = new Set([
  ".md",
  ".markdown",
  ".txt",
  ".json",
  ".css",
  ".canvas",
  ".yaml",
  ".yml",
  ".js",
  ".mjs",
  ".cjs",
  ".ts",
  ".csv",
  ".tsv",
  ".html",
  ".htm",
  ".xml",
  ".svg",
  ".ini",
  ".toml",
  ".conf",
  ".cfg",
]);

const MAX_BASE_SNAPSHOT_BYTES = 2 * 1024 * 1024; // 2 MiB text base cache limit
const DEFAULT_CHUNK_CONCURRENCY = 2;
const DEFAULT_CHUNK_MAX_RETRIES = 3;
const DEFAULT_CHUNK_RETRY_BASE_DELAY_MS = 400;
const LARGE_TRANSFER_UI_BYTES_THRESHOLD = 5 * 1024 * 1024; // 5 MiB triggers compact status-bar live progress

export function isTextFilePath(normalizedPath: string): boolean {
  const lower = normalizedPath.toLowerCase();
  const dot = lower.lastIndexOf(".");
  if (dot < 0) return false;
  return TEXT_EXTENSIONS.has(lower.slice(dot));
}

export type LocalChangeKind = "create" | "modify" | "delete";

export interface SyncEngineOptions {
  vaultIO: VaultIO;
  api: EdgeSyncApiClient;
  getSettings: () => EdgeSyncSettings;
  state: SyncPersistentState;
  saveState: () => Promise<void>;
  onStatusChange?: (status: SyncStatusState) => void;
  onAuthRevoked?: (reason: string) => void;
  onBulkTransferChange?: (active: boolean) => void;
  onNetworkActivity?: () => void;
  debounceMs?: number;
  maxWaitMs?: number;
  internalWriteHoldMs?: number;
  chunkConcurrency?: number;
  chunkMaxRetries?: number;
  chunkRetryBaseDelayMs?: number;
  now?: () => number;
}

interface PreparedUpload {
  path: string;
  pathId: string;
  baseRev: number;
  deleted: boolean;
  size: number;
  mtime: number;
  isText: boolean;
  plainBytes?: Uint8Array;
  encMeta: string;
  chunkHashes: string[];
  encryptedChunks: Map<string, Uint8Array>;
}

/**
 * Core zero-knowledge cross-platform Sync Engine.
 * - Anti-ping-pong `internalWrites` guard
 * - 1.5s debounce + 8s max-wait batching
 * - Chunk dedup via /api/vault/chunks/exists before uploading 512KB chunks
 * - Optimistic lock conflict resolution via 3-way merge & `.conflict-<device>.<ext>` fallback
 * - Mobile/desktop large-attachment skip protection (`skippedPaths` NEVER emits remote deletes)
 * - `.obsidian` strict hard-exclusion boundary
 * - Graceful pause on `auth_revoked` & `quota_exceeded` (zero local data loss)
 */
export class SyncEngine {
  private readonly vaultIO: VaultIO;
  private readonly api: EdgeSyncApiClient;
  private readonly getSettings: () => EdgeSyncSettings;
  private readonly state: SyncPersistentState;
  private readonly saveState: () => Promise<void>;
  private readonly onStatusChange?: (status: SyncStatusState) => void;
  private readonly onAuthRevoked?: (reason: string) => void;
  private readonly onBulkTransferChange?: (active: boolean) => void;
  private readonly onNetworkActivity?: () => void;

  private readonly debounceMs: number;
  private readonly maxWaitMs: number;
  private readonly internalWriteHoldMs: number;
  private readonly chunkConcurrency: number;
  private readonly chunkMaxRetries: number;
  private readonly chunkRetryBaseDelayMs: number;
  private readonly now: () => number;

  /** Serializes fast-lane preemption checks during active bulk transfers. */
  private preemptionPromise: Promise<void> | null = null;

  /** Paths currently written by remote sync (in-flight count + cooldown timestamp). */
  private readonly internalWritesActive = new Map<string, number>();
  private readonly internalWritesCooldown = new Map<string, number>();

  /** Debounced local changes queued for the next batch. */
  private readonly pendingChanges = new Map<string, LocalChangeKind>();
  private debounceTimer: number | null = null;
  private maxWaitTimer: number | null = null;

  private runningSync: Promise<void> | null = null;
  private rerunKind: "none" | "pull" | "sync" = "none";
  private paused = false;
  private status: SyncStatusState;

  constructor(options: SyncEngineOptions) {
    this.vaultIO = options.vaultIO;
    this.api = options.api;
    this.getSettings = options.getSettings;
    this.state = options.state;
    this.saveState = options.saveState;
    this.onStatusChange = options.onStatusChange;
    this.onAuthRevoked = options.onAuthRevoked;
    this.onBulkTransferChange = options.onBulkTransferChange;
    this.onNetworkActivity = options.onNetworkActivity;
    this.debounceMs = options.debounceMs ?? 1500;
    this.maxWaitMs = options.maxWaitMs ?? 8000;
    this.internalWriteHoldMs = options.internalWriteHoldMs ?? 400;
    this.chunkConcurrency = Math.max(1, Math.min(4, options.chunkConcurrency ?? DEFAULT_CHUNK_CONCURRENCY));
    this.chunkMaxRetries = Math.max(0, options.chunkMaxRetries ?? DEFAULT_CHUNK_MAX_RETRIES);
    this.chunkRetryBaseDelayMs = Math.max(0, options.chunkRetryBaseDelayMs ?? DEFAULT_CHUNK_RETRY_BASE_DELAY_MS);
    this.now = options.now ?? (() => Date.now());

    this.status = {
      phase: isPaired(this.getSettings())
        ? this.state.conflicts.length > 0
          ? "conflict"
          : "idle"
        : "unpaired",
      conflictCount: this.state.conflicts.length,
    };
  }

  getStatus(): SyncStatusState {
    return this.status;
  }

  isPaused(): boolean {
    return this.paused;
  }

  getPendingCount(): number {
    return this.pendingChanges.size;
  }

  async whenIdle(): Promise<void> {
    while (this.runningSync) {
      await this.runningSync;
    }
  }

  isInternalWrite(rawPath: string): boolean {
    let path: string;
    try {
      path = normalizeVaultPath(rawPath);
    } catch {
      return false;
    }
    if ((this.internalWritesActive.get(path) ?? 0) > 0) {
      return true;
    }
    const expiry = this.internalWritesCooldown.get(path);
    if (expiry !== undefined) {
      if (this.now() <= expiry) {
        return true;
      }
      this.internalWritesCooldown.delete(path);
    }
    return false;
  }

  private async withInternalWrite<T>(path: string, fn: () => Promise<T>): Promise<T> {
    this.internalWritesActive.set(path, (this.internalWritesActive.get(path) ?? 0) + 1);
    try {
      return await fn();
    } finally {
      const next = (this.internalWritesActive.get(path) ?? 1) - 1;
      if (next <= 0) {
        this.internalWritesActive.delete(path);
        if (this.internalWriteHoldMs > 0) {
          this.internalWritesCooldown.set(path, this.now() + this.internalWriteHoldMs);
        }
      } else {
        this.internalWritesActive.set(path, next);
      }
    }
  }

  private setStatus(next: SyncStatusState): void {
    this.status = next;
    this.onStatusChange?.(next);
  }

  private getVaultKey(): Uint8Array {
    const keyB64 = this.getSettings().vaultKeyB64;
    if (!keyB64) {
      throw new Error("Missing vaultKey");
    }
    return base64UrlToBytes(keyB64);
  }

  private getLocalSizeThresholdBytes(): number {
    const settings = this.getSettings();
    const userLimit = Math.max(1, settings.maxFileSizeMB) * 1024 * 1024;
    const serverLimit = this.state.maxFileBytes > 0 ? this.state.maxFileBytes : DEFAULT_MAX_FILE_BYTES;
    return Math.min(userLimit, serverLimit);
  }

  private getConfigDir(): string {
    return this.vaultIO.configDir || DEFAULT_OBSIDIAN_CONFIG_DIR;
  }

  private canSyncPath(rawPath: string): string | null {
    const settings = this.getSettings();
    if (
      !shouldSyncPath(rawPath, {
        syncObsidianConfig: settings.syncObsidianConfig,
        customIgnorePatterns: settings.customIgnorePaths,
        configDir: this.getConfigDir(),
      })
    ) {
      return null;
    }
    try {
      return normalizeVaultPath(rawPath);
    } catch {
      return null;
    }
  }

  /**
   * Resets local sync cursor/metadata when reconnecting to a reset or rotated vault
   * (e.g. vaultId, vaultKeyB64, or salt changed, or recovering from auth_revoked).
   * Strictly NEVER touches or deletes any local vault files on disk.
   */
  resetCursorForReinit(): void {
    this.clearTimers();
    this.pendingChanges.clear();
    this.state.lastRev = 0;
    this.state.files = {};
    this.state.baseSnapshots = {};
    this.state.conflicts = [];
    for (const [path, rec] of Object.entries(this.state.skippedPaths)) {
      if (rec.reason === "oversize_remote") {
        delete this.state.skippedPaths[path];
      }
    }
  }

  resume(): void {
    this.paused = false;
    const settings = this.getSettings();
    if (!isPaired(settings)) {
      this.setStatus({ phase: "unpaired", conflictCount: this.state.conflicts.length });
    } else {
      this.setStatus({
        phase: this.state.conflicts.length > 0 ? "conflict" : "idle",
        conflictCount: this.state.conflicts.length,
      });
    }
  }

  pauseForAuthRevoked(reason = "会话已失效，同步已暂停，本地笔记完全保留。"): void {
    this.paused = true;
    this.clearTimers();
    this.setStatus({
      phase: "auth_revoked",
      title: "设备授权已失效",
      scope: reason,
      conflictCount: this.state.conflicts.length,
    });
    this.onAuthRevoked?.(reason);
  }

  markOffline(): void {
    if (this.paused || !isPaired(this.getSettings())) return;
    this.setStatus({
      phase: "offline",
      conflictCount: this.state.conflicts.length,
    });
  }

  markQuotaExceeded(message?: string): void {
    this.setStatus({
      phase: "quota_exceeded",
      title: "云端空间已达上限",
      scope: message || "新变更暂未上传，已同步的历史笔记不受影响。",
      conflictCount: this.state.conflicts.length,
    });
  }

  /**
   * Entry point for Obsidian Vault `create` / `modify` / `delete` events.
   * Automatically ignores internal sync writes and hard-excluded/ignored paths.
   */
  handleVaultEvent(kind: LocalChangeKind, rawPath: string): void {
    if (this.paused || !isPaired(this.getSettings())) return;

    const path = this.canSyncPath(rawPath);
    if (!path) return;

    if (this.isInternalWrite(path)) {
      return;
    }

    // Protect skipped large attachments: deleting or missing a skipped file MUST NOT delete cloud copy
    if (kind === "delete" && this.state.skippedPaths[path]) {
      if (this.state.skippedPaths[path].reason === "oversize_local") {
        delete this.state.skippedPaths[path];
        void this.saveState();
      }
      return;
    }

    this.pendingChanges.set(path, kind);
    this.scheduleDebouncedFlush();
  }

  /**
   * Entry point for Obsidian Vault `rename` events.
   */
  handleVaultRename(oldRawPath: string, newRawPath: string): void {
    if (this.paused || !isPaired(this.getSettings())) return;
    this.handleVaultEvent("delete", oldRawPath);
    this.handleVaultEvent("create", newRawPath);
  }

  private scheduleDebouncedFlush(): void {
    if (this.debounceTimer !== null) {
      window.clearTimeout(this.debounceTimer);
    }
    this.debounceTimer = window.setTimeout(() => {
      this.clearTimers();
      void this.syncNow();
    }, this.debounceMs);

    if (this.maxWaitTimer === null) {
      this.maxWaitTimer = window.setTimeout(() => {
        this.clearTimers();
        void this.syncNow();
      }, this.maxWaitMs);
    }
  }

  clearTimers(): void {
    if (this.debounceTimer !== null) {
      window.clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    if (this.maxWaitTimer !== null) {
      window.clearTimeout(this.maxWaitTimer);
      this.maxWaitTimer = null;
    }
  }

  dispose(): void {
    this.clearTimers();
    this.paused = true;
  }

  /**
   * Runs one full sync cycle (push pending local changes + pull remote changes).
   * Safe against concurrent calls: coalesces overlapping triggers cleanly.
   */
  async syncNow(): Promise<void> {
    if (this.paused || !isPaired(this.getSettings())) return;

    if (this.runningSync) {
      this.rerunKind = "sync";
      await this.runningSync;
      return;
    }

    let succeeded = false;
    const run = Promise.resolve().then(async () => {
      this.clearTimers();
      this.setStatus({
        phase: "syncing",
        conflictCount: this.state.conflicts.length,
      });

      try {
        await this.pushPendingChanges();
        await this.pullRemoteChanges();

        await this.saveState();
        succeeded = true;
        if (!this.paused) {
          this.setStatus({
            phase: this.state.conflicts.length > 0 ? "conflict" : "idle",
            conflictCount: this.state.conflicts.length,
            lastSyncedAt: this.now(),
          });
        }
      } catch (err) {
        this.handleSyncError(err);
      }
    });

    this.runningSync = run;
    try {
      await run;
    } finally {
      this.runningSync = null;
      await this.drainRerun(succeeded);
    }
  }

  /**
   * Pulls incremental remote changes (`since=lastRev`) without requiring pending local edits.
   */
  async pullOnly(): Promise<void> {
    if (this.paused || !isPaired(this.getSettings())) return;
    if (this.runningSync) {
      if (this.rerunKind === "none") {
        this.rerunKind = "pull";
      }
      await this.runningSync;
      return;
    }

    let succeeded = false;
    const run = Promise.resolve().then(async () => {
      this.setStatus({
        phase: "syncing",
        conflictCount: this.state.conflicts.length,
      });
      try {
        await this.pullRemoteChanges();
        await this.saveState();
        succeeded = true;
        if (!this.paused) {
          this.setStatus({
            phase: this.state.conflicts.length > 0 ? "conflict" : "idle",
            conflictCount: this.state.conflicts.length,
            lastSyncedAt: this.now(),
          });
        }
      } catch (err) {
        this.handleSyncError(err);
      }
    });

    this.runningSync = run;
    try {
      await run;
    } finally {
      this.runningSync = null;
      await this.drainRerun(succeeded);
    }
  }

  private async drainRerun(lastSucceeded: boolean): Promise<void> {
    const next = this.rerunKind;
    this.rerunKind = "none";
    if (this.paused || !isPaired(this.getSettings())) {
      return;
    }
    if (next === "sync") {
      await this.syncNow();
      return;
    }
    if (next === "pull") {
      if (lastSucceeded && this.pendingChanges.size > 0) {
        await this.syncNow();
      } else {
        await this.pullOnly();
      }
      return;
    }
    if (lastSucceeded && this.pendingChanges.size > 0) {
      this.scheduleDebouncedFlush();
    }
  }

  /**
   * Scans the vault (plus `.obsidian` if enabled) to enqueue offline/startup differences.
   * Respects `skippedPaths` strictly so skipped >5MB attachments NEVER trigger remote deletion.
   */
  async scanLocalChanges(): Promise<void> {
    if (this.paused || !isPaired(this.getSettings())) return;
    const settings = this.getSettings();

    const diskFiles = new Set<string>();
    const allFiles = await listFilesRecursively(this.vaultIO, "");

    for (const rawPath of allFiles) {
      const path = this.canSyncPath(rawPath);
      if (!path) continue;
      diskFiles.add(path);

      const st = await this.vaultIO.stat(path);
      if (!st || st.type !== "file") continue;

      const threshold = this.getLocalSizeThresholdBytes();
      if (st.size > threshold) {
        this.state.skippedPaths[path] = {
          path,
          size: st.size,
          reason: "oversize_local",
          skippedAt: this.now(),
        };
        continue;
      }

      const known = this.state.files[path];
      if (!known || known.deleted || known.mtime !== st.mtime || known.size !== st.size) {
        this.pendingChanges.set(path, known ? "modify" : "create");
      }
    }

    // Detect deletions ONLY for tracked non-skipped files within current sync scope
    for (const [path, rec] of Object.entries(this.state.files)) {
      if (rec.deleted) continue;
      if (!this.canSyncPath(path)) continue;
      // CRITICAL: Never emit remote delete for files skipped due to mobile/desktop size threshold!
      if (this.state.skippedPaths[path]) continue;
      if (!diskFiles.has(path)) {
        this.pendingChanges.set(path, "delete");
      }
    }

    if (!settings.syncObsidianConfig) {
      // Remove any queued .obsidian entries if toggle was turned off
      for (const p of Array.from(this.pendingChanges.keys())) {
        if (!this.canSyncPath(p)) {
          this.pendingChanges.delete(p);
        }
      }
    }
  }

  /**
   * Lightweight vault config-directory scan (invoked periodically only when `syncObsidianConfig` is enabled).
   */
  async scanObsidianConfigChanges(): Promise<void> {
    const settings = this.getSettings();
    if (this.paused || !isPaired(settings) || !settings.syncObsidianConfig) return;

    const configDir = this.getConfigDir();
    const obsidianExists = await this.vaultIO.exists(configDir);
    if (!obsidianExists) return;

    const listed = await listFilesRecursively(this.vaultIO, configDir);
    const present = new Set<string>();

    for (const rawPath of listed) {
      const path = this.canSyncPath(rawPath);
      if (!path) continue;
      present.add(path);

      const st = await this.vaultIO.stat(path);
      if (!st || st.type !== "file") continue;
      if (st.size > this.getLocalSizeThresholdBytes()) {
        this.state.skippedPaths[path] = {
          path,
          size: st.size,
          reason: "oversize_local",
          skippedAt: this.now(),
        };
        continue;
      }

      const known = this.state.files[path];
      if (!known || known.deleted || known.mtime !== st.mtime || known.size !== st.size) {
        this.pendingChanges.set(path, known ? "modify" : "create");
      }
    }

    const configPrefix = `${configDir}/`;
    for (const [path, rec] of Object.entries(this.state.files)) {
      if (rec.deleted) continue;
      if (!path.startsWith(configPrefix)) continue;
      if (!this.canSyncPath(path)) continue;
      if (this.state.skippedPaths[path]) continue;
      if (!present.has(path)) {
        this.pendingChanges.set(path, "delete");
      }
    }

    if (this.pendingChanges.size > 0) {
      this.scheduleDebouncedFlush();
    }
  }

  private isRetryableTransferError(err: unknown): boolean {
    if (err instanceof ApiError) {
      if (err.isAuthRevoked || err.isQuotaExceeded) return false;
      if (err.code === "NETWORK_ERROR" || err.isRateLimited || err.status >= 500) {
        return true;
      }
      return false;
    }
    return false;
  }

  private async sleepMs(ms: number): Promise<void> {
    if (ms <= 0) return;
    await new Promise<void>((resolve) => {
      window.setTimeout(resolve, ms);
    });
  }

  private async withChunkRetry<T>(fn: () => Promise<T>): Promise<T> {
    let attempt = 0;
    for (;;) {
      try {
        const result = await fn();
        this.onNetworkActivity?.();
        return result;
      } catch (err) {
        if (this.paused || attempt >= this.chunkMaxRetries || !this.isRetryableTransferError(err)) {
          throw err;
        }
        attempt++;
        const retryAfterMs =
          err instanceof ApiError && err.retryAfterSeconds
            ? err.retryAfterSeconds * 1000
            : this.chunkRetryBaseDelayMs > 0
              ? this.chunkRetryBaseDelayMs * Math.pow(2, attempt - 1)
              : 0;
        await this.sleepMs(Math.min(retryAfterMs, 15_000));
      }
    }
  }

  private computeSpeedBps(transferredBytes: number, startedAt: number): number | undefined {
    const elapsedMs = this.now() - startedAt;
    if (transferredBytes <= 0 || elapsedMs <= 50) return undefined;
    return Math.round((transferredBytes * 1000) / elapsedMs);
  }

  private async pushPendingChanges(): Promise<void> {
    if (this.pendingChanges.size === 0) return;

    const snapshot = Array.from(this.pendingChanges.entries());
    this.pendingChanges.clear();

    const threshold = this.getLocalSizeThresholdBytes();
    const fastEntries: Array<[string, LocalChangeKind]> = [];
    const bulkEntries: Array<{ path: string; kind: LocalChangeKind; size: number }> = [];

    try {
      for (const [path, kind] of snapshot) {
        if (!this.canSyncPath(path)) continue;
        if (kind === "delete") {
          fastEntries.push([path, kind]);
          continue;
        }
        const exists = await this.vaultIO.exists(path);
        if (!exists) {
          fastEntries.push([path, kind]);
          continue;
        }
        const st = await this.vaultIO.stat(path);
        const size = st?.size ?? 0;
        if (size > threshold) {
          this.state.skippedPaths[path] = {
            path,
            size,
            reason: "oversize_local",
            skippedAt: this.now(),
          };
          continue;
        }
        if (size > LARGE_FILE_CHUNK_THRESHOLD_BYTES) {
          bulkEntries.push({ path, kind, size });
        } else {
          fastEntries.push([path, kind]);
        }
      }
    } catch (err) {
      for (const [path, kind] of snapshot) {
        if (!this.pendingChanges.has(path)) {
          this.pendingChanges.set(path, kind);
        }
      }
      throw err;
    }

    // Lane 1 (Fast Lane): Always push small notes & deletes first so notes are never blocked
    if (fastEntries.length > 0) {
      try {
        await this.flushFastBatch(fastEntries);
      } catch (err) {
        for (const bulk of bulkEntries) {
          if (!this.pendingChanges.has(bulk.path)) {
            this.pendingChanges.set(bulk.path, bulk.kind);
          }
        }
        throw err;
      }
    }

    // Lane 2 (Bulk Lane): Stream large files one by one with independent commits & fast-lane preemption
    if (bulkEntries.length > 0) {
      bulkEntries.sort((a, b) => a.size - b.size);
      await this.flushBulkFiles(bulkEntries);
    }
  }

  /**
   * Checks if new small-note edits or deletes arrived while a large file is transferring,
   * and immediately flushes them so daily writing is never head-of-line blocked.
   */
  private async preemptFastPendingChanges(): Promise<void> {
    if (this.paused || this.pendingChanges.size === 0) return;
    if (this.preemptionPromise) {
      await this.preemptionPromise;
      return;
    }

    const run = (async () => {
      const fastEntries: Array<[string, LocalChangeKind]> = [];
      for (const [path, kind] of Array.from(this.pendingChanges.entries())) {
        if (!this.canSyncPath(path)) {
          this.pendingChanges.delete(path);
          continue;
        }
        if (kind === "delete") {
          this.pendingChanges.delete(path);
          fastEntries.push([path, kind]);
          continue;
        }
        const exists = await this.vaultIO.exists(path);
        if (!exists) {
          this.pendingChanges.delete(path);
          fastEntries.push([path, kind]);
          continue;
        }
        const st = await this.vaultIO.stat(path);
        if (st && st.size <= LARGE_FILE_CHUNK_THRESHOLD_BYTES) {
          this.pendingChanges.delete(path);
          fastEntries.push([path, kind]);
        }
      }
      if (fastEntries.length > 0) {
        await this.flushFastBatch(fastEntries, true);
      }
    })();

    this.preemptionPromise = run;
    try {
      await run;
    } finally {
      this.preemptionPromise = null;
    }
  }

  private async flushFastBatch(
    snapshot: Array<[string, LocalChangeKind]>,
    quietProgress = false
  ): Promise<void> {
    if (snapshot.length === 0) return;
    const handledPaths = new Set<string>();
    const settings = this.getSettings();
    const vaultKey = this.getVaultKey();
    const threshold = this.getLocalSizeThresholdBytes();

    const prepared: PreparedUpload[] = [];
    const allChunks = new Map<string, Uint8Array>();

    try {
      for (const [path, kind] of snapshot) {
        if (!this.canSyncPath(path)) {
          handledPaths.add(path);
          continue;
        }

        if (kind === "delete") {
          // Double-check skippedPaths guard: NEVER emit remote soft-delete for skipped attachments
          if (this.state.skippedPaths[path]) {
            handledPaths.add(path);
            continue;
          }
          const existing = this.state.files[path];
          if (!existing || existing.deleted) {
            handledPaths.add(path);
            continue;
          }

          const encMeta = await encryptMetadata(vaultKey, {
            path,
            mtime: this.now(),
            size: 0,
            deleted: true,
            deviceId: settings.deviceId,
          });

          prepared.push({
            path,
            pathId: existing.pathId,
            baseRev: existing.rev,
            deleted: true,
            size: 0,
            mtime: this.now(),
            isText: existing.isText,
            encMeta,
            chunkHashes: [],
            encryptedChunks: new Map(),
          });
          continue;
        }

        // create or modify
        const exists = await this.vaultIO.exists(path);
        if (!exists) {
          handledPaths.add(path);
          if (
            !this.state.skippedPaths[path] &&
            this.state.files[path] &&
            !this.state.files[path].deleted
          ) {
            this.pendingChanges.set(path, "delete");
          }
          continue;
        }

        const st = await this.vaultIO.stat(path);
        const plainBytes = await this.vaultIO.readBinary(path);
        const size = plainBytes.byteLength;

        if (size > threshold) {
          this.state.skippedPaths[path] = {
            path,
            size,
            reason: "oversize_local",
            skippedAt: this.now(),
          };
          handledPaths.add(path);
          continue;
        }

        if (this.state.skippedPaths[path]) {
          delete this.state.skippedPaths[path];
        }

        const mtime = st?.mtime ?? this.now();
        const pathId = await derivePathId(vaultKey, path);
        const chunkSize = selectChunkSizeForFile(size);
        const encrypted = await encryptFileToChunks(vaultKey, plainBytes, chunkSize);

        const chunkMap = new Map<string, Uint8Array>();
        for (const ch of encrypted.chunks) {
          chunkMap.set(ch.hash, ch.data);
          allChunks.set(ch.hash, ch.data);
        }

        const encMeta = await encryptMetadata(vaultKey, {
          path,
          mtime,
          size,
          deleted: false,
          deviceId: settings.deviceId,
        });

        prepared.push({
          path,
          pathId,
          baseRev: this.state.files[path]?.rev ?? 0,
          deleted: false,
          size,
          mtime,
          isText: isTextFilePath(path),
          plainBytes,
          encMeta,
          chunkHashes: encrypted.chunkHashes,
          encryptedChunks: chunkMap,
        });
      }

      if (prepared.length === 0) return;

      // 1. Batch chunk dedup check before uploading any chunk
      const uniqueHashes = Array.from(allChunks.keys());
      const readyChunkHashes = new Set<string>();
      let missingHashes: string[] = [];
      if (uniqueHashes.length > 0) {
        const existsResp = await this.withChunkRetry(() =>
          this.api.checkChunksExists(uniqueHashes)
        );
        for (const h of existsResp.existing) {
          readyChunkHashes.add(h);
        }
        missingHashes = uniqueHashes.filter((h) => !readyChunkHashes.has(h));
      }

      // 2. Upload ONLY missing chunks with exact ready-file progress (zero estimation)
      if (missingHashes.length > 0) {
        let completedChunks = 0;
        let transferredBytes = 0;
        const totalChunks = missingHashes.length;
        const totalFiles = prepared.length;
        const totalBytes = missingHashes.reduce(
          (sum, h) => sum + (allChunks.get(h)?.byteLength ?? 0),
          0
        );
        const startedAt = this.now();
        const isLargeTransfer = totalBytes >= LARGE_TRANSFER_UI_BYTES_THRESHOLD;

        const countReadyFiles = (): number => {
          let count = 0;
          for (const p of prepared) {
            if (p.chunkHashes.every((h) => readyChunkHashes.has(h))) {
              count++;
            }
          }
          return count;
        };

        if (!quietProgress) {
          this.setStatus({
            phase: "syncing",
            conflictCount: this.state.conflicts.length,
            progress: {
              direction: "upload",
              stage: "uploading",
              currentFile: prepared.length === 1 ? prepared[0].path : undefined,
              completedChunks: 0,
              totalChunks,
              completedFiles: countReadyFiles(),
              totalFiles,
              transferredBytes: 0,
              totalBytes,
              isLargeTransfer,
              startedAt,
            },
          });
        }

        for (const hash of missingHashes) {
          const data = allChunks.get(hash)!;
          const uploadResp = await this.withChunkRetry(() => this.api.uploadChunk(hash, data));
          this.state.usedBytes = uploadResp.usedBytes;
          this.state.quotaBytes = uploadResp.quotaBytes;
          readyChunkHashes.add(hash);
          completedChunks++;
          transferredBytes += data.byteLength;
          if (!quietProgress) {
            this.setStatus({
              phase: "syncing",
              conflictCount: this.state.conflicts.length,
              progress: {
                direction: "upload",
                stage: "uploading",
                currentFile: prepared.length === 1 ? prepared[0].path : undefined,
                completedChunks,
                totalChunks,
                completedFiles: countReadyFiles(),
                totalFiles,
                transferredBytes,
                totalBytes,
                bytesPerSecond: this.computeSpeedBps(transferredBytes, startedAt),
                isLargeTransfer,
                startedAt,
              },
            });
          }
        }
      }

      // 3. Submit batch with optimistic lock baseRev
      const batchItems: VaultBatchItem[] = prepared.map((p) => ({
        pathId: p.pathId,
        baseRev: p.baseRev,
        encMeta: p.encMeta,
        chunkHashes: p.chunkHashes,
        size: p.size,
        deleted: p.deleted,
      }));

      const batchResp = await this.api.commitBatch({
        deviceId: settings.deviceId,
        items: batchItems,
      });

      this.state.usedBytes = batchResp.usedBytes;
      this.state.quotaBytes = batchResp.quotaBytes;

      const preparedByPathId = new Map<string, PreparedUpload>();
      for (const p of prepared) {
        preparedByPathId.set(p.pathId, p);
      }

      for (const acc of batchResp.accepted) {
        const item = preparedByPathId.get(acc.pathId);
        if (!item) continue;

        this.state.files[item.path] = {
          path: item.path,
          pathId: item.pathId,
          rev: acc.rev,
          chunkHashes: item.chunkHashes,
          size: item.size,
          mtime: item.mtime,
          deleted: item.deleted,
          isText: item.isText,
        };
        handledPaths.add(item.path);

        if (item.deleted) {
          delete this.state.baseSnapshots[item.path];
        } else if (
          item.isText &&
          item.plainBytes &&
          item.plainBytes.byteLength <= MAX_BASE_SNAPSHOT_BYTES
        ) {
          this.state.baseSnapshots[item.path] = bytesToUtf8(item.plainBytes);
        }
      }

      for (const conflict of batchResp.conflicts) {
        const item = preparedByPathId.get(conflict.pathId);
        if (!item) continue;
        await this.resolveUploadConflict(item, conflict.serverRecord);
        handledPaths.add(item.path);
      }

      await this.saveState();
    } catch (err) {
      for (const [path, kind] of snapshot) {
        if (!handledPaths.has(path) && !this.pendingChanges.has(path)) {
          this.pendingChanges.set(path, kind);
        }
      }
      throw err;
    }
  }

  /**
   * Streams large files (> 2 MiB) one by one to keep memory bounded,
   * uses gentle 2-way concurrency with per-chunk retries,
   * commits & persists each file independently for natural resumability,
   * and yields to newly edited small notes between chunks/files.
   */
  private async flushBulkFiles(
    entries: Array<{ path: string; kind: LocalChangeKind; size: number }>
  ): Promise<void> {
    const settings = this.getSettings();
    const vaultKey = this.getVaultKey();
    const threshold = this.getLocalSizeThresholdBytes();
    const totalFiles = entries.length;
    const totalBytesAll = entries.reduce((sum, e) => sum + e.size, 0);
    const startedAt = this.now();
    let completedFiles = 0;
    let completedBytesBeforeCurrentFile = 0;
    let uploadedNetworkBytes = 0;

    this.onBulkTransferChange?.(true);
    try {
      for (let fileIdx = 0; fileIdx < entries.length; fileIdx++) {
        const entry = entries[fileIdx];
        const path = entry.path;

        try {
          // Let any newly edited small notes sync immediately before starting next large file
          await this.preemptFastPendingChanges();

          if (!this.canSyncPath(path)) {
            completedFiles++;
            completedBytesBeforeCurrentFile += entry.size;
            continue;
          }

          const exists = await this.vaultIO.exists(path);
          if (!exists) {
            if (
              !this.state.skippedPaths[path] &&
              this.state.files[path] &&
              !this.state.files[path].deleted
            ) {
              this.pendingChanges.set(path, "delete");
            }
            completedFiles++;
            completedBytesBeforeCurrentFile += entry.size;
            continue;
          }

          const st = await this.vaultIO.stat(path);
          const plainBytes = await this.vaultIO.readBinary(path);
          const size = plainBytes.byteLength;

          if (size > threshold) {
            this.state.skippedPaths[path] = {
              path,
              size,
              reason: "oversize_local",
              skippedAt: this.now(),
            };
            completedFiles++;
            completedBytesBeforeCurrentFile += entry.size;
            continue;
          }

          if (this.state.skippedPaths[path]) {
            delete this.state.skippedPaths[path];
          }

          const chunkSize = selectChunkSizeForFile(size);
          const fileChunkCount = Math.max(1, Math.ceil(size / chunkSize));

          // Phase 1: Stream-hash chunks without holding all ciphertext copies in memory
          this.setStatus({
            phase: "syncing",
            conflictCount: this.state.conflicts.length,
            progress: {
              direction: "upload",
              stage: "preparing",
              currentFile: path,
              completedChunks: 0,
              totalChunks: fileChunkCount,
              completedFiles,
              totalFiles,
              transferredBytes: completedBytesBeforeCurrentFile,
              totalBytes: totalBytesAll,
              bytesPerSecond: this.computeSpeedBps(uploadedNetworkBytes, startedAt),
              isLargeTransfer: true,
              startedAt,
            },
          });

          interface ChunkSliceSpec {
            offset: number;
            end: number;
            hash: string;
            plainSize: number;
          }

          const slices: ChunkSliceSpec[] = [];
          const chunkHashes: string[] = [];
          for (let offset = 0; offset < size; offset += chunkSize) {
            const end = Math.min(offset + chunkSize, size);
            const enc = await encryptChunk(vaultKey, plainBytes.subarray(offset, end));
            slices.push({ offset, end, hash: enc.hash, plainSize: end - offset });
            chunkHashes.push(enc.hash);
          }

          // Phase 2: Chunk dedup check (previously uploaded chunks resume instantly with 0 traffic)
          const uniqueHashes = Array.from(new Set(chunkHashes));
          const existsResp = await this.withChunkRetry(() =>
            this.api.checkChunksExists(uniqueHashes)
          );
          const readySet = new Set(existsResp.existing);

          const missingSpecs: ChunkSliceSpec[] = [];
          const seenMissing = new Set<string>();
          let fileCompletedChunks = 0;
          let fileCompletedBytes = 0;

          for (const spec of slices) {
            if (readySet.has(spec.hash)) {
              fileCompletedChunks++;
              fileCompletedBytes += spec.plainSize;
            } else if (!seenMissing.has(spec.hash)) {
              seenMissing.add(spec.hash);
              missingSpecs.push(spec);
            }
          }

          const emitUploadProgress = () => {
            this.setStatus({
              phase: "syncing",
              conflictCount: this.state.conflicts.length,
              progress: {
                direction: "upload",
                stage: "uploading",
                currentFile: path,
                completedChunks: fileCompletedChunks,
                totalChunks: slices.length,
                completedFiles,
                totalFiles,
                transferredBytes: Math.min(
                  totalBytesAll,
                  completedBytesBeforeCurrentFile + fileCompletedBytes
                ),
                totalBytes: totalBytesAll,
                bytesPerSecond: this.computeSpeedBps(uploadedNetworkBytes, startedAt),
                isLargeTransfer: true,
                startedAt,
              },
            });
          };

          emitUploadProgress();

          // Phase 3: Gentle bounded-concurrency upload (default 2 workers) with on-the-fly encryption
          if (missingSpecs.length > 0) {
            let nextIdx = 0;
            let workerError: unknown = null;
            const workerCount = Math.min(this.chunkConcurrency, missingSpecs.length);

            const runWorker = async () => {
              while (!workerError && !this.paused) {
                if (this.pendingChanges.size > 0) {
                  await this.preemptFastPendingChanges();
                  emitUploadProgress();
                }
                const myIdx = nextIdx++;
                if (myIdx >= missingSpecs.length) break;
                const spec = missingSpecs[myIdx];
                try {
                  const enc = await encryptChunk(
                    vaultKey,
                    plainBytes.subarray(spec.offset, spec.end)
                  );
                  const uploadResp = await this.withChunkRetry(() =>
                    this.api.uploadChunk(enc.hash, enc.data)
                  );
                  this.state.usedBytes = uploadResp.usedBytes;
                  this.state.quotaBytes = uploadResp.quotaBytes;
                  readySet.add(spec.hash);
                  fileCompletedChunks++;
                  fileCompletedBytes += spec.plainSize;
                  uploadedNetworkBytes += enc.data.byteLength;
                  emitUploadProgress();
                } catch (err) {
                  workerError = err;
                  return;
                }
              }
            };

            await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
            if (workerError) {
              throw workerError;
            }
          }

          // Phase 4: Commit this large file independently & persist immediately
          const mtime = st?.mtime ?? this.now();
          const pathId = await derivePathId(vaultKey, path);
          const encMeta = await encryptMetadata(vaultKey, {
            path,
            mtime,
            size,
            deleted: false,
            deviceId: settings.deviceId,
          });
          const baseRev = this.state.files[path]?.rev ?? 0;

          const batchResp = await this.withChunkRetry(() =>
            this.api.commitBatch({
              deviceId: settings.deviceId,
              items: [
                {
                  pathId,
                  baseRev,
                  encMeta,
                  chunkHashes,
                  size,
                  deleted: false,
                },
              ],
            })
          );

          this.state.usedBytes = batchResp.usedBytes;
          this.state.quotaBytes = batchResp.quotaBytes;

          const accepted = batchResp.accepted.find((a) => a.pathId === pathId);
          if (accepted) {
            this.state.files[path] = {
              path,
              pathId,
              rev: accepted.rev,
              chunkHashes,
              size,
              mtime,
              deleted: false,
              isText: isTextFilePath(path),
            };
          } else if (batchResp.conflicts.length > 0) {
            await this.resolveUploadConflict(
              {
                path,
                pathId,
                baseRev,
                deleted: false,
                size,
                mtime,
                isText: isTextFilePath(path),
                plainBytes,
                encMeta,
                chunkHashes,
                encryptedChunks: new Map(),
              },
              batchResp.conflicts[0].serverRecord
            );
          }

          completedFiles++;
          completedBytesBeforeCurrentFile += entry.size;
          await this.saveState();
          emitUploadProgress();
        } catch (err) {
          // Re-queue current and all remaining uncommitted large files cleanly
          for (let rem = fileIdx; rem < entries.length; rem++) {
            const r = entries[rem];
            if (!this.pendingChanges.has(r.path)) {
              this.pendingChanges.set(r.path, r.kind);
            }
          }
          throw err;
        }
      }
    } finally {
      this.onBulkTransferChange?.(false);
    }
  }

  private async resolveUploadConflict(
    localItem: PreparedUpload,
    serverRecord: VaultFileRecord
  ): Promise<void> {
    const vaultKey = this.getVaultKey();
    const settings = this.getSettings();

    // Case A: Local wanted to delete, but remote updated the file -> keep remote version
    if (localItem.deleted) {
      if (serverRecord.deleted) {
        this.state.files[localItem.path] = {
          path: localItem.path,
          pathId: serverRecord.pathId,
          rev: serverRecord.rev,
          chunkHashes: [],
          size: 0,
          mtime: serverRecord.updatedAt,
          deleted: true,
          isText: localItem.isText,
        };
        delete this.state.baseSnapshots[localItem.path];
      } else {
        await this.applyRemoteRecord(serverRecord);
      }
      return;
    }

    const localBytes = localItem.plainBytes ?? new Uint8Array(0);

    // Case B: Server deleted while local edited -> preserve local edit as a new revision
    if (serverRecord.deleted) {
      await this.commitMergedContent(localItem.path, localBytes, serverRecord.rev);
      return;
    }

    // Download & decrypt server's latest version
    const remoteMeta = await decryptMetadata(vaultKey, serverRecord.encMeta);
    const remoteBytes = await this.downloadAndDecryptFile(serverRecord.chunkHashes);

    await this.mergeOrCreateConflictCopy(
      localItem.path,
      localBytes,
      remoteBytes,
      serverRecord,
      remoteMeta,
      settings.deviceName
    );
  }

  private async mergeOrCreateConflictCopy(
    path: string,
    localBytes: Uint8Array,
    remoteBytes: Uint8Array,
    serverRecord: VaultFileRecord,
    remoteMeta: FileMetadata,
    deviceName: string
  ): Promise<void> {
    const isText = isTextFilePath(path);

    // Identical bytes -> converged without conflict
    if (uint8Equal(localBytes, remoteBytes)) {
      this.state.files[path] = {
        path,
        pathId: serverRecord.pathId,
        rev: serverRecord.rev,
        chunkHashes: serverRecord.chunkHashes,
        size: remoteMeta.size,
        mtime: remoteMeta.mtime,
        deleted: false,
        isText,
      };
      if (isText && remoteBytes.byteLength <= MAX_BASE_SNAPSHOT_BYTES) {
        this.state.baseSnapshots[path] = bytesToUtf8(remoteBytes);
      }
      return;
    }

    if (isText) {
      const baseText = this.state.baseSnapshots[path] ?? "";
      const localText = bytesToUtf8(localBytes);
      const remoteText = bytesToUtf8(remoteBytes);

      const merged = threeWayMerge(baseText, localText, remoteText, {
        localLabel: deviceName,
        remoteLabel: "cloud",
      });

      if (!merged.hasConflict) {
        // Clean 3-way merge! Write merged text locally and silently commit new revision
        const mergedBytes = utf8ToBytes(merged.merged);
        await this.withInternalWrite(path, async () => {
          await this.vaultIO.writeBinary(path, mergedBytes);
        });
        await this.commitMergedContent(path, mergedBytes, serverRecord.rev);
        return;
      }
    }

    // Same-line dead conflict OR binary conflict: preserve BOTH sides, NEVER drop any content!
    const conflictPath = buildConflictPath(path, deviceName);
    await this.withInternalWrite(path, async () => {
      await this.vaultIO.writeBinary(path, remoteBytes);
    });
    await this.withInternalWrite(conflictPath, async () => {
      await this.vaultIO.writeBinary(conflictPath, localBytes);
    });

    this.state.files[path] = {
      path,
      pathId: serverRecord.pathId,
      rev: serverRecord.rev,
      chunkHashes: serverRecord.chunkHashes,
      size: remoteMeta.size,
      mtime: remoteMeta.mtime,
      deleted: false,
      isText,
    };
    if (isText && remoteBytes.byteLength <= MAX_BASE_SNAPSHOT_BYTES) {
      this.state.baseSnapshots[path] = bytesToUtf8(remoteBytes);
    }

    // Record unresolved conflict for UI indicator & modal
    const existingIdx = this.state.conflicts.findIndex((c) => c.conflictPath === conflictPath);
    const conflictRecord = {
      originalPath: path,
      conflictPath,
      detectedAt: this.now(),
      remoteRev: serverRecord.rev,
    };
    if (existingIdx >= 0) {
      this.state.conflicts[existingIdx] = conflictRecord;
    } else {
      this.state.conflicts.push(conflictRecord);
    }
  }

  private async commitMergedContent(
    path: string,
    mergedBytes: Uint8Array,
    baseRev: number
  ): Promise<void> {
    const settings = this.getSettings();
    const vaultKey = this.getVaultKey();
    const pathId = await derivePathId(vaultKey, path);
    const chunkSize = selectChunkSizeForFile(mergedBytes.byteLength);
    const encrypted = await encryptFileToChunks(vaultKey, mergedBytes, chunkSize);

    if (encrypted.chunkHashes.length > 0) {
      const existsResp = await this.withChunkRetry(() =>
        this.api.checkChunksExists(encrypted.chunkHashes)
      );
      const existingSet = new Set(existsResp.existing);
      for (const ch of encrypted.chunks) {
        if (!existingSet.has(ch.hash)) {
          const uploadResp = await this.withChunkRetry(() => this.api.uploadChunk(ch.hash, ch.data));
          this.state.usedBytes = uploadResp.usedBytes;
          this.state.quotaBytes = uploadResp.quotaBytes;
        }
      }
    }

    const mtime = this.now();
    const encMeta = await encryptMetadata(vaultKey, {
      path,
      mtime,
      size: mergedBytes.byteLength,
      deleted: false,
      deviceId: settings.deviceId,
    });

    const resp = await this.api.commitBatch({
      deviceId: settings.deviceId,
      items: [
        {
          pathId,
          baseRev,
          encMeta,
          chunkHashes: encrypted.chunkHashes,
          size: mergedBytes.byteLength,
          deleted: false,
        },
      ],
    });

    this.state.usedBytes = resp.usedBytes;
    this.state.quotaBytes = resp.quotaBytes;

    const accepted = resp.accepted.find((a) => a.pathId === pathId);
    if (accepted) {
      const isText = isTextFilePath(path);
      this.state.files[path] = {
        path,
        pathId,
        rev: accepted.rev,
        chunkHashes: encrypted.chunkHashes,
        size: mergedBytes.byteLength,
        mtime,
        deleted: false,
        isText,
      };
      if (isText && mergedBytes.byteLength <= MAX_BASE_SNAPSHOT_BYTES) {
        this.state.baseSnapshots[path] = bytesToUtf8(mergedBytes);
      }
    } else if (resp.conflicts.length > 0) {
      // Concurrent third write during merge: fall back to safe conflict copy without infinite recursion
      const latest = resp.conflicts[0].serverRecord;
      const remoteMeta = await decryptMetadata(vaultKey, latest.encMeta);
      const remoteBytes = await this.downloadAndDecryptFile(latest.chunkHashes);
      const conflictPath = buildConflictPath(path, settings.deviceName);
      await this.withInternalWrite(path, async () => {
        await this.vaultIO.writeBinary(path, remoteBytes);
      });
      await this.withInternalWrite(conflictPath, async () => {
        await this.vaultIO.writeBinary(conflictPath, mergedBytes);
      });
      this.state.conflicts.push({
        originalPath: path,
        conflictPath,
        detectedAt: this.now(),
        remoteRev: latest.rev,
      });
      this.state.files[path] = {
        path,
        pathId: latest.pathId,
        rev: latest.rev,
        chunkHashes: latest.chunkHashes,
        size: remoteMeta.size,
        mtime: remoteMeta.mtime,
        deleted: false,
        isText: isTextFilePath(path),
      };
    }
  }

  private async pullRemoteChanges(): Promise<void> {
    const resp = await this.api.getChanges(this.state.lastRev);
    this.state.usedBytes = resp.usedBytes;
    this.state.quotaBytes = resp.quotaBytes;
    if (resp.maxFileBytes > 0) {
      this.state.maxFileBytes = resp.maxFileBytes;
    }

    if (resp.changes.length === 0) {
      this.state.lastRev = Math.max(this.state.lastRev, resp.currentRev);
      return;
    }

    // Count real total chunks to download (for genuine progress reporting only)
    const threshold = this.getLocalSizeThresholdBytes();
    const vaultKey = this.getVaultKey();

    interface DecodedChange {
      record: VaultFileRecord;
      meta: FileMetadata;
      path: string;
    }

    const fastPulls: DecodedChange[] = [];
    const bulkPulls: DecodedChange[] = [];

    for (const record of resp.changes) {
      let meta: FileMetadata;
      try {
        meta = await decryptMetadata(vaultKey, record.encMeta);
      } catch {
        continue;
      }

      const path = this.canSyncPath(meta.path);
      if (!path) continue;

      const known = this.state.files[path];
      if (known && known.rev >= record.rev && known.deleted === record.deleted) {
        continue;
      }

      if (!record.deleted && meta.size > threshold) {
        // Large attachment skip protection: record in skippedPaths and NEVER emit remote delete
        this.state.skippedPaths[path] = {
          path,
          size: meta.size,
          reason: "oversize_remote",
          rev: record.rev,
          skippedAt: this.now(),
        };
        continue;
      }

      if (!record.deleted && meta.size > LARGE_FILE_CHUNK_THRESHOLD_BYTES) {
        bulkPulls.push({ record, meta, path });
      } else {
        fastPulls.push({ record, meta, path });
      }
    }

    bulkPulls.sort((a, b) => a.meta.size - b.meta.size);
    const ordered = [...fastPulls, ...bulkPulls];
    const totalChunksToDownload = ordered.reduce(
      (sum, item) => sum + (item.record.deleted ? 0 : item.record.chunkHashes.length),
      0
    );
    const totalBytesToDownload = ordered.reduce(
      (sum, item) => sum + (item.record.deleted ? 0 : item.meta.size),
      0
    );
    const isLargeTransfer =
      bulkPulls.length > 0 || totalBytesToDownload >= LARGE_TRANSFER_UI_BYTES_THRESHOLD;
    const startedAt = this.now();

    let completedChunks = 0;
    let completedFiles = 0;
    let transferredBytes = 0;
    let currentFile: string | undefined;
    const totalFiles = ordered.length;

    const emitDownloadProgress = () => {
      if (totalChunksToDownload <= 0) return;
      this.setStatus({
        phase: "syncing",
        conflictCount: this.state.conflicts.length,
        progress: {
          direction: "download",
          stage: "downloading",
          currentFile,
          completedChunks,
          totalChunks: totalChunksToDownload,
          completedFiles,
          totalFiles,
          transferredBytes: Math.min(totalBytesToDownload, transferredBytes),
          totalBytes: totalBytesToDownload,
          bytesPerSecond: this.computeSpeedBps(transferredBytes, startedAt),
          isLargeTransfer,
          startedAt,
        },
      });
    };

    const onChunkDownloaded = (chunkPlainBytes: number) => {
      completedChunks++;
      transferredBytes += chunkPlainBytes;
      emitDownloadProgress();
    };

    if (totalChunksToDownload > 0) {
      currentFile = ordered[0]?.path;
      emitDownloadProgress();
    }

    // Lane 1 (Fast Pulls): Apply all small notes & deletes first so notes arrive immediately
    for (const item of fastPulls) {
      currentFile = item.path;
      await this.applyRemoteRecord(item.record, item.meta, onChunkDownloaded);
      completedFiles++;
      emitDownloadProgress();
    }
    if (fastPulls.length > 0 && bulkPulls.length > 0) {
      await this.saveState();
    }

    // Lane 2 (Bulk Pulls): Stream large attachments sequentially with per-file persistence
    if (bulkPulls.length > 0) {
      this.onBulkTransferChange?.(true);
      try {
        for (const item of bulkPulls) {
          await this.preemptFastPendingChanges();
          currentFile = item.path;
          emitDownloadProgress();
          await this.applyRemoteRecord(item.record, item.meta, onChunkDownloaded);
          completedFiles++;
          await this.saveState();
          emitDownloadProgress();
        }
      } finally {
        this.onBulkTransferChange?.(false);
      }
    }

    this.state.lastRev = Math.max(this.state.lastRev, resp.currentRev);
  }

  private async applyRemoteRecord(
    record: VaultFileRecord,
    preDecodedMeta?: FileMetadata,
    onChunkDownloaded?: (chunkPlainBytes: number) => void
  ): Promise<void> {
    const vaultKey = this.getVaultKey();
    const settings = this.getSettings();
    const meta = preDecodedMeta ?? (await decryptMetadata(vaultKey, record.encMeta));
    const path = this.canSyncPath(meta.path);
    if (!path) return;

    const isText = isTextFilePath(path);

    if (record.deleted) {
      if (this.state.skippedPaths[path]) {
        delete this.state.skippedPaths[path];
      }
      const existsLocally = await this.vaultIO.exists(path);
      if (existsLocally) {
        // Check whether user made unsynced local edits before deleting
        let hasUnsyncedEdits = this.pendingChanges.has(path);
        if (!hasUnsyncedEdits && isText && this.state.baseSnapshots[path] !== undefined) {
          const diskText = bytesToUtf8(await this.vaultIO.readBinary(path));
          if (diskText !== this.state.baseSnapshots[path]) {
            hasUnsyncedEdits = true;
          }
        }

        if (hasUnsyncedEdits) {
          // Preserve local edits by advancing tracked rev and scheduling upload
          this.state.files[path] = {
            path,
            pathId: record.pathId,
            rev: record.rev,
            chunkHashes: [],
            size: 0,
            mtime: record.updatedAt,
            deleted: true,
            isText,
          };
          this.pendingChanges.set(path, "modify");
          return;
        }

        await this.withInternalWrite(path, async () => {
          await this.vaultIO.remove(path);
        });
      }

      this.state.files[path] = {
        path,
        pathId: record.pathId,
        rev: record.rev,
        chunkHashes: [],
        size: 0,
        mtime: record.updatedAt,
        deleted: true,
        isText,
      };
      delete this.state.baseSnapshots[path];
      return;
    }

    // Clear skip marker if remote file shrunk below threshold
    if (this.state.skippedPaths[path]) {
      delete this.state.skippedPaths[path];
    }

    const remoteBytes = await this.downloadAndDecryptFile(record.chunkHashes, onChunkDownloaded);
    const existsLocally = await this.vaultIO.exists(path);

    if (existsLocally) {
      const localBytes = await this.vaultIO.readBinary(path);
      if (uint8Equal(localBytes, remoteBytes)) {
        // Already identical on disk — no write needed
        this.state.files[path] = {
          path,
          pathId: record.pathId,
          rev: record.rev,
          chunkHashes: record.chunkHashes,
          size: meta.size,
          mtime: meta.mtime,
          deleted: false,
          isText,
        };
        if (isText && remoteBytes.byteLength <= MAX_BASE_SNAPSHOT_BYTES) {
          this.state.baseSnapshots[path] = bytesToUtf8(remoteBytes);
        }
        return;
      }

      // Determine whether local copy has unsynced edits compared to last synced base
      const known = this.state.files[path];
      let localDirty = this.pendingChanges.has(path);
      if (!localDirty) {
        if (isText && this.state.baseSnapshots[path] !== undefined) {
          localDirty = bytesToUtf8(localBytes) !== this.state.baseSnapshots[path];
        } else if (!known) {
          // Brand-new local file with same path as remote file -> conflict/merge rather than overwrite!
          localDirty = true;
        } else {
          const st = await this.vaultIO.stat(path);
          if (st && (st.size !== known.size || st.mtime !== known.mtime)) {
            localDirty = true;
          }
        }
      }

      if (localDirty) {
        this.pendingChanges.delete(path);
        await this.mergeOrCreateConflictCopy(
          path,
          localBytes,
          remoteBytes,
          record,
          meta,
          settings.deviceName
        );
        return;
      }
    }

    // Clean pull write inside internalWrites guard
    await this.withInternalWrite(path, async () => {
      await this.vaultIO.writeBinary(path, remoteBytes);
    });

    const st = await this.vaultIO.stat(path);
    this.state.files[path] = {
      path,
      pathId: record.pathId,
      rev: record.rev,
      chunkHashes: record.chunkHashes,
      size: meta.size,
      mtime: st?.mtime ?? meta.mtime,
      deleted: false,
      isText,
    };
    if (isText && remoteBytes.byteLength <= MAX_BASE_SNAPSHOT_BYTES) {
      this.state.baseSnapshots[path] = bytesToUtf8(remoteBytes);
    }
  }

  private async downloadAndDecryptFile(
    chunkHashes: string[],
    onChunkDownloaded?: (chunkPlainBytes: number) => void
  ): Promise<Uint8Array> {
    if (chunkHashes.length === 0) {
      return new Uint8Array(0);
    }
    const vaultKey = this.getVaultKey();
    const decryptedParts: Array<Uint8Array | undefined> = new Array(chunkHashes.length);
    const workerCount = Math.min(this.chunkConcurrency, chunkHashes.length);
    let nextIdx = 0;
    let workerError: unknown = null;

    const runWorker = async () => {
      while (!workerError && !this.paused) {
        const idx = nextIdx++;
        if (idx >= chunkHashes.length) break;
        const hash = chunkHashes[idx];
        try {
          // Immediately decrypt each downloaded chunk and drop ciphertext reference to minimize peak memory
          const encrypted = await this.withChunkRetry(() => this.api.downloadChunk(hash));
          const plain = await decryptChunk(vaultKey, encrypted, hash);
          decryptedParts[idx] = plain;
          onChunkDownloaded?.(plain.byteLength);
        } catch (err) {
          workerError = err;
          return;
        }
      }
    };

    await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
    if (workerError) {
      throw workerError;
    }

    let totalLen = 0;
    for (let i = 0; i < decryptedParts.length; i++) {
      totalLen += decryptedParts[i]?.byteLength ?? 0;
    }
    const output = new Uint8Array(totalLen);
    let offset = 0;
    for (let i = 0; i < decryptedParts.length; i++) {
      const part = decryptedParts[i];
      if (!part) continue;
      output.set(part, offset);
      offset += part.byteLength;
      decryptedParts[i] = undefined;
    }
    return output;
  }

  // ---- On-demand File History & Restore ----

  async getFileHistory(rawPath: string): Promise<HistoryVersionItem[]> {
    const path = normalizeVaultPath(rawPath);
    const vaultKey = this.getVaultKey();
    const pathId = await derivePathId(vaultKey, path);
    const resp = await this.api.getFileHistory(pathId);

    const items: HistoryVersionItem[] = [];
    for (const entry of resp.versions) {
      try {
        const meta = await decryptMetadata(vaultKey, entry.encMeta);
        items.push({
          rev: entry.rev,
          path: meta.path,
          size: meta.size,
          mtime: meta.mtime,
          updatedAt: entry.createdAt,
          deleted: entry.deleted,
          chunkHashes: entry.chunkHashes,
        });
      } catch {
        // Ignore undecryptable corrupt entries
      }
    }
    items.sort((a, b) => b.rev - a.rev);
    return items.slice(0, 10);
  }

  async fetchHistoryContent(item: HistoryVersionItem): Promise<string | null> {
    if (item.deleted || !isTextFilePath(item.path)) {
      return null;
    }
    const bytes = await this.downloadAndDecryptFile(item.chunkHashes);
    return bytesToUtf8(bytes);
  }

  async restoreHistoryVersion(rawPath: string, item: HistoryVersionItem): Promise<void> {
    const path = normalizeVaultPath(rawPath);
    const bytes = await this.downloadAndDecryptFile(item.chunkHashes);
    await this.vaultIO.writeBinary(path, bytes);
    // Queue as normal local modify so all other devices receive the restored version cleanly
    this.pendingChanges.set(path, "modify");
    await this.syncNow();
  }

  async resolveConflictRecord(
    conflictPath: string,
    action: "keep_both" | "delete_conflict_copy"
  ): Promise<void> {
    if (action === "delete_conflict_copy") {
      await this.vaultIO.remove(conflictPath);
      this.handleVaultEvent("delete", conflictPath);
    }
    this.state.conflicts = this.state.conflicts.filter((c) => c.conflictPath !== conflictPath);
    await this.saveState();
    if (!this.paused && this.status.phase === "conflict" && this.state.conflicts.length === 0) {
      this.setStatus({ phase: "idle", conflictCount: 0, lastSyncedAt: this.status.lastSyncedAt });
    } else if (!this.paused) {
      this.setStatus({ ...this.status, conflictCount: this.state.conflicts.length });
    }
  }

  private handleSyncError(err: unknown): void {
    if (err instanceof ApiError) {
      if (err.isAuthRevoked) {
        this.pauseForAuthRevoked(err.message || "账号会话已失效或已被重置，本地笔记完全保留。");
        return;
      }
      if (err.isQuotaExceeded) {
        this.markQuotaExceeded(err.message);
        return;
      }
      if (err.code === "NETWORK_ERROR") {
        this.markOffline();
        return;
      }
      this.setStatus({
        phase: "error",
        title: "同步暂时中断",
        scope: err.message,
        conflictCount: this.state.conflicts.length,
      });
      return;
    }

    this.setStatus({
      phase: "error",
      title: "同步暂时中断",
      scope: err instanceof Error ? err.message : "发生未知错误，本地文件安全无损。",
      conflictCount: this.state.conflicts.length,
    });
  }
}
