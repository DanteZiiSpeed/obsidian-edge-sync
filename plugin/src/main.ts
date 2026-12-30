import { Platform, Plugin, TFile, type Menu, type TAbstractFile } from "obsidian";
import { DEEP_LINK_ACTION, type SupportedLocale } from "@edge-sync/protocol";
import { EdgeSyncApiClient } from "./api-client";
import {
  createDevicePairingSession,
  loginWithMasterPassword,
  PasswordCheckError,
  redeemPairingPayload,
  type AuthSessionCredentials,
} from "./auth";
import { bytesToUtf8, extractDomain, normalizeServerUrl } from "./format";
import { resolveActiveLocale, translate, type I18nKey } from "./i18n";
import { RealtimeClient } from "./realtime";
import { isTextFilePath, SyncEngine } from "./sync-engine";
import {
  createDefaultSettings,
  createDefaultSyncState,
  isPaired,
  type ConflictRecord,
  type EdgeSyncSettings,
  type HistoryVersionItem,
  type PersistedPluginData,
  type SyncPersistentState,
  type SyncStatusState,
} from "./types";
import { ConflictModal } from "./ui/conflict-modal";
import type {
  DeepLinkPairingState,
  PairingSessionResult,
  PluginUIController,
  VersionUpdateNotice,
} from "./ui/controller";
import { FileHistoryModal } from "./ui/history-modal";
import { EdgeSyncSettingTab } from "./ui/settings-tab";
import { StatusIndicator } from "./ui/status-indicator";
import { ObsidianVaultIO } from "./vault-fs";
import { evaluateVersionUpdate } from "./version-check";

const OBSIDIAN_POLL_INTERVAL_MS = 30_000;
const FALLBACK_POLL_INTERVAL_MS = 60_000;

export default class EdgeSyncPlugin extends Plugin implements PluginUIController {
  private syncSettings!: EdgeSyncSettings;
  private syncState!: SyncPersistentState;
  private api!: EdgeSyncApiClient;
  private vaultIO!: ObsidianVaultIO;
  private syncEngine!: SyncEngine;
  private realtime: RealtimeClient | null = null;
  private statusIndicator: StatusIndicator | null = null;
  private settingTab: EdgeSyncSettingTab | null = null;
  private readonly statusListeners = new Set<(status: SyncStatusState) => void>();
  private readonly localeListeners = new Set<() => void>();
  private readonly deepLinkListeners = new Set<(state: DeepLinkPairingState) => void>();
  private deepLinkState: DeepLinkPairingState = { phase: "idle" };
  private deepLinkResetTimer: number | null = null;
  private obsidianPollTimer: number | null = null;
  private fallbackPollTimer: number | null = null;

  get isMobile(): boolean {
    return Platform.isMobile;
  }

  getLocale(): SupportedLocale {
    return resolveActiveLocale(this.syncSettings?.language);
  }

  t(key: I18nKey, params?: Record<string, string | number>): string {
    return translate(this.getLocale(), key, params);
  }

  onLocaleChange(listener: () => void): () => void {
    this.localeListeners.add(listener);
    return () => {
      this.localeListeners.delete(listener);
    };
  }

  async onload(): Promise<void> {
    await this.loadPersistedData();

    this.vaultIO = new ObsidianVaultIO(this.app);
    this.api = new EdgeSyncApiClient({
      serverUrl: this.syncSettings.serverUrl,
      token: this.syncSettings.token,
      deviceId: this.syncSettings.deviceId,
    });

    this.syncEngine = new SyncEngine({
      vaultIO: this.vaultIO,
      api: this.api,
      getSettings: () => this.syncSettings,
      state: this.syncState,
      saveState: () => this.savePersistedData(),
      onStatusChange: (status) => {
        for (const listener of this.statusListeners) {
          listener(status);
        }
      },
      onAuthRevoked: () => {
        this.realtime?.disconnect();
      },
      onBulkTransferChange: (active) => {
        this.realtime?.setBulkTransferActive(active);
      },
      onNetworkActivity: () => {
        this.realtime?.noteExternalNetworkActivity();
      },
    });

    // 1. Single universal SVG status indicator (Desktop status bar / Mobile ribbon top bar)
    const statusHost = Platform.isMobile
      ? this.addRibbonIcon("cloud", "Edge Sync", () => {})
      : this.addStatusBarItem();
    this.statusIndicator = new StatusIndicator(this, statusHost);

    // 2. Restrained 2-section Settings Tab
    this.settingTab = new EdgeSyncSettingTab(this, this);
    this.addSettingTab(this.settingTab);

    // 3. One-click pairing handler: obsidian://edge-sync-pair?...
    // Always navigates deterministically to the Edge Sync settings page with optimistic live feedback.
    this.registerObsidianProtocolHandler(DEEP_LINK_ACTION, (params) => {
      void (async () => {
        this.setDeepLinkState({ phase: "connecting" });
        this.openSettings();
        try {
          const creds = await redeemPairingPayload(
            this.api,
            params,
            this.syncSettings.deviceName,
            this.getLocale()
          );
          await this.applyCredentials(creds);
          const identity = `${creds.username}@${extractDomain(creds.serverUrl)}`;
          this.setDeepLinkState({ phase: "success", identity });
          this.settingTab?.display();
          this.scheduleDeepLinkBannerAutoClear();
        } catch (err) {
          const errMessage =
            err instanceof Error ? err.message : this.t("error.pairingFailedScope");
          this.setDeepLinkState({ phase: "error", message: errMessage });
          if (err instanceof PasswordCheckError) {
            this.emitCustomStatus({
              phase: "password_error",
              title: this.t("panel.passwordError.title"),
              scope: errMessage,
              conflictCount: this.syncState.conflicts.length,
            });
          } else {
            this.emitCustomStatus({
              phase: "error",
              title: this.t("error.pairingFailedTitle"),
              scope: errMessage,
              conflictCount: this.syncState.conflicts.length,
            });
          }
          this.settingTab?.display();
        }
      })();
    });

    // 4. Vault file watchers (anti-ping-pong protected inside SyncEngine)
    this.registerEvent(
      this.app.vault.on("create", (file: TAbstractFile) => {
        if (file instanceof TFile) {
          this.syncEngine.handleVaultEvent("create", file.path);
        }
      })
    );
    this.registerEvent(
      this.app.vault.on("modify", (file: TAbstractFile) => {
        if (file instanceof TFile) {
          this.syncEngine.handleVaultEvent("modify", file.path);
        }
      })
    );
    this.registerEvent(
      this.app.vault.on("delete", (file: TAbstractFile) => {
        if (file instanceof TFile) {
          this.syncEngine.handleVaultEvent("delete", file.path);
        }
      })
    );
    this.registerEvent(
      this.app.vault.on("rename", (file: TAbstractFile, oldPath: string) => {
        if (file instanceof TFile) {
          this.syncEngine.handleVaultRename(oldPath, file.path);
        }
      })
    );

    // 5. On-demand "View sync history": ONLY in file context menu & Command Palette (zero main-UI buttons)
    this.registerEvent(
      this.app.workspace.on("file-menu", (menu: Menu, file: TAbstractFile) => {
        if (!(file instanceof TFile) || !isPaired(this.syncSettings)) return;
        menu.addItem((item) => {
          item
            .setTitle(this.t("history.menuTitle"))
            .setIcon("history")
            .onClick(() => {
              new FileHistoryModal(this, file.path).open();
            });
        });
      })
    );

    this.addCommand({
      id: "view-file-sync-history",
      name: this.t("history.commandName"),
      checkCallback: (checking: boolean) => {
        const activeFile = this.app.workspace.getActiveFile();
        if (!activeFile || !isPaired(this.syncSettings)) return false;
        if (!checking) {
          new FileHistoryModal(this, activeFile.path).open();
        }
        return true;
      },
    });

    // 6. Mobile & Desktop resume listeners: instant silent WS reconnect + incremental sync
    this.registerDomEvent(document, "visibilitychange", () => {
      if (
        document.visibilityState === "visible" &&
        isPaired(this.syncSettings) &&
        !this.syncEngine.isPaused()
      ) {
        this.realtime?.reconnectNow();
        void this.syncEngine.syncNow();
        if (this.syncSettings.syncObsidianConfig) {
          void this.syncEngine.scanObsidianConfigChanges();
        }
      }
    });

    this.registerDomEvent(window, "online", () => {
      if (isPaired(this.syncSettings) && !this.syncEngine.isPaused()) {
        this.realtime?.reconnectNow();
        void (async () => {
          await this.syncEngine.scanLocalChanges();
          await this.syncEngine.syncNow();
        })();
      }
    });

    this.registerDomEvent(window, "offline", () => {
      this.syncEngine.markOffline();
    });

    // 7. Start realtime + initial sync when workspace layout is ready
    this.app.workspace.onLayoutReady(() => {
      if (isPaired(this.syncSettings)) {
        this.startSessionServices();
      }
    });
  }

  onunload(): void {
    if (this.obsidianPollTimer !== null) {
      window.clearInterval(this.obsidianPollTimer);
      this.obsidianPollTimer = null;
    }
    if (this.fallbackPollTimer !== null) {
      window.clearInterval(this.fallbackPollTimer);
      this.fallbackPollTimer = null;
    }
    if (this.deepLinkResetTimer !== null) {
      window.clearTimeout(this.deepLinkResetTimer);
      this.deepLinkResetTimer = null;
    }
    this.realtime?.dispose();
    this.realtime = null;
    this.syncEngine?.dispose();
    this.statusIndicator?.destroy();
    this.statusIndicator = null;
    this.statusListeners.clear();
    this.localeListeners.clear();
    this.deepLinkListeners.clear();
  }

  private async loadPersistedData(): Promise<void> {
    const raw = (await this.loadData()) as Partial<PersistedPluginData> | null;
    const defaults = createDefaultSettings(Platform.isMobile);
    this.syncSettings = {
      ...defaults,
      ...(raw?.settings ?? {}),
      customIgnorePaths: Array.isArray(raw?.settings?.customIgnorePaths)
        ? raw.settings.customIgnorePaths
        : defaults.customIgnorePaths,
      language: raw?.settings?.language ?? defaults.language,
    };

    const defaultState = createDefaultSyncState();
    this.syncState = {
      ...defaultState,
      ...(raw?.syncState ?? {}),
      files: raw?.syncState?.files ?? {},
      baseSnapshots: raw?.syncState?.baseSnapshots ?? {},
      skippedPaths: raw?.syncState?.skippedPaths ?? {},
      conflicts: Array.isArray(raw?.syncState?.conflicts) ? raw.syncState.conflicts : [],
    };
  }

  private async savePersistedData(): Promise<void> {
    const payload: PersistedPluginData = {
      settings: this.syncSettings,
      syncState: this.syncState,
    };
    await this.saveData(payload);
  }

  private startSessionServices(): void {
    this.api.updateConfig({
      serverUrl: this.syncSettings.serverUrl,
      token: this.syncSettings.token,
      deviceId: this.syncSettings.deviceId,
    });
    this.syncEngine.resume();

    if (!this.realtime) {
      this.realtime = new RealtimeClient({
        serverUrl: this.syncSettings.serverUrl,
        token: this.syncSettings.token,
        deviceId: this.syncSettings.deviceId,
        callbacks: {
          onSyncNotify: () => {
            void this.syncEngine.pullOnly();
          },
          onReconnect: () => {
            if (!this.syncEngine.isPaused()) {
              void this.syncEngine.syncNow();
            }
          },
          onQuotaExceeded: (msg) => {
            this.syncState.usedBytes = msg.usedBytes;
            this.syncState.quotaBytes = msg.quotaBytes;
            this.syncEngine.markQuotaExceeded(msg.message);
          },
          onAuthRevoked: (msg) => {
            this.syncEngine.pauseForAuthRevoked(msg.message || this.t("error.authRevoked"));
          },
        },
      });
    } else {
      this.realtime.updateCredentials(
        this.syncSettings.serverUrl,
        this.syncSettings.token,
        this.syncSettings.deviceId
      );
    }

    this.realtime.connect();
    this.startObsidianPollingIfEnabled();
    this.startFallbackPolling();

    void (async () => {
      await this.syncEngine.scanLocalChanges();
      await this.syncEngine.syncNow();
    })();
  }

  private startFallbackPolling(): void {
    if (this.fallbackPollTimer !== null) {
      window.clearInterval(this.fallbackPollTimer);
      this.fallbackPollTimer = null;
    }
    if (!isPaired(this.syncSettings)) {
      return;
    }
    // Lightweight fallback poll ONLY when WebSocket is disconnected (e.g., restricted proxy/firewall)
    this.fallbackPollTimer = window.setInterval(() => {
      if (
        document.visibilityState === "visible" &&
        isPaired(this.syncSettings) &&
        !this.syncEngine.isPaused() &&
        !this.realtime?.isConnected()
      ) {
        this.realtime?.reconnectNow();
        void this.syncEngine.syncNow();
      }
    }, FALLBACK_POLL_INTERVAL_MS);
  }

  private startObsidianPollingIfEnabled(): void {
    if (this.obsidianPollTimer !== null) {
      window.clearInterval(this.obsidianPollTimer);
      this.obsidianPollTimer = null;
    }
    if (!this.syncSettings.syncObsidianConfig || !isPaired(this.syncSettings)) {
      return;
    }
    this.obsidianPollTimer = window.setInterval(() => {
      if (document.visibilityState === "visible" && !this.syncEngine.isPaused()) {
        void this.syncEngine.scanObsidianConfigChanges();
      }
    }, OBSIDIAN_POLL_INTERVAL_MS);
  }

  private async applyCredentials(creds: AuthSessionCredentials): Promise<void> {
    const prevServerUrl = this.syncSettings.serverUrl
      ? normalizeServerUrl(this.syncSettings.serverUrl)
      : "";
    const vaultChanged =
      (Boolean(prevServerUrl) && prevServerUrl !== creds.serverUrl) ||
      (Boolean(this.syncSettings.vaultId) && this.syncSettings.vaultId !== creds.vaultId) ||
      (Boolean(this.syncSettings.vaultKeyB64) && this.syncSettings.vaultKeyB64 !== creds.vaultKeyB64) ||
      (Boolean(this.syncSettings.salt) && this.syncSettings.salt !== creds.salt);

    this.syncSettings.serverUrl = creds.serverUrl;
    this.syncSettings.username = creds.username;
    this.syncSettings.token = creds.token;
    this.syncSettings.deviceId = creds.deviceId;
    this.syncSettings.vaultId = creds.vaultId;
    this.syncSettings.vaultKeyB64 = creds.vaultKeyB64;
    this.syncSettings.salt = creds.salt;
    this.syncSettings.keyCheck = creds.keyCheck;

    if (vaultChanged) {
      // Switching vault / key / recovering from admin reset: reset sync cursor without touching local files
      this.syncEngine.resetCursorForReinit();
    }

    this.syncState.usedBytes = creds.usedBytes;
    this.syncState.quotaBytes = creds.quotaBytes;
    this.syncState.maxFileBytes = creds.maxFileBytes;

    await this.savePersistedData();
    this.startSessionServices();
  }

  private setDeepLinkState(next: DeepLinkPairingState): void {
    if (this.deepLinkResetTimer !== null) {
      window.clearTimeout(this.deepLinkResetTimer);
      this.deepLinkResetTimer = null;
    }
    this.deepLinkState = next;
    for (const listener of this.deepLinkListeners) {
      listener(next);
    }
  }

  private scheduleDeepLinkBannerAutoClear(): void {
    this.deepLinkResetTimer = window.setTimeout(() => {
      this.deepLinkResetTimer = null;
      if (this.deepLinkState.phase === "success") {
        this.setDeepLinkState({ phase: "idle" });
      }
    }, 5500);
  }

  private emitCustomStatus(status: SyncStatusState): void {
    for (const listener of this.statusListeners) {
      listener(status);
    }
  }

  // ---- PluginUIController Implementation ----

  getSettings(): EdgeSyncSettings {
    return this.syncSettings;
  }

  getSyncState(): SyncPersistentState {
    return this.syncState;
  }

  getStatus(): SyncStatusState {
    return this.syncEngine.getStatus();
  }

  onStatusChange(listener: (status: SyncStatusState) => void): () => void {
    this.statusListeners.add(listener);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  getDeepLinkState(): DeepLinkPairingState {
    return this.deepLinkState;
  }

  onDeepLinkStateChange(listener: (state: DeepLinkPairingState) => void): () => void {
    this.deepLinkListeners.add(listener);
    return () => {
      this.deepLinkListeners.delete(listener);
    };
  }

  async connectWithPairingInput(rawInput: string): Promise<void> {
    const creds = await redeemPairingPayload(
      this.api,
      rawInput,
      this.syncSettings.deviceName,
      this.getLocale()
    );
    await this.applyCredentials(creds);
  }

  async connectWithPassword(
    serverUrl: string,
    username: string,
    masterPassword: string
  ): Promise<void> {
    const creds = await loginWithMasterPassword(
      this.api,
      serverUrl,
      username,
      masterPassword,
      this.syncSettings.deviceName,
      this.getLocale()
    );
    await this.applyCredentials(creds);
  }

  async createPairingSession(): Promise<PairingSessionResult> {
    return createDevicePairingSession(this.api, this.syncSettings);
  }

  async disconnect(): Promise<void> {
    if (this.obsidianPollTimer !== null) {
      window.clearInterval(this.obsidianPollTimer);
      this.obsidianPollTimer = null;
    }
    if (this.fallbackPollTimer !== null) {
      window.clearInterval(this.fallbackPollTimer);
      this.fallbackPollTimer = null;
    }
    this.realtime?.disconnect();
    this.syncEngine.clearTimers();
    if (this.syncSettings.serverUrl.trim() && this.syncSettings.token.trim()) {
      await this.api.logout().catch(() => undefined);
    }
    this.syncSettings.token = "";
    this.syncSettings.vaultKeyB64 = "";
    this.syncSettings.keyCheck = "";
    this.api.updateConfig({ token: "" });
    await this.savePersistedData();
    this.syncEngine.resume();
  }

  openSettings(): void {
    const setting = (this.app as unknown as {
      setting?: { open: () => void; openTabById: (id: string) => void };
    }).setting;
    if (setting) {
      setting.open();
      setting.openTabById(this.manifest.id);
    }
  }

  openConflictModal(): void {
    new ConflictModal(this).open();
  }

  async triggerSyncNow(): Promise<void> {
    if (!isPaired(this.syncSettings)) return;
    if (this.syncEngine.isPaused()) {
      this.syncEngine.resume();
      this.realtime?.updateCredentials(
        this.syncSettings.serverUrl,
        this.syncSettings.token,
        this.syncSettings.deviceId
      );
    }
    this.realtime?.reconnectNow();
    await this.syncEngine.scanLocalChanges();
    await this.syncEngine.syncNow();
  }

  async checkVersionUpdate(): Promise<VersionUpdateNotice | null> {
    if (!this.syncSettings.serverUrl.trim()) return null;
    try {
      const info = await this.api.getVersionInfo();
      return evaluateVersionUpdate(this.manifest.version, info);
    } catch {
      return null;
    }
  }

  async updateScopeSettings(
    patch: Partial<
      Pick<
        EdgeSyncSettings,
        "syncObsidianConfig" | "maxFileSizeMB" | "customIgnorePaths" | "language"
      >
    >
  ): Promise<void> {
    const languageChanged =
      patch.language !== undefined && patch.language !== this.syncSettings.language;
    Object.assign(this.syncSettings, patch);
    await this.savePersistedData();
    if (languageChanged) {
      for (const listener of this.localeListeners) {
        listener();
      }
    }
    this.startObsidianPollingIfEnabled();
    if (patch.syncObsidianConfig && isPaired(this.syncSettings)) {
      await this.syncEngine.scanObsidianConfigChanges();
    }
  }

  async getFileHistory(path: string): Promise<HistoryVersionItem[]> {
    return this.syncEngine.getFileHistory(path);
  }

  async fetchHistoryContent(item: HistoryVersionItem): Promise<string | null> {
    return this.syncEngine.fetchHistoryContent(item);
  }

  async readCurrentFileText(path: string): Promise<string | null> {
    if (!isTextFilePath(path)) return null;
    if (!(await this.vaultIO.exists(path))) return null;
    const bytes = await this.vaultIO.readBinary(path);
    return bytesToUtf8(bytes);
  }

  async restoreHistoryVersion(path: string, item: HistoryVersionItem): Promise<void> {
    await this.syncEngine.restoreHistoryVersion(path, item);
  }

  async resolveConflict(
    record: ConflictRecord,
    keepAction: "keep_both" | "delete_conflict_copy"
  ): Promise<void> {
    await this.syncEngine.resolveConflictRecord(record.conflictPath, keepAction);
  }

  async openFileInWorkspace(path: string): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(path);
    if (file instanceof TFile) {
      await this.app.workspace.getLeaf(true).openFile(file);
    }
  }
}
