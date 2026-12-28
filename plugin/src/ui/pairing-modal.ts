import { Modal } from "obsidian";
import { formatCountdown } from "../format";
import type { PairingSessionResult, PluginUIController } from "./controller";

/**
 * 3-minute ephemeral QR + short code modal for pairing a new device from an already-paired device.
 */
export class PairingQrModal extends Modal {
  private readonly controller: PluginUIController;
  private session: PairingSessionResult | null = null;
  private timerId: number | null = null;
  private errorMsg = "";

  constructor(controller: PluginUIController) {
    super(controller.app);
    this.controller = controller;
  }

  async onOpen(): Promise<void> {
    this.renderLoading();
    try {
      this.session = await this.controller.createPairingSession();
      this.renderSession();
      this.startCountdown();
    } catch (err) {
      this.errorMsg = err instanceof Error ? err.message : "创建配对会话失败";
      this.renderError();
    }
  }

  onClose(): void {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    this.contentEl.empty();
  }

  private renderLoading(): void {
    const { contentEl } = this;
    contentEl.empty();
    const wrap = contentEl.createDiv({ cls: "edge-sync-qr-modal" });
    wrap.createEl("h3", { text: "配对新设备" });
    wrap.createEl("p", { cls: "edge-sync-panel-scope", text: "正在生成 3 分钟一次性配对码…" });
  }

  private renderError(): void {
    const { contentEl } = this;
    contentEl.empty();
    const wrap = contentEl.createDiv({ cls: "edge-sync-qr-modal" });
    wrap.createEl("h3", { text: "配对新设备" });
    wrap.createEl("p", { cls: "edge-sync-error-inline", text: this.errorMsg });
  }

  private renderSession(): void {
    if (!this.session) return;
    const { contentEl } = this;
    contentEl.empty();

    const wrap = contentEl.createDiv({ cls: "edge-sync-qr-modal" });
    wrap.createEl("h3", { text: "配对新设备" });

    const qrBox = wrap.createDiv({ cls: "edge-sync-qr-box" });
    qrBox.innerHTML = this.session.qrSvg;

    const countdownEl = wrap.createDiv({
      cls: "edge-sync-countdown edge-sync-tabular",
      text: `有效期剩余 ${formatCountdown(this.session.expiresAt - Date.now())}`,
    });
    countdownEl.dataset.role = "countdown";

    wrap.createEl("p", {
      cls: "edge-sync-panel-scope",
      text: "在新设备扫描二维码，或复制下方配对码粘贴到插件设置中。配对码仅可使用一次。",
    });

    wrap.createDiv({
      cls: "edge-sync-qr-code-text",
      text: this.session.deepLinkUrl,
    });

    const copyBtn = wrap.createEl("button", { cls: "mod-cta", text: "复制配对码" });
    copyBtn.addEventListener("click", async () => {
      if (!this.session) return;
      try {
        await navigator.clipboard.writeText(this.session.deepLinkUrl);
        copyBtn.textContent = "已复制";
        window.setTimeout(() => {
          copyBtn.textContent = "复制配对码";
        }, 1600);
      } catch {
        // Fallback: text box is already user-select: all
      }
    });
  }

  private startCountdown(): void {
    this.timerId = window.setInterval(() => {
      if (!this.session) return;
      const remaining = this.session.expiresAt - Date.now();
      const el = this.contentEl.querySelector<HTMLElement>('[data-role="countdown"]');
      if (!el) return;
      if (remaining <= 0) {
        el.textContent = "配对码已过期，请关闭后重新生成";
        if (this.timerId !== null) {
          window.clearInterval(this.timerId);
          this.timerId = null;
        }
      } else {
        el.textContent = `有效期剩余 ${formatCountdown(remaining)}`;
      }
    }, 1000);
  }
}

/**
 * Manual login modal: Server URL + Username + Master Password.
 * Verifies keyCheck before accepting login so wrong master passwords are immediately blocked.
 */
export class ManualLoginModal extends Modal {
  private readonly controller: PluginUIController;
  private readonly onSuccess: () => void;

  constructor(controller: PluginUIController, onSuccess: () => void) {
    super(controller.app);
    this.controller = controller;
    this.onSuccess = onSuccess;
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.createEl("h3", { text: "使用主密码登录" });

    const form = contentEl.createEl("form", { cls: "edge-sync-form" });

    const urlField = form.createDiv({ cls: "edge-sync-field" });
    urlField.createEl("label", { text: "同步服务地址" });
    const urlInput = urlField.createEl("input", {
      type: "url",
      placeholder: "https://sync.example.workers.dev",
      value: this.controller.getSettings().serverUrl || "",
    });

    const userField = form.createDiv({ cls: "edge-sync-field" });
    userField.createEl("label", { text: "用户名" });
    const userInput = userField.createEl("input", {
      type: "text",
      placeholder: "username",
      value: this.controller.getSettings().username || "",
    });

    const passField = form.createDiv({ cls: "edge-sync-field" });
    passField.createEl("label", { text: "主密码（仅在本地派生密钥，绝不上传）" });
    const passInput = passField.createEl("input", {
      type: "password",
      placeholder: "输入主密码",
    });

    const errEl = form.createEl("p", { cls: "edge-sync-error-inline" });
    errEl.style.display = "none";

    const submitBtn = form.createEl("button", {
      cls: "mod-cta",
      type: "submit",
      text: "验证并连接",
    });

    form.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      errEl.style.display = "none";
      const serverUrl = urlInput.value.trim();
      const username = userInput.value.trim();
      const password = passInput.value;

      if (!serverUrl || !username || !password) {
        errEl.textContent = "请完整填写服务地址、用户名与主密码。";
        errEl.style.display = "block";
        return;
      }

      submitBtn.disabled = true;
      submitBtn.textContent = "正在验证主密码…";
      try {
        await this.controller.connectWithPassword(serverUrl, username, password);
        this.close();
        this.onSuccess();
      } catch (err) {
        errEl.textContent = err instanceof Error ? err.message : "连接失败，请检查配置。";
        errEl.style.display = "block";
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = "验证并连接";
      }
    });
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
