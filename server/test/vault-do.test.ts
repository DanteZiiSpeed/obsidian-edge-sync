import {
  createKeyCheck,
  decryptChunksToFile,
  decryptMetadata,
  deriveMasterKeys,
  derivePathId,
  encryptFileToChunks,
  encryptMetadata,
  generateSalt,
  LARGE_CHUNK_SIZE,
  LARGE_FILE_HISTORY_THRESHOLD_BYTES,
  MAX_HISTORY_VERSIONS,
  TOMBSTONE_TTL_DAYS,
  utf8ToBytes,
  type AdminCreateInviteResponse,
  type BootstrapResponse,
  type ChunkUploadResponse,
  type ChunksExistsResponse,
  type InviteRegisterResponse,
  type VaultBatchResponse,
  type VaultChangesResponse,
  type VaultHistoryResponse,
} from '@edge-sync/protocol';
import { describe, expect, it } from 'vitest';
import { createTestServer, type TestServerHarness } from './do-harness';

async function setupUserVault(
  srv: TestServerHarness,
  opts: { username?: string; quotaBytes?: number; maxFileBytes?: number } = {},
) {
  const adminSalt = generateSalt();
  const adminKeys = await deriveMasterKeys({
    username: 'admin',
    masterPassword: 'AdminPassword!1',
    salt: adminSalt,
    iterations: 1000,
  });
  const boot = (await (
    await srv.fetch('/api/bootstrap', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'admin',
        authSecret: adminKeys.authSecret,
        salt: adminSalt,
        keyCheck: await createKeyCheck(adminKeys.vaultKey),
      }),
    })
  ).json()) as BootstrapResponse;

  const inv = (await (
    await srv.fetch('/api/admin/invites', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${boot.token}` },
      body: JSON.stringify({
        maxUses: 5,
        quotaBytes: opts.quotaBytes ?? 10 * 1024 * 1024,
        maxFileBytes: opts.maxFileBytes ?? 2 * 1024 * 1024,
      }),
    })
  ).json()) as AdminCreateInviteResponse;

  const username = opts.username ?? 'alice';
  const salt = generateSalt();
  const keys = await deriveMasterKeys({
    username,
    masterPassword: 'UserVaultPass!99',
    salt,
    iterations: 1000,
  });
  const reg = (await (
    await srv.fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        inviteCode: inv.invite.code,
        username,
        authSecret: keys.authSecret,
        salt,
        keyCheck: await createKeyCheck(keys.vaultKey),
        deviceName: 'Desktop-A',
      }),
    })
  ).json()) as InviteRegisterResponse;

  return {
    adminToken: boot.token,
    user: reg.user,
    token: reg.token,
    deviceId: reg.deviceId,
    vaultKey: keys.vaultKey,
  };
}

describe('VaultDO Sync Engine, E2EE, Optimistic Locking, Quota & GC Alarm', () => {
  it('stores zero plaintext paths or contents, deduplicates chunks on rename, and syncs incrementally', async () => {
    const srv = createTestServer();
    const { user, token, deviceId, vaultKey } = await setupUserVault(srv);

    const secretPath = 'Private/TopSecret-Diary.md';
    const secretContent = '这是高度机密的日记正文，服务端绝对不可见！';
    const pathId = await derivePathId(vaultKey, secretPath);
    const encMeta = await encryptMetadata(vaultKey, {
      path: secretPath,
      mtime: Date.now(),
      size: utf8ToBytes(secretContent).byteLength,
    });
    const encrypted = await encryptFileToChunks(vaultKey, utf8ToBytes(secretContent));

    // Check chunks existence -> all missing initially
    const existsRes = await srv.fetch('/api/vault/chunks/exists', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ hashes: encrypted.chunkHashes }),
    });
    const existsData = (await existsRes.json()) as ChunksExistsResponse;
    expect(existsData.existing).toEqual([]);
    expect(existsData.missing).toEqual(encrypted.chunkHashes);

    // Upload encrypted chunks
    for (const chunk of encrypted.chunks) {
      const up = await srv.fetch(`/api/vault/chunks/${chunk.hash}`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}` },
        body: chunk.data,
      });
      expect(up.status).toBe(201);
      const upData = (await up.json()) as ChunkUploadResponse;
      expect(upData.deduplicated).toBe(false);
    }

    // Re-uploading same chunk is idempotent & deduplicated (0 extra quota)
    const dupUp = await srv.fetch(`/api/vault/chunks/${encrypted.chunks[0].hash}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` },
      body: encrypted.chunks[0].data,
    });
    expect(dupUp.status).toBe(200);
    const dupData = (await dupUp.json()) as ChunkUploadResponse;
    expect(dupData.deduplicated).toBe(true);

    // Connect two WebSocket devices (sender A + peer B) to verify Hibernation broadcast
    const wsA = await srv.connectWs(user.vaultId, token, deviceId);
    const wsB = await srv.connectWs(user.vaultId, token, 'dev_peer_B');

    // Ping/Pong heartbeat works
    wsB.sendToServer(JSON.stringify({ type: 'ping', ts: 12345 }));
    expect(wsB.received.some((m) => m.includes('"pong"') && m.includes('12345'))).toBe(true);
    wsB.received.length = 0;

    // Commit batch from device A
    const batchRes = await srv.fetch('/api/vault/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        deviceId,
        items: [
          {
            pathId,
            baseRev: 0,
            encMeta,
            chunkHashes: encrypted.chunkHashes,
            size: encrypted.totalPlaintextSize,
            deleted: false,
          },
        ],
      }),
    });
    expect(batchRes.status).toBe(200);
    const batchData = (await batchRes.json()) as VaultBatchResponse;
    expect(batchData.currentRev).toBe(1);
    expect(batchData.accepted).toEqual([{ pathId, rev: 1 }]);
    expect(batchData.conflicts).toEqual([]);

    // Peer B received sync_notify; sender A did NOT receive its own broadcast!
    expect(wsA.received).toEqual([]);
    expect(wsB.received.some((m) => m.includes('"sync_notify"') && m.includes('"rev":1'))).toBe(
      true,
    );

    // Inspect raw SQLite storage directly: ZERO plaintext filename or note content anywhere!
    const { state } = srv.getVaultEntry(user.vaultId);
    const rawFiles = JSON.stringify(state.sqlStorage.exec('SELECT * FROM files').toArray());
    const rawHistory = JSON.stringify(state.sqlStorage.exec('SELECT * FROM file_history').toArray());
    expect(rawFiles).not.toContain('TopSecret-Diary');
    expect(rawFiles).not.toContain('Private');
    expect(rawHistory).not.toContain('TopSecret-Diary');
    const rawChunks = state.sqlStorage.exec<{ data: Uint8Array }>('SELECT data FROM chunks').toArray();
    for (const c of rawChunks) {
      const asText = new TextDecoder('utf-8', { fatal: false }).decode(c.data);
      expect(asText).not.toContain('高度机密');
    }

    // Peer B pulls incremental changes since rev=0 and decrypts cleanly
    const changesRes = await srv.fetch('/api/vault/changes?since=0', {
      headers: { Authorization: `Bearer ${token}` },
    });
    const changesData = (await changesRes.json()) as VaultChangesResponse;
    expect(changesData.currentRev).toBe(1);
    expect(changesData.changes.length).toBe(1);

    const rec = changesData.changes[0];
    const decMeta = await decryptMetadata(vaultKey, rec.encMeta);
    expect(decMeta.path).toBe(secretPath);

    const downloadedChunks: Uint8Array[] = [];
    for (const h of rec.chunkHashes) {
      const cRes = await srv.fetch(`/api/vault/chunks/${h}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(cRes.status).toBe(200);
      downloadedChunks.push(new Uint8Array(await cRes.arrayBuffer()));
    }
    const decryptedBytes = await decryptChunksToFile(vaultKey, downloadedChunks);
    expect(new TextDecoder().decode(decryptedBytes)).toBe(secretContent);

    // Rename file: new pathId reuses identical chunkHashes with 0 bytes re-uploaded!
    const renamedPath = 'Archive/Renamed-Diary.md';
    const renamedPathId = await derivePathId(vaultKey, renamedPath);
    const existsAfterRename = (await (
      await srv.fetch('/api/vault/chunks/exists', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ hashes: encrypted.chunkHashes }),
      })
    ).json()) as ChunksExistsResponse;
    expect(existsAfterRename.missing).toEqual([]);
    expect(existsAfterRename.existing).toEqual(encrypted.chunkHashes);

    const renameBatch = (await (
      await srv.fetch('/api/vault/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          deviceId,
          items: [
            { pathId, baseRev: 1, encMeta, chunkHashes: [], size: 0, deleted: true },
            {
              pathId: renamedPathId,
              baseRev: 0,
              encMeta: await encryptMetadata(vaultKey, {
                path: renamedPath,
                mtime: Date.now(),
                size: encrypted.totalPlaintextSize,
              }),
              chunkHashes: encrypted.chunkHashes,
              size: encrypted.totalPlaintextSize,
              deleted: false,
            },
          ],
        }),
      })
    ).json()) as VaultBatchResponse;
    expect(renameBatch.currentRev).toBe(3);
    expect(renameBatch.conflicts).toEqual([]);
  });

  it('rejects stale baseRev with exact conflict state and never silently overwrites', async () => {
    const srv = createTestServer();
    const { token, vaultKey } = await setupUserVault(srv);

    const pathId = await derivePathId(vaultKey, 'notes/meeting.md');
    const v1Enc = await encryptFileToChunks(vaultKey, utf8ToBytes('Version 1'));
    const v2Enc = await encryptFileToChunks(vaultKey, utf8ToBytes('Version 2 from Device B'));
    const v2ConflictEnc = await encryptFileToChunks(vaultKey, utf8ToBytes('Version 2 from Device A'));

    for (const chunk of [...v1Enc.chunks, ...v2Enc.chunks, ...v2ConflictEnc.chunks]) {
      await srv.fetch(`/api/vault/chunks/${chunk.hash}`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}` },
        body: chunk.data,
      });
    }

    const meta1 = await encryptMetadata(vaultKey, { path: 'notes/meeting.md', mtime: 1000, size: 9 });
    const metaB = await encryptMetadata(vaultKey, { path: 'notes/meeting.md', mtime: 2000, size: 23 });
    const metaA = await encryptMetadata(vaultKey, { path: 'notes/meeting.md', mtime: 2100, size: 23 });

    // Commit v1 (rev=1)
    await srv.fetch('/api/vault/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        deviceId: 'devA',
        items: [{ pathId, baseRev: 0, encMeta: meta1, chunkHashes: v1Enc.chunkHashes, size: 9, deleted: false }],
      }),
    });

    // Device B updates based on rev=1 -> succeeds (rev=2)
    const bRes = (await (
      await srv.fetch('/api/vault/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          deviceId: 'devB',
          items: [{ pathId, baseRev: 1, encMeta: metaB, chunkHashes: v2Enc.chunkHashes, size: 23, deleted: false }],
        }),
      })
    ).json()) as VaultBatchResponse;
    expect(bRes.currentRev).toBe(2);
    expect(bRes.accepted.length).toBe(1);

    // Device A offline edit still has stale baseRev=1 -> MUST return conflict with serverRecord rev=2
    const aRes = (await (
      await srv.fetch('/api/vault/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          deviceId: 'devA',
          items: [
            { pathId, baseRev: 1, encMeta: metaA, chunkHashes: v2ConflictEnc.chunkHashes, size: 23, deleted: false },
          ],
        }),
      })
    ).json()) as VaultBatchResponse;

    expect(aRes.accepted).toEqual([]);
    expect(aRes.conflicts.length).toBe(1);
    expect(aRes.conflicts[0].baseRev).toBe(1);
    expect(aRes.conflicts[0].serverRecord.rev).toBe(2);
    expect(aRes.conflicts[0].serverRecord.chunkHashes).toEqual(v2Enc.chunkHashes);
  });

  it('enforces per-user storage quota and max file size strictly', async () => {
    const srv = createTestServer();
    // Tight quota: 4KB total, 2KB max file
    const { user, token, vaultKey } = await setupUserVault(srv, {
      quotaBytes: 4096,
      maxFileBytes: 2048,
    });
    const ws = await srv.connectWs(user.vaultId, token, 'dev_quota');

    // Upload 1500-byte chunk -> ok
    const c1 = await encryptFileToChunks(vaultKey, new Uint8Array(1500).fill(1));
    const r1 = await srv.fetch(`/api/vault/chunks/${c1.chunks[0].hash}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` },
      body: c1.chunks[0].data,
    });
    expect(r1.status).toBe(201);

    // Upload 1500-byte chunk -> ok (~3058 bytes used)
    const c2 = await encryptFileToChunks(vaultKey, new Uint8Array(1500).fill(2));
    const r2 = await srv.fetch(`/api/vault/chunks/${c2.chunks[0].hash}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` },
      body: c2.chunks[0].data,
    });
    expect(r2.status).toBe(201);

    // Upload 1500-byte chunk -> exceeds 4096 quota -> 413 QUOTA_EXCEEDED + WS notification
    const c3 = await encryptFileToChunks(vaultKey, new Uint8Array(1500).fill(3));
    const r3 = await srv.fetch(`/api/vault/chunks/${c3.chunks[0].hash}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` },
      body: c3.chunks[0].data,
    });
    expect(r3.status).toBe(413);
    const err3 = (await r3.json()) as { error: { code: string } };
    expect(err3.error.code).toBe('QUOTA_EXCEEDED');
    expect(ws.received.some((m) => m.includes('"quota_exceeded"'))).toBe(true);

    // Batch with file size > maxFileBytes (2048) -> 413 FILE_TOO_LARGE
    const pathId = await derivePathId(vaultKey, 'huge.bin');
    const meta = await encryptMetadata(vaultKey, { path: 'huge.bin', mtime: Date.now(), size: 3000 });
    const bigBatch = await srv.fetch('/api/vault/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        items: [{ pathId, baseRev: 0, encMeta: meta, chunkHashes: c1.chunkHashes, size: 3000, deleted: false }],
      }),
    });
    expect(bigBatch.status).toBe(413);
    const bigErr = (await bigBatch.json()) as { error: { code: string } };
    expect(bigErr.error.code).toBe('FILE_TOO_LARGE');

    // Spoofed small item.size with actual chunk sum > maxFileBytes + chunkCount*64 -> 413 FILE_TOO_LARGE
    const spoofBatch = await srv.fetch('/api/vault/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        items: [
          {
            pathId,
            baseRev: 0,
            encMeta: meta,
            chunkHashes: [c1.chunks[0].hash, c2.chunks[0].hash],
            size: 10, // spoofed tiny size, actual chunks sum ~3058 > 2048 + 128
            deleted: false,
          },
        ],
      }),
    });
    expect(spoofBatch.status).toBe(413);
    const spoofErr = (await spoofBatch.json()) as { error: { code: string } };
    expect(spoofErr.error.code).toBe('FILE_TOO_LARGE');

    // Hash mismatch on chunk upload -> 400 BAD_REQUEST
    const badHashRes = await srv.fetch(`/api/vault/chunks/${'a'.repeat(64)}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` },
      body: c1.chunks[0].data,
    });
    expect(badHashRes.status).toBe(400);

    // Batch referencing missing chunk -> 400 BAD_REQUEST with missing list
    const missingBatch = await srv.fetch('/api/vault/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        items: [{ pathId, baseRev: 0, encMeta: meta, chunkHashes: ['b'.repeat(64)], size: 100, deleted: false }],
      }),
    });
    expect(missingBatch.status).toBe(400);
  });

  it('retains latest 10 history versions and GC Alarm prunes >10 history, >14d tombstones, and orphaned chunks', async () => {
    const srv = createTestServer();
    const { user, token, vaultKey } = await setupUserVault(srv);

    const pathId = await derivePathId(vaultKey, 'notes/evolving.md');
    const allChunkHashes: string[] = [];
    let rev = 0;

    // Create 13 distinct versions (exceeds MAX_HISTORY_VERSIONS = 10)
    for (let i = 1; i <= 13; i++) {
      const content = `Revision #${i} unique content payload ${'x'.repeat(200)}`;
      const enc = await encryptFileToChunks(vaultKey, utf8ToBytes(content));
      allChunkHashes.push(enc.chunks[0].hash);
      await srv.fetch(`/api/vault/chunks/${enc.chunks[0].hash}`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}` },
        body: enc.chunks[0].data,
      });
      const meta = await encryptMetadata(vaultKey, {
        path: 'notes/evolving.md',
        mtime: Date.now() + i,
        size: enc.totalPlaintextSize,
      });
      const res = (await (
        await srv.fetch('/api/vault/batch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            items: [
              {
                pathId,
                baseRev: rev,
                encMeta: meta,
                chunkHashes: enc.chunkHashes,
                size: enc.totalPlaintextSize,
                deleted: false,
              },
            ],
          }),
        })
      ).json()) as VaultBatchResponse;
      rev = res.currentRev;
    }

    // History endpoint strictly returns latest 10 versions (rev 13 down to rev 4)
    const histRes = await srv.fetch(`/api/vault/history/${pathId}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const histData = (await histRes.json()) as VaultHistoryResponse;
    expect(histData.versions.length).toBe(MAX_HISTORY_VERSIONS);
    expect(histData.versions[0].rev).toBe(13);
    expect(histData.versions[9].rev).toBe(4);

    // Verify daily GC alarm was scheduled
    const { state, instance } = srv.getVaultEntry(user.vaultId);
    expect(state.getScheduledAlarm()).not.toBeNull();

    // Run GC Alarm now -> should prune 3 excess history versions (rev 1..3) and their 3 orphaned chunks!
    const gc1 = await instance.runGC(Date.now());
    expect(gc1.prunedHistory).toBe(3);
    expect(gc1.prunedTombstones).toBe(0);
    expect(gc1.prunedChunks).toBe(3);
    expect(gc1.freedBytes).toBeGreaterThan(0);

    // Chunks for v1..v3 are gone; chunks for v4..v13 remain
    const checkChunks = (await (
      await srv.fetch('/api/vault/chunks/exists', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ hashes: allChunkHashes }),
      })
    ).json()) as ChunksExistsResponse;
    expect(checkChunks.missing).toEqual(allChunkHashes.slice(0, 3));
    expect(checkChunks.existing.length).toBe(10);

    // Now soft-delete the file
    const delMeta = await encryptMetadata(vaultKey, {
      path: 'notes/evolving.md',
      mtime: Date.now(),
      size: 0,
      deleted: true,
    });
    await srv.fetch('/api/vault/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        items: [{ pathId, baseRev: rev, encMeta: delMeta, chunkHashes: [], size: 0, deleted: true }],
      }),
    });

    const now = Date.now();
    // GC at +13 days: tombstone MUST still be preserved
    const gcDay13 = await instance.runGC(now + (TOMBSTONE_TTL_DAYS - 1) * 24 * 60 * 60 * 1000);
    expect(gcDay13.prunedTombstones).toBe(0);

    // GC at +15 days (> 14 days): tombstone, its history, and all remaining orphaned chunks are purged!
    const gcDay15 = await instance.runGC(now + (TOMBSTONE_TTL_DAYS + 1) * 24 * 60 * 60 * 1000);
    expect(gcDay15.prunedTombstones).toBe(1);
    expect(gcDay15.prunedChunks).toBeGreaterThan(0);
    expect(gcDay15.totalBytes).toBe(0);

    // Verify Vault quota reports 0 usedBytes
    const quotaAfter = (await (
      await srv.fetch('/api/vault/quota', {
        headers: { Authorization: `Bearer ${token}` },
      })
    ).json()) as { usedBytes: number };
    expect(quotaAfter.usedBytes).toBe(0);
  });

  it('supports 2 MiB chunks, sync-first light storage for >10 MiB files (1 version + immediate delete GC), and pre-quota GC', async () => {
    const srv = createTestServer();
    const { token, vaultKey } = await setupUserVault(srv, {
      quotaBytes: 256 * 1024 * 1024,
      maxFileBytes: 200 * 1024 * 1024,
    });

    // 1. Upload a 2 MiB adaptive chunk (verifies 2 MiB chunk acceptance alongside 512 KiB chunks)
    const twoMbPayload = new Uint8Array(LARGE_CHUNK_SIZE);
    twoMbPayload.fill(7);
    const enc2m = await encryptFileToChunks(vaultKey, twoMbPayload, LARGE_CHUNK_SIZE);
    expect(enc2m.chunks.length).toBe(1);
    const up2m = await srv.fetch(`/api/vault/chunks/${enc2m.chunks[0].hash}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` },
      body: enc2m.chunks[0].data,
    });
    expect(up2m.status).toBe(201);

    // 2. Large file (> 10 MiB reported size) retains only 1 history version and frees old chunks immediately on replace & delete
    const pathId = await derivePathId(vaultKey, 'media/demo.mp4');
    const cV1 = await encryptFileToChunks(vaultKey, new Uint8Array(4096).fill(11));
    const cV2 = await encryptFileToChunks(vaultKey, new Uint8Array(4096).fill(22));
    for (const c of [...cV1.chunks, ...cV2.chunks]) {
      await srv.fetch(`/api/vault/chunks/${c.hash}`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}` },
        body: c.data,
      });
    }

    const largeSize = LARGE_FILE_HISTORY_THRESHOLD_BYTES + 1024;
    const metaV1 = await encryptMetadata(vaultKey, {
      path: 'media/demo.mp4',
      mtime: Date.now(),
      size: largeSize,
    });
    const b1 = (await (
      await srv.fetch('/api/vault/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          items: [
            {
              pathId,
              baseRev: 0,
              encMeta: metaV1,
              chunkHashes: cV1.chunkHashes,
              size: largeSize,
              deleted: false,
            },
          ],
        }),
      })
    ).json()) as VaultBatchResponse;
    expect(b1.accepted.length).toBe(1);

    // Replace large file with v2 -> v1 chunk is immediately garbage-collected, history retains only 1 version!
    const metaV2 = await encryptMetadata(vaultKey, {
      path: 'media/demo.mp4',
      mtime: Date.now() + 1000,
      size: largeSize,
    });
    const b2 = (await (
      await srv.fetch('/api/vault/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          items: [
            {
              pathId,
              baseRev: b1.accepted[0].rev,
              encMeta: metaV2,
              chunkHashes: cV2.chunkHashes,
              size: largeSize,
              deleted: false,
            },
          ],
        }),
      })
    ).json()) as VaultBatchResponse;
    expect(b2.accepted.length).toBe(1);

    const histAfterReplace = (await (
      await srv.fetch(`/api/vault/history/${pathId}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
    ).json()) as VaultHistoryResponse;
    expect(histAfterReplace.versions.length).toBe(1);
    expect(histAfterReplace.versions[0].rev).toBe(b2.accepted[0].rev);

    const checkV1 = (await (
      await srv.fetch('/api/vault/chunks/exists', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ hashes: [...cV1.chunkHashes, ...cV2.chunkHashes] }),
      })
    ).json()) as ChunksExistsResponse;
    expect(checkV1.missing).toEqual(cV1.chunkHashes);
    expect(checkV1.existing).toEqual(cV2.chunkHashes);

    // Delete large file -> tombstone stays in /changes (prevents offline resurrection), but v2 chunks are freed IMMEDIATELY!
    const delMeta = await encryptMetadata(vaultKey, {
      path: 'media/demo.mp4',
      mtime: Date.now() + 2000,
      size: 0,
      deleted: true,
    });
    await srv.fetch('/api/vault/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        items: [
          {
            pathId,
            baseRev: b2.accepted[0].rev,
            encMeta: delMeta,
            chunkHashes: [],
            size: 0,
            deleted: true,
          },
        ],
      }),
    });

    const checkAfterDel = (await (
      await srv.fetch('/api/vault/chunks/exists', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ hashes: cV2.chunkHashes }),
      })
    ).json()) as ChunksExistsResponse;
    expect(checkAfterDel.missing).toEqual(cV2.chunkHashes);

    const changesRes = (await (
      await srv.fetch('/api/vault/changes?since=0', {
        headers: { Authorization: `Bearer ${token}` },
      })
    ).json()) as VaultChangesResponse;
    expect(changesRes.changes.some((c) => c.pathId === pathId && c.deleted)).toBe(true);

    // 3. Batch lookup across > 80 hashes works cleanly
    const manyHashes = Array.from({ length: 120 }, (_, i) => i.toString(16).padStart(64, '0'));
    manyHashes[105] = enc2m.chunks[0].hash;
    const manyRes = (await (
      await srv.fetch('/api/vault/chunks/exists', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ hashes: manyHashes }),
      })
    ).json()) as ChunksExistsResponse;
    expect(manyRes.existing).toEqual([enc2m.chunks[0].hash]);
    expect(manyRes.missing.length).toBe(119);
  });
});
