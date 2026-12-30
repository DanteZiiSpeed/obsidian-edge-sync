import { describe, expect, it, vi } from "vitest";
import { bytesToBase64Url, createKeyCheck, randomBytes } from "@edge-sync/protocol";
import { EdgeSyncApiClient } from "../src/api-client";
import {
  createDevicePairingSession,
  loginWithMasterPassword,
  PairingExpiredError,
  PasswordCheckError,
  RateLimitError,
  redeemPairingPayload,
} from "../src/auth";
import { generateQrMatrix, renderQrSvg } from "../src/qr";
import { RealtimeClient, type WebSocketLike } from "../src/realtime";
import { createDefaultSettings } from "../src/types";
import { MockEdgeSyncServer } from "./helpers";

describe("Auth, keyCheck interception, QR pairing & RealtimeClient", () => {
  it("immediately rejects wrong master password and mismatched keyCheck before decryption", async () => {
    const server = new MockEdgeSyncServer();
    await server.seedUser("alice", "correct-horse-battery-staple");

    const api = new EdgeSyncApiClient({ serverUrl: "https://sync.example.workers.dev" }, server);

    // 1. Wrong password fails authentication
    await expect(
      loginWithMasterPassword(api, "https://sync.example.workers.dev", "alice", "wrong-password", "mac")
    ).rejects.toThrow(PasswordCheckError);

    // 2. Even if server returns 200 with a mismatched keyCheck, client rejects immediately
    const rogueKey = randomBytes(32);
    server.tamperKeyCheck = await createKeyCheck(rogueKey);
    await expect(
      loginWithMasterPassword(
        api,
        "https://sync.example.workers.dev",
        "alice",
        "correct-horse-battery-staple",
        "mac"
      )
    ).rejects.toThrow(PasswordCheckError);

    // 3. Valid password + valid keyCheck succeeds and requests a long-lived device session
    server.tamperKeyCheck = null;
    const creds = await loginWithMasterPassword(
      api,
      "https://sync.example.workers.dev",
      "alice",
      "correct-horse-battery-staple",
      "mac"
    );
    expect(creds.username).toBe("alice");
    expect(creds.token).toBeTruthy();
    expect(creds.vaultKeyB64).toBeTruthy();
    expect(server.lastLoginPayload?.sessionKind).toBe("device");

    // Logout revokes token on server
    const authedApi = new EdgeSyncApiClient(
      { serverUrl: creds.serverUrl, token: creds.token, deviceId: creds.deviceId },
      server
    );
    await authedApi.logout();
    expect(server.logoutCalls).toBe(1);
    expect(server.tokens.has(creds.token)).toBe(false);
  });

  it("creates 5-minute HTTPS landing QR and redeems all 3 pairing formats (HTTPS, deep link, raw code)", async () => {
    const server = new MockEdgeSyncServer();
    const seeded = await server.seedUser("alice", "correct-horse-battery-staple");

    const apiA = new EdgeSyncApiClient(
      { serverUrl: "https://sync.example.workers.dev", token: seeded.token, deviceId: "dev-a" },
      server
    );
    const settingsA = {
      ...createDefaultSettings(false),
      serverUrl: "https://sync.example.workers.dev",
      username: "alice",
      token: seeded.token,
      vaultKeyB64: bytesToBase64Url(seeded.vaultKey),
    };

    // Format 1: Zero-knowledge HTTPS landing URL (`https://.../p/<code>#k=<vaultKey>&u=<username>`)
    const pairing1 = await createDevicePairingSession(apiA, settingsA);
    expect(pairing1.landingUrl.startsWith("https://sync.example.workers.dev/p/")).toBe(true);
    expect(pairing1.landingUrl).toContain(`#k=${encodeURIComponent(settingsA.vaultKeyB64)}`);
    expect(pairing1.landingUrl).toContain("&u=alice");
    expect(pairing1.deepLinkUrl.startsWith("obsidian://edge-sync-pair?payload=")).toBe(true);
    expect(pairing1.rawPairingCode.startsWith("edgesync1:")).toBe(true);
    expect(pairing1.qrSvg).toContain("<svg");
    expect(pairing1.qrSvg).toContain("<path");
    expect(pairing1.expiresAt).toBeGreaterThan(Date.now() + 240_000);

    const apiB = new EdgeSyncApiClient({ serverUrl: "" }, server);
    const credsFromLanding = await redeemPairingPayload(apiB, pairing1.landingUrl, "iphone");
    expect(credsFromLanding.username).toBe("alice");
    expect(credsFromLanding.vaultKeyB64).toBe(settingsA.vaultKeyB64);

    // Format 2: Obsidian deep link (`obsidian://edge-sync-pair?payload=...`)
    const pairing2 = await createDevicePairingSession(apiA, settingsA);
    const credsFromDeepLink = await redeemPairingPayload(apiB, pairing2.deepLinkUrl, "ipad");
    expect(credsFromDeepLink.username).toBe("alice");
    expect(credsFromDeepLink.vaultKeyB64).toBe(settingsA.vaultKeyB64);

    // Format 3: Compact raw pairing code (`edgesync1:...`)
    const pairing3 = await createDevicePairingSession(apiA, settingsA);
    const credsFromRaw = await redeemPairingPayload(apiB, pairing3.rawPairingCode, "android");
    expect(credsFromRaw.username).toBe("alice");
    expect(credsFromRaw.vaultKeyB64).toBe(settingsA.vaultKeyB64);

    // Reusing a consumed one-time code fails immediately
    await expect(redeemPairingPayload(apiB, pairing1.landingUrl, "ipad")).rejects.toThrow(
      PairingExpiredError
    );

    // Failed pairing/login on an already-paired API client MUST NOT wipe its active token
    await expect(redeemPairingPayload(apiA, pairing1.landingUrl, "mac")).rejects.toThrow(
      PairingExpiredError
    );
    await expect(
      loginWithMasterPassword(apiA, "https://sync.example.workers.dev", "alice", "wrong-pass", "mac")
    ).rejects.toThrow(PasswordCheckError);
    // Existing active session on apiA still works seamlessly without 401!
    const changes = await apiA.getChanges(0);
    expect(changes.currentRev).toBe(0);
  });

  it("propagates 429 RATE_LIMITED retryAfterSeconds on login and pairing exchange", async () => {
    const server = new MockEdgeSyncServer();
    const seeded = await server.seedUser("alice", "correct-horse-battery-staple");
    const api = new EdgeSyncApiClient(
      { serverUrl: "https://sync.example.workers.dev", token: seeded.token, deviceId: "dev-a" },
      server
    );
    const settingsA = {
      ...createDefaultSettings(false),
      serverUrl: "https://sync.example.workers.dev",
      username: "alice",
      token: seeded.token,
      vaultKeyB64: bytesToBase64Url(seeded.vaultKey),
    };
    const pairing = await createDevicePairingSession(api, settingsA);

    // JSON body retryAfterSeconds
    server.rateLimitRetryAfter = 120;
    server.rateLimitHeaderOnly = false;
    try {
      await loginWithMasterPassword(
        api,
        "https://sync.example.workers.dev",
        "alice",
        "correct-horse-battery-staple",
        "mac",
        "en"
      );
      expect.unreachable("Expected RateLimitError");
    } catch (err) {
      expect(err).toBeInstanceOf(RateLimitError);
      expect((err as RateLimitError).retryAfterSeconds).toBe(120);
      expect((err as RateLimitError).message).toContain("120");
    }

    // Retry-After header fallback on pairing exchange
    server.rateLimitRetryAfter = 45;
    server.rateLimitHeaderOnly = true;
    try {
      await redeemPairingPayload(api, pairing.landingUrl, "iphone", "zh-CN");
      expect.unreachable("Expected RateLimitError");
    } catch (err) {
      expect(err).toBeInstanceOf(RateLimitError);
      expect((err as RateLimitError).retryAfterSeconds).toBe(45);
      expect((err as RateLimitError).message).toContain("45");
    }
  });

  it("generates valid spec-compliant QR matrix and SVG for pairing payloads", () => {
    const sampleUrl =
      "obsidian://edge-sync-pair?payload=edgesync1:eyJ2ZXJzaW9uIjoxLCJzZXJ2ZXJVcmwiOiJodHRwczovL3N5bmMuZXhhbXBsZS53b3JrZXJzLmRldiIsInBhaXJpbmdDb2RlIjoiQUJDMTIzIiwidmF1bHRLZXkiOiJBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBIn0";
    const matrix = generateQrMatrix(sampleUrl);
    expect(matrix.version).toBeGreaterThanOrEqual(7);
    expect(matrix.size).toBe(matrix.version * 4 + 17);
    // Top-left finder pattern outer dark corners
    expect(matrix.modules[0]).toBe(1);
    expect(matrix.modules[6]).toBe(1);
    expect(matrix.modules[6 * matrix.size]).toBe(1);
    // Center 3x3 dark block of top-left finder
    expect(matrix.modules[3 * matrix.size + 3]).toBe(1);

    const svg = renderQrSvg(sampleUrl);
    expect(svg).toMatch(/^<svg[^>]+viewBox="0 0 \d+ \d+"/);
    expect(svg).toContain('fill="#111111"');
  });

  it("handles WebSocket sync_notify, self-echo filtering, auth_revoked stop, and mobile reconnectNow", () => {
    const sockets: Array<{
      url: string;
      sent: string[];
      readyState: number;
      onopen: ((ev: unknown) => void) | null;
      onmessage: ((ev: { data: unknown }) => void) | null;
      onerror: ((ev: unknown) => void) | null;
      onclose: ((ev: { code?: number; reason?: string }) => void) | null;
      send(data: string): void;
      close(): void;
    }> = [];

    const notifies: number[] = [];
    let revokedCount = 0;

    const client = new RealtimeClient({
      serverUrl: "https://sync.example.workers.dev",
      token: "tok-1",
      deviceId: "dev-iphone",
      wsFactory: (url: string): WebSocketLike => {
        const sock = {
          url,
          sent: [] as string[],
          readyState: 1,
          onopen: null as ((ev: unknown) => void) | null,
          onmessage: null as ((ev: { data: unknown }) => void) | null,
          onerror: null as ((ev: unknown) => void) | null,
          onclose: null as ((ev: { code?: number; reason?: string }) => void) | null,
          send(data: string) {
            this.sent.push(data);
          },
          close() {
            this.readyState = 3;
          },
        };
        sockets.push(sock);
        return sock;
      },
      callbacks: {
        onSyncNotify: (msg) => notifies.push(msg.rev),
        onQuotaExceeded: () => {},
        onAuthRevoked: () => revokedCount++,
      },
    });

    client.connect();
    expect(sockets.length).toBe(1);
    expect(sockets[0].url).toContain("wss://sync.example.workers.dev/api/vault/ws?");
    sockets[0].onopen?.({});

    // Self-echo sync_notify ignored
    sockets[0].onmessage?.({
      data: JSON.stringify({ type: "sync_notify", rev: 5, sourceDeviceId: "dev-iphone" }),
    });
    expect(notifies).toEqual([]);

    // Remote device sync_notify delivered
    sockets[0].onmessage?.({
      data: JSON.stringify({ type: "sync_notify", rev: 6, sourceDeviceId: "dev-mac" }),
    });
    expect(notifies).toEqual([6]);

    // Mobile foreground resume pings live socket
    client.reconnectNow();
    expect(sockets[0].sent.some((s) => s.includes('"type":"ping"'))).toBe(true);

    // auth_revoked permanently halts reconnect
    sockets[0].onmessage?.({
      data: JSON.stringify({ type: "auth_revoked", reason: "admin_reset" }),
    });
    expect(revokedCount).toBe(1);
    client.reconnectNow();
    expect(sockets.length).toBe(1); // Did NOT open a new socket after revocation

    client.dispose();
  });

  it("recovers half-open zombie WebSocket via pong timeout watchdog and triggers onReconnect", async () => {
    vi.useFakeTimers();
    try {
      const sockets: Array<{
        readyState: number;
        sent: string[];
        closed: boolean;
        onopen: ((ev: unknown) => void) | null;
        onmessage: ((ev: { data: unknown }) => void) | null;
        onerror: ((ev: unknown) => void) | null;
        onclose: ((ev: { code?: number; reason?: string }) => void) | null;
        send(data: string): void;
        close(): void;
      }> = [];

      let reconnectEvents = 0;
      const client = new RealtimeClient({
        serverUrl: "https://sync.example.workers.dev",
        token: "tok-1",
        deviceId: "dev-mac",
        pingIntervalMs: 1_000,
        pongTimeoutMs: 500,
        wsFactory: (): WebSocketLike => {
          const sock = {
            readyState: 1,
            sent: [] as string[],
            closed: false,
            onopen: null as ((ev: unknown) => void) | null,
            onmessage: null as ((ev: { data: unknown }) => void) | null,
            onerror: null as ((ev: unknown) => void) | null,
            onclose: null as ((ev: { code?: number; reason?: string }) => void) | null,
            send(data: string) {
              this.sent.push(data);
            },
            close() {
              this.closed = true;
              this.readyState = 3;
            },
          };
          sockets.push(sock);
          return sock;
        },
        callbacks: {
          onSyncNotify: () => {},
          onQuotaExceeded: () => {},
          onAuthRevoked: () => {},
          onReconnect: () => {
            reconnectEvents++;
          },
        },
      });

      client.connect();
      expect(sockets.length).toBe(1);
      sockets[0].onopen?.({});
      expect(client.isConnected()).toBe(true);
      expect(reconnectEvents).toBe(0);

      // Healthy ping/pong cycle keeps socket alive
      await vi.advanceTimersByTimeAsync(1_000);
      expect(sockets[0].sent.length).toBe(1);
      sockets[0].onmessage?.({ data: JSON.stringify({ type: "pong", ts: 1 }) });
      await vi.advanceTimersByTimeAsync(600);
      expect(sockets.length).toBe(1);

      // Half-open zombie state: ping sent, server never replies with pong -> forced reconnect after 500ms
      await vi.advanceTimersByTimeAsync(400); // next ping at 2000ms
      expect(sockets[0].sent.length).toBe(2);
      await vi.advanceTimersByTimeAsync(500);
      expect(sockets[0].closed).toBe(true);
      expect(sockets.length).toBe(2);

      // New socket opens -> onReconnect fires so missed sync_notify changes are pulled!
      sockets[1].onopen?.({});
      expect(reconnectEvents).toBe(1);
      expect(client.isConnected()).toBe(true);

      // During active bulk transfer, HTTP chunk activity prevents false pong timeout disconnects
      client.setBulkTransferActive(true);
      await vi.advanceTimersByTimeAsync(1_000); // ping fires at 3500ms
      client.noteExternalNetworkActivity();
      await vi.advanceTimersByTimeAsync(600);
      expect(sockets.length).toBe(2); // Did NOT falsely disconnect under uplink saturation!
      client.setBulkTransferActive(false);

      client.dispose();
    } finally {
      vi.useRealTimers();
    }
  });
});
