import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  isCommentSortRequestActive,
  resolveCommentSortAction,
} from '@/lib/commentSortState';

describe('resolveCommentSortAction', () => {
  it('returns noop when post is not loaded', () => {
    assert.equal(
      resolveCommentSortAction({
        hasPost: false,
        isAuthenticated: true,
        committedSort: 'oldest',
        pendingSort: null,
        nextSort: 'newest',
      }),
      'noop',
    );
  });

  it('requires auth when a guest clicks following_first', () => {
    assert.equal(
      resolveCommentSortAction({
        hasPost: true,
        isAuthenticated: false,
        committedSort: 'oldest',
        pendingSort: null,
        nextSort: 'following_first',
      }),
      'require_auth',
    );
  });

  it('allows retrying the failed target sort because committedSort was not mutated', () => {
    assert.equal(
      resolveCommentSortAction({
        hasPost: true,
        isAuthenticated: true,
        committedSort: 'oldest',
        pendingSort: null,
        nextSort: 'newest',
      }),
      'fetch',
    );
  });

  it('returns noop when clicking the already-pending target sort or idle committed sort', () => {
    assert.equal(
      resolveCommentSortAction({
        hasPost: true,
        isAuthenticated: true,
        committedSort: 'oldest',
        pendingSort: 'newest',
        nextSort: 'newest',
      }),
      'noop',
    );
    assert.equal(
      resolveCommentSortAction({
        hasPost: true,
        isAuthenticated: true,
        committedSort: 'oldest',
        pendingSort: null,
        nextSort: 'oldest',
      }),
      'noop',
    );
  });

  it('cancels an in-flight sort switch when clicking back to the committed sort', () => {
    assert.equal(
      resolveCommentSortAction({
        hasPost: true,
        isAuthenticated: true,
        committedSort: 'oldest',
        pendingSort: 'newest',
        nextSort: 'oldest',
      }),
      'cancel_pending',
    );
  });

  it('starts a new fetch when switching to a third sort while another is pending', () => {
    assert.equal(
      resolveCommentSortAction({
        hasPost: true,
        isAuthenticated: true,
        committedSort: 'oldest',
        pendingSort: 'newest',
        nextSort: 'following_first',
      }),
      'fetch',
    );
  });
});

describe('isCommentSortRequestActive', () => {
  it('returns true only when both postId and sort sequence match', () => {
    assert.equal(isCommentSortRequestActive('post-1', 'post-1', 2, 2), true);
    assert.equal(isCommentSortRequestActive('post-2', 'post-1', 2, 2), false);
    assert.equal(isCommentSortRequestActive('post-1', 'post-1', 3, 2), false);
    assert.equal(isCommentSortRequestActive('post-2', 'post-1', 3, 2), false);
  });
});
