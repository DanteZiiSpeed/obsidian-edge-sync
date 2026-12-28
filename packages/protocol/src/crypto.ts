/**
 * Zero-knowledge Bitwarden-style single-master-password key derivation,
 * Recovery Key generation & wrapping, keyCheck verification, and Web Crypto primitives.
 *
 * Strictly Web Standard (`crypto.subtle`, `crypto.getRandomValues`) — zero Node.js dependencies.
 */

import {
  AES_GCM_IV_BYTES,
  ENVELOPE_VERSION,
  HKDF_INFO_AUTH,
  HKDF_INFO_VAULT,
  KEY_BYTES,
  KEY_CHECK_AAD,
  KEY_CHECK_PLAINTEXT,
  PBKDF2_ITERATIONS,
  RECOVERY_KEY_BYTES,
  SALT_BYTES,
  WRAP_VAULT_KEY_AAD,
} from './constants.js';
import {
  base32ToBytes,
  base64UrlToBytes,
  bytesToBase32,
  bytesToBase64Url,
  bytesToHex,
  bytesToUtf8,
  constantTimeEqual,
  toBufferSource,
  utf8ToBytes,
} from './encoding.js';

function getSubtle(): SubtleCrypto {
  if (typeof globalThis.crypto === 'undefined' || !globalThis.crypto.subtle) {
    throw new Error('Web Crypto API (crypto.subtle) is not available in this environment');
  }
  return globalThis.crypto.subtle;
}

export function randomBytes(length: number): Uint8Array<ArrayBuffer> {
  if (typeof globalThis.crypto === 'undefined' || !globalThis.crypto.getRandomValues) {
    throw new Error('Web Crypto API (crypto.getRandomValues) is not available');
  }
  const bytes = new Uint8Array(length);
  globalThis.crypto.getRandomValues(bytes);
  return bytes;
}

/**
 * Normalizes a username for deterministic key derivation and server lookup.
 */
export function normalizeUsername(username: string): string {
  const normalized = username.trim().toLowerCase();
  if (!normalized) {
    throw new Error('Username cannot be empty');
  }
  return normalized;
}

/**
 * Generates a per-user cryptographically random salt (default 16 bytes) encoded as base64url.
 */
export function generateSalt(byteLength: number = SALT_BYTES): string {
  if (byteLength < 16) {
    throw new Error('Salt length must be at least 16 bytes');
  }
  return bytesToBase64Url(randomBytes(byteLength));
}

export async function sha256Bytes(data: Uint8Array): Promise<Uint8Array<ArrayBuffer>> {
  const digest = await getSubtle().digest('SHA-256', toBufferSource(data));
  return new Uint8Array(digest);
}

export async function sha256Hex(data: Uint8Array): Promise<string> {
  return bytesToHex(await sha256Bytes(data));
}

export async function sha256Base64Url(data: Uint8Array): Promise<string> {
  return bytesToBase64Url(await sha256Bytes(data));
}

/**
 * Computes HMAC-SHA256 and returns raw 32 bytes.
 */
export async function hmacSha256Bytes(
  keyBytes: Uint8Array,
  data: Uint8Array,
): Promise<Uint8Array<ArrayBuffer>> {
  const subtle = getSubtle();
  const key = await subtle.importKey(
    'raw',
    toBufferSource(keyBytes),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await subtle.sign('HMAC', key, toBufferSource(data));
  return new Uint8Array(sig);
}

export async function hmacSha256Hex(
  keyBytes: Uint8Array,
  data: Uint8Array,
): Promise<string> {
  return bytesToHex(await hmacSha256Bytes(keyBytes, data));
}

/**
 * Derives raw bytes via HKDF-SHA256.
 */
export async function hkdfDeriveBytes(
  ikm: Uint8Array,
  salt: Uint8Array,
  info: string,
  lengthBytes: number = KEY_BYTES,
): Promise<Uint8Array<ArrayBuffer>> {
  const subtle = getSubtle();
  const baseKey = await subtle.importKey(
    'raw',
    toBufferSource(ikm),
    { name: 'HKDF' },
    false,
    ['deriveBits'],
  );
  const bits = await subtle.deriveBits(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: toBufferSource(salt),
      info: utf8ToBytes(info),
    },
    baseKey,
    lengthBytes * 8,
  );
  return new Uint8Array(bits);
}

export interface DeriveMasterKeysInput {
  username: string;
  masterPassword: string;
  /** Per-user 16-byte random salt encoded as base64url. */
  salt: string;
  /** Defaults to PBKDF2_ITERATIONS (200_000). */
  iterations?: number;
}

export interface DerivedMasterKeys {
  /** 32-byte intermediate master key (never sent to server). */
  masterKey: Uint8Array<ArrayBuffer>;
  /** 32-byte base64url authentication secret (sent to server for login/register; server stores only its salted SHA-256 hash). */
  authSecret: string;
  /** 32-byte AES-256-GCM vault encryption key (never leaves the device). */
  vaultKey: Uint8Array<ArrayBuffer>;
}

/**
 * Bitwarden-style single master password zero-knowledge key derivation:
 *   1. normalizedUsername = username.trim().toLowerCase()
 *   2. pbkdf2Salt = UTF-8(normalizedUsername + "\0" + salt)
 *   3. masterKey = PBKDF2-SHA256(UTF-8(masterPassword), pbkdf2Salt, 200_000, 32 bytes)
 *   4. authSecret = base64url(HKDF-SHA256(masterKey, base64UrlToBytes(salt), "edge-sync:auth-secret:v1", 32))
 *   5. vaultKey   = HKDF-SHA256(masterKey, base64UrlToBytes(salt), "edge-sync:vault-key:v1", 32)
 */
export async function deriveMasterKeys(
  input: DeriveMasterKeysInput,
): Promise<DerivedMasterKeys> {
  const normalizedUsername = normalizeUsername(input.username);
  if (!input.masterPassword) {
    throw new Error('Master password cannot be empty');
  }
  const saltBytes = base64UrlToBytes(input.salt);
  if (saltBytes.byteLength < SALT_BYTES) {
    throw new Error(`Salt must decode to at least ${SALT_BYTES} bytes`);
  }

  const iterations = input.iterations ?? PBKDF2_ITERATIONS;
  if (iterations < 1) {
    throw new Error('PBKDF2 iterations must be positive');
  }

  const subtle = getSubtle();
  const passwordKey = await subtle.importKey(
    'raw',
    utf8ToBytes(input.masterPassword),
    { name: 'PBKDF2' },
    false,
    ['deriveBits'],
  );

  const pbkdf2Salt = utf8ToBytes(`${normalizedUsername}\0${input.salt}`);
  const masterKeyBits = await subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt: pbkdf2Salt,
      iterations,
    },
    passwordKey,
    KEY_BYTES * 8,
  );
  const masterKey = new Uint8Array(masterKeyBits);

  const [authSecretBytes, vaultKey] = await Promise.all([
    hkdfDeriveBytes(masterKey, saltBytes, HKDF_INFO_AUTH, KEY_BYTES),
    hkdfDeriveBytes(masterKey, saltBytes, HKDF_INFO_VAULT, KEY_BYTES),
  ]);

  return {
    masterKey,
    authSecret: bytesToBase64Url(authSecretBytes),
    vaultKey,
  };
}

/**
 * Server-side helper: computes a salted SHA-256 hash of the client-derived `authSecret`.
 * Server stores only `(serverSalt, authHash)` — never `authSecret` in plaintext.
 */
export async function hashAuthSecret(
  authSecret: string,
  serverSalt: string,
): Promise<string> {
  if (!authSecret || !serverSalt) {
    throw new Error('authSecret and serverSalt are required');
  }
  return sha256Base64Url(utf8ToBytes(`${serverSalt}:${authSecret}`));
}

/**
 * Server-side constant-time verification of `authSecret` against stored salted SHA-256 hash.
 */
export async function verifyAuthSecretHash(
  authSecret: string,
  serverSalt: string,
  expectedHash: string,
): Promise<boolean> {
  if (!authSecret || !serverSalt || !expectedHash) {
    return false;
  }
  const actualHash = await hashAuthSecret(authSecret, serverSalt);
  return constantTimeEqual(utf8ToBytes(actualHash), utf8ToBytes(expectedHash));
}

function assertKeyLength(key: Uint8Array, label: string): void {
  if (key.byteLength !== KEY_BYTES) {
    throw new Error(`${label} must be exactly ${KEY_BYTES} bytes (got ${key.byteLength})`);
  }
}

/**
 * Low-level AES-256-GCM encryption.
 */
export async function aesGcmEncrypt(
  keyBytes: Uint8Array,
  plaintext: Uint8Array,
  aad?: Uint8Array,
  iv?: Uint8Array,
): Promise<{ iv: Uint8Array<ArrayBuffer>; ciphertext: Uint8Array<ArrayBuffer> }> {
  assertKeyLength(keyBytes, 'AES-256-GCM key');
  const actualIv = iv ? toBufferSource(iv) : randomBytes(AES_GCM_IV_BYTES);
  if (actualIv.byteLength !== AES_GCM_IV_BYTES) {
    throw new Error(`AES-GCM IV must be ${AES_GCM_IV_BYTES} bytes`);
  }

  const subtle = getSubtle();
  const cryptoKey = await subtle.importKey(
    'raw',
    toBufferSource(keyBytes),
    { name: 'AES-GCM' },
    false,
    ['encrypt'],
  );

  const params: AesGcmParams = aad
    ? { name: 'AES-GCM', iv: actualIv, additionalData: toBufferSource(aad) }
    : { name: 'AES-GCM', iv: actualIv };

  const encrypted = await subtle.encrypt(params, cryptoKey, toBufferSource(plaintext));
  return {
    iv: actualIv,
    ciphertext: new Uint8Array(encrypted),
  };
}

/**
 * Low-level AES-256-GCM decryption.
 */
export async function aesGcmDecrypt(
  keyBytes: Uint8Array,
  iv: Uint8Array,
  ciphertext: Uint8Array,
  aad?: Uint8Array,
): Promise<Uint8Array<ArrayBuffer>> {
  assertKeyLength(keyBytes, 'AES-256-GCM key');
  if (iv.byteLength !== AES_GCM_IV_BYTES) {
    throw new Error(`AES-GCM IV must be ${AES_GCM_IV_BYTES} bytes`);
  }

  const subtle = getSubtle();
  const cryptoKey = await subtle.importKey(
    'raw',
    toBufferSource(keyBytes),
    { name: 'AES-GCM' },
    false,
    ['decrypt'],
  );

  const params: AesGcmParams = aad
    ? { name: 'AES-GCM', iv: toBufferSource(iv), additionalData: toBufferSource(aad) }
    : { name: 'AES-GCM', iv: toBufferSource(iv) };

  const decrypted = await subtle.decrypt(params, cryptoKey, toBufferSource(ciphertext));
  return new Uint8Array(decrypted);
}

/**
 * Serializes AES-GCM IV + ciphertext into compact versioned envelope `v1.<iv_b64u>.<ct_b64u>`.
 */
export function encodeEnvelope(iv: Uint8Array, ciphertext: Uint8Array): string {
  return `${ENVELOPE_VERSION}.${bytesToBase64Url(iv)}.${bytesToBase64Url(ciphertext)}`;
}

/**
 * Parses a versioned envelope `v1.<iv_b64u>.<ct_b64u>`.
 */
export function decodeEnvelope(envelope: string): {
  version: string;
  iv: Uint8Array<ArrayBuffer>;
  ciphertext: Uint8Array<ArrayBuffer>;
} {
  const parts = envelope.split('.');
  if (parts.length !== 3 || parts[0] !== ENVELOPE_VERSION) {
    throw new Error('Invalid ciphertext envelope format');
  }
  const iv = base64UrlToBytes(parts[1]);
  const ciphertext = base64UrlToBytes(parts[2]);
  if (iv.byteLength !== AES_GCM_IV_BYTES || ciphertext.byteLength < 16) {
    throw new Error('Invalid ciphertext envelope payload');
  }
  return { version: parts[0], iv, ciphertext };
}

/**
 * Generates a 32-byte (256-bit) cryptographically random Recovery Key formatted as
 * human-readable Base32 in 4-character groups (52 chars -> 13 groups separated by '-').
 */
export function generateRecoveryKey(): string {
  const raw = randomBytes(RECOVERY_KEY_BYTES);
  const b32 = bytesToBase32(raw); // 32 bytes * 8 / 5 = 51.2 -> 52 chars
  const groups: string[] = [];
  for (let i = 0; i < b32.length; i += 4) {
    groups.push(b32.slice(i, i + 4));
  }
  return groups.join('-');
}

/**
 * Parses a formatted Base32 Recovery Key back into its 32 raw key bytes.
 */
export function parseRecoveryKey(recoveryKey: string): Uint8Array<ArrayBuffer> {
  const bytes = base32ToBytes(recoveryKey);
  if (bytes.byteLength !== RECOVERY_KEY_BYTES) {
    throw new Error(
      `Invalid recovery key length: expected ${RECOVERY_KEY_BYTES} bytes, got ${bytes.byteLength}`,
    );
  }
  return bytes;
}

/**
 * Checks whether a string is a syntactically valid 32-byte Base32 Recovery Key.
 */
export function isValidRecoveryKey(recoveryKey: string): boolean {
  try {
    parseRecoveryKey(recoveryKey);
    return true;
  } catch {
    return false;
  }
}

function resolveWrappingKey(wrappingKey: Uint8Array | string): Uint8Array<ArrayBuffer> {
  if (typeof wrappingKey === 'string') {
    return parseRecoveryKey(wrappingKey);
  }
  assertKeyLength(wrappingKey, 'Wrapping key');
  return toBufferSource(wrappingKey);
}

/**
 * Wraps (encrypts) `vaultKey` using either a 32-byte `masterKey` (Uint8Array)
 * or a formatted Base32 `recoveryKey` (string).
 */
export async function wrapVaultKey(
  vaultKey: Uint8Array,
  wrappingKey: Uint8Array | string,
): Promise<string> {
  assertKeyLength(vaultKey, 'vaultKey');
  const kek = resolveWrappingKey(wrappingKey);
  const { iv, ciphertext } = await aesGcmEncrypt(
    kek,
    vaultKey,
    utf8ToBytes(WRAP_VAULT_KEY_AAD),
  );
  return encodeEnvelope(iv, ciphertext);
}

/**
 * Unwraps (decrypts) a wrapped `vaultKey` using either a 32-byte `masterKey` (Uint8Array)
 * or a formatted Base32 `recoveryKey` (string).
 */
export async function unwrapVaultKey(
  wrappedVaultKey: string,
  wrappingKey: Uint8Array | string,
): Promise<Uint8Array<ArrayBuffer>> {
  const kek = resolveWrappingKey(wrappingKey);
  const { iv, ciphertext } = decodeEnvelope(wrappedVaultKey);
  const plaintext = await aesGcmDecrypt(
    kek,
    iv,
    ciphertext,
    utf8ToBytes(WRAP_VAULT_KEY_AAD),
  );
  assertKeyLength(plaintext, 'Unwrapped vaultKey');
  return plaintext;
}

/**
 * Creates an encrypted `keyCheck` token using `vaultKey`.
 * Stored on the server so new devices immediately detect an incorrect master password
 * before attempting to decrypt any vault notes.
 */
export async function createKeyCheck(vaultKey: Uint8Array): Promise<string> {
  assertKeyLength(vaultKey, 'vaultKey');
  const { iv, ciphertext } = await aesGcmEncrypt(
    vaultKey,
    utf8ToBytes(KEY_CHECK_PLAINTEXT),
    utf8ToBytes(KEY_CHECK_AAD),
  );
  return encodeEnvelope(iv, ciphertext);
}

/**
 * Verifies a `vaultKey` against a stored `keyCheck` ciphertext.
 * Returns `false` (never throws) on wrong password/key or malformed ciphertext.
 */
export async function verifyKeyCheck(
  vaultKey: Uint8Array,
  keyCheck: string,
): Promise<boolean> {
  try {
    if (vaultKey.byteLength !== KEY_BYTES || !keyCheck) {
      return false;
    }
    const { iv, ciphertext } = decodeEnvelope(keyCheck);
    const decrypted = await aesGcmDecrypt(
      vaultKey,
      iv,
      ciphertext,
      utf8ToBytes(KEY_CHECK_AAD),
    );
    const expected = utf8ToBytes(KEY_CHECK_PLAINTEXT);
    return constantTimeEqual(decrypted, expected) && bytesToUtf8(decrypted) === KEY_CHECK_PLAINTEXT;
  } catch {
    return false;
  }
}
