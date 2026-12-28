import { describe, expect, it } from "vitest";
import { bytesToBase64Url, createKeyCheck, randomBytes } from "@edge-sync/protocol";
import { EdgeSyncApiClient } from "../src/api-client";
import {
  createDevicePairingSession,
  loginWithMasterPassword,
  PairingExpiredError,
  PasswordCheckError,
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

    // 3. Valid password + valid keyCheck succeeds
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
  });

  it("creates 3-minute pairing QR + deep link and redeems once on new device", async () => {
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

    const pairing = await createDevicePairingSession(apiA, settingsA);
    expect(pairing.deepLinkUrl.startsWith("obsidian://edge-sync-pair?payload=")).toBe(true);
    expect(pairing.qrSvg).toContain("<svg");
    expect(pairing.qrSvg).toContain("<path");
    expect(pairing.expiresAt).toBeGreaterThan(Date.now());

    // New device redeems deep link
    const apiB = new EdgeSyncApiClient({ serverUrl: "" }, server);
    const credsB = await redeemPairingPayload(apiB, pairing.deepLinkUrl, "iphone");
    expect(credsB.username).toBe("alice");
    expect(credsB.vaultKeyB64).toBe(settingsA.vaultKeyB64);

    // Reusing the same one-time code fails immediately
    await expect(redeemPairingPayload(apiB, pairing.deepLinkUrl, "ipad")).rejects.toThrow(
      PairingExpiredError
    );

    // Failed pairing/login on an already-paired API client MUST NOT wipe its active token
    await expect(redeemPairingPayload(apiA, pairing.deepLinkUrl, "mac")).rejects.toThrow(
      PairingExpiredError
    );
    await expect(
      loginWithMasterPassword(apiA, "https://sync.example.workers.dev", "alice", "wrong-pass", "mac")
    ).rejects.toThrow(PasswordCheckError);
    // Existing active session on apiA still works seamlessly without 401!
    const changes = await apiA.getChanges(0);
    expect(changes.currentRev).toBe(0);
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
});
