import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import {
  buildFeedBrowserUrl,
  buildFeedHref,
  buildSearchBrowserUrl,
  buildTopicHref,
  buildTopicsIndexHref,
  buildUserHref,
  NON_INDEXABLE_FEED_FILTER_PARAMS as CLIENT_NON_INDEXABLE_FEED_FILTER_PARAMS,
  NON_INDEXABLE_USER_FILTER_PARAMS as CLIENT_NON_INDEXABLE_USER_FILTER_PARAMS,
  DEFAULT_INDEX_ROBOTS,
  getBrowserUrlForView,
  hasNonIndexableProfileSearch,
  NOINDEX_FOLLOW_ROBOTS,
  NOINDEX_ROBOTS,
  parseRouteLocation,
  resolveCanonicalPath,
  resolvePaginationLinks,
  resolveRobotsDirective,
} from '../client/src/lib/routes';
import {
  NON_INDEXABLE_FEED_FILTER_PARAMS,
  NON_INDEXABLE_USER_FILTER_PARAMS,
} from '../shared/feed-seo-filters';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import {
  NON_INDEXABLE_FEED_FILTER_PARAMS as EDGE_NON_INDEXABLE_FEED_FILTER_PARAMS,
  NON_INDEXABLE_USER_FILTER_PARAMS as EDGE_NON_INDEXABLE_USER_FILTER_PARAMS,
  hasNonIndexableFeedQuery,
  hasNonIndexableUserQuery,
} from '../src/lib/edge-seo';
import {
  parsePostSearchQuery,
  parseSearchDateBound,
} from '../src/lib/search-query';
import { postRoutes } from '../src/routes/posts';
import type { AppEnv } from '../src/types';

describe('frontend route search & filter encoding/decoding', () => {
  it('preserves existing URL shapes when no search or filter params are set', () => {
    assert.equal(buildFeedHref(), '/');
    assert.equal(buildFeedHref({ sort: 'latest', page: 1 }), '/');
    assert.equal(buildFeedHref({ sort: 'hot' }), '/?sort=hot');
    assert.equal(buildFeedHref({ tag: 'Rust' }), '/topics/Rust');
    assert.equal(
      buildTopicHref('Rust', { sort: 'hot', page: 2 }),
      '/topics/Rust?sort=hot&page=2',
    );
    assert.equal(buildTopicHref('AI', { lang: 'en' }), '/topics/AI?lang=en');
    assert.equal(
      buildTopicHref('AI', { sort: 'hot', lang: ' JA ', page: 2 }),
      '/topics/AI?sort=hot&lang=ja&page=2',
    );
    assert.equal(buildTopicHref('AI', { lang: '   ' }), '/topics/AI');
    const langAllBrowserUrl = buildFeedBrowserUrl({
      sort: 'latest',
      lang: 'ALL',
    });
    assert.equal(langAllBrowserUrl, '/?lang=all');
    const parsedLangAll = parseRouteLocation('/', '?lang=ALL');
    assert.equal(parsedLangAll.lang, 'all');
  });

  it('encodes and decodes q, author, since, until, tag, sort, and page', () => {
    const href = buildFeedHref({
      tag: '架构',
      sort: 'hot',
      q: 'from:Alice "edge cache"',
      author: 'Alice',
      since: '2026-05-01',
      until: '2026-05-31',
      page: 3,
    });
    const url = new URL(href, 'https://example.com');
    assert.equal(url.pathname, `/topics/${encodeURIComponent('架构')}`);

    const parsed = parseRouteLocation(url.pathname, url.search);
    assert.deepEqual(parsed, {
      view: 'feed',
      searchTab: 'all',
      profileUserId: null,
      detailPostId: null,
      detailCommentId: null,
      detailOpenHistory: false,
      moderationListId: null,
      starterPackId: null,
      curatedListId: null,
      activeTag: '架构',
      listId: '',
      query: 'from:Alice "edge cache"',
      author: 'Alice',
      since: '2026-05-01',
      until: '2026-05-31',
      lang: '',
      has: '',
      exclude: '',
      mentions: '',
      domain: '',
      sort: 'hot',
      page: 3,
    });
  });

  it('encodes and decodes has, exclude, mentions, and domain in feed URLs', () => {
    const href = buildFeedHref({
      q: 'cloudflare',
      has: 'image,link',
      exclude: '广告,-#草稿',
      mentions: '@Alice',
      domain: 'github.com',
    });
    const url = new URL(href, 'https://example.com');
    const parsed = parseRouteLocation(url.pathname, url.search);
    assert.equal(parsed.query, 'cloudflare');
    assert.equal(parsed.has, 'image,link');
    assert.equal(parsed.exclude, '广告,-#草稿');
    assert.equal(parsed.mentions, '@Alice');
    assert.equal(parsed.domain, 'github.com');

    // getBrowserUrlForView preserves has, exclude, mentions, and domain for both search and feed views
    const searchViewUrl = getBrowserUrlForView('search', null, undefined, {
      query: 'cloudflare',
      searchTab: 'posts',
      author: 'Alice',
      has: 'media',
      exclude: 'spam',
      mentions: '@Bob',
      domain: 'GitHub.com',
      page: 2,
    });
    const parsedSearchView = new URL(searchViewUrl, 'https://example.com');
    assert.equal(parsedSearchView.pathname, '/search');
    assert.equal(parsedSearchView.searchParams.get('q'), 'cloudflare');
    assert.equal(parsedSearchView.searchParams.get('tab'), 'posts');
    assert.equal(parsedSearchView.searchParams.get('author'), 'Alice');
    assert.equal(parsedSearchView.searchParams.get('has'), 'media');
    assert.equal(parsedSearchView.searchParams.get('exclude'), 'spam');
    assert.equal(parsedSearchView.searchParams.get('mentions'), '@Bob');
    assert.equal(parsedSearchView.searchParams.get('domain'), 'github.com');
    assert.equal(parsedSearchView.searchParams.get('page'), '2');

    const feedViewUrl = getBrowserUrlForView('feed', null, undefined, {
      tag: 'AI',
      has: 'image',
      exclude: 'ads',
      mentions: '@Alice',
      domain: 'Example.org',
      page: 3,
    });
    const parsedFeedView = new URL(feedViewUrl, 'https://example.com');
    assert.equal(parsedFeedView.pathname, '/topics/AI');
    assert.equal(parsedFeedView.searchParams.get('has'), 'image');
    assert.equal(parsedFeedView.searchParams.get('exclude'), 'ads');
    assert.equal(parsedFeedView.searchParams.get('mentions'), '@Alice');
    assert.equal(parsedFeedView.searchParams.get('domain'), 'example.org');
    assert.equal(parsedFeedView.searchParams.get('page'), '3');
  });

  it('keeps shared NON_INDEXABLE_FEED_FILTER_PARAMS aligned across edge-seo and client routes', () => {
    assert.deepEqual(
      EDGE_NON_INDEXABLE_FEED_FILTER_PARAMS,
      NON_INDEXABLE_FEED_FILTER_PARAMS,
    );
    assert.deepEqual(
      CLIENT_NON_INDEXABLE_FEED_FILTER_PARAMS,
      NON_INDEXABLE_FEED_FILTER_PARAMS,
    );
    assert.deepEqual(NON_INDEXABLE_FEED_FILTER_PARAMS, [
      'q',
      'author',
      'since',
      'until',
      'listId',
      'list',
      'lang',
      'has',
      'exclude',
      'mentions',
      'domain',
    ]);

    assert.deepEqual(
      EDGE_NON_INDEXABLE_USER_FILTER_PARAMS,
      NON_INDEXABLE_USER_FILTER_PARAMS,
    );
    assert.deepEqual(
      CLIENT_NON_INDEXABLE_USER_FILTER_PARAMS,
      NON_INDEXABLE_USER_FILTER_PARAMS,
    );
    assert.deepEqual(NON_INDEXABLE_USER_FILTER_PARAMS, ['q', 'tag', 'tab']);
    assert.equal(
      hasNonIndexableUserQuery(new URLSearchParams('tab=likes')),
      true,
    );
    assert.equal(hasNonIndexableProfileSearch('?tab=likes'), true);

    for (const [field, value] of [
      ['list', '123'],
      ['has', 'media'],
      ['exclude', 'test'],
      ['mentions', 'alice'],
      ['domain', 'github.com'],
    ] as const) {
      assert.equal(
        hasNonIndexableFeedQuery(new URLSearchParams(`${field}=${value}`)),
        true,
        `edge hasNonIndexableFeedQuery should detect ${field}`,
      );
      assert.equal(
        resolveCanonicalPath({
          activeNav: 'feed',
          detailPostId: null,
          viewingUserId: null,
          [field]: value,
          page: 2,
          totalPages: 5,
        }),
        '/',
        `client canonical should converge to / for ${field}`,
      );
      assert.equal(
        resolveCanonicalPath({
          activeNav: 'feed',
          detailPostId: null,
          viewingUserId: null,
          activeTag: 'AI',
          [field]: value,
          page: 2,
          totalPages: 5,
        }),
        '/topics/AI',
        `client canonical should converge to /topics/AI for ${field}`,
      );
      assert.equal(
        resolveRobotsDirective({
          activeNav: 'feed',
          detailPostId: null,
          viewingUserId: null,
          [field]: value,
          page: 2,
          totalPages: 5,
        }),
        NOINDEX_FOLLOW_ROBOTS,
        `client robots should return noindex, follow for ${field}`,
      );
      assert.deepEqual(
        resolvePaginationLinks({
          activeNav: 'feed',
          detailPostId: null,
          viewingUserId: null,
          [field]: value,
          page: 2,
          totalPages: 5,
        }),
        { prevPath: null, nextPath: null },
        `client pagination links should be omitted for ${field}`,
      );
    }
  });

  it('encodes and decodes listId in feed URLs and defaults to empty on non-feed routes', () => {
    const href = buildFeedBrowserUrl({ listId: 'list-abc-123', query: 'ts' });
    assert.equal(href, '/?listId=list-abc-123&q=ts');
    const url = new URL(href, 'https://example.com');
    const parsed = parseRouteLocation(url.pathname, url.search);
    assert.equal(parsed.view, 'feed');
    assert.equal(parsed.listId, 'list-abc-123');
    assert.equal(parsed.query, 'ts');

    const nonFeed = parseRouteLocation('/profile', '?listId=list-abc-123');
    assert.equal(nonFeed.listId, '');
  });

  it('supports legacy tag query param together with search filters and trims whitespace', () => {
    const parsed = parseRouteLocation(
      '/',
      '?tag=%20AI%20&q=%20agents%20&author=%20Bob%20&since=%202026-01-01%20&until=%202026-01-31%20&page=2',
    );
    assert.equal(parsed.view, 'feed');
    assert.equal(parsed.activeTag, 'AI');
    assert.equal(parsed.query, 'agents');
    assert.equal(parsed.author, 'Bob');
    assert.equal(parsed.since, '2026-01-01');
    assert.equal(parsed.until, '2026-01-31');
    assert.equal(parsed.page, 2);
  });

  it('defaults search and filter fields to empty strings on non-feed routes', () => {
    for (const [pathname, search] of [
      ['/bookmarks', '?q=test&author=Alice'],
      ['/notifications', '?since=2026-01-01'],
      ['/messages', '?until=2026-01-31'],
      ['/profile', '?q=me'],
      ['/users/u1', '?q=hello'],
      ['/posts/p1', '?q=hello&author=Alice'],
      ['/topics/', '?q=hello'],
    ] as const) {
      const parsed = parseRouteLocation(pathname, search);
      assert.equal(parsed.query, '', `expected empty query for ${pathname}`);
      assert.equal(parsed.author, '', `expected empty author for ${pathname}`);
      assert.equal(parsed.since, '', `expected empty since for ${pathname}`);
      assert.equal(parsed.until, '', `expected empty until for ${pathname}`);
    }
  });

  it('omits canonical path on private views and converges non-indexable feed filters to root or topic path', () => {
    // Private views return null so CommunityPage removes link[rel="canonical"]
    assert.equal(
      resolveCanonicalPath({
        activeNav: 'bookmarks',
        detailPostId: null,
        viewingUserId: null,
        currentUserId: 'u1',
      }),
      null,
    );
    assert.equal(
      resolveCanonicalPath({
        activeNav: 'notifications',
        detailPostId: null,
        viewingUserId: null,
        currentUserId: 'u1',
      }),
      null,
    );
    assert.equal(
      resolveCanonicalPath({
        activeNav: 'messages',
        detailPostId: null,
        viewingUserId: null,
        currentUserId: 'u1',
      }),
      null,
    );
    assert.equal(
      resolveCanonicalPath({
        activeNav: 'profile',
        detailPostId: null,
        viewingUserId: 'me',
        currentUserId: 'u1',
      }),
      null,
    );
    assert.equal(
      resolveCanonicalPath({
        activeNav: 'profile',
        detailPostId: null,
        viewingUserId: 'u1',
        currentUserId: 'u1',
      }),
      null,
    );

    // Public user profile and post detail keep their canonical paths
    assert.equal(
      resolveCanonicalPath({
        activeNav: 'profile',
        detailPostId: null,
        viewingUserId: 'u2',
        currentUserId: 'u1',
      }),
      '/users/u2',
    );
    assert.equal(
      resolveCanonicalPath({
        activeNav: 'post',
        detailPostId: 'p1',
        viewingUserId: null,
      }),
      '/posts/p1',
    );

    // Non-indexable feed filters converge to / or /topics/:tag
    assert.equal(
      resolveCanonicalPath({
        activeNav: 'feed',
        detailPostId: null,
        viewingUserId: null,
        listId: 'l1',
        sort: 'hot',
        page: 2,
      }),
      '/',
    );
    assert.equal(
      resolveCanonicalPath({
        activeNav: 'feed',
        detailPostId: null,
        viewingUserId: null,
        query: 'cloudflare',
        sort: 'hot',
        page: 2,
      }),
      '/',
    );
    assert.equal(
      resolveCanonicalPath({
        activeNav: 'feed',
        detailPostId: null,
        viewingUserId: null,
        activeTag: 'Rust',
        author: 'Alice',
        sort: 'hot',
        page: 3,
      }),
      '/topics/Rust',
    );
    assert.equal(
      resolveCanonicalPath({
        activeNav: 'feed',
        detailPostId: null,
        viewingUserId: null,
        sort: 'following',
        page: 2,
      }),
      '/',
    );

    // sort=hot converges to / or /topics/:tag just like non-indexable filters
    assert.equal(
      resolveCanonicalPath({
        activeNav: 'feed',
        detailPostId: null,
        viewingUserId: null,
        sort: 'hot',
      }),
      '/',
    );
    assert.equal(
      resolveCanonicalPath({
        activeNav: 'feed',
        detailPostId: null,
        viewingUserId: null,
        sort: 'hot',
        page: 2,
      }),
      '/',
    );
    assert.equal(
      resolveCanonicalPath({
        activeNav: 'feed',
        detailPostId: null,
        viewingUserId: null,
        activeTag: 'Rust',
        sort: 'hot',
        page: 2,
      }),
      '/topics/Rust',
    );

    // Indexable default latest feed views preserve pagination
    assert.equal(
      resolveCanonicalPath({
        activeNav: 'feed',
        detailPostId: null,
        viewingUserId: null,
        sort: 'latest',
        page: 2,
      }),
      '/?page=2',
    );
    assert.equal(
      resolveCanonicalPath({
        activeNav: 'feed',
        detailPostId: null,
        viewingUserId: null,
        activeTag: 'Rust',
        sort: 'latest',
        page: 2,
      }),
      '/topics/Rust?page=2',
    );
  });

  it('parses /topics and /topics/ as topics directory view with pagination and canonical path', () => {
    const page1 = parseRouteLocation('/topics', '');
    assert.equal(page1.view, 'topics');
    assert.equal(page1.page, 1);
    assert.equal(page1.activeTag, '');

    const trailingSlash = parseRouteLocation('/topics/', '?page=3');
    assert.equal(trailingSlash.view, 'topics');
    assert.equal(trailingSlash.page, 3);
    assert.equal(trailingSlash.activeTag, '');

    assert.equal(buildTopicsIndexHref(1), '/topics');
    assert.equal(buildTopicsIndexHref(2), '/topics?page=2');

    assert.equal(
      resolveCanonicalPath({
        activeNav: 'topics',
        detailPostId: null,
        viewingUserId: null,
        page: 1,
      }),
      '/topics',
    );
    assert.equal(
      resolveCanonicalPath({
        activeNav: 'topics',
        detailPostId: null,
        viewingUserId: null,
        page: 2,
      }),
      '/topics?page=2',
    );
  });

  it('omits sort=following in buildFeedHref while preserving it in buildFeedBrowserUrl', () => {
    assert.equal(buildFeedHref({ sort: 'following' }), '/');
    assert.equal(
      buildFeedHref({ tag: 'Rust', sort: 'following', q: 'async', page: 2 }),
      '/topics/Rust?q=async&page=2',
    );
    assert.equal(
      buildFeedBrowserUrl({ sort: 'following' }),
      '/?sort=following',
    );
    assert.equal(
      buildFeedBrowserUrl({
        tag: 'Rust',
        sort: 'following',
        query: 'async',
        page: 2,
      }),
      '/topics/Rust?sort=following&q=async&page=2',
    );
  });

  it('suppresses sort query param when listId is present and ignores invalid pages or blank values', () => {
    assert.equal(
      buildFeedHref({ listId: 'list-1', sort: 'hot', q: 'notes' }),
      '/?listId=list-1&q=notes',
    );
    assert.equal(
      buildFeedBrowserUrl({
        listId: ' list-2 ',
        sort: 'following',
        query: 'notes',
      }),
      '/?listId=list-2&q=notes',
    );
    assert.equal(
      buildFeedHref({
        tag: '   ',
        listId: '   ',
        q: '   ',
        author: '  ',
        since: ' ',
        until: ' ',
        page: Number.NaN,
      }),
      '/',
    );
    assert.equal(buildFeedBrowserUrl({ page: 0 }), '/');
    assert.equal(buildFeedBrowserUrl({ page: -3 }), '/');
    assert.equal(buildFeedBrowserUrl({ page: 1.5 }), '/');
  });

  it('parses /users/, /posts/ with commentId, and /topics/ empty segment fallback with reset defaults', () => {
    assert.deepEqual(
      parseRouteLocation(
        '/users/user%2042',
        '?sort=hot&page=3&q=abc&listId=l1',
      ),
      {
        view: 'profile',
        searchTab: 'all',
        profileUserId: 'user 42',
        detailPostId: null,
        detailCommentId: null,
        detailOpenHistory: false,
        moderationListId: null,
        starterPackId: null,
        curatedListId: null,
        activeTag: '',
        listId: '',
        query: '',
        author: '',
        since: '',
        until: '',
        lang: '',
        has: '',
        exclude: '',
        mentions: '',
        domain: '',
        sort: 'latest',
        page: 3,
      },
    );

    assert.deepEqual(
      parseRouteLocation(
        '/posts/post-99',
        '?commentId=%20cmt-7%20&sort=following&page=4&q=abc&author=Bob',
      ),
      {
        view: 'post',
        searchTab: 'all',
        profileUserId: null,
        detailPostId: 'post-99',
        detailCommentId: 'cmt-7',
        detailOpenHistory: false,
        moderationListId: null,
        starterPackId: null,
        curatedListId: null,
        activeTag: '',
        listId: '',
        query: '',
        author: '',
        since: '',
        until: '',
        lang: '',
        has: '',
        exclude: '',
        mentions: '',
        domain: '',
        sort: 'latest',
        page: 1,
      },
    );

    assert.equal(
      parseRouteLocation('/posts/post-99', '?commentId=%20%20').detailCommentId,
      null,
    );

    assert.deepEqual(
      parseRouteLocation(
        '/topics/',
        '?sort=hot&page=5&listId=list-1&q=abc&author=Alice&since=2026-01-01&until=2026-01-31',
      ),
      {
        view: 'topics',
        searchTab: 'all',
        profileUserId: null,
        detailPostId: null,
        detailCommentId: null,
        detailOpenHistory: false,
        moderationListId: null,
        starterPackId: null,
        curatedListId: null,
        activeTag: '',
        listId: '',
        query: '',
        author: '',
        since: '',
        until: '',
        lang: '',
        has: '',
        exclude: '',
        mentions: '',
        domain: '',
        sort: 'latest',
        page: 5,
      },
    );
  });

  it('preserves /users/:id pagination in parseRouteLocation, buildUserHref, and resolveCanonicalPath', () => {
    const page1 = parseRouteLocation('/users/u1', '');
    assert.equal(page1.view, 'profile');
    assert.equal(page1.profileUserId, 'u1');
    assert.equal(page1.page, 1);

    const page2 = parseRouteLocation('/users/u1', '?page=2');
    assert.equal(page2.view, 'profile');
    assert.equal(page2.profileUserId, 'u1');
    assert.equal(page2.page, 2);

    const invalidPage = parseRouteLocation('/users/u1', '?page=0');
    assert.equal(invalidPage.page, 1);

    assert.equal(buildUserHref('u1'), '/users/u1');
    assert.equal(buildUserHref('u1', 1), '/users/u1');
    assert.equal(buildUserHref('u1', 2), '/users/u1?page=2');
    assert.equal(buildUserHref('u1', 0), '/users/u1');

    assert.equal(
      resolveCanonicalPath({
        activeNav: 'profile',
        detailPostId: null,
        viewingUserId: 'u1',
        page: 1,
      }),
      '/users/u1',
    );
    assert.equal(
      resolveCanonicalPath({
        activeNav: 'profile',
        detailPostId: null,
        viewingUserId: 'u1',
        page: 2,
      }),
      '/users/u1?page=2',
    );
    assert.equal(
      resolveCanonicalPath({
        activeNav: 'profile',
        detailPostId: null,
        viewingUserId: 'u1',
        currentUserId: 'u1',
        page: 2,
      }),
      null,
    );
    assert.equal(
      resolveCanonicalPath({
        activeNav: 'profile',
        detailPostId: null,
        viewingUserId: 'me',
        page: 2,
      }),
      null,
    );
  });

  it('resolves unknown, truncated, extra-segment, and malformed routes to not_found while preserving valid feed routes', () => {
    const rootFeed = parseRouteLocation('/', '');
    assert.equal(rootFeed.view, 'feed');
    assert.equal(rootFeed.activeTag, '');

    const legacyTagFeed = parseRouteLocation('/', '?tag=react');
    assert.equal(legacyTagFeed.view, 'feed');
    assert.equal(legacyTagFeed.activeTag, 'react');

    for (const badPath of [
      '/unknown',
      '/non-existent-page',
      '/posts',
      '/posts/',
      '/posts/123/extra',
      '/posts/123/extra/',
      '/posts/%E0%A4%A',
      '/posts/%20%20',
      '/users',
      '/users/',
      '/users/u1/extra',
      '/users/%E0%A4%A',
      '/lists',
      '/lists/',
      '/lists/l1/extra',
      '/lists/%E0%A4%A',
      '/moderation-lists',
      '/moderation-lists/',
      '/moderation-lists/m1/extra',
      '/starter-packs/a/b',
      '/starter-packs/%E0%A4%A',
      '/starter-packs//',
      '/topics/%E0%A4%A',
      '/topics/%20%20',
      '/topics/rust/extra',
      '/topics//',
      '/bookmarks/extra',
      '/notifications/extra',
      '/messages/extra',
      '/profile/extra',
      '/admin/unknown',
      '/admin/settings/extra',
      '//',
      '',
    ]) {
      const parsed = parseRouteLocation(badPath, '?q=ignored&tag=ignored');
      assert.equal(
        parsed.view,
        'not_found',
        `expected not_found for "${badPath}", got "${parsed.view}"`,
      );
      assert.equal(parsed.activeTag, '');
      assert.equal(parsed.query, '');
    }

    // Valid trailing-slash routes remain intact
    assert.equal(parseRouteLocation('/topics/', '?page=2').view, 'topics');
    assert.equal(
      parseRouteLocation('/starter-packs/', '?page=2').view,
      'starter_packs',
    );
    assert.equal(
      parseRouteLocation('/posts/post-123/').detailPostId,
      'post-123',
    );
    assert.equal(
      parseRouteLocation('/users/user-42/').profileUserId,
      'user-42',
    );
    assert.equal(parseRouteLocation('/topics/Rust/').activeTag, 'Rust');
  });

  it('preserves query key order and lowercase normalization across buildFeedHref, buildFeedBrowserUrl, buildTopicHref, and buildSearchBrowserUrl', () => {
    const sharedFilters = {
      author: ' Alice ',
      since: ' 2026-05-01 ',
      until: ' 2026-05-31 ',
      lang: ' EN ',
      has: ' Image,Link ',
      exclude: ' spam ',
      mentions: ' @Bob ',
      domain: ' GitHub.COM ',
    };

    const feedHref = buildFeedHref({
      tag: 'Rust',
      sort: 'hot',
      q: ' worker ',
      ...sharedFilters,
      page: 2,
    });
    assert.equal(
      feedHref,
      '/topics/Rust?sort=hot&q=worker&author=Alice&since=2026-05-01&until=2026-05-31&lang=en&has=image%2Clink&exclude=spam&mentions=%40Bob&domain=github.com&page=2',
    );

    const feedBrowserUrl = buildFeedBrowserUrl({
      tag: 'Rust',
      sort: 'following',
      query: ' worker ',
      ...sharedFilters,
      page: 2,
    });
    assert.equal(
      feedBrowserUrl,
      '/topics/Rust?sort=following&q=worker&author=Alice&since=2026-05-01&until=2026-05-31&lang=en&has=image%2Clink&exclude=spam&mentions=%40Bob&domain=github.com&page=2',
    );

    const topicHref = buildTopicHref('Rust', {
      sort: 'hot',
      q: ' worker ',
      ...sharedFilters,
      page: 2,
    });
    assert.equal(topicHref, feedHref);

    const searchUrl = buildSearchBrowserUrl({
      query: ' worker ',
      tab: 'posts',
      ...sharedFilters,
      sort: 'hot',
      page: 3,
    });
    assert.equal(
      searchUrl,
      '/search?q=worker&tab=posts&author=Alice&since=2026-05-01&until=2026-05-31&lang=en&has=image%2Clink&exclude=spam&mentions=%40Bob&domain=github.com&sort=hot&page=3',
    );
  });

  it('keeps non-indexable nav and profile guards aligned between resolveCanonicalPath and resolveRobotsDirective while preserving profileNoindex', () => {
    for (const activeNav of [
      'search',
      'bookmarks',
      'notifications',
      'messages',
      'moderation_list',
      'not_found',
    ] as const) {
      const opts = {
        activeNav,
        detailPostId: null,
        viewingUserId: null,
      };
      assert.equal(resolveCanonicalPath(opts), null);
      assert.equal(resolveRobotsDirective(opts), NOINDEX_ROBOTS);
    }

    const noindexProfile = {
      activeNav: 'profile' as const,
      detailPostId: null,
      viewingUserId: 'u2',
      currentUserId: 'u1',
      profileNoindex: true,
    };
    assert.equal(resolveCanonicalPath(noindexProfile), '/users/u2');
    assert.equal(resolveRobotsDirective(noindexProfile), NOINDEX_ROBOTS);

    const publicProfile = {
      activeNav: 'profile' as const,
      detailPostId: null,
      viewingUserId: 'u2',
      currentUserId: 'u1',
      profileNoindex: false,
    };
    assert.equal(resolveCanonicalPath(publicProfile), '/users/u2');
    assert.equal(resolveRobotsDirective(publicProfile), DEFAULT_INDEX_ROBOTS);
  });
});

describe('backend search-query pure parser', () => {
  it('validates and normalizes date-only and ISO-8601 UTC bounds', () => {
    assert.equal(
      parseSearchDateBound('2026-05-10', 'since'),
      '2026-05-10T00:00:00.000Z',
    );
    assert.equal(
      parseSearchDateBound('2026-05-10', 'until'),
      '2026-05-10T23:59:59.999Z',
    );
    assert.equal(
      parseSearchDateBound('2026-05-10T08:30:00Z', 'since'),
      '2026-05-10T08:30:00.000Z',
    );
    assert.equal(
      parseSearchDateBound('2026-05-10T08:30:00.45Z', 'until'),
      '2026-05-10T08:30:00.450Z',
    );

    // Invalid dates
    assert.equal(parseSearchDateBound('2026-02-30', 'since'), null);
    assert.equal(parseSearchDateBound('2026-13-01', 'until'), null);
    assert.equal(parseSearchDateBound('2026/05/10', 'since'), null);
    assert.equal(parseSearchDateBound('not-a-date', 'since'), null);
    assert.equal(parseSearchDateBound('2026-05-10T25:00:00Z', 'until'), null);
  });

  it('extracts inline operators, quoted phrases, and merges with explicit params without duplicates', () => {
    const res = parsePostSearchQuery({
      q: 'from:Alice from:alice #Rust #Cloudflare since:2026-05-01 until:2026-05-20 "exact phrase" worker',
      author: 'ALICE',
      tag: 'Rust',
      since: '2026-05-05',
      until: '2026-05-30',
    });

    assert.equal(res.ok, true);
    if (!res.ok) return;

    assert.deepEqual(res.authors, ['ALICE']);
    assert.equal(res.requireCurrentUser, false);
    assert.equal(res.explicitTag, 'Rust');
    assert.deepEqual(res.inlineTags, ['Cloudflare']);
    assert.equal(res.sinceIso, '2026-05-05T00:00:00.000Z');
    assert.equal(res.untilIso, '2026-05-20T23:59:59.999Z');
    assert.deepEqual(res.keywords, ['exact phrase', 'worker']);
    assert.equal(res.hasFilters, true);
  });

  it('handles operator-only query without producing empty keywords', () => {
    const res = parsePostSearchQuery({
      q: 'from:me since:2026-05-01',
    });
    assert.equal(res.ok, true);
    if (!res.ok) return;
    assert.equal(res.requireCurrentUser, true);
    assert.deepEqual(res.authors, []);
    assert.deepEqual(res.keywords, []);
    assert.equal(res.sinceIso, '2026-05-01T00:00:00.000Z');
    assert.equal(res.hasFilters, true);
  });

  it('returns natural Chinese error without ISO-8601 jargon for invalid since or until date', () => {
    const badSince = parsePostSearchQuery({ since: '2026-02-29' });
    assert.equal(badSince.ok, false);
    if (!badSince.ok) {
      assert.doesNotMatch(badSince.error, /ISO-8601/i);
      assert.match(badSince.error, /起始日期/);
    }

    const badInlineUntil = parsePostSearchQuery({ q: 'hello until:invalid' });
    assert.equal(badInlineUntil.ok, false);
    if (!badInlineUntil.ok) {
      assert.doesNotMatch(badInlineUntil.error, /ISO-8601/i);
      assert.match(badInlineUntil.error, /截止日期/);
    }
  });
});

describe('GET /api/posts structured filters and inline search operators (D1 integration)', () => {
  const app = new Hono<AppEnv>();
  app.route('/api/posts', postRoutes);

  let disposeProxy: () => Promise<void>;
  let db: D1Database;

  const prefix = `search_test_${Date.now()}`;
  const aliceId = `${prefix}_alice`;
  const bobId = `${prefix}_bob`;
  const aliceNickname = `AliceSearch_${prefix}`;
  const bobNickname = `BobSearch_${prefix}`;
  const aliceSessionId = `${prefix}_sess_alice`;
  const aliceToken = `tok_${prefix}_alice`;
  const shortSuffix = String(Date.now()).slice(-6);
  const tagRust = `Rust_${shortSuffix}`;
  const tagWasm = `Wasm_${shortSuffix}`;

  const post1Id = `${prefix}_post_1`;
  const post2Id = `${prefix}_post_2`;
  const post3Id = `${prefix}_post_3`;

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    db = proxy.env.DB;
    disposeProxy = proxy.dispose;

    const aliceTokenHash = await sha256Hex(aliceToken);
    const futureIso = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const nowIso = new Date().toISOString();

    await db.batch([
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, created_at, updated_at)
           VALUES (?, ?, ?, ?, 'seedA', ?, ?)`,
        )
        .bind(
          aliceId,
          `${aliceId}@example.com`,
          aliceNickname,
          aliceNickname.toLowerCase(),
          nowIso,
          nowIso,
        ),
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, created_at, updated_at)
           VALUES (?, ?, ?, ?, 'seedB', ?, ?)`,
        )
        .bind(
          bobId,
          `${bobId}@example.com`,
          bobNickname,
          bobNickname.toLowerCase(),
          nowIso,
          nowIso,
        ),
      db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(aliceSessionId, aliceId, aliceTokenHash, futureIso, nowIso),
      // Post 1: Alice, 2026-05-10T18:30:00.000Z, tags: [tagRust, tagWasm]
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, ?, '', ?, 5, 0, ?, ?)`,
        )
        .bind(
          post1Id,
          aliceId,
          `Exploring "edge runtime" with ${prefix} #${tagRust} #${tagWasm}`,
          JSON.stringify([tagRust, tagWasm]),
          '2026-05-10T18:30:00.000Z',
          '2026-05-10T18:30:00.000Z',
        ),
      // Post 2: Alice, 2026-05-12T09:00:00.000Z, tags: [tagRust]
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, ?, '', ?, 2, 0, ?, ?)`,
        )
        .bind(
          post2Id,
          aliceId,
          `Later update ${prefix} #${tagRust}`,
          JSON.stringify([tagRust]),
          '2026-05-12T09:00:00.000Z',
          '2026-05-12T09:00:00.000Z',
        ),
      // Post 3: Bob, 2026-05-10T10:00:00.000Z, tags: [tagWasm]
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, ?, '', ?, 1, 0, ?, ?)`,
        )
        .bind(
          post3Id,
          bobId,
          `Bob edge runtime note ${prefix} #${tagWasm}`,
          JSON.stringify([tagWasm]),
          '2026-05-10T10:00:00.000Z',
          '2026-05-10T10:00:00.000Z',
        ),
      db
        .prepare(
          `INSERT INTO post_tags (post_id, tag, post_created_at) VALUES (?, ?, ?)`,
        )
        .bind(post1Id, tagRust, '2026-05-10T18:30:00.000Z'),
      db
        .prepare(
          `INSERT INTO post_tags (post_id, tag, post_created_at) VALUES (?, ?, ?)`,
        )
        .bind(post1Id, tagWasm, '2026-05-10T18:30:00.000Z'),
      db
        .prepare(
          `INSERT INTO post_tags (post_id, tag, post_created_at) VALUES (?, ?, ?)`,
        )
        .bind(post2Id, tagRust, '2026-05-12T09:00:00.000Z'),
      db
        .prepare(
          `INSERT INTO post_tags (post_id, tag, post_created_at) VALUES (?, ?, ?)`,
        )
        .bind(post3Id, tagWasm, '2026-05-10T10:00:00.000Z'),
    ]);
  });

  after(async () => {
    await db.batch([
      db
        .prepare('DELETE FROM post_tags WHERE post_id IN (?, ?, ?)')
        .bind(post1Id, post2Id, post3Id),
      db
        .prepare('DELETE FROM posts WHERE id IN (?, ?, ?)')
        .bind(post1Id, post2Id, post3Id),
      db.prepare('DELETE FROM sessions WHERE id = ?').bind(aliceSessionId),
      db.prepare('DELETE FROM users WHERE id IN (?, ?)').bind(aliceId, bobId),
    ]);
    await disposeProxy();
  });

  it('filters by explicit author (nickname case-insensitive & user ID) and date-only until inclusive end-of-day', async () => {
    const resByNick = await app.fetch(
      new Request(
        `https://example.com/api/posts?author=${encodeURIComponent(aliceNickname.toLowerCase())}&since=2026-05-10&until=2026-05-10`,
      ),
      { DB: db } as never,
    );
    assert.equal(resByNick.status, 200);
    const dataByNick = (await resByNick.json()) as {
      posts: Array<{ id: string }>;
      total: number;
    };
    assert.equal(dataByNick.total, 1);
    assert.deepEqual(
      dataByNick.posts.map((p) => p.id),
      [post1Id],
    );

    const resById = await app.fetch(
      new Request(
        `https://example.com/api/posts?author=${encodeURIComponent(aliceId)}`,
      ),
      { DB: db } as never,
    );
    assert.equal(resById.status, 200);
    const dataById = (await resById.json()) as {
      posts: Array<{ id: string }>;
      total: number;
    };
    assert.equal(dataById.total, 2);
    assert.deepEqual(
      dataById.posts.map((p) => p.id),
      [post2Id, post1Id],
    );
  });

  it('supports combined inline operators (from:, since:, until:, multi #tag, quoted phrase) without duplicate totals', async () => {
    const q = `from:${aliceNickname} #${tagRust} #${tagWasm} since:2026-05-01 until:2026-05-10 "edge runtime"`;
    const res = await app.fetch(
      new Request(`https://example.com/api/posts?q=${encodeURIComponent(q)}`),
      { DB: db } as never,
    );
    assert.equal(res.status, 200);
    const data = (await res.json()) as {
      posts: Array<{ id: string }>;
      total: number;
    };
    assert.equal(data.total, 1);
    assert.deepEqual(
      data.posts.map((p) => p.id),
      [post1Id],
    );
  });

  it('returns 400 for malformed since or until dates', async () => {
    const res1 = await app.fetch(
      new Request('https://example.com/api/posts?since=2026-02-30'),
      { DB: db } as never,
    );
    assert.equal(res1.status, 400);

    const res2 = await app.fetch(
      new Request(
        `https://example.com/api/posts?q=${encodeURIComponent('until:not-a-date')}`,
      ),
      { DB: db } as never,
    );
    assert.equal(res2.status, 400);
  });

  it('enforces auth for from:me (401 unauthenticated, filtered when authenticated)', async () => {
    const unauthRes = await app.fetch(
      new Request(
        `https://example.com/api/posts?q=${encodeURIComponent(`from:me ${prefix}`)}`,
      ),
      { DB: db } as never,
    );
    assert.equal(unauthRes.status, 401);

    const authRes = await app.fetch(
      new Request(
        `https://example.com/api/posts?q=${encodeURIComponent(`from:me ${prefix}`)}`,
        {
          headers: {
            Cookie: `${USER_SESSION_COOKIE}=${aliceToken}`,
          },
        },
      ),
      { DB: db } as never,
    );
    assert.equal(authRes.status, 200);
    const data = (await authRes.json()) as {
      posts: Array<{ id: string }>;
      total: number;
    };
    assert.equal(data.total, 2);
    assert.deepEqual(
      data.posts.map((p) => p.id),
      [post2Id, post1Id],
    );
  });

  it('applies personal-scope visibility for from:me and in:bookmarks in default latest/hot feeds and enforces unauthenticated boundaries', async () => {
    const scopeToken = `${prefix}_personal_scope`;
    const aliceUnlistedId = `${prefix}_alice_unlisted`;
    const aliceFollowersId = `${prefix}_alice_followers`;
    const bobUnlistedId = `${prefix}_bob_unlisted`;
    const bobFollowersId = `${prefix}_bob_followers`;
    const bobFollowersMentionId = `${prefix}_bob_followers_mention`;
    const extraPostIds = [
      aliceUnlistedId,
      aliceFollowersId,
      bobUnlistedId,
      bobFollowersId,
      bobFollowersMentionId,
    ];
    const nowIso = new Date().toISOString();

    await db.batch([
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, ?, '', '[]', 'unlisted', 8, 0, ?, ?)`,
        )
        .bind(
          aliceUnlistedId,
          aliceId,
          `Alice unlisted ${scopeToken}`,
          '2026-05-15T10:00:00.000Z',
          '2026-05-15T10:00:00.000Z',
        ),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, ?, '', '[]', 'followers', 10, 0, ?, ?)`,
        )
        .bind(
          aliceFollowersId,
          aliceId,
          `Alice followers ${scopeToken}`,
          '2026-05-15T11:00:00.000Z',
          '2026-05-15T11:00:00.000Z',
        ),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, ?, '', '[]', 'unlisted', 7, 0, ?, ?)`,
        )
        .bind(
          bobUnlistedId,
          bobId,
          `Bob unlisted ${scopeToken}`,
          '2026-05-15T12:00:00.000Z',
          '2026-05-15T12:00:00.000Z',
        ),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, ?, '', '[]', 'followers', 9, 0, ?, ?)`,
        )
        .bind(
          bobFollowersId,
          bobId,
          `Bob followers ${scopeToken}`,
          '2026-05-15T13:00:00.000Z',
          '2026-05-15T13:00:00.000Z',
        ),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, ?, '', '[]', 'followers', 6, 0, ?, ?)`,
        )
        .bind(
          bobFollowersMentionId,
          bobId,
          `Bob followers mentioning Alice ${scopeToken}`,
          '2026-05-15T14:00:00.000Z',
          '2026-05-15T14:00:00.000Z',
        ),
      db
        .prepare(
          `INSERT INTO post_mentions (post_id, mentioned_user_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(bobFollowersMentionId, aliceId, nowIso),
      db
        .prepare(
          `INSERT INTO user_follows (follower_id, following_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(aliceId, bobId, nowIso),
      db
        .prepare(
          `INSERT INTO post_bookmarks (user_id, post_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(aliceId, aliceFollowersId, nowIso),
      db
        .prepare(
          `INSERT INTO post_bookmarks (user_id, post_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(aliceId, bobUnlistedId, nowIso),
      db
        .prepare(
          `INSERT INTO post_bookmarks (user_id, post_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(aliceId, bobFollowersId, nowIso),
      db
        .prepare(
          `INSERT INTO post_bookmarks (user_id, post_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(aliceId, bobFollowersMentionId, nowIso),
    ]);

    try {
      const authHeaders = {
        Cookie: `${USER_SESSION_COOKIE}=${aliceToken}`,
      };

      // Unauthenticated boundaries: personal operators return 401; normal search only returns public posts
      for (const sort of ['latest', 'hot'] as const) {
        const unauthBookmarkRes = await app.fetch(
          new Request(
            `https://example.com/api/posts?sort=${sort}&q=${encodeURIComponent(`in:bookmarks ${scopeToken}`)}`,
          ),
          { DB: db } as never,
        );
        assert.equal(unauthBookmarkRes.status, 401);

        const unauthFromMeRes = await app.fetch(
          new Request(
            `https://example.com/api/posts?sort=${sort}&q=${encodeURIComponent(`from:me ${scopeToken}`)}`,
          ),
          { DB: db } as never,
        );
        assert.equal(unauthFromMeRes.status, 401);

        const unauthPublicRes = await app.fetch(
          new Request(
            `https://example.com/api/posts?sort=${sort}&q=${encodeURIComponent(scopeToken)}`,
          ),
          { DB: db } as never,
        );
        assert.equal(unauthPublicRes.status, 200);
        const unauthPublicData = (await unauthPublicRes.json()) as {
          posts: Array<{ id: string }>;
          total: number;
        };
        assert.equal(unauthPublicData.total, 0);
        assert.deepEqual(unauthPublicData.posts, []);

        // Authenticated default search without personal scope still only recalls public posts
        const authPublicRes = await app.fetch(
          new Request(
            `https://example.com/api/posts?sort=${sort}&q=${encodeURIComponent(scopeToken)}`,
            { headers: authHeaders },
          ),
          { DB: db } as never,
        );
        assert.equal(authPublicRes.status, 200);
        const authPublicData = (await authPublicRes.json()) as {
          posts: Array<{ id: string }>;
          total: number;
        };
        assert.equal(authPublicData.total, 0);
        assert.deepEqual(authPublicData.posts, []);
      }

      // Authenticated from:me recalls author's unlisted & followers posts in both latest and hot
      const fromMeLatestRes = await app.fetch(
        new Request(
          `https://example.com/api/posts?sort=latest&q=${encodeURIComponent(`from:me ${scopeToken}`)}`,
          { headers: authHeaders },
        ),
        { DB: db } as never,
      );
      assert.equal(fromMeLatestRes.status, 200);
      const fromMeLatestData = (await fromMeLatestRes.json()) as {
        posts: Array<{ id: string }>;
        total: number;
      };
      assert.equal(fromMeLatestData.total, 2);
      assert.deepEqual(
        fromMeLatestData.posts.map((p) => p.id),
        [aliceFollowersId, aliceUnlistedId],
      );

      const fromMeHotRes = await app.fetch(
        new Request(
          `https://example.com/api/posts?sort=hot&q=${encodeURIComponent(`from:me ${scopeToken}`)}`,
          { headers: authHeaders },
        ),
        { DB: db } as never,
      );
      assert.equal(fromMeHotRes.status, 200);
      const fromMeHotData = (await fromMeHotRes.json()) as {
        posts: Array<{ id: string }>;
        total: number;
      };
      assert.equal(fromMeHotData.total, 2);
      assert.deepEqual(
        fromMeHotData.posts.map((p) => p.id),
        [aliceFollowersId, aliceUnlistedId],
      );

      // Authenticated in:bookmarks recalls own followers, others' unlisted, followed followers, and mentioned followers
      const bookmarksLatestRes = await app.fetch(
        new Request(
          `https://example.com/api/posts?sort=latest&q=${encodeURIComponent(`in:bookmarks ${scopeToken}`)}`,
          { headers: authHeaders },
        ),
        { DB: db } as never,
      );
      assert.equal(bookmarksLatestRes.status, 200);
      const bookmarksLatestData = (await bookmarksLatestRes.json()) as {
        posts: Array<{ id: string }>;
        total: number;
      };
      assert.equal(bookmarksLatestData.total, 4);
      assert.deepEqual(
        bookmarksLatestData.posts.map((p) => p.id),
        [
          bobFollowersMentionId,
          bobFollowersId,
          bobUnlistedId,
          aliceFollowersId,
        ],
      );

      const bookmarksHotRes = await app.fetch(
        new Request(
          `https://example.com/api/posts?sort=hot&q=${encodeURIComponent(`in:bookmarks ${scopeToken}`)}`,
          { headers: authHeaders },
        ),
        { DB: db } as never,
      );
      assert.equal(bookmarksHotRes.status, 200);
      const bookmarksHotData = (await bookmarksHotRes.json()) as {
        posts: Array<{ id: string }>;
        total: number;
      };
      assert.equal(bookmarksHotData.total, 4);
      assert.deepEqual(
        bookmarksHotData.posts.map((p) => p.id),
        [
          aliceFollowersId,
          bobFollowersId,
          bobUnlistedId,
          bobFollowersMentionId,
        ],
      );

      // Verify fallbackCountQuery/fallbackCountBindings when offset exceeds total rows
      const bookmarksOutOfRangeRes = await app.fetch(
        new Request(
          `https://example.com/api/posts?sort=latest&offset=10&q=${encodeURIComponent(`in:bookmarks ${scopeToken}`)}`,
          { headers: authHeaders },
        ),
        { DB: db } as never,
      );
      assert.equal(bookmarksOutOfRangeRes.status, 200);
      const bookmarksOutOfRangeData = (await bookmarksOutOfRangeRes.json()) as {
        posts: Array<{ id: string }>;
        total: number;
      };
      assert.deepEqual(bookmarksOutOfRangeData.posts, []);
      assert.equal(bookmarksOutOfRangeData.total, 4);

      // Combined from:me + in:bookmarks
      const combinedRes = await app.fetch(
        new Request(
          `https://example.com/api/posts?sort=hot&q=${encodeURIComponent(`from:me in:bookmarks ${scopeToken}`)}`,
          { headers: authHeaders },
        ),
        { DB: db } as never,
      );
      assert.equal(combinedRes.status, 200);
      const combinedData = (await combinedRes.json()) as {
        posts: Array<{ id: string }>;
        total: number;
      };
      assert.equal(combinedData.total, 1);
      assert.deepEqual(
        combinedData.posts.map((p) => p.id),
        [aliceFollowersId],
      );

      // Unfollow Bob: bobFollowersId must no longer be recalled via in:bookmarks, while bobUnlistedId and bobFollowersMentionId remain visible
      await db
        .prepare(
          'DELETE FROM user_follows WHERE follower_id = ? AND following_id = ?',
        )
        .bind(aliceId, bobId)
        .run();

      for (const sort of ['latest', 'hot'] as const) {
        const afterUnfollowRes = await app.fetch(
          new Request(
            `https://example.com/api/posts?sort=${sort}&q=${encodeURIComponent(`in:bookmarks ${scopeToken}`)}`,
            { headers: authHeaders },
          ),
          { DB: db } as never,
        );
        assert.equal(afterUnfollowRes.status, 200);
        const afterUnfollowData = (await afterUnfollowRes.json()) as {
          posts: Array<{ id: string }>;
          total: number;
        };
        assert.equal(afterUnfollowData.total, 3);
        const ids = afterUnfollowData.posts.map((p) => p.id);
        assert.ok(ids.includes(aliceFollowersId));
        assert.ok(ids.includes(bobUnlistedId));
        assert.ok(ids.includes(bobFollowersMentionId));
        assert.ok(!ids.includes(bobFollowersId));
      }
    } finally {
      await db.batch([
        db
          .prepare(
            'DELETE FROM post_bookmarks WHERE user_id = ? AND post_id IN (?, ?, ?, ?, ?)',
          )
          .bind(aliceId, ...extraPostIds),
        db
          .prepare('DELETE FROM post_mentions WHERE post_id IN (?, ?, ?, ?, ?)')
          .bind(...extraPostIds),
        db
          .prepare(
            'DELETE FROM user_follows WHERE follower_id = ? AND following_id = ?',
          )
          .bind(aliceId, bobId),
        db
          .prepare('DELETE FROM posts WHERE id IN (?, ?, ?, ?, ?)')
          .bind(...extraPostIds),
      ]);
    }
  });
});
