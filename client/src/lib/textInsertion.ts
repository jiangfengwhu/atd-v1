/**
 * UTF-16 surrogate-pair-safe text truncation and range insertion utilities.
 */

function isHighSurrogate(code: number): boolean {
  return code >= 0xd800 && code <= 0xdbff;
}

function isLowSurrogate(code: number): boolean {
  return code >= 0xdc00 && code <= 0xdfff;
}

/**
 * Clamp an index so it never splits a UTF-16 surrogate pair.
 * If `index` lands on the low surrogate of a pair, adjust it backward by 1.
 */
function alignToSurrogateBoundary(text: string, index: number): number {
  const clamped = Math.max(0, Math.min(index, text.length));
  if (
    clamped > 0 &&
    clamped < text.length &&
    isHighSurrogate(text.charCodeAt(clamped - 1)) &&
    isLowSurrogate(text.charCodeAt(clamped))
  ) {
    return clamped - 1;
  }
  return clamped;
}

/**
 * Truncate `text` to at most `maxLength` UTF-16 code units without leaving
 * an unpaired trailing high surrogate.
 */
export function sliceTextSafely(text: string, maxLength: number): string {
  if (maxLength <= 0) return '';
  if (text.length <= maxLength) return text;

  let cut = maxLength;
  if (cut > 0 && isHighSurrogate(text.charCodeAt(cut - 1))) {
    cut -= 1;
  }
  return text.slice(0, cut);
}

export interface InsertTextOptions {
  /**
   * When true (e.g. inserting a single Emoji), never insert a partially
   * truncated version of `insertText` if `before.length + insertText.length > maxLength`.
   */
  atomicInsert?: boolean;
}

export interface InsertTextResult {
  nextValue: string;
  nextCaret: number;
  inserted: boolean;
}

/**
 * Replace `[start, end]` in `value` with `insertText`, enforcing `maxLength`
 * while keeping all UTF-16 surrogate pairs intact.
 */
export function insertTextAtRange(
  value: string,
  start: number,
  end: number,
  insertText: string,
  maxLength: number,
  options?: InsertTextOptions,
): InsertTextResult {
  const rawStart = Math.max(0, Math.min(start, value.length));
  const rawEnd = Math.max(rawStart, Math.min(end, value.length));
  const safeStart = alignToSurrogateBoundary(value, rawStart);
  const safeEnd = alignToSurrogateBoundary(value, rawEnd);

  const before = value.slice(0, safeStart);
  const after = value.slice(safeEnd);

  if (options?.atomicInsert && before.length + insertText.length > maxLength) {
    const safeCurrent = sliceTextSafely(value, maxLength);
    return {
      nextValue: safeCurrent,
      nextCaret: Math.min(safeEnd, safeCurrent.length),
      inserted: false,
    };
  }

  const combined = `${before}${insertText}${after}`;
  const nextValue = sliceTextSafely(combined, maxLength);
  const targetCaret = Math.min(
    before.length + insertText.length,
    nextValue.length,
  );
  const nextCaret = alignToSurrogateBoundary(nextValue, targetCaret);

  return {
    nextValue,
    nextCaret,
    inserted: true,
  };
}
