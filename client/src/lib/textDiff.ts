import {
  areImageFocusEqual,
  normalizeImageFocus,
  type PostImageFocus,
} from '@shared/image-focus';

export type DiffSegmentKind = 'equal' | 'insert' | 'delete';

export interface DiffSegment {
  kind: DiffSegmentKind;
  text: string;
}

export type TextDiffMode = 'inline' | 'line' | 'plain';

export interface TextDiffResult {
  segments: DiffSegment[];
  mode: TextDiffMode;
  hasChanges: boolean;
}

export interface TagDiffResult {
  unchanged: string[];
  added: string[];
  removed: string[];
  hasChanges: boolean;
}

export interface DiffablePostImage {
  url: string;
  alt?: string;
  focus?: PostImageFocus | null;
}

export interface NormalizedDiffImage {
  url: string;
  alt: string;
  focus?: PostImageFocus;
  index: number;
}

export type ImageDiffStatus =
  'added' | 'removed' | 'metadataChanged' | 'reordered' | 'unchanged';

export interface ImageDiffEntry {
  url: string;
  status: ImageDiffStatus;
  previous?: NormalizedDiffImage;
  next?: NormalizedDiffImage;
  altChanged: boolean;
  focusChanged: boolean;
  reordered: boolean;
}

export interface ImageDiffResult {
  added: ImageDiffEntry[];
  removed: ImageDiffEntry[];
  metadataChanged: ImageDiffEntry[];
  reordered: ImageDiffEntry[];
  unchanged: ImageDiffEntry[];
  entries: ImageDiffEntry[];
  hasChanges: boolean;
}

export const MAX_INLINE_DIFF_CHARS = 4000;
export const MAX_LINE_DIFF_CHARS = 20000;
export const MAX_LCS_CELLS = 60000;

/**
 * Tokenizes text in a Chinese-friendly manner:
 * - Newlines kept as individual tokens
 * - Horizontal whitespace runs kept together
 * - Contiguous ASCII words/numbers kept together
 * - Individual CJK characters, punctuation, and emoji (code-point safe via `u` flag)
 */
export function tokenizeForInlineDiff(text: string): string[] {
  if (!text) return [];
  return text.match(/\r?\n|[ \t]+|[A-Za-z0-9_]+|./gu) ?? [];
}

function tokenizeByLine(text: string): string[] {
  if (!text) return [];
  return text.match(/[^\n]*\n|[^\n]+/g) ?? [];
}

function mergeSegments(segments: DiffSegment[]): DiffSegment[] {
  const merged: DiffSegment[] = [];
  for (const seg of segments) {
    if (!seg.text) continue;
    const prev = merged[merged.length - 1];
    if (prev && prev.kind === seg.kind) {
      prev.text += seg.text;
    } else {
      merged.push({ kind: seg.kind, text: seg.text });
    }
  }
  return merged;
}

function diffTokensWithLcs(
  oldTokens: readonly string[],
  newTokens: readonly string[],
  maxCells: number,
): DiffSegment[] | null {
  let start = 0;
  const minLen = Math.min(oldTokens.length, newTokens.length);
  while (start < minLen && oldTokens[start] === newTokens[start]) {
    start += 1;
  }

  let oldEnd = oldTokens.length;
  let newEnd = newTokens.length;
  while (
    oldEnd > start &&
    newEnd > start &&
    oldTokens[oldEnd - 1] === newTokens[newEnd - 1]
  ) {
    oldEnd -= 1;
    newEnd -= 1;
  }

  const m = oldEnd - start;
  const n = newEnd - start;

  if (m === 0 && n === 0) {
    const equalText = oldTokens.join('');
    return equalText ? [{ kind: 'equal', text: equalText }] : [];
  }

  if (m * n > maxCells) {
    return null;
  }

  const segments: DiffSegment[] = [];
  if (start > 0) {
    segments.push({ kind: 'equal', text: oldTokens.slice(0, start).join('') });
  }

  if (m === 0) {
    segments.push({
      kind: 'insert',
      text: newTokens.slice(start, newEnd).join(''),
    });
  } else if (n === 0) {
    segments.push({
      kind: 'delete',
      text: oldTokens.slice(start, oldEnd).join(''),
    });
  } else {
    const stride = n + 1;
    const dp = new Uint32Array((m + 1) * stride);

    for (let i = m - 1; i >= 0; i -= 1) {
      const a = oldTokens[start + i];
      const rowOffset = i * stride;
      const nextRowOffset = (i + 1) * stride;
      for (let j = n - 1; j >= 0; j -= 1) {
        if (a === newTokens[start + j]) {
          dp[rowOffset + j] = dp[nextRowOffset + j + 1] + 1;
        } else {
          const down = dp[nextRowOffset + j];
          const right = dp[rowOffset + j + 1];
          dp[rowOffset + j] = down >= right ? down : right;
        }
      }
    }

    let i = 0;
    let j = 0;
    while (i < m && j < n) {
      if (oldTokens[start + i] === newTokens[start + j]) {
        segments.push({ kind: 'equal', text: oldTokens[start + i] });
        i += 1;
        j += 1;
      } else if (dp[(i + 1) * stride + j] >= dp[i * stride + j + 1]) {
        segments.push({ kind: 'delete', text: oldTokens[start + i] });
        i += 1;
      } else {
        segments.push({ kind: 'insert', text: newTokens[start + j] });
        j += 1;
      }
    }
    while (i < m) {
      segments.push({ kind: 'delete', text: oldTokens[start + i] });
      i += 1;
    }
    while (j < n) {
      segments.push({ kind: 'insert', text: newTokens[start + j] });
      j += 1;
    }
  }

  if (oldEnd < oldTokens.length) {
    segments.push({ kind: 'equal', text: oldTokens.slice(oldEnd).join('') });
  }

  return mergeSegments(segments);
}

/**
 * Computes a lightweight Chinese-friendly inline diff between `previousText` and `nextText`.
 * Automatically downgrades to line-based diff or plain fallback for very long texts
 * to avoid blocking the main thread.
 */
export function computeTextDiff(
  previousText: string,
  nextText: string,
  options?: {
    maxInlineChars?: number;
    maxLineChars?: number;
    maxLcsCells?: number;
  },
): TextDiffResult {
  const prev = previousText ?? '';
  const next = nextText ?? '';
  const maxInlineChars = options?.maxInlineChars ?? MAX_INLINE_DIFF_CHARS;
  const maxLineChars = options?.maxLineChars ?? MAX_LINE_DIFF_CHARS;
  const maxLcsCells = options?.maxLcsCells ?? MAX_LCS_CELLS;

  if (prev === next) {
    return {
      segments: prev ? [{ kind: 'equal', text: prev }] : [],
      mode: 'inline',
      hasChanges: false,
    };
  }

  const totalChars = prev.length + next.length;

  if (totalChars <= maxInlineChars) {
    const inlineSegments = diffTokensWithLcs(
      tokenizeForInlineDiff(prev),
      tokenizeForInlineDiff(next),
      maxLcsCells,
    );
    if (inlineSegments) {
      return {
        segments: inlineSegments,
        mode: 'inline',
        hasChanges: inlineSegments.some((s) => s.kind !== 'equal'),
      };
    }
  }

  if (totalChars <= maxLineChars) {
    const lineSegments = diffTokensWithLcs(
      tokenizeByLine(prev),
      tokenizeByLine(next),
      maxLcsCells,
    );
    if (lineSegments) {
      return {
        segments: lineSegments,
        mode: 'line',
        hasChanges: lineSegments.some((s) => s.kind !== 'equal'),
      };
    }
  }

  return {
    segments: prev ? [{ kind: 'equal', text: prev }] : [],
    mode: 'plain',
    hasChanges: true,
  };
}

export function computeTagDiff(
  previousTags: readonly string[],
  nextTags: readonly string[],
): TagDiffResult {
  const prevSet = new Set(previousTags);
  const nextSet = new Set(nextTags);
  const unchanged: string[] = [];
  const removed: string[] = [];
  const added: string[] = [];

  for (const tag of previousTags) {
    if (nextSet.has(tag)) {
      if (!unchanged.includes(tag)) unchanged.push(tag);
    } else if (!removed.includes(tag)) {
      removed.push(tag);
    }
  }

  for (const tag of nextTags) {
    if (!prevSet.has(tag) && !added.includes(tag)) {
      added.push(tag);
    }
  }

  return {
    unchanged,
    added,
    removed,
    hasChanges: added.length > 0 || removed.length > 0,
  };
}

function normalizeDiffImages(
  images: readonly DiffablePostImage[],
): NormalizedDiffImage[] {
  const result: NormalizedDiffImage[] = [];
  for (const img of images) {
    const url = img?.url?.trim() ?? '';
    if (!url) continue;
    const focus = normalizeImageFocus(img.focus);
    result.push({
      url,
      alt: (img.alt ?? '').trim(),
      ...(focus ? { focus } : {}),
      index: result.length,
    });
  }
  return result;
}

/**
 * Computes structured image diffs between adjacent post versions by normalized URL,
 * detecting added, removed, metadata-changed (ALT / focus), reordered, and unchanged items.
 */
export function computeImageDiff(
  previousImages: readonly DiffablePostImage[],
  nextImages: readonly DiffablePostImage[],
): ImageDiffResult {
  const prevList = normalizeDiffImages(previousImages);
  const nextList = normalizeDiffImages(nextImages);

  const prevQueues = new Map<string, NormalizedDiffImage[]>();
  for (const prev of prevList) {
    const queue = prevQueues.get(prev.url);
    if (queue) {
      queue.push(prev);
    } else {
      prevQueues.set(prev.url, [prev]);
    }
  }

  const matchedPairs: Array<{
    prev: NormalizedDiffImage;
    next: NormalizedDiffImage;
  }> = [];
  const nextMatches = new Map<number, NormalizedDiffImage>();
  const matchedPrevIndices = new Set<number>();

  for (const next of nextList) {
    const queue = prevQueues.get(next.url);
    const matchedPrev = queue?.shift();
    if (matchedPrev) {
      matchedPairs.push({ prev: matchedPrev, next });
      nextMatches.set(next.index, matchedPrev);
      matchedPrevIndices.add(matchedPrev.index);
    }
  }

  // Determine relative order among surviving (common) images to avoid false positives
  // when an earlier image is simply added or removed.
  const prevCommonOrder = [...matchedPairs]
    .sort((a, b) => a.prev.index - b.prev.index)
    .map((pair) => pair.prev.index);
  const prevCommonRankByPrevIndex = new Map<number, number>();
  prevCommonOrder.forEach((prevIdx, rank) => {
    prevCommonRankByPrevIndex.set(prevIdx, rank);
  });

  const nextCommonRankByNextIndex = new Map<number, number>();
  matchedPairs.forEach((pair, rank) => {
    nextCommonRankByNextIndex.set(pair.next.index, rank);
  });

  const added: ImageDiffEntry[] = [];
  const removed: ImageDiffEntry[] = [];
  const metadataChanged: ImageDiffEntry[] = [];
  const reordered: ImageDiffEntry[] = [];
  const unchanged: ImageDiffEntry[] = [];
  const entries: ImageDiffEntry[] = [];

  for (const next of nextList) {
    const prev = nextMatches.get(next.index);
    if (!prev) {
      const entry: ImageDiffEntry = {
        url: next.url,
        status: 'added',
        next,
        altChanged: false,
        focusChanged: false,
        reordered: false,
      };
      added.push(entry);
      entries.push(entry);
      continue;
    }

    const altChanged = prev.alt !== next.alt;
    const focusChanged = !areImageFocusEqual(prev.focus, next.focus);
    const prevRank = prevCommonRankByPrevIndex.get(prev.index) ?? 0;
    const nextRank = nextCommonRankByNextIndex.get(next.index) ?? 0;
    const isReordered = prevRank !== nextRank;

    let status: ImageDiffStatus = 'unchanged';
    if (altChanged || focusChanged) {
      status = 'metadataChanged';
    } else if (isReordered) {
      status = 'reordered';
    }

    const entry: ImageDiffEntry = {
      url: next.url,
      status,
      previous: prev,
      next,
      altChanged,
      focusChanged,
      reordered: isReordered,
    };

    if (status === 'metadataChanged') {
      metadataChanged.push(entry);
    } else if (status === 'reordered') {
      reordered.push(entry);
    } else {
      unchanged.push(entry);
    }
    entries.push(entry);
  }

  for (const prev of prevList) {
    if (matchedPrevIndices.has(prev.index)) continue;
    const entry: ImageDiffEntry = {
      url: prev.url,
      status: 'removed',
      previous: prev,
      altChanged: false,
      focusChanged: false,
      reordered: false,
    };
    removed.push(entry);
    entries.push(entry);
  }

  return {
    added,
    removed,
    metadataChanged,
    reordered,
    unchanged,
    entries,
    hasChanges:
      added.length > 0 ||
      removed.length > 0 ||
      metadataChanged.length > 0 ||
      reordered.length > 0,
  };
}
