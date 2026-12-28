import { PluginSettingTab, Setting } from "obsidian";
import type { Plugin } from "obsidian";
import { SUPPORTED_LOCALES } from "@edge-sync/protocol";
import { extractDomain, formatBytes } from "../format";
import { LANGUAGE_LABELS, type LanguageSetting } from "../i18n";
import { isPaired } from "../types";
import type { PluginUIController } from "./controller";
import { ManualLoginModal, PairingQrModal } from "./pairing-modal";

/**
 * Restrained 2-section Settings Tab:
 * 1. Top Connection & Status Card
 * 2. Bottom default-collapsed <details> "同步范围" (3 sync scope items + minimal language selector)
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
        placeholder: this.controller.t("settings.pairPlaceholder"),
      });

      const connectBtn = row.createEl("button", {
        cls: "mod-cta",
        text: this.controller.t("settings.connect"),
      });

      const errorEl = card.createEl("p", { cls: "edge-sync-error-inline edge-sync-tabular" });
      errorEl.style.display = "none";

      const doConnect = async () => {
        const raw = input.value.trim();
        if (!raw) {
          errorEl.textContent = this.controller.t("settings.emptyPairError");
          errorEl.style.display = "block";
          return;
        }
        errorEl.style.display = "none";
        connectBtn.disabled = true;
        connectBtn.textContent = this.controller.t("settings.connecting");
        try {
          await this.controller.connectWithPairingInput(raw);
          this.display();
        } catch (err) {
          errorEl.textContent =
            err instanceof Error ? err.message : this.controller.t("settings.pairFailed");
          errorEl.style.display = "block";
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

      const footer = card.createDiv({ cls: "edge-sync-card-footer" });
      const webLinkBtn = footer.createEl("button", {
        cls: "edge-sync-link-btn",
        type: "button",
        text: this.controller.t("settings.openPortal"),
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
        text: this.controller.t("settings.manualLoginLink"),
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
      text: this.controller.t("settings.disconnect"),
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
    quotaRow.createSpan({ text: this.controller.t("settings.cloudStorage") });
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
        text: this.controller.t("settings.conflictBanner", { count: state.conflicts.length }),
      });
      const resolveBtn = banner.createEl("button", {
        text: this.controller.t("settings.resolveConflicts"),
      });
      resolveBtn.addEventListener("click", () => {
        this.controller.openConflictModal();
      });
    }

    const actions = card.createDiv({ cls: "edge-sync-card-footer" });
    const pairNewBtn = actions.createEl("button", {
      cls: "mod-cta",
      text: this.controller.t("settings.pairNewDevice"),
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
      text: this.controller.t("settings.scopeSummary"),
    });

    const body = details.createDiv({ cls: "edge-sync-scope-body" });

    // Item 1: .obsidian config single toggle with honest subtitle
    new Setting(body)
      .setName(this.controller.t("settings.syncObsidianName"))
      .setDesc(this.controller.t("settings.syncObsidianDesc"))
      .addToggle((toggle) => {
        toggle.setValue(settings.syncObsidianConfig).onChange(async (value) => {
          await this.controller.updateScopeSettings({ syncObsidianConfig: value });
        });
      });

    // Item 2: Large attachment skip threshold (MB)
    const defaultMB = this.controller.isMobile ? 5 : 20;
    new Setting(body)
      .setName(this.controller.t("settings.maxFileSizeName"))
      .setDesc(this.controller.t("settings.maxFileSizeDesc", { defaultMB }))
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
      .setName(this.controller.t("settings.customIgnoreName"))
      .setDesc(this.controller.t("settings.customIgnoreDesc"))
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

    // Bottom minimal interface language selector inside folded details
    new Setting(body)
      .setName(this.controller.t("settings.languageName"))
      .setDesc(this.controller.t("settings.languageDesc"))
      .addDropdown((dropdown) => {
        dropdown.addOption("auto", this.controller.t("settings.languageAuto"));
        for (const loc of SUPPORTED_LOCALES) {
          dropdown.addOption(loc, LANGUAGE_LABELS[loc]);
        }
        dropdown.setValue(settings.language || "auto").onChange(async (val) => {
          await this.controller.updateScopeSettings({ language: val as LanguageSetting });
          this.display();
        });
      });
  }
}
