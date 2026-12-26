import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildPostHref,
  buildTopicRssHref,
  buildUserRssHref,
  resolveCanonicalPath,
  resolveCommunityPageTitle,
} from '@/lib/routes';
import {
  buildPostOembedHref,
  type SeoHeadDocumentLike,
  type SeoLinkElementLike,
  syncSeoHead,
  USER_SEO_PAGE_SIZE,
} from '@/lib/seo-head';

interface MockLinkElement extends SeoLinkElementLike {
  hrefWrites: number;
  _href: string;
}

function createMockDocument(
  initialLinks: Array<{
    rel: string;
    type?: string;
    title?: string;
    href: string;
    dataset?: Record<string, string | undefined>;
  }> = [],
): {
  doc: SeoHeadDocumentLike;
  links: MockLinkElement[];
} {
  const links: MockLinkElement[] = [];

  const makeLink = (init?: {
    rel?: string;
    type?: string;
    title?: string;
    href?: string;
    dataset?: Record<string, string | undefined>;
  }): MockLinkElement => {
    const el: MockLinkElement = {
      rel: init?.rel ?? '',
      type: init?.type ?? '',
      title: init?.title ?? '',
      _href: init?.href ?? '',
      hrefWrites: 0,
      dataset: { ...(init?.dataset ?? {}) },
      parentNode: null,
      get href(): string {
        return this._href;
      },
      set href(value: string) {
        this.hrefWrites += 1;
        this._href = value;
      },
      getAttribute(name: string): string | null {
        if (name === 'href') return this._href || null;
        if (name === 'rel') return this.rel || null;
        if (name === 'type') return this.type || null;
        if (name === 'title') return this.title || null;
        return null;
      },
      remove(): void {
        const idx = links.indexOf(this);
        if (idx !== -1) {
          links.splice(idx, 1);
        }
        this.parentNode = null;
      },
    };
    return el;
  };

  const head = {
    appendChild(node: SeoLinkElementLike): unknown {
      const mockNode = node as MockLinkElement;
      if (!links.includes(mockNode)) {
        links.push(mockNode);
      }
      mockNode.parentNode = head;
      return mockNode;
    },
  };

  for (const item of initialLinks) {
    head.appendChild(makeLink(item));
  }

  const doc: SeoHeadDocumentLike = {
    head,
    createElement(): SeoLinkElementLike {
      return makeLink();
    },
    querySelectorAll(selector: string): Iterable<SeoLinkElementLike> {
      if (selector === 'link[rel="canonical"]') {
        return links.filter((el) => el.rel === 'canonical');
      }
      if (selector === 'link[rel="alternate"][type="application/rss+xml"]') {
        return links.filter(
          (el) => el.rel === 'alternate' && el.type === 'application/rss+xml',
        );
      }
      if (
        selector === 'link[rel="alternate"][type="application/json+oembed"]'
      ) {
        return links.filter(
          (el) =>
            el.rel === 'alternate' && el.type === 'application/json+oembed',
        );
      }
      if (selector === 'link[rel="me"]') {
        return links.filter((el) => el.rel === 'me');
      }
      return [];
    },
  };

  return { doc, links };
}

describe('resolveCanonicalPath extended SEO rules', () => {
  it('converges out-of-range pagination to page 1 across home, topic, topics index, starter packs index, and profile', () => {
    assert.equal(
      resolveCanonicalPath({
        activeNav: 'feed',
        detailPostId: null,
        viewingUserId: null,
        page: 999,
        totalPages: 3,
      }),
      '/',
    );
    assert.equal(
      resolveCanonicalPath({
        activeNav: 'feed',
        detailPostId: null,
        viewingUserId: null,
        page: 2,
        totalPages: 3,
      }),
      '/?page=2',
    );
    assert.equal(
      resolveCanonicalPath({
        activeNav: 'feed',
        detailPostId: null,
        viewingUserId: null,
        activeTag: 'Rust',
        page: 999,
        totalPages: 2,
      }),
      '/topics/Rust',
    );
    assert.equal(
      resolveCanonicalPath({
        activeNav: 'feed',
        detailPostId: null,
        viewingUserId: null,
        activeTag: 'Rust',
        page: 2,
        isOutOfRange: true,
      }),
      '/topics/Rust',
    );
    assert.equal(
      resolveCanonicalPath({
        activeNav: 'topics',
        detailPostId: null,
        viewingUserId: null,
        page: 999,
        totalPages: 4,
      }),
      '/topics',
    );
    assert.equal(
      resolveCanonicalPath({
        activeNav: 'topics',
        detailPostId: null,
        viewingUserId: null,
        page: 4,
        totalPages: 4,
      }),
      '/topics?page=4',
    );
    assert.equal(
      resolveCanonicalPath({
        activeNav: 'starter_packs',
        detailPostId: null,
        viewingUserId: null,
        page: 50,
        totalPages: 1,
      }),
      '/starter-packs',
    );
    assert.equal(
      resolveCanonicalPath({
        activeNav: 'starter_packs',
        detailPostId: null,
        viewingUserId: null,
        page: 2,
        isOutOfRange: true,
      }),
      '/starter-packs',
    );
    assert.equal(
      resolveCanonicalPath({
        activeNav: 'profile',
        detailPostId: null,
        viewingUserId: 'official_trends',
        page: 999,
        totalPages: 5,
      }),
      '/users/official_trends',
    );
    assert.equal(
      resolveCanonicalPath({
        activeNav: 'profile',
        detailPostId: null,
        viewingUserId: 'official_trends',
        page: 2,
        totalPages: 5,
      }),
      '/users/official_trends?page=2',
    );
    assert.equal(
      resolveCanonicalPath({
        activeNav: 'profile',
        detailPostId: null,
        viewingUserId: 'empty_user',
        page: 2,
        totalPages: 0,
      }),
      '/users/empty_user',
    );
  });

  it('returns null for 404 post, 404 profile, and private profile', () => {
    assert.equal(
      resolveCanonicalPath({
        activeNav: 'post',
        detailPostId: 'nonexistent-post',
        detailPostNotFound: true,
        viewingUserId: null,
      }),
      null,
    );
    assert.equal(
      resolveCanonicalPath({
        activeNav: 'post',
        detailPostId: 'valid-post',
        detailPostNotFound: false,
        viewingUserId: null,
      }),
      '/posts/valid-post',
    );
    assert.equal(
      resolveCanonicalPath({
        activeNav: 'profile',
        detailPostId: null,
        viewingUserId: 'nonexistent-user',
        profileNotFound: true,
        page: 1,
      }),
      null,
    );
    assert.equal(
      resolveCanonicalPath({
        activeNav: 'profile',
        detailPostId: null,
        viewingUserId: 'private-user',
        profileIsPrivate: true,
        page: 1,
      }),
      null,
    );
    assert.equal(
      resolveCanonicalPath({
        activeNav: 'profile',
        detailPostId: null,
        viewingUserId: 'private-user',
        profileIsPrivate: true,
        page: 2,
      }),
      null,
    );
  });
});

describe('resolveCommunityPageTitle profile pagination', () => {
  it('formats paginated titles for public user profiles and omits page suffix for page 1, private, or 404 profiles', () => {
    assert.equal(
      resolveCommunityPageTitle({
        activeNav: 'profile',
        siteName: 'dev社区',
        activeTag: '',
        sort: 'latest',
        page: 1,
        topicsPage: 1,
        profilePage: 1,
        viewingProfileMeta: {
          nickname: '官方趋势',
          notFound: false,
          isPrivate: false,
        },
      }),
      '官方趋势的主页 - dev社区',
    );

    assert.equal(
      resolveCommunityPageTitle({
        activeNav: 'profile',
        siteName: 'dev社区',
        activeTag: '',
        sort: 'latest',
        page: 1,
        topicsPage: 1,
        profilePage: 2,
        viewingProfileMeta: {
          nickname: '官方趋势',
          notFound: false,
          isPrivate: false,
        },
      }),
      '官方趋势的主页 - 第 2 页 - dev社区',
    );

    assert.equal(
      resolveCommunityPageTitle({
        activeNav: 'profile',
        siteName: 'dev社区',
        activeTag: '',
        sort: 'latest',
        page: 1,
        topicsPage: 1,
        profilePage: 3,
        viewingProfileMeta: {
          nickname: '私密作者',
          notFound: false,
          isPrivate: true,
        },
      }),
      '私密作者的主页 - dev社区',
    );

    assert.equal(
      resolveCommunityPageTitle({
        activeNav: 'profile',
        siteName: 'dev社区',
        activeTag: '',
        sort: 'latest',
        page: 1,
        topicsPage: 1,
        profilePage: 2,
        viewingProfileMeta: {
          nickname: null,
          notFound: true,
        },
      }),
      '用户不存在 - dev社区',
    );

    assert.equal(
      resolveCommunityPageTitle({
        activeNav: 'profile',
        siteName: 'dev社区',
        activeTag: '',
        sort: 'latest',
        page: 1,
        topicsPage: 1,
        profilePage: 2,
        viewingProfileMeta: null,
        fallbackProfileNickname: null,
      }),
      null,
    );
  });
});

describe('syncSeoHead unified head link synchronization', () => {
  it('matches server USER_SEO_PAGE_SIZE and oEmbed URL format', () => {
    assert.equal(USER_SEO_PAGE_SIZE, 12);
    assert.equal(
      buildPostOembedHref(
        'https://community.example.com/',
        'https://community.example.com/posts/post-1',
      ),
      'https://community.example.com/api/oembed?url=https%3A%2F%2Fcommunity.example.com%2Fposts%2Fpost-1&format=json',
    );
  });

  it('preserves SSR canonical while pending and avoids redundant href writes when unchanged', () => {
    const { doc, links } = createMockDocument([
      {
        rel: 'alternate',
        type: 'application/rss+xml',
        title: 'dev社区 - 最新动态 RSS',
        href: 'https://community.example.com/rss.xml',
      },
      {
        rel: 'canonical',
        href: 'https://community.example.com/',
      },
    ]);

    // Pending state (canonicalHref: undefined) does not clobber SSR canonical
    syncSeoHead(
      {
        canonicalHref: undefined,
        topicRss: null,
        userRss: null,
        oembed: null,
        relMeUrls: null,
      },
      doc,
    );
    const canonical = links.find((l) => l.rel === 'canonical');
    assert.ok(canonical);
    assert.equal(canonical.href, 'https://community.example.com/');
    assert.equal(canonical.hrefWrites, 0);

    // Syncing identical canonical href performs zero writes
    syncSeoHead(
      {
        canonicalHref: 'https://community.example.com/',
        topicRss: null,
        userRss: null,
        oembed: null,
        relMeUrls: null,
      },
      doc,
    );
    assert.equal(canonical.hrefWrites, 0);
  });

  it('recognizes SSR tags without data-* attributes, deduplicates, syncs across SPA routes, and preserves site RSS and static links', () => {
    const origin = 'https://community.example.com';
    const postUrl = `${origin}${buildPostHref('p-100')}`;
    const postOembed = buildPostOembedHref(origin, postUrl);

    // Initial SSR head on a post detail page (no data-* attributes)
    const { doc, links } = createMockDocument([
      { rel: 'icon', href: '/favicon.ico' },
      { rel: 'stylesheet', href: '/assets/index.css' },
      {
        rel: 'alternate',
        type: 'application/rss+xml',
        title: 'dev社区 - 最新动态 RSS',
        href: `${origin}/rss.xml`,
      },
      {
        rel: 'canonical',
        href: postUrl,
      },
      {
        rel: 'alternate',
        type: 'application/json+oembed',
        title: 'SSR 帖子标题 | dev社区',
        href: postOembed,
      },
    ]);

    // 1. Hydrate on post detail -> reuses SSR tags without duplicates
    syncSeoHead(
      {
        canonicalHref: postUrl,
        topicRss: null,
        userRss: null,
        oembed: {
          href: postOembed,
          title: 'SSR 帖子标题 | dev社区',
        },
        relMeUrls: null,
      },
      doc,
    );
    assert.equal(links.filter((l) => l.rel === 'canonical').length, 1);
    assert.equal(
      links.filter((l) => l.type === 'application/json+oembed').length,
      1,
    );
    assert.equal(
      links.filter((l) => l.type === 'application/rss+xml').length,
      1,
    );

    // 2. SPA navigate to public user profile -> clears oEmbed, adds user RSS & deduplicated rel="me"
    const userRssHref = `${origin}${buildUserRssHref('alice')}`;
    syncSeoHead(
      {
        canonicalHref: `${origin}/users/alice`,
        topicRss: null,
        userRss: {
          href: userRssHref,
          title: 'Alice的动态 - dev社区 RSS',
        },
        oembed: null,
        relMeUrls: [
          ' https://github.com/alice ',
          'https://alice.dev',
          'https://github.com/alice',
          '   ',
        ],
      },
      doc,
    );
    assert.equal(
      links.filter((l) => l.type === 'application/json+oembed').length,
      0,
    );
    assert.equal(
      links.find((l) => l.rel === 'canonical')?.href,
      `${origin}/users/alice`,
    );
    const rssAfterUser = links.filter((l) => l.type === 'application/rss+xml');
    assert.equal(rssAfterUser.length, 2);
    assert.ok(rssAfterUser.some((l) => l.href === `${origin}/rss.xml`));
    assert.ok(rssAfterUser.some((l) => l.href === userRssHref));
    assert.deepEqual(
      links.filter((l) => l.rel === 'me').map((l) => l.href),
      ['https://github.com/alice', 'https://alice.dev'],
    );

    // 3. SPA navigate to topic feed -> clears user RSS & rel="me", adds topic RSS
    const topicRssHref = `${origin}${buildTopicRssHref('Rust')}`;
    syncSeoHead(
      {
        canonicalHref: `${origin}/topics/Rust`,
        topicRss: {
          href: topicRssHref,
          title: '#Rust - dev社区 RSS',
        },
        userRss: null,
        oembed: null,
        relMeUrls: null,
      },
      doc,
    );
    assert.equal(links.filter((l) => l.rel === 'me').length, 0);
    const rssAfterTopic = links.filter((l) => l.type === 'application/rss+xml');
    assert.equal(rssAfterTopic.length, 2);
    assert.ok(rssAfterTopic.some((l) => l.href === `${origin}/rss.xml`));
    assert.ok(rssAfterTopic.some((l) => l.href === topicRssHref));

    // 4. SPA navigate to 404 or private page -> removes canonical and all route discovery tags, keeps site RSS & static links
    syncSeoHead(
      {
        canonicalHref: null,
        topicRss: null,
        userRss: null,
        oembed: null,
        relMeUrls: null,
      },
      doc,
    );
    assert.equal(links.filter((l) => l.rel === 'canonical').length, 0);
    assert.equal(
      links.filter((l) => l.type === 'application/json+oembed').length,
      0,
    );
    assert.equal(links.filter((l) => l.rel === 'me').length, 0);
    const remainingRss = links.filter((l) => l.type === 'application/rss+xml');
    assert.equal(remainingRss.length, 1);
    assert.equal(remainingRss[0]?.href, `${origin}/rss.xml`);
    assert.ok(links.some((l) => l.rel === 'icon' && l.href === '/favicon.ico'));
    assert.ok(
      links.some(
        (l) => l.rel === 'stylesheet' && l.href === '/assets/index.css',
      ),
    );
  });

  it('cleans up SSR-rendered user RSS and topic RSS tags that lack data-rss-feed attributes', () => {
    const origin = 'https://community.example.com';
    const { doc, links } = createMockDocument([
      {
        rel: 'alternate',
        type: 'application/rss+xml',
        title: 'dev社区 RSS',
        href: '/rss.xml',
        dataset: { rssFeed: 'site' },
      },
      {
        rel: 'alternate',
        type: 'application/rss+xml',
        title: 'Alice的动态 - dev社区 RSS',
        href: `${origin}/users/alice/rss.xml`,
      },
      {
        rel: 'alternate',
        type: 'application/rss+xml',
        title: '#AI - dev社区 RSS',
        href: `${origin}/topics/AI/rss.xml`,
      },
      {
        rel: 'me',
        href: 'https://github.com/alice',
      },
    ]);

    syncSeoHead(
      {
        canonicalHref: `${origin}/`,
        topicRss: null,
        userRss: null,
        oembed: null,
        relMeUrls: null,
      },
      doc,
    );

    const remainingRss = links.filter((l) => l.type === 'application/rss+xml');
    assert.equal(remainingRss.length, 1);
    assert.equal(remainingRss[0]?.href, '/rss.xml');
    assert.equal(links.filter((l) => l.rel === 'me').length, 0);
  });
});
