import {
  base64UrlToBytes,
  bytesToBase64Url,
  constantTimeEqual,
  hashAuthSecret,
  normalizeUsername,
  randomBytes,
  sha256Hex,
  toBufferSource,
  utf8ToBytes,
  verifyAuthSecretHash,
} from '@edge-sync/protocol';

export {
  base64UrlToBytes,
  bytesToBase64Url,
  constantTimeEqual,
  hashAuthSecret,
  normalizeUsername,
  randomBytes,
  sha256Hex,
  verifyAuthSecretHash,
};

/** Cloudflare Workers caps PBKDF2 at 100,000 iterations in subtle.deriveBits. */
export const WORKER_PBKDF2_ITERATIONS = 100_000;

export function randomBase64Url(byteLength = 24): string {
  return bytesToBase64Url(randomBytes(byteLength));
}

export function randomShortCode(length = 8): string {
  // Unambiguous uppercase alphanumeric characters (excludes 0/O, 1/I/L)
  const alphabet = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  const bytes = randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

export function randomId(prefix = ''): string {
  const id = randomBase64Url(12);
  return prefix ? `${prefix}_${id}` : id;
}

export async function hashSessionToken(token: string): Promise<string> {
  return sha256Hex(utf8ToBytes(`edge-sync:session:${token}`));
}

/**
 * Fallback PBKDF2-SHA256 hashing if an admin bootstraps with a raw password
 * instead of a client-derived authSecret.
 */
export async function hashPasswordPBKDF2(password: string, saltBase64Url: string): Promise<string> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    utf8ToBytes(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const saltBytes = base64UrlToBytes(saltBase64Url);
  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: toBufferSource(saltBytes),
      iterations: WORKER_PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256,
  );
  return bytesToBase64Url(new Uint8Array(derived));
}

export async function verifyPasswordPBKDF2(
  password: string,
  saltBase64Url: string,
  expectedHash: string,
): Promise<boolean> {
  const actual = await hashPasswordPBKDF2(password, saltBase64Url);
  return constantTimeEqual(utf8ToBytes(actual), utf8ToBytes(expectedHash));
}

export function tryNormalizeUsername(username: string): string | null {
  try {
    return normalizeUsername(username);
  } catch {
    return null;
  }
}
