import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MobileTopicsBar } from '@/components/MobileTopicsBar';
import { buildProfileNextPageHref } from '@/components/ProfileView';
import { StarterPacksPaginationNav } from '@/components/StarterPacksDirectoryView';
import { TopicsHubPaginationNav } from '@/components/TopicsHubView';

describe('buildProfileNextPageHref', () => {
  it('returns crawlable /users/:id?page=N href for public unfiltered posts tab when hasMore is true', () => {
    assert.equal(
      buildProfileNextPageHref({
        userId: 'official_trends',
        isPrivate: false,
        activeTab: 'posts',
        loadedTab: 'posts',
        isFilteringActive: false,
        hasMore: true,
        baseOffset: 0,
        loadedCount: 24,
      }),
      '/users/official_trends?page=2',
    );

    assert.equal(
      buildProfileNextPageHref({
        userId: 'official_trends',
        isPrivate: false,
        activeTab: 'posts',
        loadedTab: 'posts',
        isFilteringActive: false,
        hasMore: true,
        baseOffset: 0,
        loadedCount: 48,
      }),
      '/users/official_trends?page=3',
    );

    assert.equal(
      buildProfileNextPageHref({
        userId: 'user with space',
        isPrivate: false,
        activeTab: 'posts',
        loadedTab: 'posts',
        isFilteringActive: false,
        hasMore: true,
        baseOffset: 0,
        loadedCount: 10,
      }),
      '/users/user%20with%20space?page=2',
    );
  });

  it('returns null when hasMore is false, profile is private, filters are active, or tab is not posts', () => {
    const base = {
      userId: 'official_trends',
      isPrivate: false,
      activeTab: 'posts' as const,
      loadedTab: 'posts' as const,
      isFilteringActive: false,
      hasMore: true,
      baseOffset: 0,
      loadedCount: 24,
    };

    assert.equal(buildProfileNextPageHref({ ...base, hasMore: false }), null);
    assert.equal(buildProfileNextPageHref({ ...base, isPrivate: true }), null);
    assert.equal(
      buildProfileNextPageHref({ ...base, isFilteringActive: true }),
      null,
    );
    assert.equal(
      buildProfileNextPageHref({
        ...base,
        activeTab: 'likes',
        loadedTab: 'likes',
      }),
      null,
    );
    assert.equal(
      buildProfileNextPageHref({
        ...base,
        activeTab: 'bookmarks',
        loadedTab: 'bookmarks',
      }),
      null,
    );
    assert.equal(
      buildProfileNextPageHref({
        ...base,
        activeTab: 'media',
        loadedTab: 'media',
      }),
      null,
    );
    assert.equal(
      buildProfileNextPageHref({
        ...base,
        activeTab: 'comments',
        loadedTab: 'comments',
      }),
      null,
    );
    assert.equal(
      buildProfileNextPageHref({
        ...base,
        activeTab: 'posts',
        loadedTab: 'likes',
      }),
      null,
    );
    assert.equal(buildProfileNextPageHref({ ...base, userId: null }), null);
  });
});

describe('TopicsHubPaginationNav', () => {
  it('renders windowed numeric page links, ellipses, aria-current, and prev/next rels', () => {
    const html = renderToStaticMarkup(
      React.createElement(TopicsHubPaginationNav, {
        currentPage: 6,
        totalPages: 11,
        onChangePage: () => {},
      }),
    );

    assert.ok(html.includes('aria-label="分页导航"'));
    assert.ok(html.includes('href="/topics?page=5" rel="prev"'));
    assert.ok(html.includes('href="/topics?page=7" rel="next"'));
    assert.ok(html.includes('href="/topics" aria-label="第 1 页"'));
    assert.ok(html.includes('href="/topics?page=4" aria-label="第 4 页"'));
    assert.ok(html.includes('href="/topics?page=5" aria-label="第 5 页"'));
    assert.ok(html.includes('aria-current="page"'));
    assert.ok(html.includes('>6</span>'));
    assert.ok(html.includes('href="/topics?page=7" aria-label="第 7 页"'));
    assert.ok(html.includes('href="/topics?page=8" aria-label="第 8 页"'));
    assert.ok(html.includes('href="/topics?page=11" aria-label="第 11 页"'));
    assert.ok(html.includes('aria-hidden="true"'));
    assert.ok(html.includes('…'));
  });

  it('returns empty markup when totalPages <= 1', () => {
    const html = renderToStaticMarkup(
      React.createElement(TopicsHubPaginationNav, {
        currentPage: 1,
        totalPages: 1,
        onChangePage: () => {},
      }),
    );
    assert.equal(html, '');
  });
});

describe('StarterPacksPaginationNav', () => {
  it('renders windowed numeric page links, ellipses, aria-current, and prev/next rels', () => {
    const html = renderToStaticMarkup(
      React.createElement(StarterPacksPaginationNav, {
        currentPage: 6,
        totalPages: 11,
        onChangePage: () => {},
      }),
    );

    assert.ok(html.includes('aria-label="分页导航"'));
    assert.ok(html.includes('data-testid="starter-packs-pagination"'));
    assert.ok(html.includes('href="/starter-packs?page=5" rel="prev"'));
    assert.ok(html.includes('href="/starter-packs?page=7" rel="next"'));
    assert.ok(html.includes('href="/starter-packs" aria-label="第 1 页"'));
    assert.ok(
      html.includes('href="/starter-packs?page=4" aria-label="第 4 页"'),
    );
    assert.ok(
      html.includes('href="/starter-packs?page=5" aria-label="第 5 页"'),
    );
    assert.ok(html.includes('aria-current="page"'));
    assert.ok(html.includes('>6</span>'));
    assert.ok(
      html.includes('href="/starter-packs?page=7" aria-label="第 7 页"'),
    );
    assert.ok(
      html.includes('href="/starter-packs?page=8" aria-label="第 8 页"'),
    );
    assert.ok(
      html.includes('href="/starter-packs?page=11" aria-label="第 11 页"'),
    );
    assert.ok(html.includes('aria-hidden="true"'));
    assert.ok(html.includes('…'));
  });

  it('returns empty markup when totalPages <= 1', () => {
    const html = renderToStaticMarkup(
      React.createElement(StarterPacksPaginationNav, {
        currentPage: 1,
        totalPages: 1,
        onChangePage: () => {},
      }),
    );
    assert.equal(html, '');
  });
});

describe('MobileTopicsBar', () => {
  it('renders a crawlable /starter-packs anchor alongside /topics and discover trigger', () => {
    const html = renderToStaticMarkup(
      React.createElement(MobileTopicsBar, {
        topics: [{ tag: 'TypeScript', postsCount: 12, heatScore: 42 }],
        loading: false,
        activeTag: '',
        sort: 'latest',
        onSelectTag: () => {},
        onOpenTopicsIndex: () => {},
        onOpenStarterPacks: () => {},
        onOpenDiscover: () => {},
      }),
    );

    assert.ok(html.includes('href="/starter-packs"'));
    assert.ok(html.includes('data-testid="mobile-starter-packs-link"'));
    assert.ok(html.includes('href="/topics"'));
    assert.ok(html.includes('data-testid="mobile-topics-directory-link"'));
    assert.ok(html.includes('data-testid="mobile-discover-trigger"'));
  });
});
