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
  onReconnect?: () => void;
}

export interface RealtimeClientOptions {
  serverUrl: string;
  token: string;
  deviceId: string;
  wsFactory?: WebSocketFactory;
  callbacks: RealtimeClientCallbacks;
  pingIntervalMs?: number;
  pongTimeoutMs?: number;
}

const WS_OPEN = 1;
const MIN_BACKOFF_MS = 1_000;
const MAX_BACKOFF_MS = 30_000;
const DEFAULT_PING_INTERVAL_MS = 45_000;
const DEFAULT_PONG_TIMEOUT_MS = 10_000;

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
  private readonly pingIntervalMs: number;
  private readonly pongTimeoutMs: number;

  private ws: WebSocketLike | null = null;
  private disposed = false;
  private authRevoked = false;
  private hasConnectedOnce = false;
  private connected = false;
  private bulkTransferActive = false;
  private backoffMs = MIN_BACKOFF_MS;
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private pongTimeoutTimer: number | null = null;

  constructor(options: RealtimeClientOptions) {
    this.serverUrl = normalizeServerUrl(options.serverUrl);
    this.token = options.token;
    this.deviceId = options.deviceId;
    this.wsFactory =
      options.wsFactory ?? ((url: string) => new window.WebSocket(url) as unknown as WebSocketLike);
    this.callbacks = options.callbacks;
    this.pingIntervalMs = options.pingIntervalMs ?? DEFAULT_PING_INTERVAL_MS;
    this.pongTimeoutMs = options.pongTimeoutMs ?? DEFAULT_PONG_TIMEOUT_MS;
  }

  isConnected(): boolean {
    return this.connected && this.ws !== null && this.ws.readyState === WS_OPEN;
  }

  /**
   * Signals that large-file HTTP transfers are actively saturating uplink/downlink,
   * relaxing the pong watchdog so bufferbloat never causes false disconnects.
   */
  setBulkTransferActive(active: boolean): void {
    this.bulkTransferActive = active;
    if (active) {
      this.clearPongTimeout();
    }
  }

  /**
   * Records successful HTTP chunk activity during bulk transfer as proof of live connectivity.
   */
  noteExternalNetworkActivity(): void {
    if (this.bulkTransferActive) {
      this.clearPongTimeout();
    }
  }

  updateCredentials(serverUrl: string, token: string, deviceId: string): void {
    this.serverUrl = normalizeServerUrl(serverUrl);
    this.token = token;
    this.deviceId = deviceId;
    this.authRevoked = false;
    this.hasConnectedOnce = false;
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
        const isReconnect = this.hasConnectedOnce;
        this.hasConnectedOnce = true;
        this.connected = true;
        this.backoffMs = MIN_BACKOFF_MS;
        this.callbacks.onConnectionChange?.(true);
        this.startPing();
        if (isReconnect) {
          this.callbacks.onReconnect?.();
        }
      };

      socket.onmessage = (ev) => {
        if (this.ws !== socket) return;
        this.clearPongTimeout();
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
        this.connected = false;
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
   * Pings an existing open socket with a pong watchdog so half-open zombie connections recover fast.
   */
  reconnectNow(): void {
    if (this.disposed || this.authRevoked) return;
    if (!this.serverUrl || !this.token) return;
    this.backoffMs = MIN_BACKOFF_MS;
    if (this.ws && this.ws.readyState === WS_OPEN) {
      if (this.sendPingWithWatchdog()) {
        return;
      }
      // Socket is stale after mobile background suspend; fall through to reopen cleanly
    }
    this.connect();
  }

  disconnect(): void {
    this.clearTimers();
    this.closeSocketOnly();
    this.connected = false;
    this.callbacks.onConnectionChange?.(false);
  }

  dispose(): void {
    this.disposed = true;
    this.disconnect();
  }

  private sendPingWithWatchdog(): boolean {
    if (!this.ws || this.ws.readyState !== WS_OPEN) {
      return false;
    }
    const targetSocket = this.ws;
    try {
      targetSocket.send(serializeWsMessage({ type: "ping", ts: Date.now() }));
      this.armPongTimeout(targetSocket);
      return true;
    } catch {
      return false;
    }
  }

  private armPongTimeout(targetSocket: WebSocketLike): void {
    this.clearPongTimeout();
    const timeoutMs = this.bulkTransferActive
      ? Math.max(this.pongTimeoutMs * 4, 45_000)
      : this.pongTimeoutMs;
    this.pongTimeoutTimer = window.setTimeout(() => {
      this.pongTimeoutTimer = null;
      if (this.disposed || this.authRevoked || this.ws !== targetSocket) {
        return;
      }
      // Half-open zombie socket: no pong received in time -> force clean reconnect
      this.connected = false;
      this.clearTimers();
      this.closeSocketOnly();
      this.callbacks.onConnectionChange?.(false);
      this.backoffMs = MIN_BACKOFF_MS;
      this.connect();
    }, timeoutMs);
  }

  private clearPongTimeout(): void {
    if (this.pongTimeoutTimer !== null) {
      window.clearTimeout(this.pongTimeoutTimer);
      this.pongTimeoutTimer = null;
    }
  }

  private startPing(): void {
    this.stopPing();
    this.pingTimer = window.setInterval(() => {
      if (this.ws && this.ws.readyState === WS_OPEN) {
        if (!this.sendPingWithWatchdog()) {
          this.connected = false;
          this.clearTimers();
          this.closeSocketOnly();
          this.callbacks.onConnectionChange?.(false);
          this.scheduleReconnect();
        }
      }
    }, this.pingIntervalMs);
  }

  private stopPing(): void {
    this.clearPongTimeout();
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private scheduleReconnect(): void {
    if (this.disposed || this.authRevoked) return;
    if (this.reconnectTimer !== null) return;
    const delay = this.backoffMs;
    this.backoffMs = Math.min(MAX_BACKOFF_MS, this.backoffMs * 2);
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
  }

  private clearTimers(): void {
    this.stopPing();
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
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
