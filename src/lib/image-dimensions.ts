/**
 * Pure JavaScript, Cloudflare Workers-compatible binary image dimension parser.
 * Uses only Web Standard Uint8Array/ArrayBuffer APIs (no Node built-ins).
 * Supports PNG, JPEG (SOF0..SOF15), WebP (VP8, VP8L, VP8X), and AVIF (ispe box).
 */

export type SupportedImageFormat = 'png' | 'jpeg' | 'webp' | 'avif';

export interface ImageDimensions {
  width: number;
  height: number;
  format: SupportedImageFormat;
}

function readUint16BE(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] << 8) | bytes[offset + 1];
}

function readUint16LE(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8);
}

function readUint24LE(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16);
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] << 24) >>> 0) +
    ((bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3])
  );
}

function readUint32LE(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] |
      (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) |
      (bytes[offset + 3] << 24)) >>>
    0
  );
}

function readAscii(bytes: Uint8Array, offset: number, length: number): string {
  let out = '';
  const end = Math.min(bytes.length, offset + length);
  for (let i = offset; i < end; i += 1) {
    out += String.fromCharCode(bytes[i]);
  }
  return out;
}

function parsePngDimensions(bytes: Uint8Array): ImageDimensions | null {
  if (bytes.length < 24) return null;
  if (
    bytes[0] !== 0x89 ||
    bytes[1] !== 0x50 ||
    bytes[2] !== 0x4e ||
    bytes[3] !== 0x47 ||
    bytes[4] !== 0x0d ||
    bytes[5] !== 0x0a ||
    bytes[6] !== 0x1a ||
    bytes[7] !== 0x0a
  ) {
    return null;
  }
  if (readAscii(bytes, 12, 4) !== 'IHDR') return null;
  const width = readUint32BE(bytes, 16);
  const height = readUint32BE(bytes, 20);
  if (width > 0 && height > 0) {
    return { width, height, format: 'png' };
  }
  return null;
}

function parseJpegDimensions(bytes: Uint8Array): ImageDimensions | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    return null;
  }
  let offset = 2;
  while (offset + 4 <= bytes.length) {
    while (offset < bytes.length && bytes[offset] !== 0xff) {
      offset += 1;
    }
    while (offset < bytes.length && bytes[offset] === 0xff) {
      offset += 1;
    }
    if (offset >= bytes.length) break;
    const marker = bytes[offset];
    offset += 1;

    // Standalone markers without length
    if (
      marker === 0xd8 ||
      marker === 0xd9 ||
      marker === 0x01 ||
      (marker >= 0xd0 && marker <= 0xd7)
    ) {
      continue;
    }

    if (offset + 2 > bytes.length) break;
    const segLen = readUint16BE(bytes, offset);
    if (segLen < 2) break;

    const isSof =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);

    if (isSof) {
      if (offset + 7 > bytes.length) return null;
      const height = readUint16BE(bytes, offset + 3);
      const width = readUint16BE(bytes, offset + 5);
      if (width > 0 && height > 0) {
        return { width, height, format: 'jpeg' };
      }
      return null;
    }

    offset += segLen;
  }
  return null;
}

function parseWebpDimensions(bytes: Uint8Array): ImageDimensions | null {
  if (bytes.length < 30) return null;
  if (readAscii(bytes, 0, 4) !== 'RIFF' || readAscii(bytes, 8, 4) !== 'WEBP') {
    return null;
  }
  const chunkType = readAscii(bytes, 12, 4);
  if (chunkType === 'VP8X') {
    const width = readUint24LE(bytes, 24) + 1;
    const height = readUint24LE(bytes, 27) + 1;
    if (width > 0 && height > 0) {
      return { width, height, format: 'webp' };
    }
    return null;
  }
  if (chunkType === 'VP8 ') {
    if (bytes[23] !== 0x9d || bytes[24] !== 0x01 || bytes[25] !== 0x2a) {
      return null;
    }
    const width = readUint16LE(bytes, 26) & 0x3fff;
    const height = readUint16LE(bytes, 28) & 0x3fff;
    if (width > 0 && height > 0) {
      return { width, height, format: 'webp' };
    }
    return null;
  }
  if (chunkType === 'VP8L') {
    if (bytes[20] !== 0x2f) return null;
    const bits = readUint32LE(bytes, 21);
    const width = (bits & 0x3fff) + 1;
    const height = ((bits >> 14) & 0x3fff) + 1;
    if (width > 0 && height > 0) {
      return { width, height, format: 'webp' };
    }
    return null;
  }
  return null;
}

function parseAvifDimensions(bytes: Uint8Array): ImageDimensions | null {
  if (bytes.length < 16 || readAscii(bytes, 4, 4) !== 'ftyp') {
    return null;
  }
  const ftypSize = readUint32BE(bytes, 0);
  if (ftypSize < 12 || ftypSize > bytes.length) return null;
  const brands = readAscii(bytes, 8, Math.min(ftypSize - 8, 64));
  if (!/(avif|avis|mif1|heic|heix)/i.test(brands)) {
    return null;
  }

  let best: ImageDimensions | null = null;
  const containerBoxes = new Set(['meta', 'iprp', 'ipco']);

  function scanBoxes(start: number, end: number): void {
    let offset = start;
    while (offset + 8 <= end) {
      let boxSize = readUint32BE(bytes, offset);
      const boxType = readAscii(bytes, offset + 4, 4);
      let headerSize = 8;

      if (boxSize === 1) {
        if (offset + 16 > end) break;
        const hi = readUint32BE(bytes, offset + 8);
        const lo = readUint32BE(bytes, offset + 12);
        boxSize = hi * 2 ** 32 + lo;
        headerSize = 16;
      } else if (boxSize === 0) {
        boxSize = end - offset;
      }

      if (boxSize < headerSize || offset + boxSize > end) {
        // Still descend into truncated container boxes (e.g. from Range fetch)
        if (containerBoxes.has(boxType)) {
          const childStart =
            boxType === 'meta' ? offset + headerSize + 4 : offset + headerSize;
          if (childStart < end) {
            scanBoxes(childStart, end);
          }
        }
        break;
      }

      const payloadStart = offset + headerSize;
      const boxEnd = offset + boxSize;

      if (boxType === 'ispe' && payloadStart + 12 <= boxEnd) {
        const width = readUint32BE(bytes, payloadStart + 4);
        const height = readUint32BE(bytes, payloadStart + 8);
        if (width > 0 && height > 0 && (!best || width > best.width)) {
          best = { width, height, format: 'avif' };
        }
      } else if (containerBoxes.has(boxType)) {
        const childStart = boxType === 'meta' ? payloadStart + 4 : payloadStart;
        if (childStart < boxEnd) {
          scanBoxes(childStart, boxEnd);
        }
      }

      offset = boxEnd;
    }
  }

  scanBoxes(0, bytes.length);
  return best;
}

/**
 * Parse real pixel dimensions (width, height) from binary image header bytes.
 * Returns null if the format is unrecognized or headers are incomplete.
 */
export function parseImageDimensions(
  input: Uint8Array | ArrayBuffer | ArrayBufferView | null | undefined,
): ImageDimensions | null {
  if (!input) return null;
  const bytes =
    input instanceof Uint8Array
      ? input
      : input instanceof ArrayBuffer
        ? new Uint8Array(input)
        : ArrayBuffer.isView(input)
          ? new Uint8Array(input.buffer, input.byteOffset, input.byteLength)
          : null;
  if (!bytes || bytes.length < 4) return null;

  return (
    parsePngDimensions(bytes) ||
    parseJpegDimensions(bytes) ||
    parseWebpDimensions(bytes) ||
    parseAvifDimensions(bytes)
  );
}
