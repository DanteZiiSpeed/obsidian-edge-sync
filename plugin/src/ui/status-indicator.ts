import { Modal } from "obsidian";
import { formatBytes } from "../format";
import type { RealTransferProgress, SyncStatusState } from "../types";
import type { PluginUIController } from "./controller";
import { createStatusIconEl } from "./icons";

function extractBasename(path?: string): string {
  if (!path) return "";
  const idx = path.lastIndexOf("/");
  return idx >= 0 ? path.slice(idx + 1) : path;
}

function computeProgressPercent(progress: RealTransferProgress): number {
  if (progress.totalBytes && progress.totalBytes > 0 && progress.transferredBytes !== undefined) {
    return Math.max(0, Math.min(100, Math.round((progress.transferredBytes / progress.totalBytes) * 100)));
  }
  if (progress.totalChunks > 0) {
    return Math.max(0, Math.min(100, Math.round((progress.completedChunks / progress.totalChunks) * 100)));
  }
  return 0;
}

function shouldExpandCompactStatus(status: SyncStatusState): boolean {
  if (status.phase !== "syncing" || !status.progress) return false;
  if (status.progress.isLargeTransfer) return true;
  if (status.progress.startedAt && Date.now() - status.progress.startedAt >= 1500) {
    return true;
  }
  return false;
}

function formatStageLabel(progress: RealTransferProgress, controller: PluginUIController): string {
  const file = extractBasename(progress.currentFile) || "…";
  if (progress.stage === "preparing") {
    return controller.t("panel.syncing.stagePreparing", { file });
  }
  if (progress.stage === "downloading" || progress.direction === "download") {
    return controller.t("panel.syncing.stageDownloading", { file });
  }
  return controller.t("panel.syncing.stageUploading", { file });
}

function formatCompactStatusLabel(progress: RealTransferProgress): string {
  const arrow = progress.direction === "download" ? "↓" : "↑";
  if (progress.stage === "preparing") {
    return progress.totalFiles > 1
      ? `${arrow} … · ${progress.completedFiles}/${progress.totalFiles}`
      : `${arrow} …`;
  }
  const pct = computeProgressPercent(progress);
  return progress.totalFiles > 1
    ? `${arrow} ${pct}% · ${progress.completedFiles}/${progress.totalFiles}`
    : `${arrow} ${pct}%`;
}

function buildTooltip(status: SyncStatusState, controller: PluginUIController): string {
  switch (status.phase) {
    case "unpaired":
      return controller.t("status.tip.unpaired");
    case "idle":
      return controller.t("status.tip.idle");
    case "syncing":
      if (status.progress && status.progress.isLargeTransfer) {
        const stage = formatStageLabel(status.progress, controller);
        const pct = computeProgressPercent(status.progress);
        const bytesPart =
          status.progress.totalBytes && status.progress.totalBytes > 0
            ? ` (${formatBytes(status.progress.transferredBytes ?? 0)} / ${formatBytes(status.progress.totalBytes)})`
            : "";
        const speedPart =
          status.progress.bytesPerSecond && status.progress.bytesPerSecond > 0
            ? controller.t("panel.syncing.speed", {
                speed: formatBytes(status.progress.bytesPerSecond),
              })
            : "";
        return `${stage} · ${pct}%${bytesPart}${speedPart}`;
      }
      if (status.progress && status.progress.totalChunks > 0) {
        return controller.t("status.tip.syncingChunks", {
          completed: status.progress.completedChunks,
          total: status.progress.totalChunks,
        });
      }
      return controller.t("status.tip.syncing");
    case "offline":
      return controller.t("status.tip.offline");
    case "conflict":
      return controller.t("status.tip.conflict", { count: status.conflictCount });
    case "quota_exceeded":
      return controller.t("status.tip.quotaExceeded");
    case "auth_revoked":
      return controller.t("status.tip.authRevoked");
    case "password_error":
      return controller.t("status.tip.passwordError");
    case "error":
      return status.title || controller.t("status.tip.error");
  }
}

interface PanelCopy {
  title: string;
  scope: string;
  primaryLabel: string;
  primaryAction: () => void;
}

function getPanelCopy(status: SyncStatusState, controller: PluginUIController, close: () => void): PanelCopy {
  switch (status.phase) {
    case "unpaired":
      return {
        title: controller.t("panel.unpaired.title"),
        scope: controller.t("panel.unpaired.scope"),
        primaryLabel: controller.t("panel.unpaired.action"),
        primaryAction: () => {
          close();
          controller.openSettings();
        },
      };
    case "offline":
      return {
        title: controller.t("panel.offline.title"),
        scope: controller.t("panel.offline.scope"),
        primaryLabel: controller.t("panel.offline.action"),
        primaryAction: () => {
          close();
          void controller.triggerSyncNow();
        },
      };
    case "conflict":
      return {
        title: controller.t("panel.conflict.title", { count: status.conflictCount }),
        scope: controller.t("panel.conflict.scope"),
        primaryLabel: controller.t("panel.conflict.action"),
        primaryAction: () => {
          close();
          controller.openConflictModal();
        },
      };
    case "quota_exceeded":
      return {
        title: controller.t("panel.quota.title"),
        scope: status.scope || controller.t("panel.quota.scope"),
        primaryLabel: controller.t("panel.quota.action"),
        primaryAction: () => {
          close();
          controller.openSettings();
        },
      };
    case "auth_revoked":
      return {
        title: controller.t("panel.authRevoked.title"),
        scope: status.scope || controller.t("panel.authRevoked.scope"),
        primaryLabel: controller.t("panel.authRevoked.action"),
        primaryAction: () => {
          close();
          controller.openSettings();
        },
      };
    case "password_error":
      return {
        title: controller.t("panel.passwordError.title"),
        scope: status.scope || controller.t("panel.passwordError.scope"),
        primaryLabel: controller.t("panel.passwordError.action"),
        primaryAction: () => {
          close();
          controller.openSettings();
        },
      };
    case "error":
      return {
        title: status.title || controller.t("panel.error.title"),
        scope: status.scope || controller.t("panel.error.scope"),
        primaryLabel: controller.t("panel.error.action"),
        primaryAction: () => {
          close();
          void controller.triggerSyncNow();
        },
      };
    case "syncing":
      return {
        title: controller.t("panel.syncing.title"),
        scope:
          status.progress && status.progress.currentFile && status.progress.isLargeTransfer
            ? formatStageLabel(status.progress, controller)
            : status.progress && status.progress.totalChunks > 0
              ? controller.t("panel.syncing.scopeChunks", {
                  completedChunks: status.progress.completedChunks,
                  totalChunks: status.progress.totalChunks,
                  completedFiles: status.progress.completedFiles,
                  totalFiles: status.progress.totalFiles,
                })
              : controller.t("panel.syncing.scopeIdle"),
        primaryLabel: controller.t("panel.syncing.action"),
        primaryAction: () => {
          close();
          controller.openSettings();
        },
      };
    case "idle":
    default:
      return {
        title: controller.t("panel.idle.title"),
        scope: controller.t("panel.idle.scope"),
        primaryLabel: controller.t("panel.idle.action"),
        primaryAction: () => {
          close();
          controller.openSettings();
        },
      };
  }
}

/**
 * Minimalist status panel strictly following:
 * Universal Icon > Short Title > Impact Scope Subtitle > Real Transfer Detail > Single Primary Action Button.
 */
export class StatusPanelModal extends Modal {
  private readonly controller: PluginUIController;
  private unsubscribeStatus: (() => void) | null = null;
  private unsubscribeLocale: (() => void) | null = null;

  constructor(controller: PluginUIController) {
    super(controller.app);
    this.controller = controller;
  }

  onOpen(): void {
    this.render(this.controller.getStatus());
    this.unsubscribeStatus = this.controller.onStatusChange((status) => {
      this.render(status);
    });
    this.unsubscribeLocale = this.controller.onLocaleChange(() => {
      this.render(this.controller.getStatus());
    });
  }

  onClose(): void {
    this.unsubscribeStatus?.();
    this.unsubscribeStatus = null;
    this.unsubscribeLocale?.();
    this.unsubscribeLocale = null;
    this.contentEl.empty();
  }

  private render(status: SyncStatusState): void {
    const { contentEl } = this;
    contentEl.empty();

    const wrap = contentEl.createDiv({ cls: "edge-sync-panel-modal" });

    // 1. Universal Icon (safe DOM SVG, zero innerHTML)
    const iconEl = wrap.createDiv({ cls: "edge-sync-panel-icon" });
    iconEl.appendChild(createStatusIconEl(status.phase, 32));

    const copy = getPanelCopy(status, this.controller, () => this.close());

    // 2. Short Title
    wrap.createEl("h3", { cls: "edge-sync-panel-title", text: copy.title });

    // 3. Subtitle (Impact scope / active stage)
    wrap.createEl("p", { cls: "edge-sync-panel-scope", text: copy.scope });

    // Real transfer progress (ONLY shown when genuine chunk/file transfer is active)
    if (status.phase === "syncing" && status.progress && status.progress.totalChunks > 0) {
      const p = status.progress;
      const pct = computeProgressPercent(p);
      const transferBox = wrap.createDiv({ cls: "edge-sync-transfer-wrap" });

      const track = transferBox.createDiv({ cls: "edge-sync-transfer-track" });
      const fill = track.createDiv({ cls: "edge-sync-transfer-fill" });
      fill.setCssProps({ "--edge-sync-transfer-width": `${pct}%` });

      const hasBytes = p.totalBytes !== undefined && p.totalBytes > 0;
      const speedText =
        p.bytesPerSecond && p.bytesPerSecond > 0
          ? this.controller.t("panel.syncing.speed", { speed: formatBytes(p.bytesPerSecond) })
          : "";
      const summaryText = hasBytes
        ? this.controller.t("panel.syncing.bytesProgress", {
            transferred: formatBytes(p.transferredBytes ?? 0),
            total: formatBytes(p.totalBytes!),
            completedFiles: p.completedFiles,
            totalFiles: p.totalFiles,
          }) + speedText
        : this.controller.t("panel.syncing.progress", {
            completedChunks: p.completedChunks,
            totalChunks: p.totalChunks,
            completedFiles: p.completedFiles,
            totalFiles: p.totalFiles,
          });

      transferBox.createDiv({
        cls: "edge-sync-panel-progress edge-sync-tabular",
        text: summaryText,
      });

      if (p.isLargeTransfer) {
        transferBox.createDiv({
          cls: "edge-sync-transfer-hint",
          text: this.controller.t("panel.syncing.resumableHint"),
        });
      }
    }

    // 4. Single Primary Action Button
    const actions = wrap.createDiv({ cls: "edge-sync-panel-actions" });
    const primaryBtn = actions.createEl("button", {
      cls: "mod-cta",
      text: copy.primaryLabel,
    });
    primaryBtn.addEventListener("click", copy.primaryAction);
  }
}

/**
 * Single universal SVG status indicator for Desktop status bar and Mobile top/ribbon bar.
 * Silent low-contrast monochrome when idle; reveals compact real-time percentage only
 * during large or sustained transfers (zero toast popups).
 */
export class StatusIndicator {
  private readonly controller: PluginUIController;
  private readonly element: HTMLElement;
  private unsubscribeStatus: (() => void) | null = null;
  private unsubscribeLocale: (() => void) | null = null;

  constructor(controller: PluginUIController, hostEl: HTMLElement) {
    this.controller = controller;
    this.element = hostEl;
    this.element.addClass("edge-sync-status-btn");
    this.element.setAttribute("role", "button");
    this.element.setAttribute("tabindex", "0");

    const openPanel = () => {
      new StatusPanelModal(this.controller).open();
    };
    this.element.addEventListener("click", openPanel);
    this.element.addEventListener("keydown", (ev: KeyboardEvent) => {
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        openPanel();
      }
    });

    this.render(this.controller.getStatus());
    this.unsubscribeStatus = this.controller.onStatusChange((status) => this.render(status));
    this.unsubscribeLocale = this.controller.onLocaleChange(() =>
      this.render(this.controller.getStatus())
    );
  }

  private render(status: SyncStatusState): void {
    this.element.empty();
    this.element.appendChild(createStatusIconEl(status.phase, 16));
    const expandLive = !this.controller.isMobile && shouldExpandCompactStatus(status);
    this.element.toggleClass("is-expanded", expandLive);
    if (expandLive && status.progress) {
      this.element.createSpan({
        cls: "edge-sync-status-live edge-sync-tabular",
        text: formatCompactStatusLabel(status.progress),
      });
    }
    const tip = buildTooltip(status, this.controller);
    this.element.setAttribute("aria-label", tip);
    this.element.setAttribute("title", tip);
  }

  destroy(): void {
    this.unsubscribeStatus?.();
    this.unsubscribeStatus = null;
    this.unsubscribeLocale?.();
    this.unsubscribeLocale = null;
  }
}
