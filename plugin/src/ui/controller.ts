import type { App } from "obsidian";
import type {
  ConflictRecord,
  EdgeSyncSettings,
  HistoryVersionItem,
  SyncPersistentState,
  SyncStatusState,
} from "../types";

export interface PairingSessionResult {
  pairingCode: string;
  deepLinkUrl: string;
  qrSvg: string;
  expiresAt: number;
}

export interface PluginUIController {
  readonly app: App;
  readonly isMobile: boolean;
  getSettings(): EdgeSyncSettings;
  getSyncState(): SyncPersistentState;
  getStatus(): SyncStatusState;
  onStatusChange(listener: (status: SyncStatusState) => void): () => void;

  /** Connect via pasted pairing code / deep link */
  connectWithPairingInput(rawInput: string): Promise<void>;
  /** Connect via manual serverUrl + username + masterPassword */
  connectWithPassword(serverUrl: string, username: string, masterPassword: string): Promise<void>;
  /** Generate 3-minute pairing QR + short code on an already-paired device */
  createPairingSession(): Promise<PairingSessionResult>;
  /** Disconnect current account cleanly without deleting any local vault files */
  disconnect(): Promise<void>;
  /** Open settings tab directly */
  openSettings(): void;
  /** Open conflict resolution modal */
  openConflictModal(): void;
  /** Trigger an immediate sync pull/push */
  triggerSyncNow(): Promise<void>;
  /** Persist updated scope settings */
  updateScopeSettings(patch: Partial<Pick<EdgeSyncSettings, "syncObsidianConfig" | "maxFileSizeMB" | "customIgnorePaths">>): Promise<void>;

  /** File history API (on-demand from file menu & command palette) */
  getFileHistory(path: string): Promise<HistoryVersionItem[]>;
  fetchHistoryContent(item: HistoryVersionItem): Promise<string | null>;
  readCurrentFileText(path: string): Promise<string | null>;
  restoreHistoryVersion(path: string, item: HistoryVersionItem): Promise<void>;

  /** Conflict resolution helpers */
  resolveConflict(record: ConflictRecord, keepAction: "keep_both" | "delete_conflict_copy"): Promise<void>;
  openFileInWorkspace(path: string): Promise<void>;
}
