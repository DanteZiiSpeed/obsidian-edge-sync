import { Modal } from "obsidian";
import { ApiError } from "../api-client";
import { RateLimitError } from "../auth";
import { formatCountdown } from "../format";
import { renderQrSvgElement } from "../qr";
import type { PairingSessionResult, PluginUIController } from "./controller";
import { createEyeIconEl } from "./icons";

/**
 * 5-minute ephemeral QR + HTTPS landing URL modal for pairing a new device from an already-paired device.
 * Uses safe createElementNS SVG rendering (zero innerHTML).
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

  onOpen(): void {
    this.renderLoading();
    void this.loadSession();
  }

  private async loadSession(): Promise<void> {
    try {
      this.session = await this.controller.createPairingSession();
      this.renderSession();
      this.startCountdown();
    } catch (err) {
      this.errorMsg = err instanceof Error ? err.message : this.controller.t("qr.createFailed");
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
    wrap.createEl("h3", { text: this.controller.t("qr.title") });
    wrap.createEl("p", { cls: "edge-sync-panel-scope", text: this.controller.t("qr.generating") });
  }

  private renderError(): void {
    const { contentEl } = this;
    contentEl.empty();
    const wrap = contentEl.createDiv({ cls: "edge-sync-qr-modal" });
    wrap.createEl("h3", { text: this.controller.t("qr.title") });
    wrap.createEl("p", { cls: "edge-sync-error-inline", text: this.errorMsg });
  }

  private renderSession(): void {
    if (!this.session) return;
    const { contentEl } = this;
    contentEl.empty();

    const wrap = contentEl.createDiv({ cls: "edge-sync-qr-modal" });
    wrap.createEl("h3", { text: this.controller.t("qr.title") });

    const qrBox = wrap.createDiv({ cls: "edge-sync-qr-box" });
    qrBox.appendChild(
      renderQrSvgElement(this.session.landingUrl, 4, this.controller.t("qr.ariaLabel"))
    );

    const countdownEl = wrap.createDiv({
      cls: "edge-sync-countdown edge-sync-tabular",
      text: this.controller.t("qr.countdown", {
        time: formatCountdown(this.session.expiresAt - Date.now()),
      }),
    });
    countdownEl.dataset.role = "countdown";

    wrap.createEl("p", {
      cls: "edge-sync-panel-scope",
      text: this.controller.t("qr.hint"),
    });

    wrap.createDiv({
      cls: "edge-sync-qr-code-text",
      text: this.session.landingUrl,
    });

    const copyLandingBtn = wrap.createEl("button", {
      cls: "mod-cta edge-sync-full-btn",
      text: this.controller.t("qr.copyLandingLink"),
    });
    copyLandingBtn.addEventListener("click", () => {
      void (async () => {
        if (!this.session) return;
        try {
          await navigator.clipboard.writeText(this.session.landingUrl);
          copyLandingBtn.textContent = this.controller.t("qr.copied");
          window.setTimeout(() => {
            copyLandingBtn.textContent = this.controller.t("qr.copyLandingLink");
          }, 1600);
        } catch {
          // Fallback: text box is already user-select: all
        }
      })();
    });

    // Collapsible raw `edgesync1:...` pairing code fallback
    const rawDetails = wrap.createEl("details", { cls: "edge-sync-raw-details" });
    rawDetails.createEl("summary", {
      cls: "edge-sync-raw-summary",
      text: this.controller.t("qr.rawCodeSummary"),
    });
    const rawBody = rawDetails.createDiv({ cls: "edge-sync-raw-body" });
    rawBody.createDiv({
      cls: "edge-sync-qr-code-text",
      text: this.session.rawPairingCode,
    });
    const copyRawBtn = rawBody.createEl("button", {
      type: "button",
      text: this.controller.t("qr.copyRawCode"),
    });
    copyRawBtn.addEventListener("click", () => {
      void (async () => {
        if (!this.session) return;
        try {
          await navigator.clipboard.writeText(this.session.rawPairingCode);
          copyRawBtn.textContent = this.controller.t("qr.copied");
          window.setTimeout(() => {
            copyRawBtn.textContent = this.controller.t("qr.copyRawCode");
          }, 1600);
        } catch {
          // Fallback: text box is selectable
        }
      })();
    });
  }

  private startCountdown(): void {
    this.timerId = window.setInterval(() => {
      if (!this.session) return;
      const remaining = this.session.expiresAt - Date.now();
      const el = this.contentEl.querySelector<HTMLElement>('[data-role="countdown"]');
      if (!el) return;
      if (remaining <= 0) {
        el.textContent = this.controller.t("qr.expired");
        if (this.timerId !== null) {
          window.clearInterval(this.timerId);
          this.timerId = null;
        }
      } else {
        el.textContent = this.controller.t("qr.countdown", {
          time: formatCountdown(remaining),
        });
      }
    }, 1000);
  }
}

/**
 * Manual login modal: Server URL + Username + Master Password (with embedded safe-SVG visibility toggle).
 * Verifies keyCheck before accepting login and shows real tabular-nums cooldown on HTTP 429 RATE_LIMITED.
 */
export class ManualLoginModal extends Modal {
  private readonly controller: PluginUIController;
  private readonly onSuccess: () => void;
  private cooldownTimer: number | null = null;

  constructor(controller: PluginUIController, onSuccess: () => void) {
    super(controller.app);
    this.controller = controller;
    this.onSuccess = onSuccess;
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.createEl("h3", { text: this.controller.t("login.title") });

    const form = contentEl.createEl("form", { cls: "edge-sync-form" });

    const urlField = form.createDiv({ cls: "edge-sync-field" });
    urlField.createEl("label", { text: this.controller.t("login.serverUrl") });
    const urlInput = urlField.createEl("input", {
      cls: "edge-sync-input",
      type: "url",
      placeholder: "https://sync.example.workers.dev",
      value: this.controller.getSettings().serverUrl || "",
    });

    const userField = form.createDiv({ cls: "edge-sync-field" });
    userField.createEl("label", { text: this.controller.t("login.username") });
    const userInput = userField.createEl("input", {
      cls: "edge-sync-input",
      type: "text",
      placeholder: "username",
      value: this.controller.getSettings().username || "",
    });

    const passField = form.createDiv({ cls: "edge-sync-field" });
    passField.createEl("label", { text: this.controller.t("login.password") });
    const passWrap = passField.createDiv({ cls: "edge-sync-password-wrap" });
    const passInput = passWrap.createEl("input", {
      cls: "edge-sync-input edge-sync-password-input",
      type: "password",
      placeholder: this.controller.t("login.passwordPlaceholder"),
    });

    let passwordVisible = false;
    const toggleBtn = passWrap.createEl("button", {
      cls: "edge-sync-password-toggle",
      type: "button",
    });
    const renderToggleIcon = () => {
      toggleBtn.empty();
      toggleBtn.appendChild(createEyeIconEl(passwordVisible, 16));
      const label = passwordVisible
        ? this.controller.t("login.hidePassword")
        : this.controller.t("login.showPassword");
      toggleBtn.setAttribute("aria-label", label);
      toggleBtn.setAttribute("title", label);
    };
    renderToggleIcon();
    toggleBtn.addEventListener("click", () => {
      passwordVisible = !passwordVisible;
      passInput.type = passwordVisible ? "text" : "password";
      renderToggleIcon();
    });

    const errEl = form.createEl("p", {
      cls: "edge-sync-error-inline edge-sync-tabular edge-sync-hidden",
    });

    const submitBtn = form.createEl("button", {
      cls: "mod-cta edge-sync-full-btn edge-sync-tabular",
      type: "submit",
      text: this.controller.t("login.submit"),
    });

    const clearCooldown = () => {
      if (this.cooldownTimer !== null) {
        window.clearInterval(this.cooldownTimer);
        this.cooldownTimer = null;
      }
    };

    const startRateLimitCooldown = (seconds: number) => {
      clearCooldown();
      let remaining = Math.max(1, Math.ceil(seconds));
      const renderTick = () => {
        if (remaining <= 0) {
          clearCooldown();
          errEl.addClass("edge-sync-hidden");
          submitBtn.disabled = false;
          submitBtn.textContent = this.controller.t("login.submit");
          return;
        }
        errEl.textContent = this.controller.t("login.rateLimited", { seconds: remaining });
        errEl.removeClass("edge-sync-hidden");
        submitBtn.disabled = true;
        submitBtn.textContent = `${this.controller.t("login.submit")} (${remaining}s)`;
      };
      renderTick();
      this.cooldownTimer = window.setInterval(() => {
        remaining -= 1;
        renderTick();
      }, 1000);
    };

    form.addEventListener("submit", (ev) => {
      ev.preventDefault();
      void (async () => {
        clearCooldown();
        errEl.addClass("edge-sync-hidden");
        const serverUrl = urlInput.value.trim();
        const username = userInput.value.trim();
        const password = passInput.value;

        if (!serverUrl || !username || !password) {
          errEl.textContent = this.controller.t("login.missingFields");
          errEl.removeClass("edge-sync-hidden");
          return;
        }

        submitBtn.disabled = true;
        submitBtn.textContent = this.controller.t("login.submitting");
        try {
          await this.controller.connectWithPassword(serverUrl, username, password);
          this.close();
          this.onSuccess();
        } catch (err) {
          if (err instanceof RateLimitError) {
            startRateLimitCooldown(err.retryAfterSeconds);
            return;
          }
          if (err instanceof ApiError && err.isRateLimited && err.retryAfterSeconds) {
            startRateLimitCooldown(err.retryAfterSeconds);
            return;
          }
          errEl.textContent = err instanceof Error ? err.message : this.controller.t("login.failed");
          errEl.removeClass("edge-sync-hidden");
          submitBtn.disabled = false;
          submitBtn.textContent = this.controller.t("login.submit");
        }
      })();
    });
  }

  onClose(): void {
    if (this.cooldownTimer !== null) {
      window.clearInterval(this.cooldownTimer);
      this.cooldownTimer = null;
    }
    this.contentEl.empty();
  }
}
