/**
 * Lightweight Online-Only PWA assets (zero external dependencies, pure Web Standard API).
 * - /manifest.webmanifest
 * - /icon.svg
 * - /icon-192.png, /icon-512.png, /apple-touch-icon.png (valid RGBA PNG via Web CompressionStream)
 * - /sw.js (strictly Network-Only: NEVER caches HTML or /api/*)
 */

export const PWA_ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="none">
  <rect width="512" height="512" rx="112" fill="#111827"/>
  <path d="M256 106L382 158V254C382 334 328 394 256 416C184 394 130 334 130 254V158L256 106Z" stroke="#374151" stroke-width="16" stroke-linejoin="round"/>
  <path d="M188 242A72 72 0 0 1 312 204" stroke="#F9FAFB" stroke-width="26" stroke-linecap="round"/>
  <path d="M312 164V208H268" stroke="#F9FAFB" stroke-width="26" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M324 270A72 72 0 0 1 200 308" stroke="#F9FAFB" stroke-width="26" stroke-linecap="round"/>
  <path d="M200 348V304H244" stroke="#F9FAFB" stroke-width="26" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

export const PWA_MANIFEST = {
  name: 'Edge Sync',
  short_name: 'Edge Sync',
  description: '零知识端到端加密 Obsidian 同步服务',
  start_url: '/',
  scope: '/',
  display: 'standalone',
  background_color: '#fafafa',
  theme_color: '#fafafa',
  icons: [
    {
      src: '/icon.svg',
      sizes: 'any',
      type: 'image/svg+xml',
      purpose: 'any',
    },
    {
      src: '/icon-192.png',
      sizes: '192x192',
      type: 'image/png',
      purpose: 'any maskable',
    },
    {
      src: '/icon-512.png',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'any maskable',
    },
  ],
} as const;

import { getTranslations, type ServerLocale } from './i18n';

function buildOfflineFallbackHtml(locale: ServerLocale): string {
  const t = getTranslations(locale);
  return `<!doctype html>
<html lang="${t.htmlLang}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>${t.offlineTitle}</title>
  <style>
    :root { --bg: #fafafa; --surface: #fff; --border: #e5e7eb; --text: #111827; --muted: #6b7280; --accent: #111827; --accent-fg: #fff; }
    @media (prefers-color-scheme: dark) { :root { --bg: #0c0d0f; --surface: #14161a; --border: #262932; --text: #f3f4f6; --muted: #9ca3af; --accent: #f3f4f6; --accent-fg: #111827; } }
    * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
    html { background: var(--bg); }
    body { margin: 0; min-height: 100dvh; display: flex; align-items: center; justify-content: center; padding: 24px; background: var(--bg); color: var(--text); font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; overscroll-behavior-x: none; }
    .card { width: min(380px, 100%); background: var(--surface); border: 1px solid var(--border); border-radius: 10px; padding: 24px; display: flex; flex-direction: column; gap: 12px; }
    h1 { margin: 0; font-size: 18px; }
    p { margin: 0; font-size: 13px; color: var(--muted); line-height: 1.5; }
    button { align-self: flex-start; margin-top: 4px; padding: 0 16px; height: 38px; border-radius: 7px; border: 1px solid var(--accent); background: var(--accent); color: var(--accent-fg); font-size: 13px; font-weight: 500; cursor: pointer; }
  </style>
</head>
<body>
  <main class="card">
    <h1>${t.offlineHeading}</h1>
    <p>${t.offlineSub}</p>
    <button type="button" onclick="window.location.reload()">${t.retry}</button>
  </main>
</body>
</html>`;
}

export function buildPwaSwJs(locale: ServerLocale = 'en'): string {
  const offlineHtml = buildOfflineFallbackHtml(locale);
  return `// Edge Sync Online-Only Service Worker (strictly Network-Only: zero HTML/API cache)
const OFFLINE_HTML = ${JSON.stringify(offlineHtml)};

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.mode !== 'navigate') {
    return;
  }
  var reqUrl;
  try {
    reqUrl = new URL(event.request.url);
  } catch (_) {
    return;
  }
  if ((reqUrl.protocol !== 'http:' && reqUrl.protocol !== 'https:') || reqUrl.origin !== self.location.origin) {
    return;
  }
  event.respondWith(
    fetch(event.request).catch(
      () =>
        new Response(OFFLINE_HTML, {
          status: 503,
          headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-store',
          },
        }),
    ),
  );
});
`;
}

export const PWA_SW_JS = buildPwaSwJs('zh-CN');

// ============================================================================
// Pure TypeScript Valid RGBA PNG Encoder (zero external / Node dependencies)
// ============================================================================

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function writeU32BE(buf: Uint8Array, offset: number, val: number): void {
  buf[offset] = (val >>> 24) & 0xff;
  buf[offset + 1] = (val >>> 16) & 0xff;
  buf[offset + 2] = (val >>> 8) & 0xff;
  buf[offset + 3] = val & 0xff;
}

function makePngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  writeU32BE(out, 0, data.length);
  out[4] = type.charCodeAt(0);
  out[5] = type.charCodeAt(1);
  out[6] = type.charCodeAt(2);
  out[7] = type.charCodeAt(3);
  out.set(data, 8);
  const crcInput = out.subarray(4, 8 + data.length);
  writeU32BE(out, 8 + data.length, crc32(crcInput));
  return out;
}

function adler32(bytes: Uint8Array): number {
  let a = 1;
  let b = 0;
  const MOD = 65521;
  for (let i = 0; i < bytes.length; i++) {
    a = (a + bytes[i]) % MOD;
    b = (b + a) % MOD;
  }
  return ((b << 16) | a) >>> 0;
}

function zlibStoreFallback(raw: Uint8Array): Uint8Array {
  const maxBlock = 65535;
  const blocks = Math.max(1, Math.ceil(raw.length / maxBlock));
  const out = new Uint8Array(2 + raw.length + blocks * 5 + 4);
  out[0] = 0x78;
  out[1] = 0x01;
  let pos = 2;
  for (let offset = 0; offset < raw.length || offset === 0; offset += maxBlock) {
    const len = Math.min(maxBlock, raw.length - offset);
    const isFinal = offset + len >= raw.length ? 1 : 0;
    out[pos++] = isFinal;
    out[pos++] = len & 0xff;
    out[pos++] = (len >>> 8) & 0xff;
    const nlen = (~len) & 0xffff;
    out[pos++] = nlen & 0xff;
    out[pos++] = (nlen >>> 8) & 0xff;
    out.set(raw.subarray(offset, offset + len), pos);
    pos += len;
    if (raw.length === 0) break;
  }
  writeU32BE(out, pos, adler32(raw));
  return out;
}

async function zlibCompress(raw: Uint8Array): Promise<Uint8Array> {
  if (typeof CompressionStream === 'function') {
    const cs = new CompressionStream('deflate');
    const writer = cs.writable.getWriter();
    const copy = new Uint8Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer);
    await writer.write(copy);
    await writer.close();
    const buf = await new Response(cs.readable).arrayBuffer();
    return new Uint8Array(buf);
  }
  return zlibStoreFallback(raw);
}

/**
 * Renders a crisp, anti-aliased minimal sync-ring + dark rounded square icon
 * matching /icon.svg into a valid RGBA PNG byte stream.
 */
function rasterizeIconScanlines(size: number): Uint8Array {
  const rowBytes = 1 + size * 4;
  const raw = new Uint8Array(rowBytes * size);

  const cx = (size - 1) / 2;
  const cy = (size - 1) / 2;
  const outerR = size * 0.34;
  const ringMidR = size * 0.21;
  const ringHalfW = size * 0.045;
  const shieldRingR = size * 0.33;
  const shieldHalfW = size * 0.018;
  const cornerR = size * 0.21875; // 112 / 512

  const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

  for (let y = 0; y < size; y++) {
    const rowStart = y * rowBytes;
    raw[rowStart] = 0; // PNG filter type 0 (None)
    const dy = y - cy;
    const ay = Math.abs(dy);

    for (let x = 0; x < size; x++) {
      const dx = x - cx;
      const ax = Math.abs(dx);
      const px = rowStart + 1 + x * 4;

      // Signed distance to rounded square background
      const qx = ax - (cx - cornerR);
      const qy = ay - (cy - cornerR);
      const distCorner =
        Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - cornerR;
      const bgAlpha = clamp01(0.5 - distCorner);

      if (bgAlpha <= 0) {
        raw[px] = 0;
        raw[px + 1] = 0;
        raw[px + 2] = 0;
        raw[px + 3] = 0;
        continue;
      }

      // Base background: #111827 (17, 24, 39)
      let r = 17;
      let g = 24;
      let b = 39;

      const dist = Math.hypot(dx, dy);

      // Subtle outer ring (#374151 -> 55, 65, 81)
      if (dist <= outerR + 3) {
        const dOuter = Math.abs(dist - shieldRingR) - shieldHalfW;
        const outerCov = clamp01(0.5 - dOuter);
        if (outerCov > 0) {
          r = Math.round(r * (1 - outerCov) + 55 * outerCov);
          g = Math.round(g * (1 - outerCov) + 65 * outerCov);
          b = Math.round(b * (1 - outerCov) + 81 * outerCov);
        }
      }

      // Twin sync arcs in crisp white (#F9FAFB -> 249, 250, 251)
      const angle = Math.atan2(dy, dx); // -PI..PI
      // Two gaps at ~0 rad and ~PI rad create a clear dual-arc sync emblem
      const inGap =
        Math.abs(angle) < 0.32 || Math.abs(Math.abs(angle) - Math.PI) < 0.32;
      let fgCov = 0;
      if (!inGap) {
        const dRing = Math.abs(dist - ringMidR) - ringHalfW;
        fgCov = clamp01(0.5 - dRing);
      }

      // Small crisp chevron arrowheads on the two arc tips
      const tipDist1 = Math.hypot(dx - ringMidR * Math.cos(-0.34), dy - ringMidR * Math.sin(-0.34));
      const tipDist2 = Math.hypot(dx - ringMidR * Math.cos(Math.PI - 0.34), dy - ringMidR * Math.sin(Math.PI - 0.34));
      const tipR = size * 0.055;
      const tipCov = Math.max(clamp01(0.5 - (tipDist1 - tipR)), clamp01(0.5 - (tipDist2 - tipR)));
      const cov = Math.max(fgCov, tipCov);

      if (cov > 0) {
        r = Math.round(r * (1 - cov) + 249 * cov);
        g = Math.round(g * (1 - cov) + 250 * cov);
        b = Math.round(b * (1 - cov) + 251 * cov);
      }

      raw[px] = r;
      raw[px + 1] = g;
      raw[px + 2] = b;
      raw[px + 3] = Math.round(bgAlpha * 255);
    }
  }

  return raw;
}

const pngCache = new Map<number, Uint8Array>();

export async function generatePwaIconPng(size: number): Promise<Uint8Array> {
  const cached = pngCache.get(size);
  if (cached) return cached;

  const signature = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = new Uint8Array(13);
  writeU32BE(ihdr, 0, size);
  writeU32BE(ihdr, 4, size);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0; // deflate
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // no interlace

  const scanlines = rasterizeIconScanlines(size);
  const compressed = await zlibCompress(scanlines);

  const ihdrChunk = makePngChunk('IHDR', ihdr);
  const idatChunk = makePngChunk('IDAT', compressed);
  const iendChunk = makePngChunk('IEND', new Uint8Array(0));

  const out = new Uint8Array(
    signature.length + ihdrChunk.length + idatChunk.length + iendChunk.length,
  );
  let offset = 0;
  out.set(signature, offset);
  offset += signature.length;
  out.set(ihdrChunk, offset);
  offset += ihdrChunk.length;
  out.set(idatChunk, offset);
  offset += idatChunk.length;
  out.set(iendChunk, offset);

  pngCache.set(size, out);
  return out;
}

export function pwaManifestResponse(): Response {
  return new Response(JSON.stringify(PWA_MANIFEST, null, 2), {
    status: 200,
    headers: {
      'Content-Type': 'application/manifest+json; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}

export function pwaIconSvgResponse(): Response {
  return new Response(PWA_ICON_SVG, {
    status: 200,
    headers: {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=86400',
    },
  });
}

export async function pwaIconPngResponse(size: number): Promise<Response> {
  const bytes = await generatePwaIconPng(size);
  const body = new Uint8Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': 'image/png',
      'Content-Length': String(body.byteLength),
      'Cache-Control': 'public, max-age=86400',
    },
  });
}

export function pwaSwResponse(locale: ServerLocale = 'en'): Response {
  return new Response(buildPwaSwJs(locale), {
    status: 200,
    headers: {
      'Content-Type': 'application/javascript; charset=utf-8',
      'Cache-Control': 'no-cache',
      'Service-Worker-Allowed': '/',
    },
  });
}
