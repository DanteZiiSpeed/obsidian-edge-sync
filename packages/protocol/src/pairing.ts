/**
 * QR Code, zero-knowledge HTTPS landing URL (`/p/<code>#k=<vaultKey>`),
 * and Obsidian Deep Link (`obsidian://edge-sync-pair`) pairing payload codec.
 *
 * Supports 5-minute one-time pairing codes and optional direct transfer of
 * encrypted session token & vaultKey from an already-authenticated device.
 */

import {
  DEEP_LINK_ACTION,
  KEY_BYTES,
  PAIRING_PAYLOAD_PREFIX,
  PROTOCOL_VERSION,
} from './constants.js';
import {
  base64UrlToBytes,
  bytesToBase64Url,
  bytesToUtf8,
  utf8ToBytes,
} from './encoding.js';

export interface PairingPayload {
  version: typeof PROTOCOL_VERSION;
  /** Normalized Edge Sync server origin URL (no trailing slash). */
  serverUrl: string;
  /** 5-minute one-time short pairing code issued by AuthDO. */
  pairingCode: string;
  /** Optional username hint for UI display. */
  username?: string;
  /** Optional base64url-encoded 32-byte vaultKey (for QR transfer from logged-in device). */
  vaultKey?: string;
  /** Optional direct session token if already provisioned for this pairing. */
  sessionToken?: string;
  /** Optional expiration timestamp in epoch milliseconds. */
  expiresAt?: number;
}

export interface PairingLandingUrlInput {
  /** Edge Sync server base URL (e.g. `https://sync.example.workers.dev`). */
  serverUrl: string;
  /** 5-minute one-time short pairing code issued by AuthDO. */
  pairingCode: string;
  /** Base64url-encoded 32-byte vaultKey (placed strictly in URL `#k=` hash fragment, never sent to server). */
  vaultKey: string;
  /** Optional username hint placed in URL `#...&u=` hash fragment. */
  username?: string;
}

export function normalizeServerUrl(url: string): string {
  const trimmed = url.trim().replace(/\/+$/, '');
  if (!/^https?:\/\/[^/\s]+/i.test(trimmed)) {
    throw new Error(`Invalid serverUrl: ${url}`);
  }
  return trimmed;
}

function validateVaultKeyBase64Url(vaultKey: string): string {
  const trimmed = vaultKey.trim();
  const decodedKey = base64UrlToBytes(trimmed);
  if (decodedKey.byteLength !== KEY_BYTES) {
    throw new Error(
      `Pairing payload vaultKey must decode to ${KEY_BYTES} bytes (got ${decodedKey.byteLength})`,
    );
  }
  return trimmed;
}

function validatePairingPayload(raw: Partial<PairingPayload>): PairingPayload {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Pairing payload must be an object');
  }
  if (raw.version !== undefined && raw.version !== PROTOCOL_VERSION) {
    throw new Error(`Unsupported pairing payload version: ${String(raw.version)}`);
  }
  if (typeof raw.serverUrl !== 'string' || !raw.serverUrl.trim()) {
    throw new Error('Pairing payload is missing serverUrl');
  }
  if (typeof raw.pairingCode !== 'string' || !raw.pairingCode.trim()) {
    throw new Error('Pairing payload is missing pairingCode');
  }

  const serverUrl = normalizeServerUrl(raw.serverUrl);
  const pairingCode = raw.pairingCode.trim();

  let vaultKey: string | undefined;
  if (raw.vaultKey !== undefined) {
    if (typeof raw.vaultKey !== 'string') {
      throw new Error('Pairing payload vaultKey must be a base64url string');
    }
    vaultKey = validateVaultKeyBase64Url(raw.vaultKey);
  }

  if (raw.sessionToken !== undefined && typeof raw.sessionToken !== 'string') {
    throw new Error('Pairing payload sessionToken must be a string');
  }

  if (raw.username !== undefined && typeof raw.username !== 'string') {
    throw new Error('Pairing payload username must be a string');
  }

  if (
    raw.expiresAt !== undefined &&
    (typeof raw.expiresAt !== 'number' || !Number.isFinite(raw.expiresAt))
  ) {
    throw new Error('Pairing payload expiresAt must be a finite number');
  }

  const validated: PairingPayload = {
    version: PROTOCOL_VERSION,
    serverUrl,
    pairingCode,
  };

  if (raw.username && raw.username.trim()) validated.username = raw.username.trim();
  if (vaultKey) validated.vaultKey = vaultKey;
  if (raw.sessionToken && raw.sessionToken.trim()) validated.sessionToken = raw.sessionToken.trim();
  if (raw.expiresAt !== undefined) validated.expiresAt = raw.expiresAt;

  return validated;
}

/**
 * Builds a zero-knowledge HTTPS pairing landing page URL:
 *   `${origin}/p/${encodeURIComponent(pairingCode)}#k=${encodeURIComponent(vaultKey)}${username ? '&u=' + encodeURIComponent(username) : ''}`
 *
 * Security property: `#k=` is strictly inside the URL hash fragment and is NEVER
 * transmitted to the server in HTTP requests.
 */
export function buildPairingLandingUrl(input: PairingLandingUrlInput): string {
  const origin = normalizeServerUrl(input.serverUrl);
  const pairingCode = input.pairingCode.trim();
  if (!pairingCode) {
    throw new Error('Pairing landing URL requires a non-empty pairingCode');
  }
  if (typeof input.vaultKey !== 'string' || !input.vaultKey.trim()) {
    throw new Error('Pairing landing URL requires a non-empty vaultKey');
  }
  const vaultKey = validateVaultKeyBase64Url(input.vaultKey);
  const username = input.username?.trim();

  const hash = username
    ? `#k=${encodeURIComponent(vaultKey)}&u=${encodeURIComponent(username)}`
    : `#k=${encodeURIComponent(vaultKey)}`;

  return `${origin}/p/${encodeURIComponent(pairingCode)}${hash}`;
}

/**
 * Parses a zero-knowledge HTTPS pairing landing page URL (`/p/<code>#k=<vaultKey>&u=<username>`).
 */
export function parsePairingLandingUrl(input: string): PairingPayload {
  const trimmed = input.trim();
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    throw new Error(`Invalid pairing landing URL: ${input}`);
  }

  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error(`Expected http(s):// protocol for landing URL, got ${url.protocol}`);
  }

  const pathMatch = url.pathname.match(/^(.*)\/p\/([^/]+)\/?$/);
  if (!pathMatch) {
    throw new Error(`Pairing landing URL path must match /p/<code>, got ${url.pathname}`);
  }

  const pathPrefix = pathMatch[1].replace(/\/+$/, '');
  const pairingCode = decodeURIComponent(pathMatch[2]).trim();
  if (!pairingCode) {
    throw new Error('Pairing landing URL is missing pairingCode');
  }

  const hashRaw = url.hash.startsWith('#') ? url.hash.slice(1) : url.hash;
  const hashParams = new URLSearchParams(hashRaw);

  const vaultKey = hashParams.get('k') ?? hashParams.get('vaultKey') ?? undefined;
  const username = hashParams.get('u') ?? hashParams.get('username') ?? undefined;
  const sessionToken = hashParams.get('t') ?? hashParams.get('sessionToken') ?? undefined;
  const expParam = hashParams.get('exp') ?? hashParams.get('expiresAt');
  const expiresAt = expParam !== null && expParam !== '' ? Number(expParam) : undefined;

  return validatePairingPayload({
    version: PROTOCOL_VERSION,
    serverUrl: `${url.origin}${pathPrefix}`,
    pairingCode,
    username,
    vaultKey,
    sessionToken,
    expiresAt,
  });
}

/**
 * Encodes a `PairingPayload` into a compact QR-friendly string (`edgesync1:<base64url>`).
 */
export function encodePairingPayload(
  payload: Omit<PairingPayload, 'version'> & { version?: 1 },
): string {
  const validated = validatePairingPayload({
    ...payload,
    version: payload.version ?? PROTOCOL_VERSION,
  });
  const jsonBytes = utf8ToBytes(JSON.stringify(validated));
  return `${PAIRING_PAYLOAD_PREFIX}${bytesToBase64Url(jsonBytes)}`;
}

/**
 * Decodes a pairing payload from:
 * - Zero-knowledge HTTPS landing URL (`https://.../p/<code>#k=...`)
 * - Full Obsidian deep link (`obsidian://edge-sync-pair?payload=...` or query params)
 * - Compact bare pairing string (`edgesync1:<base64url>`)
 * - Raw JSON string
 */
export function decodePairingPayload(input: string): PairingPayload {
  return parseAnyPairingInput(input);
}

/**
 * Unified pairing input parser supporting all three user-facing formats seamlessly:
 * 1. HTTPS landing page URL (`https://.../p/<code>#k=<vaultKey>&u=<username>`)
 * 2. Obsidian deep link (`obsidian://edge-sync-pair?payload=...`)
 * 3. Bare compact pairing code (`edgesync1:<base64url>`)
 * (Plus raw JSON fallback.)
 */
export function parseAnyPairingInput(raw: string): PairingPayload {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error('Empty pairing payload');
  }

  const lower = trimmed.toLowerCase();

  if (lower.startsWith('https://') || lower.startsWith('http://')) {
    return parsePairingLandingUrl(trimmed);
  }

  if (lower.startsWith('obsidian://')) {
    return parsePairingDeepLink(trimmed);
  }

  if (trimmed.startsWith(PAIRING_PAYLOAD_PREFIX)) {
    const encoded = trimmed.slice(PAIRING_PAYLOAD_PREFIX.length);
    const jsonStr = bytesToUtf8(base64UrlToBytes(encoded));
    const parsed = JSON.parse(jsonStr) as Partial<PairingPayload>;
    return validatePairingPayload(parsed);
  }

  if (trimmed.startsWith('{')) {
    const parsed = JSON.parse(trimmed) as Partial<PairingPayload>;
    return validatePairingPayload(parsed);
  }

  throw new Error('Unrecognized pairing payload format');
}

/**
 * Builds an Obsidian custom protocol URL (`obsidian://edge-sync-pair?payload=...`).
 */
export function buildPairingDeepLink(
  payload: Omit<PairingPayload, 'version'> & { version?: 1 },
): string {
  const encoded = encodePairingPayload(payload);
  return `obsidian://${DEEP_LINK_ACTION}?payload=${encodeURIComponent(encoded)}`;
}

/**
 * Parses either a full `obsidian://edge-sync-pair?...` URL string
 * or the parameter map passed by Obsidian's `registerObsidianProtocolHandler`.
 */
export function parsePairingDeepLink(
  input: string | Record<string, string | undefined>,
): PairingPayload {
  let params: Record<string, string | undefined>;

  if (typeof input === 'string') {
    const url = new URL(input.trim());
    if (url.protocol !== 'obsidian:') {
      throw new Error(`Expected obsidian:// protocol, got ${url.protocol}`);
    }
    const action = (url.hostname || url.pathname.replace(/^\/+/, '')).toLowerCase();
    if (action !== DEEP_LINK_ACTION) {
      throw new Error(`Expected action '${DEEP_LINK_ACTION}', got '${action}'`);
    }
    params = {};
    url.searchParams.forEach((value, key) => {
      params[key] = value;
    });
  } else {
    params = input;
  }

  if (params.payload) {
    return parseAnyPairingInput(params.payload);
  }

  const serverUrl = params.serverUrl ?? params.server;
  const pairingCode = params.pairingCode ?? params.code;
  const expiresAt = params.expiresAt ? Number(params.expiresAt) : undefined;

  return validatePairingPayload({
    version: PROTOCOL_VERSION,
    serverUrl,
    pairingCode,
    username: params.username,
    vaultKey: params.vaultKey,
    sessionToken: params.sessionToken,
    expiresAt,
  });
}
