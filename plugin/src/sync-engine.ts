import {
  base64UrlToBytes,
  buildConflictPath,
  CHUNK_SIZE,
  decryptChunksToFile,
  decryptMetadata,
  DEFAULT_MAX_FILE_BYTES,
  DEFAULT_OBSIDIAN_CONFIG_DIR,
  derivePathId,
  encryptFileToChunks,
  encryptMetadata,
  normalizeVaultPath,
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
  debounceMs?: number;
  maxWaitMs?: number;
  internalWriteHoldMs?: number;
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

  private readonly debounceMs: number;
  private readonly maxWaitMs: number;
  private readonly internalWriteHoldMs: number;
  private readonly now: () => number;

  /** Paths currently written by remote sync (in-flight count + cooldown timestamp). */
  private readonly internalWritesActive = new Map<string, number>();
  private readonly internalWritesCooldown = new Map<string, number>();

  /** Debounced local changes queued for the next batch. */
  private readonly pendingChanges = new Map<string, LocalChangeKind>();
  private debounceTimer: number | null = null;
  private maxWaitTimer: number | null = null;

  private runningSync: Promise<void> | null = null;
  private rerunRequested = false;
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
    this.debounceMs = options.debounceMs ?? 1500;
    this.maxWaitMs = options.maxWaitMs ?? 8000;
    this.internalWriteHoldMs = options.internalWriteHoldMs ?? 400;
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
      this.rerunRequested = true;
      await this.runningSync;
      return;
    }

    const run = (async () => {
      this.clearTimers();
      this.setStatus({
        phase: "syncing",
        conflictCount: this.state.conflicts.length,
      });

      try {
        await this.pushPendingChanges();
        await this.pullRemoteChanges();

        await this.saveState();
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
    })();

    this.runningSync = run;
    try {
      await run;
    } finally {
      this.runningSync = null;
      if (this.rerunRequested && !this.paused) {
        this.rerunRequested = false;
        if (this.pendingChanges.size > 0) {
          await this.syncNow();
        }
      }
    }
  }

  /**
   * Pulls incremental remote changes (`since=lastRev`) without requiring pending local edits.
   */
  async pullOnly(): Promise<void> {
    if (this.paused || !isPaired(this.getSettings())) return;
    if (this.runningSync) {
      this.rerunRequested = true;
      await this.runningSync;
      return;
    }

    const run = (async () => {
      this.setStatus({
        phase: "syncing",
        conflictCount: this.state.conflicts.length,
      });
      try {
        await this.pullRemoteChanges();
        await this.saveState();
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
    })();

    this.runningSync = run;
    try {
      await run;
    } finally {
      this.runningSync = null;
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

  private async pushPendingChanges(): Promise<void> {
    if (this.pendingChanges.size === 0) return;

    const snapshot = Array.from(this.pendingChanges.entries());
    this.pendingChanges.clear();

    const settings = this.getSettings();
    const vaultKey = this.getVaultKey();
    const threshold = this.getLocalSizeThresholdBytes();

    const prepared: PreparedUpload[] = [];
    const allChunks = new Map<string, Uint8Array>();

    for (const [path, kind] of snapshot) {
      if (!this.canSyncPath(path)) continue;

      if (kind === "delete") {
        // Double-check skippedPaths guard: NEVER emit remote soft-delete for skipped attachments
        if (this.state.skippedPaths[path]) continue;
        const existing = this.state.files[path];
        if (!existing || existing.deleted) continue;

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
        // File vanished before flush; treat as delete only if tracked and not skipped
        if (!this.state.skippedPaths[path] && this.state.files[path] && !this.state.files[path].deleted) {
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
        continue;
      }

      // Clear prior oversize skip marker if file shrunk under threshold
      if (this.state.skippedPaths[path]) {
        delete this.state.skippedPaths[path];
      }

      const mtime = st?.mtime ?? this.now();
      const pathId = await derivePathId(vaultKey, path);
      const encrypted = await encryptFileToChunks(vaultKey, plainBytes, CHUNK_SIZE);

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

    // 1. Batch chunk dedup check before uploading any 512KB chunk
    const uniqueHashes = Array.from(allChunks.keys());
    const readyChunkHashes = new Set<string>();
    let missingHashes: string[] = [];
    if (uniqueHashes.length > 0) {
      const existsResp = await this.api.checkChunksExists(uniqueHashes);
      for (const h of existsResp.existing) {
        readyChunkHashes.add(h);
      }
      missingHashes = uniqueHashes.filter((h) => !readyChunkHashes.has(h));
    }

    // 2. Upload ONLY missing chunks with real chunk & exact ready-file progress (zero estimation)
    if (missingHashes.length > 0) {
      let completedChunks = 0;
      const totalChunks = missingHashes.length;
      const totalFiles = prepared.length;
      const countReadyFiles = (): number => {
        let count = 0;
        for (const p of prepared) {
          if (p.chunkHashes.every((h) => readyChunkHashes.has(h))) {
            count++;
          }
        }
        return count;
      };

      this.setStatus({
        phase: "syncing",
        conflictCount: this.state.conflicts.length,
        progress: {
          direction: "upload",
          completedChunks: 0,
          totalChunks,
          completedFiles: countReadyFiles(),
          totalFiles,
        },
      });

      for (const hash of missingHashes) {
        const data = allChunks.get(hash)!;
        const uploadResp = await this.api.uploadChunk(hash, data);
        this.state.usedBytes = uploadResp.usedBytes;
        this.state.quotaBytes = uploadResp.quotaBytes;
        readyChunkHashes.add(hash);
        completedChunks++;
        this.setStatus({
          phase: "syncing",
          conflictCount: this.state.conflicts.length,
          progress: {
            direction: "upload",
            completedChunks,
            totalChunks,
            completedFiles: countReadyFiles(),
            totalFiles,
          },
        });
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

    // Record accepted items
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

      if (item.deleted) {
        delete this.state.baseSnapshots[item.path];
      } else if (item.isText && item.plainBytes && item.plainBytes.byteLength <= MAX_BASE_SNAPSHOT_BYTES) {
        this.state.baseSnapshots[item.path] = bytesToUtf8(item.plainBytes);
      }
    }

    // Resolve optimistic lock conflicts cleanly via 3-way merge or `.conflict-<device>.<ext>`
    for (const conflict of batchResp.conflicts) {
      const item = preparedByPathId.get(conflict.pathId);
      if (!item) continue;
      await this.resolveUploadConflict(item, conflict.serverRecord);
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
    const encrypted = await encryptFileToChunks(vaultKey, mergedBytes, CHUNK_SIZE);

    if (encrypted.chunkHashes.length > 0) {
      const existsResp = await this.api.checkChunksExists(encrypted.chunkHashes);
      const existingSet = new Set(existsResp.existing);
      for (const ch of encrypted.chunks) {
        if (!existingSet.has(ch.hash)) {
          const uploadResp = await this.api.uploadChunk(ch.hash, ch.data);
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

    const eligible: DecodedChange[] = [];
    let totalChunksToDownload = 0;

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

      eligible.push({ record, meta, path });
      if (!record.deleted) {
        totalChunksToDownload += record.chunkHashes.length;
      }
    }

    let completedChunks = 0;
    let completedFiles = 0;
    const totalFiles = eligible.length;

    const onChunkDownloaded = () => {
      completedChunks++;
      if (totalChunksToDownload > 0) {
        this.setStatus({
          phase: "syncing",
          conflictCount: this.state.conflicts.length,
          progress: {
            direction: "download",
            completedChunks,
            totalChunks: totalChunksToDownload,
            completedFiles,
            totalFiles,
          },
        });
      }
    };

    if (totalChunksToDownload > 0) {
      this.setStatus({
        phase: "syncing",
        conflictCount: this.state.conflicts.length,
        progress: {
          direction: "download",
          completedChunks: 0,
          totalChunks: totalChunksToDownload,
          completedFiles: 0,
          totalFiles,
        },
      });
    }

    for (const item of eligible) {
      await this.applyRemoteRecord(item.record, item.meta, onChunkDownloaded);
      completedFiles++;
    }

    this.state.lastRev = Math.max(this.state.lastRev, resp.currentRev);
  }

  private async applyRemoteRecord(
    record: VaultFileRecord,
    preDecodedMeta?: FileMetadata,
    onChunkDownloaded?: () => void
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
    onChunkDownloaded?: () => void
  ): Promise<Uint8Array> {
    if (chunkHashes.length === 0) {
      return new Uint8Array(0);
    }
    const vaultKey = this.getVaultKey();
    const encryptedItems: Array<{ data: Uint8Array; hash: string }> = [];
    for (const hash of chunkHashes) {
      const data = await this.api.downloadChunk(hash);
      encryptedItems.push({ data, hash });
      onChunkDownloaded?.();
    }
    return decryptChunksToFile(vaultKey, encryptedItems);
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
