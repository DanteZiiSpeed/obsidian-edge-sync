/**
 * QR Code & Obsidian Deep Link (`obsidian://edge-sync-pair`) pairing payload codec.
 * Supports 3-minute one-time pairing codes and optional direct transfer of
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
  /** 3-minute one-time short pairing code issued by AuthDO. */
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

export function normalizeServerUrl(url: string): string {
  const trimmed = url.trim().replace(/\/+$/, '');
  if (!/^https?:\/\/[^/\s]+/i.test(trimmed)) {
    throw new Error(`Invalid serverUrl: ${url}`);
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

  if (raw.vaultKey !== undefined) {
    if (typeof raw.vaultKey !== 'string') {
      throw new Error('Pairing payload vaultKey must be a base64url string');
    }
    const decodedKey = base64UrlToBytes(raw.vaultKey);
    if (decodedKey.byteLength !== KEY_BYTES) {
      throw new Error(
        `Pairing payload vaultKey must decode to ${KEY_BYTES} bytes (got ${decodedKey.byteLength})`,
      );
    }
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

  if (raw.username) validated.username = raw.username.trim();
  if (raw.vaultKey) validated.vaultKey = raw.vaultKey.trim();
  if (raw.sessionToken) validated.sessionToken = raw.sessionToken.trim();
  if (raw.expiresAt !== undefined) validated.expiresAt = raw.expiresAt;

  return validated;
}

/**
 * Encodes a `PairingPayload` into a compact QR-friendly string (`edgesync1:<base64url>`).
 */
export function encodePairingPayload(payload: Omit<PairingPayload, 'version'> & { version?: 1 }): string {
  const validated = validatePairingPayload({
    ...payload,
    version: payload.version ?? PROTOCOL_VERSION,
  });
  const jsonBytes = utf8ToBytes(JSON.stringify(validated));
  return `${PAIRING_PAYLOAD_PREFIX}${bytesToBase64Url(jsonBytes)}`;
}

/**
 * Decodes a pairing payload from:
 * - Compact QR string (`edgesync1:<base64url>`)
 * - Full Obsidian deep link (`obsidian://edge-sync-pair?payload=...` or query params)
 * - Raw JSON string
 */
export function decodePairingPayload(input: string): PairingPayload {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error('Empty pairing payload');
  }

  if (trimmed.startsWith('obsidian://')) {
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
    return decodePairingPayload(params.payload);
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
