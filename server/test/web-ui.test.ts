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
    new vm.Script(m[1]);
  }
}

describe('Embedded SSR Web UI, Mobile Responsive, PWA & Browser Crypto Cross-Compatibility', () => {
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

  it('unifies "/" portal login without dual tabs, supports ?u= prefill, and caches admin vaultKey only in sessionStorage', () => {
    const portalDefault = renderPortalPage();
    expect(portalDefault).toContain('id="login-form"');
    expect(portalDefault).not.toContain('class="tabs"');
    expect(portalDefault).not.toContain('设备配对');
    expect(portalDefault).not.toContain('管理员登录');
    expect(portalDefault).toContain('sessionStorage.setItem');
    expect(portalDefault).not.toContain('localStorage');
    assertAllInlineScriptsParseCleanly(portalDefault);

    const portalPrefill = renderPortalPage('Alice<script>');
    expect(portalPrefill).toContain('value="alice&lt;script&gt;"');
  });

  it('renders /admin with strict self/friend separation, right-aligned baselines, collapsed inactive invites, "配置" wording, and sessionStorage passwordless pairing', () => {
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
        {
          code: 'FULL000001',
          createdAt: now - 100_000,
          expiresAt: now + 86_400_000,
          maxUses: 2,
          usedCount: 2,
          revoked: false,
          quotaBytes: 1024 * 1024 * 1024,
          maxFileBytes: 20 * 1024 * 1024,
        },
      ],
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

    const selfRow = adminHtml.match(/<tr data-user-row="self"[\s\S]*?<\/tr>/)![0];
    expect(selfRow).toContain('>你<');
    expect(selfRow).toContain('>配置<');
    expect(selfRow).toContain('>配对设备<');
    expect(selfRow).not.toContain('data-action="reset"');
    expect(selfRow).not.toContain('自助入口');
    // Primary button "配对设备" is flush rightmost (after "配置")
    expect(selfRow.indexOf('>配置<')).toBeLessThan(selfRow.indexOf('>配对设备<'));

    const friendRow = adminHtml.match(/<tr data-user-row="friend"[\s\S]*?<\/tr>/)![0];
    expect(friendRow).toContain('>重置槽位<');
    expect(friendRow).toContain('>配置<');
    expect(friendRow).toContain('>自助入口<');
    expect(friendRow).toContain('https://sync.example.com/?u=alice');
    expect(friendRow).not.toContain('data-action="pair-self"');
    // Strict order: [重置槽位] [配置] [自助入口]
    expect(friendRow.indexOf('>重置槽位<')).toBeLessThan(friendRow.indexOf('>配置<'));
    expect(friendRow.indexOf('>配置<')).toBeLessThan(friendRow.indexOf('>自助入口<'));

    // Terminology convergence: 账户配置 & 保存配置
    expect(adminHtml).toContain('id="quota-dialog-title">账户配置<');
    expect(adminHtml).toContain("'账户配置 · ' + b.dataset.name");
    expect(adminHtml).toContain('>保存配置<');

    // Main invite table shows ONLY active invites; inactive invites collapsed in <details>
    const mainInviteTable = adminHtml.match(/<table[^>]+id="invites-table"[\s\S]*?<\/table>/)![0];
    expect(mainInviteTable).toContain('ACTIVE0001');
    expect(mainInviteTable).not.toContain('EXPIRED001');
    expect(mainInviteTable).not.toContain('FULL000001');
    // Invite action order: [撤销] [复制链接]
    expect(mainInviteTable.indexOf('>撤销<')).toBeLessThan(mainInviteTable.indexOf('>复制链接<'));

    const inactiveDetails = adminHtml.match(/<details[^>]+id="inactive-invites-details"[\s\S]*?<\/details>/)![0];
    expect(inactiveDetails).toContain('已失效记录 (<span class="num">2</span>)');
    expect(inactiveDetails).toContain('id="prune-invites-btn"');
    expect(inactiveDetails).toContain('EXPIRED001');
    expect(inactiveDetails).toContain('FULL000001');

    // sessionStorage passwordless pairing & logout cleanup (zero localStorage)
    expect(adminHtml).toContain('edge_sync_admin_vault_key_v1');
    expect(adminHtml).toContain('sessionStorage.getItem');
    expect(adminHtml).toContain('sessionStorage.removeItem');
    expect(adminHtml).not.toContain('localStorage');

    // Alignment baselines & mobile responsive CSS
    expect(adminHtml).toContain('padding-left: 0;');
    expect(adminHtml).toContain('padding-right: 0; text-align: right;');
    expect(adminHtml).toContain('justify-content: flex-end;');
    expect(adminHtml).toContain('white-space: nowrap;');
    expect(adminHtml).toContain('@media (max-width: 680px)');
    expect(adminHtml).toContain('font-size: 16px;');
    expect(adminHtml).toContain('min-height: 40px;');
    expect(adminHtml).toContain('env(safe-area-inset-');

    // All 4 native <dialog> modals & quick pills & honest warning, no 2.5s auto-reload
    expect(adminHtml).toContain('<dialog id="pair-dialog"');
    expect(adminHtml).toContain('<dialog id="quota-dialog"');
    expect(adminHtml).toContain('<dialog id="reset-dialog"');
    expect(adminHtml).toContain('<dialog id="invite-dialog"');
    expect(adminHtml).toContain('低于当前已用将暂停新写入，不会删除已有数据');
    expect(adminHtml).not.toContain('2500');
  });

  it('includes PWA meta/links, SW registration, zero prompt()/confirm(), zero external scripts, and tabular-nums across all pages', () => {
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
      expect(html).toContain('viewport-fit=cover');
      expect(html).toContain('<link rel="manifest" href="/manifest.webmanifest" />');
      expect(html).toContain('<link rel="icon" type="image/svg+xml" href="/icon.svg" />');
      expect(html).toContain('<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />');
      expect(html).toContain('name="theme-color"');
      expect(html).toContain('apple-mobile-web-app-capable');
      expect(html).toContain("navigator.serviceWorker.register('/sw.js')");
      expect(html).toContain('font-variant-numeric: tabular-nums');
      expect(html).not.toMatch(/<script[^>]+src=/i);
      expect(html).not.toMatch(/\bprompt\s*\(/);
      expect(html).not.toMatch(/\bconfirm\s*\(/);
      assertAllInlineScriptsParseCleanly(html);
    }

    const resetHtml = pages[3];
    expect(resetHtml).toContain('DEFAULT_BTN_TEXT = "重设密钥并生成配对码"');
    expect(resetHtml).not.toContain("btn.textContent = '创建专属加密库'");
  });
});
