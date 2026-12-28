import vm from 'node:vm';
import {
  APP_VERSION,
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
import { PWA_MANIFEST } from '../src/pwa';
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
  toObsidianLaunchHref(obsidianUri: string): string;
  buildPairingLandingUrl(input: {
    serverUrl: string;
    pairingCode: string;
    vaultKey: string;
    username?: string;
  }): string;
  makeQrSvg(text: string, px?: number): string;
}

function loadEmbeddedClientCrypto(userAgent?: string): BrowserEdgeSyncCrypto {
  const html = renderPortalPage('', 'zh-CN');
  const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
  if (!scriptMatch) {
    throw new Error('Could not find embedded crypto script in Web UI HTML');
  }
  const win: Record<string, unknown> = {};
  const sandbox = {
    window: win,
    ...(userAgent ? { navigator: { userAgent } } : {}),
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

function assertAllDataI18nKeysValid(html: string): void {
  const validKeys = new Set(Object.keys(SERVER_TRANSLATIONS['zh-CN']));
  for (const m of html.matchAll(/data-i18n(?:-(?:label|placeholder|title))?="([^"]+)"/g)) {
    const key = m[1];
    expect(validKeys.has(key), `Unknown data-i18n key: ${key}`).toBe(true);
  }
}

describe('Embedded SSR Web UI v0.3.0: Account Capsule, 0ms i18n, /p/:code & PWA', () => {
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

    const encoded = webCrypto.encodePairingPayload({
      serverUrl: 'https://sync.example.com',
      pairingCode: 'ABCD2345',
      username: 'alice.test',
      vaultKey: webDerived.vaultKeyB64,
      expiresAt: Date.now() + 300_000,
    });
    expect(decodePairingPayload(encoded).vaultKey).toBe(webDerived.vaultKeyB64);
    expect(parsePairingDeepLink(webCrypto.buildPairingDeepLink(encoded)).pairingCode).toBe('ABCD2345');

    const svg = webCrypto.makeQrSvg(webLandingUrl, 210);
    expect(svg.startsWith('<svg ')).toBe(true);
    expect(svg).toContain('</svg>');
  });

  it('converts obsidian:// links to Android Chrome intent:// URIs on Android while keeping obsidian:// on Desktop/iOS', () => {
    const androidCrypto = loadEmbeddedClientCrypto(
      'Mozilla/5.0 (Linux; Android 15; PJD110) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36',
    );
    const desktopCrypto = loadEmbeddedClientCrypto(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
    );
    const pairUri = 'obsidian://edge-sync-pair?payload=edgesync1%3Aabc';
    const showUri = 'obsidian://show-plugin?id=edge-sync';

    expect(androidCrypto.toObsidianLaunchHref(pairUri)).toBe(
      'intent://edge-sync-pair?payload=edgesync1%3Aabc#Intent;scheme=obsidian;package=md.obsidian;end',
    );
    expect(androidCrypto.toObsidianLaunchHref(showUri)).toBe(
      'intent://show-plugin?id=edge-sync#Intent;scheme=obsidian;package=md.obsidian;end',
    );
    expect(desktopCrypto.toObsidianLaunchHref(pairUri)).toBe(pairUri);
    expect(desktopCrypto.toObsidianLaunchHref(showUri)).toBe(showUri);
  });

  it('has complete 5-locale dictionaries (zh-CN, zh-TW, en, ja, ko) with zero missing or empty keys', () => {
    const baseKeys = Object.keys(SERVER_TRANSLATIONS['zh-CN']).sort();
    expect(baseKeys.length).toBeGreaterThan(90);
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

  it('switches language in 0ms purely client-side without reload() and persists cookie silently', () => {
    const html = renderPortalPage('', 'zh-CN');
    const scripts = Array.from(html.matchAll(/<script>([\s\S]*?)<\/script>/g)).map((m) => m[1]);
    const i18nScript = scripts[scripts.length - 1];

    // Must NEVER trigger reload() or window.location.href assignment inside the i18n switcher
    expect(i18nScript).not.toContain('location.reload');
    expect(i18nScript).not.toContain('location.href =');

    // Execute the actual inline i18n switcher in node:vm against a mock DOM
    const mockTitleNode = {
      attrs: { 'data-i18n': 'loginBtn' } as Record<string, string>,
      textContent: '登录',
      getAttribute(k: string) { return this.attrs[k] ?? null; },
      setAttribute(k: string, v: string) { this.attrs[k] = v; },
    };
    const mockLabelNode = {
      attrs: { 'data-i18n-label': 'colMaxFile', 'data-label': '单文件上限' } as Record<string, string>,
      getAttribute(k: string) { return this.attrs[k] ?? null; },
      setAttribute(k: string, v: string) { this.attrs[k] = v; },
    };
    const mockSelect = {
      value: 'zh-CN',
      addEventListener() {},
    };
    let dispatchedEvent: string | null = null;
    const mockDoc = {
      documentElement: { lang: 'zh-CN' },
      title: 'Edge Sync',
      cookie: '',
      querySelectorAll(sel: string) {
        if (sel === '[data-i18n]') return [mockTitleNode];
        if (sel === '[data-i18n-label]') return [mockLabelNode];
        if (sel === '[data-lang-select]') return [mockSelect];
        return [];
      },
    };
    const win: Record<string, unknown> = {
      location: { href: 'https://sync.example.com/?lang=zh-CN' },
      history: { replaceState() {} },
      dispatchEvent(ev: { type: string }) { dispatchedEvent = ev.type; },
      addEventListener() {},
    };
    vm.runInNewContext(i18nScript, {
      window: win,
      document: mockDoc,
      navigator: {},
      URL,
      JSON,
      String,
      encodeURIComponent,
      CustomEvent: class {
        type: string;
        detail: unknown;
        constructor(type: string, opts?: { detail?: unknown }) {
          this.type = type;
          this.detail = opts?.detail;
        }
      },
    });

    const setLocale = win.__EDGE_SYNC_SET_LOCALE__ as (lang: string) => void;
    setLocale('ja');
    expect(mockDoc.documentElement.lang).toBe('ja');
    expect(mockTitleNode.textContent).toBe(SERVER_TRANSLATIONS.ja.loginBtn);
    expect(mockLabelNode.attrs['data-label']).toBe(SERVER_TRANSLATIONS.ja.colMaxFile);
    expect(mockDoc.cookie).toContain('edge_sync_lang=ja');
    expect(mockSelect.value).toBe('ja');
    expect(dispatchedEvent).toBe('edge-sync-locale-change');
  });

  it('renders /p/:code with compliant edge-sync plugin id in official market mode and BRAT in default mode', () => {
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
    assertAllDataI18nKeysValid(bratHtml);
    expect(bratHtml).toContain('obsidian://show-plugin?id=obsidian42-brat');
    expect(bratHtml).toContain('curl -fsSL https://sync.example.com/install.sh | sh');
    expect(bratHtml).toContain('irm https://sync.example.com/install.ps1 | iex');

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
    assertAllDataI18nKeysValid(officialHtml);
    expect(officialHtml).toContain('obsidian://show-plugin?id=edge-sync');
    expect(officialHtml).toContain('id="step-install"');
    expect(officialHtml).toContain('id="step-pair"');
    expect(officialHtml).toContain('id="wechat-warn"');
    expect(officialHtml).toContain('id="land-fallback"');
    expect(officialHtml).toContain('visibilitychange');
    expect(officialHtml).not.toContain('window.location.href = deepLink');
    expect(officialHtml).not.toContain('id="land-raw"');
    expect(officialHtml).not.toContain('obsidian://show-plugin?id=obsidian-edge-sync');
    expect(officialHtml).not.toContain('obsidian42-brat');
  });

  it('renders /admin with single account capsule menu, version check, zero 4-button flat language row, and valid data-i18n keys', () => {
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
    assertAllDataI18nKeysValid(adminHtml);

    // Zero 4-button flat language switcher
    expect(adminHtml).not.toContain('data-set-lang');
    expect(adminHtml).not.toContain('class="lang-switch"');
    expect(adminHtml).not.toContain('class="lang-btn"');

    // Single account capsule menu with language <select>, version check, update dot, and logout
    expect(adminHtml).toContain('id="account-menu-btn"');
    expect(adminHtml).toContain('id="account-menu"');
    expect(adminHtml).toContain('id="update-dot"');
    expect(adminHtml).toContain('id="admin-lang-select"');
    expect(adminHtml).toContain(`v${APP_VERSION}`);
    expect(adminHtml).toContain('id="check-update-btn"');
    expect(adminHtml).toContain("fetch('/api/version')");
    expect(adminHtml).toContain('id="logout-btn"');

    // Right baseline & role separation intact
    const selfRow = adminHtml.match(/<tr data-user-row="self"[\s\S]*?<\/tr>/)![0];
    expect(selfRow.indexOf('>配置<')).toBeLessThan(selfRow.indexOf('>配对设备<'));
    expect(selfRow).not.toContain('data-action="reset"');

    // Mobile polish & regression guards: tap-highlight removed, light theme-color aligned,
    // empty-row left-aligned, local timestamp hook, spatial depth modal, zero-reload PTR,
    // native Top-Layer mobile account dialog, zero stacking-context trap, unified closeDialog, and 5GB storage bar
    expect(PWA_MANIFEST.theme_color).toBe('#fafafa');
    expect(adminHtml).toContain('-webkit-tap-highlight-color: transparent');
    expect(adminHtml).toContain('overscroll-behavior: none');
    expect(adminHtml).toContain('id="ptr-indicator"');
    expect(adminHtml).toContain('id="account-dialog"');
    expect(adminHtml).not.toContain('id="menu-backdrop"');
    expect(adminHtml).toContain('window.__EDGE_SYNC_REFRESH__');
    expect(adminHtml).toContain('e.preventDefault()');
    expect(adminHtml).toContain('function openDialog(');
    expect(adminHtml).toContain('function closeDialog(');
    expect(adminHtml).toContain('body:has(dialog[open]:not(.is-closing)) main');
    expect(adminHtml).toContain('--sheet-drag-y');
    expect(adminHtml).toContain('--modal-origin-y');
    expect(adminHtml).toContain('id="pd-qr-wait"');
    expect(adminHtml).toContain('id="pd-regen-btn"');
    expect(adminHtml).toContain('id="pd-install-link"');
    expect(adminHtml).toContain('id="pd-fallback"');
    expect(adminHtml).toContain('id="pd-copy-hint"');
    expect(adminHtml).toContain('skipCookie: true');
    expect(adminHtml).not.toContain('window.location.href = deepLink');
    expect(adminHtml).not.toContain('id="pd-skeleton"');
    expect(adminHtml).not.toContain('id="pd-copy-raw"');
    expect(adminHtml).toContain('shimmer-text');
    expect(adminHtml).toContain('is-shimmering');
    expect(adminHtml).toContain('to { opacity: 1; transform: none; }');
    expect(adminHtml).toContain('tr.empty-row td');
    expect(adminHtml).toContain('data-ts=');
    expect(adminHtml).toContain('stat-bar-fill');
    expect(adminHtml).toContain('has-modal');
    expect(adminHtml).toContain('zeroKnowledgeFootnote');
    expect(adminHtml).not.toContain('(UTC)');

    // Password manager / Keychain form semantics & 30-day rememberMe on portal login
    const portalHtml = renderPortalPage('', 'zh-CN');
    expect(portalHtml).toContain('name="username"');
    expect(portalHtml).toContain('name="password"');
    expect(portalHtml).toContain('id="login-remember"');
    expect(portalHtml).toContain('rememberMe');
    expect(portalHtml).toContain('autocomplete="current-password"');
  });

  it('checks all pages across all 5 locales for zero flat lang buttons, zero prompt()/confirm(), valid data-i18n keys, and valid inline JS', () => {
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
        expect(html).toContain('data-lang-select');
        expect(html).not.toContain('data-set-lang');
        expect(html).not.toContain('class="lang-switch"');
        expect(html).toContain('viewport-fit=cover');
        expect(html).toContain('font-variant-numeric: tabular-nums');
        expect(html).not.toMatch(/<script[^>]+src=/i);
        expect(html).not.toMatch(/\bprompt\s*\(/);
        expect(html).not.toMatch(/\bconfirm\s*\(/);
        assertAllInlineScriptsParseCleanly(html);
        assertAllDataI18nKeysValid(html);
      }
    }
  });
});
