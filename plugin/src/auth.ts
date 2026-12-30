import {
  base64UrlToBytes,
  buildPairingDeepLink,
  buildPairingLandingUrl,
  bytesToBase64Url,
  deriveMasterKeys,
  encodePairingPayload,
  normalizeUsername,
  parseAnyPairingInput,
  parsePairingDeepLink,
  unwrapVaultKey,
  verifyKeyCheck,
  type PairingPayload,
  type SupportedLocale,
} from "@edge-sync/protocol";
import { ApiError, EdgeSyncApiClient } from "./api-client";
import { normalizeServerUrl } from "./format";
import { translate } from "./i18n";
import { renderQrSvg } from "./qr";
import type { EdgeSyncSettings } from "./types";
import type { PairingSessionResult } from "./ui/controller";

export class PasswordCheckError extends Error {
  constructor(message = "主密码错误，校验未通过（已阻止解密以防止乱码）") {
    super(message);
    this.name = "PasswordCheckError";
  }
}

export class PairingExpiredError extends Error {
  constructor(message = "配对链接已过期或已失效，请重新生成") {
    super(message);
    this.name = "PairingExpiredError";
  }
}

export class PairingFormatError extends Error {
  constructor(message = "未识别到有效的配对链接，请完整复制后重试。") {
    super(message);
    this.name = "PairingFormatError";
  }
}

export class RateLimitError extends Error {
  readonly retryAfterSeconds: number;

  constructor(retryAfterSeconds: number, message?: string) {
    super(message || `请求过于频繁，请等待 ${retryAfterSeconds} 秒后再试。`);
    this.name = "RateLimitError";
    this.retryAfterSeconds = Math.max(1, Math.ceil(retryAfterSeconds));
  }
}

export interface AuthSessionCredentials {
  serverUrl: string;
  username: string;
  token: string;
  deviceId: string;
  vaultId: string;
  vaultKeyB64: string;
  salt: string;
  keyCheck: string;
  usedBytes: number;
  quotaBytes: number;
  maxFileBytes: number;
}

/**
 * Authenticates using Server URL + Username + Master Password.
 * Strictly verifies `keyCheck` BEFORE accepting credentials so wrong master passwords
 * are immediately rejected and never decrypt corrupted/garbled vault notes.
 */
export async function loginWithMasterPassword(
  api: EdgeSyncApiClient,
  rawServerUrl: string,
  rawUsername: string,
  masterPassword: string,
  deviceName: string,
  locale: SupportedLocale = "zh-CN"
): Promise<AuthSessionCredentials> {
  const serverUrl = normalizeServerUrl(rawServerUrl);
  const username = normalizeUsername(rawUsername);
  const authApi = api.cloneForEndpoint(serverUrl);

  let saltResp;
  try {
    saltResp = await authApi.getAuthSalt(username);
  } catch (err) {
    if (err instanceof ApiError && err.isRateLimited) {
      const sec = err.retryAfterSeconds ?? 30;
      throw new RateLimitError(sec, translate(locale, "login.rateLimited", { seconds: sec }));
    }
    throw err;
  }

  const derived = await deriveMasterKeys({
    username,
    masterPassword,
    salt: saltResp.salt,
  });

  let loginResp;
  try {
    loginResp = await authApi.login({
      username,
      authSecret: derived.authSecret,
      deviceName,
      sessionKind: "device",
    });
  } catch (err) {
    if (err instanceof ApiError && err.isRateLimited) {
      const sec = err.retryAfterSeconds ?? 30;
      throw new RateLimitError(sec, translate(locale, "login.rateLimited", { seconds: sec }));
    }
    if (err instanceof ApiError && (err.status === 401 || err.code === "UNAUTHORIZED")) {
      throw new PasswordCheckError(translate(locale, "error.passwordInvalid"));
    }
    throw err;
  }

  let vaultKey = derived.vaultKey;
  let valid = await verifyKeyCheck(vaultKey, loginResp.keyCheck);

  if (!valid && loginResp.wrappedVaultKey) {
    try {
      const unwrapped = await unwrapVaultKey(loginResp.wrappedVaultKey, derived.masterKey);
      if (await verifyKeyCheck(unwrapped, loginResp.keyCheck)) {
        vaultKey = unwrapped;
        valid = true;
      }
    } catch {
      valid = false;
    }
  }

  if (!valid) {
    throw new PasswordCheckError(translate(locale, "error.keyCheckMismatch"));
  }

  return {
    serverUrl,
    username: loginResp.user.username,
    token: loginResp.token,
    deviceId: loginResp.deviceId,
    vaultId: loginResp.user.vaultId,
    vaultKeyB64: bytesToBase64Url(vaultKey),
    salt: loginResp.salt,
    keyCheck: loginResp.keyCheck,
    usedBytes: loginResp.user.usedBytes,
    quotaBytes: loginResp.user.quotaBytes,
    maxFileBytes: loginResp.user.maxFileBytes,
  };
}

/**
 * Generates a 5-minute ephemeral pairing session on an already-paired device.
 * QR code encodes the zero-knowledge HTTPS landing URL (`${serverUrl}/p/${code}#k=${vaultKey}&u=${username}`),
 * keeping `#k=` strictly in the browser hash fragment (never transmitted to the server).
 */
export async function createDevicePairingSession(
  api: EdgeSyncApiClient,
  settings: EdgeSyncSettings
): Promise<PairingSessionResult> {
  const res = await api.createPairing({
    deviceName: settings.deviceName,
  });

  const serverUrl = normalizeServerUrl(settings.serverUrl);
  const payload: Omit<PairingPayload, "version"> = {
    serverUrl,
    pairingCode: res.pairingCode,
    username: settings.username,
    vaultKey: settings.vaultKeyB64,
    expiresAt: res.expiresAt,
  };

  const landingUrl = buildPairingLandingUrl({
    serverUrl,
    pairingCode: res.pairingCode,
    vaultKey: settings.vaultKeyB64,
    username: settings.username || undefined,
  });
  const deepLinkUrl = buildPairingDeepLink(payload);
  const rawPairingCode = encodePairingPayload(payload);
  const qrSvg = renderQrSvg(landingUrl);

  return {
    pairingCode: res.pairingCode,
    landingUrl,
    deepLinkUrl,
    rawPairingCode,
    qrSvg,
    expiresAt: res.expiresAt,
  };
}

/**
 * Redeems a pairing payload from any supported format:
 * - Zero-knowledge HTTPS landing URL (`https://.../p/<code>#k=<vaultKey>&u=<username>`)
 * - Obsidian deep link (`obsidian://edge-sync-pair?payload=...`) or handler params map
 * - Compact raw pairing code (`edgesync1:...`)
 */
export async function redeemPairingPayload(
  api: EdgeSyncApiClient,
  input: string | Record<string, string | undefined>,
  deviceName: string,
  locale: SupportedLocale = "zh-CN"
): Promise<AuthSessionCredentials> {
  let payload: PairingPayload;
  try {
    payload =
      typeof input === "string"
        ? parseAnyPairingInput(input)
        : parsePairingDeepLink(input);
  } catch {
    throw new PairingFormatError(translate(locale, "error.pairingUnrecognized"));
  }

  if (payload.expiresAt !== undefined && Date.now() > payload.expiresAt) {
    throw new PairingExpiredError(translate(locale, "error.pairingExpired"));
  }

  if (!payload.vaultKey) {
    throw new PasswordCheckError(translate(locale, "error.pairingMissingKey"));
  }

  const vaultKeyBytes = base64UrlToBytes(payload.vaultKey);
  const serverUrl = normalizeServerUrl(payload.serverUrl);
  const authApi = api.cloneForEndpoint(serverUrl);

  let exchanged;
  try {
    exchanged = await authApi.exchangePairing({
      pairingCode: payload.pairingCode,
      deviceName,
    });
  } catch (err) {
    if (err instanceof ApiError && err.isRateLimited) {
      const sec = err.retryAfterSeconds ?? 30;
      throw new RateLimitError(sec, translate(locale, "error.rateLimited", { seconds: sec }));
    }
    if (
      err instanceof ApiError &&
      (err.code === "PAIRING_EXPIRED" || err.code === "PAIRING_INVALID" || err.status === 404 || err.status === 410)
    ) {
      throw new PairingExpiredError(translate(locale, "error.pairingInvalid"));
    }
    throw err;
  }

  // Strictly verify vaultKey against server's stored keyCheck before touching local files
  const keyValid = await verifyKeyCheck(vaultKeyBytes, exchanged.keyCheck);
  if (!keyValid) {
    throw new PasswordCheckError(translate(locale, "error.pairingKeyMismatch"));
  }

  return {
    serverUrl,
    username: exchanged.user.username,
    token: exchanged.token,
    deviceId: exchanged.deviceId,
    vaultId: exchanged.user.vaultId,
    vaultKeyB64: bytesToBase64Url(vaultKeyBytes),
    salt: exchanged.salt,
    keyCheck: exchanged.keyCheck,
    usedBytes: exchanged.user.usedBytes,
    quotaBytes: exchanged.user.quotaBytes,
    maxFileBytes: exchanged.user.maxFileBytes,
  };
}
