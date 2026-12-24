export const DEFAULT_POST_HEADLINE_FALLBACK = '社区动态';
export const DEFAULT_POST_HEADLINE_MAX_LENGTH = 60;
export const DEFAULT_POST_HEADLINE_MIN_SENTENCE_BREAK_LENGTH = 32;

const TAIL_WINDOW_RATIO = 0.65;

// Sentence-ending punctuation: CJK [。！？] anywhere, or ASCII [.!?] followed by whitespace
// (avoids breaking version numbers/decimals like 15.5, 11.4, or Node.js).
const SENTENCE_BREAK_PATTERN = /[。！？]+|[.!?]+(?=\s)/gu;

// Clause-level punctuation for over-length fallback: CJK [，、；：] anywhere, or ASCII [,;:] followed by whitespace.
const CLAUSE_BREAK_PATTERN = /[，、；：]+|[,;:]+(?=\s)/gu;

// Characters belonging to a contiguous ASCII identifier/model/version token (e.g., fx-9750GIII, USTM-1, 11.4, C++).
const ASCII_ENTITY_TOKEN_CHAR = /[A-Za-z0-9._+-]/;

// Trailing dangling punctuation or unclosed opening brackets/quotes to strip before appending "...".
const TRAILING_DANGLING_PUNCTUATION =
  /[\s，。、；：！？,.;:!?·—–\-~～/\\|「『（([【《“‘]+$/u;

export interface ExtractPostHeadlineOptions {
  maxLength?: number;
  minSentenceBreakLength?: number;
  fallback?: string;
}

function isHighSurrogate(codeUnit: number): boolean {
  return codeUnit >= 0xd800 && codeUnit <= 0xdbff;
}

function findLastRegexBoundaryInRange(
  text: string,
  pattern: RegExp,
  minIndex: number,
  maxIndex: number,
): number {
  const matcher = new RegExp(pattern.source, pattern.flags);
  let lastIndex = -1;
  for (const match of text.matchAll(matcher)) {
    const idx = match.index ?? -1;
    if (idx > maxIndex) break;
    if (idx >= minIndex) {
      lastIndex = idx;
    }
  }
  return lastIndex;
}

function findLastWhitespaceInRange(
  text: string,
  minIndex: number,
  maxIndex: number,
): number {
  for (let i = maxIndex; i >= minIndex; i -= 1) {
    if (/\s/.test(text[i] ?? '')) {
      return i;
    }
  }
  return -1;
}

function truncateHeadlineCandidate(
  candidate: string,
  maxLength: number,
  fallback: string,
): string {
  if (candidate.length <= maxLength) {
    return candidate;
  }

  const minCutIndex = Math.max(1, Math.floor(maxLength * TAIL_WINDOW_RATIO));

  // 1. Prefer sentence-ending punctuation inside the tail window
  let cutIndex = findLastRegexBoundaryInRange(
    candidate,
    SENTENCE_BREAK_PATTERN,
    minCutIndex,
    maxLength,
  );

  // 2. Otherwise prefer clause punctuation inside the tail window
  if (cutIndex === -1) {
    cutIndex = findLastRegexBoundaryInRange(
      candidate,
      CLAUSE_BREAK_PATTERN,
      minCutIndex,
      maxLength,
    );
  }

  // 3. Otherwise prefer whitespace boundary inside the tail window
  if (cutIndex === -1) {
    cutIndex = findLastWhitespaceInRange(candidate, minCutIndex, maxLength);
  }

  // 4. Character fallback: avoid slicing contiguous ASCII model/version tokens in half
  if (cutIndex === -1) {
    cutIndex = maxLength;
    if (
      cutIndex < candidate.length &&
      ASCII_ENTITY_TOKEN_CHAR.test(candidate[cutIndex - 1] ?? '') &&
      ASCII_ENTITY_TOKEN_CHAR.test(candidate[cutIndex] ?? '')
    ) {
      let tokenStart = cutIndex;
      while (
        tokenStart > 0 &&
        ASCII_ENTITY_TOKEN_CHAR.test(candidate[tokenStart - 1] ?? '')
      ) {
        tokenStart -= 1;
      }
      if (tokenStart > 0) {
        cutIndex = tokenStart;
      }
    }
  }

  // Avoid splitting a UTF-16 surrogate pair (e.g., emoji)
  if (cutIndex > 0 && isHighSurrogate(candidate.charCodeAt(cutIndex - 1))) {
    cutIndex -= 1;
  }

  const sliced = candidate.slice(0, cutIndex);
  const cleaned = sliced.replace(TRAILING_DANGLING_PUNCTUATION, '').trim();
  const base = cleaned || candidate.slice(0, maxLength).trim() || fallback;
  return `${base}...`;
}

export function extractPostHeadline(
  content: string,
  maxLengthOrOptions:
    | number
    | ExtractPostHeadlineOptions = DEFAULT_POST_HEADLINE_MAX_LENGTH,
): string {
  const options: ExtractPostHeadlineOptions =
    typeof maxLengthOrOptions === 'number'
      ? { maxLength: maxLengthOrOptions }
      : maxLengthOrOptions;

  const fallback =
    typeof options.fallback === 'string' && options.fallback.trim()
      ? options.fallback.trim()
      : DEFAULT_POST_HEADLINE_FALLBACK;

  const maxLength =
    typeof options.maxLength === 'number' &&
    Number.isFinite(options.maxLength) &&
    options.maxLength >= 1
      ? Math.floor(options.maxLength)
      : DEFAULT_POST_HEADLINE_MAX_LENGTH;

  const minSentenceBreakLength =
    typeof options.minSentenceBreakLength === 'number' &&
    Number.isFinite(options.minSentenceBreakLength) &&
    options.minSentenceBreakLength >= 0
      ? Math.floor(options.minSentenceBreakLength)
      : DEFAULT_POST_HEADLINE_MIN_SENTENCE_BREAK_LENGTH;

  const cleaned = content.replace(/\r\n?/g, '\n').trim();
  if (!cleaned) return fallback;

  const rawFirstLine =
    cleaned
      .split('\n')
      .map((line) => line.trim())
      .find(Boolean) ?? cleaned;
  const firstLine = rawFirstLine.replace(/\s+/g, ' ').trim();
  if (!firstLine) return fallback;

  // Keep subsequent clauses past short hooks until accumulated length reaches minSentenceBreakLength
  let candidate = firstLine;
  const matcher = new RegExp(
    SENTENCE_BREAK_PATTERN.source,
    SENTENCE_BREAK_PATTERN.flags,
  );
  for (const match of firstLine.matchAll(matcher)) {
    const idx = match.index ?? -1;
    if (idx < 0) continue;
    const afterPunct = idx + match[0].length;
    const hasTrailingContent = firstLine.slice(afterPunct).trim().length > 0;
    if (!hasTrailingContent) continue;

    const prefix = firstLine.slice(0, idx).trim();
    if (prefix.length >= minSentenceBreakLength) {
      candidate = prefix;
      break;
    }
  }

  return truncateHeadlineCandidate(candidate, maxLength, fallback);
}
