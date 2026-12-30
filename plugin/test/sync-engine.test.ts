import { describe, expect, it, vi } from "vitest";
import { bytesToBase64Url } from "@edge-sync/protocol";
import { EdgeSyncApiClient } from "../src/api-client";
import { SyncEngine } from "../src/sync-engine";
import {
  createDefaultSettings,
  createDefaultSyncState,
  type EdgeSyncSettings,
  type SyncPersistentState,
  type SyncStatusState,
} from "../src/types";
import { MemoryVaultIO, MockEdgeSyncServer } from "./helpers";

async function createDevice(
  server: MockEdgeSyncServer,
  creds: { token: string; vaultKey: Uint8Array; salt: string; keyCheck: string },
  opts: {
    deviceName: string;
    isMobile?: boolean;
    syncObsidianConfig?: boolean;
    maxFileSizeMB?: number;
    debounceMs?: number;
    maxWaitMs?: number;
    internalWriteHoldMs?: number;
    chunkConcurrency?: number;
    chunkMaxRetries?: number;
    chunkRetryBaseDelayMs?: number;
  }
) {
  let time = 1_700_000_000_000;
  const clock = () => (time += 10);

  const settings: EdgeSyncSettings = {
    ...createDefaultSettings(Boolean(opts.isMobile)),
    serverUrl: "https://sync.example.workers.dev",
    username: "alice",
    deviceId: `dev-${opts.deviceName}`,
    deviceName: opts.deviceName,
    token: creds.token,
    vaultId: "vault-alice",
    vaultKeyB64: bytesToBase64Url(creds.vaultKey),
    salt: creds.salt,
    keyCheck: creds.keyCheck,
    syncObsidianConfig: opts.syncObsidianConfig ?? false,
    maxFileSizeMB: opts.maxFileSizeMB ?? (opts.isMobile ? 5 : 20),
  };
  const state: SyncPersistentState = createDefaultSyncState();
  const vault = new MemoryVaultIO(clock);
  const api = new EdgeSyncApiClient(
    {
      serverUrl: settings.serverUrl,
      token: settings.token,
      deviceId: settings.deviceId,
    },
    server
  );

  const statuses: SyncStatusState[] = [];
  const engine = new SyncEngine({
    vaultIO: vault,
    api,
    getSettings: () => settings,
    state,
    saveState: async () => {},
    onStatusChange: (s) => statuses.push(s),
    debounceMs: opts.debounceMs ?? 1500,
    maxWaitMs: opts.maxWaitMs ?? 8000,
    internalWriteHoldMs: opts.internalWriteHoldMs ?? 400,
    chunkConcurrency: opts.chunkConcurrency ?? 2,
    chunkMaxRetries: opts.chunkMaxRetries ?? 3,
    chunkRetryBaseDelayMs: opts.chunkRetryBaseDelayMs ?? 0,
    now: () => time,
  });

  // Hook vault disk events back into engine just like real Obsidian Vault watchers
  vault.onDiskEvent = (kind, path) => {
    engine.handleVaultEvent(kind, path);
  };

  return { settings, state, vault, api, engine, statuses, advanceClock: (ms: number) => (time += ms) };
}

describe("SyncEngine core guarantees", () => {
  it("prevents ping-pong loops via internalWrites guard when pulling remote writes", async () => {
    const server = new MockEdgeSyncServer();
    const creds = await server.seedUser("alice", "super-secret-master-pass");

    const desktop = await createDevice(server, creds, { deviceName: "mac" });
    const mobile = await createDevice(server, creds, { deviceName: "iphone", isMobile: true });

    // Desktop creates and syncs a note
    desktop.vault.setFileText("notes/hello.md", "# Hello\nWorld\n", true);
    await desktop.engine.syncNow();
    expect(server.batchCalls).toBe(1);

    // Mobile pulls: writing to MemoryVaultIO triggers onDiskEvent -> handleVaultEvent
    await mobile.engine.pullOnly();
    expect(mobile.vault.getFileText("notes/hello.md")).toBe("# Hello\nWorld\n");

    // Verify internalWrites completely suppressed re-queuing and re-uploading
    expect(mobile.engine.getPendingCount()).toBe(0);
    await mobile.engine.syncNow();
    expect(server.batchCalls).toBe(1);
  });

  it("coalesces rapid edits with 1.5s debounce and forces flush at 8s maxWait", async () => {
    vi.useFakeTimers();
    try {
      const server = new MockEdgeSyncServer();
      const creds = await server.seedUser("alice", "super-secret-master-pass");
      const dev = await createDevice(server, creds, {
        deviceName: "mac",
        debounceMs: 1500,
        maxWaitMs: 8000,
      });

      // Rapid edits to 3 notes within 1s -> should NOT flush yet
      dev.vault.setFileText("a.md", "A1", true);
      await vi.advanceTimersByTimeAsync(500);
      dev.vault.setFileText("b.md", "B1", true);
      await vi.advanceTimersByTimeAsync(500);
      dev.vault.setFileText("c.md", "C1", true);
      expect(server.batchCalls).toBe(0);

      // Wait 1500ms after last edit -> single batched upload
      await vi.advanceTimersByTimeAsync(1500);
      await dev.engine.whenIdle();
      expect(server.batchCalls).toBe(1);
      expect(server.files.size).toBe(3);

      // Continuous edits every 1000ms -> debounce keeps resetting, maxWait forces flush at 8000ms
      for (let i = 0; i < 8; i++) {
        dev.vault.setFileText("a.md", `continuous-${i}`, true);
        await vi.advanceTimersByTimeAsync(1000);
      }
      await dev.engine.whenIdle();
      expect(server.batchCalls).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("deduplicates chunks on rename (0 chunk PUT uploads) and reports real chunk progress", async () => {
    const server = new MockEdgeSyncServer();
    const creds = await server.seedUser("alice", "super-secret-master-pass");
    const dev = await createDevice(server, creds, { deviceName: "mac" });

    // Create a ~1.1MB file (> 2 chunks of 512KB) with 3 distinct chunks
    const bigContent = "A".repeat(524_288) + "B".repeat(524_288) + "C".repeat(51_424);
    dev.vault.setFileText("docs/big.md", bigContent, true);
    await dev.engine.syncNow();

    expect(server.chunkPutCalls).toBe(3);
    const progressUpdates = dev.statuses
      .filter((s) => s.phase === "syncing" && s.progress)
      .map(
        (s) =>
          `${s.progress!.completedChunks}/${s.progress!.totalChunks}:${s.progress!.completedFiles}/${s.progress!.totalFiles}`
      );
    // Exact ready-file counting (zero ratio estimation): single 3-chunk file is 0/1 until all 3 chunks finish
    expect(progressUpdates).toEqual(["0/3:0/1", "1/3:0/1", "2/3:0/1", "3/3:1/1"]);

    // Rename the file without modifying content -> chunks already exist on server -> 0 chunk PUTs!
    const bytes = await dev.vault.readBinary("docs/big.md");
    await dev.vault.remove("docs/big.md");
    await dev.vault.writeBinary("docs/renamed.md", bytes);
    dev.engine.handleVaultRename("docs/big.md", "docs/renamed.md");
    await dev.engine.syncNow();

    expect(server.chunkPutCalls).toBe(3); // Zero additional chunk uploads!
  });

  it("silently 3-way merges non-overlapping edits on optimistic lock conflict", async () => {
    const server = new MockEdgeSyncServer();
    const creds = await server.seedUser("alice", "super-secret-master-pass");

    const devA = await createDevice(server, creds, { deviceName: "mac" });
    const devB = await createDevice(server, creds, { deviceName: "iphone", isMobile: true });

    const base = "Line 1\nLine 2\nLine 3\nLine 4\nLine 5\n";
    devA.vault.setFileText("notes/plan.md", base, true);
    await devA.engine.syncNow();
    await devB.engine.pullOnly();

    // Advance past internalWrite cooldown so local edits are recorded as user edits
    devA.advanceClock(1000);
    devB.advanceClock(1000);

    // Offline concurrent edits to DIFFERENT lines
    devA.vault.setFileText("notes/plan.md", "Line 1 (edited by A)\nLine 2\nLine 3\nLine 4\nLine 5\n", true);
    await devA.engine.syncNow(); // server rev advances

    devB.vault.setFileText("notes/plan.md", "Line 1\nLine 2\nLine 3\nLine 4\nLine 5 (edited by B)\n", true);
    await devB.engine.syncNow(); // hits optimistic lock conflict -> auto 3-way merge -> silent commit

    const expectedMerged = "Line 1 (edited by A)\nLine 2\nLine 3\nLine 4\nLine 5 (edited by B)\n";
    expect(devB.vault.getFileText("notes/plan.md")).toBe(expectedMerged);
    expect(devB.state.conflicts.length).toBe(0);

    // Dev A pulls and converges to the merged content
    await devA.engine.pullOnly();
    expect(devA.vault.getFileText("notes/plan.md")).toBe(expectedMerged);
  });

  it("writes .conflict-<device>.<ext> without dropping characters on same-line conflict", async () => {
    const server = new MockEdgeSyncServer();
    const creds = await server.seedUser("alice", "super-secret-master-pass");

    const devA = await createDevice(server, creds, { deviceName: "mac" });
    const devB = await createDevice(server, creds, { deviceName: "iphone", isMobile: true });

    devA.vault.setFileText("journal/today.md", "Title\nShared line\nFooter\n", true);
    await devA.engine.syncNow();
    await devB.engine.pullOnly();

    devA.advanceClock(1000);
    devB.advanceClock(1000);

    // Both edit the EXACT same line differently
    devA.vault.setFileText("journal/today.md", "Title\nRemote mac text\nFooter\n", true);
    await devA.engine.syncNow();

    devB.vault.setFileText("journal/today.md", "Title\nLocal iphone text\nFooter\n", true);
    await devB.engine.syncNow();

    // Neither side lost a single character
    expect(devB.vault.getFileText("journal/today.md")).toBe("Title\nRemote mac text\nFooter\n");
    expect(devB.vault.getFileText("journal/today.conflict-iphone.md")).toBe(
      "Title\nLocal iphone text\nFooter\n"
    );
    expect(devB.state.conflicts.length).toBe(1);
    expect(devB.state.conflicts[0].conflictPath).toBe("journal/today.conflict-iphone.md");
    expect(devB.engine.getStatus().phase).toBe("conflict");
  });

  it("preserves both sides as .conflict-<device>.<ext> for binary file conflicts", async () => {
    const server = new MockEdgeSyncServer();
    const creds = await server.seedUser("alice", "super-secret-master-pass");

    const devA = await createDevice(server, creds, { deviceName: "mac" });
    const devB = await createDevice(server, creds, { deviceName: "iphone", isMobile: true });

    await devA.vault.writeBinary("images/sketch.png", new Uint8Array([1, 2, 3, 4]));
    await devA.engine.syncNow();
    await devB.engine.pullOnly();

    devA.advanceClock(1000);
    devB.advanceClock(1000);

    await devA.vault.writeBinary("images/sketch.png", new Uint8Array([10, 20, 30, 40]));
    await devA.engine.syncNow();

    await devB.vault.writeBinary("images/sketch.png", new Uint8Array([99, 98, 97, 96]));
    await devB.engine.syncNow();

    expect(Array.from(await devB.vault.readBinary("images/sketch.png"))).toEqual([10, 20, 30, 40]);
    expect(Array.from(await devB.vault.readBinary("images/sketch.conflict-iphone.png"))).toEqual([
      99, 98, 97, 96,
    ]);
    expect(devB.state.conflicts.length).toBe(1);
  });

  it("skips >5MB attachments on mobile and NEVER emits remote soft-delete", async () => {
    const server = new MockEdgeSyncServer();
    const creds = await server.seedUser("alice", "super-secret-master-pass");

    const desktop = await createDevice(server, creds, { deviceName: "mac", isMobile: false });
    const mobile = await createDevice(server, creds, { deviceName: "iphone", isMobile: true });

    // Desktop uploads a 6MB attachment (allowed on desktop 20MB limit, exceeds mobile 5MB limit)
    const bigPdf = new Uint8Array(6 * 1024 * 1024);
    for (let i = 0; i < bigPdf.length; i += 4096) bigPdf[i] = i & 0xff;
    await desktop.vault.writeBinary("assets/report.pdf", bigPdf);
    await desktop.engine.syncNow();

    expect(server.files.size).toBe(1);
    const [serverRecordBefore] = Array.from(server.files.values());
    expect(serverRecordBefore.deleted).toBe(false);

    // Mobile pulls -> skips >5MB file, records in skippedPaths, does NOT download
    await mobile.engine.pullOnly();
    expect(await mobile.vault.exists("assets/report.pdf")).toBe(false);
    expect(mobile.state.skippedPaths["assets/report.pdf"]).toBeDefined();
    expect(mobile.state.skippedPaths["assets/report.pdf"].reason).toBe("oversize_remote");

    // Mobile scans local disk (where assets/report.pdf is absent) and syncs -> MUST NOT delete cloud copy!
    await mobile.engine.scanLocalChanges();
    await mobile.engine.syncNow();

    const [serverRecordAfter] = Array.from(server.files.values());
    expect(serverRecordAfter.deleted).toBe(false);
    expect(serverRecordAfter.rev).toBe(serverRecordBefore.rev);

    // Mobile also creates a 6MB local video, skips it, then deletes it -> never sends tombstone
    const bigVid = new Uint8Array(6 * 1024 * 1024);
    await mobile.vault.writeBinary("assets/clip.mp4", bigVid);
    await mobile.engine.syncNow();
    expect(mobile.state.skippedPaths["assets/clip.mp4"]?.reason).toBe("oversize_local");
    await mobile.vault.remove("assets/clip.mp4");
    await mobile.engine.syncNow();
    expect(server.files.size).toBe(1); // Only desktop's report.pdf exists on server
  });

  it("respects .obsidian sync toggle and ALWAYS enforces isHardExcludedPath", async () => {
    const server = new MockEdgeSyncServer();
    const creds = await server.seedUser("alice", "super-secret-master-pass");

    // Default: syncObsidianConfig = false
    const devOff = await createDevice(server, creds, {
      deviceName: "mac",
      syncObsidianConfig: false,
    });
    devOff.vault.setFileText(".obsidian/appearance.json", '{"theme":"minimal"}', true);
    devOff.vault.setFileText(".obsidian/workspace.json", '{"main":{}}', true);
    await devOff.engine.syncNow();
    expect(server.files.size).toBe(0);

    // Enabled: syncObsidianConfig = true -> syncs appearance.json, hard-excludes workspace/cache/lock/own data.json
    const devOn = await createDevice(server, creds, {
      deviceName: "mac2",
      syncObsidianConfig: true,
    });
    devOn.vault.setFileText(".obsidian/appearance.json", '{"theme":"minimal"}', true);
    devOn.vault.setFileText(".obsidian/workspace.json", '{"main":{}}', true);
    devOn.vault.setFileText(".obsidian/workspace-mobile.json", '{"mobile":{}}', true);
    devOn.vault.setFileText(".obsidian/cache/index.bin", "cache", true);
    devOn.vault.setFileText(".obsidian/plugins/obsidian-edge-sync/data.json", '{"token":"secret"}', true);
    devOn.vault.setFileText("notes/temp.lock", "lock", true);

    await devOn.engine.scanObsidianConfigChanges();
    await devOn.engine.syncNow();

    // ONLY .obsidian/appearance.json should have been uploaded!
    expect(server.files.size).toBe(1);

    // Pull on another enabled device and verify only appearance.json arrives
    const devPull = await createDevice(server, creds, {
      deviceName: "iphone",
      isMobile: true,
      syncObsidianConfig: true,
    });
    await devPull.engine.pullOnly();
    expect(devPull.vault.getFileText(".obsidian/appearance.json")).toBe('{"theme":"minimal"}');
    expect(await devPull.vault.exists(".obsidian/workspace.json")).toBe(false);
    expect(await devPull.vault.exists(".obsidian/workspace-mobile.json")).toBe(false);
    expect(await devPull.vault.exists(".obsidian/plugins/obsidian-edge-sync/data.json")).toBe(false);
  });

  it("pauses gracefully on auth_revoked without deleting any local notes and handles quota_exceeded", async () => {
    const server = new MockEdgeSyncServer();
    const creds = await server.seedUser("alice", "super-secret-master-pass");
    const dev = await createDevice(server, creds, { deviceName: "mac" });

    dev.vault.setFileText("important.md", "Keep me safe!", true);
    await dev.engine.syncNow();
    expect(server.files.size).toBe(1);

    // Admin resets user slot -> all tokens revoked
    server.revokedAll = true;
    dev.advanceClock(1000);
    dev.vault.setFileText("important.md", "Keep me safe! Edited offline.", true);
    await dev.engine.syncNow();

    expect(dev.engine.isPaused()).toBe(true);
    expect(dev.engine.getStatus().phase).toBe("auth_revoked");
    // Local file must be 100% preserved
    expect(dev.vault.getFileText("important.md")).toBe("Keep me safe! Edited offline.");

    // Quota exceeded test
    server.revokedAll = false;
    server.quotaBytes = 100; // tiny quota
    dev.engine.resume();
    dev.advanceClock(1000);
    dev.vault.setFileText("too-large-for-quota.md", "A".repeat(2048), true);
    await dev.engine.syncNow();
    expect(dev.engine.getStatus().phase).toBe("quota_exceeded");
    expect(dev.vault.getFileText("too-large-for-quota.md")).toBe("A".repeat(2048));
  });

  it("supports on-demand file sync history preview and 1-click restore", async () => {
    const server = new MockEdgeSyncServer();
    const creds = await server.seedUser("alice", "super-secret-master-pass");
    const dev = await createDevice(server, creds, { deviceName: "mac" });

    dev.vault.setFileText("essay.md", "Version 1\n", true);
    await dev.engine.syncNow();

    dev.advanceClock(1000);
    dev.vault.setFileText("essay.md", "Version 2\nMore words\n", true);
    await dev.engine.syncNow();

    const history = await dev.engine.getFileHistory("essay.md");
    expect(history.length).toBe(2);
    expect(history[0].rev).toBeGreaterThan(history[1].rev);

    const oldContent = await dev.engine.fetchHistoryContent(history[1]);
    expect(oldContent).toBe("Version 1\n");

    await dev.engine.restoreHistoryVersion("essay.md", history[1]);
    expect(dev.vault.getFileText("essay.md")).toBe("Version 1\n");

    const updatedHistory = await dev.engine.getFileHistory("essay.md");
    expect(updatedHistory.length).toBe(3);
  });

  it("resets sync cursor on reinit without deleting local notes and re-uploads all notes with new key", async () => {
    const server = new MockEdgeSyncServer();
    const oldCreds = await server.seedUser("alice", "old-password");
    const dev = await createDevice(server, oldCreds, { deviceName: "mac" });

    dev.vault.setFileText("notes/keep.md", "Local untouched note", true);
    await dev.engine.syncNow();
    expect(dev.state.lastRev).toBe(1);
    dev.state.skippedPaths["remote-big.pdf"] = {
      path: "remote-big.pdf",
      size: 10_000_000,
      reason: "oversize_remote",
      rev: 1,
      skippedAt: Date.now(),
    };

    // Simulate admin reset: server wiped & user re-initialized with new master password
    server.files.clear();
    server.chunks.clear();
    server.currentRev = 0;
    const newCreds = await server.seedUser("alice", "brand-new-password");

    dev.settings.token = newCreds.token;
    dev.settings.vaultKeyB64 = bytesToBase64Url(newCreds.vaultKey);
    dev.settings.salt = newCreds.salt;
    dev.settings.keyCheck = newCreds.keyCheck;
    dev.api.updateConfig({ token: newCreds.token });

    dev.engine.resetCursorForReinit();
    expect(dev.state.lastRev).toBe(0);
    expect(Object.keys(dev.state.files)).toEqual([]);
    expect(dev.state.skippedPaths["remote-big.pdf"]).toBeUndefined();
    expect(dev.vault.getFileText("notes/keep.md")).toBe("Local untouched note");

    // Re-scan local files and push entire local vault encrypted under new key
    await dev.engine.scanLocalChanges();
    await dev.engine.syncNow();
    expect(server.files.size).toBe(1);
  });

  it("preserves pending changes across transient push failures so subsequent retry uploads them", async () => {
    const server = new MockEdgeSyncServer();
    const creds = await server.seedUser("alice", "super-secret-master-pass");
    const dev = await createDevice(server, creds, { deviceName: "mac" });

    dev.vault.setFileText("notes/draft.md", "Important unsynced draft", true);
    server.failNextBatchError = {
      status: 503,
      code: "INTERNAL_ERROR",
      message: "Temporary edge outage",
    };

    await dev.engine.syncNow();
    expect(dev.engine.getStatus().phase).toBe("error");
    expect(server.files.size).toBe(0);
    // Uncommitted change MUST stay queued for the next retry
    expect(dev.engine.getPendingCount()).toBe(1);

    // Network/server recovers -> calling syncNow() retries without requiring another edit
    await dev.engine.syncNow();
    expect(dev.engine.getStatus().phase).toBe("idle");
    expect(server.files.size).toBe(1);
    expect(dev.engine.getPendingCount()).toBe(0);
  });

  it("never drops concurrent local syncNow during pullOnly or remote pullOnly during syncNow", async () => {
    const server = new MockEdgeSyncServer();
    const creds = await server.seedUser("alice", "super-secret-master-pass");
    const devA = await createDevice(server, creds, { deviceName: "mac" });
    const devB = await createDevice(server, creds, { deviceName: "iphone", isMobile: true });

    // Scenario 1: Local edit + syncNow arrives while pullOnly() is in flight
    let triggeredSyncDuringPull = false;
    server.onChangesRequest = () => {
      if (!triggeredSyncDuringPull) {
        triggeredSyncDuringPull = true;
        devA.vault.setFileText("notes/during-pull.md", "Created mid-pull", true);
        void devA.engine.syncNow();
      }
    };
    await devA.engine.pullOnly();
    await devA.engine.whenIdle();
    server.onChangesRequest = undefined;

    expect(server.files.size).toBe(1);
    await devB.engine.pullOnly();
    expect(devB.vault.getFileText("notes/during-pull.md")).toBe("Created mid-pull");

    // Scenario 2: Remote peer pushes and notifies pullOnly() while devA's syncNow() is in flight
    devA.advanceClock(1000);
    devB.advanceClock(1000);
    devA.vault.setFileText("notes/from-a.md", "From A", true);

    let triggeredPullDuringSync = false;
    server.onBatchRequest = async () => {
      if (!triggeredPullDuringSync) {
        triggeredPullDuringSync = true;
        // Another device commits a note concurrently and triggers pullOnly on devA
        devB.vault.setFileText("notes/from-b.md", "From B", true);
        await devB.engine.syncNow();
        void devA.engine.pullOnly();
      }
    };

    await devA.engine.syncNow();
    await devA.engine.whenIdle();
    server.onBatchRequest = undefined;

    expect(devA.vault.getFileText("notes/from-b.md")).toBe("From B");
  });

  it("uses 2 MiB adaptive chunks for >2 MiB files, prioritizes small notes, and lets new small notes preempt mid-transfer", async () => {
    const server = new MockEdgeSyncServer();
    const creds = await server.seedUser("alice", "super-secret-master-pass");
    const dev = await createDevice(server, creds, {
      deviceName: "mac",
      maxFileSizeMB: 200,
      chunkConcurrency: 1,
    });

    // Queue a 5 MiB binary file with 3 distinct 2 MiB chunks AND a small note together
    const bigBuf = new Uint8Array(5 * 1024 * 1024);
    for (let i = 0; i < bigBuf.length; i += 4096) {
      bigBuf[i] = ((i / 4096) ^ Math.floor(i / (2 * 1024 * 1024))) & 0xff;
    }
    await dev.vault.writeBinary("media/clip.bin", bigBuf);
    dev.vault.setFileText("notes/first-note.md", "Sync me first!", true);

    const commitOrder: number[] = [];
    let midTransferNoteInjected = false;
    server.onBatchRequest = (body) => {
      commitOrder.push(body.items.length);
    };
    server.onChunkPut = (_hash, putIdx) => {
      // Right after the first large-file chunk (putIdx === 2 because putIdx 1 was first-note.md),
      // user edits a brand-new small note mid-transfer!
      if (putIdx === 2 && !midTransferNoteInjected) {
        midTransferNoteInjected = true;
        dev.vault.setFileText("notes/urgent-mid-transfer.md", "Do not wait for video!", true);
      }
    };

    await dev.engine.syncNow();
    server.onBatchRequest = undefined;
    server.onChunkPut = undefined;

    // 1. first-note.md (1 chunk) + urgent-mid-transfer.md (1 chunk) + clip.bin (3 x 2 MiB chunks) = 5 total chunk PUTs!
    expect(server.chunkPutCalls).toBe(5);
    expect(server.files.size).toBe(3);

    // 2. Verify commit order: first-note.md committed first, urgent-mid-transfer.md preempted BEFORE clip.bin finished!
    expect(commitOrder.length).toBe(3);
    const clipRev = dev.state.files["media/clip.bin"].rev;
    const firstNoteRev = dev.state.files["notes/first-note.md"].rev;
    const urgentNoteRev = dev.state.files["notes/urgent-mid-transfer.md"].rev;
    expect(firstNoteRev).toBeLessThan(urgentNoteRev);
    expect(urgentNoteRev).toBeLessThan(clipRev);

    // 3. Large-transfer progress events exposed real stage, filename, and byte totals
    const largeProgress = dev.statuses
      .filter((s) => s.phase === "syncing" && s.progress?.isLargeTransfer)
      .map((s) => s.progress!);
    expect(largeProgress.some((p) => p.stage === "preparing" && p.currentFile === "media/clip.bin")).toBe(
      true
    );
    expect(largeProgress.some((p) => p.stage === "uploading" && (p.totalBytes ?? 0) === 5 * 1024 * 1024)).toBe(
      true
    );
  });

  it("retries transient chunk failures and commits large files independently for resumable bulk transfers", async () => {
    const server = new MockEdgeSyncServer();
    const creds = await server.seedUser("alice", "super-secret-master-pass");
    const dev = await createDevice(server, creds, {
      deviceName: "mac",
      maxFileSizeMB: 200,
      chunkConcurrency: 2,
      chunkMaxRetries: 2,
      chunkRetryBaseDelayMs: 0,
    });
    const peer = await createDevice(server, creds, {
      deviceName: "win",
      maxFileSizeMB: 200,
      chunkConcurrency: 2,
    });

    // Two large files: 3 MiB (2 chunks) and 5 MiB (3 chunks)
    const file1 = new Uint8Array(3 * 1024 * 1024);
    for (let i = 0; i < file1.length; i += 4096) file1[i] = 1;
    const file2 = new Uint8Array(5 * 1024 * 1024);
    for (let i = 0; i < file2.length; i += 4096) file2[i] = 2;

    await dev.vault.writeBinary("bulk/a.bin", file1);
    await dev.vault.writeBinary("bulk/b.bin", file2);

    // 1st chunk of file1 hits 1 transient 503 -> auto-retries and succeeds!
    // Then after file1 commits, file2's 2nd chunk fails persistently (3 x 503 exceeds maxRetries=2)
    server.failNextChunkPutErrors.push({
      status: 503,
      code: "INTERNAL_ERROR",
      message: "Transient glitch",
    });

    let injectedFile2Outage = false;
    server.onBatchRequest = () => {
      // Once file1 (a.bin) commits, simulate sustained outage mid-way through file2 (b.bin)
      if (!injectedFile2Outage) {
        injectedFile2Outage = true;
        // Let 1 chunk of b.bin upload, then fail the next 3 PUTs
        let bChunksSeen = 0;
        server.onChunkPut = () => {
          bChunksSeen++;
          if (bChunksSeen === 2) {
            server.failNextChunkPutErrors.push(
              { status: 503, code: "INTERNAL_ERROR", message: "Outage 1" },
              { status: 503, code: "INTERNAL_ERROR", message: "Outage 2" },
              { status: 503, code: "INTERNAL_ERROR", message: "Outage 3" }
            );
          }
        };
      }
    };

    await dev.engine.syncNow();
    server.onBatchRequest = undefined;
    server.onChunkPut = undefined;
    server.failNextChunkPutErrors.length = 0;

    // file1 (a.bin) MUST already be committed safely despite file2 failing!
    expect(dev.state.files["bulk/a.bin"]?.rev).toBe(1);
    expect(dev.state.files["bulk/b.bin"]).toBeUndefined();
    expect(dev.engine.getPendingCount()).toBe(1); // Only b.bin remains pending

    // Resume sync: already-uploaded chunk(s) of b.bin are deduplicated (0 wasted re-upload!)
    const putsBeforeResume = server.chunkPutCalls;
    await dev.engine.syncNow();
    expect(dev.state.files["bulk/b.bin"]?.rev).toBe(2);
    expect(dev.engine.getPendingCount()).toBe(0);
    // b.bin has 3 chunks total, at least 1 already uploaded before outage -> resumed upload sent < 3 chunks
    expect(server.chunkPutCalls - putsBeforeResume).toBeLessThan(3);

    // Peer downloads both large files via concurrent decrypting pipeline accurately
    await peer.engine.pullOnly();
    const pulledA = await peer.vault.readBinary("bulk/a.bin");
    const pulledB = await peer.vault.readBinary("bulk/b.bin");
    expect(pulledA.byteLength).toBe(file1.byteLength);
    expect(pulledB.byteLength).toBe(file2.byteLength);
    expect(pulledA[0]).toBe(1);
    expect(pulledB[0]).toBe(2);
  });
});
