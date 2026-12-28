import { describe, expect, it } from 'vitest';
import {
  PAIRING_TTL_MS,
  PAIRING_TTL_SECONDS,
  buildPairingDeepLink,
  buildPairingLandingUrl,
  bytesToBase64Url,
  decodePairingPayload,
  encodePairingPayload,
  isApiErrorResponse,
  parseAnyPairingInput,
  parsePairingDeepLink,
  parsePairingLandingUrl,
  parseWsMessage,
  randomBytes,
  serializeWsMessage,
  type ApiErrorResponse,
} from '../src/index.js';

describe('Pairing payload codec, 5-minute TTL & zero-knowledge landing URLs', () => {
  it('uses a 5-minute (300 seconds) pairing TTL', () => {
    expect(PAIRING_TTL_SECONDS).toBe(300);
    expect(PAIRING_TTL_MS).toBe(300_000);
  });

  it('builds and parses zero-knowledge HTTPS landing URLs with #k= strictly in hash fragment', () => {
    const vaultKeyB64 = bytesToBase64Url(randomBytes(32));
    const landingUrl = buildPairingLandingUrl({
      serverUrl: 'https://sync.example.workers.dev/',
      pairingCode: 'A7K9-M2P4',
      vaultKey: vaultKeyB64,
      username: 'alice@example.com',
    });

    const parsedUrl = new URL(landingUrl);
    expect(parsedUrl.origin).toBe('https://sync.example.workers.dev');
    expect(parsedUrl.pathname).toBe('/p/A7K9-M2P4');
    // Crucial zero-knowledge guarantee: vaultKey never appears in path or query string
    expect(parsedUrl.search).toBe('');
    expect(parsedUrl.pathname).not.toContain(vaultKeyB64);
    expect(parsedUrl.hash).toBe(
      `#k=${encodeURIComponent(vaultKeyB64)}&u=${encodeURIComponent('alice@example.com')}`,
    );

    const decoded = parsePairingLandingUrl(landingUrl);
    expect(decoded).toEqual({
      version: 1,
      serverUrl: 'https://sync.example.workers.dev',
      pairingCode: 'A7K9-M2P4',
      vaultKey: vaultKeyB64,
      username: 'alice@example.com',
    });

    // Without optional username
    const minimalUrl = buildPairingLandingUrl({
      serverUrl: 'https://sync.example.workers.dev',
      pairingCode: 'CODE1234',
      vaultKey: vaultKeyB64,
    });
    expect(new URL(minimalUrl).hash).toBe(`#k=${encodeURIComponent(vaultKeyB64)}`);
    expect(parsePairingLandingUrl(minimalUrl)).toEqual({
      version: 1,
      serverUrl: 'https://sync.example.workers.dev',
      pairingCode: 'CODE1234',
      vaultKey: vaultKeyB64,
    });
  });

  it('parses all 3 pairing formats seamlessly through parseAnyPairingInput', () => {
    const vaultKeyB64 = bytesToBase64Url(randomBytes(32));

    // Format 1: HTTPS landing URL
    const landingUrl = buildPairingLandingUrl({
      serverUrl: 'https://edge.example.com',
      pairingCode: 'PAIR-1111',
      vaultKey: vaultKeyB64,
      username: 'alice',
    });

    // Format 2: obsidian:// deep link
    const deepLink = buildPairingDeepLink({
      serverUrl: 'https://edge.example.com',
      pairingCode: 'PAIR-1111',
      vaultKey: vaultKeyB64,
      username: 'alice',
    });

    // Format 3: bare compact edgesync1:... pairing code
    const bareCode = encodePairingPayload({
      serverUrl: 'https://edge.example.com',
      pairingCode: 'PAIR-1111',
      vaultKey: vaultKeyB64,
      username: 'alice',
    });

    const expected = {
      version: 1 as const,
      serverUrl: 'https://edge.example.com',
      pairingCode: 'PAIR-1111',
      vaultKey: vaultKeyB64,
      username: 'alice',
    };

    expect(parseAnyPairingInput(landingUrl)).toEqual(expected);
    expect(parseAnyPairingInput(deepLink)).toEqual(expected);
    expect(parseAnyPairingInput(bareCode)).toEqual(expected);
    expect(decodePairingPayload(landingUrl)).toEqual(expected);

    // Mobile clipboard resilience: zero-width chars, share text wrapper, ?lang=, %23 hash, &amp;, line breaks
    const withZeroWidth = `\u200B\uFEFF${landingUrl}\u200B`;
    expect(parseAnyPairingInput(withZeroWidth)).toEqual(expected);

    const wrappedShareText = `Edge Sync 配对链接：\n「${landingUrl}」。`;
    expect(parseAnyPairingInput(wrappedShareText)).toEqual(expected);

    const encodedHashUrl = landingUrl.replace('#', '%23').replace('&', '&amp;');
    expect(parseAnyPairingInput(encodedHashUrl)).toEqual(expected);

    const withLangQuery = landingUrl.replace('#', '?lang=zh-CN#');
    expect(parseAnyPairingInput(withLangQuery)).toEqual(expected);
  });

  it('roundtrips compact QR pairing payload with optional vaultKey and sessionToken', () => {
    const vaultKeyB64 = bytesToBase64Url(randomBytes(32));
    const encoded = encodePairingPayload({
      serverUrl: 'https://sync.example.workers.dev/',
      pairingCode: 'A7K9-M2P4',
      username: 'alice',
      vaultKey: vaultKeyB64,
      sessionToken: 'tok_live_123456',
      expiresAt: 1735344300000,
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
      expiresAt: 1735344300000,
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

  it('rejects invalid serverUrl, landing URL path, or wrong vaultKey byte length', () => {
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

    expect(() =>
      buildPairingLandingUrl({
        serverUrl: 'https://ok.example.com',
        pairingCode: '123456',
        vaultKey: bytesToBase64Url(new Uint8Array(16)),
      }),
    ).toThrow();

    expect(() =>
      parsePairingLandingUrl('https://ok.example.com/not-p/123456#k=abc'),
    ).toThrow();

    expect(() => parseAnyPairingInput('random-garbage')).toThrow();
  });

  it('supports RATE_LIMITED error responses with retryAfterSeconds', () => {
    const resp: ApiErrorResponse = {
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many attempts',
        retryAfterSeconds: 120,
      },
    };
    expect(isApiErrorResponse(resp)).toBe(true);
    expect(resp.error.retryAfterSeconds).toBe(120);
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
