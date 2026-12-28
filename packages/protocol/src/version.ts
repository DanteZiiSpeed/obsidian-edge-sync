/**
 * Lightweight SemVer 2.0.0 comparison utility (zero dependencies).
 * Accepts optional leading `v`/`V` prefix (e.g. GitHub release tags like `v0.3.0`)
 * and ignores build metadata (`+...`) per SemVer specification.
 */

interface ParsedSemver {
  major: number;
  minor: number;
  patch: number;
  prerelease: string[];
}

function parseSemver(raw: string): ParsedSemver {
  const trimmed = raw.trim().replace(/^[vV]/, '');
  const withoutBuild = trimmed.split('+', 1)[0];
  const dashIdx = withoutBuild.indexOf('-');
  const corePart = dashIdx >= 0 ? withoutBuild.slice(0, dashIdx) : withoutBuild;
  const prePart = dashIdx >= 0 ? withoutBuild.slice(dashIdx + 1) : '';

  const coreNums = corePart.split('.');
  const major = parseNonNegInt(coreNums[0]);
  const minor = coreNums.length > 1 ? parseNonNegInt(coreNums[1]) : 0;
  const patch = coreNums.length > 2 ? parseNonNegInt(coreNums[2]) : 0;

  const prerelease = prePart ? prePart.split('.').filter(Boolean) : [];
  return { major, minor, patch, prerelease };
}

function parseNonNegInt(segment: string | undefined): number {
  if (!segment || !/^\d+$/.test(segment)) {
    return 0;
  }
  const n = Number(segment);
  return Number.isSafeInteger(n) && n >= 0 ? n : 0;
}

function comparePrereleaseIdentifier(a: string, b: string): number {
  const aIsNum = /^\d+$/.test(a);
  const bIsNum = /^\d+$/.test(b);

  if (aIsNum && bIsNum) {
    const na = Number(a);
    const nb = Number(b);
    return na < nb ? -1 : na > nb ? 1 : 0;
  }
  // SemVer 2.0.0: numeric identifiers always have lower precedence than non-numeric
  if (aIsNum) return -1;
  if (bIsNum) return 1;
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Compares two SemVer version strings.
 * Returns:
 * - `-1` if `a < b`
 * - `0` if `a === b`
 * - `1` if `a > b`
 */
export function compareSemver(a: string, b: string): number {
  const pa = parseSemver(a);
  const pb = parseSemver(b);

  if (pa.major !== pb.major) return pa.major < pb.major ? -1 : 1;
  if (pa.minor !== pb.minor) return pa.minor < pb.minor ? -1 : 1;
  if (pa.patch !== pb.patch) return pa.patch < pb.patch ? -1 : 1;

  const aHasPre = pa.prerelease.length > 0;
  const bHasPre = pb.prerelease.length > 0;

  if (!aHasPre && !bHasPre) return 0;
  // Release version has higher precedence than pre-release of the same core version
  if (!aHasPre && bHasPre) return 1;
  if (aHasPre && !bHasPre) return -1;

  const len = Math.min(pa.prerelease.length, pb.prerelease.length);
  for (let i = 0; i < len; i++) {
    const cmp = comparePrereleaseIdentifier(pa.prerelease[i], pb.prerelease[i]);
    if (cmp !== 0) return cmp;
  }

  if (pa.prerelease.length !== pb.prerelease.length) {
    return pa.prerelease.length < pb.prerelease.length ? -1 : 1;
  }
  return 0;
}
