import { Modal } from "obsidian";
import { computeLineDiff, formatBytes, formatTimestamp } from "../format";
import type { HistoryVersionItem } from "../types";
import type { PluginUIController } from "./controller";

/**
 * On-demand File Sync History modal.
 * Registered ONLY in file right-click context menu & Command Palette (zero main-UI buttons).
 */
export class FileHistoryModal extends Modal {
  private readonly controller: PluginUIController;
  private readonly filePath: string;
  private versions: HistoryVersionItem[] = [];
  private selected: HistoryVersionItem | null = null;
  private currentText: string | null = null;
  private previewText: string | null = null;
  private loadingPreview = false;
  private restoring = false;
  private errorMsg = "";

  constructor(controller: PluginUIController, filePath: string) {
    super(controller.app);
    this.controller = controller;
    this.filePath = filePath;
  }

  async onOpen(): Promise<void> {
    this.renderLoading();
    try {
      const [history, current] = await Promise.all([
        this.controller.getFileHistory(this.filePath),
        this.controller.readCurrentFileText(this.filePath),
      ]);
      this.versions = history.slice(0, 10);
      this.currentText = current;
      if (this.versions.length > 0) {
        await this.selectVersion(this.versions[0]);
      } else {
        this.render();
      }
    } catch (err) {
      this.errorMsg = err instanceof Error ? err.message : "加载历史记录失败";
      this.render();
    }
  }

  onClose(): void {
    this.contentEl.empty();
  }

  private renderLoading(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.createEl("h3", { text: `同步历史 · ${this.filePath}` });
    contentEl.createEl("p", { cls: "edge-sync-panel-scope", text: "正在读取最近 10 个云端版本…" });
  }

  private async selectVersion(item: HistoryVersionItem): Promise<void> {
    this.selected = item;
    this.previewText = null;
    this.loadingPreview = true;
    this.errorMsg = "";
    this.render();
    try {
      this.previewText = item.deleted ? null : await this.controller.fetchHistoryContent(item);
    } catch (err) {
      this.errorMsg = err instanceof Error ? err.message : "无法解密该历史版本";
    } finally {
      this.loadingPreview = false;
      this.render();
    }
  }

  private render(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.createEl("h3", { text: `同步历史 · ${this.filePath}` });

    if (this.errorMsg) {
      contentEl.createEl("p", { cls: "edge-sync-error-inline", text: this.errorMsg });
    }

    if (this.versions.length === 0) {
      contentEl.createEl("p", {
        cls: "edge-sync-panel-scope",
        text: "该文件暂无云端历史版本。",
      });
      return;
    }

    const listEl = contentEl.createDiv({ cls: "edge-sync-history-list" });
    for (const item of this.versions) {
      const row = listEl.createDiv({
        cls:
          "edge-sync-history-item" +
          (this.selected && this.selected.rev === item.rev ? " is-selected" : ""),
      });

      const meta = row.createDiv({ cls: "edge-sync-history-meta edge-sync-tabular" });
      meta.createDiv({
        cls: "edge-sync-history-time",
        text: `${formatTimestamp(item.updatedAt || item.mtime)}`,
      });
      meta.createDiv({
        cls: "edge-sync-history-size",
        text: item.deleted
          ? `版本 #${item.rev} · 已删除`
          : `版本 #${item.rev} · ${formatBytes(item.size)}`,
      });

      const restoreBtn = row.createEl("button", {
        cls: "mod-cta",
        text: this.restoring && this.selected?.rev === item.rev ? "恢复中…" : "恢复此版本",
      });
      restoreBtn.disabled = item.deleted || this.restoring;
      restoreBtn.addEventListener("click", async (ev) => {
        ev.stopPropagation();
        this.restoring = true;
        this.errorMsg = "";
        this.render();
        try {
          await this.controller.restoreHistoryVersion(this.filePath, item);
          this.close();
        } catch (err) {
          this.errorMsg = err instanceof Error ? err.message : "恢复失败";
          this.restoring = false;
          this.render();
        }
      });

      row.addEventListener("click", () => {
        void this.selectVersion(item);
      });
    }

    // Diff preview area
    if (this.selected) {
      if (this.loadingPreview) {
        contentEl.createEl("p", { cls: "edge-sync-panel-scope", text: "正在解密版本内容…" });
      } else if (this.selected.deleted) {
        contentEl.createEl("p", { cls: "edge-sync-panel-scope", text: "该版本为删除记录。" });
      } else if (this.previewText === null) {
        contentEl.createEl("p", {
          cls: "edge-sync-panel-scope",
          text: "二进制文件不支持文本差异预览，可直接点击「恢复此版本」。",
        });
      } else {
        const diffBox = contentEl.createDiv({ cls: "edge-sync-diff-box" });
        const diffLines = computeLineDiff(this.currentText ?? "", this.previewText);
        if (diffLines.every((l) => l.kind === "same")) {
          diffBox.createDiv({ cls: "edge-sync-diff-line", text: "与当前本地内容完全一致。" });
        } else {
          for (const line of diffLines) {
            const prefix = line.kind === "add" ? "+ " : line.kind === "del" ? "- " : "  ";
            const cls =
              "edge-sync-diff-line" +
              (line.kind === "add" ? " is-add" : line.kind === "del" ? " is-del" : "");
            diffBox.createDiv({ cls, text: `${prefix}${line.text}` });
          }
        }
      }
    }
  }
}
