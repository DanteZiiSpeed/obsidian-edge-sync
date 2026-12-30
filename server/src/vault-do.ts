import {
  DEFAULT_MAX_FILE_BYTES,
  DEFAULT_USER_QUOTA_BYTES,
  LARGE_FILE_HISTORY_THRESHOLD_BYTES,
  LARGE_FILE_MAX_HISTORY_VERSIONS,
  MAX_ENCRYPTED_CHUNK_BYTES,
  MAX_HISTORY_VERSIONS,
  TOMBSTONE_TTL_MS,
  parseWsMessage,
  serializeWsMessage,
  sha256Hex,
  type ChunkUploadResponse,
  type ChunksExistsRequest,
  type ChunksExistsResponse,
  type VaultBatchAccepted,
  type VaultBatchConflict,
  type VaultBatchRequest,
  type VaultBatchResponse,
  type VaultChangesResponse,
  type VaultFileRecord,
  type VaultHistoryEntry,
  type VaultHistoryResponse,
  type VaultQuotaResponse,
  type WsServerMessage,
} from '@edge-sync/protocol';
import {
  createWebSocketPair,
  createWebSocketResponse,
  type DOStateLike,
  type DOWebSocketLike,
  type Env,
} from './env';
import { CORS_HEADERS, errorResponse, jsonResponse, parseJsonBody } from './http';
import { GC_INTERVAL_MS, ORPHAN_UPLOAD_GRACE_MS, type GcResult } from './types';

interface FileRow extends Record<string, unknown> {
  path_id: string;
  rev: number;
  enc_meta: string;
  chunk_hashes: string;
  size: number;
  deleted: number;
  updated_at: number;
}

interface HistoryRow extends Record<string, unknown> {
  id: number;
  path_id: string;
  rev: number;
  enc_meta: string;
  chunk_hashes: string;
  size: number;
  deleted: number;
  created_at: number;
}

interface ChunkRow extends Record<string, unknown> {
  hash: string;
  data: ArrayBuffer | Uint8Array;
  size: number;
  created_at: number;
}

interface MetaRow extends Record<string, unknown> {
  key: string;
  value: string;
}

interface WsAttachment {
  deviceId: string;
  userId: string;
}

const VALID_HASH_RE = /^[a-f0-9]{64}$/i;
const CHUNK_LOOKUP_BATCH_SIZE = 80;

export class VaultDO {
  private readonly state: DOStateLike;
  private initialized = false;

  constructor(state: DOStateLike, _env?: Env) {
    this.state = state;
  }

  private ensureInitialized(): void {
    if (this.initialized) return;
    const sql = this.state.storage.sql;
    sql.exec(`
      CREATE TABLE IF NOT EXISTS files (
        path_id TEXT PRIMARY KEY,
        rev INTEGER NOT NULL,
        enc_meta TEXT NOT NULL,
        chunk_hashes TEXT NOT NULL,
        size INTEGER NOT NULL,
        deleted INTEGER NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL
      )
    `);
    sql.exec(`
      CREATE TABLE IF NOT EXISTS file_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        path_id TEXT NOT NULL,
        rev INTEGER NOT NULL,
        enc_meta TEXT NOT NULL,
        chunk_hashes TEXT NOT NULL,
        size INTEGER NOT NULL,
        deleted INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
      )
    `);
    sql.exec(`
      CREATE TABLE IF NOT EXISTS chunks (
        hash TEXT PRIMARY KEY,
        data BLOB NOT NULL,
        size INTEGER NOT NULL,
        created_at INTEGER NOT NULL
      )
    `);
    sql.exec(`
      CREATE TABLE IF NOT EXISTS meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      )
    `);
    sql.exec(`CREATE INDEX IF NOT EXISTS idx_files_rev ON files(rev)`);
    sql.exec(`CREATE INDEX IF NOT EXISTS idx_history_path_rev ON file_history(path_id, rev DESC)`);

    this.seedMeta('current_rev', '0');
    this.seedMeta('total_bytes', '0');
    this.seedMeta('quota_bytes', String(DEFAULT_USER_QUOTA_BYTES));
    this.seedMeta('max_file_bytes', String(DEFAULT_MAX_FILE_BYTES));

    this.initialized = true;
  }

  private seedMeta(key: string, defaultValue: string): void {
    this.state.storage.sql.exec(
      'INSERT OR IGNORE INTO meta (key, value) VALUES (?, ?)',
      key,
      defaultValue,
    );
  }

  private getMetaNumber(key: string, fallback = 0): number {
    const rows = this.state.storage.sql
      .exec<MetaRow>('SELECT value FROM meta WHERE key = ?', key)
      .toArray();
    if (rows.length === 0) return fallback;
    const parsed = Number(rows[0].value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }

  private setMetaNumber(key: string, value: number): void {
    this.state.storage.sql.exec(
      'INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      key,
      String(Math.max(0, Math.floor(value))),
    );
  }

  private parseChunkHashes(json: string): string[] {
    try {
      const parsed: unknown = JSON.parse(json);
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  }

  /**
   * Batch chunk metadata lookup using IN (...) queries to stay well within
   * Cloudflare Workers SQLite DO CPU limits for 100-200 MB files.
   */
  private fetchChunkSizesByHashes(hashes: string[]): Map<string, number> {
    const found = new Map<string, number>();
    if (hashes.length === 0) return found;
    const unique = Array.from(new Set(hashes.map((h) => h.toLowerCase())));
    for (let i = 0; i < unique.length; i += CHUNK_LOOKUP_BATCH_SIZE) {
      const slice = unique.slice(i, i + CHUNK_LOOKUP_BATCH_SIZE);
      const placeholders = slice.map(() => '?').join(', ');
      const rows = this.state.storage.sql
        .exec<{ hash: string; size: number }>(
          `SELECT hash, size FROM chunks WHERE hash IN (${placeholders})`,
          ...slice,
        )
        .toArray();
      for (const row of rows) {
        found.set(row.hash, Number(row.size));
      }
    }
    return found;
  }

  private formatFileRow(row: FileRow): VaultFileRecord {
    return {
      pathId: row.path_id,
      rev: Number(row.rev),
      encMeta: row.enc_meta,
      chunkHashes: this.parseChunkHashes(row.chunk_hashes),
      size: Number(row.size),
      deleted: Number(row.deleted) === 1,
      updatedAt: Number(row.updated_at),
    };
  }

  private formatHistoryRow(row: HistoryRow): VaultHistoryEntry {
    return {
      id: Number(row.id),
      pathId: row.path_id,
      rev: Number(row.rev),
      encMeta: row.enc_meta,
      chunkHashes: this.parseChunkHashes(row.chunk_hashes),
      size: Number(row.size),
      deleted: Number(row.deleted) === 1,
      createdAt: Number(row.created_at),
    };
  }

  private async ensureGcAlarm(now: number): Promise<void> {
    const current = await this.state.storage.getAlarm();
    if (current === null) {
      await this.state.storage.setAlarm(now + GC_INTERVAL_MS);
    }
  }

  private broadcast(msg: WsServerMessage, excludeDeviceId?: string): void {
    const payload = serializeWsMessage(msg);
    const sockets = this.state.getWebSockets();
    for (const ws of sockets) {
      try {
        const attachment = ws.deserializeAttachment() as WsAttachment | null;
        if (excludeDeviceId && attachment?.deviceId === excludeDeviceId) {
          continue;
        }
        ws.send(payload);
      } catch {
        // Hibernation runtime cleans up broken sockets automatically
      }
    }
  }

  /**
   * Cloudflare DO Hibernation WebSocket callbacks
   */
  webSocketMessage(ws: DOWebSocketLike, message: string | ArrayBuffer): void {
    if (typeof message !== 'string') return;
    const parsed = parseWsMessage(message);
    if (parsed && parsed.type === 'ping') {
      const pong: WsServerMessage = { type: 'pong', ts: parsed.ts ?? Date.now() };
      ws.send(serializeWsMessage(pong));
    }
  }

  webSocketClose(_ws: DOWebSocketLike, _code: number, _reason: string, _wasClean: boolean): void {
    // Managed by DO Hibernation runtime
  }

  webSocketError(_ws: DOWebSocketLike, _error: unknown): void {
    // Managed by DO Hibernation runtime
  }

  /**
   * Cloudflare DO Alarm callback -> runs automated GC
   */
  async alarm(): Promise<void> {
    await this.runGC(Date.now());
  }

  /**
   * Automated Garbage Collection:
   * 1. Keep at most MAX_HISTORY_VERSIONS (10) versions per normal file (<=10 MiB),
   *    and LARGE_FILE_MAX_HISTORY_VERSIONS (1) for large files (>10 MiB) to keep sync light on storage.
   * 2. Purge soft-deleted tombstones older than TOMBSTONE_TTL_MS (14 days) and their history.
   * 3. Delete orphaned chunks not referenced by any remaining files or file_history row.
   * 4. Recompute total_bytes from remaining chunks.
   */
  async runGC(now = Date.now(), extraCandidateHashes?: Iterable<string>): Promise<GcResult> {
    this.ensureInitialized();
    const sql = this.state.storage.sql;
    let prunedHistory = 0;
    let prunedTombstones = 0;
    const prunedCandidateHashes = new Set<string>(extraCandidateHashes ?? []);

    // 1. Prune per-file history beyond retention limit (10 for normal files, 1 for >10 MiB files)
    const distinctPaths = sql
      .exec<{ path_id: string }>('SELECT DISTINCT path_id FROM file_history')
      .toArray();
    for (const { path_id } of distinctPaths) {
      const sizeRow = sql
        .exec<{ max_size: number | null }>(
          'SELECT MAX(size) AS max_size FROM file_history WHERE path_id = ?',
          path_id,
        )
        .toArray();
      const maxSize = Number(sizeRow[0]?.max_size ?? 0);
      const keepVersions =
        maxSize > LARGE_FILE_HISTORY_THRESHOLD_BYTES
          ? LARGE_FILE_MAX_HISTORY_VERSIONS
          : MAX_HISTORY_VERSIONS;

      const excessRows = sql
        .exec<{ id: number; chunk_hashes: string }>(
          `SELECT id, chunk_hashes FROM file_history
           WHERE path_id = ?
           ORDER BY rev DESC, id DESC
           LIMIT -1 OFFSET ?`,
          path_id,
          keepVersions,
        )
        .toArray();
      for (const row of excessRows) {
        for (const h of this.parseChunkHashes(row.chunk_hashes)) {
          prunedCandidateHashes.add(h);
        }
        sql.exec('DELETE FROM file_history WHERE id = ?', Number(row.id));
        prunedHistory++;
      }
    }

    // 2. Purge soft-deleted tombstones older than 14 days
    const tombstoneCutoff = now - TOMBSTONE_TTL_MS;
    const expiredTombstones = sql
      .exec<{ path_id: string; chunk_hashes: string }>(
        'SELECT path_id, chunk_hashes FROM files WHERE deleted = 1 AND updated_at < ?',
        tombstoneCutoff,
      )
      .toArray();
    for (const row of expiredTombstones) {
      for (const h of this.parseChunkHashes(row.chunk_hashes)) {
        prunedCandidateHashes.add(h);
      }
      const histRows = sql
        .exec<{ id: number; chunk_hashes: string }>(
          'SELECT id, chunk_hashes FROM file_history WHERE path_id = ?',
          row.path_id,
        )
        .toArray();
      for (const hr of histRows) {
        for (const h of this.parseChunkHashes(hr.chunk_hashes)) {
          prunedCandidateHashes.add(h);
        }
      }
      sql.exec('DELETE FROM file_history WHERE path_id = ?', row.path_id);
      sql.exec('DELETE FROM files WHERE path_id = ?', row.path_id);
      prunedTombstones++;
    }

    // 3. Collect all chunk hashes still referenced by remaining files or file_history
    const referencedHashes = new Set<string>();
    const activeFiles = sql.exec<{ chunk_hashes: string }>('SELECT chunk_hashes FROM files').toArray();
    for (const row of activeFiles) {
      for (const h of this.parseChunkHashes(row.chunk_hashes)) {
        referencedHashes.add(h);
      }
    }
    const activeHistory = sql
      .exec<{ chunk_hashes: string }>('SELECT chunk_hashes FROM file_history')
      .toArray();
    for (const row of activeHistory) {
      for (const h of this.parseChunkHashes(row.chunk_hashes)) {
        referencedHashes.add(h);
      }
    }

    const orphanCutoff = now - ORPHAN_UPLOAD_GRACE_MS;
    const allChunks = sql
      .exec<{ hash: string; size: number; created_at: number }>(
        'SELECT hash, size, created_at FROM chunks',
      )
      .toArray();

    let prunedChunks = 0;
    let freedBytes = 0;
    for (const chunk of allChunks) {
      if (referencedHashes.has(chunk.hash)) continue;
      const wasPrunedNow = prunedCandidateHashes.has(chunk.hash);
      const isAbandonedUpload = Number(chunk.created_at) < orphanCutoff;
      if (wasPrunedNow || isAbandonedUpload) {
        sql.exec('DELETE FROM chunks WHERE hash = ?', chunk.hash);
        prunedChunks++;
        freedBytes += Number(chunk.size);
      }
    }

    // 4. Recalculate total_bytes accurately
    const sumRow = sql
      .exec<{ total: number | null }>('SELECT COALESCE(SUM(size), 0) AS total FROM chunks')
      .toArray();
    const totalBytes = Number(sumRow[0]?.total ?? 0);
    this.setMetaNumber('total_bytes', totalBytes);

    const hasData =
      (sql.exec<{ c: number }>('SELECT COUNT(*) AS c FROM files').toArray()[0]?.c ?? 0) > 0 ||
      (sql.exec<{ c: number }>('SELECT COUNT(*) AS c FROM chunks').toArray()[0]?.c ?? 0) > 0;
    if (hasData) {
      await this.state.storage.setAlarm(now + GC_INTERVAL_MS);
    }

    return {
      prunedHistory,
      prunedTombstones,
      prunedChunks,
      freedBytes,
      totalBytes,
    };
  }

  async fetch(request: Request): Promise<Response> {
    this.ensureInitialized();
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method.toUpperCase();
    const now = Date.now();

    try {
      const hdrQuota = request.headers.get('X-Quota-Bytes');
      const hdrMaxFile = request.headers.get('X-Max-File-Bytes');
      if (hdrQuota && Number.isFinite(Number(hdrQuota)) && Number(hdrQuota) > 0) {
        this.setMetaNumber('quota_bytes', Number(hdrQuota));
      }
      if (hdrMaxFile && Number.isFinite(Number(hdrMaxFile)) && Number(hdrMaxFile) > 0) {
        this.setMetaNumber('max_file_bytes', Number(hdrMaxFile));
      }

      // GET /quota
      if (method === 'GET' && path === '/quota') {
        const res: VaultQuotaResponse = {
          usedBytes: this.getMetaNumber('total_bytes', 0),
          quotaBytes: this.getMetaNumber('quota_bytes', DEFAULT_USER_QUOTA_BYTES),
          maxFileBytes: this.getMetaNumber('max_file_bytes', DEFAULT_MAX_FILE_BYTES),
          currentRev: this.getMetaNumber('current_rev', 0),
        };
        return jsonResponse(res);
      }

      // GET /changes?since=<rev>
      if (method === 'GET' && path === '/changes') {
        const sinceRaw = url.searchParams.get('since') ?? '0';
        const since = Math.max(
          0,
          Number.isFinite(Number(sinceRaw)) ? Math.floor(Number(sinceRaw)) : 0,
        );
        const rows = this.state.storage.sql
          .exec<FileRow>('SELECT * FROM files WHERE rev > ? ORDER BY rev ASC', since)
          .toArray();
        const res: VaultChangesResponse = {
          currentRev: this.getMetaNumber('current_rev', 0),
          changes: rows.map((r) => this.formatFileRow(r)),
          usedBytes: this.getMetaNumber('total_bytes', 0),
          quotaBytes: this.getMetaNumber('quota_bytes', DEFAULT_USER_QUOTA_BYTES),
          maxFileBytes: this.getMetaNumber('max_file_bytes', DEFAULT_MAX_FILE_BYTES),
          hasMore: false,
        };
        return jsonResponse(res);
      }

      // POST /chunks/exists
      if (method === 'POST' && path === '/chunks/exists') {
        const body = await parseJsonBody<Partial<ChunksExistsRequest>>(request);
        if (!body || !Array.isArray(body.hashes)) {
          return errorResponse(400, 'BAD_REQUEST', '请提供 hashes 数组');
        }
        const normalizedList: string[] = [];
        const seen = new Set<string>();
        for (const h of body.hashes) {
          if (typeof h !== 'string' || !h) continue;
          const normalized = h.toLowerCase();
          if (seen.has(normalized)) continue;
          seen.add(normalized);
          normalizedList.push(normalized);
        }
        const foundSizes = this.fetchChunkSizesByHashes(normalizedList);
        const existing: string[] = [];
        const missing: string[] = [];
        for (const normalized of normalizedList) {
          if (foundSizes.has(normalized)) {
            existing.push(normalized);
          } else {
            missing.push(normalized);
          }
        }
        const res: ChunksExistsResponse = { existing, missing };
        return jsonResponse(res);
      }

      // PUT /chunks/:hash
      if (method === 'PUT' && path.startsWith('/chunks/')) {
        const hash = decodeURIComponent(path.slice('/chunks/'.length)).trim().toLowerCase();
        if (!VALID_HASH_RE.test(hash)) {
          return errorResponse(400, 'BAD_REQUEST', '分块哈希格式无效（需 64 位 SHA-256 hex）');
        }
        const dataBuf = await request.arrayBuffer();
        const bytes = new Uint8Array(dataBuf);
        if (bytes.byteLength === 0) {
          return errorResponse(400, 'BAD_REQUEST', '不允许上传空分块');
        }

        const maxFileBytes = this.getMetaNumber('max_file_bytes', DEFAULT_MAX_FILE_BYTES);
        const maxChunkAllowed = Math.min(MAX_ENCRYPTED_CHUNK_BYTES, maxFileBytes + 64);
        if (bytes.byteLength > maxChunkAllowed) {
          return errorResponse(413, 'FILE_TOO_LARGE', '单个分块超过允许大小上限', {
            chunkBytes: bytes.byteLength,
            maxChunkBytes: maxChunkAllowed,
          });
        }

        const actualHash = await sha256Hex(bytes);
        if (actualHash !== hash) {
          return errorResponse(400, 'BAD_REQUEST', '分块内容与哈希不匹配', {
            expected: hash,
            actual: actualHash,
          });
        }

        const quotaBytes = this.getMetaNumber('quota_bytes', DEFAULT_USER_QUOTA_BYTES);
        let currentTotal = this.getMetaNumber('total_bytes', 0);

        const existing = this.state.storage.sql
          .exec<{ size: number }>('SELECT size FROM chunks WHERE hash = ?', hash)
          .toArray();
        if (existing.length > 0) {
          const res: ChunkUploadResponse = {
            hash,
            size: Number(existing[0].size),
            deduplicated: true,
            usedBytes: currentTotal,
            quotaBytes,
          };
          return jsonResponse(res);
        }

        if (currentTotal + bytes.byteLength > quotaBytes) {
          // Run immediate GC before rejecting so recently deleted/replaced large files free space instantly
          const gcRes = await this.runGC(now);
          currentTotal = gcRes.totalBytes;
        }

        if (currentTotal + bytes.byteLength > quotaBytes) {
          this.broadcast({
            type: 'quota_exceeded',
            usedBytes: currentTotal,
            quotaBytes,
            message: '个人存储空间配额已满',
          });
          return errorResponse(413, 'QUOTA_EXCEEDED', '超出个人存储空间配额', {
            usedBytes: currentTotal,
            quotaBytes,
            requiredBytes: bytes.byteLength,
          });
        }

        this.state.storage.sql.exec(
          'INSERT INTO chunks (hash, data, size, created_at) VALUES (?, ?, ?, ?)',
          hash,
          bytes,
          bytes.byteLength,
          now,
        );
        const newTotal = currentTotal + bytes.byteLength;
        this.setMetaNumber('total_bytes', newTotal);
        await this.ensureGcAlarm(now);

        const res: ChunkUploadResponse = {
          hash,
          size: bytes.byteLength,
          deduplicated: false,
          usedBytes: newTotal,
          quotaBytes,
        };
        return jsonResponse(res, 201);
      }

      // GET /chunks/:hash
      if (method === 'GET' && path.startsWith('/chunks/')) {
        const hash = decodeURIComponent(path.slice('/chunks/'.length)).trim().toLowerCase();
        const rows = this.state.storage.sql
          .exec<ChunkRow>('SELECT hash, data, size FROM chunks WHERE hash = ?', hash)
          .toArray();
        if (rows.length === 0) {
          return errorResponse(404, 'NOT_FOUND', '分块不存在');
        }
        const raw = rows[0].data;
        const body =
          raw instanceof Uint8Array
            ? new Uint8Array(
                raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer,
              )
            : new Uint8Array(raw);
        return new Response(body, {
          status: 200,
          headers: {
            'Content-Type': 'application/octet-stream',
            'Content-Length': String(body.byteLength),
            'Cache-Control': 'private, max-age=31536000, immutable',
            ETag: `"${hash}"`,
            ...CORS_HEADERS,
          },
        });
      }

      // POST /batch
      if (method === 'POST' && path === '/batch') {
        const body = await parseJsonBody<Partial<VaultBatchRequest>>(request);
        if (!body || !Array.isArray(body.items)) {
          return errorResponse(400, 'BAD_REQUEST', '请提供 items 数组');
        }
        const senderDeviceId = body.deviceId ?? request.headers.get('X-Device-Id') ?? undefined;
        const maxFileBytes = this.getMetaNumber('max_file_bytes', DEFAULT_MAX_FILE_BYTES);
        const quotaBytes = this.getMetaNumber('quota_bytes', DEFAULT_USER_QUOTA_BYTES);

        // Pre-validate all items using batched SQL chunk lookup (prevents 10ms CPU limit exhaustion)
        const allNeededHashes: string[] = [];
        for (const item of body.items) {
          if (
            !item ||
            typeof item.pathId !== 'string' ||
            item.pathId.length === 0 ||
            typeof item.baseRev !== 'number' ||
            typeof item.encMeta !== 'string' ||
            !Array.isArray(item.chunkHashes) ||
            typeof item.size !== 'number' ||
            typeof item.deleted !== 'boolean'
          ) {
            return errorResponse(400, 'BAD_REQUEST', '批量变更项格式错误');
          }
          if (!item.deleted && item.size > maxFileBytes) {
            return errorResponse(413, 'FILE_TOO_LARGE', '单个文件超过大小上限', {
              pathId: item.pathId,
              size: item.size,
              maxFileBytes,
            });
          }
          if (!item.deleted) {
            for (const h of item.chunkHashes) {
              if (typeof h !== 'string' || !h) {
                return errorResponse(400, 'BAD_REQUEST', '批量变更项分块哈希格式错误');
              }
              allNeededHashes.push(h.toLowerCase());
            }
          }
        }

        const chunkSizesMap = this.fetchChunkSizesByHashes(allNeededHashes);
        const missingChunks = new Set<string>();
        for (const item of body.items) {
          if (item.deleted) continue;
          let actualChunksBytes = 0;
          for (const h of item.chunkHashes) {
            const normalized = h.toLowerCase();
            const chunkSize = chunkSizesMap.get(normalized);
            if (chunkSize === undefined) {
              missingChunks.add(normalized);
            } else {
              actualChunksBytes += chunkSize;
            }
          }
          const maxAllowedTotalChunkBytes = maxFileBytes + item.chunkHashes.length * 64;
          if (actualChunksBytes > maxAllowedTotalChunkBytes) {
            return errorResponse(413, 'FILE_TOO_LARGE', '文件分块实际总大小超过单文件上限', {
              pathId: item.pathId,
              actualChunksBytes,
              maxFileBytes,
            });
          }
        }
        if (missingChunks.size > 0) {
          return errorResponse(400, 'BAD_REQUEST', '存在尚未上传的分块', {
            missing: Array.from(missingChunks),
          });
        }

        let currentRev = this.getMetaNumber('current_rev', 0);
        const accepted: VaultBatchAccepted[] = [];
        const conflicts: VaultBatchConflict[] = [];
        const immediateGcCandidates = new Set<string>();
        let needsImmediateGc = false;

        for (const item of body.items) {
          const existingRows = this.state.storage.sql
            .exec<FileRow>('SELECT * FROM files WHERE path_id = ?', item.pathId)
            .toArray();
          const existing = existingRows.length > 0 ? existingRows[0] : null;
          const serverRev = existing ? Number(existing.rev) : 0;

          // Strict optimistic concurrency lock: NEVER silently overwrite
          if (serverRev > item.baseRev) {
            conflicts.push({
              pathId: item.pathId,
              baseRev: item.baseRev,
              serverRecord: this.formatFileRow(existing!),
            });
            continue;
          }

          currentRev += 1;
          const normalizedHashes = item.deleted ? [] : item.chunkHashes.map((h) => h.toLowerCase());
          const hashesJson = JSON.stringify(normalizedHashes);
          const deletedInt = item.deleted ? 1 : 0;
          const sizeVal = item.deleted ? 0 : Math.max(0, Math.floor(item.size));
          const prevSize = existing ? Number(existing.size) : 0;
          const isLargeFileOp =
            sizeVal > LARGE_FILE_HISTORY_THRESHOLD_BYTES ||
            prevSize > LARGE_FILE_HISTORY_THRESHOLD_BYTES;

          this.state.storage.sql.exec(
            `INSERT INTO files (path_id, rev, enc_meta, chunk_hashes, size, deleted, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(path_id) DO UPDATE SET
               rev = excluded.rev,
               enc_meta = excluded.enc_meta,
               chunk_hashes = excluded.chunk_hashes,
               size = excluded.size,
               deleted = excluded.deleted,
               updated_at = excluded.updated_at`,
            item.pathId,
            currentRev,
            item.encMeta,
            hashesJson,
            sizeVal,
            deletedInt,
            now,
          );

          if (isLargeFileOp) {
            // Sync-first light storage: >10 MiB files keep only the latest record;
            // deleting or replacing a large file releases old chunk references immediately.
            const prevHistory = this.state.storage.sql
              .exec<{ chunk_hashes: string }>(
                'SELECT chunk_hashes FROM file_history WHERE path_id = ?',
                item.pathId,
              )
              .toArray();
            for (const hr of prevHistory) {
              for (const h of this.parseChunkHashes(hr.chunk_hashes)) {
                immediateGcCandidates.add(h);
              }
            }
            if (existing) {
              for (const h of this.parseChunkHashes(existing.chunk_hashes)) {
                immediateGcCandidates.add(h);
              }
            }
            this.state.storage.sql.exec(
              'DELETE FROM file_history WHERE path_id = ?',
              item.pathId,
            );
            needsImmediateGc = true;
          }

          this.state.storage.sql.exec(
            `INSERT INTO file_history (path_id, rev, enc_meta, chunk_hashes, size, deleted, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            item.pathId,
            currentRev,
            item.encMeta,
            hashesJson,
            sizeVal,
            deletedInt,
            now,
          );

          accepted.push({
            pathId: item.pathId,
            rev: currentRev,
          });
        }

        if (accepted.length > 0) {
          this.setMetaNumber('current_rev', currentRev);
          if (needsImmediateGc) {
            await this.runGC(now, immediateGcCandidates);
          } else {
            await this.ensureGcAlarm(now);
          }
          this.broadcast(
            {
              type: 'sync_notify',
              rev: currentRev,
              ...(senderDeviceId ? { sourceDeviceId: senderDeviceId } : {}),
              timestamp: now,
            },
            senderDeviceId,
          );
        }

        const res: VaultBatchResponse = {
          currentRev,
          accepted,
          conflicts,
          usedBytes: this.getMetaNumber('total_bytes', 0),
          quotaBytes,
        };
        return jsonResponse(res, 200);
      }

      // GET /history/:pathId
      if (method === 'GET' && path.startsWith('/history/')) {
        const pathId = decodeURIComponent(path.slice('/history/'.length));
        const rows = this.state.storage.sql
          .exec<HistoryRow>(
            `SELECT * FROM file_history
             WHERE path_id = ?
             ORDER BY rev DESC, id DESC
             LIMIT ?`,
            pathId,
            MAX_HISTORY_VERSIONS,
          )
          .toArray();
        const res: VaultHistoryResponse = {
          pathId,
          versions: rows.map((r) => this.formatHistoryRow(r)),
        };
        return jsonResponse(res);
      }

      // GET /ws (WebSocket Hibernation API)
      if (method === 'GET' && path === '/ws') {
        const upgradeHeader = request.headers.get('Upgrade');
        if (!upgradeHeader || upgradeHeader.toLowerCase() !== 'websocket') {
          return errorResponse(400, 'BAD_REQUEST', 'Expected WebSocket upgrade');
        }
        const deviceId =
          url.searchParams.get('deviceId') ?? request.headers.get('X-Device-Id') ?? 'unknown';
        const userId = request.headers.get('X-User-Id') ?? 'unknown';

        const { client, server } = createWebSocketPair();
        this.state.acceptWebSocket(server, [deviceId]);
        const attachment: WsAttachment = { deviceId, userId };
        server.serializeAttachment(attachment);

        return createWebSocketResponse(client);
      }

      // POST /_internal/config
      if (method === 'POST' && path === '/_internal/config') {
        const body = await parseJsonBody<{ quotaBytes?: number; maxFileBytes?: number }>(request);
        if (body?.quotaBytes && body.quotaBytes > 0) {
          this.setMetaNumber('quota_bytes', body.quotaBytes);
        }
        if (body?.maxFileBytes && body.maxFileBytes > 0) {
          this.setMetaNumber('max_file_bytes', body.maxFileBytes);
        }
        return jsonResponse({
          quotaBytes: this.getMetaNumber('quota_bytes', DEFAULT_USER_QUOTA_BYTES),
          maxFileBytes: this.getMetaNumber('max_file_bytes', DEFAULT_MAX_FILE_BYTES),
        });
      }

      // POST /_internal/wipe
      if (method === 'POST' && path === '/_internal/wipe') {
        const freedBytes = this.getMetaNumber('total_bytes', 0);
        this.broadcast({
          type: 'auth_revoked',
          reason: 'admin_reset',
          message: '管理员已重置云端槽位，同步已暂停，本地文件不受影响',
        });
        for (const ws of this.state.getWebSockets()) {
          try {
            ws.close(4001, 'admin_reset');
          } catch {
            // ignore
          }
        }
        this.state.storage.sql.exec('DELETE FROM files');
        this.state.storage.sql.exec('DELETE FROM file_history');
        this.state.storage.sql.exec('DELETE FROM chunks');
        this.setMetaNumber('current_rev', 0);
        this.setMetaNumber('total_bytes', 0);
        await this.state.storage.deleteAlarm();
        return jsonResponse({ wiped: true, freedBytes });
      }

      // POST /_internal/gc
      if (method === 'POST' && path === '/_internal/gc') {
        const body = await parseJsonBody<{ now?: number }>(request);
        const result = await this.runGC(body?.now ?? now);
        return jsonResponse(result);
      }

      // GET /_internal/stats
      if (method === 'GET' && path === '/_internal/stats') {
        const fileCount =
          this.state.storage.sql.exec<{ c: number }>('SELECT COUNT(*) AS c FROM files').toArray()[0]
            ?.c ?? 0;
        const chunkCount =
          this.state.storage.sql
            .exec<{ c: number }>('SELECT COUNT(*) AS c FROM chunks')
            .toArray()[0]?.c ?? 0;
        return jsonResponse({
          currentRev: this.getMetaNumber('current_rev', 0),
          totalBytes: this.getMetaNumber('total_bytes', 0),
          quotaBytes: this.getMetaNumber('quota_bytes', DEFAULT_USER_QUOTA_BYTES),
          maxFileBytes: this.getMetaNumber('max_file_bytes', DEFAULT_MAX_FILE_BYTES),
          fileCount,
          chunkCount,
        });
      }

      return errorResponse(404, 'NOT_FOUND', 'VaultDO route not found');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Internal error';
      return errorResponse(500, 'INTERNAL_ERROR', message);
    }
  }
}
