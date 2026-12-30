import { requestUrl } from "obsidian";
import {
  isApiErrorResponse,
  type ApiErrorCode,
  type AuthSaltResponse,
  type ChunkUploadResponse,
  type ChunksExistsRequest,
  type ChunksExistsResponse,
  type CreatePairingRequest,
  type CreatePairingResponse,
  type ExchangePairingRequest,
  type ExchangePairingResponse,
  type LoginRequest,
  type LoginResponse,
  type VaultBatchRequest,
  type VaultBatchResponse,
  type VaultChangesResponse,
  type VaultHistoryResponse,
  type VaultQuotaResponse,
  type VersionInfoResponse,
} from "@edge-sync/protocol";
import { normalizeServerUrl } from "./format";

export interface HttpRequestOptions {
  url: string;
  method: "GET" | "POST" | "PUT" | "DELETE" | "PATCH";
  headers?: Record<string, string>;
  body?: string | ArrayBuffer;
}

export interface HttpResponseData {
  status: number;
  headers: Record<string, string>;
  text: string;
  arrayBuffer: ArrayBuffer;
  json: unknown;
}

/**
 * Abstract HTTP transport (uses Obsidian requestUrl in production, mockable in unit tests).
 * Strictly zero Node.js http/https dependencies.
 */
export interface HttpTransport {
  request(options: HttpRequestOptions): Promise<HttpResponseData>;
}

export class ObsidianHttpTransport implements HttpTransport {
  async request(options: HttpRequestOptions): Promise<HttpResponseData> {
    const resp = await requestUrl({
      url: options.url,
      method: options.method,
      headers: options.headers,
      body: options.body,
      throw: false,
    });

    let parsedJson: unknown = undefined;
    try {
      parsedJson = resp.json;
    } catch {
      parsedJson = undefined;
    }

    return {
      status: resp.status,
      headers: resp.headers ?? {},
      text: resp.text ?? "",
      arrayBuffer: resp.arrayBuffer,
      json: parsedJson,
    };
  }
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode | "NETWORK_ERROR";
  readonly details?: Record<string, unknown>;
  readonly retryAfterSeconds?: number;

  constructor(
    status: number,
    code: ApiErrorCode | "NETWORK_ERROR",
    message: string,
    details?: Record<string, unknown>,
    retryAfterSeconds?: number
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
    this.retryAfterSeconds = retryAfterSeconds;
  }

  get isRateLimited(): boolean {
    return this.status === 429 || this.code === "RATE_LIMITED";
  }

  get isAuthRevoked(): boolean {
    return (
      this.status === 401 ||
      this.code === "AUTH_REVOKED" ||
      this.code === "UNAUTHORIZED"
    );
  }

  get isQuotaExceeded(): boolean {
    return (
      this.status === 402 ||
      this.status === 413 ||
      this.code === "QUOTA_EXCEEDED" ||
      this.code === "FILE_TOO_LARGE"
    );
  }
}

export interface ApiClientConfig {
  serverUrl: string;
  token?: string;
  deviceId?: string;
}

export class EdgeSyncApiClient {
  private readonly transport: HttpTransport;
  private serverUrl: string;
  private token: string;
  private deviceId: string;

  constructor(config: ApiClientConfig, transport?: HttpTransport) {
    this.transport = transport ?? new ObsidianHttpTransport();
    this.serverUrl = normalizeServerUrl(config.serverUrl);
    this.token = config.token ?? "";
    this.deviceId = config.deviceId ?? "";
  }

  updateConfig(config: Partial<ApiClientConfig>): void {
    if (config.serverUrl !== undefined) {
      this.serverUrl = normalizeServerUrl(config.serverUrl);
    }
    if (config.token !== undefined) {
      this.token = config.token;
    }
    if (config.deviceId !== undefined) {
      this.deviceId = config.deviceId;
    }
  }

  /**
   * Creates an unauthenticated temporary client reusing the same underlying transport,
   * so failed login/pairing attempts NEVER wipe an active session's token or serverUrl.
   */
  cloneForEndpoint(serverUrl: string): EdgeSyncApiClient {
    return new EdgeSyncApiClient(
      { serverUrl: normalizeServerUrl(serverUrl), token: "", deviceId: "" },
      this.transport
    );
  }

  private buildHeaders(extra?: Record<string, string>): Record<string, string> {
    const headers: Record<string, string> = {};
    if (this.token) {
      headers["Authorization"] = `Bearer ${this.token}`;
    }
    if (this.deviceId) {
      headers["X-Device-Id"] = this.deviceId;
    }
    if (extra) {
      Object.assign(headers, extra);
    }
    return headers;
  }

  private async requestJson<T>(
    method: HttpRequestOptions["method"],
    path: string,
    body?: unknown,
    authRequired = true
  ): Promise<T> {
    const url = `${this.serverUrl}${path}`;
    const headers = authRequired
      ? this.buildHeaders(body !== undefined ? { "Content-Type": "application/json" } : undefined)
      : body !== undefined
        ? { "Content-Type": "application/json" }
        : undefined;

    let resp: HttpResponseData;
    try {
      resp = await this.transport.request({
        url,
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    } catch (err) {
      throw new ApiError(
        0,
        "NETWORK_ERROR",
        err instanceof Error ? err.message : "网络连接失败"
      );
    }

    if (resp.status < 200 || resp.status >= 300) {
      throw this.toApiError(resp);
    }

    if (resp.json !== undefined) {
      return resp.json as T;
    }
    return JSON.parse(resp.text) as T;
  }

  private parseRetryAfter(
    headers: Record<string, string>,
    bodyRetryAfter?: unknown,
    details?: Record<string, unknown>
  ): number | undefined {
    if (typeof bodyRetryAfter === "number" && Number.isFinite(bodyRetryAfter) && bodyRetryAfter > 0) {
      return Math.ceil(bodyRetryAfter);
    }
    if (details && typeof details.retryAfterSeconds === "number" && Number.isFinite(details.retryAfterSeconds) && details.retryAfterSeconds > 0) {
      return Math.ceil(details.retryAfterSeconds);
    }
    for (const [k, v] of Object.entries(headers)) {
      if (k.toLowerCase() === "retry-after") {
        const parsed = Number.parseInt(v.trim(), 10);
        if (Number.isFinite(parsed) && parsed > 0) return parsed;
      }
    }
    return undefined;
  }

  private toApiError(resp: HttpResponseData): ApiError {
    let payload: unknown = resp.json;
    if (payload === undefined && resp.text) {
      try {
        payload = JSON.parse(resp.text);
      } catch {
        payload = undefined;
      }
    }

    if (isApiErrorResponse(payload)) {
      const retryAfter = this.parseRetryAfter(
        resp.headers,
        payload.error.retryAfterSeconds,
        payload.error.details
      );
      return new ApiError(
        resp.status,
        payload.error.code,
        payload.error.message,
        payload.error.details,
        retryAfter
      );
    }

    if (resp.status === 429) {
      const retryAfter = this.parseRetryAfter(resp.headers);
      return new ApiError(
        429,
        "RATE_LIMITED",
        retryAfter ? `请求过于频繁，请等待 ${retryAfter} 秒后再试` : "请求过于频繁，请稍后再试",
        undefined,
        retryAfter
      );
    }
    if (resp.status === 401) {
      return new ApiError(401, "AUTH_REVOKED", "会话已失效或账号已被重置");
    }
    if (resp.status === 402 || resp.status === 413) {
      return new ApiError(resp.status, "QUOTA_EXCEEDED", "云端空间配额不足或文件超出上限");
    }
    return new ApiError(
      resp.status,
      "INTERNAL_ERROR",
      resp.text || `服务端返回异常状态码 (${resp.status})`
    );
  }

  // ---- Auth & Pairing ----

  async getAuthSalt(username: string): Promise<AuthSaltResponse> {
    const q = encodeURIComponent(username.trim().toLowerCase());
    return this.requestJson<AuthSaltResponse>("GET", `/api/auth/salt?username=${q}`, undefined, false);
  }

  async login(payload: LoginRequest): Promise<LoginResponse> {
    return this.requestJson<LoginResponse>("POST", "/api/auth/login", payload, false);
  }

  async logout(): Promise<void> {
    if (!this.serverUrl || !this.token) return;
    await this.requestJson<{ ok: boolean }>("POST", "/api/auth/logout", undefined, true);
  }

  async createPairing(payload: CreatePairingRequest = {}): Promise<CreatePairingResponse> {
    return this.requestJson<CreatePairingResponse>("POST", "/api/pairing/create", payload, true);
  }

  async exchangePairing(payload: ExchangePairingRequest): Promise<ExchangePairingResponse> {
    return this.requestJson<ExchangePairingResponse>("POST", "/api/pairing/exchange", payload, false);
  }

  // ---- Vault Sync ----

  async getChanges(sinceRev: number): Promise<VaultChangesResponse> {
    const rev = Math.max(0, Math.floor(sinceRev));
    return this.requestJson<VaultChangesResponse>("GET", `/api/vault/changes?since=${rev}`);
  }

  async checkChunksExists(hashes: string[]): Promise<ChunksExistsResponse> {
    const body: ChunksExistsRequest = { hashes };
    return this.requestJson<ChunksExistsResponse>("POST", "/api/vault/chunks/exists", body);
  }

  async uploadChunk(hash: string, data: Uint8Array): Promise<ChunkUploadResponse> {
    const url = `${this.serverUrl}/api/vault/chunks/${encodeURIComponent(hash)}`;
    const copy = new ArrayBuffer(data.byteLength);
    new Uint8Array(copy).set(data);

    let resp: HttpResponseData;
    try {
      resp = await this.transport.request({
        url,
        method: "PUT",
        headers: this.buildHeaders({ "Content-Type": "application/octet-stream" }),
        body: copy,
      });
    } catch (err) {
      throw new ApiError(0, "NETWORK_ERROR", err instanceof Error ? err.message : "上传分块失败");
    }

    if (resp.status < 200 || resp.status >= 300) {
      throw this.toApiError(resp);
    }

    if (resp.json !== undefined) {
      return resp.json as ChunkUploadResponse;
    }
    return JSON.parse(resp.text) as ChunkUploadResponse;
  }

  async downloadChunk(hash: string): Promise<Uint8Array> {
    const url = `${this.serverUrl}/api/vault/chunks/${encodeURIComponent(hash)}`;

    let resp: HttpResponseData;
    try {
      resp = await this.transport.request({
        url,
        method: "GET",
        headers: this.buildHeaders(),
      });
    } catch (err) {
      throw new ApiError(0, "NETWORK_ERROR", err instanceof Error ? err.message : "下载分块失败");
    }

    if (resp.status < 200 || resp.status >= 300) {
      throw this.toApiError(resp);
    }

    return new Uint8Array(resp.arrayBuffer);
  }

  async commitBatch(payload: VaultBatchRequest): Promise<VaultBatchResponse> {
    return this.requestJson<VaultBatchResponse>("POST", "/api/vault/batch", payload);
  }

  async getFileHistory(pathId: string): Promise<VaultHistoryResponse> {
    return this.requestJson<VaultHistoryResponse>(
      "GET",
      `/api/vault/history/${encodeURIComponent(pathId)}`
    );
  }

  async getQuota(): Promise<VaultQuotaResponse> {
    return this.requestJson<VaultQuotaResponse>("GET", "/api/vault/quota");
  }

  async getVersionInfo(): Promise<VersionInfoResponse> {
    return this.requestJson<VersionInfoResponse>("GET", "/api/version", undefined, false);
  }
}
