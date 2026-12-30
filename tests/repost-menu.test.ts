import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { LazyRepostMenu } from '@/components/LazyActionMenu';
import { RepostMenu, shouldConfirmRepost } from '@/components/RepostMenu';
import type { PostItem } from '@/lib/api';
import {
  resetDisplayPreferencesStateForTests,
  syncActiveDisplayPreferencesUser,
} from '@/lib/displayPreferences';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

function makePost(overrides: Partial<PostItem> = {}): PostItem {
  return {
    id: 'post-repost-1',
    content: '这是一条用于转发确认测试的动态',
    imageUrl: '',
    images: [],
    tags: [],
    mentions: [],
    createdAt: '2026-12-29T10:00:00.000Z',
    updatedAt: '2026-12-29T10:00:00.000Z',
    editedAt: null,
    visibility: 'public',
    replyPolicy: 'everyone',
    canReply: true,
    canQuote: true,
    viewsCount: 0,
    likesCount: 0,
    bookmarksCount: 0,
    commentsCount: 0,
    sharesCount: 0,
    repostsCount: 2,
    quotesCount: 1,
    likedByMe: false,
    bookmarkedByMe: false,
    repostedByMe: false,
    quotedPost: null,
    isPinned: false,
    isSensitive: false,
    contentWarning: '',
    poll: null,
    author: {
      id: 'author-1',
      nickname: '测试作者',
      avatarSeed: 'seed-1',
      avatarUrl: '',
      isOfficial: false,
    },
    ...overrides,
  };
}

afterEach(() => {
  resetDisplayPreferencesStateForTests();
  syncActiveDisplayPreferencesUser(null);
});

describe('RepostMenu optional confirmation dialog behavior', () => {
  it('only requires confirmation for positive repost on public posts when confirmBeforeRepost is enabled', () => {
    assert.equal(shouldConfirmRepost(false, false, true), true);
    assert.equal(shouldConfirmRepost(false, false, false), false);
    // Already reposted (取消转发) bypasses confirmation
    assert.equal(shouldConfirmRepost(true, false, true), false);
    assert.equal(shouldConfirmRepost(true, false, false), false);
    // Followers-only posts cannot be reposted
    assert.equal(shouldConfirmRepost(false, true, true), false);
    assert.equal(shouldConfirmRepost(true, true, true), false);
  });

  it('renders one-click repost and undo repost menu items without prematurely mounting ConfirmDialog', () => {
    syncActiveDisplayPreferencesUser({
      id: 'user-repost-confirm',
      confirmBeforeRepost: true,
    });

    const unRepostedHtml = renderToStaticMarkup(
      React.createElement(RepostMenu, {
        post: makePost({ id: 'post-r1', repostedByMe: false }),
        defaultOpen: true,
      }),
    );
    assert.match(unRepostedHtml, /data-testid="repost-trigger-post-r1"/);
    assert.match(unRepostedHtml, /data-testid="repost-action-post-r1"/);
    assert.match(unRepostedHtml, />一键转发</);
    assert.match(unRepostedHtml, /data-testid="quote-action-post-r1"/);
    assert.match(unRepostedHtml, />引用转发</);
    assert.doesNotMatch(
      unRepostedHtml,
      /data-testid="confirm-repost-dialog-post-r1"/,
    );

    const repostedHtml = renderToStaticMarkup(
      React.createElement(RepostMenu, {
        post: makePost({ id: 'post-r2', repostedByMe: true }),
        defaultOpen: true,
      }),
    );
    assert.match(repostedHtml, /data-testid="repost-action-post-r2"/);
    assert.match(repostedHtml, />取消转发</);

    const lazyHtml = renderToStaticMarkup(
      React.createElement(LazyRepostMenu, {
        post: makePost({ id: 'post-r3', repostedByMe: false }),
      }),
    );
    assert.match(lazyHtml, /data-testid="repost-trigger-post-r3"/);
  });

  it('mounts ConfirmDialog outside the dropdown menu block with LazyDialogBoundary so closing the menu in LazyRepostMenu keeps the dialog alive', () => {
    const source = fs.readFileSync(
      path.join(repoRoot, 'client/src/components/RepostMenu.tsx'),
      'utf8',
    );
    assert.match(source, /useConfirmBeforeRepost/);
    assert.match(source, /<LazyDialogBoundary[\s\S]*?<LazyConfirmDialog/);
    assert.doesNotMatch(
      source,
      /^import\s+\{[^}]*ConfirmDialog[^}]*\}\s+from\s+['"]@\/components\/ConfirmDialog['"]/m,
      'RepostMenu.tsx must lazy-load ConfirmDialog rather than statically importing it',
    );

    const menuBlockEndIdx = source.indexOf('{confirmRepostOpen && (');
    const openMenuStartIdx = source.indexOf('{open && (');
    assert.ok(openMenuStartIdx > -1 && menuBlockEndIdx > openMenuStartIdx);
  });
});
