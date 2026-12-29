import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import type { PostItem, PublicUserProfile } from '@/lib/apiTypes';
import {
  clearRouteDataPrefetchCache,
  consumePrefetchedPost,
  consumePrefetchedUserProfile,
  prefetchPublicPost,
  prefetchPublicUserProfile,
  ROUTE_DATA_PREFETCH_TTL_MS,
} from '@/lib/routeDataPrefetch';
import {
  createRetryableModuleLoader,
  matchSecondaryViewRoute,
  preloadSecondaryViewForPath,
} from '@/lib/secondaryViewRegistry';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

function makeSamplePost(id = 'post-1'): PostItem {
  return {
    id,
    content: '深链预取测试正文',
    tags: ['typescript'],
    likesCount: 2,
    commentsCount: 1,
    viewsCount: 10,
    bookmarksCount: 0,
    sharesCount: 0,
    likedByMe: false,
    bookmarkedByMe: false,
    author: {
      id: 'user-1',
      nickname: '测试作者',
      avatarSeed: 'author-1',
      avatarUrl: '',
      isOfficial: false,
    },
    createdAt: '2026-12-27T00:00:00.000Z',
  };
}

function makeSampleProfile(id = 'user-1'): PublicUserProfile {
  return {
    id,
    nickname: '测试用户',
    bio: '开发者简介',
    avatarSeed: 'user-1',
    avatarUrl: '',
    isOfficial: false,
    isSelf: false,
    isFollowing: false,
    followersCount: 12,
    followingCount: 5,
    postsCount: 3,
    likesCount: 4,
    commentsCount: 2,
    repliesCount: 1,
    createdAt: '2026-01-01T00:00:00.000Z',
  };
}

describe('secondaryViewRegistry pathname matching', () => {
  it('matches all supported secondary routes and ignores feed/admin/settings paths', () => {
    assert.deepEqual(matchSecondaryViewRoute('/posts/abc-123'), {
      key: 'post',
      postId: 'abc-123',
    });
    assert.deepEqual(matchSecondaryViewRoute('/posts/abc-123/'), {
      key: 'post',
      postId: 'abc-123',
    });
    assert.deepEqual(matchSecondaryViewRoute('/messages'), {
      key: 'messages',
    });
    assert.deepEqual(matchSecondaryViewRoute('/notifications/'), {
      key: 'notifications',
    });
    assert.deepEqual(matchSecondaryViewRoute('/bookmarks'), {
      key: 'bookmarks',
    });
    assert.deepEqual(matchSecondaryViewRoute('/topics'), {
      key: 'topics',
    });
    assert.deepEqual(matchSecondaryViewRoute('/starter-packs'), {
      key: 'starter_packs',
    });
    assert.deepEqual(matchSecondaryViewRoute('/starter-packs/pack-1'), {
      key: 'starter_pack',
      starterPackId: 'pack-1',
    });
    assert.deepEqual(matchSecondaryViewRoute('/lists/list-1'), {
      key: 'curated_list',
      curatedListId: 'list-1',
    });
    assert.deepEqual(matchSecondaryViewRoute('/moderation-lists/mod-1'), {
      key: 'moderation_list',
      moderationListId: 'mod-1',
    });
    assert.deepEqual(matchSecondaryViewRoute('/users/user-42'), {
      key: 'profile',
      profileUserId: 'user-42',
    });
    assert.deepEqual(matchSecondaryViewRoute('/u/alice'), {
      key: 'profile',
      profileUserId: 'alice',
    });
    assert.deepEqual(matchSecondaryViewRoute('/profile'), {
      key: 'profile',
    });
    assert.deepEqual(matchSecondaryViewRoute('/search'), {
      key: 'search',
    });

    // Feed, topic tag feed, admin, settings, nested invalid paths return null
    assert.equal(matchSecondaryViewRoute('/'), null);
    assert.equal(matchSecondaryViewRoute('/topics/react'), null);
    assert.equal(matchSecondaryViewRoute('/admin'), null);
    assert.equal(matchSecondaryViewRoute('/settings/account'), null);
    assert.equal(matchSecondaryViewRoute('/posts/a/b'), null);
    assert.equal(matchSecondaryViewRoute('/users/%E0%A4%A'), null);
  });
});

describe('createRetryableModuleLoader', () => {
  it('reuses the exact same dynamic import Promise across preload and render callers', async () => {
    let calls = 0;
    const loader = createRetryableModuleLoader(async () => {
      calls += 1;
      return { default: `module-${calls}` };
    });

    const p1 = loader.load();
    const p2 = loader.load();
    assert.strictEqual(p1, p2);
    const [r1, r2] = await Promise.all([p1, p2]);
    assert.deepEqual(r1, { default: 'module-1' });
    assert.deepEqual(r2, { default: 'module-1' });
    assert.equal(calls, 1);
  });

  it('evicts cached Promise on failure so subsequent retries recover cleanly', async () => {
    let calls = 0;
    const loader = createRetryableModuleLoader(async () => {
      calls += 1;
      if (calls === 1) {
        throw new Error('Failed to fetch dynamically imported module');
      }
      return { default: 'recovered-module' };
    });

    await assert.rejects(
      () => loader.load(),
      /Failed to fetch dynamically imported module/,
    );
    assert.equal(calls, 1);

    const recovered = await loader.load();
    assert.deepEqual(recovered, { default: 'recovered-module' });
    assert.equal(calls, 2);
  });
});

describe('routeDataPrefetch cache and auth-gated route guardrails', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    clearRouteDataPrefetchCache();
    globalThis.fetch = originalFetch;
  });

  it('prefetches public post once, consumes it once, and clears cache after consumption', async () => {
    const requestedUrls: string[] = [];
    const post = makeSamplePost('post-99');
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      requestedUrls.push(String(input));
      return new Response(JSON.stringify({ post, comments: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    const p1 = prefetchPublicPost('post-99', 1000);
    const p2 = prefetchPublicPost('post-99', 1005);
    assert.ok(p1);
    assert.strictEqual(p1, p2);
    assert.deepEqual(requestedUrls, ['/api/posts/post-99']);

    const consumed = consumePrefetchedPost('post-99', 1100);
    assert.strictEqual(consumed, p1);
    const payload = await consumed;
    assert.equal(payload?.post.id, 'post-99');

    // Second consume returns null because cache entry was cleared on consumption
    assert.equal(consumePrefetchedPost('post-99', 1200), null);
  });

  it('discards expired prefetch entries past TTL', async () => {
    const user = makeSampleProfile('user-77');
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ user }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch;

    const p = prefetchPublicUserProfile('user-77', 10_000);
    assert.ok(p);
    await p;

    const expired = consumePrefetchedUserProfile(
      'user-77',
      10_000 + ROUTE_DATA_PREFETCH_TTL_MS + 1,
    );
    assert.equal(expired, null);
  });

  it('resolves non-OK or network errors to null so views fall back to standard ApiError handling', async () => {
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ error: 'Not found' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch;

    const p = prefetchPublicPost('missing-post', 1000);
    assert.ok(p);
    const result = await p;
    assert.equal(result, null);
    assert.equal(consumePrefetchedPost('missing-post', 1005), null);
  });

  it('never issues data prefetch fetches for auth-gated routes (/messages, /notifications, /bookmarks, /profile)', () => {
    const requestedUrls: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      requestedUrls.push(String(input));
      return new Response('{}', { status: 200 });
    }) as typeof fetch;

    for (const authPath of [
      '/messages',
      '/notifications',
      '/bookmarks',
      '/profile',
      '/search',
      '/topics',
    ]) {
      preloadSecondaryViewForPath(authPath);
    }

    assert.deepEqual(requestedUrls, []);
    assert.equal(prefetchPublicUserProfile('me'), null);
  });
});

describe('Flattened CommunitySecondaryViews & App.tsx wiring invariants', () => {
  it('wires App.tsx startup preload to matchSecondaryViewRoute and lazily loads secondaryViewRegistry only on secondary routes', () => {
    const appSource = fs.readFileSync(
      path.join(repoRoot, 'client/src/App.tsx'),
      'utf8',
    );
    assert.match(
      appSource,
      /import\s*\{\s*matchSecondaryViewRoute\s*\}\s*from\s*['"]@\/lib\/secondaryViewRouteMatch['"]/,
    );
    assert.doesNotMatch(
      appSource,
      /import\s*\{[^}]*\}\s*from\s*['"]@\/lib\/secondaryViewRegistry['"]/,
    );
    assert.match(
      appSource,
      /if\s*\(matchSecondaryViewRoute\(initialPathname\)\)\s*\{\s*void\s+import\(['"]@\/lib\/secondaryViewRegistry['"]\)\s*\.then\(\(m\)\s*=>\s*m\.preloadSecondaryViewForPath\(initialPathname\)\)/,
    );
  });

  it('flattens CommunitySecondaryViews into CommunityPage without nested React.lazy shell', () => {
    const communityPageSource = fs.readFileSync(
      path.join(repoRoot, 'client/src/pages/CommunityPage.tsx'),
      'utf8',
    );
    const secondaryViewsSource = fs.readFileSync(
      path.join(repoRoot, 'client/src/components/CommunitySecondaryViews.tsx'),
      'utf8',
    );

    assert.match(
      communityPageSource,
      /import\s*\{\s*CommunitySecondaryViews\s*\}\s*from\s*['"]@\/components\/CommunitySecondaryViews['"]/,
    );
    assert.doesNotMatch(
      communityPageSource,
      /React\.lazy\(\(\)\s*=>\s*import\(['"]@\/components\/CommunitySecondaryViews['"]\)/,
    );
    assert.match(
      communityPageSource,
      /const\s+SearchResultsView\s*=\s*React\.lazy\(loadSearchResultsView\)/,
    );
    assert.match(
      communityPageSource,
      /const\s+ProfileView\s*=\s*React\.lazy\(loadProfileView\)/,
    );
    assert.match(
      secondaryViewsSource,
      /from\s*['"]@\/lib\/secondaryViewRegistry['"]/,
    );
    assert.doesNotMatch(
      secondaryViewsSource,
      /React\.lazy\(\(\)\s*=>\s*import\(/,
      'CommunitySecondaryViews.tsx should delegate all lazy imports to secondaryViewRegistry',
    );
  });
});
