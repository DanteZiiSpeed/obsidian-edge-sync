/**
 * Full-vault end-to-end encryption primitives:
 * - Deterministic HMAC-SHA256 pathId (server indexes paths without knowing plaintext names)
 * - Encrypted file metadata (path + timestamps + size)
 * - Fixed 512KB chunking + keyed deterministic-IV AES-256-GCM encryption + SHA-256 chunkHash deduplication
 */

import {
  AES_GCM_IV_BYTES,
  CHUNK_AAD,
  CHUNK_FORMAT_VERSION,
  CHUNK_SIZE,
  HKDF_INFO_CHUNK_IV,
  HKDF_INFO_PATH_HMAC,
  HKDF_STATIC_SALT,
  KEY_BYTES,
  LARGE_CHUNK_SIZE,
  LARGE_FILE_CHUNK_THRESHOLD_BYTES,
  META_AAD,
} from './constants.js';
import {
  aesGcmDecrypt,
  aesGcmEncrypt,
  decodeEnvelope,
  encodeEnvelope,
  hkdfDeriveBytes,
  hmacSha256Bytes,
  hmacSha256Hex,
  sha256Hex,
} from './crypto.js';
import {
  bytesToUtf8,
  concatBytes,
  utf8ToBytes,
} from './encoding.js';
import { normalizeVaultPath } from './paths.js';

export interface FileMetadata {
  /** Normalized POSIX vault-relative path (NFC). */
  path: string;
  /** Client modified timestamp in epoch milliseconds. */
  mtime: number;
  /** Client created timestamp in epoch milliseconds. */
  ctime?: number;
  /** Plaintext file size in bytes. */
  size: number;
  /** Optional plaintext SHA-256 hex digest for fast local change detection. */
  contentHash?: string;
  /** Optional MIME type hint. */
  mimeType?: string;
  /** Tombstone flag inside encrypted metadata. */
  deleted?: boolean;
  /** Originating device ID. */
  deviceId?: string;
}

export interface EncryptedChunk {
  /** SHA-256 hex of `data` (the encrypted chunk bytes) used for content-addressed deduplication. */
  hash: string;
  /** Binary payload: [0x01 version][12-byte IV][AES-256-GCM ciphertext + 16-byte tag]. */
  data: Uint8Array<ArrayBuffer>;
  plaintextSize: number;
  encryptedSize: number;
}

export interface EncryptedFileResult {
  chunks: EncryptedChunk[];
  chunkHashes: string[];
  totalPlaintextSize: number;
  totalEncryptedSize: number;
}

function assertVaultKey(vaultKey: Uint8Array): void {
  if (vaultKey.byteLength !== KEY_BYTES) {
    throw new Error(`vaultKey must be ${KEY_BYTES} bytes (got ${vaultKey.byteLength})`);
  }
}

/**
 * Derives an opaque, deterministic 64-char hex `pathId` from `vaultKey` and a vault path.
 * Uses HKDF-separated HMAC-SHA256 so the server can index files and track revisions
 * without learning real filenames or directory structure.
 */
export async function derivePathId(
  vaultKey: Uint8Array,
  rawPath: string,
): Promise<string> {
  assertVaultKey(vaultKey);
  const normalized = normalizeVaultPath(rawPath);
  const hmacKey = await hkdfDeriveBytes(
    vaultKey,
    utf8ToBytes(HKDF_STATIC_SALT),
    HKDF_INFO_PATH_HMAC,
    KEY_BYTES,
  );
  return hmacSha256Hex(hmacKey, utf8ToBytes(normalized));
}

/**
 * Encrypts `FileMetadata` (including real file path) using `vaultKey` + AES-256-GCM (random IV).
 */
export async function encryptMetadata(
  vaultKey: Uint8Array,
  metadata: FileMetadata,
): Promise<string> {
  assertVaultKey(vaultKey);
  const normalizedMeta: FileMetadata = {
    ...metadata,
    path: normalizeVaultPath(metadata.path),
  };
  const payload = utf8ToBytes(JSON.stringify(normalizedMeta));
  const { iv, ciphertext } = await aesGcmEncrypt(
    vaultKey,
    payload,
    utf8ToBytes(META_AAD),
  );
  return encodeEnvelope(iv, ciphertext);
}

/**
 * Decrypts an encrypted metadata envelope back into `FileMetadata`.
 */
export async function decryptMetadata(
  vaultKey: Uint8Array,
  encryptedMeta: string,
): Promise<FileMetadata> {
  assertVaultKey(vaultKey);
  const { iv, ciphertext } = decodeEnvelope(encryptedMeta);
  const plaintext = await aesGcmDecrypt(
    vaultKey,
    iv,
    ciphertext,
    utf8ToBytes(META_AAD),
  );
  const parsed = JSON.parse(bytesToUtf8(plaintext)) as Partial<FileMetadata>;
  if (
    !parsed ||
    typeof parsed.path !== 'string' ||
    typeof parsed.mtime !== 'number' ||
    typeof parsed.size !== 'number'
  ) {
    throw new Error('Decrypted file metadata is missing required fields');
  }
  return {
    ...parsed,
    path: normalizeVaultPath(parsed.path),
    mtime: parsed.mtime,
    size: parsed.size,
  };
}

/**
 * Splits a file buffer into fixed-size chunks (default 512 KiB).
 * An empty 0-byte file produces an empty chunk array `[]`.
 */
export function splitIntoChunks(
  data: Uint8Array,
  chunkSize: number = CHUNK_SIZE,
): Uint8Array<ArrayBuffer>[] {
  if (chunkSize <= 0 || !Number.isInteger(chunkSize)) {
    throw new Error('chunkSize must be a positive integer');
  }
  if (data.byteLength === 0) {
    return [];
  }

  const chunks: Uint8Array<ArrayBuffer>[] = [];
  for (let offset = 0; offset < data.byteLength; offset += chunkSize) {
    const end = Math.min(offset + chunkSize, data.byteLength);
    const slice = new Uint8Array(end - offset);
    slice.set(data.subarray(offset, end));
    chunks.push(slice);
  }
  return chunks;
}

/**
 * Reassembles an ordered array of plaintext chunks back into a single Uint8Array.
 */
export function reassembleChunks(chunks: Uint8Array[]): Uint8Array<ArrayBuffer> {
  return concatBytes(...chunks);
}

/**
 * Derives a keyed deterministic 12-byte IV for a plaintext chunk:
 *   iv = HMAC-SHA256(HKDF(vaultKey, "edge-sync:chunk-iv:v1"), plaintextChunk)[0..12]
 *
 * Security & deduplication properties:
 * - Two different users with identical files produce completely different IVs, ciphertexts, and chunkHashes.
 * - Within a single user's vault, identical 512KB chunks produce identical ciphertexts & chunkHashes,
 *   enabling zero-traffic rename/move/copy and partial-edit chunk deduplication.
 * - Same (vaultKey, iv) never encrypts two different plaintexts (256-bit HMAC collision resistance).
 */
async function deriveChunkIv(
  vaultKey: Uint8Array,
  plaintextChunk: Uint8Array,
): Promise<Uint8Array<ArrayBuffer>> {
  const ivKey = await hkdfDeriveBytes(
    vaultKey,
    utf8ToBytes(HKDF_STATIC_SALT),
    HKDF_INFO_CHUNK_IV,
    KEY_BYTES,
  );
  const mac = await hmacSha256Bytes(ivKey, plaintextChunk);
  const iv = new Uint8Array(AES_GCM_IV_BYTES);
  iv.set(mac.subarray(0, AES_GCM_IV_BYTES));
  return iv;
}

/**
 * Encrypts a single plaintext chunk with AES-256-GCM and computes the SHA-256 hash
 * of the encrypted chunk payload as its content-addressed `chunkHash`.
 */
export async function encryptChunk(
  vaultKey: Uint8Array,
  plaintextChunk: Uint8Array,
): Promise<EncryptedChunk> {
  assertVaultKey(vaultKey);
  const iv = await deriveChunkIv(vaultKey, plaintextChunk);
  const { ciphertext } = await aesGcmEncrypt(
    vaultKey,
    plaintextChunk,
    utf8ToBytes(CHUNK_AAD),
    iv,
  );

  const data = new Uint8Array(1 + AES_GCM_IV_BYTES + ciphertext.byteLength);
  data[0] = CHUNK_FORMAT_VERSION;
  data.set(iv, 1);
  data.set(ciphertext, 1 + AES_GCM_IV_BYTES);

  const hash = await sha256Hex(data);

  return {
    hash,
    data,
    plaintextSize: plaintextChunk.byteLength,
    encryptedSize: data.byteLength,
  };
}

/**
 * Decrypts a single encrypted chunk. If `expectedHash` is provided, verifies
 * SHA-256 integrity against the encrypted payload before decrypting.
 */
export async function decryptChunk(
  vaultKey: Uint8Array,
  encryptedChunk: Uint8Array,
  expectedHash?: string,
): Promise<Uint8Array<ArrayBuffer>> {
  assertVaultKey(vaultKey);
  const minLen = 1 + AES_GCM_IV_BYTES + 16; // version + IV + GCM tag
  if (encryptedChunk.byteLength < minLen) {
    throw new Error('Encrypted chunk is too short or corrupted');
  }
  if (encryptedChunk[0] !== CHUNK_FORMAT_VERSION) {
    throw new Error(`Unsupported encrypted chunk version: ${encryptedChunk[0]}`);
  }

  if (expectedHash) {
    const actualHash = await sha256Hex(encryptedChunk);
    if (actualHash !== expectedHash.toLowerCase()) {
      throw new Error(
        `Chunk hash mismatch: expected ${expectedHash}, got ${actualHash}`,
      );
    }
  }

  const iv = encryptedChunk.subarray(1, 1 + AES_GCM_IV_BYTES);
  const ciphertext = encryptedChunk.subarray(1 + AES_GCM_IV_BYTES);

  return aesGcmDecrypt(vaultKey, iv, ciphertext, utf8ToBytes(CHUNK_AAD));
}

/**
 * Selects adaptive plaintext chunk size: 2 MiB for large files (> 2 MiB), 512 KiB otherwise.
 * Both chunk sizes share the identical encrypted envelope format for seamless compatibility.
 */
export function selectChunkSizeForFile(fileSizeBytes: number): number {
  return fileSizeBytes > LARGE_FILE_CHUNK_THRESHOLD_BYTES ? LARGE_CHUNK_SIZE : CHUNK_SIZE;
}

/**
 * Splits a file buffer into chunks and encrypts every chunk using zero-copy slices.
 */
export async function encryptFileToChunks(
  vaultKey: Uint8Array,
  data: Uint8Array,
  chunkSize: number = CHUNK_SIZE,
): Promise<EncryptedFileResult> {
  assertVaultKey(vaultKey);
  if (chunkSize <= 0 || !Number.isInteger(chunkSize)) {
    throw new Error('chunkSize must be a positive integer');
  }
  const chunks: EncryptedChunk[] = [];
  const chunkHashes: string[] = [];
  let totalEncryptedSize = 0;

  for (let offset = 0; offset < data.byteLength; offset += chunkSize) {
    const end = Math.min(offset + chunkSize, data.byteLength);
    const encrypted = await encryptChunk(vaultKey, data.subarray(offset, end));
    chunks.push(encrypted);
    chunkHashes.push(encrypted.hash);
    totalEncryptedSize += encrypted.encryptedSize;
  }

  return {
    chunks,
    chunkHashes,
    totalPlaintextSize: data.byteLength,
    totalEncryptedSize,
  };
}

/**
 * Decrypts an ordered list of encrypted chunks and reassembles the original file bytes.
 */
export async function decryptChunksToFile(
  vaultKey: Uint8Array,
  chunks: Array<Uint8Array | { data: Uint8Array; hash?: string }>,
): Promise<Uint8Array<ArrayBuffer>> {
  assertVaultKey(vaultKey);
  const plaintextChunks: Uint8Array[] = [];

  for (const item of chunks) {
    if (item instanceof Uint8Array) {
      plaintextChunks.push(await decryptChunk(vaultKey, item));
    } else {
      plaintextChunks.push(await decryptChunk(vaultKey, item.data, item.hash));
    }
  }

  return reassembleChunks(plaintextChunks);
}
