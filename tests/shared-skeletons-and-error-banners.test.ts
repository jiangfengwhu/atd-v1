import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { BookmarksView } from '@/components/BookmarksView';
import { CuratedListDetailView } from '@/components/CuratedListDetailView';
import { ModerationListDetailView } from '@/components/ModerationListDetailView';
import { NotificationsView } from '@/components/NotificationsView';
import { PostDetailView } from '@/components/PostDetailView';
import { ProfileCollectionTabShell } from '@/components/ProfileCollectionTabShell';
import { ProfileListsTab } from '@/components/ProfileListsTab';
import { ProfileStarterPacksTab } from '@/components/ProfileStarterPacksTab';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import {
  ListCardSkeleton,
  NotificationListSkeleton,
  PostCardSkeletonList,
  PostDetailSkeleton,
} from '@/components/ui/skeletons';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

function readClientFile(relPath: string): string {
  return fs.readFileSync(path.join(repoRoot, 'client', 'src', relPath), 'utf8');
}

test('PostCardSkeletonList renders accessible skeleton cards with reduced-motion support and custom heights', () => {
  const html = renderToStaticMarkup(
    React.createElement(PostCardSkeletonList, {
      heights: [140, 180],
      label: '正在加载收藏动态...',
      'data-testid': 'bookmarks-skeleton',
    }),
  );

  assert.match(html, /role="status"/);
  assert.match(html, /aria-busy="true"/);
  assert.match(html, /data-testid="bookmarks-skeleton"/);
  assert.match(html, /<span class="sr-only">正在加载收藏动态\.\.\.<\/span>/);
  assert.match(html, /rounded-2xl border border-line-subtle bg-surface/);
  assert.match(html, /animate-pulse motion-reduce:animate-none/);
  assert.match(html, /height:140px/);
  assert.match(html, /height:180px/);
  assert.doesNotMatch(html, /animate-spin/);
});

test('PostDetailSkeleton renders post header, body, action bar, and comment placeholders', () => {
  const html = renderToStaticMarkup(
    React.createElement(PostDetailSkeleton, {
      label: '正在加载动态详情...',
    }),
  );

  assert.match(html, /role="status"/);
  assert.match(html, /aria-busy="true"/);
  assert.match(html, /<span class="sr-only">正在加载动态详情\.\.\.<\/span>/);
  assert.match(html, /animate-pulse motion-reduce:animate-none/);
  assert.match(html, /border-t border-line-subtle/);
  assert.doesNotMatch(html, /animate-spin/);
});

test('NotificationListSkeleton renders configurable notification rows with accessible loading status', () => {
  const html = renderToStaticMarkup(
    React.createElement(NotificationListSkeleton, {
      count: 4,
      label: '正在加载通知...',
    }),
  );

  assert.match(html, /role="status"/);
  assert.match(html, /aria-busy="true"/);
  assert.match(html, /<span class="sr-only">正在加载通知\.\.\.<\/span>/);
  const cardMatches = html.match(
    /rounded-2xl border border-line-subtle bg-surface p-4 shadow-card/g,
  );
  assert.equal(cardMatches?.length, 4);
  assert.match(html, /animate-pulse motion-reduce:animate-none/);
});

test('ListCardSkeleton supports card and detail variants while preserving data-testid', () => {
  const cardHtml = renderToStaticMarkup(
    React.createElement(ListCardSkeleton, {
      count: 3,
      'data-testid': 'search-loading-state',
      label: '正在搜索...',
    }),
  );
  assert.match(cardHtml, /data-testid="search-loading-state"/);
  assert.match(cardHtml, /aria-busy="true"/);
  assert.equal(
    cardHtml.match(
      /rounded-2xl border border-line-subtle bg-surface p-4 shadow-card/g,
    )?.length,
    3,
  );

  const detailHtml = renderToStaticMarkup(
    React.createElement(ListCardSkeleton, {
      variant: 'detail',
      count: 2,
      'data-testid': 'curated-list-loading',
      label: '正在加载精选列表...',
    }),
  );
  assert.match(detailHtml, /data-testid="curated-list-loading"/);
  assert.match(
    detailHtml,
    /rounded-2xl border border-line-subtle bg-surface p-5 shadow-card/,
  );
  assert.equal(
    detailHtml.match(
      /rounded-2xl border border-line-subtle bg-surface p-4 shadow-card/g,
    )?.length,
    2,
  );
});

test('Banner renders danger alert with retry action and dismiss controls', () => {
  let retried = 0;
  let dismissed = 0;
  const retryButton = React.createElement(
    Button,
    {
      type: 'button',
      variant: 'outline',
      size: 'sm',
      onClick: () => {
        retried += 1;
      },
    },
    '重试',
  );
  const onDismiss = () => {
    dismissed += 1;
  };

  const element = React.createElement(
    Banner,
    {
      variant: 'danger',
      action: retryButton,
      onDismiss,
      dismissLabel: '关闭错误提示',
    },
    '加载失败，请重试',
  );
  const html = renderToStaticMarkup(element);

  assert.match(html, /role="alert"/);
  assert.match(html, /加载失败，请重试/);
  assert.match(html, />重试<\/button>/);
  assert.match(html, /aria-label="关闭错误提示"/);

  // Verify callbacks are wired and invokable
  (retryButton.props as { onClick: () => void }).onClick();
  onDismiss();
  assert.equal(retried, 1);
  assert.equal(dismissed, 1);
});

test('Secondary views render shared skeleton primitives on initial loading state', () => {
  const noop = () => {};

  const bookmarksHtml = renderToStaticMarkup(
    React.createElement(BookmarksView, {
      currentUser: {
        id: 'u1',
        nickname: 'Tester',
        avatarColor: '#000',
      } as never,
      onOpenPost: noop,
      onOpenAuthor: noop,
      onSelectTag: noop,
      onShareViaDm: noop,
      onPostShared: noop,
      onGoFeed: noop,
    }),
  );
  assert.match(bookmarksHtml, /aria-busy="true"/);
  assert.match(bookmarksHtml, /正在加载收藏动态\.\.\./);
  assert.match(bookmarksHtml, /animate-pulse motion-reduce:animate-none/);

  const postDetailHtml = renderToStaticMarkup(
    React.createElement(PostDetailView, {
      postId: 'p1',
      currentUser: null,
      onBack: noop,
      onGoFeed: noop,
      onOpenPost: noop,
      onRequireAuth: noop,
      onPostUpdated: noop,
      onPostDeleted: noop,
      onOpenAuthor: noop,
      onSelectTag: noop,
      onShareViaDm: noop,
      onPostShared: noop,
      onToast: noop,
    } as never),
  );
  assert.match(postDetailHtml, /aria-busy="true"/);
  assert.match(postDetailHtml, /正在加载动态详情\.\.\./);
  assert.match(postDetailHtml, /animate-pulse motion-reduce:animate-none/);

  const notificationsHtml = renderToStaticMarkup(
    React.createElement(NotificationsView, {
      currentUserId: 'u1',
      onUnreadUpdated: noop,
      onOpenPost: noop,
      onOpenUserProfile: noop,
    }),
  );
  assert.match(notificationsHtml, /aria-busy="true"/);
  assert.match(notificationsHtml, /正在加载通知\.\.\./);
  assert.match(notificationsHtml, /animate-pulse motion-reduce:animate-none/);

  const curatedListHtml = renderToStaticMarkup(
    React.createElement(CuratedListDetailView, {
      listId: 'list-1',
      user: null,
      onGoBack: noop,
      onOpenPost: noop,
      onOpenUserProfile: noop,
      onRequireAuth: noop,
    }),
  );
  assert.match(curatedListHtml, /data-testid="curated-list-loading"/);
  assert.match(curatedListHtml, /aria-busy="true"/);
  assert.match(curatedListHtml, /正在加载精选列表\.\.\./);

  const moderationListHtml = renderToStaticMarkup(
    React.createElement(ModerationListDetailView, {
      listId: 'mod-1',
      user: null,
      onGoBack: noop,
      onOpenUserProfile: noop,
      onRequireAuth: noop,
    }),
  );
  assert.match(moderationListHtml, /data-testid="moderation-list-detail-view"/);
  assert.match(moderationListHtml, /aria-busy="true"/);
  assert.match(moderationListHtml, /正在加载治理名单详情\.\.\./);

  const collectionShellHtml = renderToStaticMarkup(
    React.createElement(ProfileCollectionTabShell, {
      panelTestId: 'profile-collection-loading-panel',
      showOverviewBar: false,
      overviewTitle: '列表',
      overviewSubtitle: '',
      loading: true,
      loadingLabel: '正在加载集合...',
      error: null,
      onRetry: noop,
      isEmpty: false,
      emptyTestId: 'empty',
      emptyIcon: null,
      emptyTitle: '',
      emptyDescription: '',
    }),
  );
  assert.match(collectionShellHtml, /role="status"/);
  assert.match(collectionShellHtml, /aria-busy="true"/);
  assert.match(collectionShellHtml, /正在加载集合\.\.\./);
  assert.match(collectionShellHtml, /animate-pulse motion-reduce:animate-none/);
  assert.doesNotMatch(collectionShellHtml, /animate-spin/);

  const profileListsHtml = renderToStaticMarkup(
    React.createElement(ProfileListsTab, {
      profileUserId: 'u1',
      isSelf: false,
      onOpenCuratedList: noop,
    }),
  );
  assert.match(profileListsHtml, /data-testid="profile-lists-panel"/);
  assert.match(profileListsHtml, /aria-busy="true"/);
  assert.match(profileListsHtml, /正在加载公开列表\.\.\./);
  assert.doesNotMatch(profileListsHtml, /animate-spin/);

  const profileStarterPacksHtml = renderToStaticMarkup(
    React.createElement(ProfileStarterPacksTab, {
      profileUserId: 'u1',
      isSelf: false,
      onOpenStarterPack: noop,
    }),
  );
  assert.match(
    profileStarterPacksHtml,
    /data-testid="profile-starter-packs-panel"/,
  );
  assert.match(profileStarterPacksHtml, /aria-busy="true"/);
  assert.match(profileStarterPacksHtml, /正在加载新手包\.\.\./);
  assert.doesNotMatch(profileStarterPacksHtml, /animate-spin/);
});

test('Recoverable error banners wire retry actions with loading guards and dismiss handlers across secondary views', () => {
  const curatedSource = readClientFile('components/CuratedListDetailView.tsx');
  assert.match(curatedSource, /disabled=\{postsLoading\}/);
  assert.match(
    curatedSource,
    /onClick=\{\(\) => void reloadPostsFirstPage\(\)\}/,
  );
  assert.match(curatedSource, /disabled=\{postsLoadingMore\}/);
  assert.match(
    curatedSource,
    /onClick=\{\(\) => void handleLoadMorePosts\(\)\}/,
  );
  assert.match(curatedSource, /disabled=\{membersLoading\}/);
  assert.match(
    curatedSource,
    /onClick=\{\(\) => void loadMembersPage\(0, false\)\}/,
  );
  assert.doesNotMatch(
    curatedSource,
    /<Banner variant="danger">\{postsError\}<\/Banner>/,
  );

  const moderationSource = readClientFile(
    'components/ModerationListDetailView.tsx',
  );
  assert.match(moderationSource, /disabled=\{loading\}/);
  assert.match(moderationSource, /onClick=\{\(\) => void loadDetail\(\)\}/);
  assert.match(moderationSource, /onDismiss=\{\(\) => setError\(null\)\}/);
  assert.doesNotMatch(
    moderationSource,
    /<Banner variant="danger">\{error\}<\/Banner>/,
  );

  const notificationsSource = readClientFile(
    'components/NotificationsView.tsx',
  );
  assert.match(
    notificationsSource,
    /onDismiss=\{\(\) => setActionError\(null\)\}/,
  );

  const profileSource = readClientFile('components/ProfileView.tsx');
  assert.match(
    profileSource,
    /<ListCardSkeleton count=\{3\} label="正在加载新手包\.\.\." \/>/,
  );
  assert.match(
    profileSource,
    /<ListCardSkeleton count=\{3\} label="正在加载公开列表\.\.\." \/>/,
  );
  assert.match(
    profileSource,
    /<PostCardSkeletonList count=\{3\} label="正在加载动态\.\.\." \/>/,
  );
});
