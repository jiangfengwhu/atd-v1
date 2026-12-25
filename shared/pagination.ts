export type PaginationItem =
  | { type: 'page'; page: number; isCurrent: boolean }
  | { type: 'ellipsis'; id: 'left' | 'right' };

export interface PaginationWindow {
  currentPage: number;
  totalPages: number;
  prevPage: number | null;
  nextPage: number | null;
  items: PaginationItem[];
}

/**
 * Builds a deterministic, bounded windowed pagination model shared across
 * Worker edge SEO rendering and the client SPA.
 *
 * Always includes page 1, the contiguous window [current - siblingCount, current + siblingCount],
 * and totalPages. Ellipses are inserted only when at least 2 page numbers are omitted,
 * avoiding redundant ellipses that would replace a single page number.
 */
export function buildPaginationWindow(
  currentPage: number,
  totalPages: number,
  siblingCount = 2,
): PaginationWindow {
  const safeTotalPages =
    Number.isFinite(totalPages) && totalPages >= 1 ? Math.floor(totalPages) : 0;

  if (safeTotalPages <= 1) {
    return {
      currentPage: safeTotalPages === 1 ? 1 : 0,
      totalPages: safeTotalPages,
      prevPage: null,
      nextPage: null,
      items: [],
    };
  }

  let safeCurrent: number;
  if (Number.isNaN(currentPage)) {
    safeCurrent = 1;
  } else if (currentPage === Number.POSITIVE_INFINITY) {
    safeCurrent = safeTotalPages;
  } else if (currentPage === Number.NEGATIVE_INFINITY || currentPage < 1) {
    safeCurrent = 1;
  } else {
    safeCurrent = Math.min(safeTotalPages, Math.floor(currentPage));
  }

  const safeSiblingCount = Number.isFinite(siblingCount)
    ? Math.max(0, Math.floor(siblingCount))
    : 2;

  const rawStart = Math.max(1, safeCurrent - safeSiblingCount);
  const rawEnd = Math.min(safeTotalPages, safeCurrent + safeSiblingCount);

  const items: PaginationItem[] = [];
  const pushPage = (page: number) => {
    items.push({
      type: 'page',
      page,
      isCurrent: page === safeCurrent,
    });
  };

  // Left boundary: avoid an ellipsis that only replaces page 2
  const windowStart = rawStart <= 3 ? 1 : rawStart;
  // Right boundary: avoid an ellipsis that only replaces totalPages - 1
  const windowEnd = rawEnd >= safeTotalPages - 2 ? safeTotalPages : rawEnd;

  if (windowStart > 1) {
    pushPage(1);
    items.push({ type: 'ellipsis', id: 'left' });
  }

  for (let p = windowStart; p <= windowEnd; p += 1) {
    pushPage(p);
  }

  if (windowEnd < safeTotalPages) {
    items.push({ type: 'ellipsis', id: 'right' });
    pushPage(safeTotalPages);
  }

  return {
    currentPage: safeCurrent,
    totalPages: safeTotalPages,
    prevPage: safeCurrent > 1 ? safeCurrent - 1 : null,
    nextPage: safeCurrent < safeTotalPages ? safeCurrent + 1 : null,
    items,
  };
}
