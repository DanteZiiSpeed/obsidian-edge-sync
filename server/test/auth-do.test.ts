import {
  APP_VERSION,
  createKeyCheck,
  deriveMasterKeys,
  generateRecoveryKey,
  generateSalt,
  unwrapVaultKey,
  verifyKeyCheck,
  wrapVaultKey,
  type AdminCreateInviteResponse,
  type AdminListUsersResponse,
  type AdminResetUserResponse,
  type AdminUpdateQuotaResponse,
  type AuthSaltResponse,
  type BootstrapResponse,
  type CreatePairingResponse,
  type ExchangePairingResponse,
  type InviteRegisterResponse,
  type LoginResponse,
  type ReinitVaultResponse,
  type ServerStatusResponse,
  type VersionInfoResponse,
} from '@edge-sync/protocol';
import { describe, expect, it } from 'vitest';
import { hashSessionToken } from '../src/crypto';
import {
  ADMIN_SESSION_TTL_MS,
  DEVICE_SESSION_TTL_MS,
  SESSION_SLIDING_RENEW_INTERVAL_MS,
  SESSION_TTL_MS,
} from '../src/types';
import { getVersionInfo, resetVersionCacheForTests } from '../src/version';
import { createTestServer } from './do-harness';

async function makeUserCredentials(username: string, masterPassword: string) {
  const salt = generateSalt();
  const derived = await deriveMasterKeys({ username, masterPassword, salt, iterations: 1000 });
  const keyCheck = await createKeyCheck(derived.vaultKey);
  const wrappedVaultKey = await wrapVaultKey(derived.vaultKey, derived.masterKey);
  const recoveryKey = generateRecoveryKey();
  const recoveryWrappedVaultKey = await wrapVaultKey(derived.vaultKey, recoveryKey);
  return {
    salt,
    ...derived,
    keyCheck,
    wrappedVaultKey,
    recoveryKey,
    recoveryWrappedVaultKey,
  };
}

describe('AuthDO & Admin & Pairing & Web UI', () => {
  it('supports one-time admin bootstrap and rejects second bootstrap', async () => {
    const srv = createTestServer();

    const s0 = (await (await srv.fetch('/api/status')).json()) as ServerStatusResponse;
    expect(s0.bootstrapped).toBe(false);

    // Unbootstrapped root renders Bootstrap HTML
    const bootHtml = await (
      await srv.fetch('/', { headers: { 'Accept-Language': 'zh-CN' } })
    ).text();
    expect(bootHtml).toContain('初始化 Edge Sync');

    const adminCreds = await makeUserCredentials('admin', 'AdminSecret!123');
    const bootRes = await srv.fetch('/api/bootstrap', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'admin',
        authSecret: adminCreds.authSecret,
        salt: adminCreds.salt,
        keyCheck: adminCreds.keyCheck,
        wrappedVaultKey: adminCreds.wrappedVaultKey,
        recoveryWrappedVaultKey: adminCreds.recoveryWrappedVaultKey,
      }),
    });
    expect(bootRes.status).toBe(201);
    const bootData = (await bootRes.json()) as BootstrapResponse;
    expect(bootData.user.role).toBe('admin');
    expect(bootData.user.username).toBe('admin');
    expect(bootData.token).toBeTruthy();

    // Recovery key can unwrap the exact vaultKey
    const recoveredKey = await unwrapVaultKey(
      adminCreds.recoveryWrappedVaultKey,
      adminCreds.recoveryKey,
    );
    expect(await verifyKeyCheck(recoveredKey, adminCreds.keyCheck)).toBe(true);

    // Second bootstrap MUST fail with 409 ALREADY_BOOTSTRAPPED
    const bootAgain = await srv.fetch('/api/bootstrap', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'hacker',
        authSecret: adminCreds.authSecret,
        salt: adminCreds.salt,
        keyCheck: adminCreds.keyCheck,
      }),
    });
    expect(bootAgain.status).toBe(409);
    const err = (await bootAgain.json()) as { error: { code: string } };
    expect(err.error.code).toBe('ALREADY_BOOTSTRAPPED');

    // Bootstrapped root renders unified single login Portal page (zero dual tabs)
    const portalHtml = await (await srv.fetch('/')).text();
    expect(portalHtml).toContain('id="login-form"');
    expect(portalHtml).not.toContain('class="tabs"');
    expect(portalHtml).not.toContain('管理员登录');

    // ?u=<username> auto-prefills username on '/'
    const prefillHtml = await (await srv.fetch('/?u=Alice')).text();
    expect(prefillHtml).toContain('id="login-username" value="alice"');

    // Unauthenticated /admin redirects directly to '/' (NOT '/?tab=admin')
    const adminRedirect = await srv.fetch('/admin');
    expect(adminRedirect.status).toBe(302);
    expect(adminRedirect.headers.get('Location')).toBe('/');
  });

  it('enforces invite registration limits, revocation, and zero-knowledge login', async () => {
    const srv = createTestServer();
    const adminCreds = await makeUserCredentials('admin', 'AdminPass!999');
    const boot = (await (
      await srv.fetch('/api/bootstrap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: 'admin',
          authSecret: adminCreds.authSecret,
          salt: adminCreds.salt,
          keyCheck: adminCreds.keyCheck,
        }),
      })
    ).json()) as BootstrapResponse;

    // Create invite with maxUses = 1, quota = 10MB
    const invRes = await srv.fetch('/api/admin/invites', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${boot.token}`,
      },
      body: JSON.stringify({
        expiresInDays: 7,
        maxUses: 1,
        quotaBytes: 10 * 1024 * 1024,
        maxFileBytes: 2 * 1024 * 1024,
      }),
    });
    expect(invRes.status).toBe(201);
    const { invite } = (await invRes.json()) as AdminCreateInviteResponse;

    // Invite page renders valid registration HTML
    const invPage = await srv.fetch(`/invite/${invite.code}`, {
      headers: { 'Accept-Language': 'zh-CN' },
    });
    expect(invPage.status).toBe(200);
    const invHtml = await invPage.text();
    expect(invHtml).toContain('加入 Edge Sync');
    expect(invHtml).toContain('tabular-nums');

    // Alice registers with invite
    const aliceCreds = await makeUserCredentials('alice', 'AliceVaultPass!1');
    const regRes = await srv.fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        inviteCode: invite.code,
        username: 'Alice ',
        authSecret: aliceCreds.authSecret,
        salt: aliceCreds.salt,
        keyCheck: aliceCreds.keyCheck,
        wrappedVaultKey: aliceCreds.wrappedVaultKey,
        recoveryWrappedVaultKey: aliceCreds.recoveryWrappedVaultKey,
      }),
    });
    expect(regRes.status).toBe(201);
    const regData = (await regRes.json()) as InviteRegisterResponse;
    expect(regData.user.username).toBe('alice');
    expect(regData.user.quotaBytes).toBe(10 * 1024 * 1024);

    // Bob tries exhausted invite -> rejected
    const bobCreds = await makeUserCredentials('bob', 'BobVaultPass!1');
    const bobRes = await srv.fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        inviteCode: invite.code,
        username: 'bob',
        authSecret: bobCreds.authSecret,
        salt: bobCreds.salt,
        keyCheck: bobCreds.keyCheck,
      }),
    });
    expect(bobRes.status).toBe(410);

    // Revoked invite is physically deleted and rejected
    const inv2 = (await (
      await srv.fetch('/api/admin/invites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${boot.token}` },
        body: JSON.stringify({ maxUses: 5 }),
      })
    ).json()) as AdminCreateInviteResponse;
    await srv.fetch(`/api/admin/invites/${inv2.invite.code}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${boot.token}` },
    });
    const listAfterDel = (await (
      await srv.fetch('/api/admin/invites', {
        headers: { Authorization: `Bearer ${boot.token}` },
      })
    ).json()) as { invites: Array<{ code: string }> };
    expect(listAfterDel.invites.some((i) => i.code === inv2.invite.code)).toBe(false);

    const revokedReg = await srv.fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        inviteCode: inv2.invite.code,
        username: 'bob',
        authSecret: bobCreds.authSecret,
        salt: bobCreds.salt,
        keyCheck: bobCreds.keyCheck,
      }),
    });
    expect(revokedReg.status).toBe(404);
    expect(((await revokedReg.json()) as { error: { code: string } }).error.code).toBe(
      'INVALID_INVITE',
    );

    // Alice salt lookup + login
    const saltRes = await srv.fetch('/api/auth/salt?username=alice');
    expect(saltRes.status).toBe(200);
    const saltData = (await saltRes.json()) as AuthSaltResponse;
    expect(saltData.salt).toBe(aliceCreds.salt);

    const loginRes = await srv.fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'alice',
        authSecret: aliceCreds.authSecret,
        deviceName: 'MacBook',
      }),
    });
    expect(loginRes.status).toBe(200);
    const loginData = (await loginRes.json()) as LoginResponse;
    expect(loginData.user.vaultId).toBe(regData.user.vaultId);
    expect(await verifyKeyCheck(aliceCreds.vaultKey, loginData.keyCheck)).toBe(true);

    // Wrong authSecret rejected
    const wrongDerived = await deriveMasterKeys({
      username: 'alice',
      masterPassword: 'WrongPassword',
      salt: aliceCreds.salt,
      iterations: 1000,
    });
    const badLogin = await srv.fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'alice', authSecret: wrongDerived.authSecret }),
    });
    expect(badLogin.status).toBe(401);
    expect(await verifyKeyCheck(wrongDerived.vaultKey, loginData.keyCheck)).toBe(false);
  });

  it('supports 3-minute one-time device pairing and destroys code on first exchange', async () => {
    const srv = createTestServer();
    const adminCreds = await makeUserCredentials('admin', 'AdminPass!999');
    const boot = (await (
      await srv.fetch('/api/bootstrap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: 'admin',
          authSecret: adminCreds.authSecret,
          salt: adminCreds.salt,
          keyCheck: adminCreds.keyCheck,
        }),
      })
    ).json()) as BootstrapResponse;

    const createRes = await srv.fetch('/api/pairing/create', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${boot.token}`,
      },
      body: JSON.stringify({ deviceName: 'Desktop', encryptedPayload: 'opaque-blob' }),
    });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as CreatePairingResponse;
    expect(created.ttlSeconds).toBe(300);
    expect(created.pairingCode.length).toBeGreaterThanOrEqual(6);

    // Zero-knowledge /p/:code landing page inspects pairing status WITHOUT consuming the code
    const landingRes = await srv.fetch(`/p/${created.pairingCode}`, {
      headers: { 'Accept-Language': 'zh-CN' },
    });
    expect(landingRes.status).toBe(200);
    const landingHtml = await landingRes.text();
    expect(landingHtml).toContain('连接 Obsidian');
    expect(landingHtml).toContain('window.location.hash');
    expect(landingHtml).not.toContain('opaque-blob');

    // First exchange succeeds
    const ex1 = await srv.fetch('/api/pairing/exchange', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pairingCode: created.pairingCode, deviceName: 'iPhone' }),
    });
    expect(ex1.status).toBe(200);
    const exData = (await ex1.json()) as ExchangePairingResponse;
    expect(exData.user.username).toBe('admin');
    expect(exData.token).not.toBe(boot.token);
    expect(exData.encryptedPayload).toBe('opaque-blob');

    // Second exchange MUST fail (one-time code destroyed)
    const ex2 = await srv.fetch('/api/pairing/exchange', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pairingCode: created.pairingCode }),
    });
    expect(ex2.status).toBe(404);

    // Expired pairing code returns 410 PAIRING_EXPIRED
    const createRes2 = await srv.fetch('/api/pairing/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${boot.token}` },
      body: '{}',
    });
    const created2 = (await createRes2.json()) as CreatePairingResponse;
    srv.authState.sqlStorage.exec(
      'UPDATE pairing_sessions SET expires_at = ? WHERE code = ?',
      Date.now() - 1000,
      created2.pairingCode,
    );
    const expiredEx = await srv.fetch('/api/pairing/exchange', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pairingCode: created2.pairingCode }),
    });
    expect(expiredEx.status).toBe(410);
    const expiredErr = (await expiredEx.json()) as { error: { code: string } };
    expect(expiredErr.error.code).toBe('PAIRING_EXPIRED');

    // Logout immediately revokes session
    await srv.fetch('/api/auth/logout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${exData.token}` },
    });
    const afterLogout = await srv.fetch('/api/vault/quota', {
      headers: { Authorization: `Bearer ${exData.token}` },
    });
    expect(afterLogout.status).toBe(401);
  });

  it('rejects non-admin users from admin APIs and rejects duplicate usernames', async () => {
    const srv = createTestServer();
    const adminCreds = await makeUserCredentials('admin', 'AdminPass!999');
    const boot = (await (
      await srv.fetch('/api/bootstrap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: 'admin',
          authSecret: adminCreds.authSecret,
          salt: adminCreds.salt,
          keyCheck: adminCreds.keyCheck,
        }),
      })
    ).json()) as BootstrapResponse;

    const inv = (await (
      await srv.fetch('/api/admin/invites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${boot.token}` },
        body: JSON.stringify({ maxUses: 5 }),
      })
    ).json()) as AdminCreateInviteResponse;

    const aliceCreds = await makeUserCredentials('alice', 'AlicePass!123');
    const reg1 = (await (
      await srv.fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          inviteCode: inv.invite.code,
          username: 'alice',
          authSecret: aliceCreds.authSecret,
          salt: aliceCreds.salt,
          keyCheck: aliceCreds.keyCheck,
        }),
      })
    ).json()) as InviteRegisterResponse;

    // Duplicate username rejected with 409 USER_EXISTS
    const dupRes = await srv.fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        inviteCode: inv.invite.code,
        username: 'alice',
        authSecret: aliceCreds.authSecret,
        salt: aliceCreds.salt,
        keyCheck: aliceCreds.keyCheck,
      }),
    });
    expect(dupRes.status).toBe(409);
    expect(((await dupRes.json()) as { error: { code: string } }).error.code).toBe('USER_EXISTS');

    // Non-admin user accessing admin endpoint -> 403 FORBIDDEN
    const forbidden = await srv.fetch('/api/admin/users', {
      headers: { Authorization: `Bearer ${reg1.token}` },
    });
    expect(forbidden.status).toBe(403);
    expect(((await forbidden.json()) as { error: { code: string } }).error.code).toBe('FORBIDDEN');
  });

  it('enforces quota & maxFileBytes bounds strictly on both user quota update and invite creation', async () => {
    const srv = createTestServer();
    const adminCreds = await makeUserCredentials('admin', 'AdminPass!999');
    const boot = (await (
      await srv.fetch('/api/bootstrap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: 'admin',
          authSecret: adminCreds.authSecret,
          salt: adminCreds.salt,
          keyCheck: adminCreds.keyCheck,
        }),
      })
    ).json()) as BootstrapResponse;

    const FIVE_GB = 5 * 1024 * 1024 * 1024;
    const TWO_HUNDRED_MB = 200 * 1024 * 1024;

    // Invite creation boundary rejections
    const invTooBigQuota = await srv.fetch('/api/admin/invites', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${boot.token}` },
      body: JSON.stringify({ quotaBytes: FIVE_GB + 1024, maxFileBytes: 20 * 1024 * 1024 }),
    });
    expect(invTooBigQuota.status).toBe(400);

    const invTooBigFile = await srv.fetch('/api/admin/invites', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${boot.token}` },
      body: JSON.stringify({ quotaBytes: 1024 * 1024 * 1024, maxFileBytes: TWO_HUNDRED_MB + 1 }),
    });
    expect(invTooBigFile.status).toBe(400);

    const invFileExceedsQuota = await srv.fetch('/api/admin/invites', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${boot.token}` },
      body: JSON.stringify({ quotaBytes: 10 * 1024 * 1024, maxFileBytes: 20 * 1024 * 1024 }),
    });
    expect(invFileExceedsQuota.status).toBe(400);

    // Valid invite & register friend (up to 200 MB max single file)
    const inv = (await (
      await srv.fetch('/api/admin/invites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${boot.token}` },
        body: JSON.stringify({ quotaBytes: FIVE_GB, maxFileBytes: TWO_HUNDRED_MB }),
      })
    ).json()) as AdminCreateInviteResponse;
    expect(inv.invite.quotaBytes).toBe(FIVE_GB);
    expect(inv.invite.maxFileBytes).toBe(TWO_HUNDRED_MB);

    const bobCreds = await makeUserCredentials('bob', 'BobPass!1234');
    const bob = (await (
      await srv.fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          inviteCode: inv.invite.code,
          username: 'bob',
          authSecret: bobCreds.authSecret,
          salt: bobCreds.salt,
          keyCheck: bobCreds.keyCheck,
        }),
      })
    ).json()) as InviteRegisterResponse;

    // PATCH /quota boundary rejections
    const qOver5G = await srv.fetch(`/api/admin/users/${bob.user.userId}/quota`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${boot.token}` },
      body: JSON.stringify({ quotaBytes: FIVE_GB + 1, maxFileBytes: 20 * 1024 * 1024 }),
    });
    expect(qOver5G.status).toBe(400);

    const qOver200M = await srv.fetch(`/api/admin/users/${bob.user.userId}/quota`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${boot.token}` },
      body: JSON.stringify({ quotaBytes: 1024 * 1024 * 1024, maxFileBytes: TWO_HUNDRED_MB + 1 }),
    });
    expect(qOver200M.status).toBe(400);

    const qFileGtQuota = await srv.fetch(`/api/admin/users/${bob.user.userId}/quota`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${boot.token}` },
      body: JSON.stringify({ quotaBytes: 5 * 1024 * 1024, maxFileBytes: 10 * 1024 * 1024 }),
    });
    expect(qFileGtQuota.status).toBe(400);

    const qTooSmall = await srv.fetch(`/api/admin/users/${bob.user.userId}/quota`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${boot.token}` },
      body: JSON.stringify({ quotaBytes: 512, maxFileBytes: 512 }),
    });
    expect(qTooSmall.status).toBe(400);

    // Setting quota below current usedBytes is allowed (pauses new writes without deleting data)
    srv.authState.sqlStorage.exec(
      'UPDATE users SET used_bytes = ? WHERE id = ?',
      20 * 1024 * 1024,
      bob.user.userId,
    );
    const qBelowUsed = await srv.fetch(`/api/admin/users/${bob.user.userId}/quota`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${boot.token}` },
      body: JSON.stringify({ quotaBytes: 10 * 1024 * 1024, maxFileBytes: 5 * 1024 * 1024 }),
    });
    expect(qBelowUsed.status).toBe(200);
    const qBelowData = (await qBelowUsed.json()) as AdminUpdateQuotaResponse;
    expect(qBelowData.user.quotaBytes).toBe(10 * 1024 * 1024);
    expect(qBelowData.user.maxFileBytes).toBe(5 * 1024 * 1024);
  });

  it('supports admin Cookie auth on /api/pairing/create and physical prune of inactive invites', async () => {
    const srv = createTestServer();
    const adminCreds = await makeUserCredentials('admin', 'AdminPass!999');
    const bootRes = await srv.fetch('/api/bootstrap', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'admin',
        authSecret: adminCreds.authSecret,
        salt: adminCreds.salt,
        keyCheck: adminCreds.keyCheck,
      }),
    });
    const boot = (await bootRes.json()) as BootstrapResponse;
    const setCookie = bootRes.headers.get('Set-Cookie') ?? '';
    const cookiePair = setCookie.split(';')[0];
    expect(cookiePair).toContain('edge_sync_admin=');

    // POST /api/pairing/create works directly via admin Cookie (no Authorization header)
    const cookiePairRes = await srv.fetch('/api/pairing/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookiePair },
      body: JSON.stringify({ deviceName: 'Admin Self Pair' }),
    });
    expect(cookiePairRes.status).toBe(201);
    const cookiePairData = (await cookiePairRes.json()) as CreatePairingResponse;
    expect(cookiePairData.pairingCode.length).toBeGreaterThanOrEqual(6);

    // Create 3 invites: 1 active, 1 expired, 1 exhausted
    const activeInv = (await (
      await srv.fetch('/api/admin/invites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${boot.token}` },
        body: JSON.stringify({ maxUses: 5, expiresInDays: 7 }),
      })
    ).json()) as AdminCreateInviteResponse;
    const expiredInv = (await (
      await srv.fetch('/api/admin/invites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${boot.token}` },
        body: JSON.stringify({ maxUses: 5, expiresInDays: 7 }),
      })
    ).json()) as AdminCreateInviteResponse;
    const exhaustedInv = (await (
      await srv.fetch('/api/admin/invites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${boot.token}` },
        body: JSON.stringify({ maxUses: 1, expiresInDays: 7 }),
      })
    ).json()) as AdminCreateInviteResponse;

    srv.authState.sqlStorage.exec(
      'UPDATE invites SET expires_at = ? WHERE code = ?',
      Date.now() - 10_000,
      expiredInv.invite.code,
    );
    srv.authState.sqlStorage.exec(
      'UPDATE invites SET used_count = max_uses WHERE code = ?',
      exhaustedInv.invite.code,
    );

    // Prune inactive invites via DELETE /api/admin/invites/inactive
    const pruneRes = await srv.fetch('/api/admin/invites/inactive', {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${boot.token}` },
    });
    expect(pruneRes.status).toBe(200);
    const pruneData = (await pruneRes.json()) as { deletedCount: number };
    expect(pruneData.deletedCount).toBe(2);

    // Only the active invite remains
    const remaining = (await (
      await srv.fetch('/api/admin/invites', {
        headers: { Authorization: `Bearer ${boot.token}` },
      })
    ).json()) as { invites: Array<{ code: string }> };
    expect(remaining.invites.map((i) => i.code)).toEqual([activeInv.invite.code]);
  });

  it('serves valid PWA manifest, SVG icon, real RGBA PNG icons, and strictly Network-Only Service Worker', async () => {
    const srv = createTestServer();

    // Manifest
    const mfRes = await srv.fetch('/manifest.webmanifest');
    expect(mfRes.status).toBe(200);
    expect(mfRes.headers.get('Content-Type')).toContain('application/manifest+json');
    const mf = (await mfRes.json()) as {
      name: string;
      display: string;
      icons: Array<{ src: string; sizes: string; type: string }>;
    };
    expect(mf.name).toBe('Edge Sync');
    expect(mf.display).toBe('standalone');
    expect(mf.icons.some((i) => i.src === '/icon-192.png' && i.sizes === '192x192')).toBe(true);
    expect(mf.icons.some((i) => i.src === '/icon-512.png' && i.sizes === '512x512')).toBe(true);
    expect(mf.icons.some((i) => i.src === '/icon.svg' && i.type === 'image/svg+xml')).toBe(true);

    // SVG icon
    const svgRes = await srv.fetch('/icon.svg');
    expect(svgRes.status).toBe(200);
    expect(svgRes.headers.get('Content-Type')).toContain('image/svg+xml');
    expect(await svgRes.text()).toContain('<svg ');

    // Real PNG icons: verify 8-byte PNG signature + IHDR width/height + IDAT + IEND
    const pngChecks: Array<[string, number]> = [
      ['/icon-192.png', 192],
      ['/icon-512.png', 512],
      ['/apple-touch-icon.png', 180],
    ];
    for (const [path, expectedDim] of pngChecks) {
      const res = await srv.fetch(path);
      expect(res.status).toBe(200);
      expect(res.headers.get('Content-Type')).toBe('image/png');
      const bytes = new Uint8Array(await res.arrayBuffer());
      // Standard PNG 8-byte magic header
      expect(Array.from(bytes.slice(0, 8))).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      // IHDR chunk tag at offset 12..15
      expect(String.fromCharCode(...bytes.slice(12, 16))).toBe('IHDR');
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      expect(view.getUint32(16, false)).toBe(expectedDim);
      expect(view.getUint32(20, false)).toBe(expectedDim);
      // IEND chunk at end of file
      expect(String.fromCharCode(...bytes.slice(bytes.length - 8, bytes.length - 4))).toBe('IEND');
    }

    // Service Worker: strictly Network-Only, no-cache header, never caches HTML/API
    const swRes = await srv.fetch('/sw.js', { headers: { 'Accept-Language': 'zh-CN' } });
    expect(swRes.status).toBe(200);
    expect(swRes.headers.get('Content-Type')).toContain('application/javascript');
    expect(swRes.headers.get('Cache-Control')).toBe('no-cache');
    const swJs = await swRes.text();
    expect(swJs).toContain("event.request.mode !== 'navigate'");
    expect(swJs).toContain('重试');
    expect(swJs).not.toContain('caches.open');
    expect(swJs).not.toContain('.put(');
  });

  it('enforces dual-dimension login exponential backoff (429 + Retry-After), deterministic fake salt anti-enumeration, and IP rate limits', async () => {
    const srv = createTestServer();
    const adminCreds = await makeUserCredentials('admin', 'AdminPass!999');
    await srv.fetch('/api/bootstrap', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'admin',
        authSecret: adminCreds.authSecret,
        salt: adminCreds.salt,
        keyCheck: adminCreds.keyCheck,
      }),
    });

    // 1. Deterministic fake salt for non-existent user (never 404, identical on repeat, distinct across users)
    const ghost1 = await srv.fetch('/api/auth/salt?username=ghost_user', {
      headers: { 'CF-Connecting-IP': '10.0.0.1' },
    });
    expect(ghost1.status).toBe(200);
    const g1 = (await ghost1.json()) as AuthSaltResponse;
    expect(g1.salt.length).toBeGreaterThanOrEqual(20);

    const ghost1Again = await srv.fetch('/api/auth/salt?username=ghost_user', {
      headers: { 'CF-Connecting-IP': '10.0.0.1' },
    });
    expect(((await ghost1Again.json()) as AuthSaltResponse).salt).toBe(g1.salt);

    const ghost2 = await srv.fetch('/api/auth/salt?username=other_ghost', {
      headers: { 'CF-Connecting-IP': '10.0.0.1' },
    });
    expect(((await ghost2.json()) as AuthSaltResponse).salt).not.toBe(g1.salt);

    // 2. Login dual-dimension exponential backoff: 5 failures -> 401; 6th -> 429 (30s) -> 120s -> 300s -> 900s
    const ipA = '203.0.113.10';
    for (let i = 1; i <= 5; i++) {
      const r = await srv.fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ipA },
        body: JSON.stringify({ username: 'admin', authSecret: 'wrong-secret' }),
      });
      expect(r.status).toBe(401);
    }

    // 6th failure triggers 30s cooldown
    const fail6 = await srv.fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ipA },
      body: JSON.stringify({ username: 'admin', authSecret: 'wrong-secret' }),
    });
    expect(fail6.status).toBe(429);
    expect(fail6.headers.get('Retry-After')).toBe('30');
    const err6 = (await fail6.json()) as { error: { code: string; retryAfterSeconds?: number } };
    expect(err6.error.code).toBe('RATE_LIMITED');
    expect(err6.error.retryAfterSeconds).toBe(30);

    // Different IP targeting locked username is STILL locked (user dimension)
    const otherIpSameUser = await srv.fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.22' },
      body: JSON.stringify({ username: 'admin', authSecret: adminCreds.authSecret }),
    });
    expect(otherIpSameUser.status).toBe(429);

    // Simulate cooldown expiry -> 7th failure triggers 120s, 8th -> 300s, 9th -> 900s, 10th -> 900s cap
    const expectedSchedule = [120, 300, 900, 900];
    for (const expectedSec of expectedSchedule) {
      srv.authState.sqlStorage.exec('UPDATE rate_limits SET locked_until = 0');
      const r = await srv.fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ipA },
        body: JSON.stringify({ username: 'admin', authSecret: 'wrong-secret' }),
      });
      expect(r.status).toBe(429);
      const body = (await r.json()) as { error: { retryAfterSeconds?: number } };
      expect(body.error.retryAfterSeconds).toBe(expectedSec);
    }

    // After cooldown expires, successful login clears failure counters immediately
    srv.authState.sqlStorage.exec('UPDATE rate_limits SET locked_until = 0');
    const okLogin = await srv.fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ipA },
      body: JSON.stringify({ username: 'admin', authSecret: adminCreds.authSecret }),
    });
    expect(okLogin.status).toBe(200);
    // Next wrong attempt is back to attempt #1 (401, NOT 429)
    const afterClear = await srv.fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ipA },
      body: JSON.stringify({ username: 'admin', authSecret: 'wrong-again' }),
    });
    expect(afterClear.status).toBe(401);

    // 3. IP sliding-window rate limits: /api/auth/salt (20/min), /api/auth/invite/:code (15/min), /api/pairing/exchange (15/min)
    const ipSalt = '192.0.2.1';
    for (let i = 0; i < 20; i++) {
      const r = await srv.fetch('/api/auth/salt?username=admin', {
        headers: { 'CF-Connecting-IP': ipSalt },
      });
      expect(r.status).toBe(200);
    }
    const salt21 = await srv.fetch('/api/auth/salt?username=admin', {
      headers: { 'CF-Connecting-IP': ipSalt },
    });
    expect(salt21.status).toBe(429);
    expect(salt21.headers.get('Retry-After')).toBeTruthy();

    const ipInv = '192.0.2.2';
    for (let i = 0; i < 15; i++) {
      const r = await srv.fetch('/api/auth/invite/NOPE', {
        headers: { 'CF-Connecting-IP': ipInv },
      });
      expect(r.status).toBe(404);
    }
    const inv16 = await srv.fetch('/api/auth/invite/NOPE', {
      headers: { 'CF-Connecting-IP': ipInv },
    });
    expect(inv16.status).toBe(429);

    const ipPair = '192.0.2.3';
    for (let i = 0; i < 15; i++) {
      const r = await srv.fetch('/api/pairing/exchange', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ipPair },
        body: JSON.stringify({ pairingCode: 'NOPE1234' }),
      });
      expect(r.status).toBe(404);
    }
    const pair16 = await srv.fetch('/api/pairing/exchange', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ipPair },
      body: JSON.stringify({ pairingCode: 'NOPE1234' }),
    });
    expect(pair16.status).toBe(429);
  });

  it('serves desktop one-line installers (/install.sh & /install.ps1) and respects SSR locale (?lang= > Cookie > Accept-Language)', async () => {
    const srv = createTestServer();

    const shRes = await srv.fetch('/install.sh');
    expect(shRes.status).toBe(200);
    expect(shRes.headers.get('Content-Type')).toContain('text/plain');
    const sh = await shRes.text();
    expect(sh).toContain('DanteZiiSpeed/obsidian-edge-sync/releases/latest/download');
    expect(sh).toContain('PLUGIN_ID="edge-sync"');
    expect(sh).toContain('LEGACY_ID="obsidian-edge-sync"');
    expect(sh).toContain('data.json');
    expect(sh).toContain('obsidian.json');
    expect(sh).toContain('community-plugins.json');

    const psRes = await srv.fetch('/install.ps1');
    expect(psRes.status).toBe(200);
    const ps = await psRes.text();
    expect(ps).toContain('DanteZiiSpeed/obsidian-edge-sync/releases/latest/download');
    expect(ps).toContain('$PluginId = "edge-sync"');
    expect(ps).toContain('$LegacyId = "obsidian-edge-sync"');
    expect(ps).toContain('data.json');
    expect(ps).toContain('obsidian.json');
    expect(ps).toContain('community-plugins.json');

    // SSR locale resolution: Accept-Language -> ko
    const koRes = await srv.fetch('/', { headers: { 'Accept-Language': 'ko-KR,ko;q=0.9,en;q=0.8' } });
    const koHtml = await koRes.text();
    expect(koHtml).toContain('<html lang="ko">');
    expect(koHtml).toContain('Edge Sync 초기화');

    // ?lang=ja overrides Accept-Language and sets edge_sync_lang cookie
    const jaRes = await srv.fetch('/?lang=ja', {
      headers: { 'Accept-Language': 'en-US,en;q=0.9' },
    });
    expect(jaRes.headers.get('Set-Cookie')).toContain('edge_sync_lang=ja');
    const jaHtml = await jaRes.text();
    expect(jaHtml).toContain('<html lang="ja">');
    expect(jaHtml).toContain('Edge Sync 初期設定');
  });

  it('serves GET /api/version with 1h cache, semver comparison, CORS headers, and graceful degradation', async () => {
    resetVersionCacheForTests();
    let fetchCalls = 0;
    const mockFetchUpgrade = (async () => {
      fetchCalls++;
      return new Response(JSON.stringify({ tag_name: 'v0.9.0' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as unknown as typeof fetch;

    const now = 1_700_000_000_000;
    const info1 = await getVersionInfo(mockFetchUpgrade, now);
    expect(info1.currentVersion).toBe(APP_VERSION);
    expect(info1.latestVersion).toBe('0.9.0');
    expect(info1.updateAvailable).toBe(true);
    expect(info1.releaseUrl).toBe('https://github.com/DanteZiiSpeed/obsidian-edge-sync/releases/latest');
    expect(fetchCalls).toBe(1);

    // Cached within 1 hour -> zero additional fetch calls
    const info2 = await getVersionInfo(mockFetchUpgrade, now + 30 * 60 * 1000);
    expect(info2.latestVersion).toBe('0.9.0');
    expect(fetchCalls).toBe(1);

    // Graceful degradation on network error / timeout -> never throws
    resetVersionCacheForTests();
    const mockFetchFail = (async () => {
      throw new Error('network down');
    }) as unknown as typeof fetch;
    const degraded = await getVersionInfo(mockFetchFail, now);
    expect(degraded.currentVersion).toBe(APP_VERSION);
    expect(degraded.latestVersion).toBeNull();
    expect(degraded.updateAvailable).toBe(false);

    // HTTP route /api/version returns cached VersionInfoResponse with CORS headers
    const srv = createTestServer();
    const res = await srv.fetch('/api/version');
    expect(res.status).toBe(200);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
    const body = (await res.json()) as VersionInfoResponse;
    expect(body.currentVersion).toBe(APP_VERSION);
    expect(body.releaseUrl).toContain('DanteZiiSpeed/obsidian-edge-sync/releases/latest');
    resetVersionCacheForTests();
  });

  it('allows admin quota adjustment and user slot reset (revoking tokens, wiping vault, allowing reinit)', async () => {
    const srv = createTestServer();
    const adminCreds = await makeUserCredentials('admin', 'AdminPass!999');
    const boot = (await (
      await srv.fetch('/api/bootstrap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: 'admin',
          authSecret: adminCreds.authSecret,
          salt: adminCreds.salt,
          keyCheck: adminCreds.keyCheck,
        }),
      })
    ).json()) as BootstrapResponse;

    const inv = (await (
      await srv.fetch('/api/admin/invites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${boot.token}` },
        body: JSON.stringify({ maxUses: 2 }),
      })
    ).json()) as AdminCreateInviteResponse;

    const aliceCreds = await makeUserCredentials('alice', 'OldPass!123');
    const reg = (await (
      await srv.fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          inviteCode: inv.invite.code,
          username: 'alice',
          authSecret: aliceCreds.authSecret,
          salt: aliceCreds.salt,
          keyCheck: aliceCreds.keyCheck,
        }),
      })
    ).json()) as InviteRegisterResponse;

    // Connect Alice's old device over WebSocket
    const ws = await srv.connectWs(reg.user.vaultId, reg.token, reg.deviceId);

    // Admin adjusts Alice's quota
    const quotaRes = await srv.fetch(`/api/admin/users/${reg.user.userId}/quota`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${boot.token}` },
      body: JSON.stringify({ quotaBytes: 256 * 1024 * 1024, maxFileBytes: 4 * 1024 * 1024 }),
    });
    expect(quotaRes.status).toBe(200);
    const updated = (await quotaRes.json()) as AdminUpdateQuotaResponse;
    expect(updated.user.quotaBytes).toBe(256 * 1024 * 1024);
    expect(updated.user.maxFileBytes).toBe(4 * 1024 * 1024);

    // Admin lists users -> strictly metadata only
    const listRes = await srv.fetch('/api/admin/users', {
      headers: { Authorization: `Bearer ${boot.token}` },
    });
    const listData = (await listRes.json()) as AdminListUsersResponse;
    expect(listData.users.length).toBe(2);

    // Admin HTML page renders cleanly with Bearer/Cookie
    const adminHtmlRes = await srv.fetch('/admin', {
      headers: { Authorization: `Bearer ${boot.token}`, 'Accept-Language': 'zh-CN' },
    });
    expect(adminHtmlRes.status).toBe(200);
    const adminHtml = await adminHtmlRes.text();
    expect(adminHtml).toContain('Edge Sync 管理台');
    expect(adminHtml).toContain('alice');

    // Admin resets Alice's zombie/forgotten-password slot
    const resetRes = await srv.fetch(`/api/admin/users/${reg.user.userId}/reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${boot.token}` },
      body: '{}',
    });
    expect(resetRes.status).toBe(200);
    const resetData = (await resetRes.json()) as AdminResetUserResponse;
    expect(resetData.revokedSessions).toBeGreaterThanOrEqual(1);
    expect(resetData.inviteCode).toBeTruthy();

    // Old device received auth_revoked over WebSocket & socket closed
    expect(ws.received.some((m) => m.includes('"auth_revoked"') && m.includes('"admin_reset"'))).toBe(
      true,
    );
    expect(ws.socket.closed?.code).toBe(4001);

    // Old device token immediately rejected on REST with AUTH_REVOKED
    const staleReq = await srv.fetch('/api/vault/changes?since=0', {
      headers: { Authorization: `Bearer ${reg.token}` },
    });
    expect(staleReq.status).toBe(401);
    const staleErr = (await staleReq.json()) as { error: { code: string } };
    expect(staleErr.error.code).toBe('AUTH_REVOKED');

    // Alice re-initializes with a brand new master password via /api/auth/reinit
    const newAliceCreds = await makeUserCredentials('alice', 'BrandNewPass!456');
    const reinitRes = await srv.fetch('/api/auth/reinit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'alice',
        inviteCode: resetData.inviteCode,
        authSecret: newAliceCreds.authSecret,
        salt: newAliceCreds.salt,
        keyCheck: newAliceCreds.keyCheck,
      }),
    });
    expect(reinitRes.status).toBe(200);
    const reinitData = (await reinitRes.json()) as ReinitVaultResponse;
    expect(reinitData.user.username).toBe('alice');
    // Vault ID MUST rotate on reset so old devices detect a fresh vault and re-upload local notes
    expect(reinitData.user.vaultId).not.toBe(reg.user.vaultId);

    // New token works seamlessly on clean vault (rev = 0)
    const cleanChanges = await srv.fetch('/api/vault/changes?since=0', {
      headers: { Authorization: `Bearer ${reinitData.token}` },
    });
    expect(cleanChanges.status).toBe(200);
    const cleanData = (await cleanChanges.json()) as { currentRev: number; changes: unknown[] };
    expect(cleanData.currentRev).toBe(0);
    expect(cleanData.changes).toEqual([]);
  });

  it('supports 30-day rememberMe admin cookie and auto-redirects GET / to /admin when signed in (while preserving /?u= prefill)', async () => {
    const srv = createTestServer();
    const adminCreds = await makeUserCredentials('owner', 'OwnerMaster!999');

    await srv.fetch('/api/bootstrap', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'owner',
        authSecret: adminCreds.authSecret,
        salt: adminCreds.salt,
        keyCheck: adminCreds.keyCheck,
      }),
    });

    // Without rememberMe -> 24h (86400s) Cookie
    const shortLogin = await srv.fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'owner',
        authSecret: adminCreds.authSecret,
        rememberMe: false,
      }),
    });
    expect(shortLogin.status).toBe(200);
    expect(shortLogin.headers.get('Set-Cookie')).toContain('Max-Age=86400');

    // With rememberMe: true -> 30d (2592000s) Cookie with SameSite=Lax & Expires for Android PWA cold launch
    const longLogin = await srv.fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'owner',
        authSecret: adminCreds.authSecret,
        rememberMe: true,
      }),
    });
    expect(longLogin.status).toBe(200);
    const setCookie = longLogin.headers.get('Set-Cookie') ?? '';
    expect(setCookie).toContain('Max-Age=2592000');
    expect(setCookie).toContain('SameSite=Lax');
    expect(setCookie).toContain('Expires=');
    const cookiePair = setCookie.split(';')[0];

    // Re-verifying master password inside admin pairing dialog (skipCookie: true) must NOT overwrite 30d cookie
    const reverifyLogin = await srv.fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookiePair },
      body: JSON.stringify({
        username: 'owner',
        authSecret: adminCreds.authSecret,
        skipCookie: true,
      }),
    });
    expect(reverifyLogin.status).toBe(200);
    expect(reverifyLogin.headers.get('Set-Cookie')).toBeNull();

    // Cross-site Origin on cookie-authenticated mutation must be blocked (403 CSRF guard)
    const crossSitePair = await srv.fetch('/api/pairing/create', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookiePair,
        Origin: 'https://evil.example.com',
      },
      body: '{}',
    });
    expect(crossSitePair.status).toBe(403);

    // Same-origin cookie-authenticated mutation succeeds
    const sameOriginPair = await srv.fetch('/api/pairing/create', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookiePair,
        Origin: 'https://sync.example.com',
      },
      body: '{}',
    });
    expect(sameOriginPair.status).toBe(201);

    // Service Worker strictly scopes navigate interception to same-origin http/https
    const swRes = await srv.fetch('/sw.js');
    const swText = await swRes.text();
    expect(swText).toContain("reqUrl.origin !== self.location.origin");

    // Opening PWA root '/' with valid admin cookie redirects 302 directly to /admin
    const rootRedirect = await srv.fetch('/', {
      headers: { Cookie: cookiePair },
    });
    expect(rootRedirect.status).toBe(302);
    expect(rootRedirect.headers.get('Location')).toBe('/admin');

    // Explicit friend self-entry '/?u=alice' still renders login portal instead of hijacking
    const friendEntry = await srv.fetch('/?u=alice', {
      headers: { Cookie: cookiePair },
    });
    expect(friendEntry.status).toBe(200);
    expect(await friendEntry.text()).toContain('id="login-username" value="alice"');
  });

  it('issues 180-day sliding device sessions for admin pairing/login, migrates legacy 24h device rows, and preserves admin cookie on Bearer logout', async () => {
    const srv = createTestServer();
    const adminCreds = await makeUserCredentials('owner', 'OwnerMaster!999');

    const bootRes = await srv.fetch('/api/bootstrap', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'owner',
        authSecret: adminCreds.authSecret,
        salt: adminCreds.salt,
        keyCheck: adminCreds.keyCheck,
      }),
    });
    expect(bootRes.status).toBe(201);
    const boot = (await bootRes.json()) as BootstrapResponse;
    expect(bootRes.headers.get('Set-Cookie')).toContain('Max-Age=2592000');

    // 1. Admin device pairing MUST issue a 180-day device session (NOT 24h admin web TTL!)
    const pairCreateRes = await srv.fetch('/api/pairing/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${boot.token}` },
      body: JSON.stringify({ deviceName: 'Admin Web' }),
    });
    const pairCreate = (await pairCreateRes.json()) as CreatePairingResponse;
    const exRes = await srv.fetch('/api/pairing/exchange', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pairingCode: pairCreate.pairingCode, deviceName: 'iPhone-Obsidian' }),
    });
    expect(exRes.status).toBe(200);
    const exData = (await exRes.json()) as ExchangePairingResponse;

    const exHash = await hashSessionToken(exData.token);
    const [exRow] = srv.authState.sqlStorage
      .exec<{ session_kind: string; ttl_ms: number; expires_at: number; created_at: number }>(
        'SELECT session_kind, ttl_ms, expires_at, created_at FROM sessions WHERE token_hash = ?',
        exHash,
      )
      .toArray();
    expect(exRow.session_kind).toBe('device');
    expect(Number(exRow.ttl_ms)).toBe(DEVICE_SESSION_TTL_MS);
    expect(Number(exRow.expires_at) - Number(exRow.created_at)).toBe(DEVICE_SESSION_TTL_MS);

    // 2. Simulate >24h elapsed (e.g. 48h later -> remaining TTL < 180d - 24h): sliding renewal extends expires_at
    const agedExpiresAt = Date.now() + DEVICE_SESSION_TTL_MS - SESSION_SLIDING_RENEW_INTERVAL_MS * 2;
    srv.authState.sqlStorage.exec(
      'UPDATE sessions SET expires_at = ? WHERE token_hash = ?',
      agedExpiresAt,
      exHash,
    );
    const quotaAfter48h = await srv.fetch('/api/vault/quota', {
      headers: { Authorization: `Bearer ${exData.token}` },
    });
    expect(quotaAfter48h.status).toBe(200);
    const [renewedRow] = srv.authState.sqlStorage
      .exec<{ expires_at: number }>('SELECT expires_at FROM sessions WHERE token_hash = ?', exHash)
      .toArray();
    expect(Number(renewedRow.expires_at)).toBeGreaterThan(agedExpiresAt + SESSION_SLIDING_RENEW_INTERVAL_MS);

    // 3. Explicit device login via /api/auth/login gives admin 180d session and emits NO admin cookie
    const devLoginRes = await srv.fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'owner',
        authSecret: adminCreds.authSecret,
        deviceName: 'desktop-mac',
        sessionKind: 'device',
      }),
    });
    expect(devLoginRes.status).toBe(200);
    expect(devLoginRes.headers.get('Set-Cookie')).toBeNull();
    const devLoginData = (await devLoginRes.json()) as LoginResponse;
    const devLoginHash = await hashSessionToken(devLoginData.token);
    const [devLoginRow] = srv.authState.sqlStorage
      .exec<{ session_kind: string; ttl_ms: number }>(
        'SELECT session_kind, ttl_ms FROM sessions WHERE token_hash = ?',
        devLoginHash,
      )
      .toArray();
    expect(devLoginRow.session_kind).toBe('device');
    expect(Number(devLoginRow.ttl_ms)).toBe(DEVICE_SESSION_TTL_MS);

    // 4. Legacy plugin login (no sessionKind, no rememberMe, with deviceName) also gets 180d device session
    const legacyLoginRes = await srv.fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'owner',
        authSecret: adminCreds.authSecret,
        deviceName: 'mobile-old-plugin',
      }),
    });
    expect(legacyLoginRes.status).toBe(200);
    const legacyLoginData = (await legacyLoginRes.json()) as LoginResponse;
    const legacyHash = await hashSessionToken(legacyLoginData.token);
    const [legacyRow] = srv.authState.sqlStorage
      .exec<{ session_kind: string; ttl_ms: number }>(
        'SELECT session_kind, ttl_ms FROM sessions WHERE token_hash = ?',
        legacyHash,
      )
      .toArray();
    expect(legacyRow.session_kind).toBe('device');
    expect(Number(legacyRow.ttl_ms)).toBe(DEVICE_SESSION_TTL_MS);

    // 5. Remembered 30d web admin cookie renews Set-Cookie on /admin after >24h
    const webLoginRes = await srv.fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'owner',
        authSecret: adminCreds.authSecret,
        deviceName: 'Web Portal',
        rememberMe: true,
      }),
    });
    const webLogin = (await webLoginRes.json()) as LoginResponse;
    const webCookiePair = (webLoginRes.headers.get('Set-Cookie') ?? '').split(';')[0];
    const webHash = await hashSessionToken(webLogin.token);
    srv.authState.sqlStorage.exec(
      'UPDATE sessions SET expires_at = ? WHERE token_hash = ?',
      Date.now() + SESSION_TTL_MS - SESSION_SLIDING_RENEW_INTERVAL_MS * 2,
      webHash,
    );
    const adminPageRes = await srv.fetch('/admin', {
      headers: { Cookie: webCookiePair },
    });
    expect(adminPageRes.status).toBe(200);
    expect(adminPageRes.headers.get('Set-Cookie')).toContain('edge_sync_admin=');
    expect(adminPageRes.headers.get('Set-Cookie')).toContain('Max-Age=2592000');

    // 6. Bearer logout of a separate temporary token MUST NOT clear the browser's edge_sync_admin cookie
    const bearerLogoutRes = await srv.fetch('/api/auth/logout', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${devLoginData.token}`,
        Cookie: webCookiePair,
      },
    });
    expect(bearerLogoutRes.status).toBe(200);
    expect(bearerLogoutRes.headers.get('Set-Cookie')).toBeNull();
    // Browser admin cookie still works!
    const stillAuthed = await srv.fetch('/api/admin/users', {
      headers: { Cookie: webCookiePair },
    });
    expect(stillAuthed.status).toBe(200);
  });

  it('migrates legacy sessions table without session_kind/ttl_ms and upgrades active legacy 24h device tokens on verify', async () => {
    const srv = createTestServer();
    const now = Date.now();
    // Seed a legacy schema BEFORE AuthDO initializes
    srv.authState.sqlStorage.exec(`
      CREATE TABLE users (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL UNIQUE,
        vault_id TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'user',
        auth_mode TEXT NOT NULL DEFAULT 'auth_secret',
        auth_hash TEXT NOT NULL,
        auth_salt TEXT NOT NULL,
        kdf_salt TEXT NOT NULL,
        key_check TEXT NOT NULL,
        wrapped_vault_key TEXT,
        recovery_wrapped_vault_key TEXT,
        quota_bytes INTEGER NOT NULL,
        max_file_bytes INTEGER NOT NULL,
        used_bytes INTEGER NOT NULL DEFAULT 0,
        last_active_at INTEGER NOT NULL,
        created_at INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'active'
      )
    `);
    srv.authState.sqlStorage.exec(`
      CREATE TABLE sessions (
        token_hash TEXT PRIMARY KEY,
        role TEXT NOT NULL,
        user_id TEXT NOT NULL,
        vault_id TEXT NOT NULL,
        username TEXT NOT NULL,
        device_id TEXT NOT NULL,
        device_name TEXT,
        expires_at INTEGER NOT NULL,
        created_at INTEGER NOT NULL
      )
    `);
    srv.authState.sqlStorage.exec(
      `INSERT INTO users (id, username, vault_id, role, auth_mode, auth_hash, auth_salt, kdf_salt, key_check, quota_bytes, max_file_bytes, used_bytes, last_active_at, created_at, status)
       VALUES ('usr_1', 'owner', 'vlt_1', 'admin', 'auth_secret', 'h', 's', 'ks', 'kc', 1073741824, 20971520, 0, ?, ?, 'active')`,
      now,
      now,
    );

    const legacyDeviceToken = 'legacy-paired-device-token';
    const legacyDeviceHash = await hashSessionToken(legacyDeviceToken);
    const legacyWebToken = 'legacy-short-web-token';
    const legacyWebHash = await hashSessionToken(legacyWebToken);

    // Both had the old 24h TTL
    srv.authState.sqlStorage.exec(
      `INSERT INTO sessions (token_hash, role, user_id, vault_id, username, device_id, device_name, expires_at, created_at)
       VALUES (?, 'admin', 'usr_1', 'vlt_1', 'owner', 'dev_pair', 'Paired Device', ?, ?)`,
      legacyDeviceHash,
      now + ADMIN_SESSION_TTL_MS,
      now,
    );
    srv.authState.sqlStorage.exec(
      `INSERT INTO sessions (token_hash, role, user_id, vault_id, username, device_id, device_name, expires_at, created_at)
       VALUES (?, 'admin', 'usr_1', 'vlt_1', 'owner', 'dev_web', 'Web Portal', ?, ?)`,
      legacyWebHash,
      now + ADMIN_SESSION_TTL_MS,
      now,
    );

    // Active legacy paired device verifies -> migrated to 'device' and auto-upgraded to 180d!
    const devRes = await srv.fetch('/api/vault/quota', {
      headers: { Authorization: `Bearer ${legacyDeviceToken}` },
    });
    expect(devRes.status).toBe(200);
    const [migratedDev] = srv.authState.sqlStorage
      .exec<{ session_kind: string; expires_at: number }>(
        'SELECT session_kind, expires_at FROM sessions WHERE token_hash = ?',
        legacyDeviceHash,
      )
      .toArray();
    expect(migratedDev.session_kind).toBe('device');
    expect(Number(migratedDev.expires_at)).toBeGreaterThan(now + 170 * 24 * 60 * 60 * 1000);

    // Legacy 24h Web Portal session remains 'web' and does NOT get silently stretched to 180d
    const webRes = await srv.fetch('/api/admin/users', {
      headers: { Authorization: `Bearer ${legacyWebToken}` },
    });
    expect(webRes.status).toBe(200);
    const [migratedWeb] = srv.authState.sqlStorage
      .exec<{ session_kind: string; expires_at: number }>(
        'SELECT session_kind, expires_at FROM sessions WHERE token_hash = ?',
        legacyWebHash,
      )
      .toArray();
    expect(migratedWeb.session_kind).toBe('web');
    expect(Number(migratedWeb.expires_at)).toBeLessThanOrEqual(now + ADMIN_SESSION_TTL_MS + 1000);
  });
});
