import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PostPollCard } from '@/components/PostPollCard';
import type { PollSummary } from '@/lib/apiTypes';

function makePoll(overrides: Partial<PollSummary> = {}): PollSummary {
  return {
    id: 'poll-hide-totals-1',
    multiple: false,
    hideTotals: true,
    expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    expired: false,
    votesCount: 2,
    votersCount: 2,
    voted: true,
    ownOptionIds: ['opt-0'],
    options: [
      { id: 'opt-0', position: 0, label: '方案 A', votesCount: null },
      { id: 'opt-1', position: 1, label: '方案 B', votesCount: null },
    ],
    ...overrides,
  };
}

test('PostPollCard hides progress bars, counts, and percentages when hideTotals is active after voting', () => {
  const html = renderToStaticMarkup(
    React.createElement(PostPollCard, {
      postId: 'post-1',
      poll: makePoll(),
      isAuthenticated: true,
    }),
  );

  assert.match(html, /data-testid="post-poll-results-post-1"/);
  assert.match(html, /方案 A/);
  assert.match(html, /方案 B/);
  assert.match(html, /已选/);
  assert.match(html, /截止后公开票数/);
  assert.match(html, /data-testid="poll-hide-totals-notice-post-1"/);
  assert.doesNotMatch(html, /role="progressbar"/);
  assert.doesNotMatch(html, /\d+\s*票/);
  assert.doesNotMatch(html, /\d+%/);
  assert.doesNotMatch(html, /NaN/);
});

test('PostPollCard safely renders expired hidden-totals poll with null counts and offers refresh button without NaN%', () => {
  const html = renderToStaticMarkup(
    React.createElement(PostPollCard, {
      postId: 'post-2',
      poll: makePoll({
        expiresAt: new Date(Date.now() - 60_000).toISOString(),
        expired: true,
      }),
      isAuthenticated: true,
    }),
  );

  assert.match(html, /data-testid="poll-refresh-results-button-post-2"/);
  assert.match(html, /查看最终结果/);
  assert.doesNotMatch(html, /role="progressbar"/);
  assert.doesNotMatch(html, /NaN/);
});

test('PostPollCard reveals progress bars, counts, and percentages once expired poll has numeric option counts', () => {
  const html = renderToStaticMarkup(
    React.createElement(PostPollCard, {
      postId: 'post-3',
      poll: makePoll({
        expiresAt: new Date(Date.now() - 60_000).toISOString(),
        expired: true,
        votesCount: 4,
        votersCount: 4,
        options: [
          { id: 'opt-0', position: 0, label: '方案 A', votesCount: 3 },
          { id: 'opt-1', position: 1, label: '方案 B', votesCount: 1 },
        ],
      }),
      isAuthenticated: true,
    }),
  );

  assert.match(html, /role="progressbar"/);
  assert.match(html, /3 票/);
  assert.match(html, /75%/);
  assert.match(html, /1 票/);
  assert.match(html, /25%/);
  assert.doesNotMatch(html, /截止后公开票数/);
  assert.doesNotMatch(html, /NaN/);
});
