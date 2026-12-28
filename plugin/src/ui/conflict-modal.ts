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

    contentEl.createEl("h3", { text: this.controller.t("conflict.title") });
    const conflicts = this.controller.getSyncState().conflicts;

    if (conflicts.length === 0) {
      contentEl.createEl("p", {
        cls: "edge-sync-panel-scope",
        text: this.controller.t("conflict.empty"),
      });
      return;
    }

    contentEl.createEl("p", {
      cls: "edge-sync-panel-scope",
      text: this.controller.t("conflict.desc"),
    });

    const list = contentEl.createDiv({ cls: "edge-sync-conflict-list" });
    for (const item of conflicts) {
      const card = list.createDiv({ cls: "edge-sync-conflict-item" });
      card.createDiv({ text: item.originalPath });
      card.createDiv({
        cls: "edge-sync-conflict-paths edge-sync-tabular",
        text: this.controller.t("conflict.copyMeta", {
          path: item.conflictPath,
          time: formatTimestamp(item.detectedAt),
        }),
      });

      const actions = card.createDiv({ cls: "edge-sync-conflict-actions" });

      const openOrigBtn = actions.createEl("button", {
        text: this.controller.t("conflict.openOriginal"),
      });
      openOrigBtn.addEventListener("click", () => {
        void this.controller.openFileInWorkspace(item.originalPath);
      });

      const openConflictBtn = actions.createEl("button", {
        text: this.controller.t("conflict.openCopy"),
      });
      openConflictBtn.addEventListener("click", () => {
        void this.controller.openFileInWorkspace(item.conflictPath);
      });

      const deleteCopyBtn = actions.createEl("button", {
        cls: "mod-cta",
        text: this.controller.t("conflict.deleteCopy"),
      });
      deleteCopyBtn.addEventListener("click", () => {
        void (async () => {
          await this.controller.resolveConflict(item, "delete_conflict_copy");
          this.render();
        })();
      });

      const keepBothBtn = actions.createEl("button", {
        text: this.controller.t("conflict.keepBoth"),
      });
      keepBothBtn.addEventListener("click", () => {
        void (async () => {
          await this.controller.resolveConflict(item, "keep_both");
          this.render();
        })();
      });
    }
  }
}
