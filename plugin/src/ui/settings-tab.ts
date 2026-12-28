import { PluginSettingTab, Setting } from "obsidian";
import type { Plugin } from "obsidian";
import { extractDomain, formatBytes } from "../format";
import { isPaired } from "../types";
import type { PluginUIController } from "./controller";
import { ManualLoginModal, PairingQrModal } from "./pairing-modal";

/**
 * Restrained 2-section Settings Tab:
 * 1. Top Connection & Status Card
 * 2. Bottom default-collapsed <details> "同步范围" (strictly 3 items)
 */
export class EdgeSyncSettingTab extends PluginSettingTab {
  private readonly controller: PluginUIController;

  constructor(plugin: Plugin, controller: PluginUIController) {
    super(plugin.app, plugin);
    this.controller = controller;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.addClass("edge-sync-settings");

    this.renderConnectionCard(containerEl);
    this.renderSyncScopeSection(containerEl);
  }

  private renderConnectionCard(parent: HTMLElement): void {
    const settings = this.controller.getSettings();
    const state = this.controller.getSyncState();
    const card = parent.createDiv({ cls: "edge-sync-card" });

    if (!isPaired(settings)) {
      const row = card.createDiv({ cls: "edge-sync-pair-row" });
      const input = row.createEl("input", {
        cls: "edge-sync-pair-input",
        type: "text",
        placeholder: "粘贴配对码或配对链接（obsidian://edge-sync-pair?...）",
      });

      const connectBtn = row.createEl("button", {
        cls: "mod-cta",
        text: "连接",
      });

      const errorEl = card.createEl("p", { cls: "edge-sync-error-inline" });
      errorEl.style.display = "none";

      const doConnect = async () => {
        const raw = input.value.trim();
        if (!raw) {
          errorEl.textContent = "请先粘贴配对码。";
          errorEl.style.display = "block";
          return;
        }
        errorEl.style.display = "none";
        connectBtn.disabled = true;
        connectBtn.textContent = "连接中…";
        try {
          await this.controller.connectWithPairingInput(raw);
          this.display();
        } catch (err) {
          errorEl.textContent = err instanceof Error ? err.message : "配对失败，请确认配对码未过期。";
          errorEl.style.display = "block";
          connectBtn.disabled = false;
          connectBtn.textContent = "连接";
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

      const footer = card.createDiv({ cls: "edge-sync-card-footer" });
      const webLinkBtn = footer.createEl("button", {
        cls: "edge-sync-link-btn",
        type: "button",
        text: "打开服务端网页注册/登录",
      });
      webLinkBtn.addEventListener("click", () => {
        const url = settings.serverUrl.trim();
        if (url) {
          window.open(url, "_blank", "noopener,noreferrer");
        } else {
          new ManualLoginModal(this.controller, () => this.display()).open();
        }
      });

      const manualBtn = footer.createEl("button", {
        cls: "edge-sync-link-btn",
        type: "button",
        text: "使用站点与主密码登录",
      });
      manualBtn.addEventListener("click", () => {
        new ManualLoginModal(this.controller, () => this.display()).open();
      });
      return;
    }

    // Paired state card
    const header = card.createDiv({ cls: "edge-sync-card-header" });
    header.createDiv({
      cls: "edge-sync-identity",
      text: `${settings.username}@${extractDomain(settings.serverUrl)}`,
    });

    const disconnectBtn = header.createEl("button", {
      cls: "edge-sync-link-btn",
      type: "button",
      text: "断开连接",
    });
    disconnectBtn.addEventListener("click", async () => {
      await this.controller.disconnect();
      this.display();
    });

    // Real tabular-nums storage bar
    const used = Math.max(0, state.usedBytes);
    const quota = Math.max(1, state.quotaBytes);
    const ratio = Math.min(1, used / quota);

    const quotaWrap = card.createDiv({ cls: "edge-sync-quota-wrap" });
    const quotaRow = quotaWrap.createDiv({ cls: "edge-sync-quota-row edge-sync-tabular" });
    quotaRow.createSpan({ text: "云端加密空间" });
    quotaRow.createSpan({ text: `${formatBytes(used)} / ${formatBytes(quota)}` });

    const track = quotaWrap.createDiv({ cls: "edge-sync-quota-track" });
    const fill = track.createDiv({
      cls:
        "edge-sync-quota-fill" +
        (ratio >= 0.95 ? " is-full" : ratio >= 0.8 ? " is-warn" : ""),
    });
    fill.style.width = `${(ratio * 100).toFixed(1)}%`;

    // Conflict entry shown ONLY when conflicts exist
    if (state.conflicts.length > 0) {
      const banner = card.createDiv({ cls: "edge-sync-conflict-banner" });
      banner.createSpan({
        cls: "edge-sync-tabular",
        text: `存在 ${state.conflicts.length} 处文件冲突待处理`,
      });
      const resolveBtn = banner.createEl("button", { text: "处理冲突" });
      resolveBtn.addEventListener("click", () => {
        this.controller.openConflictModal();
      });
    }

    const actions = card.createDiv({ cls: "edge-sync-card-footer" });
    const pairNewBtn = actions.createEl("button", {
      cls: "mod-cta",
      text: "配对新设备（3分钟二维码）",
    });
    pairNewBtn.addEventListener("click", () => {
      new PairingQrModal(this.controller).open();
    });
  }

  private renderSyncScopeSection(parent: HTMLElement): void {
    const settings = this.controller.getSettings();
    const details = parent.createEl("details", { cls: "edge-sync-scope-details" });
    // Collapsed by default (do not set open attribute)
    details.createEl("summary", {
      cls: "edge-sync-scope-summary",
      text: "同步范围",
    });

    const body = details.createDiv({ cls: "edge-sync-scope-body" });

    // Item 1: .obsidian config single toggle with honest subtitle
    new Setting(body)
      .setName("同步插件与外观配置")
      .setDesc(
        "开启后同步 .obsidian 下的插件与主题配置；始终自动排除 workspace*.json、临时锁与缓存，部分插件变更需重启 Obsidian 后生效。"
      )
      .addToggle((toggle) => {
        toggle.setValue(settings.syncObsidianConfig).onChange(async (value) => {
          await this.controller.updateScopeSettings({ syncObsidianConfig: value });
        });
      });

    // Item 2: Large attachment skip threshold (MB)
    const defaultMB = this.controller.isMobile ? 5 : 20;
    new Setting(body)
      .setName("大附件跳过阈值（MB）")
      .setDesc(
        `超过此大小的本地或远端附件将自动跳过传输，且绝不会反向删除云端已有文件（当前平台默认 ${defaultMB} MB）。`
      )
      .addText((text) => {
        text.inputEl.type = "number";
        text.inputEl.min = "1";
        text.inputEl.max = "100";
        text.inputEl.addClass("edge-sync-tabular");
        text.setValue(String(settings.maxFileSizeMB)).onChange(async (raw) => {
          const parsed = Number.parseInt(raw, 10);
          if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 100) {
            await this.controller.updateScopeSettings({ maxFileSizeMB: parsed });
          }
        });
      });

    // Item 3: Custom ignore paths
    new Setting(body)
      .setName("自定义忽略路径")
      .setDesc("每行一条路径或目录前缀（例如 Private/ 或 *.tmp），匹配的文件不参与同步。")
      .addTextArea((area) => {
        area.inputEl.addClass("edge-sync-ignore-textarea");
        area.setPlaceholder("Private/\nDrafts/*.tmp");
        area.setValue(settings.customIgnorePaths.join("\n"));
        area.onChange(async (raw) => {
          const lines = raw
            .split(/\r?\n/)
            .map((line) => line.trim())
            .filter(Boolean);
          await this.controller.updateScopeSettings({ customIgnorePaths: lines });
        });
      });
  }
}
