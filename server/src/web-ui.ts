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
  PBKDF2_ITERATIONS,
  PROTOCOL_VERSION,
  WRAP_VAULT_KEY_AAD,
  type AdminUserSummary,
  type InviteRecord,
} from '@edge-sync/protocol';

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
  margin: 56px auto;
  padding: env(safe-area-inset-top) max(16px, env(safe-area-inset-right)) max(32px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left));
}
.wrap-wide {
  max-width: 960px;
  margin: 36px auto;
  padding: env(safe-area-inset-top) max(20px, env(safe-area-inset-right)) max(64px, env(safe-area-inset-bottom)) max(20px, env(safe-area-inset-left));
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
h1 { margin: 0; font-size: 20px; font-weight: 600; letter-spacing: -0.01em; }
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
  padding: 8px 13px;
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
  padding: 4px 10px;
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
.recovery-box {
  padding: 12px;
  border: 1px dashed var(--border);
  border-radius: 8px;
  background: var(--bg);
  word-break: break-all;
  font-size: 13px;
  line-height: 1.6;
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
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 12px;
}
.stat-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 16px 20px;
}
.stat-label { font-size: 12px; color: var(--muted); }
.stat-val { font-size: 18px; font-weight: 600; margin-top: 4px; font-variant-numeric: tabular-nums; }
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
.inactive-details {
  border-top: 1px solid var(--border);
  padding-top: 12px;
}
.inactive-details > summary {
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
.inactive-details > summary::-webkit-details-marker { display: none; }
.inactive-details > summary::before {
  content: "▸";
  display: inline-block;
  margin-right: 6px;
  transition: transform 0.15s ease;
}
.inactive-details[open] > summary::before { transform: rotate(90deg); }
.inactive-body {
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
.dialog-body {
  padding: 22px 24px;
}
.hidden { display: none !important; }

@media (max-width: 680px) {
  .wrap { margin: 24px auto; }
  .wrap-wide { margin: 18px auto; padding-left: max(14px, env(safe-area-inset-left)); padding-right: max(14px, env(safe-area-inset-right)); }
  .card { padding: 16px; }
  .stat-card { padding: 14px 16px; }
  .dialog-body { padding: 18px; }
  input { font-size: 16px; }
  button, .btn { min-height: 40px; padding: 8px 14px; }
  button.pill { min-height: 34px; }
  .table-wrap { overflow-x: visible; }
  table.responsive-table,
  table.responsive-table tbody { display: block; width: 100%; }
  table.responsive-table thead { display: none; }
  table.responsive-table tbody tr {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 8px 12px;
    padding: 14px;
    margin-bottom: 10px;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--bg);
  }
  table.responsive-table tbody tr:last-child { margin-bottom: 0; }
  table.responsive-table tbody tr.empty-row {
    display: block;
    border: none;
    background: transparent;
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
    padding-top: 10px;
    border-top: 1px solid var(--border);
    text-align: right;
  }
  table.responsive-table td.cell-actions .actions {
    flex-wrap: wrap;
    justify-content: flex-end;
  }
}
`;

/**
 * Browser-side Web Crypto E2EE helper + pure-JS ISO/IEC 18004 QR SVG renderer.
 * 100% byte-for-byte compatible with @edge-sync/protocol.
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
    if (!ver) return '<div class="sub">配对码较长，请点击下方按钮复制</div>';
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
    makeQrSvg,
  };
})();
</script>
`;

const SW_REGISTER_SCRIPT = `
<script>
if ('serviceWorker' in navigator) {
  window.addEventListener('load', function() {
    navigator.serviceWorker.register('/sw.js').catch(function() {});
  });
}
</script>
`;

function layout(title: string, body: string, wide = false): string {
  return `<!doctype html>
<html lang="zh-CN">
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
  ${SW_REGISTER_SCRIPT}
</body>
</html>`;
}

export function renderBootstrapPage(): string {
  const body = `
  <section class="card stack" id="boot-card">
    <div>
      <h1>初始化 Edge Sync</h1>
      <p class="sub">设置管理员账号与主密码，仅可执行一次。所有密钥在浏览器本地派生，主密码绝不发送给服务端。</p>
    </div>
    <div id="msg" class="msg"></div>
    <form id="bootstrap-form" class="stack">
      <label>
        管理员用户名
        <input id="username" name="username" autocomplete="username" placeholder="admin" required minlength="2" maxlength="32" />
      </label>
      <label>
        主密码（至少 8 位）
        <input id="password" name="password" type="password" autocomplete="new-password" required minlength="8" />
      </label>
      <label>
        确认主密码
        <input id="confirm" name="confirm" type="password" autocomplete="new-password" required minlength="8" />
      </label>
      <button type="submit" id="submit-btn" class="primary">初始化并进入管理台</button>
    </form>
  </section>

  <section class="card stack hidden" id="rk-card">
    <div>
      <h1>初始化完成</h1>
      <p class="sub">请离线保存管理员一次性恢复密钥（服务端不存储），保存后进入管理台。</p>
    </div>
    <div class="row-between">
      <h2>一次性恢复密钥（Recovery Key）</h2>
      <button type="button" id="copy-rk">复制密钥</button>
    </div>
    <div id="rk-text" class="recovery-box mono"></div>
    <a class="btn primary" href="/admin">进入管理台</a>
  </section>
  ${CLIENT_CRYPTO_AND_QR_SCRIPT}
  <script>
  (function() {
    const ADMIN_VK_KEY = ${JSON.stringify(ADMIN_VK_STORAGE_KEY)};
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
      if (password !== confirm) return showErr('两次输入的密码不一致');
      btn.disabled = true;
      btn.textContent = '浏览器本地派生密钥中...';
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
          showErr(data.error?.message || '初始化失败');
          btn.disabled = false;
          btn.textContent = '初始化并进入管理台';
          return;
        }
        // Cache admin vaultKey strictly inside current tab sessionStorage (never localStorage/Cookie/server)
        try {
          sessionStorage.setItem(ADMIN_VK_KEY, JSON.stringify({ username, vaultKeyB64: derived.vaultKeyB64 }));
        } catch (_) {}
        document.getElementById('rk-text').textContent = recovery.formatted;
        document.getElementById('boot-card').classList.add('hidden');
        document.getElementById('rk-card').classList.remove('hidden');
        document.getElementById('copy-rk').onclick = async () => {
          await navigator.clipboard.writeText(recovery.formatted);
          document.getElementById('copy-rk').textContent = '已复制';
        };
      } catch (_) {
        showErr('本地密钥生成或请求失败');
        btn.disabled = false;
        btn.textContent = '初始化并进入管理台';
      }
    });
  })();
  </script>`;
  return layout('初始化 Edge Sync', body, false);
}

export function renderPortalPage(prefillUsername = ''): string {
  const safePrefill = escapeHtml(prefillUsername.trim().toLowerCase());
  const body = `
  <section class="card stack">
    <div>
      <h1>Edge Sync</h1>
      <p class="sub">输入用户名与主密码登录。主密码仅在本地派生密钥，绝不发送给服务端。</p>
    </div>
    <div id="msg" class="msg"></div>

    <form id="login-form" class="stack">
      <label>
        用户名
        <input id="login-username" value="${safePrefill}" autocomplete="username" placeholder="username" required />
      </label>
      <label>
        主密码
        <input id="login-password" type="password" autocomplete="current-password" required />
      </label>
      <button type="submit" id="login-btn" class="primary">登录</button>
    </form>

    <div id="pair-result" class="stack hidden">
      <div class="row-between">
        <strong id="pair-user"></strong>
        <span id="pair-usage" class="sub num"></span>
      </div>
      <a id="pair-deeplink" class="btn primary" href="#">一键拉起 Obsidian 配对</a>
      <div id="pair-qr" class="qr-box"></div>
      <div class="row-between">
        <span class="sub">3 分钟一次性配对码（剩余 <span id="pair-ttl" class="num">180</span>s）</span>
        <button type="button" id="copy-payload">复制配对码</button>
      </div>
      <div id="pair-payload" class="recovery-box mono"></div>
    </div>
  </section>
  ${CLIENT_CRYPTO_AND_QR_SCRIPT}
  <script>
  (function() {
    const ADMIN_VK_KEY = ${JSON.stringify(ADMIN_VK_STORAGE_KEY)};
    const loginForm = document.getElementById('login-form');
    const pairResult = document.getElementById('pair-result');
    const msg = document.getElementById('msg');
    const btn = document.getElementById('login-btn');
    function showErr(t) { msg.textContent = t; msg.className = 'msg show err'; }
    function clearMsg() { msg.className = 'msg'; }
    function fmtBytes(b) {
      if (b >= 1073741824) return (b / 1073741824).toFixed(2) + ' GB';
      if (b >= 1048576) return (b / 1048576).toFixed(1) + ' MB';
      if (b >= 1024) return (b / 1024).toFixed(1) + ' KB';
      return b + ' B';
    }

    let timer = null;
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearMsg();
      btn.disabled = true;
      btn.textContent = '本地派生密钥中...';
      try {
        const username = document.getElementById('login-username').value.trim().toLowerCase();
        const password = document.getElementById('login-password').value;
        const saltRes = await fetch('/api/auth/salt?username=' + encodeURIComponent(username));
        const saltData = await saltRes.json();
        if (!saltRes.ok) {
          showErr(saltData.error?.message || '用户不存在');
          btn.disabled = false;
          btn.textContent = '登录';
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
          showErr(loginData.error?.message || '用户名或主密码错误');
          btn.disabled = false;
          btn.textContent = '登录';
          return;
        }

        if (loginData.keyCheck) {
          const okKey = await window.EdgeSyncCrypto.verifyKeyCheck(derived.vaultKeyBytes, loginData.keyCheck);
          if (!okKey) {
            showErr('主密码本地校验失败（keyCheck 不匹配）');
            btn.disabled = false;
            btn.textContent = '登录';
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
          showErr(pairData.error?.message || '生成配对码失败');
          btn.disabled = false;
          btn.textContent = '登录';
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

        document.getElementById('pair-user').textContent = loginData.user.username + '@' + window.location.host;
        document.getElementById('pair-usage').textContent = fmtBytes(loginData.user.usedBytes || 0) + ' / ' + fmtBytes(loginData.user.quotaBytes);
        document.getElementById('pair-deeplink').href = deepLink;
        document.getElementById('pair-payload').textContent = encoded;
        document.getElementById('pair-qr').innerHTML = window.EdgeSyncCrypto.makeQrSvg(encoded, 210);
        document.getElementById('login-password').value = '';
        loginForm.classList.add('hidden');
        pairResult.classList.remove('hidden');

        document.getElementById('copy-payload').onclick = async () => {
          await navigator.clipboard.writeText(encoded);
          document.getElementById('copy-payload').textContent = '已复制';
        };
        if (timer) clearInterval(timer);
        const deadline = pairData.expiresAt;
        timer = setInterval(() => {
          const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
          document.getElementById('pair-ttl').textContent = String(left);
          if (left <= 0) clearInterval(timer);
        }, 1000);
      } catch (_) {
        showErr('本地密钥派生或请求失败');
        btn.disabled = false;
        btn.textContent = '登录';
      }
    });
  })();
  </script>`;
  return layout('Edge Sync', body, false);
}

export function renderInvitePage(params: {
  code: string;
  valid: boolean;
  reason?: string;
  quotaBytes?: number;
  maxFileBytes?: number;
  targetUsername?: string | null;
}): string {
  if (!params.valid) {
    const body = `
    <section class="card stack">
      <div>
        <h1>邀请链接不可用</h1>
        <p class="sub">${escapeHtml(params.reason ?? '该邀请链接无效或已过期，请联系管理员重新生成。')}</p>
      </div>
      <a class="btn" href="/">返回首页</a>
    </section>`;
    return layout('邀请链接不可用 - Edge Sync', body, false);
  }

  const quotaStr = formatBytes(params.quotaBytes ?? DEFAULT_USER_QUOTA_BYTES);
  const maxFileStr = formatBytes(params.maxFileBytes ?? DEFAULT_MAX_FILE_BYTES);
  const isReset = Boolean(params.targetUsername);
  const submitBtnText = isReset ? '重设密钥并生成配对码' : '创建专属加密库';

  const body = `
  <section class="card stack" id="reg-card">
    <div>
      <h1>${isReset ? '重新初始化加密库' : '加入 Edge Sync'}</h1>
      <p class="sub">
        专属空间配额 <span class="num">${escapeHtml(quotaStr)}</span> · 单文件上限 <span class="num">${escapeHtml(maxFileStr)}</span>。
        主密码仅在浏览器本地派生密钥，绝不发送给服务端。
      </p>
    </div>
    <div id="msg" class="msg"></div>
    <form id="reg-form" class="stack">
      <label>
        用户名
        <input id="username" value="${escapeHtml(params.targetUsername ?? '')}" ${isReset ? 'readonly' : ''} required minlength="2" maxlength="32" placeholder="lowercase-name" />
      </label>
      <label>
        主密码（唯一密钥，至少 8 位）
        <input id="password" type="password" autocomplete="new-password" required minlength="8" />
      </label>
      <label>
        确认主密码
        <input id="confirm" type="password" autocomplete="new-password" required minlength="8" />
      </label>
      <button type="submit" id="reg-btn" class="primary">${escapeHtml(submitBtnText)}</button>
    </form>
  </section>

  <section class="card stack hidden" id="done-card">
    <div>
      <h1>加密库已就绪</h1>
      <p class="sub">请先保存下方一次性恢复密钥，再点击按钮或扫码连接 Obsidian。</p>
    </div>
    <a id="deeplink" class="btn primary" href="#">一键拉起 Obsidian 配对</a>
    <div id="qr-box" class="qr-box"></div>
    <div class="row-between">
      <span class="sub">3 分钟一次性配对码（剩余 <span id="ttl" class="num">180</span>s）</span>
      <button type="button" id="copy-pair">复制配对码</button>
    </div>
    <div id="pair-text" class="recovery-box mono"></div>
    <hr style="border:none;border-top:1px solid var(--border);margin:4px 0" />
    <div class="stack" style="gap:8px">
      <div class="row-between">
        <h2>一次性恢复密钥（Recovery Key）</h2>
        <button type="button" id="copy-rk">复制密钥</button>
      </div>
      <p class="sub" style="margin:0">仅在此页面展示一次，服务端永不保存。请妥善离线备份。</p>
      <div id="rk-text" class="recovery-box mono"></div>
    </div>
  </section>
  ${CLIENT_CRYPTO_AND_QR_SCRIPT}
  <script>
  (function() {
    const INVITE_CODE = ${JSON.stringify(params.code)};
    const DEFAULT_BTN_TEXT = ${JSON.stringify(submitBtnText)};
    const form = document.getElementById('reg-form');
    const msg = document.getElementById('msg');
    const btn = document.getElementById('reg-btn');
    function showErr(t) { msg.textContent = t; msg.className = 'msg show err'; }

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      msg.className = 'msg';
      const username = document.getElementById('username').value.trim().toLowerCase();
      const password = document.getElementById('password').value;
      const confirm = document.getElementById('confirm').value;
      if (password !== confirm) return showErr('两次输入的主密码不一致');
      btn.disabled = true;
      btn.textContent = '浏览器本地生成密钥中...';
      try {
        const salt = window.EdgeSyncCrypto.toB64Url(window.EdgeSyncCrypto.randomBytes(16));
        const derived = await window.EdgeSyncCrypto.deriveMasterKeys(username, password, salt);
        const keyCheck = await window.EdgeSyncCrypto.createKeyCheck(derived.vaultKeyBytes);
        const wrappedVaultKey = await window.EdgeSyncCrypto.wrapVaultKey(derived.vaultKeyBytes, derived.masterKey);
        const recovery = window.EdgeSyncCrypto.generateRecoveryKey();
        const recoveryWrappedVaultKey = await window.EdgeSyncCrypto.wrapVaultKey(derived.vaultKeyBytes, recovery.raw);

        // Master password, vaultKey, and recoveryKey NEVER leave the browser.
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
          showErr(regData.error?.message || '注册失败');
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
          showErr(pairData.error?.message || '创建配对码失败');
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

        document.getElementById('deeplink').href = deepLink;
        document.getElementById('pair-text').textContent = encoded;
        document.getElementById('qr-box').innerHTML = window.EdgeSyncCrypto.makeQrSvg(encoded, 210);
        document.getElementById('rk-text').textContent = recovery.formatted;
        document.getElementById('reg-card').classList.add('hidden');
        document.getElementById('done-card').classList.remove('hidden');

        document.getElementById('copy-pair').onclick = async () => {
          await navigator.clipboard.writeText(encoded);
          document.getElementById('copy-pair').textContent = '已复制';
        };
        document.getElementById('copy-rk').onclick = async () => {
          await navigator.clipboard.writeText(recovery.formatted);
          document.getElementById('copy-rk').textContent = '已复制';
        };
        const deadline = pairData.expiresAt || (Date.now() + 180000);
        const timer = setInterval(() => {
          const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
          document.getElementById('ttl').textContent = String(left);
          if (left <= 0) clearInterval(timer);
        }, 1000);
      } catch (_) {
        showErr('本地密钥生成或注册请求失败');
        btn.disabled = false;
        btn.textContent = DEFAULT_BTN_TEXT;
      }
    });
  })();
  </script>`;
  return layout('加入 Edge Sync', body, false);
}

export function renderAdminPage(params: {
  adminUsername: string;
  users: AdminUserSummary[];
  invites: InviteRecord[];
  totalUsedBytes: number;
  origin: string;
}): string {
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
      ? `<tr class="empty-row"><td colspan="6" class="sub">暂无用户，请先新建邀请链接。</td></tr>`
      : sortedUsers
          .map((u) => {
            const isSelf = u.username === params.adminUsername;
            const pct = u.quotaBytes > 0 ? Math.min(100, Math.round((u.usedBytes / u.quotaBytes) * 100)) : 0;
            const lastActive = new Date(u.lastActiveAt).toISOString().slice(0, 16).replace('T', ' ');
            const selfEntryUrl = `${params.origin}/?u=${encodeURIComponent(u.username)}`;
            const quotaMb = Math.max(1, Math.round(u.quotaBytes / 1048576));
            const maxFileMb = Math.max(1, Math.round(u.maxFileBytes / 1048576));

            // Primary / main action flush rightmost for strict right vertical baseline
            const actionButtons = isSelf
              ? `<button type="button" data-action="quota" data-id="${escapeHtml(u.userId)}" data-name="${escapeHtml(u.username)}" data-used="${u.usedBytes}" data-quota="${quotaMb}" data-maxfile="${maxFileMb}">配置</button>
                 <button type="button" class="primary" data-action="pair-self">配对设备</button>`
              : `<button type="button" class="danger" data-action="reset" data-id="${escapeHtml(u.userId)}" data-name="${escapeHtml(u.username)}">重置槽位</button>
                 <button type="button" data-action="quota" data-id="${escapeHtml(u.userId)}" data-name="${escapeHtml(u.username)}" data-used="${u.usedBytes}" data-quota="${quotaMb}" data-maxfile="${maxFileMb}">配置</button>
                 <button type="button" data-copy-entry="${escapeHtml(selfEntryUrl)}">自助入口</button>`;

            return `<tr data-user-row="${isSelf ? 'self' : 'friend'}" data-username="${escapeHtml(u.username)}">
              <td class="cell-head">
                <strong>${escapeHtml(u.username)}</strong>
                ${isSelf ? ' <span class="badge ok">你</span>' : ''}
                ${u.role === 'admin' ? ' <span class="badge">管理员</span>' : ''}
              </td>
              <td class="cell-meta num" data-label="空间用量">
                <div class="usage-cell">
                  <div>${escapeHtml(formatBytes(u.usedBytes))} / ${escapeHtml(formatBytes(u.quotaBytes))}</div>
                  <div class="bar"><div class="bar-fill" style="width:${pct}%"></div></div>
                </div>
              </td>
              <td class="cell-meta num" data-label="单文件上限">${escapeHtml(formatBytes(u.maxFileBytes))}</td>
              <td class="cell-meta num" data-label="最近活跃">${escapeHtml(lastActive)}</td>
              <td class="cell-status"><span class="badge ${u.status === 'active' ? 'ok' : 'muted'}">${u.status === 'active' ? '正常' : '待重设'}</span></td>
              <td class="cell-actions"><div class="actions">${actionButtons}</div></td>
            </tr>`;
          })
          .join('');

  const activeInviteRows =
    activeInvitesList.length === 0
      ? `<tr class="empty-row"><td colspan="6" class="sub">暂无有效邀请链接，点击右上角「新建邀请」创建。</td></tr>`
      : activeInvitesList
          .map((inv) => {
            const inviteUrl = `${params.origin}/invite/${inv.code}`;
            const expStr = new Date(inv.expiresAt).toISOString().slice(0, 10);
            const stateText = inv.note ? inv.note : '有效';
            return `<tr data-invite-row="active">
              <td class="cell-head mono">${escapeHtml(inv.code)}</td>
              <td class="cell-meta num" data-label="已用 / 上限">${inv.usedCount} / ${inv.maxUses}</td>
              <td class="cell-meta num" data-label="配额 / 单文件">${escapeHtml(formatBytes(inv.quotaBytes))} / ${escapeHtml(formatBytes(inv.maxFileBytes))}</td>
              <td class="cell-meta num" data-label="到期日">${escapeHtml(expStr)}</td>
              <td class="cell-status"><span class="badge ok">${escapeHtml(stateText)}</span></td>
              <td class="cell-actions">
                <div class="actions">
                  <button type="button" class="danger" data-revoke="${escapeHtml(inv.code)}">撤销</button>
                  <button type="button" data-copy="${escapeHtml(inviteUrl)}">复制链接</button>
                </div>
              </td>
            </tr>`;
          })
          .join('');

  const inactiveInviteSection =
    inactiveInvitesList.length === 0
      ? ''
      : `<details class="inactive-details" id="inactive-invites-details">
          <summary><span>已失效记录 (<span class="num">${inactiveInvitesList.length}</span>)</span></summary>
          <div class="inactive-body">
            <div class="row-between">
              <span class="sub" style="margin:0">已过期或名额已满的历史邀请记录</span>
              <button type="button" class="danger" id="prune-invites-btn">清空失效记录</button>
            </div>
            <div class="table-wrap">
              <table class="data-table responsive-table">
                <thead><tr><th>邀请码</th><th>已用 / 上限</th><th>配额 / 单文件</th><th>到期日</th><th>状态</th></tr></thead>
                <tbody>
                  ${inactiveInvitesList
                    .map((inv) => {
                      const expStr = new Date(inv.expiresAt).toISOString().slice(0, 10);
                      const stateText = inv.revoked
                        ? '已撤销'
                        : inv.expiresAt <= now
                          ? '已过期'
                          : '已用完';
                      return `<tr data-invite-row="inactive">
                        <td class="cell-head mono">${escapeHtml(inv.code)}</td>
                        <td class="cell-meta num" data-label="已用 / 上限">${inv.usedCount} / ${inv.maxUses}</td>
                        <td class="cell-meta num" data-label="配额 / 单文件">${escapeHtml(formatBytes(inv.quotaBytes))} / ${escapeHtml(formatBytes(inv.maxFileBytes))}</td>
                        <td class="cell-meta num" data-label="到期日">${escapeHtml(expStr)}</td>
                        <td class="cell-status"><span class="badge muted">${escapeHtml(stateText)}</span></td>
                      </tr>`;
                    })
                    .join('')}
                </tbody>
              </table>
            </div>
          </div>
        </details>`;

  const body = `
  <div class="stack" style="gap:20px">
    <header class="row-between">
      <div>
        <h1>Edge Sync 管理台</h1>
        <p class="sub">管理员：${escapeHtml(params.adminUsername)} · 零知识架构，服务端仅见配额与活跃时间，无法查看任何笔记文件名或内容。</p>
      </div>
      <div class="actions">
        <button type="button" id="logout-btn">退出登录</button>
      </div>
    </header>

    <div id="msg" class="msg"></div>

    <section class="stats-grid">
      <div class="stat-card">
        <div class="stat-label">用户数</div>
        <div class="stat-val">${sortedUsers.length}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">总空间用量 / 免费参考上限</div>
        <div class="stat-val">${escapeHtml(formatBytes(params.totalUsedBytes))} / 5.00 GB</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">有效邀请链接</div>
        <div class="stat-val">${activeInvitesList.length}</div>
      </div>
    </section>

    <section class="card stack">
      <h2>用户空间与槽位管理</h2>
      <div class="table-wrap">
        <table class="data-table responsive-table" id="users-table">
          <thead><tr><th>用户名</th><th>空间用量 / 配额</th><th>单文件上限</th><th>最近活跃 (UTC)</th><th>状态</th><th>操作</th></tr></thead>
          <tbody>${userRows}</tbody>
        </table>
      </div>
    </section>

    <section class="card stack">
      <div class="row-between">
        <h2>邀请链接</h2>
        <button type="button" id="open-invite-dialog" class="primary">新建邀请</button>
      </div>
      <div class="table-wrap">
        <table class="data-table responsive-table" id="invites-table">
          <thead><tr><th>邀请码</th><th>已用 / 上限</th><th>配额 / 单文件</th><th>到期日</th><th>状态</th><th>操作</th></tr></thead>
          <tbody>${activeInviteRows}</tbody>
        </table>
      </div>
      ${inactiveInviteSection}
    </section>
  </div>

  <!-- Dialog 1: Admin Self Device Pairing (one-click via sessionStorage vaultKey, password fallback) -->
  <dialog id="pair-dialog" aria-labelledby="pair-dialog-title">
    <div class="dialog-body stack">
      <div class="row-between">
        <h2 id="pair-dialog-title">配对我的设备</h2>
        <button type="button" data-close-dialog="pair-dialog">关闭</button>
      </div>
      <div id="pd-msg" class="msg"></div>
      <div id="pd-loading" class="sub hidden">正在生成 3 分钟配对码...</div>
      <form id="pd-form" class="stack">
        <p class="sub" style="margin:0">仅为你本人账号派生密钥并生成 3 分钟一次性配对码，主密码绝不离开当前浏览器。</p>
        <label>
          当前账号
          <input id="pd-username" value="${escapeHtml(params.adminUsername)}" readonly />
        </label>
        <label>
          主密码
          <input id="pd-password" type="password" autocomplete="current-password" required />
        </label>
        <div class="row-end">
          <button type="button" data-close-dialog="pair-dialog">取消</button>
          <button type="submit" id="pd-submit" class="primary">生成 3 分钟配对码</button>
        </div>
      </form>
      <div id="pd-result" class="stack hidden">
        <a id="pd-deeplink" class="btn primary" href="#">一键拉起 Obsidian 配对</a>
        <div id="pd-qr" class="qr-box"></div>
        <div class="row-between">
          <span class="sub">3 分钟一次性配对码（剩余 <span id="pd-ttl" class="num">180</span>s）</span>
          <button type="button" id="pd-copy">复制配对码</button>
        </div>
        <div id="pd-payload" class="recovery-box mono"></div>
        <div class="row-end">
          <button type="button" class="primary" data-close-dialog="pair-dialog">完成</button>
        </div>
      </div>
    </div>
  </dialog>

  <!-- Dialog 2: Account Configuration (Quota & Max File Size) -->
  <dialog id="quota-dialog" aria-labelledby="quota-dialog-title">
    <div class="dialog-body stack">
      <div class="row-between">
        <h2 id="quota-dialog-title">账户配置</h2>
        <button type="button" data-close-dialog="quota-dialog">关闭</button>
      </div>
      <div id="qd-ref" class="ref-strip"></div>
      <div id="qd-msg" class="msg"></div>
      <div id="qd-warn" class="msg warn">低于当前已用将暂停新写入，不会删除已有数据</div>
      <form id="qd-form" class="stack">
        <div class="stack" style="gap:8px">
          <label>
            空间配额 (MB)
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
            单文件上限 (MB)
            <input id="qd-maxfile" type="number" min="1" max="100" step="1" class="num" required />
          </label>
          <div class="row">
            <button type="button" class="pill" data-qd-maxfile="5">5 MB</button>
            <button type="button" class="pill" data-qd-maxfile="20">20 MB</button>
            <button type="button" class="pill" data-qd-maxfile="50">50 MB</button>
          </div>
        </div>
        <div class="row-end">
          <button type="button" data-close-dialog="quota-dialog">取消</button>
          <button type="submit" id="qd-submit" class="primary">保存配置</button>
        </div>
      </form>
    </div>
  </dialog>

  <!-- Dialog 3: Reset Friend Slot -->
  <dialog id="reset-dialog" aria-labelledby="reset-dialog-title">
    <div class="dialog-body stack">
      <div class="row-between">
        <h2 id="reset-dialog-title">重置槽位</h2>
        <button type="button" data-close-dialog="reset-dialog">关闭</button>
      </div>
      <div id="rd-msg" class="msg"></div>
      <div id="rd-confirm" class="stack">
        <p class="sub" style="margin:0">确认重置用户 <strong id="rd-name"></strong> 的云端加密库槽位？此操作将：</p>
        <ul class="impact-list">
          <li>清空该用户云端全部密文分块与同步历史，立即释放空间</li>
          <li>吊销该用户所有旧设备会话令牌（旧设备将优雅暂停同步）</li>
          <li><strong>不会删除用户本地设备上的任何笔记文件</strong>，并生成一次性重设链接</li>
        </ul>
        <div class="row-end">
          <button type="button" data-close-dialog="reset-dialog">取消</button>
          <button type="button" id="rd-submit" class="danger-solid">确认重置</button>
        </div>
      </div>
      <div id="rd-result" class="stack hidden">
        <div id="rd-summary" class="ref-strip"></div>
        <div class="row-between">
          <span class="sub" style="margin:0">一次性重设邀请链接（请发给对方本人重新设定主密码）</span>
          <button type="button" id="rd-copy">复制重设链接</button>
        </div>
        <div id="rd-link" class="recovery-box mono"></div>
        <div class="row-end">
          <button type="button" id="rd-done" class="primary">完成</button>
        </div>
      </div>
    </div>
  </dialog>

  <!-- Dialog 4: Create New Invite -->
  <dialog id="invite-dialog" aria-labelledby="invite-dialog-title">
    <div class="dialog-body stack">
      <div class="row-between">
        <h2 id="invite-dialog-title">新建邀请链接</h2>
        <button type="button" data-close-dialog="invite-dialog">关闭</button>
      </div>
      <div id="id-msg" class="msg"></div>
      <form id="id-form" class="stack">
        <div class="row">
          <label style="flex:1;min-width:120px">
            有效天数
            <input id="id-days" type="number" min="1" max="365" value="7" class="num" required />
          </label>
          <label style="flex:1;min-width:120px">
            可用人数
            <input id="id-uses" type="number" min="1" max="100" value="5" class="num" required />
          </label>
        </div>
        <div class="stack" style="gap:8px">
          <label>
            单人空间配额 (MB)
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
            单文件上限 (MB)
            <input id="id-maxfile" type="number" min="1" max="100" value="20" class="num" required />
          </label>
          <div class="row">
            <button type="button" class="pill" data-id-maxfile="5">5 MB</button>
            <button type="button" class="pill" data-id-maxfile="20">20 MB</button>
            <button type="button" class="pill" data-id-maxfile="50">50 MB</button>
          </div>
        </div>
        <div class="row-end">
          <button type="button" data-close-dialog="invite-dialog">取消</button>
          <button type="submit" id="id-submit" class="primary">生成邀请链接</button>
        </div>
      </form>
      <div id="id-result" class="stack hidden">
        <div class="row-between">
          <span class="sub" style="margin:0">邀请链接已生成，发送给朋友在浏览器中打开注册</span>
          <button type="button" id="id-copy">复制邀请链接</button>
        </div>
        <div id="id-link" class="recovery-box mono"></div>
        <div class="row-end">
          <button type="button" id="id-done" class="primary">完成</button>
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
    const msg = document.getElementById('msg');
    function showTop(text, ok) { msg.textContent = text; msg.className = 'msg show ' + (ok ? 'ok' : 'err'); }
    function fmtBytes(b) {
      if (b >= 1073741824) return (b / 1073741824).toFixed(2) + ' GB';
      if (b >= 1048576) return (b / 1048576).toFixed(1) + ' MB';
      if (b >= 1024) return (b / 1024).toFixed(1) + ' KB';
      return b + ' B';
    }
    function validateQuotaInputs(quotaMb, maxFileMb) {
      if (!Number.isFinite(quotaMb) || quotaMb < 1 || quotaMb > 5120) {
        return '空间配额须在 1 MB 至 5120 MB（5 GB）之间';
      }
      if (!Number.isFinite(maxFileMb) || maxFileMb < 1 || maxFileMb > 100) {
        return '单文件上限须在 1 MB 至 100 MB 之间';
      }
      if (maxFileMb > quotaMb) {
        return '单文件上限不能超过空间配额';
      }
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

    // Backdrop click closes any open dialog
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

    // Logout -> clear sessionStorage vaultKey immediately and redirect to '/'
    document.getElementById('logout-btn').addEventListener('click', async () => {
      clearCachedVaultKey();
      await fetch('/api/auth/logout', { method: 'POST' });
      window.location.href = '/';
    });

    // Copy buttons (invite links + friend self-entry links)
    document.querySelectorAll('[data-copy]').forEach((b) => {
      b.addEventListener('click', async () => {
        await navigator.clipboard.writeText(b.dataset.copy);
        b.textContent = '已复制';
      });
    });
    document.querySelectorAll('[data-copy-entry]').forEach((b) => {
      b.addEventListener('click', async () => {
        await navigator.clipboard.writeText(b.dataset.copyEntry);
        const orig = b.textContent;
        b.textContent = '已复制入口';
        setTimeout(() => { b.textContent = orig; }, 1600);
      });
    });
    document.querySelectorAll('[data-revoke]').forEach((b) => {
      b.addEventListener('click', async () => {
        const res = await fetch('/api/admin/invites/' + encodeURIComponent(b.dataset.revoke), { method: 'DELETE' });
        if (res.ok) window.location.reload();
        else showTop('撤销邀请链接失败', false);
      });
    });
    const pruneBtn = document.getElementById('prune-invites-btn');
    if (pruneBtn) {
      pruneBtn.addEventListener('click', async () => {
        pruneBtn.disabled = true;
        pruneBtn.textContent = '清理中...';
        const res = await fetch('/api/admin/invites/inactive', { method: 'DELETE' });
        if (res.ok) window.location.reload();
        else {
          showTop('清空失效记录失败', false);
          pruneBtn.disabled = false;
          pruneBtn.textContent = '清空失效记录';
        }
      });
    }

    // =========================================================================
    // Dialog 1: Admin Self Pairing (one-click when sessionStorage has vaultKey)
    // =========================================================================
    const pairDialog = document.getElementById('pair-dialog');
    const pdForm = document.getElementById('pd-form');
    const pdLoading = document.getElementById('pd-loading');
    const pdResult = document.getElementById('pd-result');
    const pdMsg = document.getElementById('pd-msg');
    const pdPass = document.getElementById('pd-password');
    const pdSubmit = document.getElementById('pd-submit');
    let pdTimer = null;

    function resetPairDialog() {
      if (pdTimer) { clearInterval(pdTimer); pdTimer = null; }
      pdPass.value = '';
      pdMsg.className = 'msg';
      pdMsg.textContent = '';
      pdSubmit.disabled = false;
      pdSubmit.textContent = '生成 3 分钟配对码';
      document.getElementById('pd-qr').innerHTML = '';
      document.getElementById('pd-payload').textContent = '';
      document.getElementById('pd-ttl').textContent = '180';
      pdLoading.classList.add('hidden');
      pdForm.classList.remove('hidden');
      pdResult.classList.add('hidden');
    }
    pairDialog.addEventListener('close', resetPairDialog);

    function showPairResult(vaultKeyB64, pairData) {
      const encoded = window.EdgeSyncCrypto.encodePairingPayload({
        serverUrl: window.location.origin,
        pairingCode: pairData.pairingCode,
        username: ADMIN_USERNAME,
        vaultKey: vaultKeyB64,
        expiresAt: pairData.expiresAt,
      });
      const deepLink = window.EdgeSyncCrypto.buildPairingDeepLink(encoded);
      document.getElementById('pd-deeplink').href = deepLink;
      document.getElementById('pd-payload').textContent = encoded;
      document.getElementById('pd-qr').innerHTML = window.EdgeSyncCrypto.makeQrSvg(encoded, 200);
      pdPass.value = '';
      pdLoading.classList.add('hidden');
      pdForm.classList.add('hidden');
      pdResult.classList.remove('hidden');

      const copyBtn = document.getElementById('pd-copy');
      copyBtn.textContent = '复制配对码';
      copyBtn.onclick = async () => {
        await navigator.clipboard.writeText(encoded);
        copyBtn.textContent = '已复制';
      };
      const deadline = pairData.expiresAt;
      pdTimer = setInterval(() => {
        const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
        document.getElementById('pd-ttl').textContent = String(left);
        if (left <= 0 && pdTimer) { clearInterval(pdTimer); pdTimer = null; }
      }, 1000);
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
              pdMsg.textContent = '会话已失效，请输入主密码重新验证';
            } else {
              pdMsg.textContent = pairData.error?.message || '生成配对码失败，请重试';
            }
            pdMsg.className = 'msg show err';
          } catch (_) {
            pdMsg.textContent = '网络请求失败，请输入主密码重试';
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
      pdSubmit.textContent = '本地派生密钥中...';
      try {
        const saltRes = await fetch('/api/auth/salt?username=' + encodeURIComponent(ADMIN_USERNAME));
        const saltData = await saltRes.json();
        if (!saltRes.ok) {
          pdMsg.textContent = saltData.error?.message || '获取盐值失败';
          pdMsg.className = 'msg show err';
          pdSubmit.disabled = false;
          pdSubmit.textContent = '生成 3 分钟配对码';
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
          pdMsg.textContent = loginData.error?.message || '主密码错误';
          pdMsg.className = 'msg show err';
          pdSubmit.disabled = false;
          pdSubmit.textContent = '生成 3 分钟配对码';
          return;
        }
        const okKey = await window.EdgeSyncCrypto.verifyKeyCheck(derived.vaultKeyBytes, loginData.keyCheck);
        if (!okKey) {
          pdMsg.textContent = '主密码本地校验失败（keyCheck 不匹配）';
          pdMsg.className = 'msg show err';
          pdSubmit.disabled = false;
          pdSubmit.textContent = '生成 3 分钟配对码';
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
          pdMsg.textContent = pairData.error?.message || '生成配对码失败';
          pdMsg.className = 'msg show err';
          pdSubmit.disabled = false;
          pdSubmit.textContent = '生成 3 分钟配对码';
          return;
        }
        showPairResult(derived.vaultKeyB64, pairData);
      } catch (_) {
        pdMsg.textContent = '本地密钥派生或请求失败';
        pdMsg.className = 'msg show err';
        pdSubmit.disabled = false;
        pdSubmit.textContent = '生成 3 分钟配对码';
      }
    });

    // =========================================================================
    // Dialog 2: Account Configuration (Quota & Max File Size)
    // =========================================================================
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
      if (qVal * 1048576 < qdTargetUsedBytes) {
        qdWarn.classList.add('show');
      } else {
        qdWarn.classList.remove('show');
      }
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
        document.getElementById('quota-dialog-title').textContent = '账户配置 · ' + b.dataset.name;
        document.getElementById('qd-ref').textContent =
          '当前已用 ' + fmtBytes(qdTargetUsedBytes) + ' · 全服已用 ' + fmtBytes(TOTAL_USED_BYTES) + ' / 5.00 GB 参考上限';
        qdQuota.value = b.dataset.quota;
        qdMaxFile.value = b.dataset.maxfile;
        qdSubmit.textContent = '保存配置';
        refreshQuotaValidation();
        quotaDialog.showModal();
      });
    });

    qdForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!refreshQuotaValidation()) return;
      qdSubmit.disabled = true;
      qdSubmit.textContent = '保存中...';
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
          qdMsg.textContent = data.error?.message || '保存失败';
          qdMsg.className = 'msg show err';
          qdSubmit.disabled = false;
          qdSubmit.textContent = '保存配置';
          return;
        }
        quotaDialog.close();
        window.location.reload();
      } catch (_) {
        qdMsg.textContent = '网络请求失败';
        qdMsg.className = 'msg show err';
        qdSubmit.disabled = false;
        qdSubmit.textContent = '保存配置';
      }
    });

    // =========================================================================
    // Dialog 3: Reset Friend Slot (persistent result, manual Done)
    // =========================================================================
    const resetDialog = document.getElementById('reset-dialog');
    const rdConfirm = document.getElementById('rd-confirm');
    const rdResult = document.getElementById('rd-result');
    const rdMsg = document.getElementById('rd-msg');
    const rdSubmit = document.getElementById('rd-submit');
    let rdTargetUserId = '';
    let rdCompleted = false;

    resetDialog.addEventListener('close', () => {
      if (rdCompleted) {
        window.location.reload();
      }
    });

    document.querySelectorAll('[data-action="reset"]').forEach((b) => {
      b.addEventListener('click', () => {
        rdTargetUserId = b.dataset.id;
        rdCompleted = false;
        document.getElementById('rd-name').textContent = b.dataset.name;
        rdMsg.className = 'msg';
        rdSubmit.disabled = false;
        rdSubmit.textContent = '确认重置';
        rdConfirm.classList.remove('hidden');
        rdResult.classList.add('hidden');
        resetDialog.showModal();
      });
    });

    rdSubmit.addEventListener('click', async () => {
      rdMsg.className = 'msg';
      rdSubmit.disabled = true;
      rdSubmit.textContent = '重置中...';
      try {
        const res = await fetch('/api/admin/users/' + encodeURIComponent(rdTargetUserId) + '/reset', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{}',
        });
        const data = await res.json();
        if (!res.ok) {
          rdMsg.textContent = data.error?.message || '重置失败';
          rdMsg.className = 'msg show err';
          rdSubmit.disabled = false;
          rdSubmit.textContent = '确认重置';
          return;
        }
        rdCompleted = true;
        const resetUrl = data.inviteUrl || (window.location.origin + '/invite/' + (data.inviteCode || ''));
        document.getElementById('rd-summary').textContent =
          '已释放 ' + fmtBytes(data.freedBytes || 0) + ' · 吊销 ' + (data.revokedSessions || 0) + ' 个旧设备会话';
        document.getElementById('rd-link').textContent = resetUrl;
        rdConfirm.classList.add('hidden');
        rdResult.classList.remove('hidden');
        const copyBtn = document.getElementById('rd-copy');
        copyBtn.textContent = '复制重设链接';
        copyBtn.onclick = async () => {
          await navigator.clipboard.writeText(resetUrl);
          copyBtn.textContent = '已复制';
        };
      } catch (_) {
        rdMsg.textContent = '网络请求失败';
        rdMsg.className = 'msg show err';
        rdSubmit.disabled = false;
        rdSubmit.textContent = '确认重置';
      }
    });

    document.getElementById('rd-done').addEventListener('click', () => {
      resetDialog.close();
    });

    // =========================================================================
    // Dialog 4: Create New Invite
    // =========================================================================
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
      if (!Number.isFinite(days) || days < 1 || days > 365) err = '有效天数须在 1 至 365 天之间';
      else if (!Number.isFinite(uses) || uses < 1 || uses > 100) err = '可用人数须在 1 至 100 人之间';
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
      if (idCompleted) {
        window.location.reload();
      }
    });

    document.getElementById('open-invite-dialog').addEventListener('click', () => {
      idCompleted = false;
      idDays.value = '7';
      idUses.value = '5';
      idQuota.value = '1024';
      idMaxFile.value = '20';
      idSubmit.textContent = '生成邀请链接';
      idForm.classList.remove('hidden');
      idResult.classList.add('hidden');
      refreshInviteValidation();
      inviteDialog.showModal();
    });

    idForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!refreshInviteValidation()) return;
      idSubmit.disabled = true;
      idSubmit.textContent = '生成中...';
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
          idMsg.textContent = data.error?.message || '生成邀请链接失败';
          idMsg.className = 'msg show err';
          idSubmit.disabled = false;
          idSubmit.textContent = '生成邀请链接';
          return;
        }
        idCompleted = true;
        const inviteUrl = data.inviteUrl || (window.location.origin + '/invite/' + data.invite.code);
        document.getElementById('id-link').textContent = inviteUrl;
        idForm.classList.add('hidden');
        idResult.classList.remove('hidden');
        const copyBtn = document.getElementById('id-copy');
        copyBtn.textContent = '复制邀请链接';
        copyBtn.onclick = async () => {
          await navigator.clipboard.writeText(inviteUrl);
          copyBtn.textContent = '已复制';
        };
      } catch (_) {
        idMsg.textContent = '网络请求失败';
        idMsg.className = 'msg show err';
        idSubmit.disabled = false;
        idSubmit.textContent = '生成邀请链接';
      }
    });

    document.getElementById('id-done').addEventListener('click', () => {
      inviteDialog.close();
    });
  })();
  </script>`;
  return layout('Edge Sync 管理台', body, true);
}
