import {
  parseWsMessage,
  serializeWsMessage,
  type WsAuthRevokedMessage,
  type WsQuotaExceededMessage,
  type WsSyncNotifyMessage,
} from "@edge-sync/protocol";
import { normalizeServerUrl } from "./format";

export interface WebSocketLike {
  readonly readyState: number;
  onopen: ((ev: unknown) => void) | null;
  onmessage: ((ev: { data: unknown }) => void) | null;
  onerror: ((ev: unknown) => void) | null;
  onclose: ((ev: { code?: number; reason?: string }) => void) | null;
  send(data: string): void;
  close(code?: number, reason?: string): void;
}

export type WebSocketFactory = (url: string) => WebSocketLike;

export interface RealtimeClientCallbacks {
  onSyncNotify: (msg: WsSyncNotifyMessage) => void;
  onQuotaExceeded: (msg: WsQuotaExceededMessage) => void;
  onAuthRevoked: (msg: WsAuthRevokedMessage) => void;
  onConnectionChange?: (connected: boolean) => void;
}

export interface RealtimeClientOptions {
  serverUrl: string;
  token: string;
  deviceId: string;
  wsFactory?: WebSocketFactory;
  callbacks: RealtimeClientCallbacks;
}

const WS_OPEN = 1;
const MIN_BACKOFF_MS = 1_000;
const MAX_BACKOFF_MS = 30_000;
const PING_INTERVAL_MS = 45_000;

/**
 * Browser-native WebSocket realtime client (zero Node.js dependencies).
 * Designed for Cloudflare DO WebSocket Hibernation + iOS/Android background resume.
 */
export class RealtimeClient {
  private serverUrl: string;
  private token: string;
  private deviceId: string;
  private readonly wsFactory: WebSocketFactory;
  private readonly callbacks: RealtimeClientCallbacks;

  private ws: WebSocketLike | null = null;
  private disposed = false;
  private authRevoked = false;
  private backoffMs = MIN_BACKOFF_MS;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;

  constructor(options: RealtimeClientOptions) {
    this.serverUrl = normalizeServerUrl(options.serverUrl);
    this.token = options.token;
    this.deviceId = options.deviceId;
    this.wsFactory =
      options.wsFactory ?? ((url: string) => new globalThis.WebSocket(url) as unknown as WebSocketLike);
    this.callbacks = options.callbacks;
  }

  updateCredentials(serverUrl: string, token: string, deviceId: string): void {
    this.serverUrl = normalizeServerUrl(serverUrl);
    this.token = token;
    this.deviceId = deviceId;
    this.authRevoked = false;
  }

  private buildWsUrl(): string {
    const wsOrigin = this.serverUrl
      .replace(/^https:\/\//i, "wss://")
      .replace(/^http:\/\//i, "ws://");
    const params = new URLSearchParams({
      token: this.token,
      deviceId: this.deviceId,
    });
    return `${wsOrigin}/api/vault/ws?${params.toString()}`;
  }

  connect(): void {
    if (this.disposed || this.authRevoked) return;
    if (!this.serverUrl || !this.token) return;
    if (this.ws && this.ws.readyState === WS_OPEN) return;

    this.clearTimers();
    this.closeSocketOnly();

    try {
      const socket = this.wsFactory(this.buildWsUrl());
      this.ws = socket;

      socket.onopen = () => {
        if (this.ws !== socket) return;
        this.backoffMs = MIN_BACKOFF_MS;
        this.callbacks.onConnectionChange?.(true);
        this.startPing();
      };

      socket.onmessage = (ev) => {
        if (this.ws !== socket) return;
        if (typeof ev.data !== "string") return;
        const msg = parseWsMessage(ev.data);
        if (!msg) return;

        switch (msg.type) {
          case "sync_notify":
            if (msg.sourceDeviceId && msg.sourceDeviceId === this.deviceId) {
              return;
            }
            this.callbacks.onSyncNotify(msg);
            break;
          case "quota_exceeded":
            this.callbacks.onQuotaExceeded(msg);
            break;
          case "auth_revoked":
            this.authRevoked = true;
            this.disconnect();
            this.callbacks.onAuthRevoked(msg);
            break;
          case "pong":
          case "ping":
            break;
        }
      };

      socket.onerror = () => {
        // onclose handles reconnect backoff cleanly
      };

      socket.onclose = (ev) => {
        if (this.ws !== socket) return;
        this.ws = null;
        this.stopPing();
        this.callbacks.onConnectionChange?.(false);

        // Close code 4401 / 4001 signals revoked authentication from server
        if (ev?.code === 4401 || ev?.code === 4001) {
          this.authRevoked = true;
          this.callbacks.onAuthRevoked({
            type: "auth_revoked",
            reason: "session_revoked",
            message: ev.reason || "会话已失效",
          });
          return;
        }

        if (!this.disposed && !this.authRevoked) {
          this.scheduleReconnect();
        }
      };
    } catch {
      this.scheduleReconnect();
    }
  }

  /**
   * Immediately reconnects (called on iOS/Android visibilitychange -> visible or window online).
   */
  reconnectNow(): void {
    if (this.disposed || this.authRevoked) return;
    if (!this.serverUrl || !this.token) return;
    this.backoffMs = MIN_BACKOFF_MS;
    if (this.ws && this.ws.readyState === WS_OPEN) {
      try {
        this.ws.send(serializeWsMessage({ type: "ping", ts: Date.now() }));
        return;
      } catch {
        // Socket is stale after mobile background suspend; reopen cleanly
      }
    }
    this.connect();
  }

  disconnect(): void {
    this.clearTimers();
    this.closeSocketOnly();
    this.callbacks.onConnectionChange?.(false);
  }

  dispose(): void {
    this.disposed = true;
    this.disconnect();
  }

  private startPing(): void {
    this.stopPing();
    this.pingTimer = setInterval(() => {
      if (this.ws && this.ws.readyState === WS_OPEN) {
        try {
          this.ws.send(serializeWsMessage({ type: "ping", ts: Date.now() }));
        } catch {
          // Ignore send errors; onclose will reconnect
        }
      }
    }, PING_INTERVAL_MS);
  }

  private stopPing(): void {
    if (this.pingTimer !== null) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private scheduleReconnect(): void {
    if (this.disposed || this.authRevoked) return;
    if (this.reconnectTimer !== null) return;
    const delay = this.backoffMs;
    this.backoffMs = Math.min(MAX_BACKOFF_MS, this.backoffMs * 2);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
  }

  private clearTimers(): void {
    this.stopPing();
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private closeSocketOnly(): void {
    if (this.ws) {
      const sock = this.ws;
      this.ws = null;
      sock.onopen = null;
      sock.onmessage = null;
      sock.onerror = null;
      sock.onclose = null;
      try {
        sock.close(1000, "client_disconnect");
      } catch {
        // Ignore close errors
      }
    }
  }
}
