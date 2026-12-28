import { DatabaseSync } from 'node:sqlite';
import { AuthDO } from '../src/auth-do';
import type {
  DONamespaceLike,
  DOStateLike,
  DOStorageLike,
  DOStubLike,
  DOWebSocketLike,
  Env,
  SqlCursorLike,
  SqlParam,
  SqlStorageLike,
} from '../src/env';
import { handleRequest } from '../src/index';
import { VaultDO } from '../src/vault-do';

/**
 * In-memory SQLite adapter matching Cloudflare Workers DO `ctx.storage.sql`
 * backed by Node's native `node:sqlite` (`DatabaseSync`).
 */
export class MockSqlStorage implements SqlStorageLike {
  readonly db: DatabaseSync;

  constructor() {
    this.db = new DatabaseSync(':memory:');
  }

  exec<T extends Record<string, unknown> = Record<string, unknown>>(
    query: string,
    ...bindings: SqlParam[]
  ): SqlCursorLike<T> {
    const trimmed = query.trim();
    const stmt = this.db.prepare(trimmed);
    const params = bindings.map((b) =>
      b instanceof ArrayBuffer ? new Uint8Array(b) : b,
    );
    const isReader = /^\s*(SELECT|PRAGMA|WITH|EXPLAIN)\b/i.test(trimmed) || /\bRETURNING\b/i.test(trimmed);
    if (isReader) {
      const rows = stmt.all(...params) as T[];
      return {
        toArray: () => rows,
        one: () => {
          if (rows.length !== 1) throw new Error(`Expected 1 row, got ${rows.length}`);
          return rows[0];
        },
        rowsRead: rows.length,
        rowsWritten: 0,
      };
    }
    const info = stmt.run(...params);
    return {
      toArray: () => [],
      rowsRead: 0,
      rowsWritten: Number(info.changes ?? 0),
    };
  }
}

export class MockDOWebSocket implements DOWebSocketLike {
  private attachment: unknown = null;
  readonly sent: Array<string | ArrayBuffer> = [];
  closed: { code?: number; reason?: string } | null = null;
  peer: MockDOWebSocket | null = null;

  send(message: string | ArrayBuffer | ArrayBufferView): void {
    if (this.closed) return;
    if (typeof message === 'string' || message instanceof ArrayBuffer) {
      this.sent.push(message);
      if (this.peer) this.peer.onReceive?.(message);
    } else {
      const copy = new Uint8Array(message.buffer, message.byteOffset, message.byteLength).slice().buffer;
      this.sent.push(copy);
      if (this.peer) this.peer.onReceive?.(copy);
    }
  }

  close(code?: number, reason?: string): void {
    this.closed = { code, reason };
    if (this.peer && !this.peer.closed) {
      this.peer.closed = { code, reason };
    }
  }

  serializeAttachment(attachment: unknown): void {
    this.attachment = structuredClone(attachment);
  }

  deserializeAttachment(): unknown {
    return this.attachment;
  }

  onReceive?: (msg: string | ArrayBuffer) => void;
}

export class MockDOState implements DOStateLike {
  readonly sqlStorage = new MockSqlStorage();
  private alarmTime: number | null = null;
  private sockets: Array<{ ws: DOWebSocketLike; tags: string[] }> = [];

  readonly storage: DOStorageLike = {
    sql: this.sqlStorage,
    getAlarm: async () => this.alarmTime,
    setAlarm: async (t: number | Date) => {
      this.alarmTime = t instanceof Date ? t.getTime() : t;
    },
    deleteAlarm: async () => {
      this.alarmTime = null;
    },
  };

  acceptWebSocket(ws: DOWebSocketLike, tags: string[] = []): void {
    this.sockets.push({ ws, tags });
  }

  getWebSockets(tag?: string): DOWebSocketLike[] {
    const active = this.sockets.filter((s) => !(s.ws as MockDOWebSocket).closed);
    this.sockets = active;
    if (!tag) return active.map((s) => s.ws);
    return active.filter((s) => s.tags.includes(tag)).map((s) => s.ws);
  }

  getScheduledAlarm(): number | null {
    return this.alarmTime;
  }
}

const WS_RESPONSE_SYMBOL = Symbol('mock-ws-client');

export function installMockWebSocketGlobals(): void {
  const g = globalThis as unknown as {
    WebSocketPair?: new () => { 0: WebSocket; 1: DOWebSocketLike };
    __createWebSocketResponse?: (ws: WebSocket) => Response;
  };
  g.WebSocketPair = class {
    0: WebSocket;
    1: DOWebSocketLike;
    constructor() {
      const client = new MockDOWebSocket();
      const server = new MockDOWebSocket();
      client.peer = server;
      server.peer = client;
      this[0] = client as unknown as WebSocket;
      this[1] = server;
    }
  };
  g.__createWebSocketResponse = (ws: WebSocket) => {
    const res = new Response(null, { status: 200 });
    (res as unknown as Record<symbol, unknown>)[WS_RESPONSE_SYMBOL] = ws;
    return res;
  };
}

export interface ConnectedTestWs {
  socket: MockDOWebSocket;
  received: string[];
  sendToServer: (msg: string) => void;
}

export interface TestServerHarness {
  env: Env;
  authState: MockDOState;
  authDO: AuthDO;
  getVaultEntry(vaultId: string): { state: MockDOState; instance: VaultDO };
  fetch(pathOrUrl: string, init?: RequestInit): Promise<Response>;
  connectWs(vaultId: string, token: string, deviceId: string): Promise<ConnectedTestWs>;
}

export function createTestServer(baseUrl = 'https://sync.example.com'): TestServerHarness {
  installMockWebSocketGlobals();

  const authState = new MockDOState();
  const authDO = new AuthDO(authState);

  const vaults = new Map<string, { state: MockDOState; instance: VaultDO }>();
  const getVaultEntry = (vaultId: string) => {
    let entry = vaults.get(vaultId);
    if (!entry) {
      const state = new MockDOState();
      const instance = new VaultDO(state);
      entry = { state, instance };
      vaults.set(vaultId, entry);
    }
    return entry;
  };

  const makeNamespace = (
    resolver: (name: string) => { fetch(req: Request): Promise<Response> },
  ): DONamespaceLike => ({
    idFromName(name: string) {
      return { toString: () => name, name } as unknown as DurableObjectId;
    },
    get(id: DurableObjectId): DOStubLike {
      const name = String(id);
      const target = resolver(name);
      return {
        fetch(input: RequestInfo | URL, init?: RequestInit) {
          const req = input instanceof Request ? input : new Request(input, init);
          return target.fetch(req);
        },
      };
    },
  });

  const env: Env = {
    AUTH_DO: makeNamespace(() => authDO),
    VAULT_DO: makeNamespace((name) => getVaultEntry(name).instance),
  };

  const fetch = (pathOrUrl: string, init?: RequestInit): Promise<Response> => {
    const fullUrl = pathOrUrl.startsWith('http') ? pathOrUrl : `${baseUrl}${pathOrUrl}`;
    return handleRequest(new Request(fullUrl, init), env);
  };

  const connectWs = async (
    vaultId: string,
    token: string,
    deviceId: string,
  ): Promise<ConnectedTestWs> => {
    const res = await fetch(
      `/api/vault/ws?token=${encodeURIComponent(token)}&deviceId=${encodeURIComponent(deviceId)}`,
      { headers: { Upgrade: 'websocket' } },
    );
    if (!res.ok) {
      throw new Error(`WS connect failed: ${res.status} ${await res.text()}`);
    }
    const client = (res as unknown as Record<symbol, MockDOWebSocket>)[WS_RESPONSE_SYMBOL];
    const received: string[] = [];
    client.onReceive = (msg) => {
      if (typeof msg === 'string') received.push(msg);
    };
    const { instance } = getVaultEntry(vaultId);
    return {
      socket: client,
      received,
      sendToServer: (msg: string) => {
        if (client.peer) {
          instance.webSocketMessage(client.peer, msg);
        }
      },
    };
  };

  return { env, authState, authDO, getVaultEntry, fetch, connectWs };
}
