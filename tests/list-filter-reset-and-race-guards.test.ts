import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  isLatestActiveRequest,
  resolveFeedFilterResetHandler,
} from '@/lib/requestSeqGuard';

describe('resolveFeedFilterResetHandler', () => {
  it('selects clearFeedFiltersPreserveList when activeListId is non-empty', () => {
    const calls: string[] = [];
    const clearFeedFiltersPreserveList = () => {
      calls.push('preserve-list');
    };
    const resetAllFilters = () => {
      calls.push('reset-all');
    };

    const handler = resolveFeedFilterResetHandler('list-123', {
      clearFeedFiltersPreserveList,
      resetAllFilters,
    });
    assert.equal(handler, clearFeedFiltersPreserveList);
    handler();
    assert.deepEqual(calls, ['preserve-list']);
  });

  it('selects resetAllFilters when activeListId is empty (global feed)', () => {
    const calls: string[] = [];
    const clearFeedFiltersPreserveList = () => {
      calls.push('preserve-list');
    };
    const resetAllFilters = () => {
      calls.push('reset-all');
    };

    const handler = resolveFeedFilterResetHandler('', {
      clearFeedFiltersPreserveList,
      resetAllFilters,
    });
    assert.equal(handler, resetAllFilters);
    handler();
    assert.deepEqual(calls, ['reset-all']);
  });
});

describe('isLatestActiveRequest', () => {
  it('returns true only when active and sequence matches latest', () => {
    assert.equal(isLatestActiveRequest(3, 3, true), true);
    assert.equal(isLatestActiveRequest(4, 3, true), false);
    assert.equal(isLatestActiveRequest(3, 3, false), false);
    assert.equal(isLatestActiveRequest(4, 3, false), false);
  });

  it('prevents stale success, error, and finally branches from overwriting latest state', async () => {
    const pending: Array<{
      targetId: string;
      resolve: (items: string[]) => void;
      reject: (err: Error) => void;
    }> = [];

    let open = true;
    let activeTargetId: string | null = null;
    let seq = 0;
    let items: string[] = [];
    let error: string | null = null;
    let loading = false;

    const load = async (targetId: string) => {
      const requestSeq = ++seq;
      items = [];
      loading = true;
      error = null;
      try {
        const res = await new Promise<string[]>((resolve, reject) => {
          pending.push({ targetId, resolve, reject });
        });
        if (
          !isLatestActiveRequest(
            seq,
            requestSeq,
            open && activeTargetId === targetId,
          )
        ) {
          return;
        }
        items = res;
      } catch (err) {
        if (
          !isLatestActiveRequest(
            seq,
            requestSeq,
            open && activeTargetId === targetId,
          )
        ) {
          return;
        }
        error = err instanceof Error ? err.message : 'failed';
        items = [];
      } finally {
        if (
          isLatestActiveRequest(
            seq,
            requestSeq,
            open && activeTargetId === targetId,
          )
        ) {
          loading = false;
        }
      }
    };

    // Start slow request for target A, then switch to target B
    activeTargetId = 'target-A';
    const reqA = load('target-A');
    assert.equal(loading, true);

    activeTargetId = 'target-B';
    const reqB = load('target-B');
    assert.equal(loading, true);
    assert.deepEqual(items, []);

    // Target B resolves first
    pending[1].resolve(['member-B1', 'member-B2']);
    await reqB;
    assert.deepEqual(items, ['member-B1', 'member-B2']);
    assert.equal(loading, false);
    assert.equal(error, null);

    // Stale target A resolves later -> must be ignored
    pending[0].resolve(['member-A1']);
    await reqA;
    assert.deepEqual(items, ['member-B1', 'member-B2']);
    assert.equal(loading, false);
    assert.equal(error, null);

    // Start request C, then switch to D; C fails while D is still loading -> D must stay loading without C's error
    activeTargetId = 'target-C';
    const reqC = load('target-C');
    activeTargetId = 'target-D';
    const reqD = load('target-D');

    pending[2].reject(new Error('stale failure'));
    await reqC;
    assert.equal(loading, true);
    assert.equal(error, null);
    assert.deepEqual(items, []);

    // Close dialog before D finishes -> D's response must be discarded
    open = false;
    seq += 1;
    loading = false;
    pending[3].resolve(['member-D1']);
    await reqD;
    assert.deepEqual(items, []);
    assert.equal(loading, false);
    assert.equal(error, null);
  });
});
