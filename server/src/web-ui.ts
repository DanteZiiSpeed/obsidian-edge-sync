import {
  DEEP_LINK_ACTION,
  DEFAULT_MAX_FILE_BYTES,
  DEFAULT_USER_QUOTA_BYTES,
  ENVELOPE_VERSION,
  HKDF_INFO_AUTH,
  HKDF_INFO_VAULT,
  KEY_CHECK_AAD,
  KEY_CHECK_PLAINTEXT,
  PAIRING_PAYLOAD_PREFIX,
  PAIRING_TTL_SECONDS,
  PBKDF2_ITERATIONS,
  PROTOCOL_VERSION,
  WRAP_VAULT_KEY_AAD,
  type AdminUserSummary,
  type InviteRecord,
} from '@edge-sync/protocol';
import {
  fmtT,
  getTranslations,
  LANG_COOKIE_NAME,
  LOCALE_LABELS,
  SERVER_LOCALES,
  type ServerLocale,
} from './i18n';
import { GITHUB_REPO, PLUGIN_ID } from './install-scripts';

const ADMIN_VK_STORAGE_KEY = 'edge_sync_admin_vault_key_v1';

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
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
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  flex-shrink: 0;
  flex-wrap: nowrap;
}
.lang-switch {
  display: inline-flex;
  align-items: center;
  border: 1px solid var(--border);
  border-radius: 7px;
  background: var(--surface);
  overflow: hidden;
  height: 34px;
}
.lang-btn {
  height: 100%;
  padding: 0 8px;
  border: none;
  border-radius: 0;
  background: transparent;
  color: var(--muted);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
}
.lang-btn.active {
  background: var(--accent);
  color: var(--accent-fg);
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
button.link-btn {
  height: auto;
  padding: 0;
  border: none;
  background: transparent;
  color: var(--muted);
  font-size: 12px;
  text-decoration: underline;
  text-underline-offset: 2px;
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
.dialog-handle {
  display: none;
}
.dialog-body {
  padding: 22px 24px;
}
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
  .lang-switch { height: 38px; }
  .lang-btn { padding: 0 7px; font-size: 12px; }
  input { font-size: 16px; }
  button, .btn { height: 38px; padding: 0 14px; font-size: 13px; }
  button.pill { height: 32px; }
  button.link-btn { height: auto; padding: 0; }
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

/**
 * Browser-side Web Crypto E2EE helper + pure-JS ISO/IEC 18004 QR SVG renderer.
 * 100% byte-for-byte compatible with @edge-sync/protocol (including buildPairingLandingUrl).
 * Master password, masterKey, vaultKey, and recoveryKey NEVER leave the browser.
 */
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

const LANG_AND_SW_SCRIPT = `
<script>
(function() {
  document.querySelectorAll('[data-set-lang]').forEach(function(btn) {
    btn.addEventListener('click', function() {
      var lang = btn.getAttribute('data-set-lang');
      if (!lang) return;
      document.cookie = ${JSON.stringify(LANG_COOKIE_NAME)} + '=' + encodeURIComponent(lang) + '; Path=/; SameSite=Lax; Max-Age=31536000';
      var u = new URL(window.location.href);
      u.searchParams.delete('lang');
      window.location.href = u.pathname + u.search + u.hash;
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

function renderLangSwitcher(locale: ServerLocale): string {
  const buttons = SERVER_LOCALES.map((loc) => {
    const active = loc === locale ? ' active' : '';
    return `<button type="button" class="lang-btn${active}" data-set-lang="${loc}" aria-label="${loc}">${escapeHtml(LOCALE_LABELS[loc])}</button>`;
  }).join('');
  return `<div class="lang-switch" role="group" aria-label="Language">${buttons}</div>`;
}

function renderTopBar(params: {
  title: string;
  badge?: string;
  locale: ServerLocale;
  rightExtra?: string;
}): string {
  return `<div class="top-bar">
    <div class="top-brand">
      <h1>${escapeHtml(params.title)}</h1>
      ${params.badge ? `<span class="badge">${escapeHtml(params.badge)}</span>` : ''}
    </div>
    <div class="top-controls">
      ${renderLangSwitcher(params.locale)}
      ${params.rightExtra ?? ''}
    </div>
  </div>`;
}

function layout(title: string, body: string, locale: ServerLocale, wide = false): string {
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
  ${LANG_AND_SW_SCRIPT}
</body>
</html>`;
}

export function renderBootstrapPage(locale: ServerLocale = 'zh-CN'): string {
  const t = getTranslations(locale);
  const body = `
  <div class="stack">
    ${renderTopBar({ title: t.appName, locale })}
    <section class="card stack" id="boot-card">
      <div>
        <h2>${escapeHtml(t.bootHeading)}</h2>
        <p class="sub">${escapeHtml(t.bootSub)}</p>
      </div>
      <div id="msg" class="msg"></div>
      <form id="bootstrap-form" class="stack">
        <label>
          ${escapeHtml(t.bootUsernameLabel)}
          <input id="username" name="username" autocomplete="username" placeholder="admin" required minlength="2" maxlength="32" />
        </label>
        <label>
          ${escapeHtml(t.bootPasswordLabel)}
          <input id="password" name="password" type="password" autocomplete="new-password" required minlength="8" />
        </label>
        <label>
          ${escapeHtml(t.confirmPasswordLabel)}
          <input id="confirm" name="confirm" type="password" autocomplete="new-password" required minlength="8" />
        </label>
        <button type="submit" id="submit-btn" class="primary">${escapeHtml(t.bootSubmit)}</button>
      </form>
    </section>

    <section class="card stack hidden" id="rk-card">
      <div>
        <h2>${escapeHtml(t.bootDoneHeading)}</h2>
        <p class="sub">${escapeHtml(t.bootDoneSub)}</p>
      </div>
      <div class="row-between">
        <h2>${escapeHtml(t.recoveryKeyTitle)}</h2>
        <button type="button" id="copy-rk">${escapeHtml(t.copyRecoveryKey)}</button>
      </div>
      <div id="rk-text" class="recovery-box mono"></div>
      <a class="btn primary" href="/admin">${escapeHtml(t.enterAdmin)}</a>
    </section>
  </div>
  ${CLIENT_CRYPTO_AND_QR_SCRIPT}
  <script>
  (function() {
    const ADMIN_VK_KEY = ${JSON.stringify(ADMIN_VK_STORAGE_KEY)};
    const T = ${JSON.stringify({
      passwordMismatch: t.passwordMismatch,
      derivingKey: t.derivingKey,
      bootSubmit: t.bootSubmit,
      bootFailed: t.bootFailed,
      cryptoError: t.cryptoError,
      copied: t.copied,
    })};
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
      if (password !== confirm) return showErr(T.passwordMismatch);
      btn.disabled = true;
      btn.textContent = T.derivingKey;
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
          showErr(data.error?.message || T.bootFailed);
          btn.disabled = false;
          btn.textContent = T.bootSubmit;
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
          document.getElementById('copy-rk').textContent = T.copied;
        };
      } catch (_) {
        showErr(T.cryptoError);
        btn.disabled = false;
        btn.textContent = T.bootSubmit;
      }
    });
  })();
  </script>`;
  return layout(t.bootTitle, body, locale, false);
}

export function renderPortalPage(prefillUsername = '', locale: ServerLocale = 'zh-CN'): string {
  const t = getTranslations(locale);
  const safePrefill = escapeHtml(prefillUsername.trim().toLowerCase());
  const countdownInit = fmtT(t.pairCountdownPrefix, { s: PAIRING_TTL_SECONDS });
  const body = `
  <div class="stack">
    ${renderTopBar({ title: t.appName, locale })}
    <section class="card stack">
      <div>
        <p class="sub" style="margin:0">${escapeHtml(t.portalSub)}</p>
      </div>
      <div id="msg" class="msg"></div>

      <form id="login-form" class="stack">
        <label>
          ${escapeHtml(t.usernameLabel)}
          <input id="login-username" value="${safePrefill}" autocomplete="username" placeholder="username" required />
        </label>
        <label>
          ${escapeHtml(t.masterPasswordLabel)}
          <input id="login-password" type="password" autocomplete="current-password" required />
        </label>
        <button type="submit" id="login-btn" class="primary num">${escapeHtml(t.loginBtn)}</button>
      </form>

      <div id="pair-result" class="stack hidden">
        <div class="row-between">
          <strong id="pair-user"></strong>
          <span id="pair-usage" class="sub num"></span>
        </div>
        <a id="pair-deeplink" class="btn primary" href="#">${escapeHtml(t.openObsidianPair)}</a>
        <div id="pair-qr" class="qr-box"></div>
        <div class="row-between">
          <span id="pair-countdown" class="sub num">${escapeHtml(countdownInit)}</span>
          <button type="button" id="copy-link">${escapeHtml(t.copyPairLink)}</button>
        </div>
        <details class="fold">
          <summary><span>${escapeHtml(t.copyRawCodeTitle)}</span></summary>
          <div class="fold-body">
            <div id="pair-payload" class="recovery-box mono"></div>
            <div class="row-end">
              <button type="button" id="copy-raw">${escapeHtml(t.copyRawCodeBtn)}</button>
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
    const T = ${JSON.stringify({
      loginBtn: t.loginBtn,
      derivingKey: t.derivingKey,
      loginFailed: t.loginFailed,
      keyCheckFailed: t.keyCheckFailed,
      pairCreateFailed: t.pairCreateFailed,
      cryptoError: t.cryptoError,
      copied: t.copied,
      rateLimitedWait: t.rateLimitedWait,
      pairCountdownPrefix: t.pairCountdownPrefix,
      pairExpiredHint: t.pairExpiredHint,
    })};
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
    function startRateLimitCooldown(seconds) {
      if (lockTimer) clearInterval(lockTimer);
      let left = Math.max(1, Math.ceil(seconds));
      btn.disabled = true;
      btn.textContent = T.rateLimitedWait.replace('{s}', String(left));
      lockTimer = setInterval(() => {
        left -= 1;
        if (left <= 0) {
          clearInterval(lockTimer);
          lockTimer = null;
          btn.disabled = false;
          btn.textContent = T.loginBtn;
        } else {
          btn.textContent = T.rateLimitedWait.replace('{s}', String(left));
        }
      }, 1000);
    }

    let pairTimer = null;
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearMsg();
      btn.disabled = true;
      btn.textContent = T.derivingKey;
      try {
        const username = document.getElementById('login-username').value.trim().toLowerCase();
        const password = document.getElementById('login-password').value;
        const saltRes = await fetch('/api/auth/salt?username=' + encodeURIComponent(username));
        const saltData = await saltRes.json();
        if (!saltRes.ok) {
          showErr(saltData.error?.message || T.loginFailed);
          if (saltRes.status === 429 && saltData.error?.retryAfterSeconds) {
            startRateLimitCooldown(saltData.error.retryAfterSeconds);
          } else {
            btn.disabled = false;
            btn.textContent = T.loginBtn;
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
          showErr(loginData.error?.message || T.loginFailed);
          if (loginRes.status === 429 && loginData.error?.retryAfterSeconds) {
            startRateLimitCooldown(loginData.error.retryAfterSeconds);
          } else {
            btn.disabled = false;
            btn.textContent = T.loginBtn;
          }
          return;
        }

        if (loginData.keyCheck) {
          const okKey = await window.EdgeSyncCrypto.verifyKeyCheck(derived.vaultKeyBytes, loginData.keyCheck);
          if (!okKey) {
            showErr(T.keyCheckFailed);
            btn.disabled = false;
            btn.textContent = T.loginBtn;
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
          showErr(pairData.error?.message || T.pairCreateFailed);
          btn.disabled = false;
          btn.textContent = T.loginBtn;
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
          document.getElementById('copy-link').textContent = T.copied;
        };
        document.getElementById('copy-raw').onclick = async () => {
          await navigator.clipboard.writeText(encoded);
          document.getElementById('copy-raw').textContent = T.copied;
        };
        if (pairTimer) clearInterval(pairTimer);
        const deadline = pairData.expiresAt;
        const cdEl = document.getElementById('pair-countdown');
        pairTimer = setInterval(() => {
          const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
          if (left <= 0) {
            cdEl.textContent = T.pairExpiredHint;
            clearInterval(pairTimer);
          } else {
            cdEl.textContent = T.pairCountdownPrefix.replace('{s}', String(left));
          }
        }, 1000);
      } catch (_) {
        showErr(T.cryptoError);
        btn.disabled = false;
        btn.textContent = T.loginBtn;
      }
    });
  })();
  </script>`;
  return layout(t.portalTitle, body, locale, false);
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
    const reason = params.expired ? t.landingExpiredSub : t.landingInvalidSub;
    const body = `
    <div class="stack">
      ${renderTopBar({ title: t.appName, locale })}
      <section class="card stack">
        <div>
          <h2>${escapeHtml(t.landingInvalidHeading)}</h2>
          <p class="sub">${escapeHtml(reason)}</p>
        </div>
        <a class="btn" href="/">${escapeHtml(t.backHome)}</a>
      </section>
    </div>`;
    return layout(t.landingTitle, body, locale, false);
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
    ${renderTopBar({ title: t.appName, locale })}
    <section class="card stack">
      <div>
        <h2>${escapeHtml(t.landingHeading)}</h2>
        <p class="sub">${escapeHtml(t.landingSub)}</p>
      </div>
      <div id="land-msg" class="msg"></div>

      <div id="land-main" class="stack">
        <a id="land-open-btn" class="btn primary" href="#">${escapeHtml(t.openObsidianPair)}</a>
        <div class="row-between">
          <span id="land-countdown" class="sub num">${escapeHtml(countdownInit)}</span>
          <button type="button" id="land-copy-link">${escapeHtml(t.copyPairLink)}</button>
        </div>

        <details class="fold">
          <summary><span>${escapeHtml(t.copyRawCodeTitle)}</span></summary>
          <div class="fold-body">
            <div id="land-raw" class="code-box mono"></div>
            <div class="row-end">
              <button type="button" id="land-copy-raw">${escapeHtml(t.copyRawCodeBtn)}</button>
            </div>
          </div>
        </details>

        <details class="fold" id="first-time-install">
          <summary><span>${escapeHtml(t.landingFirstTimeTitle)}</span></summary>
          <div class="fold-body">
            <!-- macOS / Linux -->
            <div id="guide-unix" class="stack hidden" style="gap:10px">
              <p class="sub" style="margin:0">${escapeHtml(t.landingMacLinuxStep1)}</p>
              <div class="code-box mono">${escapeHtml(macLinuxCmd)}</div>
              <div class="row-end">
                <button type="button" data-copy-text="${escapeHtml(macLinuxCmd)}">${escapeHtml(t.landingCopyCmd)}</button>
              </div>
              <p class="sub" style="margin:0">${escapeHtml(t.landingStep2Return)}</p>
            </div>

            <!-- Windows -->
            <div id="guide-win" class="stack hidden" style="gap:10px">
              <p class="sub" style="margin:0">${escapeHtml(t.landingWindowsStep1)}</p>
              <div class="code-box mono">${escapeHtml(windowsCmd)}</div>
              <div class="row-end">
                <button type="button" data-copy-text="${escapeHtml(windowsCmd)}">${escapeHtml(t.landingCopyCmd)}</button>
              </div>
              <p class="sub" style="margin:0">${escapeHtml(t.landingStep2Return)}</p>
            </div>

            <!-- iOS / Android -->
            <div id="guide-mobile" class="stack hidden" style="gap:10px">
              ${
                params.officialMarket
                  ? `<p class="sub" style="margin:0">${escapeHtml(t.landingMobileOfficialStep1)}</p>
                     <a class="btn" href="${escapeHtml(officialPluginLink)}">${escapeHtml(t.landingMobileOfficialBtn)}</a>`
                  : `<p class="sub" style="margin:0">${escapeHtml(t.landingMobileBratStep1)}</p>
                     <div class="code-box mono">${escapeHtml(GITHUB_REPO)}</div>
                     <div class="row-between">
                       <a class="btn" href="${escapeHtml(bratPluginLink)}">${escapeHtml(t.landingMobileBratOpenBtn)}</a>
                       <button type="button" data-copy-text="${escapeHtml(GITHUB_REPO)}">${escapeHtml(t.landingMobileBratCopyRepo)}</button>
                     </div>`
              }
              <p class="sub" style="margin:0">${escapeHtml(t.landingStep2Return)}</p>
            </div>

            <div class="row" style="gap:10px;padding-top:4px">
              <span class="sub" style="margin:0;font-size:12px">${escapeHtml(t.landingSwitchPlatform)}:</span>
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
    const T = ${JSON.stringify({
      landingMissingKey: t.landingMissingKey,
      copied: t.copied,
      pairCountdownPrefix: t.pairCountdownPrefix,
      pairExpiredHint: t.pairExpiredHint,
    })};

    const msgEl = document.getElementById('land-msg');
    const openBtn = document.getElementById('land-open-btn');
    const rawEl = document.getElementById('land-raw');
    const cdEl = document.getElementById('land-countdown');
    const installDetails = document.getElementById('first-time-install');

    // Parse #k= (vaultKey) and #u= (username) strictly from client-side URL hash fragment
    const hashStr = window.location.hash.startsWith('#') ? window.location.hash.slice(1) : window.location.hash;
    const hashParams = new URLSearchParams(hashStr);
    const vaultKey = (hashParams.get('k') || '').trim();
    const username = (hashParams.get('u') || '').trim();

    // Platform detection & manual switcher (shows only 1 matching platform at a time)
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
        b.textContent = T.copied;
      });
    });

    if (!vaultKey) {
      msgEl.textContent = T.landingMissingKey;
      msgEl.className = 'msg show err';
      openBtn.classList.add('hidden');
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
      document.getElementById('land-copy-link').textContent = T.copied;
    };
    document.getElementById('land-copy-raw').onclick = async () => {
      await navigator.clipboard.writeText(encoded);
      document.getElementById('land-copy-raw').textContent = T.copied;
    };

    const cdTimer = setInterval(() => {
      const left = Math.max(0, Math.ceil((EXPIRES_AT - Date.now()) / 1000));
      if (left <= 0) {
        cdEl.textContent = T.pairExpiredHint;
        clearInterval(cdTimer);
      } else {
        cdEl.textContent = T.pairCountdownPrefix.replace('{s}', String(left));
      }
    }, 1000);

    // Attempt auto-launch Obsidian immediately; gently expand install guide ONLY if still visible after 2s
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
  return layout(t.landingTitle, body, locale, false);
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
      ${renderTopBar({ title: t.appName, locale })}
      <section class="card stack">
        <div>
          <h2>${escapeHtml(t.inviteUnavailableHeading)}</h2>
          <p class="sub">${escapeHtml(params.reason ?? t.inviteUnavailableDefault)}</p>
        </div>
        <a class="btn" href="/">${escapeHtml(t.backHome)}</a>
      </section>
    </div>`;
    return layout(t.inviteUnavailableTitle, body, locale, false);
  }

  const quotaStr = formatBytes(params.quotaBytes ?? DEFAULT_USER_QUOTA_BYTES);
  const maxFileStr = formatBytes(params.maxFileBytes ?? DEFAULT_MAX_FILE_BYTES);
  const isReset = Boolean(params.targetUsername);
  const submitBtnText = isReset ? t.inviteResetBtn : t.inviteCreateBtn;
  const subText = fmtT(t.inviteSubQuota, { quota: quotaStr, maxFile: maxFileStr });
  const countdownInit = fmtT(t.pairCountdownPrefix, { s: PAIRING_TTL_SECONDS });

  const body = `
  <div class="stack">
    ${renderTopBar({ title: t.appName, locale })}
    <section class="card stack" id="reg-card">
      <div>
        <h2>${escapeHtml(isReset ? t.inviteResetHeading : t.inviteJoinHeading)}</h2>
        <p class="sub num">${escapeHtml(subText)}</p>
      </div>
      <div id="msg" class="msg"></div>
      <form id="reg-form" class="stack">
        <label>
          ${escapeHtml(t.usernameLabel)}
          <input id="username" value="${escapeHtml(params.targetUsername ?? '')}" ${isReset ? 'readonly' : ''} required minlength="2" maxlength="32" placeholder="lowercase-name" />
        </label>
        <label>
          ${escapeHtml(t.invitePasswordLabel)}
          <input id="password" type="password" autocomplete="new-password" required minlength="8" />
        </label>
        <label>
          ${escapeHtml(t.confirmPasswordLabel)}
          <input id="confirm" type="password" autocomplete="new-password" required minlength="8" />
        </label>
        <button type="submit" id="reg-btn" class="primary">${escapeHtml(submitBtnText)}</button>
      </form>
    </section>

    <section class="card stack hidden" id="done-card">
      <div>
        <h2>${escapeHtml(t.inviteReadyHeading)}</h2>
        <p class="sub">${escapeHtml(t.inviteReadySub)}</p>
      </div>
      <a id="deeplink" class="btn primary" href="#">${escapeHtml(t.openObsidianPair)}</a>
      <div id="qr-box" class="qr-box"></div>
      <div class="row-between">
        <span id="ttl-label" class="sub num">${escapeHtml(countdownInit)}</span>
        <button type="button" id="copy-link">${escapeHtml(t.copyPairLink)}</button>
      </div>
      <details class="fold">
        <summary><span>${escapeHtml(t.copyRawCodeTitle)}</span></summary>
        <div class="fold-body">
          <div id="pair-text" class="recovery-box mono"></div>
          <div class="row-end">
            <button type="button" id="copy-pair">${escapeHtml(t.copyRawCodeBtn)}</button>
          </div>
        </div>
      </details>
      <hr style="border:none;border-top:1px solid var(--border);margin:4px 0" />
      <div class="stack" style="gap:8px">
        <div class="row-between">
          <h2>${escapeHtml(t.recoveryKeyTitle)}</h2>
          <button type="button" id="copy-rk">${escapeHtml(t.copyRecoveryKey)}</button>
        </div>
        <p class="sub" style="margin:0">${escapeHtml(t.recoveryKeyWarn)}</p>
        <div id="rk-text" class="recovery-box mono"></div>
      </div>
    </section>
  </div>
  ${CLIENT_CRYPTO_AND_QR_SCRIPT}
  <script>
  (function() {
    const INVITE_CODE = ${JSON.stringify(params.code)};
    const DEFAULT_BTN_TEXT = ${JSON.stringify(submitBtnText)};
    const T = ${JSON.stringify({
      passwordMismatch: t.passwordMismatch,
      derivingKey: t.derivingKey,
      inviteRegisterFailed: t.inviteRegisterFailed,
      pairCreateFailed: t.pairCreateFailed,
      cryptoError: t.cryptoError,
      copied: t.copied,
      pairCountdownPrefix: t.pairCountdownPrefix,
      pairExpiredHint: t.pairExpiredHint,
    })};
    const form = document.getElementById('reg-form');
    const msg = document.getElementById('msg');
    const btn = document.getElementById('reg-btn');
    function showErr(txt) { msg.textContent = txt; msg.className = 'msg show err'; }

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      msg.className = 'msg';
      const username = document.getElementById('username').value.trim().toLowerCase();
      const password = document.getElementById('password').value;
      const confirm = document.getElementById('confirm').value;
      if (password !== confirm) return showErr(T.passwordMismatch);
      btn.disabled = true;
      btn.textContent = T.derivingKey;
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
          showErr(regData.error?.message || T.inviteRegisterFailed);
          btn.disabled = false;
          btn.textContent = DEFAULT_BTN_TEXT;
          return;
        }

        const pairRes = await fetch('/api/pairing/create', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + regData.token },
          body: JSON.stringify({ deviceName: 'Invite Web' }),
        });
        const pairData = await pairRes.json();
        if (!pairRes.ok) {
          showErr(pairData.error?.message || T.pairCreateFailed);
          btn.disabled = false;
          btn.textContent = DEFAULT_BTN_TEXT;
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
          document.getElementById('copy-link').textContent = T.copied;
        };
        document.getElementById('copy-pair').onclick = async () => {
          await navigator.clipboard.writeText(encoded);
          document.getElementById('copy-pair').textContent = T.copied;
        };
        document.getElementById('copy-rk').onclick = async () => {
          await navigator.clipboard.writeText(recovery.formatted);
          document.getElementById('copy-rk').textContent = T.copied;
        };
        const deadline = pairData.expiresAt || (Date.now() + ${PAIRING_TTL_SECONDS * 1000});
        const ttlEl = document.getElementById('ttl-label');
        const timer = setInterval(() => {
          const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
          if (left <= 0) {
            ttlEl.textContent = T.pairExpiredHint;
            clearInterval(timer);
          } else {
            ttlEl.textContent = T.pairCountdownPrefix.replace('{s}', String(left));
          }
        }, 1000);
      } catch (_) {
        showErr(T.cryptoError);
        btn.disabled = false;
        btn.textContent = DEFAULT_BTN_TEXT;
      }
    });
  })();
  </script>`;
  return layout(`${isReset ? t.inviteResetHeading : t.inviteJoinHeading} - ${t.appName}`, body, locale, false);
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

  // Always pin currently logged-in admin as the very first row
  const sortedUsers = [...params.users].sort((a, b) => {
    const aSelf = a.username === params.adminUsername ? 0 : 1;
    const bSelf = b.username === params.adminUsername ? 0 : 1;
    if (aSelf !== bSelf) return aSelf - bSelf;
    return b.createdAt - a.createdAt;
  });

  const userRows =
    sortedUsers.length === 0
      ? `<tr class="empty-row"><td colspan="6" class="sub">${escapeHtml(t.usersEmpty)}</td></tr>`
      : sortedUsers
          .map((u) => {
            const isSelf = u.username === params.adminUsername;
            const pct = u.quotaBytes > 0 ? Math.min(100, Math.round((u.usedBytes / u.quotaBytes) * 100)) : 0;
            const lastActive = new Date(u.lastActiveAt).toISOString().slice(0, 16).replace('T', ' ');
            const selfEntryUrl = `${params.origin}/?u=${encodeURIComponent(u.username)}`;
            const quotaMb = Math.max(1, Math.round(u.quotaBytes / 1048576));
            const maxFileMb = Math.max(1, Math.round(u.maxFileBytes / 1048576));

            const actionButtons = isSelf
              ? `<button type="button" data-action="quota" data-id="${escapeHtml(u.userId)}" data-name="${escapeHtml(u.username)}" data-used="${u.usedBytes}" data-quota="${quotaMb}" data-maxfile="${maxFileMb}">${escapeHtml(t.btnConfig)}</button>
                 <button type="button" class="primary" data-action="pair-self">${escapeHtml(t.btnPairSelf)}</button>`
              : `<button type="button" class="danger" data-action="reset" data-id="${escapeHtml(u.userId)}" data-name="${escapeHtml(u.username)}">${escapeHtml(t.btnResetSlot)}</button>
                 <button type="button" data-action="quota" data-id="${escapeHtml(u.userId)}" data-name="${escapeHtml(u.username)}" data-used="${u.usedBytes}" data-quota="${quotaMb}" data-maxfile="${maxFileMb}">${escapeHtml(t.btnConfig)}</button>
                 <button type="button" data-copy-entry="${escapeHtml(selfEntryUrl)}">${escapeHtml(t.btnSelfEntry)}</button>`;

            return `<tr data-user-row="${isSelf ? 'self' : 'friend'}" data-username="${escapeHtml(u.username)}">
              <td class="cell-head">
                <strong>${escapeHtml(u.username)}</strong>
                ${isSelf ? ` <span class="badge ok">${escapeHtml(t.youBadge)}</span>` : ''}
                ${u.role === 'admin' ? ` <span class="badge">${escapeHtml(t.adminBadge)}</span>` : ''}
              </td>
              <td class="cell-meta num" data-label="${escapeHtml(t.colUsageQuota)}">
                <div class="usage-cell">
                  <div>${escapeHtml(formatBytes(u.usedBytes))} / ${escapeHtml(formatBytes(u.quotaBytes))}</div>
                  <div class="bar"><div class="bar-fill" style="width:${pct}%"></div></div>
                </div>
              </td>
              <td class="cell-meta num" data-label="${escapeHtml(t.colMaxFile)}">${escapeHtml(formatBytes(u.maxFileBytes))}</td>
              <td class="cell-meta num" data-label="${escapeHtml(t.colLastActive)}">${escapeHtml(lastActive)}</td>
              <td class="cell-status"><span class="badge ${u.status === 'active' ? 'ok' : 'muted'}">${escapeHtml(u.status === 'active' ? t.statusActive : t.statusResetPending)}</span></td>
              <td class="cell-actions"><div class="actions">${actionButtons}</div></td>
            </tr>`;
          })
          .join('');

  const activeInviteRows =
    activeInvitesList.length === 0
      ? `<tr class="empty-row"><td colspan="6" class="sub">${escapeHtml(t.invitesEmpty)}</td></tr>`
      : activeInvitesList
          .map((inv) => {
            const inviteUrl = `${params.origin}/invite/${inv.code}`;
            const expStr = new Date(inv.expiresAt).toISOString().slice(0, 10);
            const stateText = inv.note ? inv.note : t.statusValid;
            return `<tr data-invite-row="active">
              <td class="cell-head mono">${escapeHtml(inv.code)}</td>
              <td class="cell-meta num" data-label="${escapeHtml(t.colUsedLimit)}">${inv.usedCount} / ${inv.maxUses}</td>
              <td class="cell-meta num" data-label="${escapeHtml(t.colQuotaMaxFile)}">${escapeHtml(formatBytes(inv.quotaBytes))} / ${escapeHtml(formatBytes(inv.maxFileBytes))}</td>
              <td class="cell-meta num" data-label="${escapeHtml(t.colExpires)}">${escapeHtml(expStr)}</td>
              <td class="cell-status"><span class="badge ok">${escapeHtml(stateText)}</span></td>
              <td class="cell-actions">
                <div class="actions">
                  <button type="button" class="danger" data-revoke="${escapeHtml(inv.code)}">${escapeHtml(t.btnRevoke)}</button>
                  <button type="button" data-copy="${escapeHtml(inviteUrl)}">${escapeHtml(t.btnCopyLink)}</button>
                </div>
              </td>
            </tr>`;
          })
          .join('');

  const inactiveSummaryHtml = escapeHtml(t.inactiveDetailsTitle).replace(
    '{n}',
    `<span class="num">${inactiveInvitesList.length}</span>`,
  );

  const inactiveInviteSection =
    inactiveInvitesList.length === 0
      ? ''
      : `<details class="fold" id="inactive-invites-details">
          <summary><span>${inactiveSummaryHtml}</span></summary>
          <div class="fold-body">
            <div class="row-between">
              <span class="sub" style="margin:0">${escapeHtml(t.inactiveDetailsSub)}</span>
              <button type="button" class="danger" id="prune-invites-btn">${escapeHtml(t.btnPruneInactive)}</button>
            </div>
            <div class="table-wrap">
              <table class="data-table responsive-table">
                <thead><tr><th>${escapeHtml(t.colInviteCode)}</th><th>${escapeHtml(t.colUsedLimit)}</th><th>${escapeHtml(t.colQuotaMaxFile)}</th><th>${escapeHtml(t.colExpires)}</th><th>${escapeHtml(t.colStatus)}</th></tr></thead>
                <tbody>
                  ${inactiveInvitesList
                    .map((inv) => {
                      const expStr = new Date(inv.expiresAt).toISOString().slice(0, 10);
                      const stateText = inv.revoked
                        ? t.statusRevoked
                        : inv.expiresAt <= now
                          ? t.statusExpired
                          : t.statusExhausted;
                      return `<tr data-invite-row="inactive">
                        <td class="cell-head mono">${escapeHtml(inv.code)}</td>
                        <td class="cell-meta num" data-label="${escapeHtml(t.colUsedLimit)}">${inv.usedCount} / ${inv.maxUses}</td>
                        <td class="cell-meta num" data-label="${escapeHtml(t.colQuotaMaxFile)}">${escapeHtml(formatBytes(inv.quotaBytes))} / ${escapeHtml(formatBytes(inv.maxFileBytes))}</td>
                        <td class="cell-meta num" data-label="${escapeHtml(t.colExpires)}">${escapeHtml(expStr)}</td>
                        <td class="cell-status"><span class="badge muted">${escapeHtml(stateText)}</span></td>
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
      ${renderTopBar({
        title: t.appName,
        badge: t.adminBadge,
        locale,
        rightExtra: `<button type="button" id="logout-btn">${escapeHtml(t.logout)}</button>`,
      })}
      <p class="sub" style="margin:0">${escapeHtml(fmtT(t.adminSub, { user: params.adminUsername }))}</p>
    </header>

    <div id="msg" class="msg"></div>

    <section class="stats-grid">
      <div class="stat-card">
        <div class="stat-label">${escapeHtml(t.statUsers)}</div>
        <div class="stat-val">${sortedUsers.length}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">${escapeHtml(t.statTotalUsed)}</div>
        <div class="stat-val">${escapeHtml(formatBytes(params.totalUsedBytes))}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">${escapeHtml(t.statActiveInvites)}</div>
        <div class="stat-val">${activeInvitesList.length}</div>
      </div>
    </section>

    <section class="card stack">
      <h2>${escapeHtml(t.usersSectionTitle)}</h2>
      <div class="table-wrap">
        <table class="data-table responsive-table" id="users-table">
          <thead><tr><th>${escapeHtml(t.colUsername)}</th><th>${escapeHtml(t.colUsageQuota)}</th><th>${escapeHtml(t.colMaxFile)}</th><th>${escapeHtml(t.colLastActive)}</th><th>${escapeHtml(t.colStatus)}</th><th>${escapeHtml(t.colActions)}</th></tr></thead>
          <tbody>${userRows}</tbody>
        </table>
      </div>
    </section>

    <section class="card stack">
      <div class="row-between">
        <h2>${escapeHtml(t.invitesSectionTitle)}</h2>
        <button type="button" id="open-invite-dialog" class="primary">${escapeHtml(t.btnNewInvite)}</button>
      </div>
      <div class="table-wrap">
        <table class="data-table responsive-table" id="invites-table">
          <thead><tr><th>${escapeHtml(t.colInviteCode)}</th><th>${escapeHtml(t.colUsedLimit)}</th><th>${escapeHtml(t.colQuotaMaxFile)}</th><th>${escapeHtml(t.colExpires)}</th><th>${escapeHtml(t.colStatus)}</th><th>${escapeHtml(t.colActions)}</th></tr></thead>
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
        <h2 id="pair-dialog-title">${escapeHtml(t.pdTitle)}</h2>
        <button type="button" data-close-dialog="pair-dialog">${escapeHtml(t.close)}</button>
      </div>
      <div id="pd-msg" class="msg"></div>
      <div id="pd-loading" class="sub hidden">${escapeHtml(t.pdLoading)}</div>
      <form id="pd-form" class="stack">
        <p class="sub" style="margin:0">${escapeHtml(t.pdSub)}</p>
        <label>
          ${escapeHtml(t.pdAccountLabel)}
          <input id="pd-username" value="${escapeHtml(params.adminUsername)}" readonly />
        </label>
        <label>
          ${escapeHtml(t.masterPasswordLabel)}
          <input id="pd-password" type="password" autocomplete="current-password" required />
        </label>
        <div class="row-end">
          <button type="button" data-close-dialog="pair-dialog">${escapeHtml(t.cancel)}</button>
          <button type="submit" id="pd-submit" class="primary num">${escapeHtml(t.pdSubmit)}</button>
        </div>
      </form>
      <div id="pd-result" class="stack hidden">
        <a id="pd-deeplink" class="btn primary" href="#">${escapeHtml(t.openObsidianPair)}</a>
        <div id="pd-qr" class="qr-box"></div>
        <div class="row-between">
          <span id="pd-countdown" class="sub num">${escapeHtml(countdownInit)}</span>
          <button type="button" id="pd-copy-link">${escapeHtml(t.copyPairLink)}</button>
        </div>
        <details class="fold">
          <summary><span>${escapeHtml(t.copyRawCodeTitle)}</span></summary>
          <div class="fold-body">
            <div id="pd-payload" class="recovery-box mono"></div>
            <div class="row-end">
              <button type="button" id="pd-copy-raw">${escapeHtml(t.copyRawCodeBtn)}</button>
            </div>
          </div>
        </details>
        <div class="row-end">
          <button type="button" class="primary" data-close-dialog="pair-dialog">${escapeHtml(t.done)}</button>
        </div>
      </div>
    </div>
  </dialog>

  <!-- Dialog 2: Account Configuration -->
  <dialog id="quota-dialog" aria-labelledby="quota-dialog-title">
    <div class="dialog-handle" aria-hidden="true"></div>
    <div class="dialog-body stack">
      <div class="row-between">
        <h2 id="quota-dialog-title">${escapeHtml(t.qdTitle)}</h2>
        <button type="button" data-close-dialog="quota-dialog">${escapeHtml(t.close)}</button>
      </div>
      <div id="qd-ref" class="ref-strip"></div>
      <div id="qd-msg" class="msg"></div>
      <div id="qd-warn" class="msg warn">${escapeHtml(t.qdWarnBelowUsed)}</div>
      <form id="qd-form" class="stack">
        <div class="stack" style="gap:8px">
          <label>
            ${escapeHtml(t.qdQuotaLabel)}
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
            ${escapeHtml(t.qdMaxFileLabel)}
            <input id="qd-maxfile" type="number" min="1" max="100" step="1" class="num" required />
          </label>
          <div class="row">
            <button type="button" class="pill" data-qd-maxfile="5">5 MB</button>
            <button type="button" class="pill" data-qd-maxfile="20">20 MB</button>
            <button type="button" class="pill" data-qd-maxfile="50">50 MB</button>
          </div>
        </div>
        <div class="row-end">
          <button type="button" data-close-dialog="quota-dialog">${escapeHtml(t.cancel)}</button>
          <button type="submit" id="qd-submit" class="primary">${escapeHtml(t.qdSaveBtn)}</button>
        </div>
      </form>
    </div>
  </dialog>

  <!-- Dialog 3: Reset Friend Slot -->
  <dialog id="reset-dialog" aria-labelledby="reset-dialog-title">
    <div class="dialog-handle" aria-hidden="true"></div>
    <div class="dialog-body stack">
      <div class="row-between">
        <h2 id="reset-dialog-title">${escapeHtml(t.rdTitle)}</h2>
        <button type="button" data-close-dialog="reset-dialog">${escapeHtml(t.close)}</button>
      </div>
      <div id="rd-msg" class="msg"></div>
      <div id="rd-confirm" class="stack">
        <p id="rd-lead" class="sub" style="margin:0"></p>
        <ul class="impact-list">
          <li>${escapeHtml(t.rdImpact1)}</li>
          <li>${escapeHtml(t.rdImpact2)}</li>
          <li><strong>${escapeHtml(t.rdImpact3)}</strong></li>
        </ul>
        <div class="row-end">
          <button type="button" data-close-dialog="reset-dialog">${escapeHtml(t.cancel)}</button>
          <button type="button" id="rd-submit" class="danger-solid">${escapeHtml(t.rdSubmit)}</button>
        </div>
      </div>
      <div id="rd-result" class="stack hidden">
        <div id="rd-summary" class="ref-strip"></div>
        <div class="row-between">
          <span class="sub" style="margin:0">${escapeHtml(t.rdLinkLabel)}</span>
          <button type="button" id="rd-copy">${escapeHtml(t.rdCopyLink)}</button>
        </div>
        <div id="rd-link" class="recovery-box mono"></div>
        <div class="row-end">
          <button type="button" id="rd-done" class="primary">${escapeHtml(t.done)}</button>
        </div>
      </div>
    </div>
  </dialog>

  <!-- Dialog 4: Create New Invite -->
  <dialog id="invite-dialog" aria-labelledby="invite-dialog-title">
    <div class="dialog-handle" aria-hidden="true"></div>
    <div class="dialog-body stack">
      <div class="row-between">
        <h2 id="invite-dialog-title">${escapeHtml(t.idTitle)}</h2>
        <button type="button" data-close-dialog="invite-dialog">${escapeHtml(t.close)}</button>
      </div>
      <div id="id-msg" class="msg"></div>
      <form id="id-form" class="stack">
        <div class="row">
          <label style="flex:1;min-width:120px">
            ${escapeHtml(t.idDaysLabel)}
            <input id="id-days" type="number" min="1" max="365" value="7" class="num" required />
          </label>
          <label style="flex:1;min-width:120px">
            ${escapeHtml(t.idUsesLabel)}
            <input id="id-uses" type="number" min="1" max="100" value="5" class="num" required />
          </label>
        </div>
        <div class="stack" style="gap:8px">
          <label>
            ${escapeHtml(t.idQuotaLabel)}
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
            ${escapeHtml(t.idMaxFileLabel)}
            <input id="id-maxfile" type="number" min="1" max="100" value="20" class="num" required />
          </label>
          <div class="row">
            <button type="button" class="pill" data-id-maxfile="5">5 MB</button>
            <button type="button" class="pill" data-id-maxfile="20">20 MB</button>
            <button type="button" class="pill" data-id-maxfile="50">50 MB</button>
          </div>
        </div>
        <div class="row-end">
          <button type="button" data-close-dialog="invite-dialog">${escapeHtml(t.cancel)}</button>
          <button type="submit" id="id-submit" class="primary">${escapeHtml(t.idSubmit)}</button>
        </div>
      </form>
      <div id="id-result" class="stack hidden">
        <div class="row-between">
          <span class="sub" style="margin:0">${escapeHtml(t.idResultLead)}</span>
          <button type="button" id="id-copy">${escapeHtml(t.idCopyLink)}</button>
        </div>
        <div id="id-link" class="recovery-box mono"></div>
        <div class="row-end">
          <button type="button" id="id-done" class="primary">${escapeHtml(t.done)}</button>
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
    const T = ${JSON.stringify({
      copied: t.copied,
      btnCopiedEntry: t.btnCopiedEntry,
      revokeFailed: t.revokeFailed,
      pruningText: t.pruningText,
      pruneFailed: t.pruneFailed,
      btnPruneInactive: t.btnPruneInactive,
      pdSubmit: t.pdSubmit,
      pdSessionExpired: t.pdSessionExpired,
      pdWrongPassword: t.pdWrongPassword,
      derivingKey: t.derivingKey,
      keyCheckFailed: t.keyCheckFailed,
      pairCreateFailed: t.pairCreateFailed,
      cryptoError: t.cryptoError,
      networkError: t.networkError,
      copyPairLink: t.copyPairLink,
      copyRawCodeBtn: t.copyRawCodeBtn,
      pairCountdownPrefix: t.pairCountdownPrefix,
      pairExpiredHint: t.pairExpiredHint,
      rateLimitedWait: t.rateLimitedWait,
      qdTitle: t.qdTitle,
      qdRefStrip: t.qdRefStrip,
      qdSaveBtn: t.qdSaveBtn,
      qdSavingText: t.qdSavingText,
      qdSaveFailed: t.qdSaveFailed,
      valQuotaRange: t.valQuotaRange,
      valMaxFileRange: t.valMaxFileRange,
      valMaxFileGtQuota: t.valMaxFileGtQuota,
      valDaysRange: t.valDaysRange,
      valUsesRange: t.valUsesRange,
      rdConfirmLead: t.rdConfirmLead,
      rdSubmit: t.rdSubmit,
      rdSubmitting: t.rdSubmitting,
      rdFailed: t.rdFailed,
      rdSummary: t.rdSummary,
      rdCopyLink: t.rdCopyLink,
      idSubmit: t.idSubmit,
      idSubmitting: t.idSubmitting,
      idFailed: t.idFailed,
      idCopyLink: t.idCopyLink,
    })};

    const msg = document.getElementById('msg');
    function showTop(text, ok) { msg.textContent = text; msg.className = 'msg show ' + (ok ? 'ok' : 'err'); }
    function fmtBytes(b) {
      if (b >= 1073741824) return (b / 1073741824).toFixed(2) + ' GB';
      if (b >= 1048576) return (b / 1048576).toFixed(1) + ' MB';
      if (b >= 1024) return (b / 1024).toFixed(1) + ' KB';
      return b + ' B';
    }
    function validateQuotaInputs(quotaMb, maxFileMb) {
      if (!Number.isFinite(quotaMb) || quotaMb < 1 || quotaMb > 5120) return T.valQuotaRange;
      if (!Number.isFinite(maxFileMb) || maxFileMb < 1 || maxFileMb > 100) return T.valMaxFileRange;
      if (maxFileMb > quotaMb) return T.valMaxFileGtQuota;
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
        b.textContent = T.copied;
      });
    });
    document.querySelectorAll('[data-copy-entry]').forEach((b) => {
      b.addEventListener('click', async () => {
        await navigator.clipboard.writeText(b.dataset.copyEntry);
        const orig = b.textContent;
        b.textContent = T.btnCopiedEntry;
        setTimeout(() => { b.textContent = orig; }, 1600);
      });
    });
    document.querySelectorAll('[data-revoke]').forEach((b) => {
      b.addEventListener('click', async () => {
        const res = await fetch('/api/admin/invites/' + encodeURIComponent(b.dataset.revoke), { method: 'DELETE' });
        if (res.ok) window.location.reload();
        else showTop(T.revokeFailed, false);
      });
    });
    const pruneBtn = document.getElementById('prune-invites-btn');
    if (pruneBtn) {
      pruneBtn.addEventListener('click', async () => {
        pruneBtn.disabled = true;
        pruneBtn.textContent = T.pruningText;
        const res = await fetch('/api/admin/invites/inactive', { method: 'DELETE' });
        if (res.ok) window.location.reload();
        else {
          showTop(T.pruneFailed, false);
          pruneBtn.disabled = false;
          pruneBtn.textContent = T.btnPruneInactive;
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
    let pdLockTimer = null;

    function resetPairDialog() {
      if (pdTimer) { clearInterval(pdTimer); pdTimer = null; }
      if (pdLockTimer) { clearInterval(pdLockTimer); pdLockTimer = null; }
      pdPass.value = '';
      pdMsg.className = 'msg';
      pdMsg.textContent = '';
      pdSubmit.disabled = false;
      pdSubmit.textContent = T.pdSubmit;
      document.getElementById('pd-qr').innerHTML = '';
      document.getElementById('pd-payload').textContent = '';
      pdLoading.classList.add('hidden');
      pdForm.classList.remove('hidden');
      pdResult.classList.add('hidden');
    }
    pairDialog.addEventListener('close', resetPairDialog);

    function startPdCooldown(seconds) {
      if (pdLockTimer) clearInterval(pdLockTimer);
      let left = Math.max(1, Math.ceil(seconds));
      pdSubmit.disabled = true;
      pdSubmit.textContent = T.rateLimitedWait.replace('{s}', String(left));
      pdLockTimer = setInterval(() => {
        left -= 1;
        if (left <= 0) {
          clearInterval(pdLockTimer);
          pdLockTimer = null;
          pdSubmit.disabled = false;
          pdSubmit.textContent = T.pdSubmit;
        } else {
          pdSubmit.textContent = T.rateLimitedWait.replace('{s}', String(left));
        }
      }, 1000);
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
      copyLinkBtn.textContent = T.copyPairLink;
      copyLinkBtn.onclick = async () => {
        await navigator.clipboard.writeText(landingUrl);
        copyLinkBtn.textContent = T.copied;
      };
      const copyRawBtn = document.getElementById('pd-copy-raw');
      copyRawBtn.textContent = T.copyRawCodeBtn;
      copyRawBtn.onclick = async () => {
        await navigator.clipboard.writeText(encoded);
        copyRawBtn.textContent = T.copied;
      };
      const deadline = pairData.expiresAt;
      const cdEl = document.getElementById('pd-countdown');
      const updateCd = () => {
        const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
        if (left <= 0) {
          cdEl.textContent = T.pairExpiredHint;
          if (pdTimer) { clearInterval(pdTimer); pdTimer = null; }
        } else {
          cdEl.textContent = T.pairCountdownPrefix.replace('{s}', String(left));
        }
      };
      updateCd();
      pdTimer = setInterval(updateCd, 1000);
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
              pdMsg.textContent = T.pdSessionExpired;
            } else {
              pdMsg.textContent = pairData.error?.message || T.pairCreateFailed;
            }
            pdMsg.className = 'msg show err';
          } catch (_) {
            pdMsg.textContent = T.networkError;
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
      pdSubmit.textContent = T.derivingKey;
      try {
        const saltRes = await fetch('/api/auth/salt?username=' + encodeURIComponent(ADMIN_USERNAME));
        const saltData = await saltRes.json();
        if (!saltRes.ok) {
          pdMsg.textContent = saltData.error?.message || T.pdWrongPassword;
          pdMsg.className = 'msg show err';
          if (saltRes.status === 429 && saltData.error?.retryAfterSeconds) {
            startPdCooldown(saltData.error.retryAfterSeconds);
          } else {
            pdSubmit.disabled = false;
            pdSubmit.textContent = T.pdSubmit;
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
          pdMsg.textContent = loginData.error?.message || T.pdWrongPassword;
          pdMsg.className = 'msg show err';
          if (loginRes.status === 429 && loginData.error?.retryAfterSeconds) {
            startPdCooldown(loginData.error.retryAfterSeconds);
          } else {
            pdSubmit.disabled = false;
            pdSubmit.textContent = T.pdSubmit;
          }
          return;
        }
        const okKey = await window.EdgeSyncCrypto.verifyKeyCheck(derived.vaultKeyBytes, loginData.keyCheck);
        if (!okKey) {
          pdMsg.textContent = T.keyCheckFailed;
          pdMsg.className = 'msg show err';
          pdSubmit.disabled = false;
          pdSubmit.textContent = T.pdSubmit;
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
          pdMsg.textContent = pairData.error?.message || T.pairCreateFailed;
          pdMsg.className = 'msg show err';
          pdSubmit.disabled = false;
          pdSubmit.textContent = T.pdSubmit;
          return;
        }
        showPairResult(derived.vaultKeyB64, pairData);
      } catch (_) {
        pdMsg.textContent = T.cryptoError;
        pdMsg.className = 'msg show err';
        pdSubmit.disabled = false;
        pdSubmit.textContent = T.pdSubmit;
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
        qdTargetUsedBytes = Number(b.dataset.used || 0);
        document.getElementById('quota-dialog-title').textContent = T.qdTitle + ' · ' + b.dataset.name;
        document.getElementById('qd-ref').textContent = T.qdRefStrip
          .replace('{used}', fmtBytes(qdTargetUsedBytes))
          .replace('{total}', fmtBytes(TOTAL_USED_BYTES));
        qdQuota.value = b.dataset.quota;
        qdMaxFile.value = b.dataset.maxfile;
        qdSubmit.textContent = T.qdSaveBtn;
        refreshQuotaValidation();
        quotaDialog.showModal();
      });
    });

    qdForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!refreshQuotaValidation()) return;
      qdSubmit.disabled = true;
      qdSubmit.textContent = T.qdSavingText;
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
          qdMsg.textContent = data.error?.message || T.qdSaveFailed;
          qdMsg.className = 'msg show err';
          qdSubmit.disabled = false;
          qdSubmit.textContent = T.qdSaveBtn;
          return;
        }
        quotaDialog.close();
        window.location.reload();
      } catch (_) {
        qdMsg.textContent = T.networkError;
        qdMsg.className = 'msg show err';
        qdSubmit.disabled = false;
        qdSubmit.textContent = T.qdSaveBtn;
      }
    });

    // Dialog 3: Reset Friend Slot
    const resetDialog = document.getElementById('reset-dialog');
    const rdConfirm = document.getElementById('rd-confirm');
    const rdResult = document.getElementById('rd-result');
    const rdMsg = document.getElementById('rd-msg');
    const rdSubmit = document.getElementById('rd-submit');
    let rdTargetUserId = '';
    let rdCompleted = false;

    resetDialog.addEventListener('close', () => {
      if (rdCompleted) window.location.reload();
    });

    document.querySelectorAll('[data-action="reset"]').forEach((b) => {
      b.addEventListener('click', () => {
        rdTargetUserId = b.dataset.id;
        rdCompleted = false;
        document.getElementById('rd-lead').textContent = T.rdConfirmLead.replace('{user}', b.dataset.name);
        rdMsg.className = 'msg';
        rdSubmit.disabled = false;
        rdSubmit.textContent = T.rdSubmit;
        rdConfirm.classList.remove('hidden');
        rdResult.classList.add('hidden');
        resetDialog.showModal();
      });
    });

    rdSubmit.addEventListener('click', async () => {
      rdMsg.className = 'msg';
      rdSubmit.disabled = true;
      rdSubmit.textContent = T.rdSubmitting;
      try {
        const res = await fetch('/api/admin/users/' + encodeURIComponent(rdTargetUserId) + '/reset', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{}',
        });
        const data = await res.json();
        if (!res.ok) {
          rdMsg.textContent = data.error?.message || T.rdFailed;
          rdMsg.className = 'msg show err';
          rdSubmit.disabled = false;
          rdSubmit.textContent = T.rdSubmit;
          return;
        }
        rdCompleted = true;
        const resetUrl = data.inviteUrl || (window.location.origin + '/invite/' + (data.inviteCode || ''));
        document.getElementById('rd-summary').textContent = T.rdSummary
          .replace('{freed}', fmtBytes(data.freedBytes || 0))
          .replace('{sessions}', String(data.revokedSessions || 0));
        document.getElementById('rd-link').textContent = resetUrl;
        rdConfirm.classList.add('hidden');
        rdResult.classList.remove('hidden');
        const copyBtn = document.getElementById('rd-copy');
        copyBtn.textContent = T.rdCopyLink;
        copyBtn.onclick = async () => {
          await navigator.clipboard.writeText(resetUrl);
          copyBtn.textContent = T.copied;
        };
      } catch (_) {
        rdMsg.textContent = T.networkError;
        rdMsg.className = 'msg show err';
        rdSubmit.disabled = false;
        rdSubmit.textContent = T.rdSubmit;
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
      if (!Number.isFinite(days) || days < 1 || days > 365) err = T.valDaysRange;
      else if (!Number.isFinite(uses) || uses < 1 || uses > 100) err = T.valUsesRange;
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
      idSubmit.textContent = T.idSubmit;
      idForm.classList.remove('hidden');
      idResult.classList.add('hidden');
      refreshInviteValidation();
      inviteDialog.showModal();
    });

    idForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!refreshInviteValidation()) return;
      idSubmit.disabled = true;
      idSubmit.textContent = T.idSubmitting;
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
          idMsg.textContent = data.error?.message || T.idFailed;
          idMsg.className = 'msg show err';
          idSubmit.disabled = false;
          idSubmit.textContent = T.idSubmit;
          return;
        }
        idCompleted = true;
        const inviteUrl = data.inviteUrl || (window.location.origin + '/invite/' + data.invite.code);
        document.getElementById('id-link').textContent = inviteUrl;
        idForm.classList.add('hidden');
        idResult.classList.remove('hidden');
        const copyBtn = document.getElementById('id-copy');
        copyBtn.textContent = T.idCopyLink;
        copyBtn.onclick = async () => {
          await navigator.clipboard.writeText(inviteUrl);
          copyBtn.textContent = T.copied;
        };
      } catch (_) {
        idMsg.textContent = T.networkError;
        idMsg.className = 'msg show err';
        idSubmit.disabled = false;
        idSubmit.textContent = T.idSubmit;
      }
    });

    document.getElementById('id-done').addEventListener('click', () => {
      inviteDialog.close();
    });
  })();
  </script>`;
  return layout(t.adminTitle, body, locale, true);
}
