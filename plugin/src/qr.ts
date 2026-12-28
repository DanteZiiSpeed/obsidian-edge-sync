/**
 * Zero-dependency pure TypeScript QR Code (Model 2, Byte Mode, EC Level L) -> SVG renderer.
 * Supports Versions 1–16 (up to 586 UTF-8 bytes) with full Reed-Solomon error correction
 * and 8-mask penalty selection so any real iOS/Android camera or QR scanner can scan it reliably.
 */

// GF(256) with primitive polynomial x^8 + x^4 + x^3 + x^2 + 1 (0x11d)
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);

(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsEncode(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = rsGeneratorPoly(ecCount);
  const rem = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ rem[0];
    for (let j = 0; j < ecCount - 1; j++) {
      rem[j] = rem[j + 1] ^ gfMul(gen[j + 1], factor);
    }
    rem[ecCount - 1] = gfMul(gen[ecCount], factor);
  }
  return rem;
}

interface VersionSpec {
  version: number;
  totalCodewords: number;
  ecPerBlock: number;
  blocksGroup1: number;
  dataPerBlock1: number;
  blocksGroup2: number;
  dataPerBlock2: number;
  alignment: number[];
}

// ISO/IEC 18004 Table 9 for EC Level L, Versions 1..16
const VERSION_SPECS_L: VersionSpec[] = [
  { version: 1, totalCodewords: 26, ecPerBlock: 7, blocksGroup1: 1, dataPerBlock1: 19, blocksGroup2: 0, dataPerBlock2: 0, alignment: [] },
  { version: 2, totalCodewords: 44, ecPerBlock: 10, blocksGroup1: 1, dataPerBlock1: 34, blocksGroup2: 0, dataPerBlock2: 0, alignment: [6, 18] },
  { version: 3, totalCodewords: 70, ecPerBlock: 15, blocksGroup1: 1, dataPerBlock1: 55, blocksGroup2: 0, dataPerBlock2: 0, alignment: [6, 22] },
  { version: 4, totalCodewords: 100, ecPerBlock: 20, blocksGroup1: 1, dataPerBlock1: 80, blocksGroup2: 0, dataPerBlock2: 0, alignment: [6, 26] },
  { version: 5, totalCodewords: 134, ecPerBlock: 26, blocksGroup1: 1, dataPerBlock1: 108, blocksGroup2: 0, dataPerBlock2: 0, alignment: [6, 30] },
  { version: 6, totalCodewords: 172, ecPerBlock: 18, blocksGroup1: 2, dataPerBlock1: 68, blocksGroup2: 0, dataPerBlock2: 0, alignment: [6, 34] },
  { version: 7, totalCodewords: 196, ecPerBlock: 20, blocksGroup1: 2, dataPerBlock1: 78, blocksGroup2: 0, dataPerBlock2: 0, alignment: [6, 22, 38] },
  { version: 8, totalCodewords: 242, ecPerBlock: 24, blocksGroup1: 2, dataPerBlock1: 97, blocksGroup2: 0, dataPerBlock2: 0, alignment: [6, 24, 42] },
  { version: 9, totalCodewords: 292, ecPerBlock: 30, blocksGroup1: 2, dataPerBlock1: 116, blocksGroup2: 0, dataPerBlock2: 0, alignment: [6, 26, 46] },
  { version: 10, totalCodewords: 346, ecPerBlock: 18, blocksGroup1: 2, dataPerBlock1: 68, blocksGroup2: 2, dataPerBlock2: 69, alignment: [6, 28, 50] },
  { version: 11, totalCodewords: 404, ecPerBlock: 20, blocksGroup1: 4, dataPerBlock1: 81, blocksGroup2: 0, dataPerBlock2: 0, alignment: [6, 30, 54] },
  { version: 12, totalCodewords: 466, ecPerBlock: 24, blocksGroup1: 2, dataPerBlock1: 92, blocksGroup2: 2, dataPerBlock2: 93, alignment: [6, 32, 58] },
  { version: 13, totalCodewords: 532, ecPerBlock: 26, blocksGroup1: 4, dataPerBlock1: 107, blocksGroup2: 0, dataPerBlock2: 0, alignment: [6, 34, 62] },
  { version: 14, totalCodewords: 581, ecPerBlock: 30, blocksGroup1: 3, dataPerBlock1: 115, blocksGroup2: 1, dataPerBlock2: 116, alignment: [6, 26, 46, 66] },
  { version: 15, totalCodewords: 655, ecPerBlock: 22, blocksGroup1: 5, dataPerBlock1: 87, blocksGroup2: 1, dataPerBlock2: 88, alignment: [6, 26, 48, 70] },
  { version: 16, totalCodewords: 733, ecPerBlock: 24, blocksGroup1: 5, dataPerBlock1: 98, blocksGroup2: 1, dataPerBlock2: 99, alignment: [6, 26, 50, 74] },
];

// BCH(15, 5) format strings for EC Level L (01) and masks 0..7, XORed with 0x5412
const FORMAT_INFO_L = [
  0x77c4, 0x72f3, 0x7daa, 0x789d, 0x662f, 0x6318, 0x6c41, 0x6976,
];

// BCH(18, 6) version info for versions 7..16
const VERSION_INFO: Record<number, number> = {
  7: 0x07c94,
  8: 0x085bc,
  9: 0x09a99,
  10: 0x0a4d3,
  11: 0x0bbf6,
  12: 0x0c762,
  13: 0x0d847,
  14: 0x0e60d,
  15: 0x0f928,
  16: 0x10b78,
};

function totalDataCodewords(spec: VersionSpec): number {
  return spec.blocksGroup1 * spec.dataPerBlock1 + spec.blocksGroup2 * spec.dataPerBlock2;
}

function selectVersion(byteLen: number): VersionSpec {
  for (const spec of VERSION_SPECS_L) {
    const countBits = spec.version <= 9 ? 8 : 16;
    const capacityBits = totalDataCodewords(spec) * 8;
    const neededBits = 4 + countBits + byteLen * 8;
    if (neededBits <= capacityBits) {
      return spec;
    }
  }
  throw new Error(`QR payload too large (${byteLen} bytes, max 586 bytes)`);
}

function encodeDataCodewords(bytes: Uint8Array, spec: VersionSpec): Uint8Array {
  const dataCap = totalDataCodewords(spec);
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) {
      bits.push((val >>> i) & 1);
    }
  };

  // Mode indicator: Byte mode (0100)
  pushBits(0b0100, 4);
  // Character count indicator
  pushBits(bytes.length, spec.version <= 9 ? 8 : 16);
  // Payload bytes
  for (const b of bytes) {
    pushBits(b, 8);
  }
  // Terminator (up to 4 zero bits)
  const capBits = dataCap * 8;
  const termLen = Math.min(4, capBits - bits.length);
  pushBits(0, termLen);
  // Pad to byte boundary
  while (bits.length % 8 !== 0) bits.push(0);

  const out = new Uint8Array(dataCap);
  let idx = 0;
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
    out[idx++] = byte;
  }
  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (idx < dataCap) {
    out[idx++] = padBytes[padIdx++ & 1];
  }
  return out;
}

function interleaveBlocks(data: Uint8Array, spec: VersionSpec): Uint8Array {
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  let offset = 0;

  for (let i = 0; i < spec.blocksGroup1; i++) {
    const slice = data.subarray(offset, offset + spec.dataPerBlock1);
    offset += spec.dataPerBlock1;
    dataBlocks.push(slice);
    ecBlocks.push(rsEncode(slice, spec.ecPerBlock));
  }
  for (let i = 0; i < spec.blocksGroup2; i++) {
    const slice = data.subarray(offset, offset + spec.dataPerBlock2);
    offset += spec.dataPerBlock2;
    dataBlocks.push(slice);
    ecBlocks.push(rsEncode(slice, spec.ecPerBlock));
  }

  const result = new Uint8Array(spec.totalCodewords);
  let outIdx = 0;
  const maxDataLen = Math.max(spec.dataPerBlock1, spec.dataPerBlock2);
  for (let col = 0; col < maxDataLen; col++) {
    for (const blk of dataBlocks) {
      if (col < blk.length) result[outIdx++] = blk[col];
    }
  }
  for (let col = 0; col < spec.ecPerBlock; col++) {
    for (const ec of ecBlocks) {
      result[outIdx++] = ec[col];
    }
  }
  return result;
}

export interface QrMatrix {
  size: number;
  version: number;
  modules: Uint8Array; // 1 = dark, 0 = light, row-major
}

function createBaseMatrix(spec: VersionSpec): { size: number; modules: Uint8Array; reserved: Uint8Array } {
  const size = spec.version * 4 + 17;
  const modules = new Uint8Array(size * size);
  const reserved = new Uint8Array(size * size);

  const setFixed = (r: number, c: number, dark: boolean) => {
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    modules[r * size + c] = dark ? 1 : 0;
    reserved[r * size + c] = 1;
  };

  // Finder patterns + separators
  const drawFinder = (top: number, left: number) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const rr = top + r;
        const cc = left + c;
        if (rr < 0 || cc < 0 || rr >= size || cc >= size) continue;
        const inOuter = r >= 0 && r <= 6 && c >= 0 && c <= 6;
        const isBorder = r === 0 || r === 6 || c === 0 || c === 6;
        const isCenter = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        setFixed(rr, cc, inOuter && (isBorder || isCenter));
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    const dark = i % 2 === 0;
    setFixed(6, i, dark);
    setFixed(i, 6, dark);
  }

  // Alignment patterns
  const centers = spec.alignment;
  for (let i = 0; i < centers.length; i++) {
    for (let j = 0; j < centers.length; j++) {
      const cr = centers[i];
      const cc = centers[j];
      // Skip corners overlapping finder patterns
      if (
        (cr <= 8 && cc <= 8) ||
        (cr <= 8 && cc >= size - 9) ||
        (cr >= size - 9 && cc <= 8)
      ) {
        continue;
      }
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc));
          setFixed(cr + dr, cc + dc, dist === 0 || dist === 2);
        }
      }
    }
  }

  // Dark module
  setFixed(size - 8, 8, true);

  // Reserve format info strips
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      reserved[8 * size + i] = 1;
      reserved[i * size + 8] = 1;
    }
  }
  for (let i = size - 8; i < size; i++) {
    reserved[8 * size + i] = 1;
    reserved[i * size + 8] = 1;
  }

  // Version info for versions >= 7
  if (spec.version >= 7) {
    const info = VERSION_INFO[spec.version];
    for (let i = 0; i < 18; i++) {
      const bit = ((info >>> i) & 1) === 1;
      const a = Math.floor(i / 3);
      const b = size - 11 + (i % 3);
      setFixed(a, b, bit);
      setFixed(b, a, bit);
    }
  }

  return { size, modules, reserved };
}

function applyFormatInfo(modules: Uint8Array, size: number, mask: number): void {
  const fmt = FORMAT_INFO_L[mask];
  const bit = (idx: number) => (fmt >>> idx) & 1;

  // Around top-left finder
  const coords1: [number, number][] = [
    [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
    [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
  ];
  for (let i = 0; i < 15; i++) {
    const [r, c] = coords1[i];
    modules[r * size + c] = bit(14 - i);
  }

  // Split across bottom-left and top-right finders
  for (let i = 0; i < 7; i++) {
    modules[(size - 1 - i) * size + 8] = bit(14 - i);
  }
  for (let i = 0; i < 8; i++) {
    modules[8 * size + (size - 8 + i)] = bit(7 - i);
  }
}

function maskPredicate(mask: number, r: number, c: number): boolean {
  switch (mask) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    default: return false;
  }
}

function computePenalty(modules: Uint8Array, size: number): number {
  let penalty = 0;
  // Rule 1: adjacent modules in row/col
  for (let r = 0; r < size; r++) {
    let runColor = modules[r * size];
    let runLen = 1;
    for (let c = 1; c < size; c++) {
      const v = modules[r * size + c];
      if (v === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = v;
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }
  for (let c = 0; c < size; c++) {
    let runColor = modules[c];
    let runLen = 1;
    for (let r = 1; r < size; r++) {
      const v = modules[r * size + c];
      if (v === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = v;
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }
  // Rule 2: 2x2 blocks
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const v = modules[r * size + c];
      if (
        v === modules[r * size + c + 1] &&
        v === modules[(r + 1) * size + c] &&
        v === modules[(r + 1) * size + c + 1]
      ) {
        penalty += 3;
      }
    }
  }
  // Rule 4: dark ratio balance
  let darkCount = 0;
  for (let i = 0; i < modules.length; i++) darkCount += modules[i];
  const percent = (darkCount * 100) / modules.length;
  const k = Math.floor(Math.abs(percent - 50) / 5);
  penalty += k * 10;
  return penalty;
}

export function generateQrMatrix(text: string): QrMatrix {
  const bytes = new TextEncoder().encode(text);
  const spec = selectVersion(bytes.length);
  const data = encodeDataCodewords(bytes, spec);
  const codewords = interleaveBlocks(data, spec);
  const { size, modules: base, reserved } = createBaseMatrix(spec);

  // Place data bits in upward/downward 2-column zigzag
  const unmasked = new Uint8Array(base);
  let bitIndex = 0;
  const totalBits = codewords.length * 8;
  let upward = true;

  for (let col = size - 1; col >= 1; col -= 2) {
    if (col === 6) col--; // Skip vertical timing strip
    for (let step = 0; step < size; step++) {
      const row = upward ? size - 1 - step : step;
      for (let dc = 0; dc < 2; dc++) {
        const c = col - dc;
        if (reserved[row * size + c]) continue;
        let bit = 0;
        if (bitIndex < totalBits) {
          const byteIdx = bitIndex >>> 3;
          const bitOffset = 7 - (bitIndex & 7);
          bit = (codewords[byteIdx] >>> bitOffset) & 1;
          bitIndex++;
        }
        unmasked[row * size + c] = bit;
      }
    }
    upward = !upward;
  }

  let bestMask = 0;
  let bestPenalty = Number.POSITIVE_INFINITY;
  let bestModules = unmasked;

  for (let mask = 0; mask < 8; mask++) {
    const candidate = new Uint8Array(unmasked);
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const idx = r * size + c;
        if (!reserved[idx] && maskPredicate(mask, r, c)) {
          candidate[idx] ^= 1;
        }
      }
    }
    applyFormatInfo(candidate, size, mask);
    const score = computePenalty(candidate, size);
    if (score < bestPenalty) {
      bestPenalty = score;
      bestMask = mask;
      bestModules = candidate;
    }
  }

  void bestMask;
  return { size, version: spec.version, modules: bestModules };
}

export function buildQrPathData(text: string, quietZone = 4): { total: number; pathData: string } {
  const { size, modules } = generateQrMatrix(text);
  const total = size + quietZone * 2;
  const paths: string[] = [];

  for (let r = 0; r < size; r++) {
    let c = 0;
    while (c < size) {
      if (modules[r * size + c] === 1) {
        const start = c;
        while (c < size && modules[r * size + c] === 1) c++;
        const len = c - start;
        paths.push(`M${start + quietZone},${r + quietZone}h${len}v1h-${len}z`);
      } else {
        c++;
      }
    }
  }

  return { total, pathData: paths.join("") };
}

/**
 * Creates a safe native SVG DOM element for the QR code using createElementNS (zero innerHTML).
 */
export function renderQrSvgElement(
  text: string,
  quietZone = 4,
  ariaLabel = "QR Code",
  doc: Document = document
): SVGSVGElement {
  const SVG_NS = "http://www.w3.org/2000/svg";
  const { total, pathData } = buildQrPathData(text, quietZone);

  const svg = doc.createElementNS(SVG_NS, "svg");
  svg.setAttribute("xmlns", SVG_NS);
  svg.setAttribute("viewBox", `0 0 ${total} ${total}`);
  svg.setAttribute("shape-rendering", "crispEdges");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", ariaLabel);

  const bg = doc.createElementNS(SVG_NS, "rect");
  bg.setAttribute("width", String(total));
  bg.setAttribute("height", String(total));
  bg.setAttribute("fill", "#ffffff");
  svg.appendChild(bg);

  const path = doc.createElementNS(SVG_NS, "path");
  path.setAttribute("d", pathData);
  path.setAttribute("fill", "#111111");
  svg.appendChild(path);

  return svg;
}

export function renderQrSvg(text: string, quietZone = 4): string {
  const { total, pathData } = buildQrPathData(text, quietZone);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" ` +
    `shape-rendering="crispEdges" role="img" aria-label="QR Code">` +
    `<rect width="${total}" height="${total}" fill="#ffffff"/>` +
    `<path d="${pathData}" fill="#111111"/>` +
    `</svg>`
  );
}
