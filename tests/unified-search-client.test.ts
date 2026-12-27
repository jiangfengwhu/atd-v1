import assert from 'node:assert/strict';
import test from 'node:test';
import { isLatestActiveRequest } from '@/lib/requestSeqGuard';
import {
  buildSearchBrowserUrl,
  buildSearchHref,
  getBrowserUrlForView,
  NOINDEX_ROBOTS,
  parseRouteLocation,
  parseSearchTab,
  resolveCanonicalPath,
  resolveCommunityPageTitle,
  resolvePaginationLinks,
  resolveRobotsDirective,
  SEARCH_TABS,
} from '@/lib/routes';

test('parseRouteLocation parses /search with tab, query, structured filters, and sort', () => {
  const parsed = parseRouteLocation(
    '/search',
    '?q=rust&tab=users&author=alice&since=2026-01-01&until=2026-12-01&lang=EN&sort=hot&page=2',
  );
  assert.equal(parsed.view, 'search');
  assert.equal(parsed.searchTab, 'users');
  assert.equal(parsed.query, 'rust');
  assert.equal(parsed.author, 'alice');
  assert.equal(parsed.since, '2026-01-01');
  assert.equal(parsed.until, '2026-12-01');
  assert.equal(parsed.lang, 'en');
  assert.equal(parsed.sort, 'hot');
  assert.equal(parsed.page, 2);
});

test('parseSearchTab validates all six tabs and falls back to all', () => {
  for (const tab of SEARCH_TABS) {
    assert.equal(parseSearchTab(tab), tab);
  }
  assert.equal(parseSearchTab('STARTER_PACKS'), 'starter_packs');
  assert.equal(parseSearchTab('unknown'), 'all');
  assert.equal(parseSearchTab(null), 'all');
});

test('parseRouteLocation keeps legacy /?q=... links backward compatible with feed view', () => {
  const legacy = parseRouteLocation('/', '?q=hono&author=me&lang=zh');
  assert.equal(legacy.view, 'feed');
  assert.equal(legacy.query, 'hono');
  assert.equal(legacy.author, 'me');
  assert.equal(legacy.lang, 'zh');
  assert.equal(legacy.searchTab, 'all');
});

test('buildSearchHref and getBrowserUrlForView serialize /search URLs accurately', () => {
  const url = buildSearchHref({
    query: 'Cloudflare',
    tab: 'starter_packs',
    author: 'alice',
    lang: 'zh',
    sort: 'hot',
    page: 3,
  });
  assert.equal(
    url,
    '/search?q=Cloudflare&tab=starter_packs&author=alice&lang=zh&sort=hot&page=3',
  );

  const browserUrl = getBrowserUrlForView('search', null, undefined, {
    query: 'AI',
    searchTab: 'topics',
  });
  assert.equal(browserUrl, '/search?q=AI&tab=topics');
  assert.equal(buildSearchBrowserUrl({ query: 'AI' }), '/search?q=AI&tab=all');
});

test('/search route is non-indexable with no canonical or pagination links and clear title', () => {
  const baseOptions = {
    activeNav: 'search' as const,
    detailPostId: null,
    viewingUserId: null,
    query: 'TypeScript',
  };
  assert.equal(resolveCanonicalPath(baseOptions), null);
  assert.equal(resolveRobotsDirective(baseOptions), NOINDEX_ROBOTS);
  assert.deepEqual(resolvePaginationLinks(baseOptions), {
    prevPath: null,
    nextPath: null,
  });

  assert.equal(
    resolveCommunityPageTitle({
      activeNav: 'search',
      siteName: 'ATD 社区',
      activeTag: '',
      activeQuery: 'TypeScript',
      sort: 'latest',
      page: 1,
      topicsPage: 1,
    }),
    '搜索「TypeScript」 - ATD 社区',
  );
  assert.equal(
    resolveCommunityPageTitle({
      activeNav: 'search',
      siteName: 'ATD 社区',
      activeTag: '',
      activeQuery: '',
      sort: 'latest',
      page: 1,
      topicsPage: 1,
    }),
    '站内搜索 - ATD 社区',
  );
});

test('isLatestActiveRequest guards stale debounced entity suggestion responses', () => {
  assert.equal(isLatestActiveRequest(3, 3, true), true);
  assert.equal(isLatestActiveRequest(4, 3, true), false);
  assert.equal(isLatestActiveRequest(3, 3, false), false);
});
