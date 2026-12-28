import { compareSemver, type VersionInfoResponse } from "@edge-sync/protocol";
import type { VersionUpdateNotice } from "./ui/controller";

/**
 * Evaluates a `/api/version` response against the running plugin manifest version.
 * Pure, read-only check — never downloads or overwrites plugin code.
 */
export function evaluateVersionUpdate(
  currentVersion: string,
  info: VersionInfoResponse | null | undefined
): VersionUpdateNotice | null {
  if (!info || !info.latestVersion) {
    return null;
  }
  const latest = info.latestVersion.trim().replace(/^v/i, "");
  if (!latest) return null;

  try {
    if (compareSemver(currentVersion, latest) < 0) {
      return {
        latestVersion: latest,
        releaseUrl:
          info.releaseUrl ||
          "https://github.com/DanteZiiSpeed/obsidian-edge-sync/releases/latest",
      };
    }
  } catch {
    return null;
  }
  return null;
}
