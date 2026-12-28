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

const BASE_STYLES = `
:root {
  --bg: #fafafa;
  --surface: #ffffff;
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
  --radius: 10px;
  --mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  --sans: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
}
@media (prefers-color-scheme: dark) {
  :root {
    --bg: #0c0d0f;
    --surface: #14161a;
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
* { box-sizing: border-box; }
body {
  margin: 0;
  background: var(--bg);
  color: var(--text);
  font-family: var(--sans);
  font-size: 14px;
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
}
.num, .tabular { font-variant-numeric: tabular-nums; }
.mono { font-family: var(--mono); font-variant-numeric: tabular-nums; }
.wrap {
  max-width: 460px;
  margin: 40px auto;
  padding: env(safe-area-inset-top) max(16px, env(safe-area-inset-right)) max(32px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left));
}
.wrap-wide {
  max-width: 960px;
  margin: 32px auto;
  padding: env(safe-area-inset-top) max(20px, env(safe-area-inset-right)) max(64px, env(safe-area-inset-bottom)) max(20px, env(safe-area-inset-left));
}
.top-bar {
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
  border-radius: 7px;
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
select.lang-select:focus { outline: 2px solid var(--accent); outline-offset: -1px; }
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
  width: 248px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.14);
  padding: 12px;
  z-index: 40;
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
  padding: 0 6px;
  height: 32px;
  border-radius: 6px;
}
button.menu-danger:hover {
  background: var(--danger-bg);
}
.card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 22px 24px;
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
h1 { margin: 0; font-size: 19px; font-weight: 600; letter-spacing: -0.01em; }
h2 { margin: 0; font-size: 15px; font-weight: 600; }
.sub { margin: 4px 0 0; color: var(--muted); font-size: 13px; }
label { display: flex; flex-direction: column; gap: 6px; font-size: 13px; font-weight: 500; }
input {
  width: 100%;
  padding: 9px 11px;
  border: 1px solid var(--border);
  border-radius: 7px;
  background: var(--bg);
  color: var(--text);
  font-size: 14px;
  font-family: inherit;
}
input:focus { outline: 2px solid var(--accent); outline-offset: -1px; }
input[readonly] { opacity: 0.72; }
button, .btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 34px;
  padding: 0 13px;
  border-radius: 7px;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text);
  font-size: 13px;
  font-weight: 500;
  text-decoration: none;
  white-space: nowrap;
  cursor: pointer;
}
button.primary, .btn.primary {
  background: var(--accent);
  color: var(--accent-fg);
  border-color: var(--accent);
}
button.danger {
  color: var(--danger);
  border-color: var(--border);
}
button.danger-solid {
  background: var(--danger);
  color: #ffffff;
  border-color: var(--danger);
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
button.link-btn.active { color: var(--text); font-weight: 600; }
button:disabled { opacity: 0.5; cursor: not-allowed; }
.msg {
  padding: 10px 12px;
  border-radius: 7px;
  font-size: 13px;
  display: none;
}
.msg.show { display: block; }
.msg.err { background: var(--danger-bg); color: var(--danger); border: 1px solid var(--danger); }
.msg.warn { background: var(--warn-bg); color: var(--warn); border: 1px solid var(--warn); }
.msg.ok { background: var(--ok-bg); color: var(--ok); border: 1px solid var(--ok); }
.qr-box {
  display: flex;
  justify-content: center;
  padding: 14px;
  background: #ffffff;
  border: 1px solid var(--border);
  border-radius: 8px;
}
.recovery-box, .code-box {
  padding: 11px 12px;
  border: 1px dashed var(--border);
  border-radius: 8px;
  background: var(--bg);
  word-break: break-all;
  font-size: 12.5px;
  line-height: 1.55;
}
.ref-strip {
  padding: 10px 12px;
  border-radius: 7px;
  background: var(--bg);
  border: 1px solid var(--border);
  font-size: 12px;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}
.impact-list {
  margin: 0;
  padding-left: 18px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 13px;
  color: var(--text);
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
  padding: 16px 20px;
  min-width: 0;
}
.stat-label { font-size: 12px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.stat-val { font-size: 18px; font-weight: 600; margin-top: 4px; font-variant-numeric: tabular-nums; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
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
.badge {
  display: inline-block;
  padding: 2px 7px;
  border-radius: 999px;
  font-size: 11px;
  border: 1px solid var(--border);
  white-space: nowrap;
}
.badge.ok { color: var(--ok); border-color: var(--ok); }
.badge.muted { color: var(--muted); }
.bar {
  width: 96px;
  height: 5px;
  background: var(--border);
  border-radius: 999px;
  overflow: hidden;
  margin-top: 4px;
}
.bar-fill { height: 100%; background: var(--text); }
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
  transition: transform 0.15s ease;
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
  box-shadow: 0 18px 48px rgba(0, 0, 0, 0.22);
}
dialog::backdrop {
  background: rgba(0, 0, 0, 0.45);
}
.dialog-handle { display: none; }
.dialog-body { padding: 22px 24px; }
.hidden { display: none !important; }

@media (max-width: 680px) {
  .wrap { margin: 16px auto; }
  .wrap-wide {
    margin: 14px auto;
    padding-left: max(16px, env(safe-area-inset-left));
    padding-right: max(16px, env(safe-area-inset-right));
  }
  .card { padding: 16px; }
  .stats-grid { grid-template-columns: repeat(3, 1fr); gap: 8px; }
  .stat-card { padding: 10px 10px; }
  .stat-label { font-size: 11px; }
  .stat-val { font-size: 15px; }
  select.lang-select { height: 38px; font-size: 14px; }
  button.account-capsule { height: 38px; }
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
    padding: 8px 0;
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
  /* Bottom Sheet modal on mobile */
  dialog {
    margin: auto 0 0 0;
    width: 100vw;
    max-width: 100vw;
    max-height: 90dvh;
    border-radius: 16px 16px 0 0;
    border-left: none;
    border-right: none;
    border-bottom: none;
    padding-bottom: env(safe-area-inset-bottom);
  }
  .dialog-handle {
    display: block;
    width: 36px;
    height: 4px;
    border-radius: 999px;
    background: var(--border);
    margin: 10px auto 0;
  }
  .dialog-body { padding: 14px 16px 20px; }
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
    buildPairingLandingUrl,
    makeQrSvg,
  };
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
  return `<div class="top-bar">
    <div class="top-brand">
      <h1>${escapeHtml(title)}</h1>
    </div>
    <div class="top-controls">
      ${renderLangSelect(locale)}
    </div>
  </div>`;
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
  <main class="${wide ? 'wrap-wide' : 'wrap'}">
    ${body}
  </main>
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

      <form id="login-form" class="stack">
        <label>
          <span ${i18nAttr('usernameLabel')}>${escapeHtml(t.usernameLabel)}</span>
          <input id="login-username" value="${safePrefill}" autocomplete="username" placeholder="username" required />
        </label>
        <label>
          <span ${i18nAttr('masterPasswordLabel')}>${escapeHtml(t.masterPasswordLabel)}</span>
          <input id="login-password" type="password" autocomplete="current-password" required />
        </label>
        <button type="submit" id="login-btn" class="primary num" ${i18nAttr('loginBtn')}>${escapeHtml(t.loginBtn)}</button>
      </form>

      <div id="pair-result" class="stack hidden">
        <div class="row-between">
          <strong id="pair-user"></strong>
          <span id="pair-usage" class="sub num"></span>
        </div>
        <a id="pair-deeplink" class="btn primary" href="#" ${i18nAttr('openObsidianPair')}>${escapeHtml(t.openObsidianPair)}</a>
        <div id="pair-qr" class="qr-box"></div>
        <div class="row-between">
          <span id="pair-countdown" class="sub num">${escapeHtml(countdownInit)}</span>
          <button type="button" id="copy-link" ${i18nAttr('copyPairLink')}>${escapeHtml(t.copyPairLink)}</button>
        </div>
        <details class="fold">
          <summary><span ${i18nAttr('copyRawCodeTitle')}>${escapeHtml(t.copyRawCodeTitle)}</span></summary>
          <div class="fold-body">
            <div id="pair-payload" class="recovery-box mono"></div>
            <div class="row-end">
              <button type="button" id="copy-raw" ${i18nAttr('copyRawCodeBtn')}>${escapeHtml(t.copyRawCodeBtn)}</button>
            </div>
          </div>
        </details>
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

        const derived = await window.EdgeSyncCrypto.deriveMasterKeys(username, password, saltData.salt);
        const loginRes = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, authSecret: derived.authSecret, deviceName: 'Web Portal' }),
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
        document.getElementById('pair-deeplink').href = deepLink;
        document.getElementById('pair-payload').textContent = encoded;
        document.getElementById('pair-qr').innerHTML = window.EdgeSyncCrypto.makeQrSvg(landingUrl, 210);
        document.getElementById('login-password').value = '';
        loginForm.classList.add('hidden');
        pairResult.classList.remove('hidden');

        document.getElementById('copy-link').onclick = async () => {
          await navigator.clipboard.writeText(landingUrl);
          document.getElementById('copy-link').textContent = t('copied');
        };
        document.getElementById('copy-raw').onclick = async () => {
          await navigator.clipboard.writeText(encoded);
          document.getElementById('copy-raw').textContent = t('copied');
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

  const body = `
  <div class="stack">
    ${renderPublicTopBar(t.appName, locale)}
    <section class="card stack">
      <div>
        <h2 ${i18nAttr('landingHeading')}>${escapeHtml(t.landingHeading)}</h2>
        <p class="sub" ${i18nAttr('landingSub')}>${escapeHtml(t.landingSub)}</p>
      </div>
      <div id="land-msg" class="msg"></div>

      <div id="land-main" class="stack">
        <a id="land-open-btn" class="btn primary" href="#" ${i18nAttr('openObsidianPair')}>${escapeHtml(t.openObsidianPair)}</a>
        <div class="row-between">
          <span id="land-countdown" class="sub num">${escapeHtml(countdownInit)}</span>
          <button type="button" id="land-copy-link" ${i18nAttr('copyPairLink')}>${escapeHtml(t.copyPairLink)}</button>
        </div>

        <details class="fold">
          <summary><span ${i18nAttr('copyRawCodeTitle')}>${escapeHtml(t.copyRawCodeTitle)}</span></summary>
          <div class="fold-body">
            <div id="land-raw" class="code-box mono"></div>
            <div class="row-end">
              <button type="button" id="land-copy-raw" ${i18nAttr('copyRawCodeBtn')}>${escapeHtml(t.copyRawCodeBtn)}</button>
            </div>
          </div>
        </details>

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
              ${
                params.officialMarket
                  ? `<p class="sub" style="margin:0" ${i18nAttr('landingMobileOfficialStep1')}>${escapeHtml(t.landingMobileOfficialStep1)}</p>
                     <a class="btn" href="${escapeHtml(officialPluginLink)}" ${i18nAttr('landingMobileOfficialBtn')}>${escapeHtml(t.landingMobileOfficialBtn)}</a>`
                  : `<p class="sub" style="margin:0" ${i18nAttr('landingMobileBratStep1')}>${escapeHtml(t.landingMobileBratStep1)}</p>
                     <div class="code-box mono">${escapeHtml(GITHUB_REPO)}</div>
                     <div class="row-between">
                       <a class="btn" href="${escapeHtml(bratPluginLink)}" ${i18nAttr('landingMobileBratOpenBtn')}>${escapeHtml(t.landingMobileBratOpenBtn)}</a>
                       <button type="button" data-copy-text="${escapeHtml(GITHUB_REPO)}" ${i18nAttr('landingMobileBratCopyRepo')}>${escapeHtml(t.landingMobileBratCopyRepo)}</button>
                     </div>`
              }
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
      </div>
    </section>
  </div>
  ${CLIENT_CRYPTO_AND_QR_SCRIPT}
  <script>
  (function() {
    const CODE = ${JSON.stringify(params.code)};
    const EXPIRES_AT = ${Number(params.expiresAt ?? Date.now() + PAIRING_TTL_SECONDS * 1000)};
    const t = (k, v) => window.__EDGE_SYNC_T__(k, v);

    const msgEl = document.getElementById('land-msg');
    const openBtn = document.getElementById('land-open-btn');
    const rawEl = document.getElementById('land-raw');
    const cdEl = document.getElementById('land-countdown');
    const installDetails = document.getElementById('first-time-install');

    const hashStr = window.location.hash.startsWith('#') ? window.location.hash.slice(1) : window.location.hash;
    const hashParams = new URLSearchParams(hashStr);
    const vaultKey = (hashParams.get('k') || '').trim();
    const username = (hashParams.get('u') || '').trim();

    function detectPlatform() {
      const ua = navigator.userAgent || '';
      if (/iPhone|iPad|iPod|Android/i.test(ua)) return 'mobile';
      if (/Windows/i.test(ua)) return 'win';
      return 'unix';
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
    selectPlatform(detectPlatform());
    document.querySelectorAll('[data-switch-os]').forEach((b) => {
      b.addEventListener('click', () => selectPlatform(b.getAttribute('data-switch-os')));
    });

    document.querySelectorAll('[data-copy-text]').forEach((b) => {
      b.addEventListener('click', async () => {
        await navigator.clipboard.writeText(b.getAttribute('data-copy-text') || '');
        b.textContent = t('copied');
      });
    });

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
    openBtn.href = deepLink;
    rawEl.textContent = encoded;

    document.getElementById('land-copy-link').onclick = async () => {
      await navigator.clipboard.writeText(window.location.href);
      document.getElementById('land-copy-link').textContent = t('copied');
    };
    document.getElementById('land-copy-raw').onclick = async () => {
      await navigator.clipboard.writeText(encoded);
      document.getElementById('land-copy-raw').textContent = t('copied');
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

    try {
      window.location.href = deepLink;
    } catch (_) {}
    setTimeout(() => {
      if (document.visibilityState === 'visible') {
        installDetails.open = true;
      }
    }, 2000);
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
      <form id="reg-form" class="stack">
        <label>
          <span ${i18nAttr('usernameLabel')}>${escapeHtml(t.usernameLabel)}</span>
          <input id="username" value="${escapeHtml(params.targetUsername ?? '')}" ${isReset ? 'readonly' : ''} required minlength="2" maxlength="32" placeholder="lowercase-name" />
        </label>
        <label>
          <span ${i18nAttr('invitePasswordLabel')}>${escapeHtml(t.invitePasswordLabel)}</span>
          <input id="password" type="password" autocomplete="new-password" required minlength="8" />
        </label>
        <label>
          <span ${i18nAttr('confirmPasswordLabel')}>${escapeHtml(t.confirmPasswordLabel)}</span>
          <input id="confirm" type="password" autocomplete="new-password" required minlength="8" />
        </label>
        <button type="submit" id="reg-btn" class="primary" ${i18nAttr(btnKey)}>${escapeHtml(t[btnKey])}</button>
      </form>
    </section>

    <section class="card stack hidden" id="done-card">
      <div>
        <h2 ${i18nAttr('inviteReadyHeading')}>${escapeHtml(t.inviteReadyHeading)}</h2>
        <p class="sub" ${i18nAttr('inviteReadySub')}>${escapeHtml(t.inviteReadySub)}</p>
      </div>
      <a id="deeplink" class="btn primary" href="#" ${i18nAttr('openObsidianPair')}>${escapeHtml(t.openObsidianPair)}</a>
      <div id="qr-box" class="qr-box"></div>
      <div class="row-between">
        <span id="ttl-label" class="sub num">${escapeHtml(countdownInit)}</span>
        <button type="button" id="copy-link" ${i18nAttr('copyPairLink')}>${escapeHtml(t.copyPairLink)}</button>
      </div>
      <details class="fold">
        <summary><span ${i18nAttr('copyRawCodeTitle')}>${escapeHtml(t.copyRawCodeTitle)}</span></summary>
        <div class="fold-body">
          <div id="pair-text" class="recovery-box mono"></div>
          <div class="row-end">
            <button type="button" id="copy-pair" ${i18nAttr('copyRawCodeBtn')}>${escapeHtml(t.copyRawCodeBtn)}</button>
          </div>
        </div>
      </details>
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

        document.getElementById('deeplink').href = deepLink;
        document.getElementById('pair-text').textContent = encoded;
        document.getElementById('qr-box').innerHTML = window.EdgeSyncCrypto.makeQrSvg(landingUrl, 210);
        document.getElementById('rk-text').textContent = recovery.formatted;
        document.getElementById('reg-card').classList.add('hidden');
        document.getElementById('done-card').classList.remove('hidden');

        document.getElementById('copy-link').onclick = async () => {
          await navigator.clipboard.writeText(landingUrl);
          document.getElementById('copy-link').textContent = t('copied');
        };
        document.getElementById('copy-pair').onclick = async () => {
          await navigator.clipboard.writeText(encoded);
          document.getElementById('copy-pair').textContent = t('copied');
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
            const lastActive = new Date(u.lastActiveAt).toISOString().slice(0, 16).replace('T', ' ');
            const selfEntryUrl = `${params.origin}/?u=${encodeURIComponent(u.username)}`;
            const quotaMb = Math.max(1, Math.round(u.quotaBytes / 1048576));
            const maxFileMb = Math.max(1, Math.round(u.maxFileBytes / 1048576));
            const statusKey: keyof ServerTranslations =
              u.status === 'active' ? 'statusActive' : 'statusResetPending';

            const actionButtons = isSelf
              ? `<button type="button" data-action="quota" data-id="${escapeHtml(u.userId)}" data-name="${escapeHtml(u.username)}" data-used="${u.usedBytes}" data-quota="${quotaMb}" data-maxfile="${maxFileMb}" ${i18nAttr('btnConfig')}>${escapeHtml(t.btnConfig)}</button>
                 <button type="button" class="primary" data-action="pair-self" ${i18nAttr('btnPairSelf')}>${escapeHtml(t.btnPairSelf)}</button>`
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
                  <div class="bar"><div class="bar-fill" style="width:${pct}%"></div></div>
                </div>
              </td>
              <td class="cell-meta num" data-label="${escapeHtml(t.colMaxFile)}" data-i18n-label="colMaxFile">${escapeHtml(formatBytes(u.maxFileBytes))}</td>
              <td class="cell-meta num" data-label="${escapeHtml(t.colLastActive)}" data-i18n-label="colLastActive">${escapeHtml(lastActive)}</td>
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

  const body = `
  <div class="stack" style="gap:18px">
    <header class="stack" style="gap:6px">
      <div class="top-bar">
        <div class="top-brand">
          <h1>${escapeHtml(t.appName)}</h1>
          <span class="badge" ${i18nAttr('adminBadge')}>${escapeHtml(t.adminBadge)}</span>
        </div>
        <div class="top-controls">
          <div class="account-wrap">
            <button type="button" id="account-menu-btn" class="account-capsule" aria-haspopup="menu" aria-expanded="false">
              <span>${escapeHtml(params.adminUsername)}</span>
              <span id="update-dot" class="update-dot hidden" aria-hidden="true"></span>
              <span class="chevron" aria-hidden="true">▾</span>
            </button>
            <div id="account-menu" class="account-menu hidden" role="menu">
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
              <button type="button" id="logout-btn" class="menu-danger" ${i18nAttr('logout')}>${escapeHtml(t.logout)}</button>
            </div>
          </div>
        </div>
      </div>
      <p class="sub" style="margin:0" ${i18nAttr('adminSub', { user: params.adminUsername })}>${escapeHtml(fmtT(t.adminSub, { user: params.adminUsername }))}</p>
    </header>

    <div id="msg" class="msg"></div>

    <section class="stats-grid">
      <div class="stat-card">
        <div class="stat-label" ${i18nAttr('statUsers')}>${escapeHtml(t.statUsers)}</div>
        <div class="stat-val">${sortedUsers.length}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label" ${i18nAttr('statTotalUsed')}>${escapeHtml(t.statTotalUsed)}</div>
        <div class="stat-val">${escapeHtml(formatBytes(params.totalUsedBytes))}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label" ${i18nAttr('statActiveInvites')}>${escapeHtml(t.statActiveInvites)}</div>
        <div class="stat-val">${activeInvitesList.length}</div>
      </div>
    </section>

    <section class="card stack">
      <h2 ${i18nAttr('usersSectionTitle')}>${escapeHtml(t.usersSectionTitle)}</h2>
      <div class="table-wrap">
        <table class="data-table responsive-table" id="users-table">
          <thead><tr><th ${i18nAttr('colUsername')}>${escapeHtml(t.colUsername)}</th><th ${i18nAttr('colUsageQuota')}>${escapeHtml(t.colUsageQuota)}</th><th ${i18nAttr('colMaxFile')}>${escapeHtml(t.colMaxFile)}</th><th ${i18nAttr('colLastActive')}>${escapeHtml(t.colLastActive)}</th><th ${i18nAttr('colStatus')}>${escapeHtml(t.colStatus)}</th><th ${i18nAttr('colActions')}>${escapeHtml(t.colActions)}</th></tr></thead>
          <tbody>${userRows}</tbody>
        </table>
      </div>
    </section>

    <section class="card stack">
      <div class="row-between">
        <h2 ${i18nAttr('invitesSectionTitle')}>${escapeHtml(t.invitesSectionTitle)}</h2>
        <button type="button" id="open-invite-dialog" class="primary" ${i18nAttr('btnNewInvite')}>${escapeHtml(t.btnNewInvite)}</button>
      </div>
      <div class="table-wrap">
        <table class="data-table responsive-table" id="invites-table">
          <thead><tr><th ${i18nAttr('colInviteCode')}>${escapeHtml(t.colInviteCode)}</th><th ${i18nAttr('colUsedLimit')}>${escapeHtml(t.colUsedLimit)}</th><th ${i18nAttr('colQuotaMaxFile')}>${escapeHtml(t.colQuotaMaxFile)}</th><th ${i18nAttr('colExpires')}>${escapeHtml(t.colExpires)}</th><th ${i18nAttr('colStatus')}>${escapeHtml(t.colStatus)}</th><th ${i18nAttr('colActions')}>${escapeHtml(t.colActions)}</th></tr></thead>
          <tbody>${activeInviteRows}</tbody>
        </table>
      </div>
      ${inactiveInviteSection}
    </section>
  </div>

  <!-- Dialog 1: Admin Self Device Pairing -->
  <dialog id="pair-dialog" aria-labelledby="pair-dialog-title">
    <div class="dialog-handle" aria-hidden="true"></div>
    <div class="dialog-body stack">
      <div class="row-between">
        <h2 id="pair-dialog-title" ${i18nAttr('pdTitle')}>${escapeHtml(t.pdTitle)}</h2>
        <button type="button" data-close-dialog="pair-dialog" ${i18nAttr('close')}>${escapeHtml(t.close)}</button>
      </div>
      <div id="pd-msg" class="msg"></div>
      <div id="pd-loading" class="sub hidden" ${i18nAttr('pdLoading')}>${escapeHtml(t.pdLoading)}</div>
      <form id="pd-form" class="stack">
        <p class="sub" style="margin:0" ${i18nAttr('pdSub')}>${escapeHtml(t.pdSub)}</p>
        <label>
          <span ${i18nAttr('pdAccountLabel')}>${escapeHtml(t.pdAccountLabel)}</span>
          <input id="pd-username" value="${escapeHtml(params.adminUsername)}" readonly />
        </label>
        <label>
          <span ${i18nAttr('masterPasswordLabel')}>${escapeHtml(t.masterPasswordLabel)}</span>
          <input id="pd-password" type="password" autocomplete="current-password" required />
        </label>
        <div class="row-end">
          <button type="button" data-close-dialog="pair-dialog" ${i18nAttr('cancel')}>${escapeHtml(t.cancel)}</button>
          <button type="submit" id="pd-submit" class="primary num" ${i18nAttr('pdSubmit')}>${escapeHtml(t.pdSubmit)}</button>
        </div>
      </form>
      <div id="pd-result" class="stack hidden">
        <a id="pd-deeplink" class="btn primary" href="#" ${i18nAttr('openObsidianPair')}>${escapeHtml(t.openObsidianPair)}</a>
        <div id="pd-qr" class="qr-box"></div>
        <div class="row-between">
          <span id="pd-countdown" class="sub num">${escapeHtml(countdownInit)}</span>
          <button type="button" id="pd-copy-link" ${i18nAttr('copyPairLink')}>${escapeHtml(t.copyPairLink)}</button>
        </div>
        <details class="fold">
          <summary><span ${i18nAttr('copyRawCodeTitle')}>${escapeHtml(t.copyRawCodeTitle)}</span></summary>
          <div class="fold-body">
            <div id="pd-payload" class="recovery-box mono"></div>
            <div class="row-end">
              <button type="button" id="pd-copy-raw" ${i18nAttr('copyRawCodeBtn')}>${escapeHtml(t.copyRawCodeBtn)}</button>
            </div>
          </div>
        </details>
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
            <input id="qd-maxfile" type="number" min="1" max="100" step="1" class="num" required />
          </label>
          <div class="row">
            <button type="button" class="pill" data-qd-maxfile="5">5 MB</button>
            <button type="button" class="pill" data-qd-maxfile="20">20 MB</button>
            <button type="button" class="pill" data-qd-maxfile="50">50 MB</button>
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
            <input id="id-maxfile" type="number" min="1" max="100" value="20" class="num" required />
          </label>
          <div class="row">
            <button type="button" class="pill" data-id-maxfile="5">5 MB</button>
            <button type="button" class="pill" data-id-maxfile="20">20 MB</button>
            <button type="button" class="pill" data-id-maxfile="50">50 MB</button>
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
    const TOTAL_USED_BYTES = ${Number(params.totalUsedBytes)};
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
      if (!Number.isFinite(maxFileMb) || maxFileMb < 1 || maxFileMb > 100) return t('valMaxFileRange');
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

    // Account Capsule Menu (outside click & Esc to close)
    const menuBtn = document.getElementById('account-menu-btn');
    const menuEl = document.getElementById('account-menu');
    function setMenuOpen(open) {
      menuEl.classList.toggle('hidden', !open);
      menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    }
    menuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      setMenuOpen(menuEl.classList.contains('hidden'));
    });
    document.addEventListener('click', (e) => {
      if (!menuEl.classList.contains('hidden') && !menuEl.contains(e.target) && e.target !== menuBtn) {
        setMenuOpen(false);
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !menuEl.classList.contains('hidden')) {
        setMenuOpen(false);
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

    document.querySelectorAll('dialog').forEach((dlg) => {
      dlg.addEventListener('click', (e) => {
        if (e.target === dlg) dlg.close();
      });
    });
    document.querySelectorAll('[data-close-dialog]').forEach((b) => {
      b.addEventListener('click', () => {
        const dlg = document.getElementById(b.dataset.closeDialog);
        if (dlg) dlg.close();
      });
    });

    document.getElementById('logout-btn').addEventListener('click', async () => {
      clearCachedVaultKey();
      await fetch('/api/auth/logout', { method: 'POST' });
      window.location.href = '/';
    });

    document.querySelectorAll('[data-copy]').forEach((b) => {
      b.addEventListener('click', async () => {
        await navigator.clipboard.writeText(b.dataset.copy);
        b.textContent = t('copied');
      });
    });
    document.querySelectorAll('[data-copy-entry]').forEach((b) => {
      b.addEventListener('click', async () => {
        await navigator.clipboard.writeText(b.dataset.copyEntry);
        b.textContent = t('btnCopiedEntry');
        setTimeout(() => { b.textContent = t('btnSelfEntry'); }, 1600);
      });
    });
    document.querySelectorAll('[data-revoke]').forEach((b) => {
      b.addEventListener('click', async () => {
        const res = await fetch('/api/admin/invites/' + encodeURIComponent(b.dataset.revoke), { method: 'DELETE' });
        if (res.ok) window.location.reload();
        else showTop(t('revokeFailed'), false);
      });
    });
    const pruneBtn = document.getElementById('prune-invites-btn');
    if (pruneBtn) {
      pruneBtn.addEventListener('click', async () => {
        pruneBtn.disabled = true;
        pruneBtn.textContent = t('pruningText');
        const res = await fetch('/api/admin/invites/inactive', { method: 'DELETE' });
        if (res.ok) window.location.reload();
        else {
          showTop(t('pruneFailed'), false);
          pruneBtn.disabled = false;
          pruneBtn.textContent = t('btnPruneInactive');
        }
      });
    }

    // Dialog 1: Admin Self Pairing
    const pairDialog = document.getElementById('pair-dialog');
    const pdForm = document.getElementById('pd-form');
    const pdLoading = document.getElementById('pd-loading');
    const pdResult = document.getElementById('pd-result');
    const pdMsg = document.getElementById('pd-msg');
    const pdPass = document.getElementById('pd-password');
    const pdSubmit = document.getElementById('pd-submit');
    let pdTimer = null;
    let pdDeadline = 0;
    let pdLockTimer = null;
    let pdLockLeft = 0;

    function resetPairDialog() {
      if (pdTimer) { clearInterval(pdTimer); pdTimer = null; }
      if (pdLockTimer) { clearInterval(pdLockTimer); pdLockTimer = null; }
      pdDeadline = 0;
      pdLockLeft = 0;
      pdPass.value = '';
      pdMsg.className = 'msg';
      pdMsg.textContent = '';
      pdSubmit.disabled = false;
      pdSubmit.textContent = t('pdSubmit');
      document.getElementById('pd-qr').innerHTML = '';
      document.getElementById('pd-payload').textContent = '';
      pdLoading.classList.add('hidden');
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
        if (pdTimer) { clearInterval(pdTimer); pdTimer = null; }
      } else {
        cdEl.textContent = t('pairCountdownPrefix', { s: left });
      }
    }

    function showPairResult(vaultKeyB64, pairData) {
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
      document.getElementById('pd-deeplink').href = deepLink;
      document.getElementById('pd-payload').textContent = encoded;
      document.getElementById('pd-qr').innerHTML = window.EdgeSyncCrypto.makeQrSvg(landingUrl, 200);
      pdPass.value = '';
      pdLoading.classList.add('hidden');
      pdForm.classList.add('hidden');
      pdResult.classList.remove('hidden');

      const copyLinkBtn = document.getElementById('pd-copy-link');
      copyLinkBtn.textContent = t('copyPairLink');
      copyLinkBtn.onclick = async () => {
        await navigator.clipboard.writeText(landingUrl);
        copyLinkBtn.textContent = t('copied');
      };
      const copyRawBtn = document.getElementById('pd-copy-raw');
      copyRawBtn.textContent = t('copyRawCodeBtn');
      copyRawBtn.onclick = async () => {
        await navigator.clipboard.writeText(encoded);
        copyRawBtn.textContent = t('copied');
      };
      pdDeadline = pairData.expiresAt;
      renderPdCountdown();
      pdTimer = setInterval(renderPdCountdown, 1000);
    }

    document.querySelectorAll('[data-action="pair-self"]').forEach((b) => {
      b.addEventListener('click', async () => {
        resetPairDialog();
        const cachedVk = readCachedVaultKey();
        if (cachedVk) {
          pdForm.classList.add('hidden');
          pdLoading.classList.remove('hidden');
          pairDialog.showModal();
          try {
            const pairRes = await fetch('/api/pairing/create', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ deviceName: 'Admin Self Pair' }),
            });
            const pairData = await pairRes.json();
            if (pairRes.ok) {
              showPairResult(cachedVk, pairData);
              return;
            }
            if (pairRes.status === 401) {
              clearCachedVaultKey();
              pdMsg.textContent = t('pdSessionExpired');
            } else {
              pdMsg.textContent = pairData.error?.message || t('pairCreateFailed');
            }
            pdMsg.className = 'msg show err';
          } catch (_) {
            pdMsg.textContent = t('networkError');
            pdMsg.className = 'msg show err';
          }
          pdLoading.classList.add('hidden');
          pdForm.classList.remove('hidden');
          pdPass.focus();
          return;
        }
        pairDialog.showModal();
        pdPass.focus();
      });
    });

    pdForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      pdMsg.className = 'msg';
      const password = pdPass.value;
      pdSubmit.disabled = true;
      pdSubmit.textContent = t('derivingKey');
      try {
        const saltRes = await fetch('/api/auth/salt?username=' + encodeURIComponent(ADMIN_USERNAME));
        const saltData = await saltRes.json();
        if (!saltRes.ok) {
          pdMsg.textContent = saltData.error?.message || t('pdWrongPassword');
          pdMsg.className = 'msg show err';
          if (saltRes.status === 429 && saltData.error?.retryAfterSeconds) {
            startPdCooldown(saltData.error.retryAfterSeconds);
          } else {
            pdSubmit.disabled = false;
            pdSubmit.textContent = t('pdSubmit');
          }
          return;
        }
        const derived = await window.EdgeSyncCrypto.deriveMasterKeys(ADMIN_USERNAME, password, saltData.salt);
        const loginRes = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: ADMIN_USERNAME, authSecret: derived.authSecret, deviceName: 'Admin Self Pair' }),
        });
        const loginData = await loginRes.json();
        if (!loginRes.ok) {
          pdMsg.textContent = loginData.error?.message || t('pdWrongPassword');
          pdMsg.className = 'msg show err';
          if (loginRes.status === 429 && loginData.error?.retryAfterSeconds) {
            startPdCooldown(loginData.error.retryAfterSeconds);
          } else {
            pdSubmit.disabled = false;
            pdSubmit.textContent = t('pdSubmit');
          }
          return;
        }
        const okKey = await window.EdgeSyncCrypto.verifyKeyCheck(derived.vaultKeyBytes, loginData.keyCheck);
        if (!okKey) {
          pdMsg.textContent = t('keyCheckFailed');
          pdMsg.className = 'msg show err';
          pdSubmit.disabled = false;
          pdSubmit.textContent = t('pdSubmit');
          return;
        }
        writeCachedVaultKey(derived.vaultKeyB64);
        const pairRes = await fetch('/api/pairing/create', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + loginData.token },
          body: JSON.stringify({ deviceName: 'Admin Self Pair' }),
        });
        const pairData = await pairRes.json();
        if (!pairRes.ok) {
          pdMsg.textContent = pairData.error?.message || t('pairCreateFailed');
          pdMsg.className = 'msg show err';
          pdSubmit.disabled = false;
          pdSubmit.textContent = t('pdSubmit');
          return;
        }
        showPairResult(derived.vaultKeyB64, pairData);
      } catch (_) {
        pdMsg.textContent = t('cryptoError');
        pdMsg.className = 'msg show err';
        pdSubmit.disabled = false;
        pdSubmit.textContent = t('pdSubmit');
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

    document.querySelectorAll('[data-action="quota"]').forEach((b) => {
      b.addEventListener('click', () => {
        qdTargetUserId = b.dataset.id;
        qdTargetName = b.dataset.name;
        qdTargetUsedBytes = Number(b.dataset.used || 0);
        document.getElementById('quota-dialog-title').textContent = t('qdTitle') + ' · ' + qdTargetName;
        document.getElementById('qd-ref').textContent = t('qdRefStrip', {
          used: fmtBytes(qdTargetUsedBytes),
          total: fmtBytes(TOTAL_USED_BYTES),
        });
        qdQuota.value = b.dataset.quota;
        qdMaxFile.value = b.dataset.maxfile;
        qdSubmit.textContent = t('qdSaveBtn');
        refreshQuotaValidation();
        quotaDialog.showModal();
      });
    });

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
        quotaDialog.close();
        window.location.reload();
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
      if (rdCompleted) window.location.reload();
    });

    document.querySelectorAll('[data-action="reset"]').forEach((b) => {
      b.addEventListener('click', () => {
        rdTargetUserId = b.dataset.id;
        rdTargetName = b.dataset.name;
        rdCompleted = false;
        document.getElementById('rd-lead').textContent = t('rdConfirmLead', { user: rdTargetName });
        rdMsg.className = 'msg';
        rdSubmit.disabled = false;
        rdSubmit.textContent = t('rdSubmit');
        rdConfirm.classList.remove('hidden');
        rdResult.classList.add('hidden');
        resetDialog.showModal();
      });
    });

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
      resetDialog.close();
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
      if (idCompleted) window.location.reload();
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
      inviteDialog.showModal();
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
      inviteDialog.close();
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
          total: fmtBytes(TOTAL_USED_BYTES),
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
