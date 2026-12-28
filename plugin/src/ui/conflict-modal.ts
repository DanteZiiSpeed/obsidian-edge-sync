import { Modal } from "obsidian";
import { formatTimestamp } from "../format";
import type { PluginUIController } from "./controller";

export class ConflictModal extends Modal {
  private readonly controller: PluginUIController;

  constructor(controller: PluginUIController) {
    super(controller.app);
    this.controller = controller;
  }

  onOpen(): void {
    this.render();
  }

  onClose(): void {
    this.contentEl.empty();
  }

  private render(): void {
    const { contentEl } = this;
    contentEl.empty();

    contentEl.createEl("h3", { text: "文件冲突处理" });
    const conflicts = this.controller.getSyncState().conflicts;

    if (conflicts.length === 0) {
      contentEl.createEl("p", {
        cls: "edge-sync-panel-scope",
        text: "当前没有待处理的冲突文件。",
      });
      return;
    }

    contentEl.createEl("p", {
      cls: "edge-sync-panel-scope",
      text: "同行编辑或二进制并发修改已分别保留在原文件与冲突副本中，请对比后确认处理。",
    });

    const list = contentEl.createDiv({ cls: "edge-sync-conflict-list" });
    for (const item of conflicts) {
      const card = list.createDiv({ cls: "edge-sync-conflict-item" });
      card.createDiv({ text: item.originalPath });
      card.createDiv({
        cls: "edge-sync-conflict-paths edge-sync-tabular",
        text: `冲突副本：${item.conflictPath} · ${formatTimestamp(item.detectedAt)}`,
      });

      const actions = card.createDiv({ cls: "edge-sync-conflict-actions" });

      const openOrigBtn = actions.createEl("button", { text: "打开原文件" });
      openOrigBtn.addEventListener("click", () => {
        void this.controller.openFileInWorkspace(item.originalPath);
      });

      const openConflictBtn = actions.createEl("button", { text: "打开冲突副本" });
      openConflictBtn.addEventListener("click", () => {
        void this.controller.openFileInWorkspace(item.conflictPath);
      });

      const deleteCopyBtn = actions.createEl("button", {
        cls: "mod-cta",
        text: "已合并，删除冲突副本",
      });
      deleteCopyBtn.addEventListener("click", async () => {
        await this.controller.resolveConflict(item, "delete_conflict_copy");
        this.render();
      });

      const keepBothBtn = actions.createEl("button", { text: "保留两份并忽略提醒" });
      keepBothBtn.addEventListener("click", async () => {
        await this.controller.resolveConflict(item, "keep_both");
        this.render();
      });
    }
  }
}
