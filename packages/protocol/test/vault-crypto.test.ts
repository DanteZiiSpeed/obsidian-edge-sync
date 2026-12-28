import { describe, expect, it } from 'vitest';
import {
  CHUNK_SIZE,
  decryptChunk,
  decryptChunksToFile,
  decryptMetadata,
  deriveMasterKeys,
  derivePathId,
  encryptChunk,
  encryptFileToChunks,
  encryptMetadata,
  generateSalt,
  reassembleChunks,
  splitIntoChunks,
  utf8ToBytes,
} from '../src/index.js';

async function makeVaultKey(user: string, pwd: string): Promise<Uint8Array> {
  const { vaultKey } = await deriveMasterKeys({
    username: user,
    masterPassword: pwd,
    salt: generateSalt(),
    iterations: 1000,
  });
  return vaultKey;
}

describe('Full-vault E2EE: pathId HMAC, metadata encryption & 512KB chunking', () => {
  it('derives deterministic opaque pathId across NFC/NFD and Windows/POSIX separators', async () => {
    const vaultKeyA = await makeVaultKey('alice', 'pass-a');
    const vaultKeyB = await makeVaultKey('bob', 'pass-b');

    const nfcPath = '笔记/caf\u00e9/plan.md';
    const nfdPath = '笔记\\cafe\u0301\\plan.md';

    const id1 = await derivePathId(vaultKeyA, nfcPath);
    const id2 = await derivePathId(vaultKeyA, nfdPath);
    const idOtherUser = await derivePathId(vaultKeyB, nfcPath);

    expect(id1).toMatch(/^[0-9a-f]{64}$/);
    expect(id1).toBe(id2);
    expect(id1).not.toBe(idOtherUser);
    expect(id1).not.toContain('plan');
    expect(id1).not.toContain('笔记');
  });

  it('encrypts and decrypts file metadata hiding plaintext paths', async () => {
    const vaultKey = await makeVaultKey('alice', 'pass-a');
    const wrongKey = await makeVaultKey('bob', 'pass-b');

    const meta = {
      path: 'Private/2026/机密日记.md',
      mtime: 1735344000000,
      ctime: 1735340000000,
      size: 2048,
      deviceId: 'macbook-pro',
    };

    const enc1 = await encryptMetadata(vaultKey, meta);
    const enc2 = await encryptMetadata(vaultKey, meta);

    // Random IV ensures semantic security
    expect(enc1).not.toBe(enc2);
    expect(enc1).not.toContain('Private');
    expect(enc1).not.toContain('机密日记');

    const dec = await decryptMetadata(vaultKey, enc1);
    expect(dec).toEqual(meta);

    await expect(decryptMetadata(wrongKey, enc1)).rejects.toThrow();
  });

  it('splits and reassembles empty, exact-boundary, and multi-chunk files accurately', () => {
    expect(splitIntoChunks(new Uint8Array(0))).toEqual([]);
    expect(reassembleChunks([])).toEqual(new Uint8Array(0));

    // Exact 512KB boundary
    const exact = new Uint8Array(CHUNK_SIZE);
    exact.fill(0xab);
    const exactChunks = splitIntoChunks(exact);
    expect(exactChunks).toHaveLength(1);
    expect(exactChunks[0].byteLength).toBe(CHUNK_SIZE);

    // 2.3 chunks (>1.1 MiB)
    const size = CHUNK_SIZE * 2 + 12345;
    const payload = new Uint8Array(size);
    for (let i = 0; i < size; i++) {
      payload[i] = (i * 31) & 0xff;
    }

    const chunks = splitIntoChunks(payload);
    expect(chunks).toHaveLength(3);
    expect(chunks[0].byteLength).toBe(CHUNK_SIZE);
    expect(chunks[1].byteLength).toBe(CHUNK_SIZE);
    expect(chunks[2].byteLength).toBe(12345);

    const rebuilt = reassembleChunks(chunks);
    expect(rebuilt.byteLength).toBe(size);
    expect(rebuilt).toEqual(payload);
  });

  it('encrypts/decrypts multi-chunk files with same-user dedup and cross-user isolation', async () => {
    const keyA = await makeVaultKey('alice', 'secret-a');
    const keyB = await makeVaultKey('bob', 'secret-b');

    // Construct a file with 2 chunks where chunk 0 is 512KB and chunk 1 is 100KB
    const data = new Uint8Array(CHUNK_SIZE + 100_000);
    for (let i = 0; i < data.length; i++) {
      data[i] = (i * 17 + 3) & 0xff;
    }

    const encA1 = await encryptFileToChunks(keyA, data);
    const encA2 = await encryptFileToChunks(keyA, data);
    const encB = await encryptFileToChunks(keyB, data);

    expect(encA1.chunks).toHaveLength(2);
    // Same user, same content -> identical chunkHashes (zero-traffic rename/copy/dedup)
    expect(encA1.chunkHashes).toEqual(encA2.chunkHashes);
    // Different user, same content -> distinct chunkHashes (no cross-user oracle)
    expect(encA1.chunkHashes[0]).not.toBe(encB.chunkHashes[0]);

    // Roundtrip decryption with hash integrity verification
    const decrypted = await decryptChunksToFile(keyA, encA1.chunks);
    expect(decrypted).toEqual(data);

    // Wrong key must fail
    await expect(decryptChunksToFile(keyB, encA1.chunks)).rejects.toThrow();

    // Tampered chunk must fail hash verification
    const tampered = new Uint8Array(encA1.chunks[0].data);
    tampered[tampered.length - 1] ^= 0xff;
    await expect(
      decryptChunk(keyA, tampered, encA1.chunks[0].hash),
    ).rejects.toThrow(/hash mismatch/i);
  });

  it('encrypts and decrypts single text chunk without leaking plaintext', async () => {
    const key = await makeVaultKey('alice', 'pass');
    const plain = utf8ToBytes('# Secret Markdown Note\nSensitive body content.');
    const encrypted = await encryptChunk(key, plain);

    const rawText = new TextDecoder('latin1').decode(encrypted.data);
    expect(rawText).not.toContain('Secret Markdown');
    expect(encrypted.hash).toMatch(/^[0-9a-f]{64}$/);

    const decrypted = await decryptChunk(key, encrypted.data, encrypted.hash);
    expect(new TextDecoder().decode(decrypted)).toBe(
      '# Secret Markdown Note\nSensitive body content.',
    );
  });
});
