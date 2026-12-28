import {
  APP_VERSION,
  GITHUB_REPO,
  compareSemver,
  type VersionInfoResponse,
} from '@edge-sync/protocol';

export const RELEASE_PAGE_URL = `https://github.com/${GITHUB_REPO}/releases/latest`;
const GITHUB_LATEST_API_URL = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;
const VERSION_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour
const FETCH_TIMEOUT_MS = 2500; // 2.5s

interface CachedVersionEntry {
  data: VersionInfoResponse;
  expiresAt: number;
}

let cachedEntry: CachedVersionEntry | null = null;

export function resetVersionCacheForTests(): void {
  cachedEntry = null;
}

function normalizeTagVersion(tagName: unknown): string | null {
  if (typeof tagName !== 'string') return null;
  const cleaned = tagName.trim().replace(/^v/i, '');
  if (!/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(cleaned)) {
    return null;
  }
  return cleaned;
}

type HttpFetch = (input: string, init?: RequestInit) => Promise<Response>;

function resolveWorkerFetch(): HttpFetch | null {
  if (typeof self !== 'undefined' && typeof self.fetch === 'function') {
    return (input, init) => self.fetch(input, init);
  }
  return null;
}

/**
 * Queries GitHub Releases API for latest version with 1-hour in-process cache
 * and 2.5s abort timeout. Gracefully degrades to `latestVersion: null` on any failure.
 */
export async function getVersionInfo(
  fetchImpl?: HttpFetch,
  now = Date.now(),
): Promise<VersionInfoResponse> {
  if (cachedEntry && cachedEntry.expiresAt > now) {
    return cachedEntry.data;
  }

  let latestVersion: string | null = null;
  let updateAvailable = false;

  const activeFetch = fetchImpl ?? resolveWorkerFetch();
  const signal =
    typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
      ? AbortSignal.timeout(FETCH_TIMEOUT_MS)
      : undefined;

  try {
    if (!activeFetch) {
      throw new Error('HTTP client unavailable');
    }
    const res = await activeFetch(GITHUB_LATEST_API_URL, {
      headers: {
        'User-Agent': 'edge-sync-worker',
        Accept: 'application/vnd.github+json',
      },
      ...(signal ? { signal } : {}),
    });
    if (res.ok) {
      const json: unknown = await res.json();
      const tagName =
        typeof json === 'object' && json !== null && 'tag_name' in json
          ? (json as { tag_name?: unknown }).tag_name
          : undefined;
      latestVersion = normalizeTagVersion(tagName);
      if (latestVersion) {
        updateAvailable = compareSemver(latestVersion, APP_VERSION) > 0;
      }
    }
  } catch {
    // Graceful degradation on network error / timeout / invalid JSON
    latestVersion = null;
    updateAvailable = false;
  }

  const data: VersionInfoResponse = {
    currentVersion: APP_VERSION,
    latestVersion,
    releaseUrl: RELEASE_PAGE_URL,
    checkedAt: now,
    updateAvailable,
  };

  cachedEntry = {
    data,
    expiresAt: now + VERSION_CACHE_TTL_MS,
  };

  return data;
}
