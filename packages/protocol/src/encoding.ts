/**
 * Pure Web Standard binary encoding utilities (Base64URL, Base32, Hex, UTF-8).
 * Zero Node.js Buffer dependency; safe for Workers, Desktop, iOS & Android WebView.
 */

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder('utf-8', { fatal: true });

const BASE64URL_ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

const BASE64URL_DECODE_TABLE = new Int16Array(128).fill(-1);
for (let i = 0; i < BASE64URL_ALPHABET.length; i++) {
  BASE64URL_DECODE_TABLE[BASE64URL_ALPHABET.charCodeAt(i)] = i;
}
// Also accept standard base64 '+' and '/' gracefully if encountered
BASE64URL_DECODE_TABLE['+'.charCodeAt(0)] = 62;
BASE64URL_DECODE_TABLE['/'.charCodeAt(0)] = 63;

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const BASE32_DECODE_TABLE = new Int16Array(128).fill(-1);
for (let i = 0; i < BASE32_ALPHABET.length; i++) {
  BASE32_DECODE_TABLE[BASE32_ALPHABET.charCodeAt(i)] = i;
}

const HEX_CHARS = '0123456789abcdef';

/**
 * Ensures a Uint8Array is backed by a plain ArrayBuffer (compatible with strict TS 5.8 WebCrypto BufferSource).
 */
export function toBufferSource(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  if (bytes.buffer instanceof ArrayBuffer) {
    return bytes as Uint8Array<ArrayBuffer>;
  }
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy;
}

export function utf8ToBytes(value: string): Uint8Array<ArrayBuffer> {
  const encoded = textEncoder.encode(value);
  return toBufferSource(encoded);
}

export function bytesToUtf8(bytes: Uint8Array): string {
  return textDecoder.decode(bytes);
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  const len = bytes.length;
  let out = '';
  let i = 0;

  for (; i + 2 < len; i += 3) {
    const triplet = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
    out +=
      BASE64URL_ALPHABET[(triplet >>> 18) & 0x3f] +
      BASE64URL_ALPHABET[(triplet >>> 12) & 0x3f] +
      BASE64URL_ALPHABET[(triplet >>> 6) & 0x3f] +
      BASE64URL_ALPHABET[triplet & 0x3f];
  }

  const remaining = len - i;
  if (remaining === 1) {
    const v = bytes[i];
    out +=
      BASE64URL_ALPHABET[(v >>> 2) & 0x3f] +
      BASE64URL_ALPHABET[(v << 4) & 0x3f];
  } else if (remaining === 2) {
    const v = (bytes[i] << 8) | bytes[i + 1];
    out +=
      BASE64URL_ALPHABET[(v >>> 10) & 0x3f] +
      BASE64URL_ALPHABET[(v >>> 4) & 0x3f] +
      BASE64URL_ALPHABET[(v << 2) & 0x3f];
  }

  return out;
}

export function base64UrlToBytes(input: string): Uint8Array<ArrayBuffer> {
  const cleaned = input.trim().replace(/=+$/, '');
  if (cleaned.length === 0) {
    return new Uint8Array(0);
  }
  if (cleaned.length % 4 === 1) {
    throw new Error('Invalid base64url length');
  }

  const outLen = Math.floor((cleaned.length * 3) / 4);
  const out = new Uint8Array(outLen);
  let outIdx = 0;

  let buffer = 0;
  let bits = 0;

  for (let i = 0; i < cleaned.length; i++) {
    const code = cleaned.charCodeAt(i);
    if (code >= 128) {
      throw new Error('Invalid base64url character');
    }
    const val = BASE64URL_DECODE_TABLE[code];
    if (val === -1) {
      throw new Error(`Invalid base64url character at index ${i}`);
    }
    buffer = (buffer << 6) | val;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[outIdx++] = (buffer >>> bits) & 0xff;
    }
  }

  return out;
}

export function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    out += HEX_CHARS[(b >>> 4) & 0x0f] + HEX_CHARS[b & 0x0f];
  }
  return out;
}

export function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const trimmed = hex.trim();
  if (trimmed.length % 2 !== 0) {
    throw new Error('Invalid hex string length');
  }
  const out = new Uint8Array(trimmed.length / 2);
  for (let i = 0; i < out.length; i++) {
    const hi = parseHexNibble(trimmed.charCodeAt(i * 2));
    const lo = parseHexNibble(trimmed.charCodeAt(i * 2 + 1));
    if (hi === -1 || lo === -1) {
      throw new Error(`Invalid hex character at index ${i * 2}`);
    }
    out[i] = (hi << 4) | lo;
  }
  return out;
}

function parseHexNibble(code: number): number {
  if (code >= 48 && code <= 57) return code - 48; // 0-9
  if (code >= 65 && code <= 70) return code - 55; // A-F
  if (code >= 97 && code <= 102) return code - 87; // a-f
  return -1;
}

/**
 * RFC 4648 Base32 encoding (uppercase, no padding).
 */
export function bytesToBase32(bytes: Uint8Array): string {
  if (bytes.length === 0) return '';
  let out = '';
  let buffer = 0;
  let bits = 0;

  for (let i = 0; i < bytes.length; i++) {
    buffer = (buffer << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      out += BASE32_ALPHABET[(buffer >>> bits) & 0x1f];
    }
  }

  if (bits > 0) {
    out += BASE32_ALPHABET[(buffer << (5 - bits)) & 0x1f];
  }

  return out;
}

/**
 * RFC 4648 Base32 decoding. Ignores whitespace, hyphens, and optional '=' padding.
 */
export function base32ToBytes(input: string): Uint8Array<ArrayBuffer> {
  const cleaned = input.replace(/[\s-]/g, '').toUpperCase().replace(/=+$/, '');
  if (cleaned.length === 0) {
    return new Uint8Array(0);
  }

  const out = new Uint8Array(Math.floor((cleaned.length * 5) / 8));
  let outIdx = 0;
  let buffer = 0;
  let bits = 0;

  for (let i = 0; i < cleaned.length; i++) {
    const code = cleaned.charCodeAt(i);
    if (code >= 128) {
      throw new Error('Invalid Base32 character');
    }
    const val = BASE32_DECODE_TABLE[code];
    if (val === -1) {
      throw new Error(`Invalid Base32 character '${cleaned[i]}'`);
    }
    buffer = (buffer << 5) | val;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      out[outIdx++] = (buffer >>> bits) & 0xff;
    }
  }

  // Non-zero trailing bits indicate corrupted input
  if (bits > 0 && (buffer & ((1 << bits) - 1)) !== 0) {
    throw new Error('Invalid Base32 trailing bits');
  }

  return out;
}

export function concatBytes(...arrays: Uint8Array[]): Uint8Array<ArrayBuffer> {
  let total = 0;
  for (const arr of arrays) {
    total += arr.byteLength;
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const arr of arrays) {
    out.set(arr, offset);
    offset += arr.byteLength;
  }
  return out;
}

/**
 * Constant-time byte array comparison.
 */
export function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.byteLength !== b.byteLength) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.byteLength; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}
