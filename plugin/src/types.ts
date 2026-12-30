import type { LanguageSetting } from "./i18n";

export interface EdgeSyncSettings {
  serverUrl: string;
  username: string;
  deviceId: string;
  deviceName: string;
  token: string;
  vaultId: string;
  /** Base64url-encoded 32-byte AES-256-GCM vaultKey (stays local on device) */
  vaultKeyB64: string;
  salt: string;
  keyCheck: string;
  /** Default false. When true, syncs .obsidian excluding hard-excluded runtime/workspace files. */
  syncObsidianConfig: boolean;
  /** Max file size in MB; files larger than this are skipped without triggering remote delete. */
  maxFileSizeMB: number;
  /** User-defined custom ignore patterns (paths, directory prefixes ending with /, or simple * globs). */
  customIgnorePaths: string[];
  /** Interface language: "auto" follows Obsidian UI locale, or explicit SupportedLocale. */
  language: LanguageSetting;
}

export interface LocalFileRecord {
  path: string;
  pathId: string;
  rev: number;
  chunkHashes: string[];
  size: number;
  mtime: number;
  deleted: boolean;
  isText: boolean;
}

export interface SkippedPathRecord {
  path: string;
  size: number;
  reason: "oversize_local" | "oversize_remote";
  rev?: number;
  skippedAt: number;
}

export interface ConflictRecord {
  originalPath: string;
  conflictPath: string;
  detectedAt: number;
  remoteRev: number;
}

export interface SyncPersistentState {
  lastRev: number;
  files: Record<string, LocalFileRecord>;
  /** Last synced UTF-8 base text per normalized path for 3-way merge. */
  baseSnapshots: Record<string, string>;
  /** Files skipped due to size limits; absence on disk MUST NOT emit remote tombstones. */
  skippedPaths: Record<string, SkippedPathRecord>;
  conflicts: ConflictRecord[];
  usedBytes: number;
  quotaBytes: number;
  maxFileBytes: number;
}

export interface PersistedPluginData {
  settings: EdgeSyncSettings;
  syncState: SyncPersistentState;
}

export type SyncPhase =
  | "unpaired"
  | "idle"
  | "syncing"
  | "offline"
  | "conflict"
  | "quota_exceeded"
  | "auth_revoked"
  | "password_error"
  | "error";

export type TransferStage = "preparing" | "uploading" | "downloading";

export interface RealTransferProgress {
  direction: "upload" | "download" | "both";
  stage?: TransferStage;
  currentFile?: string;
  completedChunks: number;
  totalChunks: number;
  completedFiles: number;
  totalFiles: number;
  transferredBytes?: number;
  totalBytes?: number;
  bytesPerSecond?: number;
  isLargeTransfer?: boolean;
  startedAt?: number;
}

export interface SyncStatusState {
  phase: SyncPhase;
  /** Populated ONLY while real chunk/file transfers are actively running. Never faked. */
  progress?: RealTransferProgress;
  title?: string;
  scope?: string;
  conflictCount: number;
  lastSyncedAt?: number;
}

export interface HistoryVersionItem {
  rev: number;
  path: string;
  size: number;
  mtime: number;
  updatedAt: number;
  deleted: boolean;
  chunkHashes: string[];
}

export function createDefaultSettings(isMobile: boolean): EdgeSyncSettings {
  return {
    serverUrl: "",
    username: "",
    deviceId: generateDeviceId(),
    deviceName: defaultDeviceName(isMobile),
    token: "",
    vaultId: "",
    vaultKeyB64: "",
    salt: "",
    keyCheck: "",
    syncObsidianConfig: false,
    maxFileSizeMB: isMobile ? 5 : 20,
    customIgnorePaths: [],
    language: "auto",
  };
}

export function createDefaultSyncState(): SyncPersistentState {
  return {
    lastRev: 0,
    files: {},
    baseSnapshots: {},
    skippedPaths: {},
    conflicts: [],
    usedBytes: 0,
    quotaBytes: 1024 * 1024 * 1024,
    maxFileBytes: 20 * 1024 * 1024,
  };
}

export function generateDeviceId(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function defaultDeviceName(isMobile: boolean): string {
  const suffix = Math.floor(1000 + Math.random() * 9000).toString(36);
  return isMobile ? `mobile-${suffix}` : `desktop-${suffix}`;
}

export function isPaired(settings: EdgeSyncSettings): boolean {
  return Boolean(
    settings.serverUrl.trim() &&
      settings.token.trim() &&
      settings.vaultKeyB64.trim()
  );
}
