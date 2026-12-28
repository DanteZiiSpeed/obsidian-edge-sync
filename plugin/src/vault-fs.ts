import type { App, DataAdapter } from "obsidian";

export interface VaultFileStat {
  size: number;
  mtime: number;
  type: "file" | "folder";
}

export interface VaultListResult {
  files: string[];
  folders: string[];
}

/**
 * Pure browser/Obsidian abstraction over app.vault.adapter (zero Node.js fs).
 */
export interface VaultIO {
  readonly configDir?: string;
  exists(path: string): Promise<boolean>;
  readBinary(path: string): Promise<Uint8Array>;
  writeBinary(path: string, data: Uint8Array): Promise<void>;
  remove(path: string): Promise<void>;
  stat(path: string): Promise<VaultFileStat | null>;
  list(dir: string): Promise<VaultListResult>;
  mkdir(dir: string): Promise<void>;
}

function getParentDir(path: string): string {
  const idx = path.lastIndexOf("/");
  return idx > 0 ? path.slice(0, idx) : "";
}

export async function ensureParentDir(io: VaultIO, filePath: string): Promise<void> {
  const parent = getParentDir(filePath);
  if (!parent) return;
  const parts = parent.split("/");
  let current = "";
  for (const part of parts) {
    current = current ? `${current}/${part}` : part;
    const exists = await io.exists(current);
    if (!exists) {
      try {
        await io.mkdir(current);
      } catch {
        // Ignore race when directory was created concurrently
      }
    }
  }
}

export async function listFilesRecursively(
  io: VaultIO,
  rootDir = ""
): Promise<string[]> {
  const result: string[] = [];
  const queue: string[] = [rootDir];
  const visited = new Set<string>();

  while (queue.length > 0) {
    const dir = queue.shift()!;
    if (visited.has(dir)) continue;
    visited.add(dir);

    let listed: VaultListResult;
    try {
      listed = await io.list(dir);
    } catch {
      continue;
    }

    for (const f of listed.files) {
      result.push(f);
    }
    for (const sub of listed.folders) {
      queue.push(sub);
    }
  }
  return result;
}

export class ObsidianVaultIO implements VaultIO {
  private readonly app: App;
  private readonly adapter: DataAdapter;

  constructor(app: App) {
    this.app = app;
    this.adapter = app.vault.adapter;
  }

  get configDir(): string {
    return this.app.vault.configDir;
  }

  async exists(path: string): Promise<boolean> {
    return this.adapter.exists(path);
  }

  async readBinary(path: string): Promise<Uint8Array> {
    const buf = await this.adapter.readBinary(path);
    return new Uint8Array(buf);
  }

  async writeBinary(path: string, data: Uint8Array): Promise<void> {
    await ensureParentDir(this, path);
    const copy = new ArrayBuffer(data.byteLength);
    new Uint8Array(copy).set(data);
    await this.adapter.writeBinary(path, copy);
  }

  async remove(path: string): Promise<void> {
    if (await this.adapter.exists(path)) {
      await this.adapter.remove(path);
    }
  }

  async stat(path: string): Promise<VaultFileStat | null> {
    const st = await this.adapter.stat(path);
    if (!st) return null;
    return {
      size: st.size,
      mtime: st.mtime,
      type: st.type,
    };
  }

  async list(dir: string): Promise<VaultListResult> {
    return this.adapter.list(dir);
  }

  async mkdir(dir: string): Promise<void> {
    await this.adapter.mkdir(dir);
  }
}
