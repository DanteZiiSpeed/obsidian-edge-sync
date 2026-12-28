import { describe, expect, it } from 'vitest';
import {
  buildPairingDeepLink,
  bytesToBase64Url,
  decodePairingPayload,
  encodePairingPayload,
  parsePairingDeepLink,
  parseWsMessage,
  randomBytes,
  serializeWsMessage,
} from '../src/index.js';

describe('Pairing payload codec & deep link handling', () => {
  it('roundtrips compact QR pairing payload with optional vaultKey and sessionToken', () => {
    const vaultKeyB64 = bytesToBase64Url(randomBytes(32));
    const encoded = encodePairingPayload({
      serverUrl: 'https://sync.example.workers.dev/',
      pairingCode: 'A7K9-M2P4',
      username: 'alice',
      vaultKey: vaultKeyB64,
      sessionToken: 'tok_live_123456',
      expiresAt: 1735344180000,
    });

    expect(encoded.startsWith('edgesync1:')).toBe(true);

    const decoded = decodePairingPayload(encoded);
    expect(decoded).toEqual({
      version: 1,
      serverUrl: 'https://sync.example.workers.dev',
      pairingCode: 'A7K9-M2P4',
      username: 'alice',
      vaultKey: vaultKeyB64,
      sessionToken: 'tok_live_123456',
      expiresAt: 1735344180000,
    });
  });

  it('builds and parses obsidian://edge-sync-pair deep links and handler param maps', () => {
    const deepLink = buildPairingDeepLink({
      serverUrl: 'https://edge.example.com',
      pairingCode: 'XYZ123',
      username: 'bob',
    });

    expect(deepLink.startsWith('obsidian://edge-sync-pair?payload=')).toBe(true);

    // Full URL parsing
    const fromUrl = parsePairingDeepLink(deepLink);
    expect(fromUrl.serverUrl).toBe('https://edge.example.com');
    expect(fromUrl.pairingCode).toBe('XYZ123');
    expect(fromUrl.username).toBe('bob');

    // Also works directly through decodePairingPayload
    expect(decodePairingPayload(deepLink)).toEqual(fromUrl);

    // Obsidian registerObsidianProtocolHandler passes decoded query params object
    const parsedUrl = new URL(deepLink);
    const paramMap = { payload: parsedUrl.searchParams.get('payload') ?? undefined };
    expect(parsePairingDeepLink(paramMap)).toEqual(fromUrl);

    // Direct query params fallback
    const direct = parsePairingDeepLink({
      server: 'https://edge.example.com/',
      code: 'SHORT99',
    });
    expect(direct).toEqual({
      version: 1,
      serverUrl: 'https://edge.example.com',
      pairingCode: 'SHORT99',
    });
  });

  it('rejects invalid serverUrl or wrong vaultKey byte length', () => {
    expect(() =>
      encodePairingPayload({
        serverUrl: 'ftp://not-http.example.com',
        pairingCode: '123456',
      }),
    ).toThrow();

    expect(() =>
      encodePairingPayload({
        serverUrl: 'https://ok.example.com',
        pairingCode: '123456',
        vaultKey: bytesToBase64Url(new Uint8Array(16)), // must be 32 bytes
      }),
    ).toThrow();
  });
});

describe('WebSocket frame parser & serializer', () => {
  it('serializes and parses all supported WebSocket message frames', () => {
    const frames = [
      { type: 'sync_notify' as const, rev: 42, sourceDeviceId: 'dev-1', timestamp: 1700000000 },
      { type: 'ping' as const, ts: 123 },
      { type: 'pong' as const, ts: 123 },
      {
        type: 'quota_exceeded' as const,
        usedBytes: 1024,
        quotaBytes: 1000,
        message: 'Quota exceeded',
      },
      {
        type: 'auth_revoked' as const,
        reason: 'admin_reset' as const,
        message: 'Account was reset by administrator',
      },
    ];

    for (const frame of frames) {
      const parsed = parseWsMessage(serializeWsMessage(frame));
      expect(parsed).toEqual(frame);
    }
  });

  it('returns null for malformed or unknown WebSocket frames', () => {
    expect(parseWsMessage('not-json')).toBeNull();
    expect(parseWsMessage('{}')).toBeNull();
    expect(parseWsMessage('{"type":"unknown_event"}')).toBeNull();
    expect(parseWsMessage('{"type":"sync_notify","rev":"bad"}')).toBeNull();
  });
});
