import {
  base64UrlToBytes,
  buildPairingDeepLink,
  bytesToBase64Url,
  decodePairingPayload,
  deriveMasterKeys,
  normalizeUsername,
  parsePairingDeepLink,
  unwrapVaultKey,
  verifyKeyCheck,
  type PairingPayload,
} from "@edge-sync/protocol";
import { ApiError, EdgeSyncApiClient } from "./api-client";
import { normalizeServerUrl } from "./format";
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
  constructor(message = "配对码已过期或已失效，请重新生成") {
    super(message);
    this.name = "PairingExpiredError";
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
  deviceName: string
): Promise<AuthSessionCredentials> {
  const serverUrl = normalizeServerUrl(rawServerUrl);
  const username = normalizeUsername(rawUsername);
  const authApi = api.cloneForEndpoint(serverUrl);

  const saltResp = await authApi.getAuthSalt(username);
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
    });
  } catch (err) {
    if (err instanceof ApiError && (err.status === 401 || err.code === "UNAUTHORIZED")) {
      throw new PasswordCheckError("用户名或主密码不正确，请核对后重试。");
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
    throw new PasswordCheckError("主密码校验失败（keyCheck 不匹配），已拦截解密以防出现乱码。");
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
 * Generates a 3-minute ephemeral pairing code + local QR code on an already-paired device.
 * `vaultKey` is embedded ONLY in the local QR / deep link transferred directly between user's devices,
 * never uploaded in plaintext to the server.
 */
export async function createDevicePairingSession(
  api: EdgeSyncApiClient,
  settings: EdgeSyncSettings
): Promise<PairingSessionResult> {
  const res = await api.createPairing({
    deviceName: settings.deviceName,
  });

  const payload: Omit<PairingPayload, "version"> = {
    serverUrl: normalizeServerUrl(settings.serverUrl),
    pairingCode: res.pairingCode,
    username: settings.username,
    vaultKey: settings.vaultKeyB64,
    expiresAt: res.expiresAt,
  };

  const deepLinkUrl = buildPairingDeepLink(payload);
  const qrSvg = renderQrSvg(deepLinkUrl);

  return {
    pairingCode: res.pairingCode,
    deepLinkUrl,
    qrSvg,
    expiresAt: res.expiresAt,
  };
}

/**
 * Redeems a pairing payload from:
 * - Obsidian protocol handler params (`obsidian://edge-sync-pair?...`)
 * - Compact `edgesync1:...` string
 * - Raw JSON payload
 */
export async function redeemPairingPayload(
  api: EdgeSyncApiClient,
  input: string | Record<string, string | undefined>,
  deviceName: string
): Promise<AuthSessionCredentials> {
  const payload =
    typeof input === "string"
      ? decodePairingPayload(input)
      : parsePairingDeepLink(input);

  if (payload.expiresAt !== undefined && Date.now() > payload.expiresAt) {
    throw new PairingExpiredError();
  }

  if (!payload.vaultKey) {
    throw new PasswordCheckError(
      "该配对码未携带加密密钥，请改用「站点 + 用户名 + 主密码」方式登录。"
    );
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
    if (
      err instanceof ApiError &&
      (err.code === "PAIRING_EXPIRED" || err.code === "PAIRING_INVALID" || err.status === 404)
    ) {
      throw new PairingExpiredError("配对码无效或已超过 3 分钟有效期，请重新生成。");
    }
    throw err;
  }

  // Strictly verify vaultKey against server's stored keyCheck before touching local files
  const keyValid = await verifyKeyCheck(vaultKeyBytes, exchanged.keyCheck);
  if (!keyValid) {
    throw new PasswordCheckError("配对密钥校验失败（keyCheck 不匹配），已拒绝连接。");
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
