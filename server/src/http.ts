import type { ApiErrorCode, ApiErrorResponse } from '@edge-sync/protocol';

export const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Device-Id, X-Device-Name',
  'Access-Control-Max-Age': '86400',
};

export function jsonResponse(
  data: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...CORS_HEADERS,
      ...extraHeaders,
    },
  });
}

export function errorResponse(
  status: number,
  code: ApiErrorCode,
  message: string,
  details?: Record<string, unknown>,
  retryAfterSeconds?: number,
): Response {
  const payload: ApiErrorResponse = {
    error: {
      code,
      message,
      ...(details ? { details } : {}),
      ...(retryAfterSeconds !== undefined ? { retryAfterSeconds } : {}),
    },
  };
  const extraHeaders: Record<string, string> = {};
  if (retryAfterSeconds !== undefined) {
    extraHeaders['Retry-After'] = String(Math.max(1, Math.ceil(retryAfterSeconds)));
  }
  return jsonResponse(payload, status, extraHeaders);
}

export function htmlResponse(
  html: string,
  status = 200,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(html, {
    status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
      ...extraHeaders,
    },
  });
}

export async function parseJsonBody<T>(request: Request): Promise<T | null> {
  try {
    const raw: unknown = await request.json();
    return raw as T;
  } catch {
    return null;
  }
}

export function extractBearerToken(request: Request): string | null {
  const auth = request.headers.get('Authorization');
  if (auth && auth.startsWith('Bearer ')) {
    const token = auth.slice(7).trim();
    if (token.length > 0) return token;
  }
  return null;
}

export function parseCookies(request: Request): Record<string, string> {
  const header = request.headers.get('Cookie');
  if (!header) return {};
  const result: Record<string, string> = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) result[key] = decodeURIComponent(val);
  }
  return result;
}

export function makeSessionCookie(
  name: string,
  value: string,
  maxAgeSeconds: number,
  secure: boolean,
): string {
  const expiresAt =
    maxAgeSeconds > 0
      ? new Date(Date.now() + maxAgeSeconds * 1000).toUTCString()
      : 'Thu, 01 Jan 1970 00:00:00 GMT';
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSeconds}`,
    `Expires=${expiresAt}`,
  ];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

export function isSameOriginCookieMutationAllowed(request: Request, url: URL): boolean {
  const origin = request.headers.get('Origin')?.trim();
  if (origin) {
    return origin === url.origin;
  }
  const fetchSite = request.headers.get('Sec-Fetch-Site')?.trim().toLowerCase();
  if (fetchSite && fetchSite === 'cross-site') {
    return false;
  }
  return true;
}

export function makePreferenceCookie(
  name: string,
  value: string,
  maxAgeSeconds: number,
  secure: boolean,
): string {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    'SameSite=Lax',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

export function clearSessionCookie(name: string, secure: boolean): string {
  return makeSessionCookie(name, '', 0, secure);
}
