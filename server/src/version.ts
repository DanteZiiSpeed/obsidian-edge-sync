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

/**
 * Queries GitHub Releases API for latest version with 1-hour in-process cache
 * and 2.5s abort timeout. Gracefully degrades to `latestVersion: null` on any failure.
 */
export async function getVersionInfo(
  fetchImpl: typeof fetch = globalThis.fetch,
  now = Date.now(),
): Promise<VersionInfoResponse> {
  if (cachedEntry && cachedEntry.expiresAt > now) {
    return cachedEntry.data;
  }

  let latestVersion: string | null = null;
  let updateAvailable = false;

  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timeoutId = controller
    ? setTimeout(() => {
        try {
          controller.abort();
        } catch {
          // ignore
        }
      }, FETCH_TIMEOUT_MS)
    : null;

  try {
    const res = await fetchImpl(GITHUB_LATEST_API_URL, {
      headers: {
        'User-Agent': 'edge-sync-worker',
        Accept: 'application/vnd.github+json',
      },
      ...(controller ? { signal: controller.signal } : {}),
    });
    if (res.ok) {
      const json = (await res.json()) as { tag_name?: unknown };
      latestVersion = normalizeTagVersion(json?.tag_name);
      if (latestVersion) {
        updateAvailable = compareSemver(latestVersion, APP_VERSION) > 0;
      }
    }
  } catch {
    // Graceful degradation on network error / timeout / invalid JSON
    latestVersion = null;
    updateAvailable = false;
  } finally {
    if (timeoutId !== null) {
      clearTimeout(timeoutId);
    }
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
