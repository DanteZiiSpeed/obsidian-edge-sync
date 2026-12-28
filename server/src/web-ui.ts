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
  --ok: #15803d;
  --ok-bg: #f0fdf4;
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
.wrap { max-width: 460px; margin: 56px auto; padding: 0 16px; }
.wrap-wide { max-width: 920px; margin: 36px auto; padding: 0 20px 64px; }
.card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 24px;
}
.stack { display: flex; flex-direction: column; gap: 16px; }
.row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.row-between { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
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
  padding: 9px 14px;
  border-radius: 7px;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text);
  font-size: 13px;
  font-weight: 500;
  text-decoration: none;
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
button:disabled { opacity: 0.5; cursor: not-allowed; }
.tabs { display: flex; border-bottom: 1px solid var(--border); gap: 18px; margin-bottom: 16px; }
.tab {
  background: none;
  border: none;
  border-bottom: 2px solid transparent;
  border-radius: 0;
  padding: 8px 0;
  color: var(--muted);
  cursor: pointer;
}
.tab.active { color: var(--text); border-bottom-color: var(--text); }
.msg {
  padding: 10px 12px;
  border-radius: 7px;
  font-size: 13px;
  display: none;
}
.msg.show { display: block; }
.msg.err { background: var(--danger-bg); color: var(--danger); border: 1px solid var(--danger); }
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
.stats-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 12px;
}
.stat-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 14px 16px;
}
.stat-label { font-size: 12px; color: var(--muted); }
.stat-val { font-size: 18px; font-weight: 600; margin-top: 4px; font-variant-numeric: tabular-nums; }
table { width: 100%; border-collapse: collapse; font-size: 13px; }
th, td {
  text-align: left;
  padding: 10px 8px;
  border-bottom: 1px solid var(--border);
  vertical-align: middle;
}
th { color: var(--muted); font-weight: 500; font-size: 12px; }
.badge {
  display: inline-block;
  padding: 2px 7px;
  border-radius: 999px;
  font-size: 11px;
  border: 1px solid var(--border);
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
.hidden { display: none !important; }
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

function layout(title: string, body: string, wide = false): string {
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)}</title>
  <style>${BASE_STYLES}</style>
</head>
<body>
  <main class="${wide ? 'wrap-wide' : 'wrap'}">
    ${body}
  </main>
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

export function renderPortalPage(defaultTab: 'user' | 'admin' = 'user'): string {
  const body = `
  <section class="card stack">
    <div>
      <h1>Edge Sync</h1>
      <p class="sub">端到端加密同步服务。主密码仅在本地派生密钥，绝不发送给服务端。</p>
    </div>
    <div class="tabs">
      <button type="button" class="tab ${defaultTab === 'user' ? 'active' : ''}" data-tab="user">设备配对</button>
      <button type="button" class="tab ${defaultTab === 'admin' ? 'active' : ''}" data-tab="admin">管理员登录</button>
    </div>
    <div id="msg" class="msg"></div>

    <form id="user-form" class="stack ${defaultTab === 'user' ? '' : 'hidden'}">
      <label>
        用户名
        <input id="u-username" autocomplete="username" required />
      </label>
      <label>
        主密码
        <input id="u-password" type="password" autocomplete="current-password" required />
      </label>
      <button type="submit" id="u-btn" class="primary">验证并生成 3 分钟配对码</button>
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

    <form id="admin-form" class="stack ${defaultTab === 'admin' ? '' : 'hidden'}">
      <label>
        管理员用户名
        <input id="a-username" autocomplete="username" required />
      </label>
      <label>
        管理员密码
        <input id="a-password" type="password" autocomplete="current-password" required />
      </label>
      <button type="submit" id="a-btn" class="primary">登录管理台</button>
    </form>
  </section>
  ${CLIENT_CRYPTO_AND_QR_SCRIPT}
  <script>
  (function() {
    const tabs = document.querySelectorAll('.tab');
    const userForm = document.getElementById('user-form');
    const adminForm = document.getElementById('admin-form');
    const pairResult = document.getElementById('pair-result');
    const msg = document.getElementById('msg');
    function showErr(t) { msg.textContent = t; msg.className = 'msg show err'; }
    function clearMsg() { msg.className = 'msg'; }
    function fmtBytes(b) {
      if (b >= 1073741824) return (b / 1073741824).toFixed(2) + ' GB';
      if (b >= 1048576) return (b / 1048576).toFixed(1) + ' MB';
      if (b >= 1024) return (b / 1024).toFixed(1) + ' KB';
      return b + ' B';
    }
    tabs.forEach((t) => t.addEventListener('click', () => {
      clearMsg();
      tabs.forEach((x) => x.classList.remove('active'));
      t.classList.add('active');
      const isUser = t.dataset.tab === 'user';
      userForm.classList.toggle('hidden', !isUser);
      adminForm.classList.toggle('hidden', isUser);
      pairResult.classList.add('hidden');
    }));

    adminForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearMsg();
      const btn = document.getElementById('a-btn');
      btn.disabled = true;
      btn.textContent = '验证中...';
      try {
        const username = document.getElementById('a-username').value.trim().toLowerCase();
        const password = document.getElementById('a-password').value;
        const saltRes = await fetch('/api/auth/salt?username=' + encodeURIComponent(username));
        const saltData = await saltRes.json();
        if (!saltRes.ok) { showErr(saltData.error?.message || '管理员不存在'); btn.disabled = false; btn.textContent = '登录管理台'; return; }

        const derived = await window.EdgeSyncCrypto.deriveMasterKeys(username, password, saltData.salt);
        const loginRes = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, authSecret: derived.authSecret, deviceName: 'Admin Web' }),
        });
        const loginData = await loginRes.json();
        if (!loginRes.ok) { showErr(loginData.error?.message || '用户名或密码错误'); btn.disabled = false; btn.textContent = '登录管理台'; return; }
        if (loginData.user?.role !== 'admin') { showErr('该账号没有管理员权限'); btn.disabled = false; btn.textContent = '登录管理台'; return; }
        window.location.href = '/admin';
      } catch (_) {
        showErr('登录失败');
        btn.disabled = false;
        btn.textContent = '登录管理台';
      }
    });

    let timer = null;
    userForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearMsg();
      const btn = document.getElementById('u-btn');
      btn.disabled = true;
      btn.textContent = '本地派生密钥中...';
      try {
        const username = document.getElementById('u-username').value.trim().toLowerCase();
        const password = document.getElementById('u-password').value;
        const saltRes = await fetch('/api/auth/salt?username=' + encodeURIComponent(username));
        const saltData = await saltRes.json();
        if (!saltRes.ok) { showErr(saltData.error?.message || '用户不存在'); btn.disabled = false; btn.textContent = '验证并生成 3 分钟配对码'; return; }

        const derived = await window.EdgeSyncCrypto.deriveMasterKeys(username, password, saltData.salt);
        const loginRes = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, authSecret: derived.authSecret, deviceName: 'Web Portal' }),
        });
        const loginData = await loginRes.json();
        if (!loginRes.ok) { showErr(loginData.error?.message || '用户名或主密码错误'); btn.disabled = false; btn.textContent = '验证并生成 3 分钟配对码'; return; }

        const okKey = await window.EdgeSyncCrypto.verifyKeyCheck(derived.vaultKeyBytes, loginData.keyCheck);
        if (!okKey) { showErr('主密码本地校验失败（keyCheck 不匹配）'); btn.disabled = false; btn.textContent = '验证并生成 3 分钟配对码'; return; }

        const pairRes = await fetch('/api/pairing/create', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + loginData.token },
          body: JSON.stringify({ deviceName: 'Web Portal' }),
        });
        const pairData = await pairRes.json();
        if (!pairRes.ok) { showErr(pairData.error?.message || '生成配对码失败'); btn.disabled = false; btn.textContent = '验证并生成 3 分钟配对码'; return; }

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
        userForm.classList.add('hidden');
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
        btn.textContent = '验证并生成 3 分钟配对码';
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
  const activeInvites = params.invites.filter(
    (inv) => !inv.revoked && inv.expiresAt > Date.now() && inv.usedCount < inv.maxUses,
  ).length;

  const userRows =
    params.users.length === 0
      ? `<tr><td colspan="6" class="sub">暂无用户，请先生成邀请链接。</td></tr>`
      : params.users
          .map((u) => {
            const pct = u.quotaBytes > 0 ? Math.min(100, Math.round((u.usedBytes / u.quotaBytes) * 100)) : 0;
            const lastActive = new Date(u.lastActiveAt).toISOString().slice(0, 16).replace('T', ' ');
            return `<tr>
              <td><strong>${escapeHtml(u.username)}</strong>${u.role === 'admin' ? ' <span class="badge">管理员</span>' : ''}</td>
              <td class="num">
                <div>${escapeHtml(formatBytes(u.usedBytes))} / ${escapeHtml(formatBytes(u.quotaBytes))}</div>
                <div class="bar"><div class="bar-fill" style="width:${pct}%"></div></div>
              </td>
              <td class="num">${escapeHtml(formatBytes(u.maxFileBytes))}</td>
              <td class="num">${escapeHtml(lastActive)}</td>
              <td><span class="badge ${u.status === 'active' ? 'ok' : 'muted'}">${u.status === 'active' ? '正常' : '待重设'}</span></td>
              <td>
                <div class="row">
                  <button type="button" data-action="quota" data-id="${escapeHtml(u.userId)}" data-quota="${Math.round(u.quotaBytes / 1048576)}" data-maxfile="${Math.round(u.maxFileBytes / 1048576)}">调配额</button>
                  <button type="button" class="danger" data-action="reset" data-id="${escapeHtml(u.userId)}" data-name="${escapeHtml(u.username)}">重置槽位</button>
                </div>
              </td>
            </tr>`;
          })
          .join('');

  const inviteRows =
    params.invites.length === 0
      ? `<tr><td colspan="5" class="sub">暂无邀请链接。</td></tr>`
      : params.invites
          .map((inv) => {
            const expired = inv.expiresAt < Date.now();
            const exhausted = inv.usedCount >= inv.maxUses;
            const active = !inv.revoked && !expired && !exhausted;
            const inviteUrl = `${params.origin}/invite/${inv.code}`;
            const expStr = new Date(inv.expiresAt).toISOString().slice(0, 10);
            const stateText = inv.revoked
              ? '已撤销'
              : expired
                ? '已过期'
                : exhausted
                  ? '已用完'
                  : inv.note
                    ? inv.note
                    : '有效';
            return `<tr>
              <td class="mono">${escapeHtml(inv.code)}</td>
              <td class="num">${inv.usedCount} / ${inv.maxUses}</td>
              <td class="num">${escapeHtml(formatBytes(inv.quotaBytes))}</td>
              <td class="num">${escapeHtml(expStr)}</td>
              <td>
                <div class="row">
                  <span class="badge ${active ? 'ok' : 'muted'}">${escapeHtml(stateText)}</span>
                  ${active ? `<button type="button" data-copy="${escapeHtml(inviteUrl)}">复制链接</button><button type="button" class="danger" data-revoke="${escapeHtml(inv.code)}">撤销</button>` : ''}
                </div>
              </td>
            </tr>`;
          })
          .join('');

  const body = `
  <div class="stack" style="gap:20px">
    <header class="row-between">
      <div>
        <h1>Edge Sync 管理台</h1>
        <p class="sub">管理员：${escapeHtml(params.adminUsername)} · 零知识架构，服务端仅见配额与活跃时间，无法查看任何笔记文件名或内容。</p>
      </div>
      <div class="row">
        <a class="btn" href="/">配对入口</a>
        <button type="button" id="logout-btn">退出登录</button>
      </div>
    </header>

    <div id="msg" class="msg"></div>

    <section class="stats-grid">
      <div class="stat-card">
        <div class="stat-label">用户数</div>
        <div class="stat-val">${params.users.length}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">总空间用量 / 免费参考上限</div>
        <div class="stat-val">${escapeHtml(formatBytes(params.totalUsedBytes))} / 5.00 GB</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">有效邀请链接</div>
        <div class="stat-val">${activeInvites}</div>
      </div>
    </section>

    <section class="card stack">
      <h2>生成邀请链接</h2>
      <form id="invite-form" class="row">
        <label style="flex:1;min-width:110px">有效天数<input id="inv-days" type="number" min="1" max="365" value="7" class="num" /></label>
        <label style="flex:1;min-width:110px">可用人数<input id="inv-uses" type="number" min="1" max="100" value="5" class="num" /></label>
        <label style="flex:1;min-width:130px">单人配额 (MB)<input id="inv-quota" type="number" min="1" max="5120" value="1024" class="num" /></label>
        <label style="flex:1;min-width:130px">单文件上限 (MB)<input id="inv-maxfile" type="number" min="1" max="100" value="20" class="num" /></label>
        <button type="submit" class="primary" style="align-self:flex-end">生成邀请链接</button>
      </form>
      <div style="overflow-x:auto">
        <table>
          <thead><tr><th>邀请码</th><th>已用 / 上限</th><th>单人配额</th><th>到期日</th><th>状态 / 操作</th></tr></thead>
          <tbody>${inviteRows}</tbody>
        </table>
      </div>
    </section>

    <section class="card stack">
      <h2>用户空间与槽位管理</h2>
      <div style="overflow-x:auto">
        <table>
          <thead><tr><th>用户名</th><th>空间用量 / 配额</th><th>单文件上限</th><th>最近活跃 (UTC)</th><th>状态</th><th>操作</th></tr></thead>
          <tbody>${userRows}</tbody>
        </table>
      </div>
    </section>
  </div>
  <script>
  (function() {
    const msg = document.getElementById('msg');
    function show(text, ok) { msg.textContent = text; msg.className = 'msg show ' + (ok ? 'ok' : 'err'); }

    document.getElementById('logout-btn').addEventListener('click', async () => {
      await fetch('/api/auth/logout', { method: 'POST' });
      window.location.href = '/?tab=admin';
    });

    document.getElementById('invite-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const expiresInDays = Number(document.getElementById('inv-days').value || 7);
      const maxUses = Number(document.getElementById('inv-uses').value || 5);
      const quotaBytes = Number(document.getElementById('inv-quota').value || 1024) * 1048576;
      const maxFileBytes = Number(document.getElementById('inv-maxfile').value || 20) * 1048576;
      const res = await fetch('/api/admin/invites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ expiresInDays, maxUses, quotaBytes, maxFileBytes }),
      });
      const data = await res.json();
      if (!res.ok) return show(data.error?.message || '生成失败', false);
      window.location.reload();
    });

    document.querySelectorAll('[data-copy]').forEach((b) => {
      b.addEventListener('click', async () => {
        await navigator.clipboard.writeText(b.dataset.copy);
        b.textContent = '已复制';
      });
    });

    document.querySelectorAll('[data-revoke]').forEach((b) => {
      b.addEventListener('click', async () => {
        const res = await fetch('/api/admin/invites/' + encodeURIComponent(b.dataset.revoke), { method: 'DELETE' });
        if (res.ok) window.location.reload();
      });
    });

    document.querySelectorAll('[data-action="quota"]').forEach((b) => {
      b.addEventListener('click', async () => {
        const q = prompt('新的个人空间配额（MB）：', b.dataset.quota);
        if (q === null) return;
        const mf = prompt('新的单文件上限（MB）：', b.dataset.maxfile);
        if (mf === null) return;
        const res = await fetch('/api/admin/users/' + encodeURIComponent(b.dataset.id) + '/quota', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            quotaBytes: Math.max(1, Number(q)) * 1048576,
            maxFileBytes: Math.max(1, Number(mf)) * 1048576,
          }),
        });
        const data = await res.json();
        if (!res.ok) return show(data.error?.message || '调整失败', false);
        window.location.reload();
      });
    });

    document.querySelectorAll('[data-action="reset"]').forEach((b) => {
      b.addEventListener('click', async () => {
        if (!confirm('确认重置用户 ' + b.dataset.name + ' 的云端加密库？将清空其云端数据、吊销旧设备令牌，并生成新的重设链接（不删其本地笔记）。')) return;
        const res = await fetch('/api/admin/users/' + encodeURIComponent(b.dataset.id) + '/reset', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
        const data = await res.json();
        if (!res.ok) return show(data.error?.message || '重置失败', false);
        show('已清空云端槽位并吊销旧会话。重设邀请链接：' + (data.inviteUrl || ''), true);
        setTimeout(() => window.location.reload(), 2500);
      });
    });
  })();
  </script>`;
  return layout('Edge Sync 管理台', body, true);
}
