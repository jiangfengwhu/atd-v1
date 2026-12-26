import type { PublicUserProfile } from '@/lib/apiTypes';
import { buildUserHref } from '@/lib/routes';

export type ProfileQrCardTheme = 'light' | 'dark' | 'gradient';

export interface QrMatrix {
  version: number;
  size: number;
  quietZone: number;
  modules: boolean[][];
}

export interface ProfileQrCardThemeConfig {
  id: ProfileQrCardTheme;
  label: string;
  cardBgStart: string;
  cardBgEnd: string;
  cardBorder: string;
  titleColor: string;
  subtitleColor: string;
  bioColor: string;
  badgeBg: string;
  badgeText: string;
  noticeBg: string;
  noticeText: string;
  qrBoxBg: string;
  qrBoxBorder: string;
  qrForeground: string;
  qrBackground: string;
  footerColor: string;
  urlColor: string;
}

export const PROFILE_QR_CARD_THEMES: Record<
  ProfileQrCardTheme,
  ProfileQrCardThemeConfig
> = {
  light: {
    id: 'light',
    label: '简约浅色',
    cardBgStart: '#ffffff',
    cardBgEnd: '#f8fafc',
    cardBorder: '#e2e8f0',
    titleColor: '#0f172a',
    subtitleColor: '#64748b',
    bioColor: '#334155',
    badgeBg: '#e0f2fe',
    badgeText: '#0369a1',
    noticeBg: '#f1f5f9',
    noticeText: '#475569',
    qrBoxBg: '#ffffff',
    qrBoxBorder: '#e2e8f0',
    qrForeground: '#0f172a',
    qrBackground: '#ffffff',
    footerColor: '#64748b',
    urlColor: '#475569',
  },
  dark: {
    id: 'dark',
    label: '深色',
    cardBgStart: '#0f172a',
    cardBgEnd: '#1e293b',
    cardBorder: '#334155',
    titleColor: '#f8fafc',
    subtitleColor: '#94a3b8',
    bioColor: '#cbd5e1',
    badgeBg: '#1e3a5f',
    badgeText: '#7dd3fc',
    noticeBg: 'rgba(148, 163, 184, 0.16)',
    noticeText: '#cbd5e1',
    qrBoxBg: '#ffffff',
    qrBoxBorder: '#334155',
    qrForeground: '#0f172a',
    qrBackground: '#ffffff',
    footerColor: '#94a3b8',
    urlColor: '#cbd5e1',
  },
  gradient: {
    id: 'gradient',
    label: '主题渐变',
    cardBgStart: '#0284c7',
    cardBgEnd: '#4f46e5',
    cardBorder: 'rgba(255, 255, 255, 0.28)',
    titleColor: '#ffffff',
    subtitleColor: 'rgba(241, 245, 249, 0.86)',
    bioColor: 'rgba(248, 250, 252, 0.94)',
    badgeBg: 'rgba(255, 255, 255, 0.2)',
    badgeText: '#ffffff',
    noticeBg: 'rgba(15, 23, 42, 0.24)',
    noticeText: '#f8fafc',
    qrBoxBg: '#ffffff',
    qrBoxBorder: 'rgba(255, 255, 255, 0.35)',
    qrForeground: '#0f172a',
    qrBackground: '#ffffff',
    footerColor: 'rgba(241, 245, 249, 0.88)',
    urlColor: 'rgba(255, 255, 255, 0.92)',
  },
};

const AVATAR_GRADIENT_HEX_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ['#334155', '#0f172a'],
  ['#2563eb', '#0ea5e9'],
  ['#059669', '#14b8a6'],
  ['#0891b2', '#2563eb'],
  ['#f59e0b', '#f97316'],
  ['#0d9488', '#10b981'],
];

export function getAvatarGradientHexPair(
  seed: string,
): readonly [string, string] {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_GRADIENT_HEX_PAIRS[hash % AVATAR_GRADIENT_HEX_PAIRS.length];
}

export function buildProfileShareUrl(userId: string, origin?: string): string {
  const path = buildUserHref(userId);
  const resolvedOrigin =
    origin !== undefined
      ? origin
      : typeof window !== 'undefined'
        ? window.location.origin
        : '';
  const trimmedOrigin = resolvedOrigin.trim().replace(/\/+$/, '');
  if (!trimmedOrigin) {
    return path;
  }
  return `${trimmedOrigin}${path}`;
}

export function formatProfileHandleLabel(
  profile: Pick<PublicUserProfile, 'id' | 'handle'>,
): string {
  const rawHandle = profile.handle?.trim();
  if (rawHandle) {
    return rawHandle.startsWith('@') ? rawHandle : `@${rawHandle}`;
  }
  return `ID: ${profile.id}`;
}

export function truncateProfileCardBio(
  bio: string | undefined,
  maxLength = 72,
): string {
  const normalized = (bio ?? '').replace(/\s+/g, ' ').trim();
  if (!normalized) return '';
  const chars = Array.from(normalized);
  if (chars.length <= maxLength) {
    return normalized;
  }
  return `${chars.slice(0, Math.max(1, maxLength - 1)).join('')}…`;
}

export function buildProfileCardFilename(
  profile: Pick<PublicUserProfile, 'id' | 'handle' | 'nickname'>,
): string {
  const candidates = [profile.handle, profile.nickname, profile.id];
  for (const candidate of candidates) {
    const slug = (candidate ?? '')
      .trim()
      .replace(/^@+/, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 32);
    if (slug) {
      return `profile-qr-${slug}.png`;
    }
  }
  return 'profile-qr-card.png';
}

// ISO/IEC 18004 ECC Level M parameters for Versions 1..10
interface QrVersionSpec {
  version: number;
  dataCodewords: number;
  ecCodewordsPerBlock: number;
  numBlocks: number;
  alignmentCenters: readonly number[];
  remainderBits: number;
}

const QR_M_VERSION_SPECS: readonly QrVersionSpec[] = [
  {
    version: 1,
    dataCodewords: 16,
    ecCodewordsPerBlock: 10,
    numBlocks: 1,
    alignmentCenters: [],
    remainderBits: 0,
  },
  {
    version: 2,
    dataCodewords: 28,
    ecCodewordsPerBlock: 16,
    numBlocks: 1,
    alignmentCenters: [6, 18],
    remainderBits: 7,
  },
  {
    version: 3,
    dataCodewords: 44,
    ecCodewordsPerBlock: 26,
    numBlocks: 1,
    alignmentCenters: [6, 22],
    remainderBits: 7,
  },
  {
    version: 4,
    dataCodewords: 64,
    ecCodewordsPerBlock: 18,
    numBlocks: 2,
    alignmentCenters: [6, 26],
    remainderBits: 7,
  },
  {
    version: 5,
    dataCodewords: 86,
    ecCodewordsPerBlock: 24,
    numBlocks: 2,
    alignmentCenters: [6, 30],
    remainderBits: 7,
  },
  {
    version: 6,
    dataCodewords: 108,
    ecCodewordsPerBlock: 16,
    numBlocks: 4,
    alignmentCenters: [6, 34],
    remainderBits: 7,
  },
  {
    version: 7,
    dataCodewords: 124,
    ecCodewordsPerBlock: 18,
    numBlocks: 4,
    alignmentCenters: [6, 22, 38],
    remainderBits: 0,
  },
  {
    version: 8,
    dataCodewords: 154,
    ecCodewordsPerBlock: 22,
    numBlocks: 4,
    alignmentCenters: [6, 24, 42],
    remainderBits: 0,
  },
  {
    version: 9,
    dataCodewords: 182,
    ecCodewordsPerBlock: 22,
    numBlocks: 5,
    alignmentCenters: [6, 26, 46],
    remainderBits: 0,
  },
  {
    version: 10,
    dataCodewords: 216,
    ecCodewordsPerBlock: 26,
    numBlocks: 5,
    alignmentCenters: [6, 28, 50],
    remainderBits: 0,
  },
];

const QR_QUIET_ZONE = 4;

function gfMultiply(x: number, y: number): number {
  let result = 0;
  let a = x;
  let b = y;
  for (let i = 0; i < 8; i++) {
    if ((b & 1) !== 0) {
      result ^= a;
    }
    const carry = (a & 0x80) !== 0;
    a = (a << 1) & 0xff;
    if (carry) {
      a ^= 0x1d; // x^8 + x^4 + x^3 + x^2 + 1 (0x11d)
    }
    b >>>= 1;
  }
  return result;
}

function buildReedSolomonDivisor(degree: number): Uint8Array {
  const result = new Uint8Array(degree);
  result[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) {
      result[j] = gfMultiply(result[j], root);
      if (j + 1 < degree) {
        result[j] ^= result[j + 1];
      }
    }
    root = gfMultiply(root, 0x02);
  }
  return result;
}

function computeReedSolomonRemainder(
  data: Uint8Array,
  divisor: Uint8Array,
): Uint8Array {
  const remainder = new Uint8Array(divisor.length);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ remainder[0];
    remainder.copyWithin(0, 1);
    remainder[remainder.length - 1] = 0;
    for (let j = 0; j < divisor.length; j++) {
      remainder[j] ^= gfMultiply(divisor[j], factor);
    }
  }
  return remainder;
}

function appendBits(target: number[], value: number, bitLength: number): void {
  for (let i = bitLength - 1; i >= 0; i--) {
    target.push((value >>> i) & 1);
  }
}

function selectVersionSpec(byteLength: number): QrVersionSpec {
  for (const spec of QR_M_VERSION_SPECS) {
    const countBits = spec.version <= 9 ? 8 : 16;
    const totalBitsNeeded = 4 + countBits + byteLength * 8;
    if (totalBitsNeeded <= spec.dataCodewords * 8) {
      return spec;
    }
  }
  throw new Error('二维码内容过长，超出当前支持容量');
}

function encodeCodewords(bytes: Uint8Array, spec: QrVersionSpec): number[] {
  const bits: number[] = [];
  // Byte mode indicator (0100)
  appendBits(bits, 0b0100, 4);
  const countBits = spec.version <= 9 ? 8 : 16;
  appendBits(bits, bytes.length, countBits);
  for (let i = 0; i < bytes.length; i++) {
    appendBits(bits, bytes[i], 8);
  }

  const dataCapacityBits = spec.dataCodewords * 8;
  const terminatorLength = Math.min(4, dataCapacityBits - bits.length);
  appendBits(bits, 0, terminatorLength);

  while (bits.length % 8 !== 0) {
    bits.push(0);
  }

  const dataCodewords = new Uint8Array(spec.dataCodewords);
  let byteIdx = 0;
  for (let i = 0; i < bits.length; i += 8) {
    let val = 0;
    for (let b = 0; b < 8; b++) {
      val = (val << 1) | bits[i + b];
    }
    dataCodewords[byteIdx++] = val;
  }

  let padToggle = true;
  while (byteIdx < spec.dataCodewords) {
    dataCodewords[byteIdx++] = padToggle ? 0xec : 0x11;
    padToggle = !padToggle;
  }

  // Split into RS blocks (ISO/IEC 18004: short blocks first, then long blocks)
  const numShortBlocks = spec.numBlocks - (spec.dataCodewords % spec.numBlocks);
  const shortBlockDataLen = Math.floor(spec.dataCodewords / spec.numBlocks);
  const divisor = buildReedSolomonDivisor(spec.ecCodewordsPerBlock);

  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  let offset = 0;
  for (let blockIdx = 0; blockIdx < spec.numBlocks; blockIdx++) {
    const blockLen =
      blockIdx < numShortBlocks ? shortBlockDataLen : shortBlockDataLen + 1;
    const blockData = dataCodewords.slice(offset, offset + blockLen);
    offset += blockLen;
    dataBlocks.push(blockData);
    ecBlocks.push(computeReedSolomonRemainder(blockData, divisor));
  }

  const maxDataBlockLen =
    shortBlockDataLen + (numShortBlocks < spec.numBlocks ? 1 : 0);
  const interleavedBytes: number[] = [];
  for (let i = 0; i < maxDataBlockLen; i++) {
    for (let b = 0; b < dataBlocks.length; b++) {
      if (i < dataBlocks[b].length) {
        interleavedBytes.push(dataBlocks[b][i]);
      }
    }
  }
  for (let i = 0; i < spec.ecCodewordsPerBlock; i++) {
    for (let b = 0; b < ecBlocks.length; b++) {
      interleavedBytes.push(ecBlocks[b][i]);
    }
  }

  const finalBits: number[] = [];
  for (const cw of interleavedBytes) {
    appendBits(finalBits, cw, 8);
  }
  for (let i = 0; i < spec.remainderBits; i++) {
    finalBits.push(0);
  }
  return finalBits;
}

function createEmptyGrid(size: number): boolean[][] {
  return Array.from({ length: size }, () => Array<boolean>(size).fill(false));
}

function drawFinderPattern(
  modules: boolean[][],
  isFunction: boolean[][],
  centerRow: number,
  centerCol: number,
): void {
  const size = modules.length;
  for (let dr = -4; dr <= 4; dr++) {
    for (let dc = -4; dc <= 4; dc++) {
      const r = centerRow + dr;
      const c = centerCol + dc;
      if (r < 0 || r >= size || c < 0 || c >= size) continue;
      const dist = Math.max(Math.abs(dr), Math.abs(dc));
      modules[r][c] = dist !== 2 && dist !== 4;
      isFunction[r][c] = true;
    }
  }
}

function drawAlignmentPattern(
  modules: boolean[][],
  isFunction: boolean[][],
  centerRow: number,
  centerCol: number,
): void {
  for (let dr = -2; dr <= 2; dr++) {
    for (let dc = -2; dc <= 2; dc++) {
      const dist = Math.max(Math.abs(dr), Math.abs(dc));
      modules[centerRow + dr][centerCol + dc] = dist !== 1;
      isFunction[centerRow + dr][centerCol + dc] = true;
    }
  }
}

function drawFormatBits(
  modules: boolean[][],
  isFunction: boolean[][],
  mask: number,
): void {
  const size = modules.length;
  // ECC Level M format indicator is 0b00
  const data = mask & 0b111;
  let rem = data;
  for (let i = 0; i < 10; i++) {
    rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  }
  const bits = ((data << 10) | rem) ^ 0x5412;

  const setBit = (row: number, col: number, bitIndex: number) => {
    modules[row][col] = ((bits >>> bitIndex) & 1) !== 0;
    isFunction[row][col] = true;
  };

  for (let i = 0; i <= 5; i++) {
    setBit(i, 8, i);
  }
  setBit(7, 8, 6);
  setBit(8, 8, 7);
  setBit(8, 7, 8);
  for (let i = 9; i < 15; i++) {
    setBit(8, 14 - i, i);
  }

  for (let i = 0; i < 8; i++) {
    setBit(8, size - 1 - i, i);
  }
  for (let i = 8; i < 15; i++) {
    setBit(size - 15 + i, 8, i);
  }
  // Fixed dark module
  modules[size - 8][8] = true;
  isFunction[size - 8][8] = true;
}

function drawVersionBits(
  modules: boolean[][],
  isFunction: boolean[][],
  version: number,
): void {
  if (version < 7) return;
  const size = modules.length;
  let rem = version;
  for (let i = 0; i < 12; i++) {
    rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
  }
  const bits = (version << 12) | rem;
  for (let i = 0; i < 18; i++) {
    const bit = ((bits >>> i) & 1) !== 0;
    const a = size - 11 + (i % 3);
    const b = Math.floor(i / 3);
    modules[b][a] = bit;
    isFunction[b][a] = true;
    modules[a][b] = bit;
    isFunction[a][b] = true;
  }
}

function drawFunctionPatterns(
  modules: boolean[][],
  isFunction: boolean[][],
  spec: QrVersionSpec,
): void {
  const size = modules.length;

  // Timing patterns
  for (let i = 0; i < size; i++) {
    modules[6][i] = i % 2 === 0;
    isFunction[6][i] = true;
    modules[i][6] = i % 2 === 0;
    isFunction[i][6] = true;
  }

  // Finder patterns
  drawFinderPattern(modules, isFunction, 3, 3);
  drawFinderPattern(modules, isFunction, 3, size - 4);
  drawFinderPattern(modules, isFunction, size - 4, 3);

  // Alignment patterns
  const centers = spec.alignmentCenters;
  for (let i = 0; i < centers.length; i++) {
    for (let j = 0; j < centers.length; j++) {
      const isTopLeft = i === 0 && j === 0;
      const isTopRight = i === 0 && j === centers.length - 1;
      const isBottomLeft = i === centers.length - 1 && j === 0;
      if (isTopLeft || isTopRight || isBottomLeft) continue;
      drawAlignmentPattern(modules, isFunction, centers[i], centers[j]);
    }
  }

  // Reserve format & version bits
  drawFormatBits(modules, isFunction, 0);
  drawVersionBits(modules, isFunction, spec.version);
}

function placeDataBits(
  modules: boolean[][],
  isFunction: boolean[][],
  bits: number[],
): void {
  const size = modules.length;
  let bitIdx = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) {
      right = 5;
    }
    for (let vert = 0; vert < size; vert++) {
      for (let j = 0; j < 2; j++) {
        const col = right - j;
        const upward = ((right + 1) & 2) === 0;
        const row = upward ? size - 1 - vert : vert;
        if (!isFunction[row][col] && bitIdx < bits.length) {
          modules[row][col] = bits[bitIdx++] === 1;
        }
      }
    }
  }
}

function shouldFlipMask(mask: number, row: number, col: number): boolean {
  switch (mask) {
    case 0:
      return (row + col) % 2 === 0;
    case 1:
      return row % 2 === 0;
    case 2:
      return col % 3 === 0;
    case 3:
      return (row + col) % 3 === 0;
    case 4:
      return (Math.floor(row / 2) + Math.floor(col / 3)) % 2 === 0;
    case 5:
      return ((row * col) % 2) + ((row * col) % 3) === 0;
    case 6:
      return (((row * col) % 2) + ((row * col) % 3)) % 2 === 0;
    case 7:
      return (((row + col) % 2) + ((row * col) % 3)) % 2 === 0;
    default:
      return false;
  }
}

function applyMask(
  modules: boolean[][],
  isFunction: boolean[][],
  mask: number,
): boolean[][] {
  const size = modules.length;
  const masked = createEmptyGrid(size);
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const flip = !isFunction[r][c] && shouldFlipMask(mask, r, c);
      masked[r][c] = flip ? !modules[r][c] : modules[r][c];
    }
  }
  return masked;
}

function countFinderLikePatternsInLine(line: boolean[]): number {
  let count = 0;
  for (let i = 0; i <= line.length - 11; i++) {
    // 10111010000 or 00001011101
    const matchA =
      line[i] &&
      !line[i + 1] &&
      line[i + 2] &&
      line[i + 3] &&
      line[i + 4] &&
      !line[i + 5] &&
      line[i + 6] &&
      !line[i + 7] &&
      !line[i + 8] &&
      !line[i + 9] &&
      !line[i + 10];
    const matchB =
      !line[i] &&
      !line[i + 1] &&
      !line[i + 2] &&
      !line[i + 3] &&
      line[i + 4] &&
      !line[i + 5] &&
      line[i + 6] &&
      line[i + 7] &&
      line[i + 8] &&
      !line[i + 9] &&
      line[i + 10];
    if (matchA || matchB) {
      count++;
    }
  }
  return count;
}

function computePenaltyScore(modules: boolean[][]): number {
  const size = modules.length;
  let penalty = 0;

  // N1: adjacent same-color modules in rows & cols
  for (let r = 0; r < size; r++) {
    let runColor = modules[r][0];
    let runLen = 1;
    for (let c = 1; c < size; c++) {
      if (modules[r][c] === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
    penalty += countFinderLikePatternsInLine(modules[r]) * 40;
  }

  for (let c = 0; c < size; c++) {
    const colLine: boolean[] = new Array(size);
    let runColor = modules[0][c];
    let runLen = 1;
    colLine[0] = runColor;
    for (let r = 1; r < size; r++) {
      const val = modules[r][c];
      colLine[r] = val;
      if (val === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = val;
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
    penalty += countFinderLikePatternsInLine(colLine) * 40;
  }

  // N2: 2x2 same-color blocks
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const v = modules[r][c];
      if (
        v === modules[r][c + 1] &&
        v === modules[r + 1][c] &&
        v === modules[r + 1][c + 1]
      ) {
        penalty += 3;
      }
    }
  }

  // N4: dark module balance
  let darkCount = 0;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (modules[r][c]) darkCount++;
    }
  }
  const total = size * size;
  const k = Math.ceil(Math.abs(darkCount * 20 - total * 10) / total) - 1;
  penalty += Math.max(0, k) * 10;

  return penalty;
}

export function generateQrMatrix(text: string): QrMatrix {
  if (!text) {
    throw new Error('二维码内容不能为空');
  }
  const bytes = new TextEncoder().encode(text);
  const spec = selectVersionSpec(bytes.length);
  const size = spec.version * 4 + 17;
  const baseModules = createEmptyGrid(size);
  const isFunction = createEmptyGrid(size);

  drawFunctionPatterns(baseModules, isFunction, spec);
  const encodedBits = encodeCodewords(bytes, spec);
  placeDataBits(baseModules, isFunction, encodedBits);

  let bestMask = 0;
  let bestScore = Number.POSITIVE_INFINITY;
  let bestModules = baseModules;

  for (let mask = 0; mask < 8; mask++) {
    const candidate = applyMask(baseModules, isFunction, mask);
    drawFormatBits(candidate, isFunction, mask);
    const score = computePenaltyScore(candidate);
    if (score < bestScore) {
      bestScore = score;
      bestMask = mask;
      bestModules = candidate;
    }
  }

  // Ensure format bits match winning mask
  drawFormatBits(bestModules, isFunction, bestMask);

  return {
    version: spec.version,
    size,
    quietZone: QR_QUIET_ZONE,
    modules: bestModules,
  };
}

export function buildQrSvgPath(matrix: QrMatrix): string {
  const parts: string[] = [];
  const offset = matrix.quietZone;
  for (let r = 0; r < matrix.size; r++) {
    const row = matrix.modules[r];
    for (let c = 0; c < matrix.size; c++) {
      if (row[c]) {
        parts.push(`M${c + offset} ${r + offset}h1v1h-1z`);
      }
    }
  }
  return parts.join('');
}

export interface ProfileQrCardCanvasLike {
  width: number;
  height: number;
  getContext: (contextId: '2d') => CanvasRenderingContext2D | null;
  toBlob: (
    callback: (blob: Blob | null) => void,
    type?: string,
    quality?: number,
  ) => void;
}

export interface ExportProfileQrCardOptions {
  theme?: ProfileQrCardTheme;
  origin?: string;
  pixelRatio?: number;
  createCanvas?: () => ProfileQrCardCanvasLike;
  loadImage?: (src: string) => Promise<CanvasImageSource>;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  if (!text) return [];
  const chars = Array.from(text);
  const lines: string[] = [];
  let current = '';

  for (let i = 0; i < chars.length; i++) {
    const next = current + chars[i];
    if (ctx.measureText(next).width > maxWidth && current) {
      lines.push(current);
      current = chars[i];
      if (lines.length === maxLines - 1) {
        let rest = current + chars.slice(i + 1).join('');
        if (ctx.measureText(rest).width > maxWidth) {
          const restChars = Array.from(rest);
          while (
            restChars.length > 1 &&
            ctx.measureText(`${restChars.join('')}…`).width > maxWidth
          ) {
            restChars.pop();
          }
          rest = `${restChars.join('')}…`;
        }
        lines.push(rest);
        return lines;
      }
    } else {
      current = next;
    }
  }

  if (current) {
    lines.push(current);
  }
  return lines.slice(0, maxLines);
}

function defaultLoadImage(src: string): Promise<CanvasImageSource> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('头像图片加载失败'));
    img.src = src;
  });
}

function canvasToPngBlob(canvas: ProfileQrCardCanvasLike): Promise<Blob> {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob((blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('生成 PNG 名片失败'));
        }
      }, 'image/png');
    } catch (err) {
      reject(err);
    }
  });
}

function drawProfileQrCardOnContext(
  ctx: CanvasRenderingContext2D,
  profile: PublicUserProfile,
  matrix: QrMatrix,
  shareUrl: string,
  theme: ProfileQrCardThemeConfig,
  avatarImage: CanvasImageSource | null,
): void {
  const cardWidth = 420;
  const cardHeight = 560;

  // Card background
  const bgGradient = ctx.createLinearGradient(0, 0, cardWidth, cardHeight);
  bgGradient.addColorStop(0, theme.cardBgStart);
  bgGradient.addColorStop(1, theme.cardBgEnd);
  drawRoundedRectPath(ctx, 0, 0, cardWidth, cardHeight, 28);
  ctx.fillStyle = bgGradient;
  ctx.fill();

  ctx.strokeStyle = theme.cardBorder;
  ctx.lineWidth = 2;
  drawRoundedRectPath(ctx, 1, 1, cardWidth - 2, cardHeight - 2, 27);
  ctx.stroke();

  // Avatar (center top)
  const avatarRadius = 34;
  const avatarCenterX = cardWidth / 2;
  const avatarCenterY = 66;

  ctx.save();
  ctx.beginPath();
  ctx.arc(avatarCenterX, avatarCenterY, avatarRadius, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();

  if (avatarImage) {
    ctx.drawImage(
      avatarImage,
      avatarCenterX - avatarRadius,
      avatarCenterY - avatarRadius,
      avatarRadius * 2,
      avatarRadius * 2,
    );
  } else {
    const [gradStart, gradEnd] = getAvatarGradientHexPair(
      profile.avatarSeed || profile.nickname || profile.id,
    );
    const avatarGrad = ctx.createLinearGradient(
      avatarCenterX - avatarRadius,
      avatarCenterY - avatarRadius,
      avatarCenterX + avatarRadius,
      avatarCenterY + avatarRadius,
    );
    avatarGrad.addColorStop(0, gradStart);
    avatarGrad.addColorStop(1, gradEnd);
    ctx.fillStyle = avatarGrad;
    ctx.fillRect(
      avatarCenterX - avatarRadius,
      avatarCenterY - avatarRadius,
      avatarRadius * 2,
      avatarRadius * 2,
    );

    const initial = (profile.nickname || 'U').trim().charAt(0).toUpperCase();
    ctx.fillStyle = '#ffffff';
    ctx.font =
      '700 28px system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(initial, avatarCenterX, avatarCenterY + 1);
  }
  ctx.restore();

  // Avatar ring
  ctx.strokeStyle = theme.cardBorder;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(avatarCenterX, avatarCenterY, avatarRadius, 0, Math.PI * 2);
  ctx.stroke();

  // Nickname + Official badge
  let cursorY = 122;
  const displayNickname = (profile.nickname || '社区用户').trim();
  ctx.font =
    '700 22px system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillStyle = theme.titleColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const truncatedName =
    wrapCanvasText(ctx, displayNickname, cardWidth - 88, 1)[0] ||
    displayNickname;
  ctx.fillText(truncatedName, cardWidth / 2, cursorY);

  if (profile.isOfficial) {
    const badgeLabel = profile.officialBadge?.trim() || '官方认证';
    cursorY += 24;
    ctx.font =
      '600 12px system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
    const badgeTextWidth = ctx.measureText(badgeLabel).width;
    const pillWidth = Math.min(cardWidth - 64, badgeTextWidth + 24);
    const pillHeight = 22;
    drawRoundedRectPath(
      ctx,
      (cardWidth - pillWidth) / 2,
      cursorY - pillHeight / 2,
      pillWidth,
      pillHeight,
      11,
    );
    ctx.fillStyle = theme.badgeBg;
    ctx.fill();
    ctx.fillStyle = theme.badgeText;
    ctx.fillText(badgeLabel, cardWidth / 2, cursorY + 0.5);
  }

  // Handle / ID
  cursorY += 24;
  ctx.font =
    '500 13px system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillStyle = theme.subtitleColor;
  const handleLabel = formatProfileHandleLabel(profile);
  const truncatedHandle =
    wrapCanvasText(ctx, handleLabel, cardWidth - 64, 1)[0] || handleLabel;
  ctx.fillText(truncatedHandle, cardWidth / 2, cursorY);

  // Bio (up to 2 lines)
  const bioText = truncateProfileCardBio(profile.bio, 64);
  if (bioText) {
    cursorY += 22;
    ctx.font =
      '400 13px system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillStyle = theme.bioColor;
    const bioLines = wrapCanvasText(ctx, bioText, cardWidth - 72, 2);
    for (const line of bioLines) {
      ctx.fillText(line, cardWidth / 2, cursorY);
      cursorY += 18;
    }
  } else {
    cursorY += 14;
  }

  // Private account hint
  if (profile.isPrivate) {
    cursorY += 6;
    const noticeText = '私密账号，扫码后需申请关注';
    ctx.font =
      '500 12px system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
    const noticeWidth = Math.min(
      cardWidth - 56,
      ctx.measureText(noticeText).width + 24,
    );
    drawRoundedRectPath(
      ctx,
      (cardWidth - noticeWidth) / 2,
      cursorY - 11,
      noticeWidth,
      22,
      11,
    );
    ctx.fillStyle = theme.noticeBg;
    ctx.fill();
    ctx.fillStyle = theme.noticeText;
    ctx.fillText(noticeText, cardWidth / 2, cursorY + 0.5);
    cursorY += 18;
  }

  // QR Code container
  const qrBoxSize = 216;
  const qrBoxX = (cardWidth - qrBoxSize) / 2;
  const qrBoxY = Math.max(cursorY + 12, 248);

  drawRoundedRectPath(ctx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 20);
  ctx.fillStyle = theme.qrBoxBg;
  ctx.fill();
  ctx.strokeStyle = theme.qrBoxBorder;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const totalModules = matrix.size + matrix.quietZone * 2;
  const moduleSize = qrBoxSize / totalModules;

  ctx.fillStyle = theme.qrBackground;
  ctx.fillRect(qrBoxX + 6, qrBoxY + 6, qrBoxSize - 12, qrBoxSize - 12);

  ctx.fillStyle = theme.qrForeground;
  for (let r = 0; r < matrix.size; r++) {
    const row = matrix.modules[r];
    for (let c = 0; c < matrix.size; c++) {
      if (row[c]) {
        const x = qrBoxX + (c + matrix.quietZone) * moduleSize;
        const y = qrBoxY + (r + matrix.quietZone) * moduleSize;
        ctx.fillRect(x, y, Math.ceil(moduleSize), Math.ceil(moduleSize));
      }
    }
  }

  // Footer hint & canonical URL
  const footerStartY = qrBoxY + qrBoxSize + 24;
  ctx.font =
    '600 13px system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillStyle = theme.footerColor;
  ctx.fillText('扫码访问个人主页', cardWidth / 2, footerStartY);

  ctx.font = '400 11px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillStyle = theme.urlColor;
  const displayUrl = shareUrl.replace(/^https?:\/\//i, '');
  const truncatedUrl =
    wrapCanvasText(ctx, displayUrl, cardWidth - 56, 1)[0] || displayUrl;
  ctx.fillText(truncatedUrl, cardWidth / 2, footerStartY + 20);
}

export async function exportProfileQrCardBlob(
  profile: PublicUserProfile,
  options: ExportProfileQrCardOptions = {},
): Promise<Blob> {
  const theme = PROFILE_QR_CARD_THEMES[options.theme ?? 'light'];
  const shareUrl = buildProfileShareUrl(profile.id, options.origin);
  const matrix = generateQrMatrix(shareUrl);
  const pixelRatio = options.pixelRatio ?? 2;
  const cardWidth = 420;
  const cardHeight = 560;

  const makeCanvas =
    options.createCanvas ??
    (() => {
      if (typeof document === 'undefined') {
        throw new Error('当前环境不支持 Canvas 渲染');
      }
      return document.createElement(
        'canvas',
      ) as unknown as ProfileQrCardCanvasLike;
    });

  const renderAndExport = async (
    avatarImage: CanvasImageSource | null,
  ): Promise<Blob> => {
    const canvas = makeCanvas();
    canvas.width = cardWidth * pixelRatio;
    canvas.height = cardHeight * pixelRatio;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('无法初始化 2D 绘图上下文');
    }
    ctx.scale(pixelRatio, pixelRatio);
    drawProfileQrCardOnContext(
      ctx,
      profile,
      matrix,
      shareUrl,
      theme,
      avatarImage,
    );
    return canvasToPngBlob(canvas);
  };

  let loadedAvatar: CanvasImageSource | null = null;
  if (profile.avatarUrl?.trim()) {
    const loader = options.loadImage ?? defaultLoadImage;
    try {
      loadedAvatar = await loader(profile.avatarUrl.trim());
    } catch {
      loadedAvatar = null;
    }
  }

  try {
    return await renderAndExport(loadedAvatar);
  } catch (err) {
    if (loadedAvatar) {
      // 跨域头像导致 Canvas 污染（SecurityError）或其他导出异常时，自动回退为渐变首字母头像重绘
      return renderAndExport(null);
    }
    throw err;
  }
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') {
    throw new Error('当前环境不支持文件下载');
  }
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.rel = 'noopener';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  try {
    anchor.click();
  } finally {
    document.body.removeChild(anchor);
    window.setTimeout(() => {
      URL.revokeObjectURL(objectUrl);
    }, 1000);
  }
}

function isAbortError(err: unknown): boolean {
  if (err instanceof Error && err.name === 'AbortError') {
    return true;
  }
  return (
    typeof err === 'object' &&
    err !== null &&
    'name' in err &&
    (err as { name?: unknown }).name === 'AbortError'
  );
}

export interface ExecuteProfileNativeShareOptions {
  profile: PublicUserProfile;
  shareUrl: string;
  createCardBlob?: () => Promise<Blob>;
  nativeShare?: ((data: ShareData) => Promise<void>) | null;
  canShare?: ((data: ShareData) => boolean) | null;
  copyText: (text: string) => Promise<boolean>;
}

export type ProfileNativeShareResult =
  | { status: 'shared'; mode: 'file' | 'link' }
  | { status: 'cancelled' }
  | { status: 'fallback_copied' }
  | { status: 'failed' };

export async function executeProfileNativeShare(
  options: ExecuteProfileNativeShareOptions,
): Promise<ProfileNativeShareResult> {
  const { profile, shareUrl, nativeShare, canShare, createCardBlob, copyText } =
    options;
  const title = `${profile.nickname} 的个人主页`;
  const bioSnippet = truncateProfileCardBio(profile.bio, 60);
  const text = bioSnippet
    ? `${profile.nickname}：${bioSnippet}`
    : `欢迎访问 ${profile.nickname} 的个人主页`;

  if (nativeShare) {
    if (createCardBlob && canShare && typeof File !== 'undefined') {
      try {
        const blob = await createCardBlob();
        const file = new File([blob], buildProfileCardFilename(profile), {
          type: 'image/png',
        });
        const filePayload: ShareData = {
          title,
          text,
          url: shareUrl,
          files: [file],
        };
        if (canShare(filePayload)) {
          await nativeShare(filePayload);
          return { status: 'shared', mode: 'file' };
        }
      } catch (err) {
        if (isAbortError(err)) {
          return { status: 'cancelled' };
        }
        // 文件分享不可用或失败时，继续尝试纯链接分享
      }
    }

    try {
      await nativeShare({ title, text, url: shareUrl });
      return { status: 'shared', mode: 'link' };
    } catch (err) {
      if (isAbortError(err)) {
        return { status: 'cancelled' };
      }
    }
  }

  const copied = await copyText(shareUrl);
  return copied ? { status: 'fallback_copied' } : { status: 'failed' };
}
