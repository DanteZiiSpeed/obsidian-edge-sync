/**
 * Vault path normalization, traversal protection, Unicode NFC canonicalization,
 * hard exclusion rules (config dir ephemeral files, lock files, OS junk), and conflict naming.
 */

export const DEFAULT_OBSIDIAN_CONFIG_DIR = ['.', 'obsidian'].join('');

function normalizeConfigDir(configDir?: string): string {
  const raw = (configDir ?? DEFAULT_OBSIDIAN_CONFIG_DIR).trim();
  if (!raw) return DEFAULT_OBSIDIAN_CONFIG_DIR;
  try {
    return normalizeVaultPath(raw).toLowerCase();
  } catch {
    return DEFAULT_OBSIDIAN_CONFIG_DIR;
  }
}

const CONFIG_EXCLUDED_REL_EXACT_LOWER = new Set<string>([
  'workspace.json',
  'workspace-mobile.json',
  'workspace',
  'cache',
  'indexeddb',
  'plugins/edge-sync/data.json',
  'plugins/obsidian-edge-sync/data.json',
]);

const CONFIG_EXCLUDED_REL_DIR_PREFIXES_LOWER = [
  'cache/',
  'indexeddb/',
];

const HARD_EXCLUDED_SEGMENTS_LOWER = new Set<string>([
  '.ds_store',
  'thumbs.db',
  'desktop.ini',
  '.git',
  '.trash',
  'node_modules',
  '.spotlight-v100',
  '.trashes',
  '__macosx',
]);

const HARD_EXCLUDED_EXTENSIONS_LOWER = [
  '.lock',
  '.tmp',
  '.temp',
  '.swp',
  '.swo',
  '.crdownload',
  '.part',
];

/**
 * Normalizes a vault-relative path:
 * - Applies Unicode NFC normalization (eliminates macOS/iOS NFD vs NFC duplicates)
 * - Unifies path separators to POSIX '/'
 * - Rejects null bytes, Windows drive prefixes, empty paths, and '..' path traversal
 * - Strips redundant leading/trailing slashes and '.' segments
 */
export function normalizeVaultPath(rawPath: string): string {
  if (typeof rawPath !== 'string') {
    throw new Error('Path must be a string');
  }
  if (rawPath.includes('\0')) {
    throw new Error('Path must not contain null bytes');
  }

  // NFC canonicalization for cross-OS macOS/iOS/Windows/Linux consistency
  let path = rawPath.normalize('NFC').replace(/\\/g, '/').trim();

  // Reject Windows drive letters like C:/foo or C:foo
  if (/^[a-zA-Z]:/.test(path)) {
    throw new Error(`Absolute drive paths are not allowed: ${rawPath}`);
  }

  // Strip leading slashes (Obsidian paths are always vault-relative)
  path = path.replace(/^\/+/, '').replace(/\/+$/, '');

  const rawSegments = path.split('/');
  const normalizedSegments: string[] = [];

  for (const seg of rawSegments) {
    if (seg === '' || seg === '.') {
      continue;
    }
    if (seg === '..') {
      throw new Error(`Path traversal ('..') is not allowed: ${rawPath}`);
    }
    normalizedSegments.push(seg);
  }

  if (normalizedSegments.length === 0) {
    throw new Error('Normalized vault path cannot be empty');
  }

  return normalizedSegments.join('/');
}

/**
 * Returns true if `rawPath` is a valid, safe vault-relative path (no traversal / null bytes).
 */
export function isSafeVaultPath(rawPath: string): boolean {
  try {
    normalizeVaultPath(rawPath);
    return true;
  } catch {
    return false;
  }
}

/**
 * Returns true if the path resides inside Obsidian's vault configuration directory.
 */
export function isObsidianConfigPath(
  rawPath: string,
  configDir: string = DEFAULT_OBSIDIAN_CONFIG_DIR,
): boolean {
  try {
    const normalized = normalizeVaultPath(rawPath);
    const lower = normalized.toLowerCase();
    const cfg = normalizeConfigDir(configDir);
    return lower === cfg || lower.startsWith(`${cfg}/`);
  } catch {
    return false;
  }
}

/**
 * Hard exclusion rules that MUST always be skipped, even when config sync is enabled.
 * Always excludes:
 * - `<configDir>/workspace.json`, `<configDir>/workspace-mobile.json`
 * - `<configDir>/cache`, `<configDir>/cache/**`, `<configDir>/indexeddb/**`
 * - `<configDir>/plugins/edge-sync/data.json` (device-local auth/cursor state)
 * - Any `*.lock`, `*.tmp`, `*.swp`, `*.swo`, `*~`, `._*`, `~$*`
 * - `.DS_Store`, `Thumbs.db`, `desktop.ini`, `.git/**`, `.trash/**`, `node_modules/**`
 * - Any unsafe/traversal path
 */
export function isHardExcludedPath(
  rawPath: string,
  configDir: string = DEFAULT_OBSIDIAN_CONFIG_DIR,
): boolean {
  let normalized: string;
  try {
    normalized = normalizeVaultPath(rawPath);
  } catch {
    // Unsafe or empty paths are always excluded
    return true;
  }

  const lower = normalized.toLowerCase();
  const cfgPrefix = `${normalizeConfigDir(configDir)}/`;
  if (lower.startsWith(cfgPrefix)) {
    const rel = lower.slice(cfgPrefix.length);
    if (CONFIG_EXCLUDED_REL_EXACT_LOWER.has(rel)) {
      return true;
    }
    for (const prefix of CONFIG_EXCLUDED_REL_DIR_PREFIXES_LOWER) {
      if (rel.startsWith(prefix)) {
        return true;
      }
    }
  }

  const segments = lower.split('/');
  for (const seg of segments) {
    if (HARD_EXCLUDED_SEGMENTS_LOWER.has(seg)) {
      return true;
    }
  }

  const basename = segments[segments.length - 1];
  if (basename.startsWith('._') || basename.startsWith('~$') || basename.endsWith('~')) {
    return true;
  }

  for (const ext of HARD_EXCLUDED_EXTENSIONS_LOWER) {
    if (basename.endsWith(ext)) {
      return true;
    }
  }

  return false;
}

/**
 * Matches a normalized vault path against a lightweight user ignore pattern.
 * Supports:
 * - Directory prefix: `Archive/` or `Archive/**`
 * - Wildcards: `*` (non-slash), `**` (any chars including `/`), `?` (single non-slash char)
 * - Exact path match: `notes/secret.md`
 */
export function matchesIgnorePattern(normalizedPath: string, rawPattern: string): boolean {
  const trimmed = rawPattern.normalize('NFC').replace(/\\/g, '/').trim();
  if (!trimmed || trimmed.startsWith('#')) {
    return false;
  }

  const cleanPattern = trimmed.replace(/^\/+/, '');
  if (!cleanPattern) return false;

  // Directory prefix shorthand: "Archive/" matches "Archive/..."
  if (cleanPattern.endsWith('/')) {
    return normalizedPath.startsWith(cleanPattern);
  }

  // Exact match
  if (!cleanPattern.includes('*') && !cleanPattern.includes('?')) {
    return (
      normalizedPath === cleanPattern ||
      normalizedPath.startsWith(`${cleanPattern}/`)
    );
  }

  // Convert simple glob to RegExp safely
  let regexStr = '^';
  for (let i = 0; i < cleanPattern.length; i++) {
    const ch = cleanPattern[i];
    if (ch === '*') {
      if (cleanPattern[i + 1] === '*') {
        // '**/' matches zero or more directories
        if (cleanPattern[i + 2] === '/') {
          regexStr += '(?:.*/)?';
          i += 2;
        } else {
          regexStr += '.*';
          i += 1;
        }
      } else {
        regexStr += '[^/]*';
      }
    } else if (ch === '?') {
      regexStr += '[^/]';
    } else {
      regexStr += ch.replace(/[.+^${}()|[\]\\]/g, '\\$&');
    }
  }
  regexStr += '$';

  const re = new RegExp(regexStr);
  if (re.test(normalizedPath)) {
    return true;
  }

  // Pattern without slash like "*.pdf" also matches basenames in subdirectories
  if (!cleanPattern.includes('/')) {
    const basename = normalizedPath.slice(normalizedPath.lastIndexOf('/') + 1);
    return re.test(basename);
  }

  return false;
}

export interface SyncPathFilterOptions {
  /** Whether Obsidian configuration files should be synced (default false). */
  syncObsidianConfig: boolean;
  /** Optional user-defined ignore patterns. */
  customIgnorePatterns?: string[];
  /** Active Obsidian vault configuration directory (defaults to Obsidian's standard config dir). */
  configDir?: string;
}

/**
 * Evaluates whether a vault path is eligible to sync given hard exclusions,
 * config-directory toggle, and optional user ignore patterns.
 */
export function shouldSyncPath(
  rawPath: string,
  options: SyncPathFilterOptions,
): boolean {
  const cfgDir = options.configDir ?? DEFAULT_OBSIDIAN_CONFIG_DIR;
  if (isHardExcludedPath(rawPath, cfgDir)) {
    return false;
  }

  const normalized = normalizeVaultPath(rawPath);

  if (!options.syncObsidianConfig && isObsidianConfigPath(normalized, cfgDir)) {
    return false;
  }

  if (options.customIgnorePatterns) {
    for (const pattern of options.customIgnorePatterns) {
      if (matchesIgnorePattern(normalized, pattern)) {
        return false;
      }
    }
  }

  return true;
}

/**
 * Generates a deterministic conflict filename preserving directory and extension:
 *   `notes/daily.md` + `iPhone 15` -> `notes/daily.conflict-iPhone-15.md`
 *   `README` + `macbook` -> `README.conflict-macbook`
 */
export function buildConflictPath(
  originalPath: string,
  deviceShortName: string,
): string {
  const normalized = normalizeVaultPath(originalPath);
  const safeDevice =
    deviceShortName
      .normalize('NFC')
      .trim()
      .replace(/[^a-zA-Z0-9\u4e00-\u9fff_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 24) || 'device';

  const lastSlash = normalized.lastIndexOf('/');
  const dir = lastSlash >= 0 ? normalized.slice(0, lastSlash + 1) : '';
  const filename = lastSlash >= 0 ? normalized.slice(lastSlash + 1) : normalized;

  const lastDot = filename.lastIndexOf('.');
  if (lastDot > 0) {
    const stem = filename.slice(0, lastDot);
    const ext = filename.slice(lastDot);
    return `${dir}${stem}.conflict-${safeDevice}${ext}`;
  }

  return `${dir}${filename}.conflict-${safeDevice}`;
}
