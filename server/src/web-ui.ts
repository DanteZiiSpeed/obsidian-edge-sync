import {
  APP_VERSION,
  DEEP_LINK_ACTION,
  DEFAULT_MAX_FILE_BYTES,
  DEFAULT_USER_QUOTA_BYTES,
  ENVELOPE_VERSION,
  GITHUB_REPO,
  HKDF_INFO_AUTH,
  HKDF_INFO_VAULT,
  KEY_CHECK_AAD,
  KEY_CHECK_PLAINTEXT,
  PAIRING_PAYLOAD_PREFIX,
  PAIRING_TTL_SECONDS,
  PBKDF2_ITERATIONS,
  PLUGIN_ID,
  PROTOCOL_VERSION,
  WRAP_VAULT_KEY_AAD,
  type AdminUserSummary,
  type InviteRecord,
} from '@edge-sync/protocol';
import {
  fmtT,
  getTranslations,
  LANG_COOKIE_NAME,
  LOCALE_NATIVE_LABELS,
  SERVER_LOCALES,
  SERVER_TRANSLATIONS,
  type ServerLocale,
  type ServerTranslations,
} from './i18n';
import { RELEASE_PAGE_URL } from './version';

const ADMIN_VK_STORAGE_KEY = 'edge_sync_admin_vault_key_v1';

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeJsonForScript(obj: unknown): string {
  return JSON.stringify(obj).replace(/</g, '\\u003c');
}

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  if (bytes >= 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${bytes} B`;
}

function i18nAttr(key: keyof ServerTranslations, vars?: Record<string, string | number>): string {
  if (!vars) return `data-i18n="${key}"`;
  return `data-i18n="${key}" data-i18n-vars="${escapeHtml(JSON.stringify(vars))}"`;
}

const FREE_POOL_BYTES = 5 * 1024 * 1024 * 1024;

const ICON_BRAND = `<svg class="brand-icon" width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect width="24" height="24" rx="6" fill="currentColor" opacity="0.09"/><path d="M8.5 11.2A3.8 3.8 0 0 1 14.9 9.1M15.1 7.2v2.1h-2.1M15.5 12.8A3.8 3.8 0 0 1 9.1 14.9M8.9 16.8v-2.1h2.1" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const ICON_USERS = `<svg class="ui-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`;
const ICON_STORAGE = `<svg class="ui-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v6c0 1.66 3.58 3 8 3s8-1.34 8-3V5"/><path d="M4 11v6c0 1.66 3.58 3 8 3s8-1.34 8-3v-6"/></svg>`;
const ICON_LINK = `<svg class="ui-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>`;
const ICON_QR = `<svg class="ui-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v3h-1M14 20h6"/></svg>`;
const ICON_PLUS = `<svg class="ui-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>`;

const ICON_DOWNLOAD = `<svg class="ui-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`;
const ICON_ARROW_UP_RIGHT = `<svg class="ui-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17L17 7"/><path d="M7 7h10v10"/></svg>`;

function usageToneClass(pct: number): string {
  if (pct >= 95) return 'is-full';
  if (pct >= 80) return 'is-warn';
  return '';
}

const BASE_STYLES = `
:root {
  --bg: #fafafa;
  --surface: #ffffff;
  --surface-subtle: #f4f4f5;
  --border: #e5e7eb;
  --text: #111827;
  --muted: #6b7280;
  --accent: #111827;
  --accent-fg: #ffffff;
  --danger: #b91c1c;
  --danger-bg: #fef2f2;
  --warn: #b45309;
  --warn-bg: #fffbeb;
  --ok: #15803d;
  --ok-bg: #f0fdf4;
  --dot: #2563eb;
  --radius: 12px;
  --radius-btn: 8px;
  --mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  --sans: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  --ease-out: cubic-bezier(0.22, 1, 0.36, 1);
}
@media (prefers-color-scheme: dark) {
  :root {
    --bg: #0c0d0f;
    --surface: #14161a;
    --surface-subtle: #1c1f26;
    --border: #262932;
    --text: #f3f4f6;
    --muted: #9ca3af;
    --accent: #f3f4f6;
    --accent-fg: #111827;
    --danger: #f87171;
    --danger-bg: #2a1414;
    --warn: #fbbf24;
    --warn-bg: #292011;
    --ok: #4ade80;
    --ok-bg: #112618;
    --dot: #60a5fa;
  }
}
* {
  box-sizing: border-box;
  -webkit-tap-highlight-color: transparent;
}
html {
  background: var(--bg);
  min-height: 100%;
  overscroll-behavior: none;
}
body {
  margin: 0;
  min-height: 100dvh;
  background: var(--bg);
  color: var(--text);
  font-family: var(--sans);
  font-size: 14px;
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
  overscroll-behavior: none;
}
.ptr-indicator {
  position: fixed;
  top: calc(env(safe-area-inset-top) + 10px);
  left: 50%;
  z-index: 80;
  width: 34px;
  height: 34px;
  border-radius: 999px;
  background: var(--surface);
  border: 1px solid var(--border);
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.1);
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
  opacity: 0;
  transform: translate(-50%, -28px) scale(0.84);
  transition: transform 200ms var(--ease-out), opacity 180ms ease;
}
.ptr-indicator.is-pulling {
  transition: none;
}
.ptr-indicator.is-refreshing {
  opacity: 1;
  transform: translate(-50%, 6px) scale(1);
}
.ptr-ring {
  width: 16px;
  height: 16px;
  border-radius: 999px;
  border: 2px solid var(--border);
  border-top-color: var(--text);
  transition: border-top-color 140ms ease;
}
.ptr-indicator.is-ready .ptr-ring {
  border-top-color: var(--accent);
}
.ptr-indicator.is-refreshing .ptr-ring {
  animation: edge-spin 680ms linear infinite;
}
.btn-spinner {
  width: 14px;
  height: 14px;
  border-radius: 999px;
  border: 2px solid currentColor;
  border-right-color: transparent;
  display: inline-block;
  flex-shrink: 0;
  animation: edge-spin 640ms linear infinite;
}
@keyframes edge-spin {
  to { transform: rotate(360deg); }
}
.num, .tabular { font-variant-numeric: tabular-nums; }
.mono { font-family: var(--mono); font-variant-numeric: tabular-nums; }
.ui-icon { flex-shrink: 0; display: inline-block; vertical-align: middle; }
.brand-icon { flex-shrink: 0; display: inline-block; color: var(--text); }

main {
  transform-origin: center var(--modal-origin-y, 45vh);
  transition: transform 180ms var(--ease-out), opacity 180ms ease;
}
body.has-modal main,
body:has(dialog[open]:not(.is-closing)) main {
  transform: scale(0.975);
  opacity: 0.9;
  transition: transform 220ms var(--ease-out), opacity 220ms ease;
}
body.is-sheet-dragging main {
  transition: none;
}

.wrap {
  max-width: 440px;
  margin: 0 auto;
  padding: calc(env(safe-area-inset-top) + 32px) max(16px, env(safe-area-inset-right)) max(40px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left));
}
.wrap-wide {
  max-width: 960px;
  margin: 0 auto;
  padding: calc(env(safe-area-inset-top) + 28px) max(20px, env(safe-area-inset-right)) max(64px, env(safe-area-inset-bottom)) max(20px, env(safe-area-inset-left));
}
.top-bar {
  position: relative;
  z-index: 30;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: nowrap;
}
.top-brand {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex-shrink: 1;
}
.top-brand h1 {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.top-controls {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  flex-shrink: 0;
  flex-wrap: nowrap;
}
select.lang-select {
  height: 34px;
  padding: 0 26px 0 10px;
  border-radius: var(--radius-btn);
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text);
  font-size: 13px;
  font-family: inherit;
  cursor: pointer;
  appearance: none;
  background-image: linear-gradient(45deg, transparent 50%, var(--muted) 50%), linear-gradient(135deg, var(--muted) 50%, transparent 50%);
  background-position: calc(100% - 13px) 50%, calc(100% - 8px) 50%;
  background-size: 5px 5px, 5px 5px;
  background-repeat: no-repeat;
}
.account-wrap {
  position: relative;
}
button.account-capsule {
  height: 34px;
  padding: 0 12px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text);
  font-size: 13px;
  font-weight: 500;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.account-capsule .chevron {
  font-size: 11px;
  color: var(--muted);
  transition: transform 160ms var(--ease-out);
}
.account-capsule[aria-expanded="true"] .chevron {
  transform: rotate(180deg);
}
.update-dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: var(--dot);
  display: inline-block;
  flex-shrink: 0;
}
.account-menu {
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  width: 256px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.14);
  padding: 12px;
  z-index: 60;
  transform-origin: top right;
  animation: edge-pop-in 150ms var(--ease-out);
}
.account-menu.is-closing {
  animation: edge-pop-out 130ms var(--ease-out) forwards;
}
.menu-inner {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.menu-identity {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--border);
}
.menu-row {
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-size: 13px;
  font-weight: 400;
  color: var(--muted);
}
.menu-row select.lang-select {
  width: auto;
  min-width: 112px;
  height: 30px;
  font-size: 12.5px;
}
.menu-version {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding-top: 2px;
}
.menu-footnote {
  font-size: 11.5px;
  line-height: 1.45;
  color: var(--muted);
  opacity: 0.85;
  text-wrap: pretty;
}
.menu-divider {
  border: none;
  border-top: 1px solid var(--border);
  margin: 2px 0;
}
button.menu-danger {
  width: 100%;
  justify-content: flex-start;
  border: none;
  background: transparent;
  color: var(--danger);
  padding: 0 8px;
  height: 34px;
  border-radius: 6px;
}
button.menu-danger:hover {
  background: var(--danger-bg);
}
.card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 20px 24px;
}
.stack { display: flex; flex-direction: column; gap: 16px; }
.row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.row-between { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.row-end { display: flex; align-items: center; justify-content: flex-end; gap: 8px; flex-wrap: wrap; }
.actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  flex-wrap: nowrap;
}
.actions button, .actions .btn { white-space: nowrap; }
h1 { margin: 0; font-size: 18px; font-weight: 600; letter-spacing: -0.015em; }
h2 { margin: 0; font-size: 15px; font-weight: 600; letter-spacing: -0.01em; }
.sub { margin: 4px 0 0; color: var(--muted); font-size: 13px; text-wrap: pretty; }
label { display: flex; flex-direction: column; gap: 6px; font-size: 13px; font-weight: 500; }
label.check-row {
  display: inline-flex;
  flex-direction: row;
  align-items: center;
  align-self: flex-start;
  gap: 8px;
  min-height: 32px;
  margin-top: -4px;
  font-size: 13px;
  font-weight: 400;
  color: var(--muted);
  cursor: pointer;
  user-select: none;
}
label.check-row input[type="checkbox"] {
  width: 16px;
  height: 16px;
  margin: 0;
  padding: 0;
  accent-color: var(--accent);
  cursor: pointer;
  flex-shrink: 0;
}
label.check-row input[type="checkbox"]:focus { outline: none; }
label.check-row input[type="checkbox"]:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
input {
  width: 100%;
  padding: 9px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-btn);
  background: var(--bg);
  color: var(--text);
  font-size: 14px;
  font-family: inherit;
  transition: border-color 140ms ease;
}
input:focus { outline: none; border-color: var(--text); }
input:focus-visible { outline: 2px solid var(--accent); outline-offset: -1px; }
input[readonly] { opacity: 0.72; }
button, .btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 34px;
  padding: 0 13px;
  border-radius: var(--radius-btn);
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text);
  font-size: 13px;
  font-weight: 500;
  text-decoration: none;
  white-space: nowrap;
  cursor: pointer;
  user-select: none;
  transition: background-color 140ms ease, border-color 140ms ease, transform 120ms var(--ease-out), opacity 140ms ease;
}
button:hover:not(:disabled), .btn:hover { background: var(--surface-subtle); }
button:active:not(:disabled), .btn:active { transform: scale(0.98); }
button:focus, .btn:focus, select:focus, summary:focus, a:focus { outline: none; }
button:focus-visible, .btn:focus-visible, select:focus-visible, summary:focus-visible, a:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
button.primary, .btn.primary {
  background: var(--accent);
  color: var(--accent-fg);
  border-color: var(--accent);
}
button.primary:hover:not(:disabled), .btn.primary:hover {
  background: var(--accent);
  opacity: 0.9;
}
button.danger {
  color: var(--danger);
  border-color: var(--border);
}
button.danger:hover:not(:disabled) {
  background: var(--danger-bg);
  border-color: var(--danger);
}
button.danger-solid {
  background: var(--danger);
  color: #ffffff;
  border-color: var(--danger);
}
button.danger-solid:hover:not(:disabled) {
  background: var(--danger);
  opacity: 0.9;
}
button.pill {
  height: 28px;
  padding: 0 10px;
  border-radius: 999px;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  background: var(--bg);
  color: var(--muted);
}
button.pill:hover, button.pill.active {
  border-color: var(--text);
  color: var(--text);
  background: var(--surface);
}
button.link-btn, a.link-btn {
  height: auto;
  padding: 0;
  border: none;
  background: transparent;
  color: var(--muted);
  font-size: 12px;
  text-decoration: underline;
  text-underline-offset: 2px;
  cursor: pointer;
}
button.link-btn:hover, a.link-btn:hover { background: transparent; color: var(--text); }
button.link-btn.active { color: var(--text); font-weight: 600; }
button:disabled { opacity: 0.5; cursor: not-allowed; }
.msg {
  padding: 10px 12px;
  border-radius: var(--radius-btn);
  font-size: 13px;
  text-wrap: pretty;
  display: none;
}
.msg.show { display: block; }
.msg.err { background: var(--danger-bg); color: var(--danger); border: 1px solid var(--danger); }
.msg.warn { background: var(--warn-bg); color: var(--warn); border: 1px solid var(--warn); }
.msg.ok { background: var(--ok-bg); color: var(--ok); border: 1px solid var(--ok); }
.qr-box {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 230px;
  padding: 14px;
  background: #ffffff;
  border: 1px solid var(--border);
  border-radius: 10px;
}
.qr-svg-wrap {
  width: 200px;
  height: 200px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.qr-box svg {
  display: block;
}
.qr-svg-wrap.is-qr-ready svg {
  animation: edge-content-in 140ms var(--ease-out);
}
.qr-wait-overlay {
  position: absolute;
  inset: 14px;
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
  background: linear-gradient(
    110deg,
    rgba(128, 128, 128, 0.06) 25%,
    rgba(128, 128, 128, 0.13) 50%,
    rgba(128, 128, 128, 0.06) 75%
  );
  background-size: 240% 100%;
  animation: edge-skel-sweep 1.5s linear infinite;
  opacity: 0;
  transition: opacity 150ms ease;
}
.qr-wait-overlay.is-visible {
  opacity: 1;
}
.pair-hint-note {
  margin: -8px 0 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--muted);
  text-align: center;
  text-wrap: pretty;
}
.pair-copy-hint {
  margin: -6px 0 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--ok);
  text-wrap: pretty;
}
.pair-fallback-box {
  padding: 10px 12px;
  border-radius: var(--radius-btn);
  border: 1px solid var(--border);
  background: var(--bg);
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--muted);
  text-wrap: pretty;
  animation: edge-content-in 140ms var(--ease-out);
}
.step-card.is-done {
  opacity: 0.78;
}
.step-card.is-done .step-num {
  background: var(--ok-bg);
  color: var(--ok);
  border-color: var(--ok);
}
.shimmer-text {
  display: inline-block;
  color: var(--muted);
  background: linear-gradient(
    90deg,
    var(--muted) 0%,
    var(--muted) 35%,
    var(--text) 50%,
    var(--muted) 65%,
    var(--muted) 100%
  );
  background-size: 240% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  -webkit-text-fill-color: transparent;
  animation: edge-text-shimmer 1.6s linear infinite;
}
button.primary.is-shimmering {
  opacity: 0.92;
}
button.primary.is-shimmering .btn-label {
  display: inline-block;
  background: linear-gradient(
    90deg,
    rgba(255, 255, 255, 0.5) 0%,
    rgba(255, 255, 255, 0.5) 35%,
    #ffffff 50%,
    rgba(255, 255, 255, 0.5) 65%,
    rgba(255, 255, 255, 0.5) 100%
  );
  background-size: 240% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  -webkit-text-fill-color: transparent;
  animation: edge-text-shimmer 1.5s linear infinite;
}
@media (prefers-color-scheme: dark) {
  button.primary.is-shimmering .btn-label {
    background: linear-gradient(
      90deg,
      rgba(17, 24, 39, 0.45) 0%,
      rgba(17, 24, 39, 0.45) 35%,
      #111827 50%,
      rgba(17, 24, 39, 0.45) 65%,
      rgba(17, 24, 39, 0.45) 100%
    );
    background-size: 240% 100%;
    -webkit-background-clip: text;
    background-clip: text;
    -webkit-text-fill-color: transparent;
  }
}
.is-entering {
  animation: edge-content-in 120ms var(--ease-out);
}
.recovery-box, .code-box {
  padding: 11px 12px;
  border: 1px dashed var(--border);
  border-radius: var(--radius-btn);
  background: var(--bg);
  word-break: break-all;
  font-size: 12.5px;
  line-height: 1.55;
}
.ref-strip {
  padding: 10px 12px;
  border-radius: var(--radius-btn);
  background: var(--bg);
  border: 1px solid var(--border);
  font-size: 12px;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
  text-wrap: pretty;
}
.impact-list {
  margin: 0;
  padding-left: 18px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 13px;
  color: var(--text);
  text-wrap: pretty;
}
.stats-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 12px;
}
.stat-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 14px 18px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.stat-head {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--muted);
  min-width: 0;
}
.stat-label { font-size: 12px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.stat-val-row { display: flex; align-items: baseline; gap: 4px; min-width: 0; }
.stat-val { font-size: 18px; font-weight: 600; letter-spacing: -0.015em; font-variant-numeric: tabular-nums; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.stat-cap { font-size: 11px; color: var(--muted); font-variant-numeric: tabular-nums; white-space: nowrap; flex-shrink: 0; }
.step-list { display: flex; flex-direction: column; gap: 10px; }
.step-card {
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--bg);
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  transition: border-color 180ms ease, background-color 180ms ease;
}
.step-card.is-ready {
  border-color: var(--accent);
  background: var(--surface);
}
.step-head { display: flex; align-items: center; gap: 8px; }
.step-num {
  width: 20px;
  height: 20px;
  border-radius: 999px;
  background: var(--surface);
  border: 1px solid var(--border);
  color: var(--text);
  font-size: 11px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.step-card.is-ready .step-num {
  background: var(--accent);
  color: var(--accent-fg);
  border-color: var(--accent);
}
.step-title { font-size: 13.5px; font-weight: 600; color: var(--text); }
.step-note { margin: 0; font-size: 12px; line-height: 1.5; color: var(--muted); text-wrap: pretty; }
.step-ready-hint { margin: 0; font-size: 12px; font-weight: 500; color: var(--ok); }
.stat-bar {
  width: 100%;
  height: 4px;
  background: var(--border);
  border-radius: 999px;
  overflow: hidden;
  margin-top: 2px;
}
.stat-bar-fill {
  height: 100%;
  border-radius: 999px;
  background: var(--text);
  transition: width 320ms var(--ease-out);
}
.stat-bar-fill.is-warn, .bar-fill.is-warn { background: var(--warn); }
.stat-bar-fill.is-full, .bar-fill.is-full { background: var(--danger); }
.table-wrap { width: 100%; overflow-x: auto; }
table.data-table { width: 100%; border-collapse: collapse; font-size: 13px; }
table.data-table th, table.data-table td {
  text-align: left;
  padding: 12px 10px;
  border-bottom: 1px solid var(--border);
  vertical-align: middle;
}
table.data-table th {
  color: var(--muted);
  font-weight: 500;
  font-size: 12px;
  padding-top: 4px;
}
table.data-table th:first-child, table.data-table td:first-child { padding-left: 0; }
table.data-table th:last-child, table.data-table td:last-child { padding-right: 0; text-align: right; }
table.data-table tbody tr:last-child td { border-bottom: none; padding-bottom: 4px; }
table.data-table tbody tr.empty-row td {
  text-align: left;
  padding: 10px 0 2px;
  color: var(--muted);
  border-bottom: none;
  text-wrap: pretty;
}
.badge {
  display: inline-block;
  padding: 2px 7px;
  border-radius: 999px;
  font-size: 11px;
  line-height: 1.4;
  border: 1px solid var(--border);
  white-space: nowrap;
}
.badge.ok { color: var(--ok); border-color: var(--ok); }
.badge.muted { color: var(--muted); }
.bar {
  width: 116px;
  height: 5px;
  background: var(--border);
  border-radius: 999px;
  overflow: hidden;
  margin-top: 5px;
}
.bar-fill {
  height: 100%;
  border-radius: 999px;
  background: var(--text);
  transition: width 320ms var(--ease-out);
}
details.fold {
  border-top: 1px solid var(--border);
  padding-top: 12px;
}
details.fold > summary {
  cursor: pointer;
  color: var(--muted);
  font-size: 13px;
  font-weight: 500;
  list-style: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  user-select: none;
}
details.fold > summary::-webkit-details-marker { display: none; }
details.fold > summary::before {
  content: "▸";
  display: inline-block;
  margin-right: 6px;
  transition: transform 160ms var(--ease-out);
}
details.fold[open] > summary::before { transform: rotate(90deg); }
.fold-body {
  margin-top: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
dialog {
  width: min(440px, calc(100vw - 32px - env(safe-area-inset-left) - env(safe-area-inset-right)));
  max-height: calc(100dvh - 32px - env(safe-area-inset-top) - env(safe-area-inset-bottom));
  overflow-y: auto;
  padding: 0;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface);
  color: var(--text);
  box-shadow: 0 20px 56px rgba(0, 0, 0, 0.24);
  overscroll-behavior: contain;
}
dialog[open] {
  animation: edge-modal-in 220ms var(--ease-out);
}
dialog.is-closing {
  animation: edge-modal-out 180ms var(--ease-out) forwards;
}
dialog::backdrop {
  background: rgba(15, 23, 42, 0.42);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
  animation: edge-backdrop-in 220ms ease;
}
dialog.is-closing::backdrop {
  animation: edge-backdrop-out 180ms ease forwards;
}
.dialog-handle { display: none; }
.dialog-body { padding: 20px 24px; }
.hidden { display: none !important; }

.anim-in {
  animation: edge-fade-up 180ms var(--ease-out) backwards;
}
.anim-d1 { animation-delay: 28ms; }
.anim-d2 { animation-delay: 56ms; }
.anim-d3 { animation-delay: 84ms; }

@keyframes edge-fade-up {
  from { opacity: 0; transform: translateY(6px); }
  to { opacity: 1; transform: none; }
}
@keyframes edge-pop-in {
  from { opacity: 0; transform: translateY(-4px) scale(0.97); }
  to { opacity: 1; transform: none; }
}
@keyframes edge-pop-out {
  from { opacity: 1; transform: translateY(0) scale(1); }
  to { opacity: 0; transform: translateY(-4px) scale(0.97); }
}
@keyframes edge-modal-in {
  from { opacity: 0; transform: translateY(8px) scale(0.98); }
  to { opacity: 1; transform: none; }
}
@keyframes edge-modal-out {
  from { opacity: 1; transform: translateY(0) scale(1); }
  to { opacity: 0; transform: translateY(8px) scale(0.98); }
}
@keyframes edge-sheet-in {
  from { opacity: 0.92; transform: translateY(100%); }
  to { opacity: 1; transform: translateY(0); }
}
@keyframes edge-sheet-out {
  from { opacity: 1; transform: translateY(var(--sheet-drag-y, 0px)); }
  to { opacity: 0.92; transform: translateY(100%); }
}
@keyframes edge-skel-sweep {
  0% { background-position: 100% 0; }
  100% { background-position: -100% 0; }
}
@keyframes edge-text-shimmer {
  0% { background-position: 100% 0; }
  100% { background-position: -100% 0; }
}
@keyframes edge-content-in {
  from { opacity: 0; }
  to { opacity: 1; }
}
@keyframes edge-backdrop-in {
  from { opacity: 0; }
  to { opacity: 1; }
}
@keyframes edge-backdrop-out {
  from { opacity: 1; }
  to { opacity: 0; }
}

@media (max-width: 680px) {
  .wrap {
    padding: calc(env(safe-area-inset-top) + 16px) max(16px, env(safe-area-inset-right)) max(32px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left));
  }
  .wrap-wide {
    padding: calc(env(safe-area-inset-top) + 14px) max(16px, env(safe-area-inset-right)) max(48px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left));
  }
  .card { padding: 16px; }
  .stats-grid { grid-template-columns: repeat(3, 1fr); gap: 8px; }
  .stat-card { padding: 12px 10px; gap: 4px; }
  .stat-head .ui-icon { width: 12px; height: 12px; }
  .stat-label { font-size: 11px; }
  .stat-val { font-size: 15px; }
  select.lang-select { height: 38px; font-size: 14px; }
  button.account-capsule { height: 36px; }
  input { font-size: 16px; }
  button, .btn { height: 38px; padding: 0 14px; font-size: 13px; }
  button.pill { height: 32px; }
  button.link-btn, a.link-btn { height: auto; padding: 0; }
  button.menu-danger { height: 36px; }
  /* Edge-to-edge divider list (zero nested double box -> 1px exact right baseline alignment) */
  .table-wrap { overflow-x: visible; }
  table.responsive-table,
  table.responsive-table tbody { display: block; width: 100%; }
  table.responsive-table thead { display: none; }
  table.responsive-table tbody tr {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 8px 12px;
    padding: 14px 0;
    margin: 0;
    border: none;
    border-bottom: 1px solid var(--border);
    border-radius: 0;
    background: transparent;
  }
  table.responsive-table tbody tr:first-child { padding-top: 4px; }
  table.responsive-table tbody tr:last-child { border-bottom: none; padding-bottom: 0; }
  table.responsive-table tbody tr.empty-row {
    display: block;
    border-bottom: none;
    padding: 8px 0 2px;
  }
  table.responsive-table tbody tr.empty-row td {
    text-align: left;
    padding: 0;
  }
  table.responsive-table td {
    display: block;
    padding: 0;
    border: none;
    text-align: left;
  }
  table.responsive-table tbody tr:last-child td { padding-bottom: 0; }
  table.responsive-table td.cell-head {
    grid-column: 1;
    grid-row: 1;
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }
  table.responsive-table td.cell-status {
    grid-column: 2;
    grid-row: 1;
    justify-self: end;
    align-self: center;
  }
  table.responsive-table td.cell-meta {
    grid-column: 1 / -1;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    font-size: 13px;
  }
  table.responsive-table td.cell-meta::before {
    content: attr(data-label);
    color: var(--muted);
    font-size: 12px;
    flex-shrink: 0;
  }
  table.responsive-table td.cell-meta .usage-cell {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
  }
  table.responsive-table td.cell-actions {
    grid-column: 1 / -1;
    margin-top: 4px;
    padding-top: 2px;
    text-align: right;
  }
  table.responsive-table td.cell-actions .actions {
    flex-wrap: wrap;
    justify-content: flex-end;
  }
  /* Bottom Sheet modal on mobile with depth scaling & swipe-down support */
  dialog {
    margin: auto 0 0 0;
    width: 100vw;
    max-width: 100vw;
    max-height: 90dvh;
    border-radius: 18px 18px 0 0;
    border-left: none;
    border-right: none;
    border-bottom: none;
    padding-bottom: env(safe-area-inset-bottom);
    transition: transform 200ms var(--ease-out);
  }
  dialog[open] {
    animation: edge-sheet-in 220ms var(--ease-out);
  }
  dialog.is-closing {
    animation: edge-sheet-out 180ms var(--ease-out) forwards;
  }
  dialog.is-dragging {
    transition: none;
  }
  .dialog-handle {
    display: block;
    width: 36px;
    height: 4px;
    border-radius: 999px;
    background: var(--border);
    margin: 10px auto 2px;
  }
  .dialog-body { padding: 12px 16px 20px; }
  label.check-row { min-height: 40px; font-size: 14px; }
  label.check-row input[type="checkbox"] { width: 18px; height: 18px; }
  .menu-inner { gap: 12px; }
  .menu-row select.lang-select {
    height: 36px;
    min-width: 128px;
    font-size: 14px;
  }
}

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-delay: 0ms !important;
    transition-duration: 0.01ms !important;
  }
  body.has-modal main,
  body:has(dialog[open]:not(.is-closing)) main {
    transform: none;
  }
  .shimmer-text,
  button.primary.is-shimmering .btn-label {
    background: none;
    -webkit-text-fill-color: currentColor;
  }
  .qr-wait-overlay {
    background: rgba(128, 128, 128, 0.08);
  }
}
`;

const CLIENT_CRYPTO_AND_QR_SCRIPT = `
<script>
(function() {
  const te = new TextEncoder();
  const td = new TextDecoder();
  const PROTOCOL_VERSION = ${PROTOCOL_VERSION};
  const KDF_ITERATIONS = ${PBKDF2_ITERATIONS};
  const ENVELOPE_VER = ${JSON.stringify(ENVELOPE_VERSION)};
  const AUTH_INFO = ${JSON.stringify(HKDF_INFO_AUTH)};
  const VAULT_INFO = ${JSON.stringify(HKDF_INFO_VAULT)};
  const KEY_CHECK_PLAIN = ${JSON.stringify(KEY_CHECK_PLAINTEXT)};
  const KEY_CHECK_AAD = ${JSON.stringify(KEY_CHECK_AAD)};
  const WRAP_AAD = ${JSON.stringify(WRAP_VAULT_KEY_AAD)};
  const PAIRING_PREFIX = ${JSON.stringify(PAIRING_PAYLOAD_PREFIX)};
  const DEEP_LINK_ACTION = ${JSON.stringify(DEEP_LINK_ACTION)};
  const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

  function toB64Url(bytes) {
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/g, '');
  }
  function fromB64Url(str) {
    const pad = str.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (str.length % 4)) % 4);
    const bin = atob(pad);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function randomBytes(len) {
    const b = new Uint8Array(len);
    crypto.getRandomValues(b);
    return b;
  }
  function encodeBase32(bytes) {
    let bits = 0, value = 0, out = '';
    for (let i = 0; i < bytes.length; i++) {
      value = (value << 8) | bytes[i];
      bits += 8;
      while (bits >= 5) {
        out += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
        bits -= 5;
      }
    }
    if (bits > 0) out += BASE32_ALPHABET[(value << (5 - bits)) & 31];
    return out;
  }
  function generateRecoveryKey() {
    const raw = randomBytes(32);
    const b32 = encodeBase32(raw);
    const formatted = b32.match(/.{1,4}/g).join('-');
    return { raw, formatted };
  }
  async function deriveMasterKeys(username, masterPassword, saltB64) {
    const normUser = username.trim().toLowerCase();
    const saltBytes = fromB64Url(saltB64);
    const pbkdf2Salt = te.encode(normUser + '\\0' + saltB64);
    const baseKey = await crypto.subtle.importKey('raw', te.encode(masterPassword), 'PBKDF2', false, ['deriveBits']);
    const masterBits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt: pbkdf2Salt, iterations: KDF_ITERATIONS, hash: 'SHA-256' },
      baseKey,
      256
    );
    const masterKey = new Uint8Array(masterBits);
    const hkdfKey = await crypto.subtle.importKey('raw', masterKey, 'HKDF', false, ['deriveBits']);
    const authBits = await crypto.subtle.deriveBits(
      { name: 'HKDF', hash: 'SHA-256', salt: saltBytes, info: te.encode(AUTH_INFO) },
      hkdfKey,
      256
    );
    const vaultBits = await crypto.subtle.deriveBits(
      { name: 'HKDF', hash: 'SHA-256', salt: saltBytes, info: te.encode(VAULT_INFO) },
      hkdfKey,
      256
    );
    const vaultKey = new Uint8Array(vaultBits);
    return {
      masterKey,
      authSecret: toB64Url(new Uint8Array(authBits)),
      vaultKeyBytes: vaultKey,
      vaultKeyB64: toB64Url(vaultKey),
    };
  }
  async function aesGcmEnvelopeEncrypt(keyBytes, plainBytes, aadStr) {
    const key = await crypto.subtle.importKey('raw', keyBytes, 'AES-GCM', false, ['encrypt']);
    const iv = randomBytes(12);
    const ct = new Uint8Array(await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, additionalData: te.encode(aadStr) },
      key,
      plainBytes
    ));
    return ENVELOPE_VER + '.' + toB64Url(iv) + '.' + toB64Url(ct);
  }
  async function aesGcmEnvelopeDecrypt(keyBytes, envelope, aadStr) {
    const parts = envelope.split('.');
    if (parts.length !== 3 || parts[0] !== ENVELOPE_VER) throw new Error('Bad envelope');
    const iv = fromB64Url(parts[1]);
    const ct = fromB64Url(parts[2]);
    const key = await crypto.subtle.importKey('raw', keyBytes, 'AES-GCM', false, ['decrypt']);
    return new Uint8Array(await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv, additionalData: te.encode(aadStr) },
      key,
      ct
    ));
  }
  async function createKeyCheck(vaultKeyBytes) {
    return aesGcmEnvelopeEncrypt(vaultKeyBytes, te.encode(KEY_CHECK_PLAIN), KEY_CHECK_AAD);
  }
  async function verifyKeyCheck(vaultKeyBytes, keyCheckToken) {
    try {
      const plain = await aesGcmEnvelopeDecrypt(vaultKeyBytes, keyCheckToken, KEY_CHECK_AAD);
      return td.decode(plain) === KEY_CHECK_PLAIN;
    } catch (_) {
      return false;
    }
  }
  async function wrapVaultKey(vaultKeyBytes, kekBytes) {
    return aesGcmEnvelopeEncrypt(kekBytes, vaultKeyBytes, WRAP_AAD);
  }
  function encodePairingPayload(obj) {
    const full = Object.assign({ version: PROTOCOL_VERSION }, obj);
    return PAIRING_PREFIX + toB64Url(te.encode(JSON.stringify(full)));
  }
  function buildPairingDeepLink(encodedPayload) {
    return 'obsidian://' + DEEP_LINK_ACTION + '?payload=' + encodeURIComponent(encodedPayload);
  }
  function isAndroidBrowser() {
    return typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent || '');
  }
  function toObsidianLaunchHref(obsidianUri) {
    if (typeof obsidianUri !== 'string' || !obsidianUri.startsWith('obsidian://')) {
      return obsidianUri;
    }
    if (!isAndroidBrowser()) {
      return obsidianUri;
    }
    return 'intent://' + obsidianUri.slice('obsidian://'.length) + '#Intent;scheme=obsidian;package=md.obsidian;end';
  }
  function launchObsidianUri(obsidianUri) {
    if (typeof document === 'undefined') return;
    const href = toObsidianLaunchHref(obsidianUri);
    const a = document.createElement('a');
    a.href = href;
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { a.remove(); }, 1000);
  }
  function upgradeObsidianLinks() {
    if (typeof document === 'undefined' || !isAndroidBrowser()) return;
    document.querySelectorAll('a[data-obsidian-href]').forEach((el) => {
      const raw = el.getAttribute('data-obsidian-href');
      if (raw) el.setAttribute('href', toObsidianLaunchHref(raw));
    });
  }
  function buildPairingLandingUrl(input) {
    const origin = String(input.serverUrl || '').replace(/\\/+$/, '');
    const code = encodeURIComponent(String(input.pairingCode || '').trim());
    const vk = encodeURIComponent(String(input.vaultKey || '').trim());
    const userPart = input.username ? '&u=' + encodeURIComponent(String(input.username).trim()) : '';
    return origin + '/p/' + code + '#k=' + vk + userPart;
  }

  // Pure-JS ISO/IEC 18004 QR Code (Byte mode, ECC-L, Version 1..14) SVG renderer
  const QR_TOTAL_CW = [0,26,44,70,100,134,172,196,242,292,346,404,466,532,581];
  const QR_ECC_CW =   [0, 7,10,15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30];
  const QR_BLOCKS =   [0, 1, 1, 1,  1,  1,  2,  2,  2,  2,  4,  4,  4,  4,  4];
  const QR_ALIGN = [
    [],[],[6,18],[6,22],[6,26],[6,30],[6,34],
    [6,22,38],[6,24,42],[6,26,46],[6,28,50],[6,30,54],[6,32,58],[6,34,62],[6,26,46,66]
  ];

  const GF_EXP = new Uint8Array(512);
  const GF_LOG = new Uint8Array(256);
  (function initGF() {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      GF_EXP[i] = x;
      GF_LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
  })();
  function gfMul(a, b) { return (a === 0 || b === 0) ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]]; }
  function rsGenPoly(deg) {
    let p = [1];
    for (let i = 0; i < deg; i++) {
      const next = new Array(p.length + 1).fill(0);
      const root = GF_EXP[i];
      for (let j = 0; j < p.length; j++) {
        next[j] ^= p[j];
        next[j + 1] ^= gfMul(p[j], root);
      }
      p = next;
    }
    return p;
  }
  function rsEncode(data, eccLen) {
    const gen = rsGenPoly(eccLen);
    const res = new Uint8Array(eccLen);
    for (let i = 0; i < data.length; i++) {
      const factor = data[i] ^ res[0];
      res.copyWithin(0, 1);
      res[eccLen - 1] = 0;
      for (let j = 0; j < eccLen; j++) res[j] ^= gfMul(gen[j + 1], factor);
    }
    return res;
  }
  function makeQrSvg(text, px) {
    const bytes = te.encode(text);
    let ver = 0;
    for (let v = 1; v <= 14; v++) {
      const dataCap = QR_TOTAL_CW[v] - QR_ECC_CW[v] * QR_BLOCKS[v];
      const hdrBits = 4 + (v < 10 ? 8 : 16);
      if (Math.ceil((hdrBits + bytes.length * 8) / 8) <= dataCap) { ver = v; break; }
    }
    if (!ver) return '';
    const size = ver * 4 + 17;
    const totalCw = QR_TOTAL_CW[ver];
    const eccPerBlock = QR_ECC_CW[ver];
    const blocks = QR_BLOCKS[ver];
    const dataCw = totalCw - eccPerBlock * blocks;

    const bits = [];
    const pushBits = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
    pushBits(0b0100, 4);
    pushBits(bytes.length, ver < 10 ? 8 : 16);
    for (const b of bytes) pushBits(b, 8);
    const maxBits = dataCw * 8;
    for (let i = 0; i < 4 && bits.length < maxBits; i++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);
    const cw = [];
    for (let i = 0; i < bits.length; i += 8) {
      let b = 0;
      for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
      cw.push(b);
    }
    let padIdx = 0;
    while (cw.length < dataCw) cw.push(padIdx++ % 2 === 0 ? 0xec : 0x11);

    const shortLen = Math.floor(dataCw / blocks);
    const numLong = dataCw % blocks;
    const numShort = blocks - numLong;
    const dBlocks = [], eBlocks = [];
    let offset = 0;
    for (let b = 0; b < blocks; b++) {
      const len = shortLen + (b >= numShort ? 1 : 0);
      const slice = cw.slice(offset, offset + len);
      offset += len;
      dBlocks.push(slice);
      eBlocks.push(Array.from(rsEncode(slice, eccPerBlock)));
    }
    const finalCw = [];
    for (let i = 0; i < shortLen + 1; i++) {
      for (let b = 0; b < blocks; b++) if (i < dBlocks[b].length) finalCw.push(dBlocks[b][i]);
    }
    for (let i = 0; i < eccPerBlock; i++) {
      for (let b = 0; b < blocks; b++) finalCw.push(eBlocks[b][i]);
    }

    const m = Array.from({ length: size }, () => new Uint8Array(size));
    const setRes = (r, c, dark) => {
      if (r >= 0 && r < size && c >= 0 && c < size) m[r][c] = (dark ? 2 : 1) | 4;
    };
    const drawFinder = (tr, tc) => {
      for (let r = -1; r <= 7; r++) {
        for (let c = -1; c <= 7; c++) {
          const dark = (r >= 0 && r <= 6 && c >= 0 && c <= 6) &&
            (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
          setRes(tr + r, tc + c, dark);
        }
      }
    };
    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);
    for (let i = 8; i < size - 8; i++) {
      setRes(6, i, i % 2 === 0);
      setRes(i, 6, i % 2 === 0);
    }
    const aligns = QR_ALIGN[ver];
    for (const r of aligns) {
      for (const c of aligns) {
        if ((m[r][c] & 4) !== 0) continue;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            setRes(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
          }
        }
      }
    }
    for (let i = 0; i < 9; i++) {
      if (i !== 6) { setRes(8, i, false); setRes(i, 8, false); }
    }
    for (let i = 0; i < 8; i++) {
      setRes(8, size - 1 - i, false);
      setRes(size - 1 - i, 8, false);
    }
    setRes(size - 8, 8, true);
    if (ver >= 7) {
      let rem = ver;
      for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
      const vInfo = (ver << 12) | rem;
      for (let i = 0; i < 18; i++) {
        const dark = ((vInfo >>> i) & 1) === 1;
        const r = Math.floor(i / 3), c = size - 11 + (i % 3);
        setRes(r, c, dark);
        setRes(c, r, dark);
      }
    }

    const bitStream = [];
    for (const byte of finalCw) for (let i = 7; i >= 0; i--) bitStream.push((byte >>> i) & 1);
    let bi = 0, up = true;
    for (let col = size - 1; col >= 1; col -= 2) {
      if (col === 6) col = 5;
      for (let step = 0; step < size; step++) {
        const r = up ? size - 1 - step : step;
        for (let dx = 0; dx < 2; dx++) {
          const c = col - dx;
          if ((m[r][c] & 4) !== 0) continue;
          const bit = bi < bitStream.length ? bitStream[bi++] : 0;
          const masked = ((r + c) % 2 === 0) ? (bit ^ 1) : bit;
          m[r][c] = masked ? 2 : 1;
        }
      }
      up = !up;
    }

    const fmt = 0x77c4; // ECC-L + Mask 0
    const fmtBit = (i) => ((fmt >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) setRes(8, i, fmtBit(14 - i));
    setRes(8, 7, fmtBit(8));
    setRes(8, 8, fmtBit(7));
    setRes(7, 8, fmtBit(6));
    for (let i = 0; i <= 5; i++) setRes(5 - i, 8, fmtBit(5 - i));
    for (let i = 0; i < 8; i++) setRes(8, size - 1 - i, fmtBit(i));
    for (let i = 0; i < 7; i++) setRes(size - 7 + i, 8, fmtBit(14 - i));

    const quiet = 3;
    const total = size + quiet * 2;
    let paths = '';
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if ((m[r][c] & 3) === 2) {
          paths += 'M' + (c + quiet) + ',' + (r + quiet) + 'h1v1h-1z';
        }
      }
    }
    const dim = px || 210;
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + dim + '" height="' + dim + '" viewBox="0 0 ' + total + ' ' + total + '" shape-rendering="crispEdges"><rect width="' + total + '" height="' + total + '" fill="#fff"/><path d="' + paths + '" fill="#111"/></svg>';
  }

  window.EdgeSyncCrypto = {
    toB64Url,
    fromB64Url,
    randomBytes,
    generateRecoveryKey,
    deriveMasterKeys,
    createKeyCheck,
    verifyKeyCheck,
    wrapVaultKey,
    encodePairingPayload,
    buildPairingDeepLink,
    isAndroidBrowser,
    toObsidianLaunchHref,
    launchObsidianUri,
    upgradeObsidianLinks,
    buildPairingLandingUrl,
    makeQrSvg,
  };
  upgradeObsidianLinks();
})();
</script>
`;

function renderInstantI18nAndSwScript(locale: ServerLocale, titleKey: keyof ServerTranslations): string {
  return `
<script>
(function() {
  window.__EDGE_SYNC_I18N__ = ${safeJsonForScript(SERVER_TRANSLATIONS)};
  window.__EDGE_SYNC_LOCALE__ = ${JSON.stringify(locale)};
  window.__EDGE_SYNC_TITLE_KEY__ = ${JSON.stringify(titleKey)};

  function fmt(str, vars) {
    if (!vars) return str;
    return String(str).replace(/\\{([a-zA-Z0-9_]+)\\}/g, function(_, k) {
      return vars[k] !== undefined ? String(vars[k]) : '{' + k + '}';
    });
  }

  window.__EDGE_SYNC_DICT__ = function() {
    var all = window.__EDGE_SYNC_I18N__ || {};
    return all[window.__EDGE_SYNC_LOCALE__] || all.en || {};
  };

  window.__EDGE_SYNC_T__ = function(key, vars) {
    var dict = window.__EDGE_SYNC_DICT__();
    var raw = dict[key] !== undefined ? dict[key] : key;
    return fmt(raw, vars);
  };

  // 0ms zero-reload instant language switcher (persists cookie silently in background)
  window.__EDGE_SYNC_SET_LOCALE__ = function(lang) {
    var all = window.__EDGE_SYNC_I18N__ || {};
    if (!all[lang]) return;
    window.__EDGE_SYNC_LOCALE__ = lang;
    var dict = all[lang];
    document.documentElement.lang = dict.htmlLang || lang;
    if (window.__EDGE_SYNC_TITLE_KEY__ && dict[window.__EDGE_SYNC_TITLE_KEY__]) {
      document.title = dict[window.__EDGE_SYNC_TITLE_KEY__];
    }
    document.querySelectorAll('[data-i18n]').forEach(function(el) {
      var key = el.getAttribute('data-i18n');
      if (!key || dict[key] === undefined) return;
      var varsAttr = el.getAttribute('data-i18n-vars');
      var vars = null;
      if (varsAttr) { try { vars = JSON.parse(varsAttr); } catch (_) {} }
      el.textContent = fmt(dict[key], vars);
    });
    document.querySelectorAll('[data-i18n-label]').forEach(function(el) {
      var key = el.getAttribute('data-i18n-label');
      if (key && dict[key] !== undefined) el.setAttribute('data-label', dict[key]);
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach(function(el) {
      var key = el.getAttribute('data-i18n-placeholder');
      if (key && dict[key] !== undefined) el.setAttribute('placeholder', dict[key]);
    });
    document.querySelectorAll('[data-i18n-title]').forEach(function(el) {
      var key = el.getAttribute('data-i18n-title');
      if (key && dict[key] !== undefined) el.setAttribute('title', dict[key]);
    });
    document.querySelectorAll('[data-lang-select]').forEach(function(sel) {
      if (sel.value !== lang) sel.value = lang;
    });
    document.cookie = ${JSON.stringify(LANG_COOKIE_NAME)} + '=' + encodeURIComponent(lang) + '; Path=/; SameSite=Lax; Max-Age=31536000';
    try {
      var u = new URL(window.location.href);
      if (u.searchParams.has('lang')) {
        u.searchParams.delete('lang');
        window.history.replaceState(null, '', u.pathname + u.search + u.hash);
      }
    } catch (_) {}
    window.dispatchEvent(new CustomEvent('edge-sync-locale-change', { detail: { locale: lang } }));
  };

  document.querySelectorAll('[data-lang-select]').forEach(function(sel) {
    sel.addEventListener('change', function() {
      window.__EDGE_SYNC_SET_LOCALE__(sel.value);
    });
  });

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function() {
      navigator.serviceWorker.register('/sw.js').catch(function() {});
    });
  }
})();
</script>
`;
}

function renderLangSelect(locale: ServerLocale, id?: string): string {
  const options = SERVER_LOCALES.map((loc) => {
    const selected = loc === locale ? ' selected' : '';
    return `<option value="${loc}"${selected}>${escapeHtml(LOCALE_NATIVE_LABELS[loc])}</option>`;
  }).join('');
  return `<select${id ? ` id="${id}"` : ''} class="lang-select" data-lang-select aria-label="Language">${options}</select>`;
}

function renderPublicTopBar(title: string, locale: ServerLocale): string {
  return `<div class="top-bar anim-in">
    <div class="top-brand">
      ${ICON_BRAND}
      <h1>${escapeHtml(title)}</h1>
    </div>
    <div class="top-controls">
      ${renderLangSelect(locale)}
    </div>
  </div>`;
}

function renderPullToRefreshScript(): string {
  return `
<script>
(function() {
  var ind = document.getElementById('ptr-indicator');
  if (!ind) return;
  var ring = ind.querySelector('.ptr-ring');
  var startY = 0;
  var startX = 0;
  var pullY = 0;
  var active = false;
  var refreshing = false;
  var THRESHOLD = 58;

  function resetIndicator() {
    ind.classList.remove('is-pulling', 'is-ready', 'is-refreshing');
    ind.style.opacity = '';
    ind.style.transform = '';
    if (ring) ring.style.transform = '';
  }

  function canPull() {
    if (refreshing) return false;
    if (typeof window.__EDGE_SYNC_REFRESH__ !== 'function') return false;
    if (window.scrollY > 0) return false;
    if (document.body.classList.contains('has-modal')) return false;
    return true;
  }

  document.addEventListener('touchstart', function(e) {
    if (e.touches.length !== 1 || !canPull()) return;
    var t = e.target;
    if (t && t.closest && t.closest('dialog, .account-menu, input, textarea, select')) return;
    startY = e.touches[0].clientY;
    startX = e.touches[0].clientX;
    pullY = 0;
    active = true;
  }, { passive: true });

  document.addEventListener('touchmove', function(e) {
    if (!active || e.touches.length !== 1) return;
    if (window.scrollY > 0) { active = false; resetIndicator(); return; }
    var dy = e.touches[0].clientY - startY;
    var dx = Math.abs(e.touches[0].clientX - startX);
    if (dy <= 6 || (pullY === 0 && dx > dy)) {
      if (pullY > 0) { pullY = 0; resetIndicator(); }
      return;
    }
    if (e.cancelable) e.preventDefault();
    pullY = Math.min(84, dy * 0.44);
    var ratio = Math.min(1, pullY / THRESHOLD);
    ind.classList.add('is-pulling');
    ind.classList.toggle('is-ready', pullY >= THRESHOLD);
    ind.style.opacity = String(Math.min(1, ratio * 1.15));
    ind.style.transform = 'translate(-50%, ' + (-24 + pullY * 0.54).toFixed(1) + 'px) scale(' + (0.86 + ratio * 0.14).toFixed(3) + ')';
    if (ring) ring.style.transform = 'rotate(' + Math.round(pullY * 4.5) + 'deg)';
  }, { passive: false });

  document.addEventListener('touchend', function() {
    if (!active) return;
    active = false;
    ind.classList.remove('is-pulling');
    if (pullY >= THRESHOLD && typeof window.__EDGE_SYNC_REFRESH__ === 'function') {
      refreshing = true;
      ind.style.opacity = '';
      ind.style.transform = '';
      if (ring) ring.style.transform = '';
      ind.classList.add('is-refreshing');
      var startedAt = Date.now();
      Promise.resolve()
        .then(function() { return window.__EDGE_SYNC_REFRESH__(); })
        .catch(function() {})
        .finally(function() {
          var remain = Math.max(0, 280 - (Date.now() - startedAt));
          setTimeout(function() {
            refreshing = false;
            resetIndicator();
          }, remain);
        });
    } else {
      resetIndicator();
    }
    pullY = 0;
  }, { passive: true });
})();
</script>
`;
}

function layout(
  title: string,
  titleKey: keyof ServerTranslations,
  body: string,
  locale: ServerLocale,
  wide = false,
): string {
  const t = getTranslations(locale);
  return `<!doctype html>
<html lang="${escapeHtml(t.htmlLang)}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <meta name="theme-color" content="#fafafa" media="(prefers-color-scheme: light)" />
  <meta name="theme-color" content="#0c0d0f" media="(prefers-color-scheme: dark)" />
  <meta name="apple-mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-status-bar-style" content="default" />
  <meta name="apple-mobile-web-app-title" content="Edge Sync" />
  <link rel="manifest" href="/manifest.webmanifest" />
  <link rel="icon" type="image/svg+xml" href="/icon.svg" />
  <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
  <title>${escapeHtml(title)}</title>
  <style>${BASE_STYLES}</style>
</head>
<body>
  <div id="ptr-indicator" class="ptr-indicator" aria-hidden="true"><span class="ptr-ring"></span></div>
  <main class="${wide ? 'wrap-wide' : 'wrap'}">
    ${body}
  </main>
  ${renderPullToRefreshScript()}
  ${renderInstantI18nAndSwScript(locale, titleKey)}
</body>
</html>`;
}

export function renderBootstrapPage(locale: ServerLocale = 'zh-CN'): string {
  const t = getTranslations(locale);
  const body = `
  <div class="stack">
    ${renderPublicTopBar(t.appName, locale)}
    <section class="card stack" id="boot-card">
      <div>
        <h2 ${i18nAttr('bootHeading')}>${escapeHtml(t.bootHeading)}</h2>
        <p class="sub" ${i18nAttr('bootSub')}>${escapeHtml(t.bootSub)}</p>
      </div>
      <div id="msg" class="msg"></div>
      <form id="bootstrap-form" class="stack">
        <label>
          <span ${i18nAttr('bootUsernameLabel')}>${escapeHtml(t.bootUsernameLabel)}</span>
          <input id="username" name="username" autocomplete="username" placeholder="admin" required minlength="2" maxlength="32" />
        </label>
        <label>
          <span ${i18nAttr('bootPasswordLabel')}>${escapeHtml(t.bootPasswordLabel)}</span>
          <input id="password" name="password" type="password" autocomplete="new-password" required minlength="8" />
        </label>
        <label>
          <span ${i18nAttr('confirmPasswordLabel')}>${escapeHtml(t.confirmPasswordLabel)}</span>
          <input id="confirm" name="confirm" type="password" autocomplete="new-password" required minlength="8" />
        </label>
        <button type="submit" id="submit-btn" class="primary" ${i18nAttr('bootSubmit')}>${escapeHtml(t.bootSubmit)}</button>
      </form>
    </section>

    <section class="card stack hidden" id="rk-card">
      <div>
        <h2 ${i18nAttr('bootDoneHeading')}>${escapeHtml(t.bootDoneHeading)}</h2>
        <p class="sub" ${i18nAttr('bootDoneSub')}>${escapeHtml(t.bootDoneSub)}</p>
      </div>
      <div class="row-between">
        <h2 ${i18nAttr('recoveryKeyTitle')}>${escapeHtml(t.recoveryKeyTitle)}</h2>
        <button type="button" id="copy-rk" ${i18nAttr('copyRecoveryKey')}>${escapeHtml(t.copyRecoveryKey)}</button>
      </div>
      <div id="rk-text" class="recovery-box mono"></div>
      <a class="btn primary" href="/admin" ${i18nAttr('enterAdmin')}>${escapeHtml(t.enterAdmin)}</a>
    </section>
  </div>
  ${CLIENT_CRYPTO_AND_QR_SCRIPT}
  <script>
  (function() {
    const ADMIN_VK_KEY = ${JSON.stringify(ADMIN_VK_STORAGE_KEY)};
    const t = (k, v) => window.__EDGE_SYNC_T__(k, v);
    const form = document.getElementById('bootstrap-form');
    const msg = document.getElementById('msg');
    const btn = document.getElementById('submit-btn');
    function showErr(text) { msg.textContent = text; msg.className = 'msg show err'; }
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      msg.className = 'msg';
      const username = document.getElementById('username').value.trim().toLowerCase();
      const password = document.getElementById('password').value;
      const confirm = document.getElementById('confirm').value;
      if (password !== confirm) return showErr(t('passwordMismatch'));
      btn.disabled = true;
      btn.textContent = t('derivingKey');
      try {
        const salt = window.EdgeSyncCrypto.toB64Url(window.EdgeSyncCrypto.randomBytes(16));
        const derived = await window.EdgeSyncCrypto.deriveMasterKeys(username, password, salt);
        const keyCheck = await window.EdgeSyncCrypto.createKeyCheck(derived.vaultKeyBytes);
        const wrappedVaultKey = await window.EdgeSyncCrypto.wrapVaultKey(derived.vaultKeyBytes, derived.masterKey);
        const recovery = window.EdgeSyncCrypto.generateRecoveryKey();
        const recoveryWrappedVaultKey = await window.EdgeSyncCrypto.wrapVaultKey(derived.vaultKeyBytes, recovery.raw);

        const res = await fetch('/api/bootstrap', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username,
            authSecret: derived.authSecret,
            salt,
            keyCheck,
            wrappedVaultKey,
            recoveryWrappedVaultKey,
            deviceName: 'Admin Web',
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          showErr(data.error?.message || t('bootFailed'));
          btn.disabled = false;
          btn.textContent = t('bootSubmit');
          return;
        }
        try {
          sessionStorage.setItem(ADMIN_VK_KEY, JSON.stringify({ username, vaultKeyB64: derived.vaultKeyB64 }));
        } catch (_) {}
        document.getElementById('rk-text').textContent = recovery.formatted;
        document.getElementById('boot-card').classList.add('hidden');
        document.getElementById('rk-card').classList.remove('hidden');
        document.getElementById('copy-rk').onclick = async () => {
          await navigator.clipboard.writeText(recovery.formatted);
          document.getElementById('copy-rk').textContent = t('copied');
        };
      } catch (_) {
        showErr(t('cryptoError'));
        btn.disabled = false;
        btn.textContent = t('bootSubmit');
      }
    });
  })();
  </script>`;
  return layout(t.bootTitle, 'bootTitle', body, locale, false);
}

export function renderPortalPage(prefillUsername = '', locale: ServerLocale = 'zh-CN'): string {
  const t = getTranslations(locale);
  const safePrefill = escapeHtml(prefillUsername.trim().toLowerCase());
  const countdownInit = fmtT(t.pairCountdownPrefix, { s: PAIRING_TTL_SECONDS });
  const body = `
  <div class="stack">
    ${renderPublicTopBar(t.appName, locale)}
    <section class="card stack">
      <div>
        <p class="sub" style="margin:0" ${i18nAttr('portalSub')}>${escapeHtml(t.portalSub)}</p>
      </div>
      <div id="msg" class="msg"></div>

      <form id="login-form" class="stack" method="post" action="/api/auth/login">
        <label>
          <span ${i18nAttr('usernameLabel')}>${escapeHtml(t.usernameLabel)}</span>
          <input id="login-username" value="${safePrefill}" name="username" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="username" required />
        </label>
        <label>
          <span ${i18nAttr('masterPasswordLabel')}>${escapeHtml(t.masterPasswordLabel)}</span>
          <input id="login-password" name="password" type="password" autocomplete="current-password" required />
        </label>
        <label class="check-row">
          <input id="login-remember" name="rememberMe" type="checkbox" checked />
          <span ${i18nAttr('rememberMeLabel')}>${escapeHtml(t.rememberMeLabel)}</span>
        </label>
        <button type="submit" id="login-btn" class="primary num" ${i18nAttr('loginBtn')}>${escapeHtml(t.loginBtn)}</button>
      </form>

      <div id="pair-result" class="stack hidden">
        <div class="row-between">
          <strong id="pair-user"></strong>
          <span id="pair-usage" class="sub num"></span>
        </div>
        <a id="pair-deeplink" class="btn primary" href="#" ${i18nAttr('openObsidianPair')}>${escapeHtml(t.openObsidianPair)}</a>
        <p class="pair-hint-note" ${i18nAttr('pairActiveVaultNote')}>${escapeHtml(t.pairActiveVaultNote)}</p>
        <div id="pair-fallback" class="pair-fallback-box hidden">
          <span ${i18nAttr('pairFallbackHint')}>${escapeHtml(t.pairFallbackHint)}</span>
          <div class="row-end">
            <a class="btn" data-obsidian-href="${escapeHtml(`obsidian://show-plugin?id=${PLUGIN_ID}`)}" href="${escapeHtml(`obsidian://show-plugin?id=${PLUGIN_ID}`)}" ${i18nAttr('pairOpenPluginBtn')}>${escapeHtml(t.pairOpenPluginBtn)}</a>
          </div>
        </div>
        <div id="pair-qr" class="qr-box"></div>
        <div class="row-between">
          <span id="pair-countdown" class="sub num">${escapeHtml(countdownInit)}</span>
          <button type="button" id="copy-link" ${i18nAttr('copyPairLink')}>${escapeHtml(t.copyPairLink)}</button>
        </div>
        <p id="portal-copy-hint" class="pair-copy-hint hidden" ${i18nAttr('pairCopiedHint')}>${escapeHtml(t.pairCopiedHint)}</p>
      </div>
    </section>
  </div>
  ${CLIENT_CRYPTO_AND_QR_SCRIPT}
  <script>
  (function() {
    const ADMIN_VK_KEY = ${JSON.stringify(ADMIN_VK_STORAGE_KEY)};
    const t = (k, v) => window.__EDGE_SYNC_T__(k, v);
    const loginForm = document.getElementById('login-form');
    const pairResult = document.getElementById('pair-result');
    const msg = document.getElementById('msg');
    const btn = document.getElementById('login-btn');
    function showErr(txt) { msg.textContent = txt; msg.className = 'msg show err'; }
    function clearMsg() { msg.className = 'msg'; }
    function fmtBytes(b) {
      if (b >= 1073741824) return (b / 1073741824).toFixed(2) + ' GB';
      if (b >= 1048576) return (b / 1048576).toFixed(1) + ' MB';
      if (b >= 1024) return (b / 1024).toFixed(1) + ' KB';
      return b + ' B';
    }

    let lockTimer = null;
    let lockLeft = 0;
    function startRateLimitCooldown(seconds) {
      if (lockTimer) clearInterval(lockTimer);
      lockLeft = Math.max(1, Math.ceil(seconds));
      btn.disabled = true;
      btn.textContent = t('rateLimitedWait', { s: lockLeft });
      lockTimer = setInterval(() => {
        lockLeft -= 1;
        if (lockLeft <= 0) {
          clearInterval(lockTimer);
          lockTimer = null;
          btn.disabled = false;
          btn.textContent = t('loginBtn');
        } else {
          btn.textContent = t('rateLimitedWait', { s: lockLeft });
        }
      }, 1000);
    }

    let pairTimer = null;
    let pairDeadline = 0;
    function renderPairCountdown() {
      if (!pairDeadline) return;
      const cdEl = document.getElementById('pair-countdown');
      const left = Math.max(0, Math.ceil((pairDeadline - Date.now()) / 1000));
      if (left <= 0) {
        cdEl.textContent = t('pairExpiredHint');
        if (pairTimer) { clearInterval(pairTimer); pairTimer = null; }
      } else {
        cdEl.textContent = t('pairCountdownPrefix', { s: left });
      }
    }
    window.addEventListener('edge-sync-locale-change', () => {
      if (lockTimer && lockLeft > 0) btn.textContent = t('rateLimitedWait', { s: lockLeft });
      renderPairCountdown();
    });

    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearMsg();
      btn.disabled = true;
      btn.textContent = t('derivingKey');
      try {
        const username = document.getElementById('login-username').value.trim().toLowerCase();
        const password = document.getElementById('login-password').value;
        const saltRes = await fetch('/api/auth/salt?username=' + encodeURIComponent(username));
        const saltData = await saltRes.json();
        if (!saltRes.ok) {
          showErr(saltData.error?.message || t('loginFailed'));
          if (saltRes.status === 429 && saltData.error?.retryAfterSeconds) {
            startRateLimitCooldown(saltData.error.retryAfterSeconds);
          } else {
            btn.disabled = false;
            btn.textContent = t('loginBtn');
          }
          return;
        }

        const rememberMe = Boolean(document.getElementById('login-remember')?.checked);
        const derived = await window.EdgeSyncCrypto.deriveMasterKeys(username, password, saltData.salt);
        const loginRes = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, authSecret: derived.authSecret, deviceName: 'Web Portal', rememberMe }),
        });
        const loginData = await loginRes.json();
        if (!loginRes.ok) {
          showErr(loginData.error?.message || t('loginFailed'));
          if (loginRes.status === 429 && loginData.error?.retryAfterSeconds) {
            startRateLimitCooldown(loginData.error.retryAfterSeconds);
          } else {
            btn.disabled = false;
            btn.textContent = t('loginBtn');
          }
          return;
        }

        if (loginData.keyCheck) {
          const okKey = await window.EdgeSyncCrypto.verifyKeyCheck(derived.vaultKeyBytes, loginData.keyCheck);
          if (!okKey) {
            showErr(t('keyCheckFailed'));
            btn.disabled = false;
            btn.textContent = t('loginBtn');
            return;
          }
        }

        if (loginData.user?.role === 'admin') {
          try {
            sessionStorage.setItem(ADMIN_VK_KEY, JSON.stringify({
              username: loginData.user.username,
              vaultKeyB64: derived.vaultKeyB64,
            }));
          } catch (_) {}
          window.location.href = '/admin';
          return;
        }

        const pairRes = await fetch('/api/pairing/create', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + loginData.token },
          body: JSON.stringify({ deviceName: 'Web Portal' }),
        });
        const pairData = await pairRes.json();
        fetch('/api/auth/logout', {
          method: 'POST',
          headers: { 'Authorization': 'Bearer ' + loginData.token },
        }).catch(() => {});
        if (!pairRes.ok) {
          showErr(pairData.error?.message || t('pairCreateFailed'));
          btn.disabled = false;
          btn.textContent = t('loginBtn');
          return;
        }

        const encoded = window.EdgeSyncCrypto.encodePairingPayload({
          serverUrl: window.location.origin,
          pairingCode: pairData.pairingCode,
          username: loginData.user.username,
          vaultKey: derived.vaultKeyB64,
          expiresAt: pairData.expiresAt,
        });
        const deepLink = window.EdgeSyncCrypto.buildPairingDeepLink(encoded);
        const landingUrl = window.EdgeSyncCrypto.buildPairingLandingUrl({
          serverUrl: window.location.origin,
          pairingCode: pairData.pairingCode,
          vaultKey: derived.vaultKeyB64,
          username: loginData.user.username,
        });

        document.getElementById('pair-user').textContent = loginData.user.username + '@' + window.location.host;
        document.getElementById('pair-usage').textContent = fmtBytes(loginData.user.usedBytes || 0) + ' / ' + fmtBytes(loginData.user.quotaBytes);
        const portalDeepLinkBtn = document.getElementById('pair-deeplink');
        const portalFallbackEl = document.getElementById('pair-fallback');
        const portalCopyHintEl = document.getElementById('portal-copy-hint');
        portalDeepLinkBtn.href = window.EdgeSyncCrypto.toObsidianLaunchHref(deepLink);
        portalDeepLinkBtn.onclick = () => {
          portalDeepLinkBtn.textContent = t('pairSendingObsidian');
          setTimeout(() => {
            if (document.visibilityState === 'visible') {
              portalDeepLinkBtn.textContent = t('openObsidianPair');
              portalFallbackEl.classList.remove('hidden');
            }
          }, 2000);
        };
        document.getElementById('pair-qr').innerHTML = window.EdgeSyncCrypto.makeQrSvg(landingUrl, 200);
        document.getElementById('login-password').value = '';
        loginForm.classList.add('hidden');
        pairResult.classList.remove('hidden');

        document.getElementById('copy-link').onclick = async () => {
          await navigator.clipboard.writeText(landingUrl);
          document.getElementById('copy-link').textContent = t('copied');
          portalCopyHintEl.classList.remove('hidden');
        };
        if (pairTimer) clearInterval(pairTimer);
        pairDeadline = pairData.expiresAt;
        renderPairCountdown();
        pairTimer = setInterval(renderPairCountdown, 1000);
      } catch (_) {
        showErr(t('cryptoError'));
        btn.disabled = false;
        btn.textContent = t('loginBtn');
      }
    });
  })();
  </script>`;
  return layout(t.portalTitle, 'portalTitle', body, locale, false);
}

export function renderPairingLandingPage(params: {
  code: string;
  valid: boolean;
  expired: boolean;
  expiresAt?: number;
  origin: string;
  officialMarket: boolean;
  locale?: ServerLocale;
}): string {
  const locale = params.locale ?? 'zh-CN';
  const t = getTranslations(locale);

  if (!params.valid) {
    const reasonKey: keyof ServerTranslations = params.expired
      ? 'landingExpiredSub'
      : 'landingInvalidSub';
    const body = `
    <div class="stack">
      ${renderPublicTopBar(t.appName, locale)}
      <section class="card stack">
        <div>
          <h2 ${i18nAttr('landingInvalidHeading')}>${escapeHtml(t.landingInvalidHeading)}</h2>
          <p class="sub" ${i18nAttr(reasonKey)}>${escapeHtml(t[reasonKey])}</p>
        </div>
        <a class="btn" href="/" ${i18nAttr('backHome')}>${escapeHtml(t.backHome)}</a>
      </section>
    </div>`;
    return layout(t.landingTitle, 'landingTitle', body, locale, false);
  }

  const macLinuxCmd = `curl -fsSL ${params.origin}/install.sh | sh`;
  const windowsCmd = `irm ${params.origin}/install.ps1 | iex`;
  const officialPluginLink = `obsidian://show-plugin?id=${PLUGIN_ID}`;
  const bratPluginLink = 'obsidian://show-plugin?id=obsidian42-brat';
  const initLeft = params.expiresAt
    ? Math.max(0, Math.ceil((params.expiresAt - Date.now()) / 1000))
    : PAIRING_TTL_SECONDS;
  const countdownInit = fmtT(t.pairCountdownPrefix, { s: initLeft });

  const officialFlowHtml = `
      <div id="land-main" class="stack">
        <div id="wechat-warn" class="msg warn" ${i18nAttr('landingWechatWarn')}>${escapeHtml(t.landingWechatWarn)}</div>
        <div class="step-list">
          <div class="step-card" id="step-install">
            <div class="step-head">
              <span class="step-num" id="step1-badge">1</span>
              <span class="step-title" ${i18nAttr('landingStep1Title')}>${escapeHtml(t.landingStep1Title)}</span>
            </div>
            <p id="step1-note" class="step-note" ${i18nAttr('landingStep1Note')}>${escapeHtml(t.landingStep1Note)}</p>
            <a id="land-install-btn" class="btn" data-obsidian-href="${escapeHtml(officialPluginLink)}" href="${escapeHtml(officialPluginLink)}">${ICON_DOWNLOAD}<span ${i18nAttr('landingMobileOfficialBtn')}>${escapeHtml(t.landingMobileOfficialBtn)}</span></a>
          </div>

          <div class="step-card" id="step-pair">
            <div class="step-head">
              <span class="step-num">2</span>
              <span class="step-title" ${i18nAttr('landingStep2Title')}>${escapeHtml(t.landingStep2Title)}</span>
            </div>
            <p id="land-returned-hint" class="step-ready-hint hidden" ${i18nAttr('landingStep2Returned')}>${escapeHtml(t.landingStep2Returned)}</p>
            <a id="land-open-btn" class="btn primary" href="#">${ICON_ARROW_UP_RIGHT}<span id="land-open-label" ${i18nAttr('landingStep2Btn')}>${escapeHtml(t.landingStep2Btn)}</span></a>
            <p class="step-note" ${i18nAttr('pairActiveVaultNote')}>${escapeHtml(t.pairActiveVaultNote)}</p>
            <div id="land-fallback" class="pair-fallback-box hidden">
              <span ${i18nAttr('pairFallbackHint')}>${escapeHtml(t.pairFallbackHint)}</span>
            </div>
          </div>
        </div>

        <div class="row-between">
          <span id="land-countdown" class="sub num">${escapeHtml(countdownInit)}</span>
          <button type="button" id="land-copy-link" ${i18nAttr('copyPairLink')}>${escapeHtml(t.copyPairLink)}</button>
        </div>
        <p id="land-copy-hint" class="pair-copy-hint hidden" ${i18nAttr('pairCopiedHint')}>${escapeHtml(t.pairCopiedHint)}</p>

        <details class="fold hidden" id="first-time-install">
          <summary><span ${i18nAttr('landingManualFold')}>${escapeHtml(t.landingManualFold)}</span></summary>
          <div class="fold-body">
            <div id="guide-unix" class="stack hidden" style="gap:8px">
              <span class="step-note" ${i18nAttr('landingCliFold')}>${escapeHtml(t.landingCliFold)}</span>
              <div class="code-box mono">${escapeHtml(macLinuxCmd)}</div>
              <div class="row-end">
                <button type="button" data-copy-text="${escapeHtml(macLinuxCmd)}" ${i18nAttr('landingCopyCmd')}>${escapeHtml(t.landingCopyCmd)}</button>
              </div>
            </div>
            <div id="guide-win" class="stack hidden" style="gap:8px">
              <span class="step-note" ${i18nAttr('landingCliFold')}>${escapeHtml(t.landingCliFold)}</span>
              <div class="code-box mono">${escapeHtml(windowsCmd)}</div>
              <div class="row-end">
                <button type="button" data-copy-text="${escapeHtml(windowsCmd)}" ${i18nAttr('landingCopyCmd')}>${escapeHtml(t.landingCopyCmd)}</button>
              </div>
            </div>
          </div>
        </details>
      </div>`;

  const legacyBratFlowHtml = `
      <div id="land-main" class="stack">
        <div id="wechat-warn" class="msg warn" ${i18nAttr('landingWechatWarn')}>${escapeHtml(t.landingWechatWarn)}</div>
        <a id="land-open-btn" class="btn primary" href="#"><span id="land-open-label" ${i18nAttr('openObsidianPair')}>${escapeHtml(t.openObsidianPair)}</span></a>
        <p class="pair-hint-note" ${i18nAttr('pairActiveVaultNote')}>${escapeHtml(t.pairActiveVaultNote)}</p>
        <div id="land-fallback" class="pair-fallback-box hidden">
          <span ${i18nAttr('pairFallbackHint')}>${escapeHtml(t.pairFallbackHint)}</span>
        </div>
        <div class="row-between">
          <span id="land-countdown" class="sub num">${escapeHtml(countdownInit)}</span>
          <button type="button" id="land-copy-link" ${i18nAttr('copyPairLink')}>${escapeHtml(t.copyPairLink)}</button>
        </div>
        <p id="land-copy-hint" class="pair-copy-hint hidden" ${i18nAttr('pairCopiedHint')}>${escapeHtml(t.pairCopiedHint)}</p>

        <details class="fold" id="first-time-install">
          <summary><span ${i18nAttr('landingFirstTimeTitle')}>${escapeHtml(t.landingFirstTimeTitle)}</span></summary>
          <div class="fold-body">
            <div id="guide-unix" class="stack hidden" style="gap:10px">
              <p class="sub" style="margin:0" ${i18nAttr('landingMacLinuxStep1')}>${escapeHtml(t.landingMacLinuxStep1)}</p>
              <div class="code-box mono">${escapeHtml(macLinuxCmd)}</div>
              <div class="row-end">
                <button type="button" data-copy-text="${escapeHtml(macLinuxCmd)}" ${i18nAttr('landingCopyCmd')}>${escapeHtml(t.landingCopyCmd)}</button>
              </div>
              <p class="sub" style="margin:0" ${i18nAttr('landingStep2Return')}>${escapeHtml(t.landingStep2Return)}</p>
            </div>

            <div id="guide-win" class="stack hidden" style="gap:10px">
              <p class="sub" style="margin:0" ${i18nAttr('landingWindowsStep1')}>${escapeHtml(t.landingWindowsStep1)}</p>
              <div class="code-box mono">${escapeHtml(windowsCmd)}</div>
              <div class="row-end">
                <button type="button" data-copy-text="${escapeHtml(windowsCmd)}" ${i18nAttr('landingCopyCmd')}>${escapeHtml(t.landingCopyCmd)}</button>
              </div>
              <p class="sub" style="margin:0" ${i18nAttr('landingStep2Return')}>${escapeHtml(t.landingStep2Return)}</p>
            </div>

            <div id="guide-mobile" class="stack hidden" style="gap:10px">
              <p class="sub" style="margin:0" ${i18nAttr('landingMobileBratStep1')}>${escapeHtml(t.landingMobileBratStep1)}</p>
              <div class="code-box mono">${escapeHtml(GITHUB_REPO)}</div>
              <div class="row-between">
                <a class="btn" data-obsidian-href="${escapeHtml(bratPluginLink)}" href="${escapeHtml(bratPluginLink)}" ${i18nAttr('landingMobileBratOpenBtn')}>${escapeHtml(t.landingMobileBratOpenBtn)}</a>
                <button type="button" data-copy-text="${escapeHtml(GITHUB_REPO)}" ${i18nAttr('landingMobileBratCopyRepo')}>${escapeHtml(t.landingMobileBratCopyRepo)}</button>
              </div>
              <p class="sub" style="margin:0" ${i18nAttr('landingStep2Return')}>${escapeHtml(t.landingStep2Return)}</p>
            </div>

            <div class="row" style="gap:10px;padding-top:4px">
              <span class="sub" style="margin:0;font-size:12px" ${i18nAttr('landingSwitchPlatform')}>${escapeHtml(t.landingSwitchPlatform)}</span>
              <button type="button" class="link-btn" data-switch-os="unix">macOS / Linux</button>
              <button type="button" class="link-btn" data-switch-os="win">Windows</button>
              <button type="button" class="link-btn" data-switch-os="mobile">iOS / Android</button>
            </div>
          </div>
        </details>
      </div>`;

  const body = `
  <div class="stack">
    ${renderPublicTopBar(t.appName, locale)}
    <section class="card stack anim-in anim-d1">
      <div>
        <h2 ${i18nAttr('landingHeading')}>${escapeHtml(t.landingHeading)}</h2>
        <p class="sub" ${i18nAttr('landingSub')}>${escapeHtml(t.landingSub)}</p>
      </div>
      <div id="land-msg" class="msg"></div>
      ${params.officialMarket ? officialFlowHtml : legacyBratFlowHtml}
    </section>
  </div>
  ${CLIENT_CRYPTO_AND_QR_SCRIPT}
  <script>
  (function() {
    const CODE = ${JSON.stringify(params.code)};
    const EXPIRES_AT = ${Number(params.expiresAt ?? Date.now() + PAIRING_TTL_SECONDS * 1000)};
    const OFFICIAL_MARKET = ${params.officialMarket ? 'true' : 'false'};
    const t = (k, v) => window.__EDGE_SYNC_T__(k, v);

    const msgEl = document.getElementById('land-msg');
    const wechatWarnEl = document.getElementById('wechat-warn');
    const openBtn = document.getElementById('land-open-btn');
    const openLabelEl = document.getElementById('land-open-label');
    const fallbackEl = document.getElementById('land-fallback');
    const copyHintEl = document.getElementById('land-copy-hint');
    const cdEl = document.getElementById('land-countdown');
    const installDetails = document.getElementById('first-time-install');
    const installBtn = document.getElementById('land-install-btn');
    const stepInstallCard = document.getElementById('step-install');
    const step1Badge = document.getElementById('step1-badge');
    const stepPairCard = document.getElementById('step-pair');
    const returnedHint = document.getElementById('land-returned-hint');

    const ua = navigator.userAgent || '';
    if (wechatWarnEl && /MicroMessenger/i.test(ua)) {
      wechatWarnEl.classList.add('show');
    }

    const hashStr = window.location.hash.startsWith('#') ? window.location.hash.slice(1) : window.location.hash;
    const hashParams = new URLSearchParams(hashStr);
    const vaultKey = (hashParams.get('k') || '').trim();
    const username = (hashParams.get('u') || '').trim();

    function detectPlatform() {
      if (/iPhone|iPad|iPod|Android/i.test(ua)) return 'mobile';
      if (/Windows/i.test(ua)) return 'win';
      return 'unix';
    }
    const platformKind = detectPlatform();
    if (OFFICIAL_MARKET && installDetails && platformKind !== 'mobile') {
      installDetails.classList.remove('hidden');
    }
    function selectPlatform(kind) {
      ['unix', 'win', 'mobile'].forEach((k) => {
        const el = document.getElementById('guide-' + k);
        if (el) el.classList.toggle('hidden', k !== kind);
      });
      document.querySelectorAll('[data-switch-os]').forEach((b) => {
        b.classList.toggle('active', b.getAttribute('data-switch-os') === kind);
      });
    }
    selectPlatform(platformKind);
    document.querySelectorAll('[data-switch-os]').forEach((b) => {
      b.addEventListener('click', () => selectPlatform(b.getAttribute('data-switch-os')));
    });

    document.querySelectorAll('[data-copy-text]').forEach((b) => {
      b.addEventListener('click', async () => {
        await navigator.clipboard.writeText(b.getAttribute('data-copy-text') || '');
        b.textContent = t('copied');
      });
    });

    let clickedInstall = false;
    if (installBtn) {
      installBtn.addEventListener('click', () => { clickedInstall = true; });
      document.addEventListener('visibilitychange', () => {
        if (clickedInstall && document.visibilityState === 'visible') {
          if (stepInstallCard) stepInstallCard.classList.add('is-done');
          if (step1Badge) step1Badge.textContent = '✓';
          if (stepPairCard) stepPairCard.classList.add('is-ready');
          if (returnedHint) returnedHint.classList.remove('hidden');
        }
      });
    }

    if (!vaultKey) {
      msgEl.textContent = t('landingMissingKey');
      msgEl.className = 'msg show err';
      openBtn.classList.add('hidden');
      window.addEventListener('edge-sync-locale-change', () => {
        msgEl.textContent = t('landingMissingKey');
      });
      return;
    }

    const encoded = window.EdgeSyncCrypto.encodePairingPayload({
      serverUrl: window.location.origin,
      pairingCode: CODE,
      vaultKey: vaultKey,
      ...(username ? { username: username } : {}),
      expiresAt: EXPIRES_AT,
    });
    const deepLink = window.EdgeSyncCrypto.buildPairingDeepLink(encoded);
    openBtn.href = window.EdgeSyncCrypto.toObsidianLaunchHref(deepLink);

    let openFallbackTimer = null;
    openBtn.addEventListener('click', () => {
      if (openFallbackTimer) clearTimeout(openFallbackTimer);
      if (openLabelEl) openLabelEl.textContent = t('pairSendingObsidian');
      openFallbackTimer = setTimeout(() => {
        openFallbackTimer = null;
        if (document.visibilityState === 'visible') {
          if (openLabelEl) openLabelEl.textContent = t(OFFICIAL_MARKET ? 'landingStep2Btn' : 'openObsidianPair');
          if (fallbackEl) fallbackEl.classList.remove('hidden');
        }
      }, 2000);
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden' && openFallbackTimer) {
        clearTimeout(openFallbackTimer);
        openFallbackTimer = null;
      } else if (document.visibilityState === 'visible' && openLabelEl) {
        openLabelEl.textContent = t(OFFICIAL_MARKET ? 'landingStep2Btn' : 'openObsidianPair');
      }
    });

    document.getElementById('land-copy-link').onclick = async () => {
      await navigator.clipboard.writeText(window.location.href);
      document.getElementById('land-copy-link').textContent = t('copied');
      if (copyHintEl) copyHintEl.classList.remove('hidden');
    };

    let cdTimer = null;
    function renderCountdown() {
      const left = Math.max(0, Math.ceil((EXPIRES_AT - Date.now()) / 1000));
      if (left <= 0) {
        cdEl.textContent = t('pairExpiredHint');
        if (cdTimer) { clearInterval(cdTimer); cdTimer = null; }
      } else {
        cdEl.textContent = t('pairCountdownPrefix', { s: left });
      }
    }
    renderCountdown();
    cdTimer = setInterval(renderCountdown, 1000);
    window.addEventListener('edge-sync-locale-change', renderCountdown);
  })();
  </script>`;
  return layout(t.landingTitle, 'landingTitle', body, locale, false);
}

export function renderInvitePage(params: {
  code: string;
  valid: boolean;
  reason?: string;
  quotaBytes?: number;
  maxFileBytes?: number;
  targetUsername?: string | null;
  locale?: ServerLocale;
}): string {
  const locale = params.locale ?? 'zh-CN';
  const t = getTranslations(locale);

  if (!params.valid) {
    const body = `
    <div class="stack">
      ${renderPublicTopBar(t.appName, locale)}
      <section class="card stack">
        <div>
          <h2 ${i18nAttr('inviteUnavailableHeading')}>${escapeHtml(t.inviteUnavailableHeading)}</h2>
          <p class="sub">${escapeHtml(params.reason ?? t.inviteUnavailableDefault)}</p>
        </div>
        <a class="btn" href="/" ${i18nAttr('backHome')}>${escapeHtml(t.backHome)}</a>
      </section>
    </div>`;
    return layout(t.inviteUnavailableTitle, 'inviteUnavailableTitle', body, locale, false);
  }

  const quotaStr = formatBytes(params.quotaBytes ?? DEFAULT_USER_QUOTA_BYTES);
  const maxFileStr = formatBytes(params.maxFileBytes ?? DEFAULT_MAX_FILE_BYTES);
  const isReset = Boolean(params.targetUsername);
  const headingKey: keyof ServerTranslations = isReset ? 'inviteResetHeading' : 'inviteJoinHeading';
  const btnKey: keyof ServerTranslations = isReset ? 'inviteResetBtn' : 'inviteCreateBtn';
  const subVars = { quota: quotaStr, maxFile: maxFileStr };
  const subText = fmtT(t.inviteSubQuota, subVars);
  const countdownInit = fmtT(t.pairCountdownPrefix, { s: PAIRING_TTL_SECONDS });

  const body = `
  <div class="stack">
    ${renderPublicTopBar(t.appName, locale)}
    <section class="card stack" id="reg-card">
      <div>
        <h2 ${i18nAttr(headingKey)}>${escapeHtml(t[headingKey])}</h2>
        <p class="sub num" ${i18nAttr('inviteSubQuota', subVars)}>${escapeHtml(subText)}</p>
      </div>
      <div id="msg" class="msg"></div>
      <form id="reg-form" class="stack" method="post" action="/api/auth/register">
        <label>
          <span ${i18nAttr('usernameLabel')}>${escapeHtml(t.usernameLabel)}</span>
          <input id="username" name="username" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" value="${escapeHtml(params.targetUsername ?? '')}" ${isReset ? 'readonly' : ''} required minlength="2" maxlength="32" placeholder="lowercase-name" />
        </label>
        <label>
          <span ${i18nAttr('invitePasswordLabel')}>${escapeHtml(t.invitePasswordLabel)}</span>
          <input id="password" name="password" type="password" autocomplete="new-password" required minlength="8" />
        </label>
        <label>
          <span ${i18nAttr('confirmPasswordLabel')}>${escapeHtml(t.confirmPasswordLabel)}</span>
          <input id="confirm" name="confirm-password" type="password" autocomplete="new-password" required minlength="8" />
        </label>
        <button type="submit" id="reg-btn" class="primary" ${i18nAttr(btnKey)}>${escapeHtml(t[btnKey])}</button>
      </form>
    </section>

    <section class="card stack hidden" id="done-card">
      <div>
        <h2 ${i18nAttr('inviteReadyHeading')}>${escapeHtml(t.inviteReadyHeading)}</h2>
        <p class="sub" ${i18nAttr('inviteReadySub')}>${escapeHtml(t.inviteReadySub)}</p>
      </div>
      <div class="step-card">
        <p class="step-note" ${i18nAttr('inviteInstallHint')}>${escapeHtml(t.inviteInstallHint)}</p>
        <a class="btn" data-obsidian-href="${escapeHtml(`obsidian://show-plugin?id=${PLUGIN_ID}`)}" href="${escapeHtml(`obsidian://show-plugin?id=${PLUGIN_ID}`)}">${ICON_DOWNLOAD}<span ${i18nAttr('inviteInstallBtn')}>${escapeHtml(t.inviteInstallBtn)}</span></a>
      </div>
      <a id="deeplink" class="btn primary" href="#" ${i18nAttr('openObsidianPair')}>${escapeHtml(t.openObsidianPair)}</a>
      <p class="pair-hint-note" ${i18nAttr('pairActiveVaultNote')}>${escapeHtml(t.pairActiveVaultNote)}</p>
      <div id="qr-box" class="qr-box"></div>
      <div class="row-between">
        <span id="ttl-label" class="sub num">${escapeHtml(countdownInit)}</span>
        <button type="button" id="copy-link" ${i18nAttr('copyPairLink')}>${escapeHtml(t.copyPairLink)}</button>
      </div>
      <p id="invite-copy-hint" class="pair-copy-hint hidden" ${i18nAttr('pairCopiedHint')}>${escapeHtml(t.pairCopiedHint)}</p>
      <hr style="border:none;border-top:1px solid var(--border);margin:4px 0" />
      <div class="stack" style="gap:8px">
        <div class="row-between">
          <h2 ${i18nAttr('recoveryKeyTitle')}>${escapeHtml(t.recoveryKeyTitle)}</h2>
          <button type="button" id="copy-rk" ${i18nAttr('copyRecoveryKey')}>${escapeHtml(t.copyRecoveryKey)}</button>
        </div>
        <p class="sub" style="margin:0" ${i18nAttr('recoveryKeyWarn')}>${escapeHtml(t.recoveryKeyWarn)}</p>
        <div id="rk-text" class="recovery-box mono"></div>
      </div>
    </section>
  </div>
  ${CLIENT_CRYPTO_AND_QR_SCRIPT}
  <script>
  (function() {
    const INVITE_CODE = ${JSON.stringify(params.code)};
    const DEFAULT_BTN_KEY = ${JSON.stringify(btnKey)};
    const t = (k, v) => window.__EDGE_SYNC_T__(k, v);
    const form = document.getElementById('reg-form');
    const msg = document.getElementById('msg');
    const btn = document.getElementById('reg-btn');
    function showErr(txt) { msg.textContent = txt; msg.className = 'msg show err'; }

    let deadline = 0;
    let timer = null;
    function renderTtl() {
      if (!deadline) return;
      const ttlEl = document.getElementById('ttl-label');
      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      if (left <= 0) {
        ttlEl.textContent = t('pairExpiredHint');
        if (timer) { clearInterval(timer); timer = null; }
      } else {
        ttlEl.textContent = t('pairCountdownPrefix', { s: left });
      }
    }
    window.addEventListener('edge-sync-locale-change', renderTtl);

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      msg.className = 'msg';
      const username = document.getElementById('username').value.trim().toLowerCase();
      const password = document.getElementById('password').value;
      const confirm = document.getElementById('confirm').value;
      if (password !== confirm) return showErr(t('passwordMismatch'));
      btn.disabled = true;
      btn.textContent = t('derivingKey');
      try {
        const salt = window.EdgeSyncCrypto.toB64Url(window.EdgeSyncCrypto.randomBytes(16));
        const derived = await window.EdgeSyncCrypto.deriveMasterKeys(username, password, salt);
        const keyCheck = await window.EdgeSyncCrypto.createKeyCheck(derived.vaultKeyBytes);
        const wrappedVaultKey = await window.EdgeSyncCrypto.wrapVaultKey(derived.vaultKeyBytes, derived.masterKey);
        const recovery = window.EdgeSyncCrypto.generateRecoveryKey();
        const recoveryWrappedVaultKey = await window.EdgeSyncCrypto.wrapVaultKey(derived.vaultKeyBytes, recovery.raw);

        const res = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            inviteCode: INVITE_CODE,
            username,
            authSecret: derived.authSecret,
            salt,
            keyCheck,
            wrappedVaultKey,
            recoveryWrappedVaultKey,
            deviceName: 'Invite Web',
          }),
        });
        const regData = await res.json();
        if (!res.ok) {
          showErr(regData.error?.message || t('inviteRegisterFailed'));
          btn.disabled = false;
          btn.textContent = t(DEFAULT_BTN_KEY);
          return;
        }

        const pairRes = await fetch('/api/pairing/create', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + regData.token },
          body: JSON.stringify({ deviceName: 'Invite Web' }),
        });
        const pairData = await pairRes.json();
        fetch('/api/auth/logout', {
          method: 'POST',
          headers: { 'Authorization': 'Bearer ' + regData.token },
        }).catch(() => {});
        if (!pairRes.ok) {
          showErr(pairData.error?.message || t('pairCreateFailed'));
          btn.disabled = false;
          btn.textContent = t(DEFAULT_BTN_KEY);
          return;
        }

        const encoded = window.EdgeSyncCrypto.encodePairingPayload({
          serverUrl: window.location.origin,
          pairingCode: pairData.pairingCode,
          username: regData.user.username,
          vaultKey: derived.vaultKeyB64,
          expiresAt: pairData.expiresAt,
        });
        const deepLink = window.EdgeSyncCrypto.buildPairingDeepLink(encoded);
        const landingUrl = window.EdgeSyncCrypto.buildPairingLandingUrl({
          serverUrl: window.location.origin,
          pairingCode: pairData.pairingCode,
          vaultKey: derived.vaultKeyB64,
          username: regData.user.username,
        });

        document.getElementById('deeplink').href = window.EdgeSyncCrypto.toObsidianLaunchHref(deepLink);
        document.getElementById('qr-box').innerHTML = window.EdgeSyncCrypto.makeQrSvg(landingUrl, 200);
        document.getElementById('rk-text').textContent = recovery.formatted;
        document.getElementById('reg-card').classList.add('hidden');
        document.getElementById('done-card').classList.remove('hidden');

        document.getElementById('copy-link').onclick = async () => {
          await navigator.clipboard.writeText(landingUrl);
          document.getElementById('copy-link').textContent = t('copied');
          document.getElementById('invite-copy-hint').classList.remove('hidden');
        };
        document.getElementById('copy-rk').onclick = async () => {
          await navigator.clipboard.writeText(recovery.formatted);
          document.getElementById('copy-rk').textContent = t('copied');
        };
        deadline = pairData.expiresAt || (Date.now() + ${PAIRING_TTL_SECONDS * 1000});
        renderTtl();
        timer = setInterval(renderTtl, 1000);
      } catch (_) {
        showErr(t('cryptoError'));
        btn.disabled = false;
        btn.textContent = t(DEFAULT_BTN_KEY);
      }
    });
  })();
  </script>`;
  return layout(t[headingKey], headingKey, body, locale, false);
}

export function renderAdminPage(params: {
  adminUsername: string;
  users: AdminUserSummary[];
  invites: InviteRecord[];
  totalUsedBytes: number;
  origin: string;
  locale?: ServerLocale;
}): string {
  const locale = params.locale ?? 'zh-CN';
  const t = getTranslations(locale);
  const now = Date.now();
  const activeInvitesList = params.invites.filter(
    (inv) => !inv.revoked && inv.expiresAt > now && inv.usedCount < inv.maxUses,
  );
  const inactiveInvitesList = params.invites.filter(
    (inv) => inv.revoked || inv.expiresAt <= now || inv.usedCount >= inv.maxUses,
  );

  const sortedUsers = [...params.users].sort((a, b) => {
    const aSelf = a.username === params.adminUsername ? 0 : 1;
    const bSelf = b.username === params.adminUsername ? 0 : 1;
    if (aSelf !== bSelf) return aSelf - bSelf;
    return b.createdAt - a.createdAt;
  });

  const userRows =
    sortedUsers.length === 0
      ? `<tr class="empty-row"><td colspan="6" class="sub" ${i18nAttr('usersEmpty')}>${escapeHtml(t.usersEmpty)}</td></tr>`
      : sortedUsers
          .map((u) => {
            const isSelf = u.username === params.adminUsername;
            const pct = u.quotaBytes > 0 ? Math.min(100, Math.round((u.usedBytes / u.quotaBytes) * 100)) : 0;
            const toneClass = usageToneClass(pct);
            const lastActiveFallback = new Date(u.lastActiveAt).toISOString().slice(0, 16).replace('T', ' ');
            const selfEntryUrl = `${params.origin}/?u=${encodeURIComponent(u.username)}`;
            const quotaMb = Math.max(1, Math.round(u.quotaBytes / 1048576));
            const maxFileMb = Math.max(1, Math.round(u.maxFileBytes / 1048576));
            const statusKey: keyof ServerTranslations =
              u.status === 'active' ? 'statusActive' : 'statusResetPending';

            const actionButtons = isSelf
              ? `<button type="button" data-action="quota" data-id="${escapeHtml(u.userId)}" data-name="${escapeHtml(u.username)}" data-used="${u.usedBytes}" data-quota="${quotaMb}" data-maxfile="${maxFileMb}" ${i18nAttr('btnConfig')}>${escapeHtml(t.btnConfig)}</button>
                 <button type="button" class="primary" data-action="pair-self">${ICON_QR}<span ${i18nAttr('btnPairSelf')}>${escapeHtml(t.btnPairSelf)}</span></button>`
              : `<button type="button" class="danger" data-action="reset" data-id="${escapeHtml(u.userId)}" data-name="${escapeHtml(u.username)}" ${i18nAttr('btnResetSlot')}>${escapeHtml(t.btnResetSlot)}</button>
                 <button type="button" data-action="quota" data-id="${escapeHtml(u.userId)}" data-name="${escapeHtml(u.username)}" data-used="${u.usedBytes}" data-quota="${quotaMb}" data-maxfile="${maxFileMb}" ${i18nAttr('btnConfig')}>${escapeHtml(t.btnConfig)}</button>
                 <button type="button" data-copy-entry="${escapeHtml(selfEntryUrl)}" ${i18nAttr('btnSelfEntry')}>${escapeHtml(t.btnSelfEntry)}</button>`;

            return `<tr data-user-row="${isSelf ? 'self' : 'friend'}" data-username="${escapeHtml(u.username)}">
              <td class="cell-head">
                <strong>${escapeHtml(u.username)}</strong>
                ${isSelf ? ` <span class="badge ok" ${i18nAttr('youBadge')}>${escapeHtml(t.youBadge)}</span>` : ''}
                ${u.role === 'admin' ? ` <span class="badge" ${i18nAttr('adminBadge')}>${escapeHtml(t.adminBadge)}</span>` : ''}
              </td>
              <td class="cell-meta num" data-label="${escapeHtml(t.colUsageQuota)}" data-i18n-label="colUsageQuota">
                <div class="usage-cell">
                  <div>${escapeHtml(formatBytes(u.usedBytes))} / ${escapeHtml(formatBytes(u.quotaBytes))}</div>
                  <div class="bar"><div class="bar-fill${toneClass ? ' ' + toneClass : ''}" style="width:${pct}%"></div></div>
                </div>
              </td>
              <td class="cell-meta num" data-label="${escapeHtml(t.colMaxFile)}" data-i18n-label="colMaxFile">${escapeHtml(formatBytes(u.maxFileBytes))}</td>
              <td class="cell-meta num" data-label="${escapeHtml(t.colLastActive)}" data-i18n-label="colLastActive"><span data-ts="${u.lastActiveAt}">${escapeHtml(lastActiveFallback)}</span></td>
              <td class="cell-status"><span class="badge ${u.status === 'active' ? 'ok' : 'muted'}" ${i18nAttr(statusKey)}>${escapeHtml(t[statusKey])}</span></td>
              <td class="cell-actions"><div class="actions">${actionButtons}</div></td>
            </tr>`;
          })
          .join('');

  const activeInviteRows =
    activeInvitesList.length === 0
      ? `<tr class="empty-row"><td colspan="6" class="sub" ${i18nAttr('invitesEmpty')}>${escapeHtml(t.invitesEmpty)}</td></tr>`
      : activeInvitesList
          .map((inv) => {
            const inviteUrl = `${params.origin}/invite/${inv.code}`;
            const expStr = new Date(inv.expiresAt).toISOString().slice(0, 10);
            const stateBadge = inv.note
              ? `<span class="badge ok">${escapeHtml(inv.note)}</span>`
              : `<span class="badge ok" ${i18nAttr('statusValid')}>${escapeHtml(t.statusValid)}</span>`;
            return `<tr data-invite-row="active">
              <td class="cell-head mono">${escapeHtml(inv.code)}</td>
              <td class="cell-meta num" data-label="${escapeHtml(t.colUsedLimit)}" data-i18n-label="colUsedLimit">${inv.usedCount} / ${inv.maxUses}</td>
              <td class="cell-meta num" data-label="${escapeHtml(t.colQuotaMaxFile)}" data-i18n-label="colQuotaMaxFile">${escapeHtml(formatBytes(inv.quotaBytes))} / ${escapeHtml(formatBytes(inv.maxFileBytes))}</td>
              <td class="cell-meta num" data-label="${escapeHtml(t.colExpires)}" data-i18n-label="colExpires">${escapeHtml(expStr)}</td>
              <td class="cell-status">${stateBadge}</td>
              <td class="cell-actions">
                <div class="actions">
                  <button type="button" class="danger" data-revoke="${escapeHtml(inv.code)}" ${i18nAttr('btnRevoke')}>${escapeHtml(t.btnRevoke)}</button>
                  <button type="button" data-copy="${escapeHtml(inviteUrl)}" ${i18nAttr('btnCopyLink')}>${escapeHtml(t.btnCopyLink)}</button>
                </div>
              </td>
            </tr>`;
          })
          .join('');

  const inactiveInviteSection =
    inactiveInvitesList.length === 0
      ? ''
      : `<details class="fold" id="inactive-invites-details">
          <summary><span class="num" ${i18nAttr('inactiveDetailsTitle', { n: inactiveInvitesList.length })}>${escapeHtml(fmtT(t.inactiveDetailsTitle, { n: inactiveInvitesList.length }))}</span></summary>
          <div class="fold-body">
            <div class="row-between">
              <span class="sub" style="margin:0" ${i18nAttr('inactiveDetailsSub')}>${escapeHtml(t.inactiveDetailsSub)}</span>
              <button type="button" class="danger" id="prune-invites-btn" ${i18nAttr('btnPruneInactive')}>${escapeHtml(t.btnPruneInactive)}</button>
            </div>
            <div class="table-wrap">
              <table class="data-table responsive-table">
                <thead><tr><th ${i18nAttr('colInviteCode')}>${escapeHtml(t.colInviteCode)}</th><th ${i18nAttr('colUsedLimit')}>${escapeHtml(t.colUsedLimit)}</th><th ${i18nAttr('colQuotaMaxFile')}>${escapeHtml(t.colQuotaMaxFile)}</th><th ${i18nAttr('colExpires')}>${escapeHtml(t.colExpires)}</th><th ${i18nAttr('colStatus')}>${escapeHtml(t.colStatus)}</th></tr></thead>
                <tbody>
                  ${inactiveInvitesList
                    .map((inv) => {
                      const expStr = new Date(inv.expiresAt).toISOString().slice(0, 10);
                      const stateKey: keyof ServerTranslations = inv.revoked
                        ? 'statusRevoked'
                        : inv.expiresAt <= now
                          ? 'statusExpired'
                          : 'statusExhausted';
                      return `<tr data-invite-row="inactive">
                        <td class="cell-head mono">${escapeHtml(inv.code)}</td>
                        <td class="cell-meta num" data-label="${escapeHtml(t.colUsedLimit)}" data-i18n-label="colUsedLimit">${inv.usedCount} / ${inv.maxUses}</td>
                        <td class="cell-meta num" data-label="${escapeHtml(t.colQuotaMaxFile)}" data-i18n-label="colQuotaMaxFile">${escapeHtml(formatBytes(inv.quotaBytes))} / ${escapeHtml(formatBytes(inv.maxFileBytes))}</td>
                        <td class="cell-meta num" data-label="${escapeHtml(t.colExpires)}" data-i18n-label="colExpires">${escapeHtml(expStr)}</td>
                        <td class="cell-status"><span class="badge muted" ${i18nAttr(stateKey)}>${escapeHtml(t[stateKey])}</span></td>
                      </tr>`;
                    })
                    .join('')}
                </tbody>
              </table>
            </div>
          </div>
        </details>`;

  const countdownInit = fmtT(t.pairCountdownPrefix, { s: PAIRING_TTL_SECONDS });
  const totalPct = Math.min(100, Math.round((params.totalUsedBytes / FREE_POOL_BYTES) * 100));
  const totalTone = usageToneClass(totalPct);

  const body = `
  <div class="stack" style="gap:16px">
    <header class="top-bar anim-in">
      <div class="top-brand">
        ${ICON_BRAND}
        <h1>${escapeHtml(t.appName)}</h1>
      </div>
      <div class="top-controls">
        <div class="account-wrap">
          <button type="button" id="account-menu-btn" class="account-capsule" aria-haspopup="menu" aria-expanded="false">
            <span>${escapeHtml(params.adminUsername)}</span>
            <span id="update-dot" class="update-dot hidden" aria-hidden="true"></span>
            <span class="chevron" aria-hidden="true">▾</span>
          </button>
          <div id="account-menu" class="account-menu hidden" role="menu">
            <div id="account-menu-inner" class="menu-inner">
              <div class="menu-identity">
                <strong>${escapeHtml(params.adminUsername)}</strong>
                <span class="badge" ${i18nAttr('adminBadge')}>${escapeHtml(t.adminBadge)}</span>
              </div>
              <label class="menu-row">
                <span ${i18nAttr('langLabel')}>${escapeHtml(t.langLabel)}</span>
                ${renderLangSelect(locale, 'admin-lang-select')}
              </label>
              <div class="menu-version">
                <div class="menu-row">
                  <span ${i18nAttr('versionLabel')}>${escapeHtml(t.versionLabel)}</span>
                  <span class="mono">v${escapeHtml(APP_VERSION)}</span>
                </div>
                <div class="row-between" style="gap:6px">
                  <span id="ver-status" class="sub" style="margin:0;font-size:12px"></span>
                  <div class="row" style="gap:8px">
                    <a id="ver-release-link" class="link-btn hidden" target="_blank" rel="noopener noreferrer" href="${escapeHtml(RELEASE_PAGE_URL)}" ${i18nAttr('viewRelease')}>${escapeHtml(t.viewRelease)}</a>
                    <button type="button" id="check-update-btn" class="link-btn" ${i18nAttr('checkUpdateBtn')}>${escapeHtml(t.checkUpdateBtn)}</button>
                  </div>
                </div>
              </div>
              <hr class="menu-divider" />
              <div class="menu-footnote" ${i18nAttr('zeroKnowledgeFootnote')}>${escapeHtml(t.zeroKnowledgeFootnote)}</div>
              <button type="button" id="logout-btn" class="menu-danger" ${i18nAttr('logout')}>${escapeHtml(t.logout)}</button>
            </div>
          </div>
        </div>
      </div>
    </header>

    <div id="msg" class="msg"></div>

    <section id="admin-stats" data-total-used="${Number(params.totalUsedBytes)}" class="stats-grid anim-in anim-d1">
      <div class="stat-card">
        <div class="stat-head">
          ${ICON_USERS}
          <span class="stat-label" ${i18nAttr('statUsers')}>${escapeHtml(t.statUsers)}</span>
        </div>
        <div class="stat-val">${sortedUsers.length}</div>
      </div>
      <div class="stat-card">
        <div class="stat-head">
          ${ICON_STORAGE}
          <span class="stat-label" ${i18nAttr('statTotalUsed')}>${escapeHtml(t.statTotalUsed)}</span>
        </div>
        <div class="stat-val-row">
          <span class="stat-val">${escapeHtml(formatBytes(params.totalUsedBytes))}</span>
          <span class="stat-cap">/ 5G</span>
        </div>
        <div class="stat-bar" aria-hidden="true"><div class="stat-bar-fill${totalTone ? ' ' + totalTone : ''}" style="width:${Math.max(params.totalUsedBytes > 0 ? 2 : 0, totalPct)}%"></div></div>
      </div>
      <div class="stat-card">
        <div class="stat-head">
          ${ICON_LINK}
          <span class="stat-label" ${i18nAttr('statActiveInvites')}>${escapeHtml(t.statActiveInvites)}</span>
        </div>
        <div class="stat-val">${activeInvitesList.length}</div>
      </div>
    </section>

    <section class="card stack anim-in anim-d2">
      <h2 ${i18nAttr('usersSectionTitle')}>${escapeHtml(t.usersSectionTitle)}</h2>
      <div class="table-wrap">
        <table class="data-table responsive-table" id="users-table">
          <thead><tr><th ${i18nAttr('colUsername')}>${escapeHtml(t.colUsername)}</th><th ${i18nAttr('colUsageQuota')}>${escapeHtml(t.colUsageQuota)}</th><th ${i18nAttr('colMaxFile')}>${escapeHtml(t.colMaxFile)}</th><th ${i18nAttr('colLastActive')}>${escapeHtml(t.colLastActive)}</th><th ${i18nAttr('colStatus')}>${escapeHtml(t.colStatus)}</th><th ${i18nAttr('colActions')}>${escapeHtml(t.colActions)}</th></tr></thead>
          <tbody>${userRows}</tbody>
        </table>
      </div>
    </section>

    <section class="card stack anim-in anim-d3">
      <div class="row-between">
        <h2 ${i18nAttr('invitesSectionTitle')}>${escapeHtml(t.invitesSectionTitle)}</h2>
        <button type="button" id="open-invite-dialog" class="primary">${ICON_PLUS}<span ${i18nAttr('btnNewInvite')}>${escapeHtml(t.btnNewInvite)}</span></button>
      </div>
      <div class="table-wrap">
        <table class="data-table responsive-table" id="invites-table">
          <thead><tr><th ${i18nAttr('colInviteCode')}>${escapeHtml(t.colInviteCode)}</th><th ${i18nAttr('colUsedLimit')}>${escapeHtml(t.colUsedLimit)}</th><th ${i18nAttr('colQuotaMaxFile')}>${escapeHtml(t.colQuotaMaxFile)}</th><th ${i18nAttr('colExpires')}>${escapeHtml(t.colExpires)}</th><th ${i18nAttr('colStatus')}>${escapeHtml(t.colStatus)}</th><th ${i18nAttr('colActions')}>${escapeHtml(t.colActions)}</th></tr></thead>
          <tbody>${activeInviteRows}</tbody>
        </table>
      </div>
      <div id="inactive-invites-wrap">${inactiveInviteSection}</div>
    </section>
  </div>

  <!-- Mobile Top-Layer Native Account Bottom Sheet -->
  <dialog id="account-dialog" aria-label="Account">
    <div class="dialog-handle" aria-hidden="true"></div>
    <div id="account-dialog-slot" class="dialog-body"></div>
  </dialog>

  <!-- Dialog 1: Admin Self Device Pairing -->
  <dialog id="pair-dialog" aria-labelledby="pair-dialog-title">
    <div class="dialog-handle" aria-hidden="true"></div>
    <div class="dialog-body stack">
      <div class="row-between">
        <h2 id="pair-dialog-title" ${i18nAttr('pdTitle')}>${escapeHtml(t.pdTitle)}</h2>
        <button type="button" data-close-dialog="pair-dialog" ${i18nAttr('close')}>${escapeHtml(t.close)}</button>
      </div>
      <div id="pd-msg" class="msg"></div>
      <form id="pd-form" class="stack" method="post" action="/api/auth/login">
        <p class="sub" style="margin:0" ${i18nAttr('pdSub')}>${escapeHtml(t.pdSub)}</p>
        <label>
          <span ${i18nAttr('pdAccountLabel')}>${escapeHtml(t.pdAccountLabel)}</span>
          <input id="pd-username" name="username" autocomplete="username" value="${escapeHtml(params.adminUsername)}" readonly />
        </label>
        <label>
          <span ${i18nAttr('masterPasswordLabel')}>${escapeHtml(t.masterPasswordLabel)}</span>
          <input id="pd-password" name="password" type="password" autocomplete="current-password" required />
        </label>
        <div class="row-end">
          <button type="button" data-close-dialog="pair-dialog" ${i18nAttr('cancel')}>${escapeHtml(t.cancel)}</button>
          <button type="submit" id="pd-submit" class="primary num" ${i18nAttr('pdSubmit')}>${escapeHtml(t.pdSubmit)}</button>
        </div>
      </form>
      <div id="pd-result" class="stack hidden">
        <a id="pd-deeplink" class="btn primary" href="#" ${i18nAttr('openObsidianPair')}>${escapeHtml(t.openObsidianPair)}</a>
        <p class="pair-hint-note" ${i18nAttr('pairActiveVaultNote')}>${escapeHtml(t.pairActiveVaultNote)}</p>
        <p class="pair-hint-note">
          <span ${i18nAttr('pairInstallPrefix')}>${escapeHtml(t.pairInstallPrefix)}</span>
          <a id="pd-install-link" class="link-btn" data-obsidian-href="${escapeHtml(`obsidian://show-plugin?id=${PLUGIN_ID}`)}" href="${escapeHtml(`obsidian://show-plugin?id=${PLUGIN_ID}`)}" ${i18nAttr('pairInstallLink')}>${escapeHtml(t.pairInstallLink)}</a>
        </p>
        <div id="pd-fallback" class="pair-fallback-box hidden">
          <span ${i18nAttr('pairFallbackHint')}>${escapeHtml(t.pairFallbackHint)}</span>
          <div class="row-end">
            <a class="btn" data-obsidian-href="${escapeHtml(`obsidian://show-plugin?id=${PLUGIN_ID}`)}" href="${escapeHtml(`obsidian://show-plugin?id=${PLUGIN_ID}`)}" ${i18nAttr('pairOpenPluginBtn')}>${escapeHtml(t.pairOpenPluginBtn)}</a>
          </div>
        </div>
        <div class="qr-box">
          <div id="pd-qr" class="qr-svg-wrap"></div>
          <div id="pd-qr-wait" class="qr-wait-overlay" aria-hidden="true">
            <span class="shimmer-text" ${i18nAttr('pdLoading')}>${escapeHtml(t.pdLoading)}</span>
          </div>
        </div>
        <div class="row-between">
          <span id="pd-countdown" class="sub num">${escapeHtml(countdownInit)}</span>
          <button type="button" id="pd-copy-link" ${i18nAttr('copyPairLink')}>${escapeHtml(t.copyPairLink)}</button>
          <button type="button" id="pd-regen-btn" class="hidden" ${i18nAttr('pairRegenerateBtn')}>${escapeHtml(t.pairRegenerateBtn)}</button>
        </div>
        <p id="pd-copy-hint" class="pair-copy-hint hidden" ${i18nAttr('pairCopiedHint')}>${escapeHtml(t.pairCopiedHint)}</p>
        <div class="row-end">
          <button type="button" class="primary" data-close-dialog="pair-dialog" ${i18nAttr('done')}>${escapeHtml(t.done)}</button>
        </div>
      </div>
    </div>
  </dialog>

  <!-- Dialog 2: Account Configuration -->
  <dialog id="quota-dialog" aria-labelledby="quota-dialog-title">
    <div class="dialog-handle" aria-hidden="true"></div>
    <div class="dialog-body stack">
      <div class="row-between">
        <h2 id="quota-dialog-title" ${i18nAttr('qdTitle')}>${escapeHtml(t.qdTitle)}</h2>
        <button type="button" data-close-dialog="quota-dialog" ${i18nAttr('close')}>${escapeHtml(t.close)}</button>
      </div>
      <div id="qd-ref" class="ref-strip"></div>
      <div id="qd-msg" class="msg"></div>
      <div id="qd-warn" class="msg warn" ${i18nAttr('qdWarnBelowUsed')}>${escapeHtml(t.qdWarnBelowUsed)}</div>
      <form id="qd-form" class="stack">
        <div class="stack" style="gap:8px">
          <label>
            <span ${i18nAttr('qdQuotaLabel')}>${escapeHtml(t.qdQuotaLabel)}</span>
            <input id="qd-quota" type="number" min="1" max="5120" step="1" class="num" required />
          </label>
          <div class="row">
            <button type="button" class="pill" data-qd-quota="512">512 MB</button>
            <button type="button" class="pill" data-qd-quota="1024">1 GB</button>
            <button type="button" class="pill" data-qd-quota="2048">2 GB</button>
          </div>
        </div>
        <div class="stack" style="gap:8px">
          <label>
            <span ${i18nAttr('qdMaxFileLabel')}>${escapeHtml(t.qdMaxFileLabel)}</span>
            <input id="qd-maxfile" type="number" min="1" max="200" step="1" class="num" required />
          </label>
          <div class="row">
            <button type="button" class="pill" data-qd-maxfile="5">5 MB</button>
            <button type="button" class="pill" data-qd-maxfile="20">20 MB</button>
            <button type="button" class="pill" data-qd-maxfile="50">50 MB</button>
            <button type="button" class="pill" data-qd-maxfile="200">200 MB</button>
          </div>
        </div>
        <div class="row-end">
          <button type="button" data-close-dialog="quota-dialog" ${i18nAttr('cancel')}>${escapeHtml(t.cancel)}</button>
          <button type="submit" id="qd-submit" class="primary" ${i18nAttr('qdSaveBtn')}>${escapeHtml(t.qdSaveBtn)}</button>
        </div>
      </form>
    </div>
  </dialog>

  <!-- Dialog 3: Reset Friend Slot -->
  <dialog id="reset-dialog" aria-labelledby="reset-dialog-title">
    <div class="dialog-handle" aria-hidden="true"></div>
    <div class="dialog-body stack">
      <div class="row-between">
        <h2 id="reset-dialog-title" ${i18nAttr('rdTitle')}>${escapeHtml(t.rdTitle)}</h2>
        <button type="button" data-close-dialog="reset-dialog" ${i18nAttr('close')}>${escapeHtml(t.close)}</button>
      </div>
      <div id="rd-msg" class="msg"></div>
      <div id="rd-confirm" class="stack">
        <p id="rd-lead" class="sub" style="margin:0"></p>
        <ul class="impact-list">
          <li ${i18nAttr('rdImpact1')}>${escapeHtml(t.rdImpact1)}</li>
          <li ${i18nAttr('rdImpact2')}>${escapeHtml(t.rdImpact2)}</li>
          <li><strong ${i18nAttr('rdImpact3')}>${escapeHtml(t.rdImpact3)}</strong></li>
        </ul>
        <div class="row-end">
          <button type="button" data-close-dialog="reset-dialog" ${i18nAttr('cancel')}>${escapeHtml(t.cancel)}</button>
          <button type="button" id="rd-submit" class="danger-solid" ${i18nAttr('rdSubmit')}>${escapeHtml(t.rdSubmit)}</button>
        </div>
      </div>
      <div id="rd-result" class="stack hidden">
        <div id="rd-summary" class="ref-strip"></div>
        <div class="row-between">
          <span class="sub" style="margin:0" ${i18nAttr('rdLinkLabel')}>${escapeHtml(t.rdLinkLabel)}</span>
          <button type="button" id="rd-copy" ${i18nAttr('rdCopyLink')}>${escapeHtml(t.rdCopyLink)}</button>
        </div>
        <div id="rd-link" class="recovery-box mono"></div>
        <div class="row-end">
          <button type="button" id="rd-done" class="primary" ${i18nAttr('done')}>${escapeHtml(t.done)}</button>
        </div>
      </div>
    </div>
  </dialog>

  <!-- Dialog 4: Create New Invite -->
  <dialog id="invite-dialog" aria-labelledby="invite-dialog-title">
    <div class="dialog-handle" aria-hidden="true"></div>
    <div class="dialog-body stack">
      <div class="row-between">
        <h2 id="invite-dialog-title" ${i18nAttr('idTitle')}>${escapeHtml(t.idTitle)}</h2>
        <button type="button" data-close-dialog="invite-dialog" ${i18nAttr('close')}>${escapeHtml(t.close)}</button>
      </div>
      <div id="id-msg" class="msg"></div>
      <form id="id-form" class="stack">
        <div class="row">
          <label style="flex:1;min-width:120px">
            <span ${i18nAttr('idDaysLabel')}>${escapeHtml(t.idDaysLabel)}</span>
            <input id="id-days" type="number" min="1" max="365" value="7" class="num" required />
          </label>
          <label style="flex:1;min-width:120px">
            <span ${i18nAttr('idUsesLabel')}>${escapeHtml(t.idUsesLabel)}</span>
            <input id="id-uses" type="number" min="1" max="100" value="5" class="num" required />
          </label>
        </div>
        <div class="stack" style="gap:8px">
          <label>
            <span ${i18nAttr('idQuotaLabel')}>${escapeHtml(t.idQuotaLabel)}</span>
            <input id="id-quota" type="number" min="1" max="5120" value="1024" class="num" required />
          </label>
          <div class="row">
            <button type="button" class="pill" data-id-quota="512">512 MB</button>
            <button type="button" class="pill" data-id-quota="1024">1 GB</button>
            <button type="button" class="pill" data-id-quota="2048">2 GB</button>
          </div>
        </div>
        <div class="stack" style="gap:8px">
          <label>
            <span ${i18nAttr('idMaxFileLabel')}>${escapeHtml(t.idMaxFileLabel)}</span>
            <input id="id-maxfile" type="number" min="1" max="200" value="20" class="num" required />
          </label>
          <div class="row">
            <button type="button" class="pill" data-id-maxfile="5">5 MB</button>
            <button type="button" class="pill" data-id-maxfile="20">20 MB</button>
            <button type="button" class="pill" data-id-maxfile="50">50 MB</button>
            <button type="button" class="pill" data-id-maxfile="200">200 MB</button>
          </div>
        </div>
        <div class="row-end">
          <button type="button" data-close-dialog="invite-dialog" ${i18nAttr('cancel')}>${escapeHtml(t.cancel)}</button>
          <button type="submit" id="id-submit" class="primary" ${i18nAttr('idSubmit')}>${escapeHtml(t.idSubmit)}</button>
        </div>
      </form>
      <div id="id-result" class="stack hidden">
        <div class="row-between">
          <span class="sub" style="margin:0" ${i18nAttr('idResultLead')}>${escapeHtml(t.idResultLead)}</span>
          <button type="button" id="id-copy" ${i18nAttr('idCopyLink')}>${escapeHtml(t.idCopyLink)}</button>
        </div>
        <div id="id-link" class="recovery-box mono"></div>
        <div class="row-end">
          <button type="button" id="id-done" class="primary" ${i18nAttr('done')}>${escapeHtml(t.done)}</button>
        </div>
      </div>
    </div>
  </dialog>

  ${CLIENT_CRYPTO_AND_QR_SCRIPT}
  <script>
  (function() {
    const ADMIN_USERNAME = ${JSON.stringify(params.adminUsername)};
    const ADMIN_VK_KEY = ${JSON.stringify(ADMIN_VK_STORAGE_KEY)};
    let totalUsedBytes = ${Number(params.totalUsedBytes)};
    const t = (k, v) => window.__EDGE_SYNC_T__(k, v);

    const msg = document.getElementById('msg');
    function showTop(text, ok) { msg.textContent = text; msg.className = 'msg show ' + (ok ? 'ok' : 'err'); }
    function fmtBytes(b) {
      if (b >= 1073741824) return (b / 1073741824).toFixed(2) + ' GB';
      if (b >= 1048576) return (b / 1048576).toFixed(1) + ' MB';
      if (b >= 1024) return (b / 1024).toFixed(1) + ' KB';
      return b + ' B';
    }
    function validateQuotaInputs(quotaMb, maxFileMb) {
      if (!Number.isFinite(quotaMb) || quotaMb < 1 || quotaMb > 5120) return t('valQuotaRange');
      if (!Number.isFinite(maxFileMb) || maxFileMb < 1 || maxFileMb > 200) return t('valMaxFileRange');
      if (maxFileMb > quotaMb) return t('valMaxFileGtQuota');
      return '';
    }
    function readCachedVaultKey() {
      try {
        const raw = sessionStorage.getItem(ADMIN_VK_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (parsed && parsed.username === ADMIN_USERNAME && typeof parsed.vaultKeyB64 === 'string' && parsed.vaultKeyB64.length > 0) {
          return parsed.vaultKeyB64;
        }
      } catch (_) {}
      return null;
    }
    function writeCachedVaultKey(vaultKeyB64) {
      try {
        sessionStorage.setItem(ADMIN_VK_KEY, JSON.stringify({ username: ADMIN_USERNAME, vaultKeyB64 }));
      } catch (_) {}
    }
    function clearCachedVaultKey() {
      try {
        sessionStorage.removeItem(ADMIN_VK_KEY);
      } catch (_) {}
    }

    // Unified Native Top-Layer Dialog & Desktop Account Dropdown Controller
    const REDUCED_MOTION = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isMobileViewport = () => window.innerWidth <= 680;
    const mainEl = document.querySelector('main');
    const menuBtn = document.getElementById('account-menu-btn');
    const menuEl = document.getElementById('account-menu');
    const menuInner = document.getElementById('account-menu-inner');
    const accountDialog = document.getElementById('account-dialog');
    const accountDialogSlot = document.getElementById('account-dialog-slot');
    let menuOpen = false;
    let menuCloseTimer = null;

    function updateModalOrigin() {
      if (!mainEl) return;
      const rect = mainEl.getBoundingClientRect();
      const originY = Math.max(120, Math.round(window.innerHeight * 0.45 - rect.top));
      mainEl.style.setProperty('--modal-origin-y', originY + 'px');
    }

    function clearDragDepthStyles() {
      document.body.classList.remove('is-sheet-dragging');
      if (mainEl) {
        mainEl.style.transform = '';
        mainEl.style.opacity = '';
      }
    }

    function syncModalDepth() {
      const anyDialogOpen = Array.from(document.querySelectorAll('dialog')).some(
        (d) => d.open && !d.classList.contains('is-closing')
      );
      document.body.classList.toggle('has-modal', anyDialogOpen);
    }

    function openDialog(dlg) {
      if (!dlg) return;
      if (dlg._closeCleanup) {
        dlg._closeCleanup();
        dlg._closeCleanup = null;
      }
      if (dlg._closeTimer) {
        clearTimeout(dlg._closeTimer);
        dlg._closeTimer = null;
      }
      clearDragDepthStyles();
      updateModalOrigin();
      dlg.classList.remove('is-closing', 'is-dragging');
      dlg.style.transform = '';
      dlg.style.removeProperty('--sheet-drag-y');
      if (!dlg.open) dlg.showModal();
      syncModalDepth();
    }

    function closeDialog(dlg) {
      if (!dlg || !dlg.open || dlg.classList.contains('is-closing')) return;
      clearDragDepthStyles();
      dlg.classList.add('is-closing');
      syncModalDepth();
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        if (dlg._closeCleanup) {
          dlg._closeCleanup();
          dlg._closeCleanup = null;
        }
        if (dlg._closeTimer) {
          clearTimeout(dlg._closeTimer);
          dlg._closeTimer = null;
        }
        dlg.classList.remove('is-closing', 'is-dragging');
        dlg.style.transform = '';
        dlg.style.removeProperty('--sheet-drag-y');
        if (dlg.open) dlg.close();
        syncModalDepth();
      };
      if (REDUCED_MOTION) {
        finish();
      } else {
        const onAnimEnd = (e) => {
          if (e.target === dlg) finish();
        };
        dlg.addEventListener('animationend', onAnimEnd);
        dlg._closeCleanup = () => dlg.removeEventListener('animationend', onAnimEnd);
        dlg._closeTimer = setTimeout(finish, 220);
      }
    }

    function setDesktopMenuOpen(open) {
      if (menuCloseTimer) {
        clearTimeout(menuCloseTimer);
        menuCloseTimer = null;
      }
      if (open) {
        if (menuInner.parentNode !== menuEl) menuEl.appendChild(menuInner);
        menuOpen = true;
        menuEl.classList.remove('hidden', 'is-closing');
        menuBtn.setAttribute('aria-expanded', 'true');
        return;
      }
      if (!menuOpen && menuEl.classList.contains('hidden')) return;
      menuOpen = false;
      menuBtn.setAttribute('aria-expanded', 'false');
      menuEl.classList.add('is-closing');
      const finishMenuClose = () => {
        menuCloseTimer = null;
        menuEl.classList.add('hidden');
        menuEl.classList.remove('is-closing');
      };
      if (REDUCED_MOTION) finishMenuClose();
      else menuCloseTimer = setTimeout(finishMenuClose, 140);
    }

    accountDialog.addEventListener('close', () => {
      if (menuInner.parentNode !== menuEl) menuEl.appendChild(menuInner);
      menuBtn.setAttribute('aria-expanded', 'false');
    });

    menuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (isMobileViewport()) {
        if (accountDialog.open) {
          closeDialog(accountDialog);
        } else {
          menuEl.classList.add('hidden');
          menuOpen = false;
          accountDialogSlot.appendChild(menuInner);
          menuBtn.setAttribute('aria-expanded', 'true');
          openDialog(accountDialog);
        }
        return;
      }
      setDesktopMenuOpen(!menuOpen);
    });
    document.addEventListener('click', (e) => {
      if (menuOpen && !menuEl.contains(e.target) && e.target !== menuBtn) {
        setDesktopMenuOpen(false);
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && menuOpen) {
        setDesktopMenuOpen(false);
      }
    });

    // Version Check (/api/version)
    let latestVersionState = null;
    const verStatusEl = document.getElementById('ver-status');
    const verReleaseLink = document.getElementById('ver-release-link');
    const updateDot = document.getElementById('update-dot');
    const checkUpdateBtn = document.getElementById('check-update-btn');

    function renderVersionState() {
      if (!latestVersionState) return;
      if (latestVersionState.updateAvailable && latestVersionState.latestVersion) {
        verStatusEl.textContent = t('updateAvailable', { v: latestVersionState.latestVersion });
        verReleaseLink.href = latestVersionState.releaseUrl;
        verReleaseLink.classList.remove('hidden');
        updateDot.classList.remove('hidden');
      } else if (latestVersionState.latestVersion) {
        verStatusEl.textContent = t('upToDate');
        verReleaseLink.classList.add('hidden');
        updateDot.classList.add('hidden');
      } else {
        verStatusEl.textContent = t('checkUpdateFailed');
        verReleaseLink.classList.add('hidden');
        updateDot.classList.add('hidden');
      }
    }

    async function fetchVersionStatus(manual) {
      if (manual) {
        verStatusEl.textContent = t('checkingUpdate');
        checkUpdateBtn.disabled = true;
      }
      try {
        const res = await fetch('/api/version');
        if (res.ok) {
          latestVersionState = await res.json();
          renderVersionState();
        } else if (manual) {
          verStatusEl.textContent = t('checkUpdateFailed');
        }
      } catch (_) {
        if (manual) verStatusEl.textContent = t('checkUpdateFailed');
      } finally {
        if (manual) checkUpdateBtn.disabled = false;
      }
    }
    checkUpdateBtn.addEventListener('click', () => fetchVersionStatus(true));
    fetchVersionStatus(false);

    // Format timestamps in device local timezone (tabular MM-DD HH:mm, or YYYY-MM-DD HH:mm across years)
    function formatLocalTimestamps() {
      const nowYear = new Date().getFullYear();
      const pad2 = (n) => String(n).padStart(2, '0');
      document.querySelectorAll('[data-ts]').forEach((el) => {
        const ms = Number(el.getAttribute('data-ts'));
        if (!Number.isFinite(ms) || ms <= 0) return;
        const d = new Date(ms);
        const y = d.getFullYear();
        const mmdd = pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
        const hhmm = pad2(d.getHours()) + ':' + pad2(d.getMinutes());
        el.textContent = (y === nowYear ? '' : y + '-') + mmdd + ' ' + hhmm;
        el.setAttribute('title', y + '-' + mmdd + ' ' + hhmm + ':' + pad2(d.getSeconds()));
      });
    }
    formatLocalTimestamps();

    // Zero-reload PWA silent refresh (eliminates browser top progress bar / double-bar artifacts)
    async function refreshAdminData() {
      const res = await fetch('/admin', {
        method: 'GET',
        cache: 'no-store',
        credentials: 'same-origin',
        headers: { 'X-Edge-Sync-Partial': '1' },
      });
      if (res.redirected) {
        try {
          if (new URL(res.url).pathname === '/') {
            window.location.href = '/';
            return;
          }
        } catch (_) {}
      }
      if (!res.ok) return;
      const html = await res.text();
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const nextStats = doc.getElementById('admin-stats');
      const curStats = document.getElementById('admin-stats');
      if (nextStats && curStats) {
        curStats.innerHTML = nextStats.innerHTML;
        const parsedTotal = Number(nextStats.getAttribute('data-total-used'));
        if (Number.isFinite(parsedTotal)) totalUsedBytes = parsedTotal;
      }
      const nextUsersBody = doc.querySelector('#users-table tbody');
      const curUsersBody = document.querySelector('#users-table tbody');
      if (nextUsersBody && curUsersBody) curUsersBody.innerHTML = nextUsersBody.innerHTML;

      const nextInvBody = doc.querySelector('#invites-table tbody');
      const curInvBody = document.querySelector('#invites-table tbody');
      if (nextInvBody && curInvBody) curInvBody.innerHTML = nextInvBody.innerHTML;

      const nextInactive = doc.getElementById('inactive-invites-wrap');
      const curInactive = document.getElementById('inactive-invites-wrap');
      if (nextInactive && curInactive) curInactive.innerHTML = nextInactive.innerHTML;

      if (window.__EDGE_SYNC_LOCALE__ && typeof window.__EDGE_SYNC_SET_LOCALE__ === 'function') {
        window.__EDGE_SYNC_SET_LOCALE__(window.__EDGE_SYNC_LOCALE__);
      }
      formatLocalTimestamps();
    }
    window.__EDGE_SYNC_REFRESH__ = refreshAdminData;

    // Symmetric dialog cancel/backdrop/close + mobile Bottom Sheet swipe-to-dismiss
    document.querySelectorAll('dialog').forEach((dlg) => {
      dlg.addEventListener('cancel', (e) => {
        e.preventDefault();
        closeDialog(dlg);
      });
      dlg.addEventListener('close', () => {
        clearDragDepthStyles();
        dlg.style.transform = '';
        dlg.style.removeProperty('--sheet-drag-y');
        dlg.classList.remove('is-dragging', 'is-closing');
        syncModalDepth();
      });
      dlg.addEventListener('click', (e) => {
        if (e.target === dlg) closeDialog(dlg);
      });

      let startY = 0;
      let deltaY = 0;
      let tracking = false;
      dlg.addEventListener('touchstart', (e) => {
        if (!isMobileViewport() || e.touches.length !== 1 || dlg.scrollTop > 0) return;
        const target = e.target;
        if (target && target.closest && target.closest('input, textarea, select')) return;
        startY = e.touches[0].clientY;
        deltaY = 0;
        tracking = true;
      }, { passive: true });
      dlg.addEventListener('touchmove', (e) => {
        if (!tracking || e.touches.length !== 1) return;
        if (dlg.scrollTop > 0) { tracking = false; clearDragDepthStyles(); return; }
        deltaY = e.touches[0].clientY - startY;
        if (deltaY > 6) {
          const clamped = Math.min(deltaY, 320);
          dlg.classList.add('is-dragging');
          dlg.style.transform = 'translateY(' + clamped + 'px)';
          document.body.classList.add('is-sheet-dragging');
          if (mainEl && !REDUCED_MOTION) {
            const p = Math.min(1, clamped / 260);
            mainEl.style.transform = 'scale(' + (0.975 + 0.025 * p).toFixed(4) + ')';
            mainEl.style.opacity = (0.9 + 0.1 * p).toFixed(3);
          }
        }
      }, { passive: true });
      dlg.addEventListener('touchend', () => {
        if (!tracking) return;
        tracking = false;
        dlg.classList.remove('is-dragging');
        const finalY = Math.min(Math.max(deltaY, 0), 320);
        clearDragDepthStyles();
        if (finalY > 76) {
          dlg.style.setProperty('--sheet-drag-y', finalY + 'px');
          dlg.style.transform = '';
          closeDialog(dlg);
        } else {
          dlg.style.transform = '';
        }
        deltaY = 0;
      });
      dlg.addEventListener('touchcancel', () => {
        if (!tracking) return;
        tracking = false;
        deltaY = 0;
        dlg.classList.remove('is-dragging');
        dlg.style.transform = '';
        clearDragDepthStyles();
      });
    });
    document.querySelectorAll('[data-close-dialog]').forEach((b) => {
      b.addEventListener('click', () => {
        const dlg = document.getElementById(b.dataset.closeDialog);
        if (dlg) closeDialog(dlg);
      });
    });

    document.getElementById('logout-btn').addEventListener('click', async () => {
      clearCachedVaultKey();
      await fetch('/api/auth/logout', { method: 'POST' });
      window.location.href = '/';
    });

    // Event delegation so buttons keep working seamlessly across zero-reload refreshes
    document.addEventListener('click', async (e) => {
      const target = e.target && e.target.closest ? e.target.closest('button') : null;
      if (!target) return;

      if (target.dataset.copy) {
        await navigator.clipboard.writeText(target.dataset.copy);
        target.textContent = t('copied');
        return;
      }
      if (target.dataset.copyEntry) {
        await navigator.clipboard.writeText(target.dataset.copyEntry);
        target.textContent = t('btnCopiedEntry');
        setTimeout(() => { target.textContent = t('btnSelfEntry'); }, 1600);
        return;
      }
      if (target.dataset.revoke) {
        const res = await fetch('/api/admin/invites/' + encodeURIComponent(target.dataset.revoke), { method: 'DELETE' });
        if (res.ok) await refreshAdminData();
        else showTop(t('revokeFailed'), false);
        return;
      }
      if (target.id === 'prune-invites-btn') {
        target.disabled = true;
        target.textContent = t('pruningText');
        const res = await fetch('/api/admin/invites/inactive', { method: 'DELETE' });
        if (res.ok) await refreshAdminData();
        else {
          showTop(t('pruneFailed'), false);
          target.disabled = false;
          target.textContent = t('btnPruneInactive');
        }
        return;
      }
      if (target.dataset.action === 'pair-self') {
        handlePairSelfClick(target);
        return;
      }
      if (target.dataset.action === 'quota') {
        handleQuotaClick(target);
        return;
      }
      if (target.dataset.action === 'reset') {
        handleResetClick(target);
        return;
      }
    });

    // Dialog 1: Admin Self Pairing (Zero-flash QR-only refresh + optimistic click + in-place regenerate)
    const pairDialog = document.getElementById('pair-dialog');
    const pdForm = document.getElementById('pd-form');
    const pdResult = document.getElementById('pd-result');
    const pdMsg = document.getElementById('pd-msg');
    const pdPass = document.getElementById('pd-password');
    const pdSubmit = document.getElementById('pd-submit');
    const pdDeepLinkBtn = document.getElementById('pd-deeplink');
    const pdQrEl = document.getElementById('pd-qr');
    const pdQrWaitEl = document.getElementById('pd-qr-wait');
    const pdCopyLinkBtn = document.getElementById('pd-copy-link');
    const pdRegenBtn = document.getElementById('pd-regen-btn');
    const pdCopyHintEl = document.getElementById('pd-copy-hint');
    const pdFallbackEl = document.getElementById('pd-fallback');
    let pdTimer = null;
    let pdDeadline = 0;
    let pdLockTimer = null;
    let pdLockLeft = 0;
    let pdWaitRevealTimer = null;
    let pdFallbackTimer = null;
    let pairReqSeq = 0;
    let activePairLinks = null;
    let pendingPairPromise = null;

    function setPdSubmitShimmer(active, label) {
      pdSubmit.disabled = active;
      pdSubmit.classList.toggle('is-shimmering', active);
      if (active) {
        pdSubmit.innerHTML = '';
        const span = document.createElement('span');
        span.className = 'btn-label';
        span.textContent = label;
        pdSubmit.appendChild(span);
      } else {
        pdSubmit.textContent = label;
      }
    }

    function clearQrWaitOverlay() {
      if (pdWaitRevealTimer) { clearTimeout(pdWaitRevealTimer); pdWaitRevealTimer = null; }
      pdQrWaitEl.classList.remove('is-visible');
    }

    function resetPairDialog() {
      pairReqSeq += 1;
      activePairLinks = null;
      pendingPairPromise = null;
      clearQrWaitOverlay();
      if (pdTimer) { clearInterval(pdTimer); pdTimer = null; }
      if (pdLockTimer) { clearInterval(pdLockTimer); pdLockTimer = null; }
      if (pdFallbackTimer) { clearTimeout(pdFallbackTimer); pdFallbackTimer = null; }
      pdDeadline = 0;
      pdLockLeft = 0;
      pdPass.value = '';
      pdMsg.className = 'msg';
      pdMsg.textContent = '';
      setPdSubmitShimmer(false, t('pdSubmit'));
      pdQrEl.innerHTML = '';
      pdQrEl.classList.remove('is-qr-ready');
      pdDeepLinkBtn.href = '#';
      pdDeepLinkBtn.textContent = t('openObsidianPair');
      pdCopyLinkBtn.textContent = t('copyPairLink');
      pdCopyLinkBtn.classList.remove('hidden');
      pdRegenBtn.classList.add('hidden');
      pdCopyHintEl.classList.add('hidden');
      pdFallbackEl.classList.add('hidden');
      pdForm.classList.remove('hidden');
      pdResult.classList.add('hidden');
    }
    pairDialog.addEventListener('close', resetPairDialog);

    function startPdCooldown(seconds) {
      if (pdLockTimer) clearInterval(pdLockTimer);
      pdLockLeft = Math.max(1, Math.ceil(seconds));
      pdSubmit.disabled = true;
      pdSubmit.textContent = t('rateLimitedWait', { s: pdLockLeft });
      pdLockTimer = setInterval(() => {
        pdLockLeft -= 1;
        if (pdLockLeft <= 0) {
          clearInterval(pdLockTimer);
          pdLockTimer = null;
          pdSubmit.disabled = false;
          pdSubmit.textContent = t('pdSubmit');
        } else {
          pdSubmit.textContent = t('rateLimitedWait', { s: pdLockLeft });
        }
      }, 1000);
    }

    function renderPdCountdown() {
      if (!pdDeadline) return;
      const cdEl = document.getElementById('pd-countdown');
      const left = Math.max(0, Math.ceil((pdDeadline - Date.now()) / 1000));
      if (left <= 0) {
        cdEl.textContent = t('pairExpiredHint');
        pdCopyLinkBtn.classList.add('hidden');
        pdRegenBtn.classList.remove('hidden');
        if (pdTimer) { clearInterval(pdTimer); pdTimer = null; }
      } else {
        cdEl.textContent = t('pairCountdownPrefix', { s: left });
        pdCopyLinkBtn.classList.remove('hidden');
        pdRegenBtn.classList.add('hidden');
      }
    }

    function armPdDeepLinkFeedback() {
      if (pdFallbackTimer) clearTimeout(pdFallbackTimer);
      pdDeepLinkBtn.textContent = t('pairSendingObsidian');
      pdFallbackTimer = setTimeout(() => {
        pdFallbackTimer = null;
        if (pairDialog.open && document.visibilityState === 'visible') {
          pdDeepLinkBtn.textContent = t('openObsidianPair');
          pdFallbackEl.classList.remove('hidden');
        }
      }, 2000);
    }

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden' && pdFallbackTimer) {
        clearTimeout(pdFallbackTimer);
        pdFallbackTimer = null;
      } else if (document.visibilityState === 'visible' && pairDialog.open) {
        pdDeepLinkBtn.textContent = t('openObsidianPair');
      }
    });

    pdDeepLinkBtn.addEventListener('click', async (e) => {
      if (activePairLinks && activePairLinks.deepLink) {
        armPdDeepLinkFeedback();
        return;
      }
      e.preventDefault();
      if (pendingPairPromise) {
        pdDeepLinkBtn.textContent = t('pairSendingObsidian');
        const resolved = await pendingPairPromise;
        if (resolved && resolved.deepLink && pairDialog.open) {
          armPdDeepLinkFeedback();
          window.EdgeSyncCrypto.launchObsidianUri(resolved.deepLink);
        } else if (pairDialog.open) {
          pdDeepLinkBtn.textContent = t('openObsidianPair');
        }
      }
    });

    pdCopyLinkBtn.addEventListener('click', async () => {
      let links = activePairLinks;
      if (!links && pendingPairPromise) {
        links = await pendingPairPromise;
      }
      if (!links || !links.landingUrl) return;
      await navigator.clipboard.writeText(links.landingUrl);
      pdCopyLinkBtn.textContent = t('copied');
      pdCopyHintEl.classList.remove('hidden');
    });

    function showPairResult(vaultKeyB64, pairData) {
      clearQrWaitOverlay();
      const encoded = window.EdgeSyncCrypto.encodePairingPayload({
        serverUrl: window.location.origin,
        pairingCode: pairData.pairingCode,
        username: ADMIN_USERNAME,
        vaultKey: vaultKeyB64,
        expiresAt: pairData.expiresAt,
      });
      const deepLink = window.EdgeSyncCrypto.buildPairingDeepLink(encoded);
      const landingUrl = window.EdgeSyncCrypto.buildPairingLandingUrl({
        serverUrl: window.location.origin,
        pairingCode: pairData.pairingCode,
        vaultKey: vaultKeyB64,
        username: ADMIN_USERNAME,
      });
      activePairLinks = { deepLink, landingUrl };
      pdDeepLinkBtn.href = window.EdgeSyncCrypto.toObsidianLaunchHref(deepLink);
      pdDeepLinkBtn.textContent = t('openObsidianPair');
      pdQrEl.classList.remove('is-qr-ready');
      pdQrEl.innerHTML = window.EdgeSyncCrypto.makeQrSvg(landingUrl, 200);
      void pdQrEl.offsetWidth;
      pdQrEl.classList.add('is-qr-ready');
      pdPass.value = '';
      setPdSubmitShimmer(false, t('pdSubmit'));
      pdForm.classList.add('hidden');
      pdResult.classList.remove('hidden');
      pdCopyLinkBtn.textContent = t('copyPairLink');
      pdCopyLinkBtn.classList.remove('hidden');
      pdRegenBtn.classList.add('hidden');
      pdCopyHintEl.classList.add('hidden');
      pdFallbackEl.classList.add('hidden');
      if (pdTimer) clearInterval(pdTimer);
      pdDeadline = pairData.expiresAt;
      renderPdCountdown();
      pdTimer = setInterval(renderPdCountdown, 1000);
      return activePairLinks;
    }

    function requestPairWithCachedKey(cachedVk) {
      const seq = ++pairReqSeq;
      activePairLinks = null;
      pdQrEl.innerHTML = '';
      pdQrEl.classList.remove('is-qr-ready');
      pdCopyLinkBtn.textContent = t('copyPairLink');
      pdCopyLinkBtn.classList.remove('hidden');
      pdRegenBtn.classList.add('hidden');
      pdCopyHintEl.classList.add('hidden');
      pdFallbackEl.classList.add('hidden');
      document.getElementById('pd-countdown').textContent = t('pairCountdownPrefix', { s: ${PAIRING_TTL_SECONDS} });

      // Anti-flash gate: only reveal subtle QR wait shimmer if request takes >150ms
      clearQrWaitOverlay();
      pdWaitRevealTimer = setTimeout(() => {
        if (seq === pairReqSeq && pairDialog.open && !activePairLinks) {
          pdQrWaitEl.classList.add('is-visible');
        }
      }, 150);

      pendingPairPromise = (async () => {
        try {
          const pairRes = await fetch('/api/pairing/create', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ deviceName: 'Admin Self Pair' }),
          });
          const pairData = await pairRes.json();
          if (seq !== pairReqSeq || !pairDialog.open) return null;
          if (pairRes.ok) {
            return showPairResult(cachedVk, pairData);
          }
          clearQrWaitOverlay();
          if (pairRes.status === 401) {
            clearCachedVaultKey();
            pdMsg.textContent = t('pdSessionExpired');
          } else {
            pdMsg.textContent = pairData.error?.message || t('pairCreateFailed');
          }
          pdMsg.className = 'msg show err';
        } catch (_) {
          if (seq !== pairReqSeq || !pairDialog.open) return null;
          clearQrWaitOverlay();
          pdMsg.textContent = t('networkError');
          pdMsg.className = 'msg show err';
        }
        pdResult.classList.add('hidden');
        pdForm.classList.remove('hidden');
        pdPass.focus();
        return null;
      })();
      return pendingPairPromise;
    }

    pdRegenBtn.addEventListener('click', () => {
      const cachedVk = readCachedVaultKey();
      if (cachedVk) {
        void requestPairWithCachedKey(cachedVk);
      } else {
        pdResult.classList.add('hidden');
        pdForm.classList.remove('hidden');
        pdPass.focus();
      }
    });

    async function handlePairSelfClick() {
      resetPairDialog();
      const cachedVk = readCachedVaultKey();
      if (cachedVk) {
        pdForm.classList.add('hidden');
        pdResult.classList.remove('hidden');
        openDialog(pairDialog);
        void requestPairWithCachedKey(cachedVk);
        return;
      }
      openDialog(pairDialog);
      pdPass.focus();
    }

    pdForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      pdMsg.className = 'msg';
      const password = pdPass.value;
      setPdSubmitShimmer(true, t('derivingKey'));
      try {
        const saltRes = await fetch('/api/auth/salt?username=' + encodeURIComponent(ADMIN_USERNAME));
        const saltData = await saltRes.json();
        if (!saltRes.ok) {
          pdMsg.textContent = saltData.error?.message || t('pdWrongPassword');
          pdMsg.className = 'msg show err';
          if (saltRes.status === 429 && saltData.error?.retryAfterSeconds) {
            setPdSubmitShimmer(false, t('pdSubmit'));
            startPdCooldown(saltData.error.retryAfterSeconds);
          } else {
            setPdSubmitShimmer(false, t('pdSubmit'));
          }
          return;
        }
        const derived = await window.EdgeSyncCrypto.deriveMasterKeys(ADMIN_USERNAME, password, saltData.salt);
        const loginRes = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: ADMIN_USERNAME, authSecret: derived.authSecret, deviceName: 'Admin Self Pair', skipCookie: true }),
        });
        const loginData = await loginRes.json();
        if (!loginRes.ok) {
          pdMsg.textContent = loginData.error?.message || t('pdWrongPassword');
          pdMsg.className = 'msg show err';
          if (loginRes.status === 429 && loginData.error?.retryAfterSeconds) {
            setPdSubmitShimmer(false, t('pdSubmit'));
            startPdCooldown(loginData.error.retryAfterSeconds);
          } else {
            setPdSubmitShimmer(false, t('pdSubmit'));
          }
          return;
        }
        const okKey = await window.EdgeSyncCrypto.verifyKeyCheck(derived.vaultKeyBytes, loginData.keyCheck);
        if (!okKey) {
          pdMsg.textContent = t('keyCheckFailed');
          pdMsg.className = 'msg show err';
          setPdSubmitShimmer(false, t('pdSubmit'));
          return;
        }
        writeCachedVaultKey(derived.vaultKeyB64);
        const pairRes = await fetch('/api/pairing/create', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + loginData.token },
          body: JSON.stringify({ deviceName: 'Admin Self Pair' }),
        });
        const pairData = await pairRes.json();
        fetch('/api/auth/logout', {
          method: 'POST',
          headers: { 'Authorization': 'Bearer ' + loginData.token },
        }).catch(() => {});
        if (!pairRes.ok) {
          pdMsg.textContent = pairData.error?.message || t('pairCreateFailed');
          pdMsg.className = 'msg show err';
          setPdSubmitShimmer(false, t('pdSubmit'));
          return;
        }
        showPairResult(derived.vaultKeyB64, pairData);
      } catch (_) {
        pdMsg.textContent = t('cryptoError');
        pdMsg.className = 'msg show err';
        setPdSubmitShimmer(false, t('pdSubmit'));
      }
    });

    // Dialog 2: Account Configuration
    const quotaDialog = document.getElementById('quota-dialog');
    const qdForm = document.getElementById('qd-form');
    const qdQuota = document.getElementById('qd-quota');
    const qdMaxFile = document.getElementById('qd-maxfile');
    const qdMsg = document.getElementById('qd-msg');
    const qdWarn = document.getElementById('qd-warn');
    const qdSubmit = document.getElementById('qd-submit');
    let qdTargetUserId = '';
    let qdTargetName = '';
    let qdTargetUsedBytes = 0;

    function refreshQuotaValidation() {
      const qVal = Number(qdQuota.value);
      const mfVal = Number(qdMaxFile.value);
      const err = validateQuotaInputs(qVal, mfVal);
      if (err) {
        qdMsg.textContent = err;
        qdMsg.className = 'msg show err';
        qdWarn.classList.remove('show');
        qdSubmit.disabled = true;
        return false;
      }
      qdMsg.className = 'msg';
      qdSubmit.disabled = false;
      if (qVal * 1048576 < qdTargetUsedBytes) qdWarn.classList.add('show');
      else qdWarn.classList.remove('show');
      return true;
    }

    qdQuota.addEventListener('input', refreshQuotaValidation);
    qdMaxFile.addEventListener('input', refreshQuotaValidation);
    document.querySelectorAll('[data-qd-quota]').forEach((b) => {
      b.addEventListener('click', () => { qdQuota.value = b.dataset.qdQuota; refreshQuotaValidation(); });
    });
    document.querySelectorAll('[data-qd-maxfile]').forEach((b) => {
      b.addEventListener('click', () => { qdMaxFile.value = b.dataset.qdMaxfile; refreshQuotaValidation(); });
    });

    function handleQuotaClick(b) {
      qdTargetUserId = b.dataset.id;
      qdTargetName = b.dataset.name;
      qdTargetUsedBytes = Number(b.dataset.used || 0);
      document.getElementById('quota-dialog-title').textContent = t('qdTitle') + ' · ' + qdTargetName;
      document.getElementById('qd-ref').textContent = t('qdRefStrip', {
        used: fmtBytes(qdTargetUsedBytes),
        total: fmtBytes(totalUsedBytes),
      });
      qdQuota.value = b.dataset.quota;
      qdMaxFile.value = b.dataset.maxfile;
      qdSubmit.textContent = t('qdSaveBtn');
      refreshQuotaValidation();
      openDialog(quotaDialog);
    }

    qdForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!refreshQuotaValidation()) return;
      qdSubmit.disabled = true;
      qdSubmit.textContent = t('qdSavingText');
      try {
        const res = await fetch('/api/admin/users/' + encodeURIComponent(qdTargetUserId) + '/quota', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            quotaBytes: Math.floor(Number(qdQuota.value)) * 1048576,
            maxFileBytes: Math.floor(Number(qdMaxFile.value)) * 1048576,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          qdMsg.textContent = data.error?.message || t('qdSaveFailed');
          qdMsg.className = 'msg show err';
          qdSubmit.disabled = false;
          qdSubmit.textContent = t('qdSaveBtn');
          return;
        }
        closeDialog(quotaDialog);
        await refreshAdminData();
      } catch (_) {
        qdMsg.textContent = t('networkError');
        qdMsg.className = 'msg show err';
        qdSubmit.disabled = false;
        qdSubmit.textContent = t('qdSaveBtn');
      }
    });

    // Dialog 3: Reset Friend Slot
    const resetDialog = document.getElementById('reset-dialog');
    const rdConfirm = document.getElementById('rd-confirm');
    const rdResult = document.getElementById('rd-result');
    const rdMsg = document.getElementById('rd-msg');
    const rdSubmit = document.getElementById('rd-submit');
    let rdTargetUserId = '';
    let rdTargetName = '';
    let rdCompleted = false;

    resetDialog.addEventListener('close', () => {
      if (rdCompleted) refreshAdminData();
    });

    function handleResetClick(b) {
      rdTargetUserId = b.dataset.id;
      rdTargetName = b.dataset.name;
      rdCompleted = false;
      document.getElementById('rd-lead').textContent = t('rdConfirmLead', { user: rdTargetName });
      rdMsg.className = 'msg';
      rdSubmit.disabled = false;
      rdSubmit.textContent = t('rdSubmit');
      rdConfirm.classList.remove('hidden');
      rdResult.classList.add('hidden');
      openDialog(resetDialog);
    }

    rdSubmit.addEventListener('click', async () => {
      rdMsg.className = 'msg';
      rdSubmit.disabled = true;
      rdSubmit.textContent = t('rdSubmitting');
      try {
        const res = await fetch('/api/admin/users/' + encodeURIComponent(rdTargetUserId) + '/reset', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{}',
        });
        const data = await res.json();
        if (!res.ok) {
          rdMsg.textContent = data.error?.message || t('rdFailed');
          rdMsg.className = 'msg show err';
          rdSubmit.disabled = false;
          rdSubmit.textContent = t('rdSubmit');
          return;
        }
        rdCompleted = true;
        const resetUrl = data.inviteUrl || (window.location.origin + '/invite/' + (data.inviteCode || ''));
        document.getElementById('rd-summary').textContent = t('rdSummary', {
          freed: fmtBytes(data.freedBytes || 0),
          sessions: data.revokedSessions || 0,
        });
        document.getElementById('rd-link').textContent = resetUrl;
        rdConfirm.classList.add('hidden');
        rdResult.classList.remove('hidden');
        const copyBtn = document.getElementById('rd-copy');
        copyBtn.textContent = t('rdCopyLink');
        copyBtn.onclick = async () => {
          await navigator.clipboard.writeText(resetUrl);
          copyBtn.textContent = t('copied');
        };
      } catch (_) {
        rdMsg.textContent = t('networkError');
        rdMsg.className = 'msg show err';
        rdSubmit.disabled = false;
        rdSubmit.textContent = t('rdSubmit');
      }
    });

    document.getElementById('rd-done').addEventListener('click', () => {
      closeDialog(resetDialog);
    });

    // Dialog 4: Create New Invite
    const inviteDialog = document.getElementById('invite-dialog');
    const idForm = document.getElementById('id-form');
    const idResult = document.getElementById('id-result');
    const idMsg = document.getElementById('id-msg');
    const idDays = document.getElementById('id-days');
    const idUses = document.getElementById('id-uses');
    const idQuota = document.getElementById('id-quota');
    const idMaxFile = document.getElementById('id-maxfile');
    const idSubmit = document.getElementById('id-submit');
    let idCompleted = false;

    function refreshInviteValidation() {
      const days = Number(idDays.value);
      const uses = Number(idUses.value);
      const qVal = Number(idQuota.value);
      const mfVal = Number(idMaxFile.value);
      let err = '';
      if (!Number.isFinite(days) || days < 1 || days > 365) err = t('valDaysRange');
      else if (!Number.isFinite(uses) || uses < 1 || uses > 100) err = t('valUsesRange');
      else err = validateQuotaInputs(qVal, mfVal);
      if (err) {
        idMsg.textContent = err;
        idMsg.className = 'msg show err';
        idSubmit.disabled = true;
        return false;
      }
      idMsg.className = 'msg';
      idSubmit.disabled = false;
      return true;
    }

    [idDays, idUses, idQuota, idMaxFile].forEach((el) => el.addEventListener('input', refreshInviteValidation));
    document.querySelectorAll('[data-id-quota]').forEach((b) => {
      b.addEventListener('click', () => { idQuota.value = b.dataset.idQuota; refreshInviteValidation(); });
    });
    document.querySelectorAll('[data-id-maxfile]').forEach((b) => {
      b.addEventListener('click', () => { idMaxFile.value = b.dataset.idMaxfile; refreshInviteValidation(); });
    });

    inviteDialog.addEventListener('close', () => {
      if (idCompleted) refreshAdminData();
    });

    document.getElementById('open-invite-dialog').addEventListener('click', () => {
      idCompleted = false;
      idDays.value = '7';
      idUses.value = '5';
      idQuota.value = '1024';
      idMaxFile.value = '20';
      idSubmit.textContent = t('idSubmit');
      idForm.classList.remove('hidden');
      idResult.classList.add('hidden');
      refreshInviteValidation();
      openDialog(inviteDialog);
    });

    idForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!refreshInviteValidation()) return;
      idSubmit.disabled = true;
      idSubmit.textContent = t('idSubmitting');
      try {
        const res = await fetch('/api/admin/invites', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            expiresInDays: Math.floor(Number(idDays.value)),
            maxUses: Math.floor(Number(idUses.value)),
            quotaBytes: Math.floor(Number(idQuota.value)) * 1048576,
            maxFileBytes: Math.floor(Number(idMaxFile.value)) * 1048576,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          idMsg.textContent = data.error?.message || t('idFailed');
          idMsg.className = 'msg show err';
          idSubmit.disabled = false;
          idSubmit.textContent = t('idSubmit');
          return;
        }
        idCompleted = true;
        const inviteUrl = data.inviteUrl || (window.location.origin + '/invite/' + data.invite.code);
        document.getElementById('id-link').textContent = inviteUrl;
        idForm.classList.add('hidden');
        idResult.classList.remove('hidden');
        const copyBtn = document.getElementById('id-copy');
        copyBtn.textContent = t('idCopyLink');
        copyBtn.onclick = async () => {
          await navigator.clipboard.writeText(inviteUrl);
          copyBtn.textContent = t('copied');
        };
      } catch (_) {
        idMsg.textContent = t('networkError');
        idMsg.className = 'msg show err';
        idSubmit.disabled = false;
        idSubmit.textContent = t('idSubmit');
      }
    });

    document.getElementById('id-done').addEventListener('click', () => {
      closeDialog(inviteDialog);
    });

    // React to 0ms language switch inside live open dialogs & version status
    window.addEventListener('edge-sync-locale-change', () => {
      renderVersionState();
      renderPdCountdown();
      if (pdLockTimer && pdLockLeft > 0) pdSubmit.textContent = t('rateLimitedWait', { s: pdLockLeft });
      if (qdTargetName && quotaDialog.open) {
        document.getElementById('quota-dialog-title').textContent = t('qdTitle') + ' · ' + qdTargetName;
        document.getElementById('qd-ref').textContent = t('qdRefStrip', {
          used: fmtBytes(qdTargetUsedBytes),
          total: fmtBytes(totalUsedBytes),
        });
        refreshQuotaValidation();
      }
      if (rdTargetName && resetDialog.open) {
        document.getElementById('rd-lead').textContent = t('rdConfirmLead', { user: rdTargetName });
      }
      if (inviteDialog.open) refreshInviteValidation();
    });
  })();
  </script>`;
  return layout(t.adminTitle, 'adminTitle', body, locale, true);
}
