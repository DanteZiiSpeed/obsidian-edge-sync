import type { App } from "obsidian";
import type { SupportedLocale } from "@edge-sync/protocol";
import type { I18nKey } from "../i18n";
import type {
  ConflictRecord,
  EdgeSyncSettings,
  HistoryVersionItem,
  SyncPersistentState,
  SyncStatusState,
} from "../types";

export interface PairingSessionResult {
  pairingCode: string;
  /** Zero-knowledge HTTPS landing page URL (`https://.../p/<code>#k=<vaultKey>&u=<username>`). */
  landingUrl: string;
  /** Direct Obsidian deep link (`obsidian://edge-sync-pair?payload=...`). */
  deepLinkUrl: string;
  /** Compact raw pairing code (`edgesync1:...`). */
  rawPairingCode: string;
  qrSvg: string;
  expiresAt: number;
}

export interface VersionUpdateNotice {
  latestVersion: string;
  releaseUrl: string;
}

export type DeepLinkPairingState =
  | { phase: "idle" }
  | { phase: "connecting" }
  | { phase: "success"; identity: string }
  | { phase: "error"; message: string };

export interface PluginUIController {
  readonly app: App;
  readonly isMobile: boolean;
  getLocale(): SupportedLocale;
  t(key: I18nKey, params?: Record<string, string | number>): string;
  onLocaleChange(listener: () => void): () => void;

  getSettings(): EdgeSyncSettings;
  getSyncState(): SyncPersistentState;
  getStatus(): SyncStatusState;
  onStatusChange(listener: (status: SyncStatusState) => void): () => void;
  getDeepLinkState(): DeepLinkPairingState;
  onDeepLinkStateChange(listener: (state: DeepLinkPairingState) => void): () => void;

  /** Connect via pasted HTTPS landing link, obsidian:// deep link, or raw edgesync1: pairing code */
  connectWithPairingInput(rawInput: string): Promise<void>;
  /** Connect via manual serverUrl + username + masterPassword */
  connectWithPassword(serverUrl: string, username: string, masterPassword: string): Promise<void>;
  /** Generate 5-minute pairing QR + HTTPS landing URL on an already-paired device */
  createPairingSession(): Promise<PairingSessionResult>;
  /** Disconnect current account cleanly without deleting any local vault files */
  disconnect(): Promise<void>;
  /** Open settings tab directly */
  openSettings(): void;
  /** Open conflict resolution modal */
  openConflictModal(): void;
  /** Trigger an immediate sync pull/push */
  triggerSyncNow(): Promise<void>;
  /** Silently checks server /api/version against manifest.version; returns notice ONLY if newer version exists */
  checkVersionUpdate(): Promise<VersionUpdateNotice | null>;
  /** Persist updated scope & language settings */
  updateScopeSettings(
    patch: Partial<
      Pick<
        EdgeSyncSettings,
        "syncObsidianConfig" | "maxFileSizeMB" | "customIgnorePaths" | "language"
      >
    >
  ): Promise<void>;

  /** File history API (on-demand from file menu & command palette) */
  getFileHistory(path: string): Promise<HistoryVersionItem[]>;
  fetchHistoryContent(item: HistoryVersionItem): Promise<string | null>;
  readCurrentFileText(path: string): Promise<string | null>;
  restoreHistoryVersion(path: string, item: HistoryVersionItem): Promise<void>;

  /** Conflict resolution helpers */
  resolveConflict(record: ConflictRecord, keepAction: "keep_both" | "delete_conflict_copy"): Promise<void>;
  openFileInWorkspace(path: string): Promise<void>;
}
