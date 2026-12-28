import vm from 'node:vm';
import {
  bytesToBase64Url,
  decodePairingPayload,
  deriveMasterKeys,
  parsePairingDeepLink,
  unwrapVaultKey,
  verifyKeyCheck,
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
  const html = renderPortalPage();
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
    // Throws SyntaxError if any inline JS has a syntax error
    new vm.Script(m[1]);
  }
}

describe('Embedded SSR Web UI & Browser Crypto Cross-Compatibility', () => {
  it('browser inline Web Crypto produces byte-for-byte identical keys, keyCheck, wrappedVaultKey, and pairing deep link as @edge-sync/protocol', async () => {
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

    const svg = webCrypto.makeQrSvg(encoded, 210);
    expect(svg.startsWith('<svg ')).toBe(true);
    expect(svg).toContain('<path d="M');
    expect(svg).toContain('</svg>');
  });

  it('unifies "/" portal login without dual tabs and supports ?u= prefill safely', () => {
    const portalDefault = renderPortalPage();
    expect(portalDefault).toContain('id="login-form"');
    expect(portalDefault).not.toContain('class="tabs"');
    expect(portalDefault).not.toContain('设备配对');
    expect(portalDefault).not.toContain('管理员登录');
    assertAllInlineScriptsParseCleanly(portalDefault);

    const portalPrefill = renderPortalPage('Alice<script>');
    expect(portalPrefill).toContain('value="alice&lt;script&gt;"');
  });

  it('renders /admin with strict self/friend role separation, native <dialog> modals, and zero prompt()/confirm()', () => {
    const now = Date.now();
    // Intentionally pass friend BEFORE admin to verify admin is always pinned to Row #1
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
      invites: [],
      totalUsedBytes: 62 * 1024 * 1024,
      origin: 'https://sync.example.com',
    });

    assertAllInlineScriptsParseCleanly(adminHtml);

    // Header has no standalone "配对入口" button
    expect(adminHtml).not.toContain('配对入口');
    expect(adminHtml).toContain('退出登录');

    // Admin self row is pinned BEFORE friend row
    const selfRowIdx = adminHtml.indexOf('data-user-row="self"');
    const friendRowIdx = adminHtml.indexOf('data-user-row="friend"');
    expect(selfRowIdx).toBeGreaterThan(-1);
    expect(friendRowIdx).toBeGreaterThan(selfRowIdx);

    // Extract self row HTML and friend row HTML to assert strict action separation
    const selfRowMatch = adminHtml.match(/<tr data-user-row="self"[\s\S]*?<\/tr>/);
    const friendRowMatch = adminHtml.match(/<tr data-user-row="friend"[\s\S]*?<\/tr>/);
    expect(selfRowMatch).not.toBeNull();
    expect(friendRowMatch).not.toBeNull();

    const selfRow = selfRowMatch![0];
    expect(selfRow).toContain('>你<');
    expect(selfRow).toContain('配对设备');
    expect(selfRow).toContain('data-action="quota"');
    expect(selfRow).not.toContain('data-action="reset"');
    expect(selfRow).not.toContain('自助入口');

    const friendRow = friendRowMatch![0];
    expect(friendRow).toContain('自助入口');
    expect(friendRow).toContain('https://sync.example.com/?u=alice');
    expect(friendRow).toContain('data-action="quota"');
    expect(friendRow).toContain('data-action="reset"');
    expect(friendRow).not.toContain('data-action="pair-self"');
    expect(friendRow).not.toContain('配对设备');

    // All 4 native <dialog> modals exist, quick pills & honest warning exist, no 2.5s auto-reload
    expect(adminHtml).toContain('<dialog id="pair-dialog"');
    expect(adminHtml).toContain('<dialog id="quota-dialog"');
    expect(adminHtml).toContain('<dialog id="reset-dialog"');
    expect(adminHtml).toContain('<dialog id="invite-dialog"');
    expect(adminHtml).toContain('id="open-invite-dialog"');
    expect(adminHtml).toContain('低于当前已用将暂停新写入，不会删除已有数据');
    expect(adminHtml).toContain('512 MB');
    expect(adminHtml).toContain('1 GB');
    expect(adminHtml).toContain('2 GB');
    expect(adminHtml).toContain('5 MB');
    expect(adminHtml).toContain('20 MB');
    expect(adminHtml).toContain('50 MB');
    expect(adminHtml).not.toContain('2500');
    expect(adminHtml).toContain('window.EdgeSyncCrypto');
  });

  it('has zero prompt()/confirm(), zero external scripts, and tabular-nums across all pages', () => {
    const pages = [
      renderBootstrapPage(),
      renderPortalPage(),
      renderInvitePage({
        code: 'INV123',
        valid: true,
        quotaBytes: 1024 * 1024 * 1024,
        maxFileBytes: 20 * 1024 * 1024,
      }),
      renderInvitePage({
        code: 'RST123',
        valid: true,
        targetUsername: 'alice',
      }),
      renderAdminPage({
        adminUsername: 'admin',
        users: [],
        invites: [],
        totalUsedBytes: 0,
        origin: 'https://sync.example.com',
      }),
    ];

    for (const html of pages) {
      expect(html).toContain('font-variant-numeric: tabular-nums');
      expect(html).not.toMatch(/<script[^>]+src=/i);
      expect(html).not.toMatch(/\bprompt\s*\(/);
      expect(html).not.toMatch(/\bconfirm\s*\(/);
      assertAllInlineScriptsParseCleanly(html);
    }

    // Reset invite page preserves reset button label in error recovery branches
    const resetHtml = pages[3];
    expect(resetHtml).toContain('DEFAULT_BTN_TEXT = "重设密钥并生成配对码"');
    expect(resetHtml).not.toContain("btn.textContent = '创建专属加密库'");
  });
});
