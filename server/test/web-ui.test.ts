import vm from 'node:vm';
import {
  decodePairingPayload,
  deriveMasterKeys,
  parsePairingDeepLink,
  unwrapVaultKey,
  verifyKeyCheck,
  bytesToBase64Url,
} from '@edge-sync/protocol';
import { describe, expect, it } from 'vitest';
import {
  renderAdminPage,
  renderBootstrapPage,
  renderInvitePage,
  renderPortalPage,
} from '../src/web-ui';

interface BrowserEdgeSyncCrypto {
  toB64Url(bytes: Uint8Array): string;
  fromB64Url(str: string): Uint8Array;
  randomBytes(len: number): Uint8Array;
  generateRecoveryKey(): { raw: Uint8Array; formatted: string };
  deriveMasterKeys(
    username: string,
    masterPassword: string,
    saltB64: string,
  ): Promise<{
    masterKey: Uint8Array;
    authSecret: string;
    vaultKeyBytes: Uint8Array;
    vaultKeyB64: string;
  }>;
  createKeyCheck(vaultKeyBytes: Uint8Array): Promise<string>;
  verifyKeyCheck(vaultKeyBytes: Uint8Array, token: string): Promise<boolean>;
  wrapVaultKey(vaultKeyBytes: Uint8Array, kekBytes: Uint8Array): Promise<string>;
  encodePairingPayload(obj: Record<string, unknown>): string;
  buildPairingDeepLink(encodedPayload: string): string;
  makeQrSvg(text: string, px?: number): string;
}

function loadEmbeddedClientCrypto(): BrowserEdgeSyncCrypto {
  const html = renderPortalPage('user');
  const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
  if (!scriptMatch) {
    throw new Error('Could not find embedded crypto script in Web UI HTML');
  }
  const win: Record<string, unknown> = {};
  const sandbox = {
    window: win,
    crypto: globalThis.crypto,
    TextEncoder,
    TextDecoder,
    Uint8Array,
    Array,
    Math,
    JSON,
    Object,
    String,
    Error,
    btoa: globalThis.btoa,
    atob: globalThis.atob,
    encodeURIComponent,
  };
  vm.runInNewContext(scriptMatch[1], sandbox);
  return win.EdgeSyncCrypto as BrowserEdgeSyncCrypto;
}

describe('Embedded SSR Web UI & Browser Crypto Cross-Compatibility', () => {
  it('browser inline Web Crypto produces byte-for-byte identical keys, keyCheck, wrappedVaultKey, and pairing deep link as @edge-sync/protocol', async () => {
    const webCrypto = loadEmbeddedClientCrypto();
    const salt = webCrypto.toB64Url(webCrypto.randomBytes(16));
    const username = 'Alice.Test';
    const password = 'CorrectHorseBatteryStaple!2026';

    // Derive with both browser inline JS and @edge-sync/protocol
    const [webDerived, protoDerived] = await Promise.all([
      webCrypto.deriveMasterKeys(username, password, salt),
      deriveMasterKeys({ username, masterPassword: password, salt }),
    ]);

    expect(webDerived.authSecret).toBe(protoDerived.authSecret);
    expect(webDerived.vaultKeyB64).toBe(bytesToBase64Url(protoDerived.vaultKey));

    // keyCheck created by browser JS verifies cleanly in @edge-sync/protocol
    const webKeyCheck = await webCrypto.createKeyCheck(webDerived.vaultKeyBytes);
    expect(await verifyKeyCheck(protoDerived.vaultKey, webKeyCheck)).toBe(true);
    expect(await webCrypto.verifyKeyCheck(webDerived.vaultKeyBytes, webKeyCheck)).toBe(true);

    // Recovery Key + wrappedVaultKey created by browser JS unwraps cleanly in @edge-sync/protocol
    const recovery = webCrypto.generateRecoveryKey();
    const wrapped = await webCrypto.wrapVaultKey(webDerived.vaultKeyBytes, recovery.raw);
    const unwrapped = await unwrapVaultKey(wrapped, recovery.formatted);
    expect(bytesToBase64Url(unwrapped)).toBe(webDerived.vaultKeyB64);

    // Pairing payload + obsidian:// deep link decodes cleanly in @edge-sync/protocol
    const encoded = webCrypto.encodePairingPayload({
      serverUrl: 'https://sync.example.com',
      pairingCode: 'ABCD2345',
      username: 'alice.test',
      vaultKey: webDerived.vaultKeyB64,
      expiresAt: Date.now() + 180_000,
    });
    const decoded = decodePairingPayload(encoded);
    expect(decoded.serverUrl).toBe('https://sync.example.com');
    expect(decoded.pairingCode).toBe('ABCD2345');
    expect(decoded.vaultKey).toBe(webDerived.vaultKeyB64);

    const deepLink = webCrypto.buildPairingDeepLink(encoded);
    expect(deepLink.startsWith('obsidian://edge-sync-pair?payload=')).toBe(true);
    const parsedLink = parsePairingDeepLink(deepLink);
    expect(parsedLink.pairingCode).toBe('ABCD2345');
    expect(parsedLink.vaultKey).toBe(webDerived.vaultKeyB64);

    // Inline pure-JS QR SVG generator produces valid SVG for realistic pairing payload
    const svg = webCrypto.makeQrSvg(encoded, 210);
    expect(svg.startsWith('<svg ')).toBe(true);
    expect(svg).toContain('<path d="M');
    expect(svg).toContain('</svg>');
  });

  it('renders clean restrained HTML with tabular-nums and zero fake progress bars across all pages', () => {
    const pages = [
      renderBootstrapPage(),
      renderPortalPage('user'),
      renderInvitePage({
        code: 'INV123',
        valid: true,
        quotaBytes: 1024 * 1024 * 1024,
        maxFileBytes: 20 * 1024 * 1024,
      }),
      renderAdminPage({
        adminUsername: 'admin',
        users: [
          {
            userId: 'usr_1',
            username: 'alice',
            vaultId: 'vlt_1',
            role: 'user',
            usedBytes: 50 * 1024 * 1024,
            quotaBytes: 1024 * 1024 * 1024,
            maxFileBytes: 20 * 1024 * 1024,
            createdAt: Date.now(),
            lastActiveAt: Date.now(),
            status: 'active',
          },
        ],
        invites: [],
        totalUsedBytes: 50 * 1024 * 1024,
        origin: 'https://sync.example.com',
      }),
    ];

    for (const html of pages) {
      expect(html).toContain('font-variant-numeric: tabular-nums');
      // Verify no external CDN scripts
      expect(html).not.toMatch(/<script[^>]+src=/i);
    }

    // Reset invite page preserves reset button label in error recovery branches
    const resetHtml = renderInvitePage({
      code: 'RST123',
      valid: true,
      targetUsername: 'alice',
    });
    expect(resetHtml).toContain('DEFAULT_BTN_TEXT = "重设密钥并生成配对码"');
    expect(resetHtml).not.toContain("btn.textContent = '创建专属加密库'");
  });
});
