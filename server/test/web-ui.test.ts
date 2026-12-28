import vm from 'node:vm';
import {
  buildPairingLandingUrl,
  bytesToBase64Url,
  decodePairingPayload,
  deriveMasterKeys,
  parseAnyPairingInput,
  parsePairingDeepLink,
  unwrapVaultKey,
  verifyKeyCheck,
} from '@edge-sync/protocol';
import { describe, expect, it } from 'vitest';
import { SERVER_LOCALES, SERVER_TRANSLATIONS } from '../src/i18n';
import {
  renderAdminPage,
  renderBootstrapPage,
  renderInvitePage,
  renderPairingLandingPage,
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
  buildPairingLandingUrl(input: {
    serverUrl: string;
    pairingCode: string;
    vaultKey: string;
    username?: string;
  }): string;
  makeQrSvg(text: string, px?: number): string;
}

function loadEmbeddedClientCrypto(): BrowserEdgeSyncCrypto {
  const html = renderPortalPage('', 'zh-CN');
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

function assertAllInlineScriptsParseCleanly(html: string): void {
  const matches = Array.from(html.matchAll(/<script>([\s\S]*?)<\/script>/g));
  expect(matches.length).toBeGreaterThan(0);
  for (const m of matches) {
    new vm.Script(m[1]);
  }
}

describe('Embedded SSR Web UI, Zero-Knowledge /p/:code, 4-Locale i18n, Mobile Polish & PWA', () => {
  it('browser inline Web Crypto matches @edge-sync/protocol byte-for-byte including buildPairingLandingUrl', async () => {
    const webCrypto = loadEmbeddedClientCrypto();
    const salt = webCrypto.toB64Url(webCrypto.randomBytes(16));
    const username = 'Alice.Test';
    const password = 'CorrectHorseBatteryStaple!2026';

    const [webDerived, protoDerived] = await Promise.all([
      webCrypto.deriveMasterKeys(username, password, salt),
      deriveMasterKeys({ username, masterPassword: password, salt }),
    ]);

    expect(webDerived.authSecret).toBe(protoDerived.authSecret);
    expect(webDerived.vaultKeyB64).toBe(bytesToBase64Url(protoDerived.vaultKey));

    const webKeyCheck = await webCrypto.createKeyCheck(webDerived.vaultKeyBytes);
    expect(await verifyKeyCheck(protoDerived.vaultKey, webKeyCheck)).toBe(true);
    expect(await webCrypto.verifyKeyCheck(webDerived.vaultKeyBytes, webKeyCheck)).toBe(true);

    const recovery = webCrypto.generateRecoveryKey();
    const wrapped = await webCrypto.wrapVaultKey(webDerived.vaultKeyBytes, recovery.raw);
    const unwrapped = await unwrapVaultKey(wrapped, recovery.formatted);
    expect(bytesToBase64Url(unwrapped)).toBe(webDerived.vaultKeyB64);

    // Zero-knowledge HTTPS landing URL matches @edge-sync/protocol byte-for-byte
    const webLandingUrl = webCrypto.buildPairingLandingUrl({
      serverUrl: 'https://sync.example.com',
      pairingCode: 'ABCD2345',
      vaultKey: webDerived.vaultKeyB64,
      username: 'alice.test',
    });
    const protoLandingUrl = buildPairingLandingUrl({
      serverUrl: 'https://sync.example.com',
      pairingCode: 'ABCD2345',
      vaultKey: webDerived.vaultKeyB64,
      username: 'alice.test',
    });
    expect(webLandingUrl).toBe(protoLandingUrl);
    const parsedFromLanding = parseAnyPairingInput(webLandingUrl);
    expect(parsedFromLanding.pairingCode).toBe('ABCD2345');
    expect(parsedFromLanding.vaultKey).toBe(webDerived.vaultKeyB64);
    expect(parsedFromLanding.username).toBe('alice.test');

    const encoded = webCrypto.encodePairingPayload({
      serverUrl: 'https://sync.example.com',
      pairingCode: 'ABCD2345',
      username: 'alice.test',
      vaultKey: webDerived.vaultKeyB64,
      expiresAt: Date.now() + 300_000,
    });
    expect(decodePairingPayload(encoded).vaultKey).toBe(webDerived.vaultKeyB64);
    const deepLink = webCrypto.buildPairingDeepLink(encoded);
    expect(parsePairingDeepLink(deepLink).pairingCode).toBe('ABCD2345');

    // QR SVG encodes the HTTPS landing URL cleanly
    const svg = webCrypto.makeQrSvg(webLandingUrl, 210);
    expect(svg.startsWith('<svg ')).toBe(true);
    expect(svg).toContain('<path d="M');
    expect(svg).toContain('</svg>');
  });

  it('has complete 4-locale dictionaries (zh-CN, en, ja, ko) with zero missing or empty keys', () => {
    const baseKeys = Object.keys(SERVER_TRANSLATIONS['zh-CN']).sort();
    expect(baseKeys.length).toBeGreaterThan(80);
    for (const locale of SERVER_LOCALES) {
      const dict = SERVER_TRANSLATIONS[locale];
      expect(Object.keys(dict).sort()).toEqual(baseKeys);
      for (const k of baseKeys) {
        const val = dict[k as keyof typeof dict];
        expect(typeof val).toBe('string');
        expect(val.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it('renders /p/:code zero-knowledge pairing landing page with OS install guides, BRAT/official toggle, and 2s visibility check', () => {
    const bratHtml = renderPairingLandingPage({
      code: 'PAIR1234',
      valid: true,
      expired: false,
      expiresAt: Date.now() + 300_000,
      origin: 'https://sync.example.com',
      officialMarket: false,
      locale: 'zh-CN',
    });
    assertAllInlineScriptsParseCleanly(bratHtml);
    expect(bratHtml).toContain('window.location.hash');
    expect(bratHtml).toContain('curl -fsSL https://sync.example.com/install.sh | sh');
    expect(bratHtml).toContain('irm https://sync.example.com/install.ps1 | iex');
    expect(bratHtml).toContain('obsidian://show-plugin?id=obsidian42-brat');
    expect(bratHtml).toContain('DanteZiiSpeed/obsidian-edge-sync');
    expect(bratHtml).toContain("document.visibilityState === 'visible'");
    expect(bratHtml).toContain('2000');

    const officialHtml = renderPairingLandingPage({
      code: 'PAIR1234',
      valid: true,
      expired: false,
      expiresAt: Date.now() + 300_000,
      origin: 'https://sync.example.com',
      officialMarket: true,
      locale: 'en',
    });
    assertAllInlineScriptsParseCleanly(officialHtml);
    expect(officialHtml).toContain('<html lang="en">');
    expect(officialHtml).toContain('obsidian://show-plugin?id=obsidian-edge-sync');
    expect(officialHtml).not.toContain('obsidian42-brat');
  });

  it('renders /admin with single-line top-bar, edge-to-edge mobile list, Bottom Sheet dialogs, right-aligned baselines, and zero prompt()/confirm()', () => {
    const now = Date.now();
    const adminHtml = renderAdminPage({
      adminUsername: 'owner',
      users: [
        {
          userId: 'usr_friend',
          username: 'alice',
          vaultId: 'vlt_alice',
          role: 'user',
          usedBytes: 50 * 1024 * 1024,
          quotaBytes: 1024 * 1024 * 1024,
          maxFileBytes: 20 * 1024 * 1024,
          createdAt: now + 1000,
          lastActiveAt: now,
          status: 'active',
        },
        {
          userId: 'usr_admin',
          username: 'owner',
          vaultId: 'vlt_owner',
          role: 'admin',
          usedBytes: 12 * 1024 * 1024,
          quotaBytes: 1024 * 1024 * 1024,
          maxFileBytes: 20 * 1024 * 1024,
          createdAt: now,
          lastActiveAt: now,
          status: 'active',
        },
      ],
      invites: [
        {
          code: 'ACTIVE0001',
          createdAt: now,
          expiresAt: now + 86_400_000,
          maxUses: 5,
          usedCount: 1,
          revoked: false,
          quotaBytes: 1024 * 1024 * 1024,
          maxFileBytes: 20 * 1024 * 1024,
        },
        {
          code: 'EXPIRED001',
          createdAt: now - 200_000,
          expiresAt: now - 10_000,
          maxUses: 5,
          usedCount: 0,
          revoked: false,
          quotaBytes: 1024 * 1024 * 1024,
          maxFileBytes: 20 * 1024 * 1024,
        },
      ],
      totalUsedBytes: 62 * 1024 * 1024,
      origin: 'https://sync.example.com',
      locale: 'zh-CN',
    });

    assertAllInlineScriptsParseCleanly(adminHtml);

    // Single-line .top-bar + language switcher + logout right-aligned
    expect(adminHtml).toContain('class="top-bar"');
    expect(adminHtml).toContain('flex-wrap: nowrap;');
    expect(adminHtml).toContain('data-set-lang="zh-CN"');
    expect(adminHtml).toContain('data-set-lang="en"');
    expect(adminHtml).toContain('data-set-lang="ja"');
    expect(adminHtml).toContain('data-set-lang="ko"');

    // Mobile deep polish: edge-to-edge divider list (no double box), unified heights, 3-col stats, Bottom Sheet dialog
    expect(adminHtml).toContain('border-radius: 0;');
    expect(adminHtml).toContain('background: transparent;');
    expect(adminHtml).toContain('height: 34px;');
    expect(adminHtml).toContain('height: 38px;');
    expect(adminHtml).toContain('grid-template-columns: repeat(3, 1fr);');
    expect(adminHtml).toContain('margin: auto 0 0 0;');
    expect(adminHtml).toContain('border-radius: 16px 16px 0 0;');
    expect(adminHtml).toContain('class="dialog-handle"');

    // Admin self row pinned first with [配置] [配对设备]
    const selfRow = adminHtml.match(/<tr data-user-row="self"[\s\S]*?<\/tr>/)![0];
    expect(selfRow).toContain('>你<');
    expect(selfRow.indexOf('>配置<')).toBeLessThan(selfRow.indexOf('>配对设备<'));
    expect(selfRow).not.toContain('data-action="reset"');

    // Friend row with [重置槽位] [配置] [自助入口]
    const friendRow = adminHtml.match(/<tr data-user-row="friend"[\s\S]*?<\/tr>/)![0];
    expect(friendRow.indexOf('>重置槽位<')).toBeLessThan(friendRow.indexOf('>配置<'));
    expect(friendRow.indexOf('>配置<')).toBeLessThan(friendRow.indexOf('>自助入口<'));

    // Main invite table shows ONLY active invites; expired collapsed in <details>
    const mainInviteTable = adminHtml.match(/<table[^>]+id="invites-table"[\s\S]*?<\/table>/)![0];
    expect(mainInviteTable).toContain('ACTIVE0001');
    expect(mainInviteTable).not.toContain('EXPIRED001');
    expect(adminHtml).toContain('id="inactive-invites-details"');

    // QR codes use buildPairingLandingUrl + sessionStorage only (zero localStorage)
    expect(adminHtml).toContain('buildPairingLandingUrl');
    expect(adminHtml).toContain('sessionStorage.getItem');
    expect(adminHtml).not.toContain('localStorage');
  });

  it('includes PWA meta/links, SW registration, zero prompt()/confirm(), zero external scripts, and tabular-nums across all pages & locales', () => {
    for (const locale of SERVER_LOCALES) {
      const pages = [
        renderBootstrapPage(locale),
        renderPortalPage('', locale),
        renderInvitePage({ code: 'INV123', valid: true, locale }),
        renderInvitePage({ code: 'RST123', valid: true, targetUsername: 'alice', locale }),
        renderPairingLandingPage({
          code: 'PAIR9999',
          valid: true,
          expired: false,
          expiresAt: Date.now() + 300_000,
          origin: 'https://sync.example.com',
          officialMarket: false,
          locale,
        }),
        renderAdminPage({
          adminUsername: 'admin',
          users: [],
          invites: [],
          totalUsedBytes: 0,
          origin: 'https://sync.example.com',
          locale,
        }),
      ];

      for (const html of pages) {
        expect(html).toContain(`<html lang="${locale}">`);
        expect(html).toContain('viewport-fit=cover');
        expect(html).toContain('<link rel="manifest" href="/manifest.webmanifest" />');
        expect(html).toContain("navigator.serviceWorker.register('/sw.js')");
        expect(html).toContain('font-variant-numeric: tabular-nums');
        expect(html).not.toMatch(/<script[^>]+src=/i);
        expect(html).not.toMatch(/\bprompt\s*\(/);
        expect(html).not.toMatch(/\bconfirm\s*\(/);
        assertAllInlineScriptsParseCleanly(html);
      }
    }
  });
});
