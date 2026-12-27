import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildPostHref,
  buildTopicRssHref,
  buildUserRssHref,
  DEFAULT_INDEX_ROBOTS,
  getBrowserUrlForView,
  hasNonIndexableProfileSearch,
  NOINDEX_FOLLOW_ROBOTS,
  NOINDEX_ROBOTS,
  resolveCanonicalPath,
  resolveCommunityPageTitle,
  resolvePaginationLinks,
  resolveRobotsDirective,
} from '@/lib/routes';
import {
  buildPostOembedHref,
  clearCommunitySeoHead,
  resolveTopicRssDescriptor,
  type SeoHeadDocumentLike,
  type SeoLinkElementLike,
  type SeoMetaElementLike,
  syncPrivatePageSeoHead,
  syncSeoHead,
  USER_SEO_PAGE_SIZE,
} from '@/lib/seo-head';

interface MockLinkElement extends SeoLinkElementLike {
  hrefWrites: number;
  _href: string;
}

interface MockMetaElement extends SeoMetaElementLike {
  contentWrites: number;
  _content: string;
}

function createMockDocument(
  initialLinks: Array<{
    rel: string;
    type?: string;
    title?: string;
    href: string;
    dataset?: Record<string, string | undefined>;
  }> = [],
  initialMetas: Array<{
    name: string;
    content: string;
  }> = [],
): {
  doc: SeoHeadDocumentLike;
  links: MockLinkElement[];
  metas: MockMetaElement[];
} {
  const links: MockLinkElement[] = [];
  const metas: MockMetaElement[] = [];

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

  const makeMeta = (init?: {
    name?: string;
    content?: string;
  }): MockMetaElement => {
    const el: MockMetaElement = {
      name: init?.name ?? '',
      _content: init?.content ?? '',
      contentWrites: 0,
      parentNode: null,
      get content(): string {
        return this._content;
      },
      set content(value: string) {
        this.contentWrites += 1;
        this._content = value;
      },
      getAttribute(name: string): string | null {
        if (name === 'name') return this.name || null;
        if (name === 'content') return this._content || null;
        return null;
      },
      remove(): void {
        const idx = metas.indexOf(this);
        if (idx !== -1) {
          metas.splice(idx, 1);
        }
        this.parentNode = null;
      },
    };
    return el;
  };

  const head = {
    appendChild(node: SeoLinkElementLike | SeoMetaElementLike): unknown {
      if ('rel' in node) {
        const mockLink = node as MockLinkElement;
        if (!links.includes(mockLink)) {
          links.push(mockLink);
        }
        mockLink.parentNode = head;
        return mockLink;
      }
      const mockMeta = node as MockMetaElement;
      if (!metas.includes(mockMeta)) {
        metas.push(mockMeta);
      }
      mockMeta.parentNode = head;
      return mockMeta;
    },
  };

  for (const item of initialLinks) {
    head.appendChild(makeLink(item));
  }
  for (const item of initialMetas) {
    head.appendChild(makeMeta(item));
  }

  function createElement(tagName: 'link'): SeoLinkElementLike;
  function createElement(tagName: 'meta'): SeoMetaElementLike;
  function createElement(
    tagName: 'link' | 'meta',
  ): SeoLinkElementLike | SeoMetaElementLike {
    return tagName === 'meta' ? makeMeta() : makeLink();
  }

  const doc: SeoHeadDocumentLike = {
    head,
    createElement,
    querySelectorAll(
      selector: string,
    ): Iterable<SeoLinkElementLike | SeoMetaElementLike> {
      if (selector === 'meta[name="robots"]') {
        return metas.filter((el) => el.name === 'robots');
      }
      if (selector === 'link[rel="canonical"]') {
        return links.filter((el) => el.rel === 'canonical');
      }
      if (selector === 'link[rel="prev"]') {
        return links.filter((el) => el.rel === 'prev');
      }
      if (selector === 'link[rel="next"]') {
        return links.filter((el) => el.rel === 'next');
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

  return { doc, links, metas };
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

  it('supports three-state robots meta synchronization, deduplication, and zero redundant writes', () => {
    const { doc, metas } = createMockDocument(
      [],
      [
        { name: 'robots', content: NOINDEX_FOLLOW_ROBOTS },
        { name: 'robots', content: NOINDEX_FOLLOW_ROBOTS },
      ],
    );

    // 1. undefined preserves existing SSR robots tags while async data loads
    syncSeoHead({ robots: undefined }, doc);
    assert.equal(metas.length, 2);
    assert.equal(metas[0]?.contentWrites, 0);

    // 2. matching string deduplicates without writing content
    syncSeoHead({ robots: NOINDEX_FOLLOW_ROBOTS }, doc);
    assert.equal(metas.length, 1);
    assert.equal(metas[0]?.content, NOINDEX_FOLLOW_ROBOTS);
    assert.equal(metas[0]?.contentWrites, 0);

    // 3. updating to indexable directive updates single meta tag in place
    syncSeoHead({ robots: DEFAULT_INDEX_ROBOTS }, doc);
    assert.equal(metas.length, 1);
    assert.equal(metas[0]?.content, DEFAULT_INDEX_ROBOTS);
    assert.equal(metas[0]?.contentWrites, 1);

    // 4. repeating same directive performs zero writes
    syncSeoHead({ robots: DEFAULT_INDEX_ROBOTS }, doc);
    assert.equal(metas[0]?.contentWrites, 1);

    // 5. null removes meta[name="robots"]
    syncSeoHead({ robots: null }, doc);
    assert.equal(metas.length, 0);

    // 6. string after null creates a new meta[name="robots"]
    syncSeoHead({ robots: NOINDEX_ROBOTS }, doc);
    assert.equal(metas.length, 1);
    assert.equal(metas[0]?.name, 'robots');
    assert.equal(metas[0]?.content, NOINDEX_ROBOTS);
  });

  it('supports three-state prev/next synchronization, deduplication, and removal on SPA transitions', () => {
    const origin = 'https://community.example.com';
    const { doc, links, metas } = createMockDocument(
      [
        { rel: 'canonical', href: `${origin}/?page=2` },
        { rel: 'prev', href: `${origin}/` },
        { rel: 'prev', href: `${origin}/` },
        { rel: 'next', href: `${origin}/?page=3` },
        { rel: 'next', href: `${origin}/?page=3` },
      ],
      [{ name: 'robots', content: DEFAULT_INDEX_ROBOTS }],
    );

    // 1. undefined preserves existing SSR prev/next during hydration
    syncSeoHead({ prevHref: undefined, nextHref: undefined }, doc);
    assert.equal(links.filter((l) => l.rel === 'prev').length, 2);
    assert.equal(links.filter((l) => l.rel === 'next').length, 2);

    // 2. syncing identical prev/next deduplicates with zero href writes
    syncSeoHead(
      {
        prevHref: `${origin}/`,
        nextHref: `${origin}/?page=3`,
      },
      doc,
    );
    const prevLink = links.find((l) => l.rel === 'prev');
    const nextLink = links.find((l) => l.rel === 'next');
    assert.equal(links.filter((l) => l.rel === 'prev').length, 1);
    assert.equal(links.filter((l) => l.rel === 'next').length, 1);
    assert.equal(prevLink?.hrefWrites, 0);
    assert.equal(nextLink?.hrefWrites, 0);

    // 3. SPA navigate from /?page=2 to /?sort=hot -> removes prev/next and sets noindex, follow
    syncSeoHead(
      {
        robots: NOINDEX_FOLLOW_ROBOTS,
        canonicalHref: `${origin}/`,
        prevHref: null,
        nextHref: null,
      },
      doc,
    );
    assert.equal(links.filter((l) => l.rel === 'prev').length, 0);
    assert.equal(links.filter((l) => l.rel === 'next').length, 0);
    assert.equal(metas.length, 1);
    assert.equal(metas[0]?.content, NOINDEX_FOLLOW_ROBOTS);

    // 4. SPA navigate from /?sort=hot to public post detail -> updates robots to indexable, keeps prev/next absent
    const postUrl = `${origin}/posts/post-42`;
    syncSeoHead(
      {
        robots: DEFAULT_INDEX_ROBOTS,
        canonicalHref: postUrl,
        prevHref: null,
        nextHref: null,
        oembed: {
          href: buildPostOembedHref(origin, postUrl),
          title: '帖子标题 | dev社区',
        },
      },
      doc,
    );
    assert.equal(metas.length, 1);
    assert.equal(metas[0]?.content, DEFAULT_INDEX_ROBOTS);
    assert.equal(links.find((l) => l.rel === 'canonical')?.href, postUrl);
    assert.equal(links.filter((l) => l.rel === 'prev').length, 0);
    assert.equal(links.filter((l) => l.rel === 'next').length, 0);
    assert.equal(
      links.filter((l) => l.type === 'application/json+oembed').length,
      1,
    );
  });

  it('clears public tags on CommunityPage unmount and isolates private Settings/Admin pages while preserving site RSS and static assets', () => {
    const origin = 'https://community.example.com';
    const { doc, links, metas } = createMockDocument(
      [
        { rel: 'icon', href: '/favicon.ico' },
        { rel: 'stylesheet', href: '/assets/index.css' },
        {
          rel: 'alternate',
          type: 'application/rss+xml',
          title: 'dev社区 RSS',
          href: '/rss.xml',
          dataset: { rssFeed: 'site' },
        },
        { rel: 'canonical', href: `${origin}/users/alice?page=2` },
        { rel: 'prev', href: `${origin}/users/alice` },
        { rel: 'next', href: `${origin}/users/alice?page=3` },
        {
          rel: 'alternate',
          type: 'application/rss+xml',
          title: 'Alice RSS',
          href: `${origin}/users/alice/rss.xml`,
        },
        {
          rel: 'alternate',
          type: 'application/rss+xml',
          title: '#Rust RSS',
          href: `${origin}/topics/Rust/rss.xml`,
        },
        {
          rel: 'alternate',
          type: 'application/json+oembed',
          title: 'Post oEmbed',
          href: buildPostOembedHref(origin, `${origin}/posts/p-1`),
        },
        { rel: 'me', href: 'https://github.com/alice' },
      ],
      [{ name: 'robots', content: DEFAULT_INDEX_ROBOTS }],
    );

    // 1. CommunityPage unmounts
    clearCommunitySeoHead(doc);
    assert.equal(links.filter((l) => l.rel === 'canonical').length, 0);
    assert.equal(links.filter((l) => l.rel === 'prev').length, 0);
    assert.equal(links.filter((l) => l.rel === 'next').length, 0);
    assert.equal(
      links.filter((l) => l.type === 'application/json+oembed').length,
      0,
    );
    assert.equal(links.filter((l) => l.rel === 'me').length, 0);
    assert.equal(
      links.filter((l) => l.type === 'application/rss+xml').length,
      1,
    );
    assert.equal(
      links.find((l) => l.type === 'application/rss+xml')?.href,
      '/rss.xml',
    );

    // 2. SettingsPage or AdminPage mounts
    syncPrivatePageSeoHead(doc);
    assert.equal(metas.length, 1);
    assert.equal(metas[0]?.content, NOINDEX_ROBOTS);
    assert.equal(links.filter((l) => l.rel === 'canonical').length, 0);
    assert.equal(links.filter((l) => l.rel === 'prev').length, 0);
    assert.equal(links.filter((l) => l.rel === 'next').length, 0);
    assert.equal(links.filter((l) => l.rel === 'me').length, 0);
    assert.equal(
      links.filter((l) => l.type === 'application/rss+xml').length,
      1,
    );
    assert.equal(
      links.find((l) => l.type === 'application/rss+xml')?.href,
      '/rss.xml',
    );
    assert.ok(links.some((l) => l.rel === 'icon' && l.href === '/favicon.ico'));
    assert.ok(
      links.some(
        (l) => l.rel === 'stylesheet' && l.href === '/assets/index.css',
      ),
    );
  });

  it('accepts native DOM Document without type assertions and safely ignores malformed queried nodes', () => {
    // Compile-time static type assertions: native Document satisfies SeoHeadDocumentLike<HTMLLinkElement, HTMLMetaElement>
    // and can be passed directly to syncSeoHead / clearCommunitySeoHead / syncPrivatePageSeoHead without casting.
    const verifyNativeDocumentCompatibility = (nativeDoc: Document): void => {
      const typedDoc: SeoHeadDocumentLike<HTMLLinkElement, HTMLMetaElement> =
        nativeDoc;
      syncSeoHead({ canonicalHref: 'https://community.example.com/' });
      syncSeoHead(
        { canonicalHref: 'https://community.example.com/' },
        nativeDoc,
      );
      syncSeoHead(
        { canonicalHref: 'https://community.example.com/' },
        typedDoc,
      );
      clearCommunitySeoHead();
      clearCommunitySeoHead(nativeDoc);
      syncPrivatePageSeoHead();
      syncPrivatePageSeoHead(nativeDoc);
    };
    assert.equal(typeof verifyNativeDocumentCompatibility, 'function');

    // Runtime guard check: non-link / non-meta or incomplete nodes from querySelectorAll are filtered safely
    const { doc: baseDoc, links, metas } = createMockDocument();
    const docWithMalformedNodes: SeoHeadDocumentLike = {
      head: baseDoc.head,
      createElement: baseDoc.createElement,
      querySelectorAll(selector: string): Iterable<unknown> {
        return [
          null,
          undefined,
          { tagName: 'DIV' },
          { rel: 'canonical', href: 'https://example.invalid/' },
          { name: 'robots', content: 'noindex' },
          ...baseDoc.querySelectorAll(selector),
        ];
      },
    };

    syncSeoHead(
      {
        robots: DEFAULT_INDEX_ROBOTS,
        canonicalHref: 'https://community.example.com/',
        oembed: {
          href: buildPostOembedHref(
            'https://community.example.com',
            'https://community.example.com/posts/1',
          ),
          title: '帖子标题',
        },
        relMeUrls: ['https://github.com/alice'],
      },
      docWithMalformedNodes,
    );

    assert.equal(metas.length, 1);
    assert.equal(metas[0]?.content, DEFAULT_INDEX_ROBOTS);
    assert.equal(
      links.find((l) => l.rel === 'canonical')?.href,
      'https://community.example.com/',
    );
    assert.equal(
      links.filter((l) => l.type === 'application/json+oembed').length,
      1,
    );
    assert.deepEqual(
      links.filter((l) => l.rel === 'me').map((l) => l.href),
      ['https://github.com/alice'],
    );
  });
});

describe('resolveRobotsDirective and resolvePaginationLinks', () => {
  it('matches server edge-seo robots directives across public, filtered, thin, private, unlisted, and 404 routes', () => {
    // Public indexable routes
    assert.equal(
      resolveRobotsDirective({
        activeNav: 'feed',
        detailPostId: null,
        viewingUserId: null,
        page: 1,
        totalPages: 3,
      }),
      DEFAULT_INDEX_ROBOTS,
    );
    assert.equal(
      resolveRobotsDirective({
        activeNav: 'feed',
        detailPostId: null,
        viewingUserId: null,
        activeTag: 'Rust',
        page: 1,
        totalPages: 2,
        totalItems: 5,
      }),
      DEFAULT_INDEX_ROBOTS,
    );
    assert.equal(
      resolveRobotsDirective({
        activeNav: 'post',
        detailPostId: 'p-1',
        detailPostVisibility: 'public',
        viewingUserId: null,
      }),
      DEFAULT_INDEX_ROBOTS,
    );
    assert.equal(
      resolveRobotsDirective({
        activeNav: 'profile',
        detailPostId: null,
        viewingUserId: 'alice',
        profilePostsCount: 4,
        page: 1,
        totalPages: 1,
      }),
      DEFAULT_INDEX_ROBOTS,
    );
    assert.equal(
      resolveRobotsDirective({
        activeNav: 'starter_packs',
        detailPostId: null,
        viewingUserId: null,
        page: 1,
        totalPages: 1,
        totalItems: 3,
      }),
      DEFAULT_INDEX_ROBOTS,
    );
    assert.equal(
      resolveRobotsDirective({
        activeNav: 'starter_pack',
        detailPostId: null,
        viewingUserId: null,
        starterPackId: 'pack-1',
        starterPackMembersCount: 4,
      }),
      DEFAULT_INDEX_ROBOTS,
    );

    // noindex, follow routes (filters, sort=hot, out-of-range, thin content)
    assert.equal(
      resolveRobotsDirective({
        activeNav: 'feed',
        detailPostId: null,
        viewingUserId: null,
        sort: 'hot',
      }),
      NOINDEX_FOLLOW_ROBOTS,
    );
    assert.equal(
      resolveRobotsDirective({
        activeNav: 'feed',
        detailPostId: null,
        viewingUserId: null,
        lang: 'zh',
      }),
      NOINDEX_FOLLOW_ROBOTS,
    );
    assert.equal(
      resolveRobotsDirective({
        activeNav: 'feed',
        detailPostId: null,
        viewingUserId: null,
        page: 99,
        totalPages: 2,
      }),
      NOINDEX_FOLLOW_ROBOTS,
    );
    assert.equal(
      resolveRobotsDirective({
        activeNav: 'feed',
        detailPostId: null,
        viewingUserId: null,
        activeTag: 'NewTag',
        totalItems: 1,
      }),
      NOINDEX_FOLLOW_ROBOTS,
    );
    assert.equal(
      resolveRobotsDirective({
        activeNav: 'starter_packs',
        detailPostId: null,
        viewingUserId: null,
        page: 1,
        totalPages: 1,
        totalItems: 0,
      }),
      NOINDEX_FOLLOW_ROBOTS,
    );
    assert.equal(
      resolveRobotsDirective({
        activeNav: 'starter_pack',
        detailPostId: null,
        viewingUserId: null,
        starterPackId: 'empty-pack',
        starterPackMembersCount: 0,
      }),
      NOINDEX_FOLLOW_ROBOTS,
    );
    assert.equal(
      resolveRobotsDirective({
        activeNav: 'profile',
        detailPostId: null,
        viewingUserId: 'empty-user',
        profilePostsCount: 0,
      }),
      NOINDEX_FOLLOW_ROBOTS,
    );
    assert.equal(
      resolveRobotsDirective({
        activeNav: 'topics',
        detailPostId: null,
        viewingUserId: null,
        page: 5,
        totalPages: 2,
      }),
      NOINDEX_FOLLOW_ROBOTS,
    );

    // noindex, nofollow routes (private, self profile, unlisted post, 404)
    for (const nav of [
      'bookmarks',
      'notifications',
      'messages',
      'moderation_list',
    ] as const) {
      assert.equal(
        resolveRobotsDirective({
          activeNav: nav,
          detailPostId: null,
          viewingUserId: null,
        }),
        NOINDEX_ROBOTS,
      );
    }
    assert.equal(
      resolveRobotsDirective({
        activeNav: 'profile',
        detailPostId: null,
        viewingUserId: 'me',
      }),
      NOINDEX_ROBOTS,
    );
    assert.equal(
      resolveRobotsDirective({
        activeNav: 'profile',
        detailPostId: null,
        viewingUserId: 'private-user',
        profileIsPrivate: true,
      }),
      NOINDEX_ROBOTS,
    );
    assert.equal(
      resolveRobotsDirective({
        activeNav: 'profile',
        detailPostId: null,
        viewingUserId: 'missing-user',
        profileNotFound: true,
      }),
      NOINDEX_ROBOTS,
    );
    assert.equal(
      resolveRobotsDirective({
        activeNav: 'post',
        detailPostId: 'unlisted-1',
        detailPostVisibility: 'unlisted',
        viewingUserId: null,
      }),
      NOINDEX_ROBOTS,
    );
    assert.equal(
      resolveRobotsDirective({
        activeNav: 'post',
        detailPostId: 'missing-1',
        detailPostNotFound: true,
        viewingUserId: null,
      }),
      NOINDEX_ROBOTS,
    );
    assert.equal(
      resolveRobotsDirective({
        activeNav: 'starter_pack',
        detailPostId: null,
        viewingUserId: null,
        starterPackId: 'missing-pack',
        starterPackNotFound: true,
      }),
      NOINDEX_ROBOTS,
    );
  });

  it('computes prev/next pagination paths only for unfiltered in-range paginated public views', () => {
    assert.deepEqual(
      resolvePaginationLinks({
        activeNav: 'feed',
        detailPostId: null,
        viewingUserId: null,
        page: 1,
        totalPages: 3,
      }),
      { prevPath: null, nextPath: '/?page=2' },
    );
    assert.deepEqual(
      resolvePaginationLinks({
        activeNav: 'feed',
        detailPostId: null,
        viewingUserId: null,
        page: 2,
        totalPages: 3,
      }),
      { prevPath: '/', nextPath: '/?page=3' },
    );
    assert.deepEqual(
      resolvePaginationLinks({
        activeNav: 'feed',
        detailPostId: null,
        viewingUserId: null,
        page: 3,
        totalPages: 3,
      }),
      { prevPath: '/?page=2', nextPath: null },
    );
    assert.deepEqual(
      resolvePaginationLinks({
        activeNav: 'feed',
        detailPostId: null,
        viewingUserId: null,
        activeTag: 'Rust',
        page: 2,
        totalPages: 4,
      }),
      { prevPath: '/topics/Rust', nextPath: '/topics/Rust?page=3' },
    );
    assert.deepEqual(
      resolvePaginationLinks({
        activeNav: 'topics',
        detailPostId: null,
        viewingUserId: null,
        page: 2,
        totalPages: 3,
      }),
      { prevPath: '/topics', nextPath: '/topics?page=3' },
    );
    assert.deepEqual(
      resolvePaginationLinks({
        activeNav: 'starter_packs',
        detailPostId: null,
        viewingUserId: null,
        page: 2,
        totalPages: 2,
      }),
      { prevPath: '/starter-packs', nextPath: null },
    );
    assert.deepEqual(
      resolvePaginationLinks({
        activeNav: 'profile',
        detailPostId: null,
        viewingUserId: 'alice',
        page: 2,
        totalPages: 3,
      }),
      { prevPath: '/users/alice', nextPath: '/users/alice?page=3' },
    );

    // Filtered, out-of-range, private, and non-paginated routes omit prev/next
    assert.deepEqual(
      resolvePaginationLinks({
        activeNav: 'feed',
        detailPostId: null,
        viewingUserId: null,
        sort: 'hot',
        page: 2,
        totalPages: 3,
      }),
      { prevPath: null, nextPath: null },
    );
    assert.deepEqual(
      resolvePaginationLinks({
        activeNav: 'feed',
        detailPostId: null,
        viewingUserId: null,
        lang: 'zh',
        page: 2,
        totalPages: 3,
      }),
      { prevPath: null, nextPath: null },
    );
    assert.deepEqual(
      resolvePaginationLinks({
        activeNav: 'feed',
        detailPostId: null,
        viewingUserId: null,
        page: 5,
        totalPages: 3,
      }),
      { prevPath: null, nextPath: null },
    );
    assert.deepEqual(
      resolvePaginationLinks({
        activeNav: 'post',
        detailPostId: 'p-1',
        viewingUserId: null,
        page: 2,
        totalPages: 3,
      }),
      { prevPath: null, nextPath: null },
    );
    assert.deepEqual(
      resolvePaginationLinks({
        activeNav: 'profile',
        detailPostId: null,
        viewingUserId: 'private-user',
        profileIsPrivate: true,
        page: 2,
        totalPages: 3,
      }),
      { prevPath: null, nextPath: null },
    );
  });
});

describe('getBrowserUrlForView lang filter preservation', () => {
  it('preserves lang query parameter when returning to home or topic feed', () => {
    assert.equal(
      getBrowserUrlForView('feed', null, undefined, {
        lang: 'zh',
      }),
      '/?lang=zh',
    );
    assert.equal(
      getBrowserUrlForView('feed', null, undefined, {
        tag: 'Rust',
        lang: 'en',
        page: 2,
      }),
      '/topics/Rust?lang=en&page=2',
    );
    assert.equal(
      getBrowserUrlForView('feed', null, undefined, {
        tag: 'Rust',
        sort: 'hot',
        lang: 'zh',
      }),
      '/topics/Rust?sort=hot&lang=zh',
    );
  });
});

describe('filtered profile canonical/pagination/robots and topic RSS gating', () => {
  it('detects non-empty q or tag search params for profile URLs', () => {
    assert.equal(hasNonIndexableProfileSearch(''), false);
    assert.equal(hasNonIndexableProfileSearch('?page=2'), false);
    assert.equal(hasNonIndexableProfileSearch('?q=&tag=%20&page=2'), false);
    assert.equal(hasNonIndexableProfileSearch('?q=test&page=2'), true);
    assert.equal(hasNonIndexableProfileSearch('?tag=ai&page=2'), true);
  });

  it('converges filtered profile page 2 canonical to page 1, emits noindex follow, and omits prev/next', () => {
    for (const filterOptions of [
      { profileHasFilterQuery: true },
      { query: 'test' },
      { activeTag: 'ai' },
    ]) {
      const options = {
        activeNav: 'profile' as const,
        detailPostId: null,
        viewingUserId: 'official_trends',
        profilePostsCount: 36,
        page: 2,
        totalPages: 3,
        ...filterOptions,
      };
      assert.equal(resolveCanonicalPath(options), '/users/official_trends');
      assert.equal(resolveRobotsDirective(options), NOINDEX_FOLLOW_ROBOTS);
      assert.deepEqual(resolvePaginationLinks(options), {
        prevPath: null,
        nextPath: null,
      });
    }

    // Explicit profileHasFilterQuery: false keeps unfiltered page 2 canonical/pagination even if feed state retained query/activeTag
    const unfilteredWithStaleFeedState = {
      activeNav: 'profile' as const,
      detailPostId: null,
      viewingUserId: 'official_trends',
      profileHasFilterQuery: false,
      profilePostsCount: 36,
      query: 'stale-feed-query',
      activeTag: 'Rust',
      page: 2,
      totalPages: 3,
    };
    assert.equal(
      resolveCanonicalPath(unfilteredWithStaleFeedState),
      '/users/official_trends?page=2',
    );
    assert.equal(
      resolveRobotsDirective(unfilteredWithStaleFeedState),
      DEFAULT_INDEX_ROBOTS,
    );
    assert.deepEqual(resolvePaginationLinks(unfilteredWithStaleFeedState), {
      prevPath: '/users/official_trends',
      nextPath: '/users/official_trends?page=3',
    });
  });

  it('gates topic RSS link with 3-state semantics across loading, empty, populated, and filtered-empty topic feeds', () => {
    const base = {
      activeNav: 'feed' as const,
      detailPostId: null,
      activeTag: 'Rust',
      origin: 'https://community.example.com',
      siteName: 'dev社区',
    };

    // 1. Still loading -> undefined (preserves SSR topic RSS link)
    const loadingDescriptor = resolveTopicRssDescriptor({
      ...base,
      isFeedPaginationReady: false,
      total: 0,
      hasNonIndexableFeedFilter: false,
    });
    assert.equal(loadingDescriptor, undefined);

    const { doc, links } = createMockDocument([
      {
        rel: 'alternate',
        type: 'application/rss+xml',
        title: 'dev社区 RSS',
        href: 'https://community.example.com/rss.xml',
        dataset: { rssFeed: 'site' },
      },
      {
        rel: 'alternate',
        type: 'application/rss+xml',
        title: '#Rust - dev社区 RSS',
        href: 'https://community.example.com/topics/Rust/rss.xml',
      },
    ]);
    syncSeoHead({ topicRss: loadingDescriptor }, doc);
    assert.equal(
      links.filter((l) => l.href.includes('/topics/Rust/rss.xml')).length,
      1,
    );

    // 2. Loaded unfiltered empty topic -> null (removes invalid topic RSS link, keeps site RSS)
    const emptyUnfilteredDescriptor = resolveTopicRssDescriptor({
      ...base,
      activeTag: 'notopic99',
      isFeedPaginationReady: true,
      total: 0,
      hasNonIndexableFeedFilter: false,
    });
    assert.equal(emptyUnfilteredDescriptor, null);
    syncSeoHead({ topicRss: emptyUnfilteredDescriptor }, doc);
    assert.equal(links.filter((l) => l.href.includes('/topics/')).length, 0);
    assert.equal(
      links.filter((l) => l.href === 'https://community.example.com/rss.xml')
        .length,
      1,
    );

    // 3. Loaded populated topic -> injects topic RSS descriptor
    const populatedDescriptor = resolveTopicRssDescriptor({
      ...base,
      isFeedPaginationReady: true,
      total: 5,
      hasNonIndexableFeedFilter: false,
    });
    assert.deepEqual(populatedDescriptor, {
      href: 'https://community.example.com/topics/Rust/rss.xml',
      title: '#Rust - dev社区 RSS',
    });
    syncSeoHead({ topicRss: populatedDescriptor }, doc);
    assert.equal(
      links.filter(
        (l) => l.href === 'https://community.example.com/topics/Rust/rss.xml',
      ).length,
      1,
    );

    // 4. Loaded filtered topic with 0 search results -> undefined (preserves valid topic RSS link)
    const emptyFilteredDescriptor = resolveTopicRssDescriptor({
      ...base,
      isFeedPaginationReady: true,
      total: 0,
      hasNonIndexableFeedFilter: true,
    });
    assert.equal(emptyFilteredDescriptor, undefined);
    syncSeoHead({ topicRss: emptyFilteredDescriptor }, doc);
    assert.equal(
      links.filter(
        (l) => l.href === 'https://community.example.com/topics/Rust/rss.xml',
      ).length,
      1,
    );

    // 5. Navigating away from topic -> null (clears topic RSS link)
    assert.equal(
      resolveTopicRssDescriptor({
        ...base,
        activeTag: '',
        isFeedPaginationReady: true,
        total: 10,
        hasNonIndexableFeedFilter: false,
      }),
      null,
    );
  });

  it('syncs noindex, clears canonical/pagination/feed links, and resolves 404 title for not_found view', () => {
    const seoRouteOptions = {
      activeNav: 'not_found' as const,
      detailPostId: null,
      viewingUserId: null,
    };

    assert.equal(resolveCanonicalPath(seoRouteOptions), null);
    assert.equal(resolveRobotsDirective(seoRouteOptions), NOINDEX_ROBOTS);
    assert.deepEqual(resolvePaginationLinks(seoRouteOptions), {
      prevPath: null,
      nextPath: null,
    });
    assert.equal(
      resolveCommunityPageTitle({
        activeNav: 'not_found',
        siteName: 'dev社区',
        activeTag: '',
        sort: 'latest',
        page: 1,
        topicsPage: 1,
      }),
      '页面未找到 - dev社区',
    );

    const { doc, links, metas } = createMockDocument(
      [
        { rel: 'canonical', href: 'https://community.example.com/' },
        { rel: 'next', href: 'https://community.example.com/?page=2' },
        {
          rel: 'alternate',
          type: 'application/rss+xml',
          title: 'dev社区 RSS',
          href: 'https://community.example.com/rss.xml',
          dataset: { rssFeed: 'site' },
        },
        {
          rel: 'alternate',
          type: 'application/rss+xml',
          title: '#Rust - dev社区 RSS',
          href: 'https://community.example.com/topics/Rust/rss.xml',
          dataset: { rssFeed: 'topic' },
        },
      ],
      [{ name: 'robots', content: DEFAULT_INDEX_ROBOTS }],
    );

    syncSeoHead(
      {
        robots: resolveRobotsDirective(seoRouteOptions),
        canonicalHref: resolveCanonicalPath(seoRouteOptions),
        prevHref: null,
        nextHref: null,
        topicRss: null,
        userRss: null,
        oembed: null,
        relMeUrls: null,
      },
      doc,
    );

    assert.equal(metas.length, 1);
    assert.equal(metas[0]?.content, NOINDEX_ROBOTS);
    assert.equal(
      links.filter((l) => l.rel === 'canonical').length,
      0,
      'canonical link must be removed on 404 route',
    );
    assert.equal(
      links.filter((l) => l.rel === 'next' || l.rel === 'prev').length,
      0,
    );
    assert.equal(links.filter((l) => l.href.includes('/topics/')).length, 0);
    assert.equal(
      links.filter((l) => l.href === 'https://community.example.com/rss.xml')
        .length,
      1,
      'site-wide RSS link must remain intact',
    );
  });

  it('preserves SSR noindex, nofollow and removes personal RSS discovery link on hydration for noindex users and derivative views', () => {
    const cases = [
      {
        label: 'noindex profile',
        options: {
          activeNav: 'profile' as const,
          detailPostId: null,
          viewingUserId: 'u_noindex',
          profilePostsCount: 12,
          profileNoindex: true,
        },
        expectedRobots: NOINDEX_ROBOTS,
      },
      {
        label: 'public post by noindex author',
        options: {
          activeNav: 'post' as const,
          detailPostId: 'p_noindex',
          viewingUserId: null,
          detailPostVisibility: 'public',
          detailPostAuthorNoindex: true,
        },
        expectedRobots: NOINDEX_ROBOTS,
      },
      {
        label: 'starter pack by noindex creator',
        options: {
          activeNav: 'starter_pack' as const,
          detailPostId: null,
          viewingUserId: null,
          starterPackId: 'sp_noindex',
          starterPackMembersCount: 5,
          starterPackCreatorIsPrivate: false,
          starterPackCreatorNoindex: true,
        },
        expectedRobots: NOINDEX_ROBOTS,
      },
      {
        label: 'starter pack by private creator',
        options: {
          activeNav: 'starter_pack' as const,
          detailPostId: null,
          viewingUserId: null,
          starterPackId: 'sp_private',
          starterPackMembersCount: 5,
          starterPackCreatorIsPrivate: true,
          starterPackCreatorNoindex: false,
        },
        expectedRobots: NOINDEX_FOLLOW_ROBOTS,
      },
      {
        label: 'curated list by noindex creator',
        options: {
          activeNav: 'curated_list' as const,
          detailPostId: null,
          viewingUserId: null,
          curatedListId: 'list_noindex',
          curatedListVisibility: 'public' as const,
          curatedListMembersCount: 4,
          curatedListCreatorIsPrivate: false,
          curatedListCreatorNoindex: true,
        },
        expectedRobots: NOINDEX_ROBOTS,
      },
      {
        label: 'curated list by private creator',
        options: {
          activeNav: 'curated_list' as const,
          detailPostId: null,
          viewingUserId: null,
          curatedListId: 'list_private',
          curatedListVisibility: 'public' as const,
          curatedListMembersCount: 4,
          curatedListCreatorIsPrivate: true,
          curatedListCreatorNoindex: false,
        },
        expectedRobots: NOINDEX_FOLLOW_ROBOTS,
      },
      {
        label: 'empty public curated list',
        options: {
          activeNav: 'curated_list' as const,
          detailPostId: null,
          viewingUserId: null,
          curatedListId: 'list_empty',
          curatedListVisibility: 'public' as const,
          curatedListMembersCount: 0,
          curatedListCreatorIsPrivate: false,
          curatedListCreatorNoindex: false,
        },
        expectedRobots: NOINDEX_FOLLOW_ROBOTS,
      },
      {
        label: 'indexable public curated list with members',
        options: {
          activeNav: 'curated_list' as const,
          detailPostId: null,
          viewingUserId: null,
          curatedListId: 'list_public_ok',
          curatedListVisibility: 'public' as const,
          curatedListMembersCount: 4,
          curatedListCreatorIsPrivate: false,
          curatedListCreatorNoindex: false,
        },
        expectedRobots: DEFAULT_INDEX_ROBOTS,
      },
    ];

    for (const testCase of cases) {
      const { doc, links, metas } = createMockDocument(
        [
          {
            rel: 'alternate',
            type: 'application/rss+xml',
            title: 'dev社区 RSS',
            href: 'https://community.example.com/rss.xml',
            dataset: { rssFeed: 'site' },
          },
          {
            rel: 'alternate',
            type: 'application/rss+xml',
            title: 'NoindexUser的动态 - dev社区 RSS',
            href: 'https://community.example.com/users/u_noindex/rss.xml',
            dataset: { rssFeed: 'user' },
          },
        ],
        [{ name: 'robots', content: NOINDEX_ROBOTS }],
      );

      const resolvedRobots = resolveRobotsDirective(testCase.options);
      assert.equal(resolvedRobots, testCase.expectedRobots, testCase.label);

      syncSeoHead(
        {
          robots: resolvedRobots,
          userRss: null,
        },
        doc,
      );

      assert.equal(metas.length, 1, testCase.label);
      assert.equal(metas[0]?.content, testCase.expectedRobots, testCase.label);
      assert.equal(
        links.filter((l) => l.href.includes('/users/u_noindex/rss.xml')).length,
        0,
        `${testCase.label}: personal RSS link must be removed`,
      );
      assert.equal(
        links.filter((l) => l.href === 'https://community.example.com/rss.xml')
          .length,
        1,
        `${testCase.label}: site-wide RSS link must remain`,
      );
    }
  });
});
