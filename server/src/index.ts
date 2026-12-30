import type {
  AdminCreateInviteResponse,
  AdminListInvitesResponse,
  AdminListUsersResponse,
  AdminResetUserResponse,
  AdminUpdateQuotaResponse,
  BootstrapResponse,
  InviteRecord,
  InviteRegisterResponse,
  LoginResponse,
  ReinitVaultResponse,
  ServerStatusResponse,
  UserRole,
} from '@edge-sync/protocol';
import { AuthDO } from './auth-do';
import type { DOStubLike, Env } from './env';
import {
  clearSessionCookie,
  CORS_HEADERS,
  errorResponse,
  extractBearerToken,
  htmlResponse,
  isSameOriginCookieMutationAllowed,
  jsonResponse,
  makePreferenceCookie,
  makeSessionCookie,
  parseCookies,
  parseJsonBody,
} from './http';
import { detectRequestLocale, getTranslations, LANG_COOKIE_NAME } from './i18n';
import { installPs1Response, installShResponse } from './install-scripts';
import {
  pwaIconPngResponse,
  pwaIconSvgResponse,
  pwaManifestResponse,
  pwaSwResponse,
} from './pwa';
import type { VerifiedSession } from './types';
import { VaultDO } from './vault-do';
import { getVersionInfo } from './version';
import {
  renderAdminPage,
  renderBootstrapPage,
  renderInvitePage,
  renderPairingLandingPage,
  renderPortalPage,
} from './web-ui';

export { AuthDO, VaultDO };

const AUTH_DO_NAME = 'global-auth';
const ADMIN_COOKIE_NAME = 'edge_sync_admin';
const ADMIN_COOKIE_DEFAULT_MAX_AGE = 24 * 60 * 60;
const ADMIN_COOKIE_REMEMBER_MAX_AGE = 30 * 24 * 60 * 60;
const LANG_COOKIE_MAX_AGE = 365 * 24 * 60 * 60;

function getAuthStub(env: Env): DOStubLike {
  return env.AUTH_DO.get(env.AUTH_DO.idFromName(AUTH_DO_NAME));
}

function getVaultStub(env: Env, vaultId: string): DOStubLike {
  return env.VAULT_DO.get(env.VAULT_DO.idFromName(vaultId));
}

function extractClientIp(request: Request): string {
  const cf = request.headers.get('CF-Connecting-IP')?.trim();
  if (cf) return cf;
  const xff = request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim();
  if (xff) return xff;
  return 'unknown';
}

async function readJson<T>(res: Response): Promise<T> {
  const raw: unknown = await res.json();
  return raw as T;
}

async function verifyToken(
  env: Env,
  token: string | null,
  requiredRole?: UserRole,
): Promise<{ ok: true; session: VerifiedSession } | { ok: false; response: Response }> {
  if (!token) {
    return { ok: false, response: errorResponse(401, 'UNAUTHORIZED', '缺少认证令牌') };
  }
  const auth = getAuthStub(env);
  const res = await auth.fetch('http://auth/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, requiredRole }),
  });
  if (!res.ok) {
    return { ok: false, response: res };
  }
  const session = await readJson<VerifiedSession>(res);
  return { ok: true, session };
}

function extractAdminToken(request: Request): string | null {
  const bearer = extractBearerToken(request);
  if (bearer) return bearer;
  const cookies = parseCookies(request);
  return cookies[ADMIN_COOKIE_NAME] ?? null;
}

function isSecureRequest(url: URL): boolean {
  return url.protocol === 'https:';
}

function appendSetCookie(response: Response, cookieHeader: string): Response {
  const headers = new Headers(response.headers);
  headers.append('Set-Cookie', cookieHeader);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

async function reportUsage(
  env: Env,
  ctx: ExecutionContext | undefined,
  userId: string,
  usedBytes?: number,
): Promise<void> {
  const auth = getAuthStub(env);
  const p = auth
    .fetch('http://auth/_internal/usage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, usedBytes, activeAt: Date.now() }),
    })
    .then(() => undefined)
    .catch(() => undefined);
  if (ctx && typeof ctx.waitUntil === 'function') {
    ctx.waitUntil(p);
  } else {
    await p;
  }
}

export async function handleRequest(
  request: Request,
  env: Env,
  ctx?: ExecutionContext,
): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();

  // CORS Preflight
  if (method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  // Health check
  if (method === 'GET' && path === '/api/health') {
    return jsonResponse({ ok: true, service: 'obsidian-edge-sync' });
  }

  // Compliant version check endpoint (1h cached, graceful fallback, CORS enabled)
  if (method === 'GET' && path === '/api/version') {
    const info = await getVersionInfo();
    return jsonResponse(info);
  }

  // Desktop one-line installers
  if (method === 'GET' && path === '/install.sh') {
    return installShResponse();
  }
  if (method === 'GET' && path === '/install.ps1') {
    return installPs1Response();
  }

  const cookies = parseCookies(request);
  const { locale, fromQuery } = detectRequestLocale(request, cookies);
  const secure = isSecureRequest(url);
  const langHeaders: Record<string, string> = fromQuery
    ? { 'Set-Cookie': makePreferenceCookie(LANG_COOKIE_NAME, locale, LANG_COOKIE_MAX_AGE, secure) }
    : {};

  // Lightweight Online-Only PWA assets
  if (method === 'GET' && path === '/manifest.webmanifest') {
    return pwaManifestResponse();
  }
  if (method === 'GET' && path === '/icon.svg') {
    return pwaIconSvgResponse();
  }
  if (method === 'GET' && path === '/icon-192.png') {
    return pwaIconPngResponse(192);
  }
  if (method === 'GET' && path === '/icon-512.png') {
    return pwaIconPngResponse(512);
  }
  if (method === 'GET' && path === '/apple-touch-icon.png') {
    return pwaIconPngResponse(180);
  }
  if (method === 'GET' && path === '/sw.js') {
    return pwaSwResponse(locale);
  }

  const auth = getAuthStub(env);
  const clientIp = extractClientIp(request);

  // =========================================================================
  // Embedded SSR Web UI Pages (zero frontend build step, 4-language SSR i18n)
  // =========================================================================
  if (method === 'GET' && path === '/') {
    const statusRes = await auth.fetch('http://auth/status');
    const statusData = await readJson<ServerStatusResponse>(statusRes);
    if (!statusData.bootstrapped) {
      return htmlResponse(renderBootstrapPage(locale), 200, langHeaders);
    }
    const prefillUsername = url.searchParams.get('u')?.trim() ?? '';
    if (!prefillUsername) {
      const adminToken = extractAdminToken(request);
      if (adminToken) {
        const verified = await verifyToken(env, adminToken, 'admin');
        if (verified.ok) {
          let redirectRes = new Response(null, {
            status: 302,
            headers: {
              Location: '/admin',
              'Cache-Control': 'no-store',
              ...langHeaders,
            },
          });
          if (
            !extractBearerToken(request) &&
            cookies[ADMIN_COOKIE_NAME] &&
            verified.session.renewed &&
            verified.session.ttlSeconds
          ) {
            redirectRes = appendSetCookie(
              redirectRes,
              makeSessionCookie(ADMIN_COOKIE_NAME, adminToken, verified.session.ttlSeconds, secure),
            );
          }
          return redirectRes;
        }
      }
    }
    return htmlResponse(renderPortalPage(prefillUsername, locale), 200, langHeaders);
  }

  // Zero-Knowledge QR Pairing Landing Page (/p/:code — #k= stays purely client-side!)
  if (method === 'GET' && path.startsWith('/p/')) {
    const code = decodeURIComponent(path.slice('/p/'.length)).trim();
    const res = await auth.fetch(`http://auth/pairing/status/${encodeURIComponent(code)}`, {
      headers: { 'X-Client-IP': clientIp },
    });
    const info = await readJson<{
      valid: boolean;
      expired: boolean;
      expiresAt?: number;
    }>(res);
    const officialMarket = env.OFFICIAL_PLUGIN_MARKET !== 'false';
    return htmlResponse(
      renderPairingLandingPage({
        code,
        valid: info.valid,
        expired: info.expired,
        expiresAt: info.expiresAt,
        origin: url.origin,
        officialMarket,
        locale,
      }),
      info.valid ? 200 : 410,
      langHeaders,
    );
  }

  if (method === 'GET' && path.startsWith('/invite/')) {
    const code = decodeURIComponent(path.slice('/invite/'.length)).trim();
    const res = await auth.fetch(`http://auth/invite/${encodeURIComponent(code)}`, {
      headers: { 'X-Client-IP': clientIp },
    });
    const t = getTranslations(locale);
    if (res.status === 429) {
      return htmlResponse(
        renderInvitePage({ code, valid: false, reason: t.networkError, locale }),
        429,
        langHeaders,
      );
    }
    if (!res.ok) {
      return htmlResponse(renderInvitePage({ code, valid: false, locale }), 404, langHeaders);
    }
    const info = await readJson<{
      valid: boolean;
      expired: boolean;
      exhausted: boolean;
      revoked: boolean;
      quotaBytes: number;
      maxFileBytes: number;
      targetUsername: string | null;
    }>(res);
    const reason = info.revoked
      ? t.statusRevoked
      : info.expired
        ? t.statusExpired
        : info.exhausted
          ? t.statusExhausted
          : undefined;
    return htmlResponse(
      renderInvitePage({
        code,
        valid: info.valid,
        reason,
        quotaBytes: info.quotaBytes,
        maxFileBytes: info.maxFileBytes,
        targetUsername: info.targetUsername,
        locale,
      }),
      info.valid ? 200 : 410,
      langHeaders,
    );
  }

  if (method === 'GET' && path === '/admin') {
    const adminToken = extractAdminToken(request);
    const verified = await verifyToken(env, adminToken, 'admin');
    if (!verified.ok) {
      return new Response(null, {
        status: 302,
        headers: { Location: '/', 'Cache-Control': 'no-store' },
      });
    }
    const [usersRes, invitesRes] = await Promise.all([
      auth.fetch('http://auth/admin/users'),
      auth.fetch('http://auth/admin/invites'),
    ]);
    const usersData = await readJson<AdminListUsersResponse>(usersRes);
    const invitesData = await readJson<AdminListInvitesResponse>(invitesRes);
    let pageRes = htmlResponse(
      renderAdminPage({
        adminUsername: verified.session.username,
        users: usersData.users,
        invites: invitesData.invites,
        totalUsedBytes: usersData.totalUsedBytes,
        origin: url.origin,
        locale,
      }),
      200,
      langHeaders,
    );
    if (
      !extractBearerToken(request) &&
      adminToken &&
      cookies[ADMIN_COOKIE_NAME] &&
      verified.session.renewed &&
      verified.session.ttlSeconds
    ) {
      pageRes = appendSetCookie(
        pageRes,
        makeSessionCookie(ADMIN_COOKIE_NAME, adminToken, verified.session.ttlSeconds, secure),
      );
    }
    return pageRes;
  }

  // =========================================================================
  // Auth / Bootstrap / Invite / Pairing REST APIs
  // =========================================================================
  if (method === 'GET' && path === '/api/status') {
    return auth.fetch('http://auth/status');
  }

  if (method === 'POST' && path === '/api/bootstrap') {
    const res = await auth.fetch('http://auth/bootstrap', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Client-IP': clientIp },
      body: await request.text(),
    });
    if (!res.ok) return res;
    const data = await readJson<BootstrapResponse>(res);
    const vault = getVaultStub(env, data.user.vaultId);
    await vault.fetch('http://vault/_internal/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        quotaBytes: data.user.quotaBytes,
        maxFileBytes: data.user.maxFileBytes,
      }),
    });
    return jsonResponse(data, 201, {
      'Set-Cookie': makeSessionCookie(
        ADMIN_COOKIE_NAME,
        data.token,
        ADMIN_COOKIE_REMEMBER_MAX_AGE,
        secure,
      ),
    });
  }

  if (method === 'GET' && path === '/api/auth/salt') {
    return auth.fetch(`http://auth/salt${url.search}`, {
      headers: { 'X-Client-IP': clientIp },
    });
  }

  if (method === 'GET' && path.startsWith('/api/auth/invite/')) {
    const code = encodeURIComponent(path.slice('/api/auth/invite/'.length));
    return auth.fetch(`http://auth/invite/${code}`, {
      headers: { 'X-Client-IP': clientIp },
    });
  }

  if (method === 'POST' && path === '/api/auth/register') {
    const res = await auth.fetch('http://auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Client-IP': clientIp },
      body: await request.text(),
    });
    if (!res.ok) return res;
    const data = await readJson<InviteRegisterResponse>(res);
    const vault = getVaultStub(env, data.user.vaultId);
    await vault.fetch('http://vault/_internal/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        quotaBytes: data.user.quotaBytes,
        maxFileBytes: data.user.maxFileBytes,
      }),
    });
    return jsonResponse(data, 201);
  }

  if (method === 'POST' && path === '/api/auth/reinit') {
    const res = await auth.fetch('http://auth/reinit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Client-IP': clientIp },
      body: await request.text(),
    });
    if (!res.ok) return res;
    const data = await readJson<ReinitVaultResponse>(res);
    const vault = getVaultStub(env, data.user.vaultId);
    await vault.fetch('http://vault/_internal/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        quotaBytes: data.user.quotaBytes,
        maxFileBytes: data.user.maxFileBytes,
      }),
    });
    return jsonResponse(data, 200);
  }

  if (method === 'POST' && path === '/api/auth/login') {
    const rawBody = await request.text();
    let rememberMe = false;
    let skipCookie = false;
    let isDeviceSession = false;
    try {
      const parsed = JSON.parse(rawBody) as {
        rememberMe?: unknown;
        skipCookie?: unknown;
        sessionKind?: unknown;
      };
      rememberMe = parsed?.rememberMe === true;
      skipCookie = parsed?.skipCookie === true;
      isDeviceSession = parsed?.sessionKind === 'device';
    } catch {
      rememberMe = false;
      skipCookie = false;
      isDeviceSession = false;
    }
    const res = await auth.fetch('http://auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Client-IP': clientIp },
      body: rawBody,
    });
    if (!res.ok) return res;
    const data = await readJson<LoginResponse>(res);
    const extraHeaders: Record<string, string> = {};
    if (data.user.role === 'admin' && !skipCookie && !isDeviceSession) {
      const maxAge = rememberMe ? ADMIN_COOKIE_REMEMBER_MAX_AGE : ADMIN_COOKIE_DEFAULT_MAX_AGE;
      extraHeaders['Set-Cookie'] = makeSessionCookie(ADMIN_COOKIE_NAME, data.token, maxAge, secure);
    }
    return jsonResponse(data, 200, extraHeaders);
  }

  if (method === 'POST' && path === '/api/auth/logout') {
    const bearer = extractBearerToken(request);
    if (!bearer && cookies[ADMIN_COOKIE_NAME] && !isSameOriginCookieMutationAllowed(request, url)) {
      return errorResponse(403, 'FORBIDDEN', 'Cross-site request blocked');
    }
    const token = bearer ?? cookies[ADMIN_COOKIE_NAME] ?? null;
    if (token) {
      await auth.fetch('http://auth/logout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });
    }
    const shouldClearAdminCookie = !bearer || bearer === cookies[ADMIN_COOKIE_NAME];
    return jsonResponse(
      { ok: true },
      200,
      shouldClearAdminCookie
        ? { 'Set-Cookie': clearSessionCookie(ADMIN_COOKIE_NAME, secure) }
        : {},
    );
  }

  if (method === 'POST' && path === '/api/pairing/create') {
    const bearer = extractBearerToken(request);
    if (!bearer && cookies[ADMIN_COOKIE_NAME] && !isSameOriginCookieMutationAllowed(request, url)) {
      return errorResponse(403, 'FORBIDDEN', 'Cross-site request blocked');
    }
    const token = bearer ?? cookies[ADMIN_COOKIE_NAME] ?? null;
    const verified = await verifyToken(env, token);
    if (!verified.ok) return verified.response;
    const body = (await parseJsonBody<{ deviceName?: string; encryptedPayload?: string }>(request)) ?? {};
    const pairRes = await auth.fetch('http://auth/pairing/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Client-IP': clientIp },
      body: JSON.stringify({
        userId: verified.session.userId,
        deviceName: body.deviceName,
        encryptedPayload: body.encryptedPayload,
      }),
    });
    if (
      !bearer &&
      token &&
      cookies[ADMIN_COOKIE_NAME] &&
      verified.session.renewed &&
      verified.session.ttlSeconds
    ) {
      return appendSetCookie(
        pairRes,
        makeSessionCookie(ADMIN_COOKIE_NAME, token, verified.session.ttlSeconds, secure),
      );
    }
    return pairRes;
  }

  if (method === 'POST' && path === '/api/pairing/exchange') {
    return auth.fetch('http://auth/pairing/exchange', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Client-IP': clientIp },
      body: await request.text(),
    });
  }

  // =========================================================================
  // Admin APIs (/api/admin/*)
  // =========================================================================
  if (path.startsWith('/api/admin/')) {
    const bearer = extractBearerToken(request);
    if (
      method !== 'GET' &&
      method !== 'HEAD' &&
      !bearer &&
      cookies[ADMIN_COOKIE_NAME] &&
      !isSameOriginCookieMutationAllowed(request, url)
    ) {
      return errorResponse(403, 'FORBIDDEN', 'Cross-site request blocked');
    }
    const adminToken = extractAdminToken(request);
    const verified = await verifyToken(env, adminToken, 'admin');
    if (!verified.ok) return verified.response;

    const withRenewedCookie = (res: Response): Response => {
      if (
        !bearer &&
        adminToken &&
        cookies[ADMIN_COOKIE_NAME] &&
        verified.session.renewed &&
        verified.session.ttlSeconds
      ) {
        return appendSetCookie(
          res,
          makeSessionCookie(ADMIN_COOKIE_NAME, adminToken, verified.session.ttlSeconds, secure),
        );
      }
      return res;
    };

    if (method === 'GET' && path === '/api/admin/users') {
      return withRenewedCookie(await auth.fetch('http://auth/admin/users'));
    }

    if (method === 'PATCH' && path.startsWith('/api/admin/users/') && path.endsWith('/quota')) {
      const targetPath = path.slice('/api'.length);
      const res = await auth.fetch(`http://auth${targetPath}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: await request.text(),
      });
      if (!res.ok) return res;
      const data = await readJson<AdminUpdateQuotaResponse>(res);
      const vault = getVaultStub(env, data.user.vaultId);
      await vault.fetch('http://vault/_internal/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          quotaBytes: data.user.quotaBytes,
          maxFileBytes: data.user.maxFileBytes,
        }),
      });
      return jsonResponse(data);
    }

    if (method === 'POST' && path.startsWith('/api/admin/users/') && path.endsWith('/reset')) {
      const targetPath = path.slice('/api'.length);
      const res = await auth.fetch(`http://auth${targetPath}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: await request.text(),
      });
      if (!res.ok) return res;
      const raw = await readJson<{
        userId: string;
        username: string;
        vaultId: string;
        freedBytes: number;
        revokedSessions: number;
        inviteCode?: string;
      }>(res);
      const vault = getVaultStub(env, raw.vaultId);
      const wipeRes = await vault.fetch('http://vault/_internal/wipe', { method: 'POST' });
      const wipeData = await readJson<{ freedBytes?: number }>(wipeRes);

      const out: AdminResetUserResponse = {
        userId: raw.userId,
        username: raw.username,
        freedBytes: Math.max(raw.freedBytes, wipeData.freedBytes ?? 0),
        revokedSessions: raw.revokedSessions,
        ...(raw.inviteCode
          ? {
              inviteCode: raw.inviteCode,
              inviteUrl: `${url.origin}/invite/${raw.inviteCode}`,
            }
          : {}),
      };
      return jsonResponse(out);
    }

    if (method === 'GET' && path === '/api/admin/invites') {
      return withRenewedCookie(await auth.fetch('http://auth/admin/invites'));
    }

    if (method === 'POST' && path === '/api/admin/invites') {
      const body = (await parseJsonBody<Record<string, unknown>>(request)) ?? {};
      const res = await auth.fetch('http://auth/admin/invites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...body, createdBy: verified.session.username }),
      });
      if (!res.ok) return res;
      const data = await readJson<{ invite: InviteRecord }>(res);
      const out: AdminCreateInviteResponse = {
        invite: data.invite,
        inviteUrl: `${url.origin}/invite/${data.invite.code}`,
      };
      return jsonResponse(out, 201);
    }

    if (
      (method === 'DELETE' && path === '/api/admin/invites/inactive') ||
      (method === 'POST' && path === '/api/admin/invites/prune')
    ) {
      return auth.fetch('http://auth/admin/invites/inactive', { method: 'DELETE' });
    }

    if (method === 'DELETE' && path.startsWith('/api/admin/invites/')) {
      const targetPath = path.slice('/api'.length);
      return auth.fetch(`http://auth${targetPath}`, { method: 'DELETE' });
    }

    return errorResponse(404, 'NOT_FOUND', 'Admin route not found');
  }

  // =========================================================================
  // Vault Sync APIs (per-user isolated VaultDO)
  // =========================================================================
  if (path.startsWith('/api/vault/')) {
    const token =
      extractBearerToken(request) ??
      (path === '/api/vault/ws' ? url.searchParams.get('token') : null);
    const verified = await verifyToken(env, token);
    if (!verified.ok) return verified.response;

    const { vaultId, userId, deviceId, quotaBytes, maxFileBytes } = verified.session;
    const vault = getVaultStub(env, vaultId);
    const subPath = path.slice('/api/vault'.length);

    const forwardHeaders = new Headers(request.headers);
    forwardHeaders.set('X-User-Id', userId);
    forwardHeaders.set('X-Quota-Bytes', String(quotaBytes));
    forwardHeaders.set('X-Max-File-Bytes', String(maxFileBytes));
    if (!forwardHeaders.get('X-Device-Id')) {
      forwardHeaders.set('X-Device-Id', deviceId);
    }

    if (method === 'GET' && subPath === '/ws') {
      const wsUrl = new URL(`http://vault/ws${url.search}`);
      if (!wsUrl.searchParams.get('deviceId')) {
        wsUrl.searchParams.set('deviceId', deviceId);
      }
      return vault.fetch(
        new Request(wsUrl.toString(), {
          method: 'GET',
          headers: forwardHeaders,
        }),
      );
    }

    if (method === 'GET' && subPath === '/quota') {
      return vault.fetch('http://vault/quota', {
        method: 'GET',
        headers: forwardHeaders,
      });
    }

    if (method === 'GET' && subPath === '/changes') {
      const res = await vault.fetch(`http://vault/changes${url.search}`, {
        method: 'GET',
        headers: forwardHeaders,
      });
      if (res.ok) {
        const cloned = await readJson<{ usedBytes?: number }>(res.clone());
        await reportUsage(env, ctx, userId, cloned.usedBytes);
      }
      return res;
    }

    if (method === 'POST' && subPath === '/chunks/exists') {
      return vault.fetch('http://vault/chunks/exists', {
        method: 'POST',
        headers: forwardHeaders,
        body: await request.text(),
      });
    }

    if (method === 'PUT' && subPath.startsWith('/chunks/')) {
      const res = await vault.fetch(`http://vault${subPath}`, {
        method: 'PUT',
        headers: forwardHeaders,
        body: await request.arrayBuffer(),
      });
      if (res.ok) {
        const cloned = await readJson<{ usedBytes?: number }>(res.clone());
        await reportUsage(env, ctx, userId, cloned.usedBytes);
      }
      return res;
    }

    if (method === 'GET' && subPath.startsWith('/chunks/')) {
      return vault.fetch(`http://vault${subPath}`, {
        method: 'GET',
        headers: forwardHeaders,
      });
    }

    if (method === 'POST' && subPath === '/batch') {
      const res = await vault.fetch('http://vault/batch', {
        method: 'POST',
        headers: forwardHeaders,
        body: await request.text(),
      });
      if (res.ok) {
        const cloned = await readJson<{ usedBytes?: number }>(res.clone());
        await reportUsage(env, ctx, userId, cloned.usedBytes);
      }
      return res;
    }

    if (method === 'GET' && subPath.startsWith('/history/')) {
      return vault.fetch(`http://vault${subPath}`, {
        method: 'GET',
        headers: forwardHeaders,
      });
    }

    return errorResponse(404, 'NOT_FOUND', 'Vault route not found');
  }

  return errorResponse(404, 'NOT_FOUND', 'Route not found');
}

export default {
  async fetch(request: Request, env: Env, ctx?: ExecutionContext): Promise<Response> {
    return handleRequest(request, env, ctx);
  },
};
