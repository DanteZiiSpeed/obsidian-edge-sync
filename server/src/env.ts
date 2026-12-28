export type SqlParam = string | number | ArrayBuffer | Uint8Array | null;

export interface SqlCursorLike<T extends Record<string, unknown> = Record<string, unknown>> {
  toArray(): T[];
  one?(): T;
  rowsRead?: number;
  rowsWritten?: number;
}

export interface SqlStorageLike {
  exec<T extends Record<string, unknown> = Record<string, unknown>>(
    query: string,
    ...bindings: SqlParam[]
  ): SqlCursorLike<T>;
}

export interface DOStorageLike {
  sql: SqlStorageLike;
  getAlarm(): Promise<number | null>;
  setAlarm(scheduledTime: number | Date): Promise<void>;
  deleteAlarm(): Promise<void>;
}

export interface DOWebSocketLike {
  send(message: string | ArrayBuffer | ArrayBufferView): void;
  close(code?: number, reason?: string): void;
  serializeAttachment(attachment: unknown): void;
  deserializeAttachment(): unknown;
}

export interface DOStateLike {
  storage: DOStorageLike;
  acceptWebSocket(ws: DOWebSocketLike, tags?: string[]): void;
  getWebSockets(tag?: string): DOWebSocketLike[];
  waitUntil?(promise: Promise<unknown>): void;
}

export interface DOStubLike {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}

export interface DONamespaceLike {
  idFromName(name: string): DurableObjectId;
  get(id: DurableObjectId): DOStubLike;
}

export interface Env {
  AUTH_DO: DONamespaceLike;
  VAULT_DO: DONamespaceLike;
  /** Set to "true" once Edge Sync is listed in the official Obsidian Community Plugin directory. */
  OFFICIAL_PLUGIN_MARKET?: string;
}

interface WebSocketTestFactories {
  createPair?: () => { client: WebSocket; server: DOWebSocketLike };
  createResponse?: (ws: WebSocket) => Response;
}

let wsTestFactories: WebSocketTestFactories | null = null;

export function setWebSocketTestFactories(factories: WebSocketTestFactories | null): void {
  wsTestFactories = factories;
}

/**
 * Runtime-safe WebSocketPair creation (Cloudflare Workers global or injected test factory).
 */
export function createWebSocketPair(): { client: WebSocket; server: DOWebSocketLike } {
  if (wsTestFactories?.createPair) {
    return wsTestFactories.createPair();
  }
  if (typeof WebSocketPair === 'function') {
    const pair = new WebSocketPair();
    return {
      client: pair[0],
      server: pair[1] as unknown as DOWebSocketLike,
    };
  }
  throw new Error('WebSocketPair is not available in this runtime');
}

/**
 * Runtime-safe WebSocket upgrade Response (Cloudflare Workers supports `{ status: 101, webSocket }`,
 * whereas standard Node `Response` rejects status 101; tests can intercept via injected factory).
 */
export function createWebSocketResponse(client: WebSocket): Response {
  if (wsTestFactories?.createResponse) {
    return wsTestFactories.createResponse(client);
  }
  return new Response(null, { status: 101, webSocket: client });
}
