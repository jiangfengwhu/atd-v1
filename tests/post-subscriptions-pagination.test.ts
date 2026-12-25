import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { PostSubscribedAccountItem } from '@/lib/api';
import {
  mergeSubscribedAccountsPage,
  POST_SUBSCRIPTIONS_PAGE_SIZE,
  removeSubscribedAccount,
} from '@/lib/postSubscriptionsPagination';

function makeAccount(index: number): PostSubscribedAccountItem {
  return {
    id: `user_${index}`,
    nickname: `创作者 ${index}`,
    avatarSeed: `seed_${index}`,
    avatarUrl: '',
    bio: `简介 ${index}`,
    isOfficial: false,
    postSubscriptionPolicy: 'followers',
    isSubscriptionDisabled: false,
    followedAt: '2026-06-15T10:00:00.000Z',
  };
}

describe('postSubscriptionsPagination', () => {
  it('merges paginated pages without duplicates and tracks exhaustion accurately', () => {
    const page1 = Array.from({ length: POST_SUBSCRIPTIONS_PAGE_SIZE }, (_, i) =>
      makeAccount(i + 1),
    );
    const firstMerge = mergeSubscribedAccountsPage([], page1, 65);
    assert.equal(firstMerge.accounts.length, 50);
    assert.equal(firstMerge.total, 65);
    assert.equal(firstMerge.exhausted, false);

    // Page 2 contains an overlapping item (user_50) plus remaining 15 new items
    const page2 = [
      makeAccount(50),
      ...Array.from({ length: 15 }, (_, i) => makeAccount(51 + i)),
    ];
    const secondMerge = mergeSubscribedAccountsPage(
      firstMerge.accounts,
      page2,
      65,
    );
    assert.equal(secondMerge.accounts.length, 65);
    assert.equal(secondMerge.total, 65);
    assert.equal(secondMerge.exhausted, true);
    assert.equal(
      new Set(secondMerge.accounts.map((a) => a.id)).size,
      secondMerge.accounts.length,
    );
  });

  it('marks pagination exhausted when server returns an empty or duplicate-only page', () => {
    const existing = [makeAccount(1), makeAccount(2)];
    const emptyMerge = mergeSubscribedAccountsPage(existing, [], 10);
    assert.equal(emptyMerge.accounts.length, 2);
    assert.equal(emptyMerge.exhausted, true);

    const dupMerge = mergeSubscribedAccountsPage(
      existing,
      [makeAccount(1), makeAccount(2)],
      10,
    );
    assert.equal(dupMerge.accounts.length, 2);
    assert.equal(dupMerge.exhausted, true);
  });

  it('keeps loaded count and total aligned when unsubscribing before loading the next page', () => {
    const page1 = Array.from({ length: 50 }, (_, i) => makeAccount(i + 1));
    const afterRemove = removeSubscribedAccount(page1, 65, 'user_10');
    assert.equal(afterRemove.accounts.length, 49);
    assert.equal(afterRemove.total, 64);
    assert.ok(!afterRemove.accounts.some((a) => a.id === 'user_10'));

    // Removing a non-existent id is a no-op
    const noopRemove = removeSubscribedAccount(
      afterRemove.accounts,
      afterRemove.total,
      'user_missing',
    );
    assert.equal(noopRemove.accounts.length, 49);
    assert.equal(noopRemove.total, 64);

    // Next page fetched at offset=49 brings remaining 15 items with total=64
    const page2 = Array.from({ length: 15 }, (_, i) => makeAccount(51 + i));
    const merged = mergeSubscribedAccountsPage(afterRemove.accounts, page2, 64);
    assert.equal(merged.accounts.length, 64);
    assert.equal(merged.total, 64);
    assert.equal(merged.exhausted, true);
  });
});
