/**
 * Pure TypeScript 3-way line-based text merge engine (Myers diff + diff3 hunk merging).
 * Zero external or Node.js dependencies.
 *
 * Guarantees:
 * - Non-overlapping edits on different lines/paragraphs merge silently (`hasConflict: false`).
 * - Identical edits on both sides converge cleanly (`hasConflict: false`).
 * - Overlapping edits on the same line/region with divergent content return `hasConflict: true`
 *   and preserve BOTH local and remote content inside conflict markers (zero dropped characters).
 */

export interface MergeOptions {
  localLabel?: string;
  remoteLabel?: string;
}

export interface MergeResult {
  merged: string;
  hasConflict: boolean;
  conflictCount: number;
}

interface EditHunk {
  /** Start line index in base (inclusive). */
  baseStart: number;
  /** End line index in base (exclusive). */
  baseEnd: number;
  /** Replacement lines from target. */
  replacement: string[];
}

/**
 * Splits text into logical lines while preserving each line's exact newline terminator
 * so line endings (\n vs \r\n) and trailing newline presence are faithfully preserved.
 */
function splitLinesPreserveEndings(text: string): string[] {
  if (text.length === 0) return [];
  const lines: string[] = [];
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) === 10) {
      // '\n'
      lines.push(text.slice(start, i + 1));
      start = i + 1;
    }
  }
  if (start < text.length) {
    lines.push(text.slice(start));
  }
  return lines;
}

/**
 * Computes edit hunks transforming `base` lines into `target` lines using
 * prefix/suffix trimming + Myers O((N+M)D) shortest edit script.
 */
function computeEditHunks(base: string[], target: string[]): EditHunk[] {
  const n = base.length;
  const m = target.length;

  // Trim common prefix
  let prefix = 0;
  const minLen = Math.min(n, m);
  while (prefix < minLen && base[prefix] === target[prefix]) {
    prefix++;
  }

  // Trim common suffix
  let suffix = 0;
  while (
    suffix < minLen - prefix &&
    base[n - 1 - suffix] === target[m - 1 - suffix]
  ) {
    suffix++;
  }

  const a = base.slice(prefix, n - suffix);
  const b = target.slice(prefix, m - suffix);

  if (a.length === 0 && b.length === 0) {
    return [];
  }
  if (a.length === 0) {
    return [{ baseStart: prefix, baseEnd: prefix, replacement: b }];
  }
  if (b.length === 0) {
    return [{ baseStart: prefix, baseEnd: prefix + a.length, replacement: [] }];
  }

  const ops = myersDiff(a, b);
  const hunks: EditHunk[] = [];

  let i = 0;
  while (i < ops.length) {
    if (ops[i].type === 'equal') {
      i++;
      continue;
    }
    const baseStart = prefix + ops[i].aIndex;
    let baseEnd = baseStart;
    const replacement: string[] = [];

    while (i < ops.length && ops[i].type !== 'equal') {
      const op = ops[i];
      if (op.type === 'delete') {
        baseEnd = prefix + op.aIndex + 1;
      } else if (op.type === 'insert') {
        replacement.push(b[op.bIndex]);
      }
      i++;
    }

    hunks.push({ baseStart, baseEnd, replacement });
  }

  return hunks;
}

interface DiffOp {
  type: 'equal' | 'delete' | 'insert';
  aIndex: number;
  bIndex: number;
}

/**
 * Myers O((N+M)D) shortest edit script for line arrays.
 */
function myersDiff(a: string[], b: string[]): DiffOp[] {
  const n = a.length;
  const m = b.length;
  const max = n + m;
  const offset = max;
  const v = new Int32Array(2 * max + 1);
  const trace: Int32Array[] = [];

  let finalD = max;
  outer: for (let d = 0; d <= max; d++) {
    trace.push(v.slice());
    for (let k = -d; k <= d; k += 2) {
      let x: number;
      if (k === -d || (k !== d && v[offset + k - 1] < v[offset + k + 1])) {
        x = v[offset + k + 1];
      } else {
        x = v[offset + k - 1] + 1;
      }
      let y = x - k;
      while (x < n && y < m && a[x] === b[y]) {
        x++;
        y++;
      }
      v[offset + k] = x;
      if (x >= n && y >= m) {
        finalD = d;
        break outer;
      }
    }
  }

  // Backtrack to construct edit operations
  const ops: DiffOp[] = [];
  let x = n;
  let y = m;

  for (let d = finalD; d > 0; d--) {
    const prevV = trace[d];
    const k = x - y;
    let prevK: number;
    if (k === -d || (k !== d && prevV[offset + k - 1] < prevV[offset + k + 1])) {
      prevK = k + 1;
    } else {
      prevK = k - 1;
    }

    const prevX = prevV[offset + prevK];
    const prevY = prevX - prevK;

    while (x > prevX && y > prevY) {
      x--;
      y--;
      ops.push({ type: 'equal', aIndex: x, bIndex: y });
    }

    if (x === prevX) {
      y--;
      ops.push({ type: 'insert', aIndex: x, bIndex: y });
    } else {
      x--;
      ops.push({ type: 'delete', aIndex: x, bIndex: y });
    }
  }

  while (x > 0 && y > 0) {
    x--;
    y--;
    ops.push({ type: 'equal', aIndex: x, bIndex: y });
  }

  ops.reverse();
  return ops;
}

function linesEqual(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function hunksOverlap(a: EditHunk, b: EditHunk): boolean {
  // Pure insertions at the exact same base offset overlap
  if (a.baseStart === a.baseEnd && b.baseStart === b.baseEnd) {
    return a.baseStart === b.baseStart;
  }
  // Pure insertion strictly inside a replacement range overlaps
  if (a.baseStart === a.baseEnd) {
    return a.baseStart > b.baseStart && a.baseStart < b.baseEnd;
  }
  if (b.baseStart === b.baseEnd) {
    return b.baseStart > a.baseStart && b.baseStart < a.baseEnd;
  }
  // Standard half-open interval intersection [start, end)
  return a.baseStart < b.baseEnd && b.baseStart < a.baseEnd;
}

/**
 * Reconstructs the side's version of base range [regionStart, regionEnd)
 * by applying all hunks from that side falling within the range.
 */
function applyHunksToRegion(
  baseLines: string[],
  regionStart: number,
  regionEnd: number,
  hunks: EditHunk[],
): string[] {
  const out: string[] = [];
  let cursor = regionStart;
  for (const h of hunks) {
    while (cursor < h.baseStart) {
      out.push(baseLines[cursor++]);
    }
    for (const line of h.replacement) {
      out.push(line);
    }
    cursor = h.baseEnd;
  }
  while (cursor < regionEnd) {
    out.push(baseLines[cursor++]);
  }
  return out;
}

function ensureEndsWithNewline(lines: string[]): string {
  const joined = lines.join('');
  if (joined.length === 0 || joined.endsWith('\n')) {
    return joined;
  }
  return `${joined}\n`;
}

/**
 * Performs a 3-way text merge against a common `base` ancestor.
 */
export function threeWayMerge(
  base: string,
  local: string,
  remote: string,
  options: MergeOptions = {},
): MergeResult {
  if (local === remote) {
    return { merged: local, hasConflict: false, conflictCount: 0 };
  }
  if (local === base) {
    return { merged: remote, hasConflict: false, conflictCount: 0 };
  }
  if (remote === base) {
    return { merged: local, hasConflict: false, conflictCount: 0 };
  }

  const localLabel = options.localLabel ?? 'LOCAL';
  const remoteLabel = options.remoteLabel ?? 'REMOTE';

  const baseLines = splitLinesPreserveEndings(base);
  const localLines = splitLinesPreserveEndings(local);
  const remoteLines = splitLinesPreserveEndings(remote);

  const localHunks = computeEditHunks(baseLines, localLines);
  const remoteHunks = computeEditHunks(baseLines, remoteLines);

  const output: string[] = [];
  let baseCursor = 0;
  let li = 0;
  let ri = 0;
  let conflictCount = 0;

  while (li < localHunks.length || ri < remoteHunks.length) {
    const lh = li < localHunks.length ? localHunks[li] : undefined;
    const rh = ri < remoteHunks.length ? remoteHunks[ri] : undefined;

    if (lh && (!rh || (lh.baseEnd <= rh.baseStart && !hunksOverlap(lh, rh)))) {
      // Non-overlapping local-only hunk
      while (baseCursor < lh.baseStart) {
        output.push(baseLines[baseCursor++]);
      }
      for (const line of lh.replacement) {
        output.push(line);
      }
      baseCursor = lh.baseEnd;
      li++;
      continue;
    }

    if (rh && (!lh || (rh.baseEnd <= lh.baseStart && !hunksOverlap(lh, rh)))) {
      // Non-overlapping remote-only hunk
      while (baseCursor < rh.baseStart) {
        output.push(baseLines[baseCursor++]);
      }
      for (const line of rh.replacement) {
        output.push(line);
      }
      baseCursor = rh.baseEnd;
      ri++;
      continue;
    }

    // Overlapping cluster: collect all transitively overlapping local & remote hunks
    const clusterLocal: EditHunk[] = [];
    const clusterRemote: EditHunk[] = [];
    let regionStart = Math.min(lh!.baseStart, rh!.baseStart);
    let regionEnd = Math.max(lh!.baseEnd, rh!.baseEnd);

    clusterLocal.push(lh!);
    clusterRemote.push(rh!);
    li++;
    ri++;

    let expanded = true;
    while (expanded) {
      expanded = false;
      while (li < localHunks.length) {
        const nextL = localHunks[li];
        const overlapsRegion =
          nextL.baseStart < regionEnd ||
          (nextL.baseStart === regionEnd && nextL.baseStart === nextL.baseEnd && regionStart === regionEnd);
        if (overlapsRegion) {
          clusterLocal.push(nextL);
          regionStart = Math.min(regionStart, nextL.baseStart);
          regionEnd = Math.max(regionEnd, nextL.baseEnd);
          li++;
          expanded = true;
        } else {
          break;
        }
      }
      while (ri < remoteHunks.length) {
        const nextR = remoteHunks[ri];
        const overlapsRegion =
          nextR.baseStart < regionEnd ||
          (nextR.baseStart === regionEnd && nextR.baseStart === nextR.baseEnd && regionStart === regionEnd);
        if (overlapsRegion) {
          clusterRemote.push(nextR);
          regionStart = Math.min(regionStart, nextR.baseStart);
          regionEnd = Math.max(regionEnd, nextR.baseEnd);
          ri++;
          expanded = true;
        } else {
          break;
        }
      }
    }

    // Flush unchanged base lines before this cluster
    while (baseCursor < regionStart) {
      output.push(baseLines[baseCursor++]);
    }

    const localRegion = applyHunksToRegion(baseLines, regionStart, regionEnd, clusterLocal);
    const remoteRegion = applyHunksToRegion(baseLines, regionStart, regionEnd, clusterRemote);

    if (linesEqual(localRegion, remoteRegion)) {
      // Convergent identical edits — clean merge without conflict
      for (const line of localRegion) {
        output.push(line);
      }
    } else {
      // True conflict — preserve both sides without losing any content
      conflictCount++;
      if (output.length > 0 && !output[output.length - 1].endsWith('\n')) {
        output.push('\n');
      }
      output.push(`<<<<<<< ${localLabel}\n`);
      if (localRegion.length > 0) {
        output.push(ensureEndsWithNewline(localRegion));
      }
      output.push('=======\n');
      if (remoteRegion.length > 0) {
        output.push(ensureEndsWithNewline(remoteRegion));
      }
      output.push(`>>>>>>> ${remoteLabel}\n`);
    }

    baseCursor = regionEnd;
  }

  // Flush remaining base lines
  while (baseCursor < baseLines.length) {
    output.push(baseLines[baseCursor++]);
  }

  return {
    merged: output.join(''),
    hasConflict: conflictCount > 0,
    conflictCount,
  };
}
