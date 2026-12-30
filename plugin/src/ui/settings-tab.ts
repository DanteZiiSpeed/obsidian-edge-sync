import { PluginSettingTab, Setting } from "obsidian";
import type { Plugin } from "obsidian";
import {
  MAX_SINGLE_FILE_MB,
  MOBILE_SOFT_WARN_FILE_MB,
  SUPPORTED_LOCALES,
} from "@edge-sync/protocol";
import { extractDomain, formatBytes, formatShortTime } from "../format";
import {
  isLanguageSetting,
  LANGUAGE_LABELS,
} from "../i18n";
import { isPaired, type SyncStatusState } from "../types";
import type {
  DeepLinkPairingState,
  PluginUIController,
  VersionUpdateNotice,
} from "./controller";
import { DisconnectConfirmModal } from "./disconnect-modal";
import { ManualLoginModal, PairingQrModal } from "./pairing-modal";

/**
 * Restrained 2-section Settings Tab (v0.3.0 Desktop + Mobile polished):
 * 1. Top Connection & Live Status Card
 * 2. Bottom default-collapsed <details> "同步范围" with live right-aligned policy micro-summary
 */
export class EdgeSyncSettingTab extends PluginSettingTab {
  private readonly controller: PluginUIController;
  private unsubscribeStatus: (() => void) | null = null;
  private unsubscribeDeepLink: (() => void) | null = null;
  private versionCheckSeq = 0;

  constructor(plugin: Plugin, controller: PluginUIController) {
    super(plugin.app, plugin);
    this.controller = controller;
  }

  display(): void {
    this.cleanupSubscriptions();
    const { containerEl } = this;
    containerEl.empty();
    containerEl.addClass("edge-sync-settings");

    this.renderConnectionCard(containerEl);
    this.renderSyncScopeSection(containerEl);
  }

  hide(): void {
    this.cleanupSubscriptions();
  }

  private cleanupSubscriptions(): void {
    this.unsubscribeStatus?.();
    this.unsubscribeStatus = null;
    this.unsubscribeDeepLink?.();
    this.unsubscribeDeepLink = null;
    this.versionCheckSeq++;
  }

  private countTrackedFiles(): number {
    const files = this.controller.getSyncState().files;
    let count = 0;
    for (const rec of Object.values(files)) {
      if (!rec.deleted) count++;
    }
    return count;
  }

  private formatLiveStatus(status: SyncStatusState): { dotClass: string; text: string } {
    const fileCount = this.countTrackedFiles();
    switch (status.phase) {
      case "syncing": {
        const p = status.progress;
        if (p && p.isLargeTransfer && p.totalBytes && p.totalBytes > 0) {
          const file = p.currentFile ? p.currentFile.slice(p.currentFile.lastIndexOf("/") + 1) : "…";
          const stage =
            p.stage === "preparing"
              ? this.controller.t("panel.syncing.stagePreparing", { file })
              : p.stage === "downloading" || p.direction === "download"
                ? this.controller.t("panel.syncing.stageDownloading", { file })
                : this.controller.t("panel.syncing.stageUploading", { file });
          const pct = Math.max(
            0,
            Math.min(100, Math.round(((p.transferredBytes ?? 0) / p.totalBytes) * 100))
          );
          const speedText =
            p.bytesPerSecond && p.bytesPerSecond > 0
              ? this.controller.t("panel.syncing.speed", { speed: formatBytes(p.bytesPerSecond) })
              : "";
          return {
            dotClass: "is-syncing",
            text:
              this.controller.t("settings.statusSyncingLarge", {
                stage,
                percent: pct,
                transferred: formatBytes(p.transferredBytes ?? 0),
                total: formatBytes(p.totalBytes),
              }) + speedText,
          };
        }
        return {
          dotClass: "is-syncing",
          text:
            p && p.totalChunks > 0
              ? this.controller.t("settings.statusSyncingChunks", {
                  completed: p.completedChunks,
                  total: p.totalChunks,
                })
              : this.controller.t("settings.statusSyncingCheck"),
        };
      }
      case "offline":
        return {
          dotClass: "is-warn",
          text: this.controller.t("settings.statusOffline"),
        };
      case "conflict":
        return {
          dotClass: "is-warn",
          text: this.controller.t("settings.statusConflict", { count: status.conflictCount }),
        };
      case "quota_exceeded":
        return {
          dotClass: "is-error",
          text: this.controller.t("settings.statusQuota"),
        };
      case "auth_revoked":
      case "password_error":
        return {
          dotClass: "is-error",
          text: this.controller.t("settings.statusPaused"),
        };
      case "error":
        return {
          dotClass: "is-error",
          text: this.controller.t("settings.statusError"),
        };
      case "idle":
      default:
        return {
          dotClass: "is-live",
          text: status.lastSyncedAt
            ? this.controller.t("settings.statusLiveSynced", {
                count: fileCount,
                time: formatShortTime(status.lastSyncedAt),
              })
            : this.controller.t("settings.statusConnectedCount", { count: fileCount }),
        };
    }
  }

  private renderDeepLinkBanner(card: HTMLElement): void {
    const banner = card.createDiv({
      cls: "edge-sync-deeplink-banner edge-sync-hidden",
    });

    const applyState = (dl: DeepLinkPairingState) => {
      banner.className = "edge-sync-deeplink-banner";
      if (dl.phase === "idle") {
        banner.addClass("edge-sync-hidden");
        banner.textContent = "";
        return;
      }
      if (dl.phase === "connecting") {
        banner.addClass("is-connecting");
        banner.textContent = this.controller.t("settings.deepLinkConnecting");
        return;
      }
      if (dl.phase === "success") {
        banner.addClass("is-success");
        banner.textContent = this.controller.t("settings.deepLinkSuccess", {
          identity: dl.identity,
        });
        return;
      }
      banner.addClass("is-error");
      banner.textContent = dl.message;
    };

    applyState(this.controller.getDeepLinkState());
    this.unsubscribeDeepLink = this.controller.onDeepLinkStateChange(applyState);
  }

  private renderConnectionCard(parent: HTMLElement): void {
    const settings = this.controller.getSettings();
    const state = this.controller.getSyncState();
    const card = parent.createDiv({ cls: "edge-sync-card" });

    this.renderDeepLinkBanner(card);

    if (!isPaired(settings)) {
      // Spacious vertical unpaired layout (zero squeeze on mobile, native Obsidian Setting heading)
      new Setting(card)
        .setName(this.controller.t("settings.connectTitle"))
        .setDesc(this.controller.t("settings.connectDesc"))
        .setHeading();

      const input = card.createEl("input", {
        cls: "edge-sync-input edge-sync-pair-input",
        type: "text",
        placeholder: this.controller.t("settings.pairPlaceholder"),
      });

      const errorEl = card.createEl("p", {
        cls: "edge-sync-error-inline edge-sync-tabular edge-sync-hidden",
      });

      const connectBtn = card.createEl("button", {
        cls: "mod-cta edge-sync-full-btn",
        type: "button",
        text: this.controller.t("settings.connect"),
      });

      const doConnect = async () => {
        const raw = input.value.trim();
        if (!raw) {
          errorEl.textContent = this.controller.t("settings.emptyPairError");
          errorEl.removeClass("edge-sync-hidden");
          return;
        }
        errorEl.addClass("edge-sync-hidden");
        connectBtn.disabled = true;
        connectBtn.textContent = this.controller.t("settings.connecting");
        try {
          await this.controller.connectWithPairingInput(raw);
          this.display();
        } catch (err) {
          errorEl.textContent =
            err instanceof Error ? err.message : this.controller.t("settings.pairFailed");
          errorEl.removeClass("edge-sync-hidden");
          connectBtn.disabled = false;
          connectBtn.textContent = this.controller.t("settings.connect");
        }
      };

      connectBtn.addEventListener("click", () => {
        void doConnect();
      });
      input.addEventListener("keydown", (ev: KeyboardEvent) => {
        if (ev.key === "Enter") {
          ev.preventDefault();
          void doConnect();
        }
      });

      card.createEl("hr", { cls: "edge-sync-divider" });

      const manualBtn = card.createEl("button", {
        cls: "edge-sync-full-btn",
        type: "button",
        text: this.controller.t("settings.manualLoginBtn"),
      });
      manualBtn.addEventListener("click", () => {
        new ManualLoginModal(this.controller, () => this.display()).open();
      });
      return;
    }

    // ---- Paired state card ----
    const header = card.createDiv({ cls: "edge-sync-card-header" });
    header.createDiv({
      cls: "edge-sync-identity",
      text: `${settings.username}@${extractDomain(settings.serverUrl)}`,
    });

    const disconnectBtn = header.createEl("button", {
      cls: "edge-sync-ghost-danger",
      type: "button",
      text: this.controller.t("settings.disconnect"),
    });
    disconnectBtn.addEventListener("click", () => {
      new DisconnectConfirmModal(this.controller, () => this.display()).open();
    });

    // Real-time sync status strip (reassurance core, live-updated via onStatusChange)
    const statusStrip = card.createDiv({ cls: "edge-sync-status-strip edge-sync-tabular" });
    const statusDot = statusStrip.createSpan({ cls: "edge-sync-status-dot" });
    const statusText = statusStrip.createSpan({ cls: "edge-sync-status-text" });

    // Live large-file transfer progress slot (0 height / hidden unless large transfer active)
    const transferSlot = card.createDiv({ cls: "edge-sync-transfer-wrap edge-sync-hidden" });
    const transferTrack = transferSlot.createDiv({ cls: "edge-sync-transfer-track" });
    const transferFill = transferTrack.createDiv({ cls: "edge-sync-transfer-fill" });
    const transferHint = transferSlot.createDiv({ cls: "edge-sync-transfer-hint" });

    // Gentle on-demand update bar slot (0 height / hidden unless newer version exists)
    const updateSlot = card.createDiv({ cls: "edge-sync-update-slot edge-sync-hidden" });

    // Real tabular-nums storage bar
    const quotaWrap = card.createDiv({ cls: "edge-sync-quota-wrap" });
    const quotaRow = quotaWrap.createDiv({ cls: "edge-sync-quota-row edge-sync-tabular" });
    quotaRow.createSpan({ text: this.controller.t("settings.cloudStorage") });
    const quotaValEl = quotaRow.createSpan();
    const track = quotaWrap.createDiv({ cls: "edge-sync-quota-track" });
    const fillEl = track.createDiv({ cls: "edge-sync-quota-fill" });

    const renderQuota = () => {
      const latestState = this.controller.getSyncState();
      const used = Math.max(0, latestState.usedBytes);
      const quota = Math.max(1, latestState.quotaBytes);
      const ratio = Math.min(1, used / quota);
      quotaValEl.textContent = `${formatBytes(used)} / ${formatBytes(quota)}`;
      fillEl.className =
        "edge-sync-quota-fill" +
        (ratio >= 0.95 ? " is-full" : ratio >= 0.8 ? " is-warn" : "");
      fillEl.setCssProps({ "--edge-sync-quota-width": `${(ratio * 100).toFixed(1)}%` });
    };
    renderQuota();

    // Conflict entry shown ONLY when conflicts exist
    if (state.conflicts.length > 0) {
      const banner = card.createDiv({ cls: "edge-sync-conflict-banner" });
      banner.createSpan({
        cls: "edge-sync-tabular",
        text: this.controller.t("settings.conflictBanner", { count: state.conflicts.length }),
      });
      const resolveBtn = banner.createEl("button", {
        type: "button",
        text: this.controller.t("settings.resolveConflicts"),
      });
      resolveBtn.addEventListener("click", () => {
        this.controller.openConflictModal();
      });
    }

    // Bottom side-by-side Primary / Secondary action bar (50/50 equal width on mobile)
    const actions = card.createDiv({ cls: "edge-sync-card-actions" });

    const syncNowBtn = actions.createEl("button", {
      cls: "edge-sync-action-btn",
      type: "button",
      text: this.controller.t("settings.syncNow"),
    });
    syncNowBtn.addEventListener("click", () => {
      void this.controller.triggerSyncNow();
    });

    const pairNewBtn = actions.createEl("button", {
      cls: "mod-cta edge-sync-action-btn",
      type: "button",
      text: this.controller.t("settings.pairNewDevice"),
    });
    pairNewBtn.addEventListener("click", () => {
      new PairingQrModal(this.controller).open();
    });

    // Bind live status updates cleanly
    const applyLiveStatus = (status: SyncStatusState) => {
      const info = this.formatLiveStatus(status);
      statusDot.className = `edge-sync-status-dot ${info.dotClass}`;
      statusText.textContent = info.text;

      const p = status.progress;
      if (status.phase === "syncing" && p && p.isLargeTransfer && p.totalChunks > 0) {
        const pct =
          p.totalBytes && p.totalBytes > 0
            ? Math.max(0, Math.min(100, Math.round(((p.transferredBytes ?? 0) / p.totalBytes) * 100)))
            : Math.max(0, Math.min(100, Math.round((p.completedChunks / p.totalChunks) * 100)));
        transferSlot.removeClass("edge-sync-hidden");
        transferFill.setCssProps({ "--edge-sync-transfer-width": `${pct}%` });
        transferHint.textContent = this.controller.t("panel.syncing.resumableHint");
      } else {
        transferSlot.addClass("edge-sync-hidden");
      }

      const isSyncing = status.phase === "syncing";
      syncNowBtn.disabled = isSyncing;
      syncNowBtn.textContent = isSyncing
        ? this.controller.t("settings.syncingNow")
        : this.controller.t("settings.syncNow");

      renderQuota();
    };
    applyLiveStatus(this.controller.getStatus());
    this.unsubscribeStatus = this.controller.onStatusChange(applyLiveStatus);

    // Silent background version check (read-only, renders ONLY when newer version exists)
    const checkSeq = ++this.versionCheckSeq;
    void this.controller.checkVersionUpdate().then((notice: VersionUpdateNotice | null) => {
      if (checkSeq !== this.versionCheckSeq || !notice) return;
      updateSlot.empty();
      updateSlot.removeClass("edge-sync-hidden");
      updateSlot.createSpan({
        cls: "edge-sync-tabular",
        text: this.controller.t("settings.updateAvailable", { version: notice.latestVersion }),
      });
      const releaseLink = updateSlot.createEl("a", {
        cls: "edge-sync-update-link",
        text: this.controller.t("settings.viewRelease"),
        href: notice.releaseUrl,
      });
      releaseLink.setAttribute("target", "_blank");
      releaseLink.setAttribute("rel", "noopener noreferrer");
    });
  }

  private formatScopeMicroSummary(): string {
    const settings = this.controller.getSettings();
    const key = settings.syncObsidianConfig
      ? "settings.scopeBadgeWithConfig"
      : "settings.scopeBadgeNotesOnly";
    return this.controller.t(key, { maxMB: settings.maxFileSizeMB });
  }

  private renderSyncScopeSection(parent: HTMLElement): void {
    const settings = this.controller.getSettings();
    const details = parent.createEl("details", { cls: "edge-sync-scope-details" });
    // Collapsed by default (do not set open attribute)
    const summary = details.createEl("summary", { cls: "edge-sync-scope-summary" });
    summary.createSpan({
      cls: "edge-sync-scope-title",
      text: this.controller.t("settings.scopeSummary"),
    });
    const summaryRight = summary.createSpan({ cls: "edge-sync-scope-right" });
    const microBadge = summaryRight.createSpan({
      cls: "edge-sync-scope-badge edge-sync-tabular",
      text: this.formatScopeMicroSummary(),
    });
    summaryRight.createSpan({ cls: "edge-sync-scope-chevron", text: "▸" });

    const refreshMicroBadge = () => {
      microBadge.textContent = this.formatScopeMicroSummary();
    };

    const body = details.createDiv({ cls: "edge-sync-scope-body" });

    // Item 1: .obsidian config single toggle with honest subtitle
    new Setting(body)
      .setName(this.controller.t("settings.syncObsidianName"))
      .setDesc(this.controller.t("settings.syncObsidianDesc"))
      .addToggle((toggle) => {
        toggle.setValue(settings.syncObsidianConfig).onChange((value) => {
          void (async () => {
            await this.controller.updateScopeSettings({ syncObsidianConfig: value });
            refreshMicroBadge();
          })();
        });
      });

    // Item 2: Large attachment skip threshold (MB, up to 200 MB with soft mobile >50 MB warning)
    const defaultMB = this.controller.isMobile ? 5 : 20;
    let mobileWarnEl: HTMLElement | null = null;
    const refreshMobileWarn = (sizeMB: number) => {
      if (!mobileWarnEl) return;
      if (this.controller.isMobile && sizeMB > MOBILE_SOFT_WARN_FILE_MB) {
        mobileWarnEl.removeClass("edge-sync-hidden");
      } else {
        mobileWarnEl.addClass("edge-sync-hidden");
      }
    };

    new Setting(body)
      .setName(this.controller.t("settings.maxFileSizeName"))
      .setDesc(this.controller.t("settings.maxFileSizeDesc", { defaultMB }))
      .addText((text) => {
        text.inputEl.type = "number";
        text.inputEl.min = "1";
        text.inputEl.max = String(MAX_SINGLE_FILE_MB);
        text.inputEl.addClass("edge-sync-tabular");
        text.setValue(String(settings.maxFileSizeMB)).onChange((raw) => {
          const parsed = Number.parseInt(raw, 10);
          if (Number.isFinite(parsed) && parsed >= 1 && parsed <= MAX_SINGLE_FILE_MB) {
            void (async () => {
              await this.controller.updateScopeSettings({ maxFileSizeMB: parsed });
              refreshMicroBadge();
              refreshMobileWarn(parsed);
            })();
          }
        });
      });

    mobileWarnEl = body.createEl("p", {
      cls: "edge-sync-warn-inline edge-sync-tabular edge-sync-hidden",
      text: this.controller.t("settings.maxFileSizeMobileWarn", {
        warnMB: MOBILE_SOFT_WARN_FILE_MB,
      }),
    });
    refreshMobileWarn(settings.maxFileSizeMB);

    // Item 3: Custom ignore paths
    new Setting(body)
      .setName(this.controller.t("settings.customIgnoreName"))
      .setDesc(this.controller.t("settings.customIgnoreDesc"))
      .addTextArea((area) => {
        area.inputEl.addClass("edge-sync-ignore-textarea");
        area.setPlaceholder("Private/\nDrafts/*.tmp");
        area.setValue(settings.customIgnorePaths.join("\n"));
        area.onChange((raw) => {
          const lines = raw
            .split(/\r?\n/)
            .map((line) => line.trim())
            .filter(Boolean);
          void this.controller.updateScopeSettings({ customIgnorePaths: lines });
        });
      });

    // Bottom minimal interface language selector inside folded details
    new Setting(body)
      .setName(this.controller.t("settings.languageName"))
      .setDesc(this.controller.t("settings.languageDesc"))
      .addDropdown((dropdown) => {
        dropdown.addOption("auto", this.controller.t("settings.languageAuto"));
        for (const loc of SUPPORTED_LOCALES) {
          dropdown.addOption(loc, LANGUAGE_LABELS[loc]);
        }
        dropdown.setValue(settings.language || "auto").onChange((val) => {
          if (!isLanguageSetting(val)) return;
          void (async () => {
            await this.controller.updateScopeSettings({ language: val });
            this.display();
          })();
        });
      });
  }
}
