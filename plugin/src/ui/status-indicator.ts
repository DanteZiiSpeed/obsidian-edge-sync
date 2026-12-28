import { Modal } from "obsidian";
import type { SyncStatusState } from "../types";
import type { PluginUIController } from "./controller";
import { getLargePanelIconSvg, getStatusIconSvg } from "./icons";

function buildTooltip(status: SyncStatusState): string {
  switch (status.phase) {
    case "unpaired":
      return "Edge Sync：未连接";
    case "idle":
      return "Edge Sync";
    case "syncing":
      if (status.progress && status.progress.totalChunks > 0) {
        return `正在同步 · 分块 ${status.progress.completedChunks} / ${status.progress.totalChunks}`;
      }
      return "正在同步";
    case "offline":
      return "已离线，等待网络恢复";
    case "conflict":
      return `存在 ${status.conflictCount} 处文件冲突`;
    case "quota_exceeded":
      return "云端空间已满，同步已暂停";
    case "auth_revoked":
      return "会话已失效，需要重新连接";
    case "password_error":
      return "主密码校验失败";
    case "error":
      return status.title || "同步异常";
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
        title: "尚未连接同步服务",
        scope: "当前笔记仅保存在本设备，连接后将开启端到端加密同步。",
        primaryLabel: "前往连接",
        primaryAction: () => {
          close();
          controller.openSettings();
        },
      };
    case "offline":
      return {
        title: "网络已断开",
        scope: "本地编辑不受影响，待网络恢复后将自动补同步未上传的变更。",
        primaryLabel: "立即重试",
        primaryAction: () => {
          close();
          void controller.triggerSyncNow();
        },
      };
    case "conflict":
      return {
        title: `发现 ${status.conflictCount} 处编辑冲突`,
        scope: "已完整保留双方内容并生成冲突副本，未丢失任何文字。",
        primaryLabel: "处理冲突",
        primaryAction: () => {
          close();
          controller.openConflictModal();
        },
      };
    case "quota_exceeded":
      return {
        title: "云端空间已达上限",
        scope: status.scope || "新变更暂未上传，已同步的历史笔记不受影响。",
        primaryLabel: "查看空间与设置",
        primaryAction: () => {
          close();
          controller.openSettings();
        },
      };
    case "auth_revoked":
      return {
        title: "设备授权已失效",
        scope: status.scope || "同步已暂停，本地笔记完全保留。请重新配对或登录以继续同步。",
        primaryLabel: "重新连接",
        primaryAction: () => {
          close();
          controller.openSettings();
        },
      };
    case "password_error":
      return {
        title: "主密码校验未通过",
        scope: "已阻止解密以避免乱码，请核对主密码或重新配对。",
        primaryLabel: "前往设置",
        primaryAction: () => {
          close();
          controller.openSettings();
        },
      };
    case "error":
      return {
        title: status.title || "同步暂时中断",
        scope: status.scope || "本地文件安全无损，可稍后重试。",
        primaryLabel: "立即重试",
        primaryAction: () => {
          close();
          void controller.triggerSyncNow();
        },
      };
    case "syncing":
      return {
        title: "正在同步",
        scope:
          status.progress && status.progress.totalChunks > 0
            ? `正在传输加密分块（${status.progress.completedChunks} / ${status.progress.totalChunks}），文件 ${status.progress.completedFiles} / ${status.progress.totalFiles}。`
            : "正在检查远端增量变更。",
        primaryLabel: "打开同步设置",
        primaryAction: () => {
          close();
          controller.openSettings();
        },
      };
    case "idle":
    default:
      return {
        title: "已保持同步",
        scope: "当前 Vault 与云端状态一致，无待处理异常。",
        primaryLabel: "打开同步设置",
        primaryAction: () => {
          close();
          controller.openSettings();
        },
      };
  }
}

/**
 * Minimalist status panel strictly following:
 * Universal Icon > Short Title > Impact Scope Subtitle > Single Primary Action Button.
 */
export class StatusPanelModal extends Modal {
  private readonly controller: PluginUIController;
  private unsubscribe: (() => void) | null = null;

  constructor(controller: PluginUIController) {
    super(controller.app);
    this.controller = controller;
  }

  onOpen(): void {
    this.render(this.controller.getStatus());
    this.unsubscribe = this.controller.onStatusChange((status) => {
      this.render(status);
    });
  }

  onClose(): void {
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.contentEl.empty();
  }

  private render(status: SyncStatusState): void {
    const { contentEl } = this;
    contentEl.empty();

    const wrap = contentEl.createDiv({ cls: "edge-sync-panel-modal" });

    // 1. Universal Icon
    const iconEl = wrap.createDiv({ cls: "edge-sync-panel-icon" });
    iconEl.innerHTML = getLargePanelIconSvg(status.phase);

    const copy = getPanelCopy(status, this.controller, () => this.close());

    // 2. Short Title
    wrap.createEl("h3", { cls: "edge-sync-panel-title", text: copy.title });

    // 3. Subtitle (Impact scope)
    wrap.createEl("p", { cls: "edge-sync-panel-scope", text: copy.scope });

    // Real chunk progress (ONLY shown when genuine chunk transfer is active)
    if (status.phase === "syncing" && status.progress && status.progress.totalChunks > 0) {
      wrap.createDiv({
        cls: "edge-sync-panel-progress edge-sync-tabular",
        text: `已传分块 ${status.progress.completedChunks} / ${status.progress.totalChunks} · 文件 ${status.progress.completedFiles} / ${status.progress.totalFiles}`,
      });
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
 * Silent low-contrast monochrome when idle; never pops toasts or flashes "Just synced" text.
 */
export class StatusIndicator {
  private readonly controller: PluginUIController;
  private readonly element: HTMLElement;
  private unsubscribe: (() => void) | null = null;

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
    this.unsubscribe = this.controller.onStatusChange((status) => this.render(status));
  }

  private render(status: SyncStatusState): void {
    this.element.innerHTML = getStatusIconSvg(status.phase);
    const tip = buildTooltip(status);
    this.element.setAttribute("aria-label", tip);
    this.element.setAttribute("title", tip);
  }

  destroy(): void {
    this.unsubscribe?.();
    this.unsubscribe = null;
  }
}
