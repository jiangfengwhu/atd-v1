import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildPaginationWindow,
  type PaginationItem,
} from '../shared/pagination';

function summarizeItems(items: PaginationItem[]): Array<number | '...'> {
  return items.map((item) => (item.type === 'ellipsis' ? '...' : item.page));
}

describe('buildPaginationWindow', () => {
  it('returns empty items and null prev/next when totalPages <= 1', () => {
    assert.deepEqual(buildPaginationWindow(1, 1), {
      currentPage: 1,
      totalPages: 1,
      prevPage: null,
      nextPage: null,
      items: [],
    });

    assert.deepEqual(buildPaginationWindow(1, 0), {
      currentPage: 0,
      totalPages: 0,
      prevPage: null,
      nextPage: null,
      items: [],
    });

    assert.deepEqual(buildPaginationWindow(1, -5), {
      currentPage: 0,
      totalPages: 0,
      prevPage: null,
      nextPage: null,
      items: [],
    });

    assert.deepEqual(buildPaginationWindow(1, Number.NaN), {
      currentPage: 0,
      totalPages: 0,
      prevPage: null,
      nextPage: null,
      items: [],
    });
  });

  it('displays all pages without ellipsis for small page counts', () => {
    const win2 = buildPaginationWindow(1, 2);
    assert.deepEqual(summarizeItems(win2.items), [1, 2]);
    assert.equal(win2.prevPage, null);
    assert.equal(win2.nextPage, 2);
    assert.deepEqual(win2.items[0], { type: 'page', page: 1, isCurrent: true });

    const win5 = buildPaginationWindow(3, 5);
    assert.deepEqual(summarizeItems(win5.items), [1, 2, 3, 4, 5]);
    assert.equal(win5.prevPage, 2);
    assert.equal(win5.nextPage, 4);

    const win7 = buildPaginationWindow(4, 7);
    assert.deepEqual(summarizeItems(win7.items), [1, 2, 3, 4, 5, 6, 7]);
    assert.equal(win7.prevPage, 3);
    assert.equal(win7.nextPage, 5);

    const win9Middle = buildPaginationWindow(5, 9);
    assert.deepEqual(
      summarizeItems(win9Middle.items),
      [1, 2, 3, 4, 5, 6, 7, 8, 9],
    );
  });

  it('handles start, middle, and end window boundaries on 21-page list', () => {
    const page1 = buildPaginationWindow(1, 21);
    assert.deepEqual(summarizeItems(page1.items), [1, 2, 3, '...', 21]);
    assert.equal(page1.prevPage, null);
    assert.equal(page1.nextPage, 2);

    const page4 = buildPaginationWindow(4, 21);
    assert.deepEqual(summarizeItems(page4.items), [
      1,
      2,
      3,
      4,
      5,
      6,
      '...',
      21,
    ]);
    assert.equal(page4.prevPage, 3);
    assert.equal(page4.nextPage, 5);

    // Avoids redundant ellipsis replacing single page 2
    const page5 = buildPaginationWindow(5, 21);
    assert.deepEqual(summarizeItems(page5.items), [
      1,
      2,
      3,
      4,
      5,
      6,
      7,
      '...',
      21,
    ]);

    const page6 = buildPaginationWindow(6, 21);
    assert.deepEqual(summarizeItems(page6.items), [
      1,
      '...',
      4,
      5,
      6,
      7,
      8,
      '...',
      21,
    ]);

    const page11 = buildPaginationWindow(11, 21);
    assert.deepEqual(summarizeItems(page11.items), [
      1,
      '...',
      9,
      10,
      11,
      12,
      13,
      '...',
      21,
    ]);
    assert.equal(page11.prevPage, 10);
    assert.equal(page11.nextPage, 12);
    assert.equal(page11.items.filter((item) => item.type === 'page').length, 7);
    assert.deepEqual(
      page11.items.filter((item) => item.type === 'page' && item.isCurrent),
      [{ type: 'page', page: 11, isCurrent: true }],
    );

    // Avoids redundant ellipsis replacing single page 20
    const page17 = buildPaginationWindow(17, 21);
    assert.deepEqual(summarizeItems(page17.items), [
      1,
      '...',
      15,
      16,
      17,
      18,
      19,
      20,
      21,
    ]);

    const page21 = buildPaginationWindow(21, 21);
    assert.deepEqual(summarizeItems(page21.items), [1, '...', 19, 20, 21]);
    assert.equal(page21.prevPage, 20);
    assert.equal(page21.nextPage, null);
  });

  it('never inserts an ellipsis that would replace only a single page number', () => {
    for (let total = 2; total <= 30; total += 1) {
      for (let current = 1; current <= total; current += 1) {
        const win = buildPaginationWindow(current, total);
        const pageItems = win.items.filter((item) => item.type === 'page');
        assert.ok(
          pageItems.length <= 9,
          `expected <= 9 page items for current=${current}, total=${total}, got ${pageItems.length}`,
        );
        for (let i = 0; i < win.items.length; i += 1) {
          const item = win.items[i];
          if (item.type === 'ellipsis') {
            const prev = win.items[i - 1];
            const next = win.items[i + 1];
            assert.equal(prev?.type, 'page');
            assert.equal(next?.type, 'page');
            if (prev?.type === 'page' && next?.type === 'page') {
              assert.ok(
                next.page - prev.page >= 3,
                `redundant ellipsis between ${prev.page} and ${next.page} (current=${current}, total=${total})`,
              );
            }
          }
        }
      }
    }
  });

  it('normalizes invalid or out-of-range currentPage inputs safely', () => {
    const zero = buildPaginationWindow(0, 10);
    assert.equal(zero.currentPage, 1);
    assert.equal(zero.prevPage, null);
    assert.equal(zero.nextPage, 2);

    const negative = buildPaginationWindow(-3, 10);
    assert.equal(negative.currentPage, 1);

    const nan = buildPaginationWindow(Number.NaN, 10);
    assert.equal(nan.currentPage, 1);

    const fractional = buildPaginationWindow(4.9, 10);
    assert.equal(fractional.currentPage, 4);

    const overflow = buildPaginationWindow(999, 10);
    assert.equal(overflow.currentPage, 10);
    assert.equal(overflow.prevPage, 9);
    assert.equal(overflow.nextPage, null);
    assert.deepEqual(summarizeItems(overflow.items), [1, '...', 8, 9, 10]);

    const posInf = buildPaginationWindow(Number.POSITIVE_INFINITY, 10);
    assert.equal(posInf.currentPage, 10);

    const negInf = buildPaginationWindow(Number.NEGATIVE_INFINITY, 10);
    assert.equal(negInf.currentPage, 1);
  });
});
