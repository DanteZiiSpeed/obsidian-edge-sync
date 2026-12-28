import { Modal } from "obsidian";
import type { PluginUIController } from "./controller";

/**
 * Minimalist confirmation modal before disconnecting a paired vault.
 * Clearly reassures the user that disconnecting ONLY unlinks cloud sync and NEVER deletes local notes.
 */
export class DisconnectConfirmModal extends Modal {
  private readonly controller: PluginUIController;
  private readonly onConfirmed: () => void;

  constructor(controller: PluginUIController, onConfirmed: () => void) {
    super(controller.app);
    this.controller = controller;
    this.onConfirmed = onConfirmed;
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();

    const wrap = contentEl.createDiv({ cls: "edge-sync-confirm-modal" });
    wrap.createEl("h3", {
      cls: "edge-sync-panel-title",
      text: this.controller.t("disconnect.title"),
    });
    wrap.createEl("p", {
      cls: "edge-sync-panel-scope",
      text: this.controller.t("disconnect.desc"),
    });

    const actions = wrap.createDiv({ cls: "edge-sync-confirm-actions" });

    const cancelBtn = actions.createEl("button", {
      type: "button",
      text: this.controller.t("disconnect.cancel"),
    });
    cancelBtn.addEventListener("click", () => this.close());

    const confirmBtn = actions.createEl("button", {
      cls: "mod-warning",
      type: "button",
      text: this.controller.t("disconnect.confirm"),
    });
    confirmBtn.addEventListener("click", () => {
      void (async () => {
        confirmBtn.disabled = true;
        await this.controller.disconnect();
        this.close();
        this.onConfirmed();
      })();
    });
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
