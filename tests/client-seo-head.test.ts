import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isProfileLinkUrlItem, type ProfileLink } from '@shared/profile-links';
import {
  buildPostHref,
  buildTopicRssHref,
  buildUserRssHref,
  DEFAULT_INDEX_ROBOTS,
  getBrowserUrlForView,
  hasNonIndexableProfileSearch,
  NOINDEX_FOLLOW_ROBOTS,
  NOINDEX_ROBOTS,
  PROTECTED_MEDIA_INDEX_ROBOTS,
  resolveCanonicalPath,
  resolveCommunityPageTitle,
  resolvePaginationLinks,
  resolveRobotsDirective,
} from '@/lib/routes';
import {
  buildCommunitySeoRouteKey,
  buildDetailPostMeta,
  buildPostOembedHref,
  CLIENT_SENSITIVE_CONTENT_NOTICE,
  clearCommunitySeoHead,
  resolveClientPostContentProtection,
  resolveCommunityOgType,
  resolveCommunitySeoDescription,
  resolveTopicRssDescriptor,
  type SeoHeadDocumentLike,
  type SeoLinkElementLike,
  type SeoMetaElementLike,
  type SeoRemovableElementLike,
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
  _property: string;
}

interface MockJsonLdScript extends SeoRemovableElementLike {
  type: string;
  textContent: string;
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
    name?: string;
    property?: string;
    content: string;
  }> = [],
  initialJsonLdScripts: string[] = [],
): {
  doc: SeoHeadDocumentLike;
  links: MockLinkElement[];
  metas: MockMetaElement[];
  jsonLdScripts: MockJsonLdScript[];
} {
  const links: MockLinkElement[] = [];
  const metas: MockMetaElement[] = [];
  const jsonLdScripts: MockJsonLdScript[] = [];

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
    property?: string;
    content?: string;
  }): MockMetaElement => {
    const el: MockMetaElement = {
      name: init?.name ?? '',
      _property: init?.property ?? '',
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
        if (name === 'property') return this._property || null;
        if (name === 'content') return this._content || null;
        return null;
      },
      setAttribute(name: string, value: string): void {
        if (name === 'name') {
          this.name = value;
        } else if (name === 'property') {
          this._property = value;
        } else if (name === 'content') {
          this.content = value;
        }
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

  const makeJsonLdScript = (textContent: string): MockJsonLdScript => {
    const script: MockJsonLdScript = {
      type: 'application/ld+json',
      textContent,
      remove(): void {
        const idx = jsonLdScripts.indexOf(this);
        if (idx !== -1) {
          jsonLdScripts.splice(idx, 1);
        }
      },
    };
    return script;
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
  for (const textContent of initialJsonLdScripts) {
    jsonLdScripts.push(makeJsonLdScript(textContent));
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
    ): Iterable<
      SeoLinkElementLike | SeoMetaElementLike | SeoRemovableElementLike
    > {
      const metaNameMatch = /^meta\[name="([^"]+)"\]$/.exec(selector);
      if (metaNameMatch) {
        const targetName = metaNameMatch[1];
        return metas.filter((el) => el.name === targetName);
      }
      const metaPropertyMatch = /^meta\[property="([^"]+)"\]$/.exec(selector);
      if (metaPropertyMatch) {
        const targetProperty = metaPropertyMatch[1];
        return metas.filter(
          (el) => el.getAttribute('property') === targetProperty,
        );
      }
      if (selector === 'script[type="application/ld+json"]') {
        return [...jsonLdScripts];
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

  return { doc, links, metas, jsonLdScripts };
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
  it('detects non-empty q, tag, or tab search params for profile URLs', () => {
    assert.equal(hasNonIndexableProfileSearch(''), false);
    assert.equal(hasNonIndexableProfileSearch('?page=2'), false);
    assert.equal(
      hasNonIndexableProfileSearch('?q=&tag=%20&tab=%20&page=2'),
      false,
    );
    assert.equal(hasNonIndexableProfileSearch('?q=test&page=2'), true);
    assert.equal(hasNonIndexableProfileSearch('?tag=ai&page=2'), true);
    assert.equal(hasNonIndexableProfileSearch('?tab=likes'), true);
    assert.equal(hasNonIndexableProfileSearch('?tab=likes&page=2'), true);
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

describe('syncSeoHead description, Open Graph, and JSON-LD synchronization', () => {
  it('supports 3-state sync, deduplication, zero redundant writes, and removal for description and og:* meta tags', () => {
    const origin = 'https://community.example.com';
    const { doc, metas } = createMockDocument(
      [],
      [
        { name: 'description', content: '首屏帖子描述' },
        { name: 'description', content: '重复的首屏帖子描述' },
        { property: 'og:title', content: '首屏帖子标题 | dev社区' },
        { property: 'og:title', content: '重复的 OG 标题' },
        { property: 'og:description', content: '首屏帖子描述' },
        { property: 'og:url', content: `${origin}/posts/post-1` },
      ],
    );

    // 1. undefined preserves existing SSR meta tags while async data loads
    syncSeoHead(
      {
        description: undefined,
        ogTitle: undefined,
        ogDescription: undefined,
        ogUrl: undefined,
      },
      doc,
    );
    assert.equal(metas.filter((m) => m.name === 'description').length, 2);
    assert.equal(
      metas.filter((m) => m.getAttribute('property') === 'og:title').length,
      2,
    );

    // 2. matching string deduplicates with zero redundant content writes
    syncSeoHead(
      {
        description: '首屏帖子描述',
        ogTitle: '首屏帖子标题 | dev社区',
        ogDescription: '首屏帖子描述',
        ogUrl: `${origin}/posts/post-1`,
      },
      doc,
    );
    const descMeta = metas.find((m) => m.name === 'description');
    const ogTitleMeta = metas.find(
      (m) => m.getAttribute('property') === 'og:title',
    );
    const ogDescMeta = metas.find(
      (m) => m.getAttribute('property') === 'og:description',
    );
    const ogUrlMeta = metas.find(
      (m) => m.getAttribute('property') === 'og:url',
    );
    assert.equal(metas.filter((m) => m.name === 'description').length, 1);
    assert.equal(
      metas.filter((m) => m.getAttribute('property') === 'og:title').length,
      1,
    );
    assert.equal(descMeta?.contentWrites, 0);
    assert.equal(ogTitleMeta?.contentWrites, 0);
    assert.equal(ogDescMeta?.contentWrites, 0);
    assert.equal(ogUrlMeta?.contentWrites, 0);

    // 3. SPA route transition updates description and OG tags in place
    syncSeoHead(
      {
        description: 'Alice 的个人简介',
        ogTitle: 'Alice的主页 - dev社区',
        ogDescription: 'Alice 的个人简介',
        ogUrl: `${origin}/users/alice`,
      },
      doc,
    );
    assert.equal(descMeta?.content, 'Alice 的个人简介');
    assert.equal(descMeta?.contentWrites, 1);
    assert.equal(ogTitleMeta?.content, 'Alice的主页 - dev社区');
    assert.equal(ogTitleMeta?.contentWrites, 1);
    assert.equal(ogDescMeta?.content, 'Alice 的个人简介');
    assert.equal(ogDescMeta?.contentWrites, 1);
    assert.equal(ogUrlMeta?.content, `${origin}/users/alice`);
    assert.equal(ogUrlMeta?.contentWrites, 1);

    // 4. null removes description and OG tags
    syncSeoHead(
      {
        description: null,
        ogTitle: null,
        ogDescription: null,
        ogUrl: null,
      },
      doc,
    );
    assert.equal(metas.length, 0);

    // 5. string after null creates fresh meta tags with proper name/property attributes
    syncSeoHead(
      {
        description: '话题 #Rust 动态讨论',
        ogTitle: '#Rust - dev社区',
        ogDescription: '话题 #Rust 动态讨论',
        ogUrl: `${origin}/topics/Rust`,
      },
      doc,
    );
    assert.equal(metas.length, 4);
    assert.equal(
      metas.find((m) => m.name === 'description')?.content,
      '话题 #Rust 动态讨论',
    );
    assert.equal(
      metas.find((m) => m.getAttribute('property') === 'og:title')?.content,
      '#Rust - dev社区',
    );
    assert.equal(
      metas.find((m) => m.getAttribute('property') === 'og:description')
        ?.content,
      '话题 #Rust 动态讨论',
    );
    assert.equal(
      metas.find((m) => m.getAttribute('property') === 'og:url')?.content,
      `${origin}/topics/Rust`,
    );
  });

  it('preserves SSR JSON-LD on initial hydration and clears stale JSON-LD on cross-route SPA navigation, unmount, and private pages', () => {
    const origin = 'https://community.example.com';
    const { doc, metas, jsonLdScripts } = createMockDocument(
      [{ rel: 'canonical', href: `${origin}/posts/post-1` }],
      [
        { name: 'robots', content: DEFAULT_INDEX_ROBOTS },
        { name: 'description', content: '首屏帖子描述' },
        { property: 'og:title', content: '首屏帖子 | dev社区' },
        { property: 'og:description', content: '首屏帖子描述' },
        { property: 'og:url', content: `${origin}/posts/post-1` },
      ],
      [
        '{"@context":"https://schema.org","@type":"SocialMediaPosting"}',
        '{"@context":"https://schema.org","@type":"BreadcrumbList"}',
      ],
    );

    // 1. Initial hydration on SSR route keeps JSON-LD intact
    syncSeoHead(
      {
        canonicalHref: `${origin}/posts/post-1`,
        description: '首屏帖子描述',
        ogTitle: '首屏帖子 | dev社区',
        ogDescription: '首屏帖子描述',
        ogUrl: `${origin}/posts/post-1`,
        clearJsonLd: false,
      },
      doc,
    );
    assert.equal(jsonLdScripts.length, 2);

    // 2. Cross-route SPA navigation removes all stale JSON-LD scripts
    syncSeoHead(
      {
        canonicalHref: `${origin}/users/alice`,
        description: 'Alice 的个人简介',
        ogTitle: 'Alice的主页 - dev社区',
        ogDescription: 'Alice 的个人简介',
        ogUrl: `${origin}/users/alice`,
        clearJsonLd: true,
      },
      doc,
    );
    assert.equal(jsonLdScripts.length, 0);
    assert.equal(
      metas.find((m) => m.getAttribute('property') === 'og:url')?.content,
      `${origin}/users/alice`,
    );

    // 3. clearCommunitySeoHead and syncPrivatePageSeoHead clean up description, OG, and JSON-LD
    const {
      doc: unmountDoc,
      metas: unmountMetas,
      jsonLdScripts: unmountScripts,
    } = createMockDocument(
      [{ rel: 'canonical', href: `${origin}/topics/AI` }],
      [
        { name: 'robots', content: DEFAULT_INDEX_ROBOTS },
        { name: 'description', content: 'AI 话题动态' },
        { property: 'og:title', content: '#AI - dev社区' },
        { property: 'og:description', content: 'AI 话题动态' },
        { property: 'og:url', content: `${origin}/topics/AI` },
      ],
      ['{"@context":"https://schema.org","@type":"CollectionPage"}'],
    );
    clearCommunitySeoHead(unmountDoc);
    assert.equal(unmountScripts.length, 0);
    assert.equal(
      unmountMetas.filter((m) => m.name === 'description').length,
      0,
    );
    assert.equal(
      unmountMetas.filter((m) => Boolean(m.getAttribute('property'))).length,
      0,
    );

    const {
      doc: privateDoc,
      metas: privateMetas,
      jsonLdScripts: privateScripts,
    } = createMockDocument(
      [{ rel: 'canonical', href: `${origin}/posts/post-9` }],
      [
        { name: 'robots', content: DEFAULT_INDEX_ROBOTS },
        { name: 'description', content: '旧页面描述' },
        { property: 'og:title', content: '旧页面标题' },
        { property: 'og:description', content: '旧页面描述' },
        { property: 'og:url', content: `${origin}/posts/post-9` },
      ],
      ['{"@context":"https://schema.org","@type":"SocialMediaPosting"}'],
    );
    syncPrivatePageSeoHead(privateDoc);
    assert.equal(privateScripts.length, 0);
    assert.equal(privateMetas.length, 1);
    assert.equal(privateMetas[0]?.name, 'robots');
    assert.equal(privateMetas[0]?.content, NOINDEX_ROBOTS);
  });

  it('resolves route-specific descriptions and logical route keys accurately', () => {
    assert.equal(
      resolveCommunitySeoDescription({
        activeNav: 'feed',
        siteName: 'dev社区',
        activeTag: '',
      }),
      'dev社区 - 面向开发者的技术交流、实践心得与动态分享社区。',
    );
    assert.equal(
      resolveCommunitySeoDescription({
        activeNav: 'feed',
        siteName: 'dev社区',
        activeTag: 'Rust',
      }),
      '在 dev社区 浏览 #Rust 话题下的最新开发者讨论与技术动态。',
    );
    assert.equal(
      resolveCommunitySeoDescription({
        activeNav: 'post',
        siteName: 'dev社区',
        activeTag: '',
        detailPostMeta: null,
        fallbackPostContent: null,
      }),
      undefined,
    );
    assert.equal(
      resolveCommunitySeoDescription({
        activeNav: 'post',
        siteName: 'dev社区',
        activeTag: '',
        detailPostMeta: {
          description: '深入解析 Cloudflare Workers D1 批量查询优化实践。',
          notFound: false,
        },
      }),
      '深入解析 Cloudflare Workers D1 批量查询优化实践。',
    );
    assert.equal(
      resolveCommunitySeoDescription({
        activeNav: 'profile',
        siteName: 'dev社区',
        activeTag: '',
        viewingProfileMeta: {
          nickname: 'Alice',
          bio: '前端架构师与开源作者',
          postsCount: 12,
          followersCount: 88,
          notFound: false,
        },
      }),
      '前端架构师与开源作者',
    );
    assert.equal(
      resolveCommunitySeoDescription({
        activeNav: 'profile',
        siteName: 'dev社区',
        activeTag: '',
        viewingProfileMeta: {
          nickname: 'Bob',
          bio: '',
          postsCount: 5,
          followersCount: 20,
          notFound: false,
        },
      }),
      'Bob在dev社区的个人主页，共发布 5 条动态，拥有 20 位关注者。',
    );
    assert.equal(
      resolveCommunitySeoDescription({
        activeNav: 'bookmarks',
        siteName: 'dev社区',
        activeTag: '',
      }),
      null,
    );

    const postRouteKey = buildCommunitySeoRouteKey({
      activeNav: 'post',
      detailPostId: 'p-1',
      viewingUserId: null,
      viewingStarterPackId: null,
      viewingCuratedListId: null,
      activeTag: '',
      activeListId: '',
      activeQuery: '',
      authorFilter: '',
      sinceFilter: '',
      untilFilter: '',
      langFilter: '',
      sort: 'latest',
      page: 1,
      topicsPage: 1,
      starterPacksPage: 1,
      profilePage: 1,
      profileHasFilterQuery: false,
    });
    const profileRouteKey = buildCommunitySeoRouteKey({
      activeNav: 'profile',
      detailPostId: null,
      viewingUserId: 'alice',
      viewingStarterPackId: null,
      viewingCuratedListId: null,
      activeTag: '',
      activeListId: '',
      activeQuery: '',
      authorFilter: '',
      sinceFilter: '',
      untilFilter: '',
      langFilter: '',
      sort: 'latest',
      page: 1,
      topicsPage: 1,
      starterPacksPage: 1,
      profilePage: 1,
      profileHasFilterQuery: false,
    });
    assert.notEqual(postRouteKey, profileRouteKey);
    assert.equal(postRouteKey, 'post:p-1');
    assert.equal(profileRouteKey, 'profile:alice:1:0');
  });

  it('resolves og:type consistently with SSR edge-seo rules', () => {
    assert.equal(resolveCommunityOgType('post'), 'article');
    assert.equal(resolveCommunityOgType('profile'), 'profile');
    assert.equal(resolveCommunityOgType('feed'), 'website');
    assert.equal(resolveCommunityOgType('topics'), 'website');
    assert.equal(resolveCommunityOgType('starter_packs'), 'website');
    assert.equal(resolveCommunityOgType('starter_pack'), 'website');
    assert.equal(resolveCommunityOgType('curated_list'), 'website');
    assert.equal(resolveCommunityOgType('moderation_list'), 'website');
  });

  it('preserves all 12 SSR social/article meta tags on initial hydration, syncs/clears stale tags on cross-route SPA navigation, and preserves site-wide og:site_name and og:locale', () => {
    const origin = 'https://community.example.com';
    const initialSsrMetas = [
      { name: 'robots', content: DEFAULT_INDEX_ROBOTS },
      { name: 'description', content: '首屏帖子描述' },
      { property: 'og:site_name', content: 'dev社区' },
      { property: 'og:locale', content: 'zh_CN' },
      { property: 'og:type', content: 'article' },
      { property: 'og:title', content: '首屏帖子 | dev社区' },
      { property: 'og:description', content: '首屏帖子描述' },
      { property: 'og:url', content: `${origin}/posts/post-1` },
      { property: 'og:image', content: `${origin}/api/uploads/post-1.webp` },
      { property: 'og:image:width', content: '1200' },
      { property: 'og:image:height', content: '630' },
      { property: 'og:image:alt', content: '首屏帖子配图' },
      {
        property: 'article:published_time',
        content: '2026-12-20T08:00:00.000Z',
      },
      {
        property: 'article:modified_time',
        content: '2026-12-21T09:30:00.000Z',
      },
      { name: 'twitter:card', content: 'summary_large_image' },
      { name: 'twitter:title', content: '首屏帖子 | dev社区' },
      { name: 'twitter:description', content: '首屏帖子描述' },
      { name: 'twitter:image', content: `${origin}/api/uploads/post-1.webp` },
      { name: 'twitter:image:alt', content: '首屏帖子配图' },
    ];

    const { doc, metas } = createMockDocument(
      [
        {
          rel: 'alternate',
          type: 'application/rss+xml',
          title: 'dev社区 RSS',
          href: `${origin}/rss.xml`,
        },
        { rel: 'canonical', href: `${origin}/posts/post-1` },
      ],
      initialSsrMetas,
      ['{"@context":"https://schema.org","@type":"SocialMediaPosting"}'],
    );

    const findProperty = (prop: string) =>
      metas.find((m) => m.getAttribute('property') === prop);
    const findName = (name: string) => metas.find((m) => m.name === name);

    // 1. Pending initial SSR hydration (undefined) keeps all 12 SSR social/article tags untouched with 0 writes
    syncSeoHead(
      {
        ogType: undefined,
        ogImage: undefined,
        ogImageWidth: undefined,
        ogImageHeight: undefined,
        ogImageAlt: undefined,
        articlePublishedTime: undefined,
        articleModifiedTime: undefined,
        twitterCard: undefined,
        twitterTitle: undefined,
        twitterDescription: undefined,
        twitterImage: undefined,
        twitterImageAlt: undefined,
        clearJsonLd: false,
      },
      doc,
    );
    assert.equal(metas.length, initialSsrMetas.length);
    for (const meta of metas) {
      assert.equal(meta.contentWrites, 0);
    }

    // 2. Resolved initial SSR hydration (hasNavigatedFromInitialRoute = false) matches og:type & twitter text with 0 writes and keeps media/article tags
    syncSeoHead(
      {
        description: '首屏帖子描述',
        ogType: 'article',
        ogTitle: '首屏帖子 | dev社区',
        ogDescription: '首屏帖子描述',
        ogUrl: `${origin}/posts/post-1`,
        ogImage: undefined,
        ogImageWidth: undefined,
        ogImageHeight: undefined,
        ogImageAlt: undefined,
        articlePublishedTime: undefined,
        articleModifiedTime: undefined,
        twitterCard: undefined,
        twitterTitle: '首屏帖子 | dev社区',
        twitterDescription: '首屏帖子描述',
        twitterImage: undefined,
        twitterImageAlt: undefined,
        clearJsonLd: false,
      },
      doc,
    );
    assert.equal(metas.length, initialSsrMetas.length);
    assert.equal(
      findProperty('og:image')?.content,
      `${origin}/api/uploads/post-1.webp`,
    );
    assert.equal(
      findProperty('article:published_time')?.content,
      '2026-12-20T08:00:00.000Z',
    );
    assert.equal(findName('twitter:card')?.content, 'summary_large_image');
    for (const meta of metas) {
      assert.equal(meta.contentWrites, 0);
    }

    // 3. Cross-route SPA navigation updates og:type & twitter text/card and removes stale image & article tags
    syncSeoHead(
      {
        description: 'Alice 的个人简介',
        ogType: 'profile',
        ogTitle: 'Alice的主页 - dev社区',
        ogDescription: 'Alice 的个人简介',
        ogUrl: `${origin}/users/alice`,
        ogImage: null,
        ogImageWidth: null,
        ogImageHeight: null,
        ogImageAlt: null,
        articlePublishedTime: null,
        articleModifiedTime: null,
        twitterCard: 'summary',
        twitterTitle: 'Alice的主页 - dev社区',
        twitterDescription: 'Alice 的个人简介',
        twitterImage: null,
        twitterImageAlt: null,
        canonicalHref: `${origin}/users/alice`,
        clearJsonLd: true,
      },
      doc,
    );

    assert.equal(findProperty('og:site_name')?.content, 'dev社区');
    assert.equal(findProperty('og:locale')?.content, 'zh_CN');
    assert.equal(findProperty('og:type')?.content, 'profile');
    assert.equal(findProperty('og:title')?.content, 'Alice的主页 - dev社区');
    assert.equal(findProperty('og:description')?.content, 'Alice 的个人简介');
    assert.equal(findProperty('og:url')?.content, `${origin}/users/alice`);
    assert.equal(findName('twitter:card')?.content, 'summary');
    assert.equal(findName('twitter:title')?.content, 'Alice的主页 - dev社区');
    assert.equal(findName('twitter:description')?.content, 'Alice 的个人简介');

    for (const clearedProp of [
      'og:image',
      'og:image:width',
      'og:image:height',
      'og:image:alt',
      'article:published_time',
      'article:modified_time',
    ]) {
      assert.equal(
        findProperty(clearedProp),
        undefined,
        `Expected stale ${clearedProp} to be removed on SPA navigation`,
      );
    }
    for (const clearedName of ['twitter:image', 'twitter:image:alt']) {
      assert.equal(
        findName(clearedName),
        undefined,
        `Expected stale ${clearedName} to be removed on SPA navigation`,
      );
    }
  });

  it('removes all 12 social/article meta tags on clearCommunitySeoHead and syncPrivatePageSeoHead while preserving site-wide og:site_name, og:locale, and /rss.xml', () => {
    const origin = 'https://community.example.com';
    const makeAllSocialMetas = () => [
      { name: 'robots', content: DEFAULT_INDEX_ROBOTS },
      { name: 'description', content: '帖子描述' },
      { property: 'og:site_name', content: 'dev社区' },
      { property: 'og:locale', content: 'zh_CN' },
      { property: 'og:type', content: 'article' },
      { property: 'og:title', content: '帖子标题' },
      { property: 'og:description', content: '帖子描述' },
      { property: 'og:url', content: `${origin}/posts/post-42` },
      { property: 'og:image', content: `${origin}/api/uploads/42.webp` },
      { property: 'og:image:width', content: '1200' },
      { property: 'og:image:height', content: '630' },
      { property: 'og:image:alt', content: '配图说明' },
      {
        property: 'article:published_time',
        content: '2026-12-20T00:00:00.000Z',
      },
      {
        property: 'article:modified_time',
        content: '2026-12-21T00:00:00.000Z',
      },
      { name: 'twitter:card', content: 'summary_large_image' },
      { name: 'twitter:title', content: '帖子标题' },
      { name: 'twitter:description', content: '帖子描述' },
      { name: 'twitter:image', content: `${origin}/api/uploads/42.webp` },
      { name: 'twitter:image:alt', content: '配图说明' },
    ];

    const siteRssLink = {
      rel: 'alternate',
      type: 'application/rss+xml',
      title: 'dev社区 RSS',
      href: `${origin}/rss.xml`,
    };

    const {
      doc: unmountDoc,
      links: unmountLinks,
      metas: unmountMetas,
      jsonLdScripts: unmountScripts,
    } = createMockDocument(
      [siteRssLink, { rel: 'canonical', href: `${origin}/posts/post-42` }],
      makeAllSocialMetas(),
      ['{"@context":"https://schema.org","@type":"SocialMediaPosting"}'],
    );

    clearCommunitySeoHead(unmountDoc);
    assert.equal(unmountScripts.length, 0);
    assert.equal(unmountLinks.length, 1);
    assert.equal(unmountLinks[0]?.href, `${origin}/rss.xml`);
    assert.deepEqual(
      unmountMetas.map((m) => m.name || m.getAttribute('property')),
      ['robots', 'og:site_name', 'og:locale'],
    );

    const {
      doc: privateDoc,
      links: privateLinks,
      metas: privateMetas,
      jsonLdScripts: privateScripts,
    } = createMockDocument(
      [siteRssLink, { rel: 'canonical', href: `${origin}/posts/post-42` }],
      makeAllSocialMetas(),
      ['{"@context":"https://schema.org","@type":"SocialMediaPosting"}'],
    );

    syncPrivatePageSeoHead(privateDoc);
    assert.equal(privateScripts.length, 0);
    assert.equal(privateLinks.length, 1);
    assert.equal(privateLinks[0]?.href, `${origin}/rss.xml`);
    assert.deepEqual(
      privateMetas.map((m) => [
        m.name || m.getAttribute('property'),
        m.content,
      ]),
      [
        ['robots', NOINDEX_ROBOTS],
        ['og:site_name', 'dev社区'],
        ['og:locale', 'zh_CN'],
      ],
    );
  });

  it('returns null description for search view and removes stale public meta description', () => {
    assert.equal(
      resolveCommunitySeoDescription({
        activeNav: 'search',
        siteName: 'dev社区',
        activeTag: '',
      }),
      null,
    );

    const { doc, metas } = createMockDocument(
      [{ rel: 'canonical', href: 'https://dev.example.com/' }],
      [
        {
          name: 'description',
          content: 'dev社区 - 面向开发者的技术交流、实践心得与动态分享社区。',
        },
        { name: 'robots', content: DEFAULT_INDEX_ROBOTS },
      ],
    );

    syncSeoHead(
      {
        canonicalHref: null,
        prevHref: null,
        nextHref: null,
        robots: NOINDEX_ROBOTS,
        description: resolveCommunitySeoDescription({
          activeNav: 'search',
          siteName: 'dev社区',
          activeTag: '',
        }),
      },
      doc,
    );

    assert.equal(
      metas.some((m) => m.name === 'description'),
      false,
      'stale meta[name="description"] should be removed on search view',
    );
    assert.equal(
      metas.find((m) => m.name === 'robots')?.content,
      NOINDEX_ROBOTS,
    );
  });

  it('treats has, exclude, mentions, and domain as non-indexable in client SEO resolvers', () => {
    for (const [field, value] of [
      ['has', 'media'],
      ['exclude', 'spam'],
      ['mentions', 'alice'],
      ['domain', 'github.com'],
    ] as const) {
      const opts = {
        activeNav: 'feed' as const,
        detailPostId: null,
        viewingUserId: null,
        [field]: value,
        page: 2,
        totalPages: 4,
      };
      assert.equal(resolveCanonicalPath(opts), '/');
      assert.equal(resolveRobotsDirective(opts), NOINDEX_FOLLOW_ROBOTS);
      assert.deepEqual(resolvePaginationLinks(opts), {
        prevPath: null,
        nextPath: null,
      });
    }
  });

  it('filters plain text, relative paths, and unsafe protocols in syncRelMeLinks and removes stale rel="me" tags', () => {
    const { doc, links } = createMockDocument([
      { rel: 'me', href: 'https://stale.example.com/old' },
      { rel: 'canonical', href: 'https://dev.example.com/users/alice' },
    ]);

    // Mixed valid http/https links with plain text, relative paths, and dangerous schemes
    syncSeoHead(
      {
        canonicalHref: 'https://dev.example.com/users/alice',
        relMeUrls: [
          ' https://github.com/alice ',
          'http://alice.dev/blog',
          '北京 / 全栈工程师',
          '/users/alice',
          '//cdn.example.com/alice',
          'javascript:alert(1)',
          'data:text/html,<script>alert(1)</script>',
          'mailto:alice@example.com',
          'ftp://files.example.com/alice',
          'https://github.com/alice',
          '   ',
        ],
      },
      doc,
    );

    assert.deepEqual(
      links.filter((l) => l.rel === 'me').map((l) => l.href),
      ['https://github.com/alice', 'http://alice.dev/blog'],
    );

    // When only plain-text or unsafe entries remain, stale rel="me" tags must be cleaned up
    syncSeoHead(
      {
        canonicalHref: 'https://dev.example.com/users/bob',
        relMeUrls: [
          '纯文本自定义字段',
          'javascript:void(0)',
          '/relative/path',
          'mailto:bob@example.com',
        ],
      },
      doc,
    );

    assert.equal(links.filter((l) => l.rel === 'me').length, 0);

    // Verify isProfileLinkUrlItem + syncSeoHead integration mirrors CommunityPage behavior
    const profileFields: ProfileLink[] = [
      { label: '城市', url: '上海', type: 'text' },
      {
        label: '签名',
        url: 'https://looks-like-url.example.com',
        type: 'text',
      },
      { label: 'GitHub', url: 'https://github.com/bob', type: 'url' },
      { label: '博客', url: 'http://bob.example.org' },
    ];
    const filteredRelMeUrls = profileFields
      .filter((link) => isProfileLinkUrlItem(link))
      .map((link) => link.url);

    syncSeoHead(
      {
        canonicalHref: 'https://dev.example.com/users/bob',
        relMeUrls: filteredRelMeUrls,
      },
      doc,
    );

    assert.deepEqual(
      links.filter((l) => l.rel === 'me').map((l) => l.href),
      ['https://github.com/bob', 'http://bob.example.org'],
    );
  });

  it('masks protected post title, description, and downgrades robots meta for loaded and cached posts', () => {
    // 1. Self-label & warning priority resolution matches shared/display-preferences.ts
    const cwProtection = resolveClientPostContentProtection({
      contentWarning: '  最终章剧透  ',
      selfLabels: ['spoiler'],
      isSensitive: true,
    });
    assert.equal(cwProtection.isProtected, true);
    assert.equal(cwProtection.noticeText, '内容警告：最终章剧透');

    const selfLabelProtection = resolveClientPostContentProtection({
      selfLabels: '["spoiler","invalid_label","graphic_media","spoiler"]',
      isSensitive: true,
    });
    assert.equal(selfLabelProtection.isProtected, true);
    assert.deepEqual(selfLabelProtection.selfLabels, [
      'spoiler',
      'graphic_media',
    ]);
    assert.equal(
      selfLabelProtection.noticeText,
      '内容提示：剧透内容、血腥 / 暴力画面',
    );

    const sensitiveOnlyProtection = resolveClientPostContentProtection({
      contentWarning: '   ',
      selfLabels: [],
      isSensitive: true,
    });
    assert.equal(sensitiveOnlyProtection.isProtected, true);
    assert.equal(
      sensitiveOnlyProtection.noticeText,
      CLIENT_SENSITIVE_CONTENT_NOTICE,
    );

    const plainProtection = resolveClientPostContentProtection({
      contentWarning: '',
      selfLabels: '[]',
      isSensitive: false,
    });
    assert.equal(plainProtection.isProtected, false);
    assert.equal(plainProtection.noticeText, '');

    // 2. Loaded post path (onPostLoaded -> buildDetailPostMeta)
    const rawSpoilerBody =
      '这是绝密大结局剧透正文，绝对不能出现在标题或摘要中。';
    const loadedMeta = buildDetailPostMeta(
      {
        id: 'post-cw-1',
        content: rawSpoilerBody,
        contentWarning: '大结局剧透',
        visibility: 'public',
        author: { nickname: '影评人', noindex: false },
      },
      { postId: 'post-cw-1' },
    );
    assert.equal(loadedMeta.hasContentProtection, true);
    assert.equal(loadedMeta.title, '内容警告：大结局剧透 - 影评人');
    assert.equal(loadedMeta.description, '内容警告：大结局剧透');
    assert.equal(loadedMeta.title?.includes(rawSpoilerBody), false);

    const loadedTitle = resolveCommunityPageTitle({
      activeNav: 'post',
      siteName: 'dev社区',
      activeTag: '',
      sort: 'latest',
      page: 1,
      topicsPage: 1,
      detailPostMeta: loadedMeta,
    });
    assert.equal(loadedTitle, '内容警告：大结局剧透 - 影评人 | dev社区');

    const loadedDescription = resolveCommunitySeoDescription({
      activeNav: 'post',
      siteName: 'dev社区',
      activeTag: '',
      detailPostMeta: loadedMeta,
    });
    assert.equal(loadedDescription, '内容警告：大结局剧透');

    // 3. Cached post fallback path (before detail API resolves)
    const rawSensitiveBody = '这是仅标记敏感的原始正文，缓存直达时也不应泄露。';
    const cachedMeta = buildDetailPostMeta(
      {
        id: 'post-sens-1',
        content: rawSensitiveBody,
        isSensitive: true,
        visibility: 'public',
        author: { nickname: '摄影师', noindex: false },
      },
      { postId: 'post-sens-1' },
    );
    const cachedTitle = resolveCommunityPageTitle({
      activeNav: 'post',
      siteName: 'dev社区',
      activeTag: '',
      sort: 'latest',
      page: 1,
      topicsPage: 1,
      detailPostMeta: null,
      fallbackPostTitle: cachedMeta.title,
    });
    assert.equal(cachedTitle, '内容提示：敏感内容 - 摄影师 | dev社区');

    const cachedDescription = resolveCommunitySeoDescription({
      activeNav: 'post',
      siteName: 'dev社区',
      activeTag: '',
      detailPostMeta: null,
      fallbackPostContent: cachedMeta.description,
      fallbackPostProtection: { isSensitive: true },
    });
    assert.equal(cachedDescription, CLIENT_SENSITIVE_CONTENT_NOTICE);
    assert.equal(cachedDescription?.includes(rawSensitiveBody), false);

    // 4. Robots directive degradation & noindex precedence
    assert.equal(
      resolveRobotsDirective({
        activeNav: 'post',
        detailPostId: 'post-cw-1',
        viewingUserId: null,
        detailPostVisibility: 'public',
        detailPostAuthorNoindex: false,
        detailPostHasContentProtection: true,
      }),
      PROTECTED_MEDIA_INDEX_ROBOTS,
    );
    assert.equal(
      resolveRobotsDirective({
        activeNav: 'post',
        detailPostId: 'post-cw-unlisted',
        viewingUserId: null,
        detailPostVisibility: 'unlisted',
        detailPostAuthorNoindex: false,
        detailPostHasContentProtection: true,
      }),
      NOINDEX_ROBOTS,
    );
    assert.equal(
      resolveRobotsDirective({
        activeNav: 'post',
        detailPostId: 'post-cw-noindex',
        viewingUserId: null,
        detailPostVisibility: 'public',
        detailPostAuthorNoindex: true,
        detailPostHasContentProtection: true,
      }),
      NOINDEX_ROBOTS,
    );
    assert.equal(
      resolveRobotsDirective({
        activeNav: 'post',
        detailPostId: 'post-plain-1',
        viewingUserId: null,
        detailPostVisibility: 'public',
        detailPostAuthorNoindex: false,
        detailPostHasContentProtection: false,
      }),
      DEFAULT_INDEX_ROBOTS,
    );

    // 5. syncSeoHead writes downgraded robots & masked description to DOM
    const { doc, metas } = createMockDocument(
      [],
      [
        { name: 'robots', content: DEFAULT_INDEX_ROBOTS },
        { name: 'description', content: '旧摘要' },
      ],
    );
    syncSeoHead(
      {
        robots: PROTECTED_MEDIA_INDEX_ROBOTS,
        description: loadedDescription,
        ogTitle: loadedTitle,
        ogDescription: loadedDescription,
      },
      doc,
    );
    assert.equal(
      metas.find((m) => m.name === 'robots')?.content,
      PROTECTED_MEDIA_INDEX_ROBOTS,
    );
    assert.equal(
      metas.find((m) => m.name === 'description')?.content,
      '内容警告：大结局剧透',
    );
  });

  it('suppresses canonical/robots/social/rel-me/oembed and aligns login titles & descriptions for all four logged-out restricted pages and profileNoindex', () => {
    const siteName = 'dev社区';

    // 1. Canonical path returns null for all four restricted pages and profileNoindex
    assert.equal(
      resolveCanonicalPath({
        activeNav: 'post',
        detailPostId: 'post-hidden-1',
        detailPostNotFound: false,
        detailPostRestrictedForLoggedOut: true,
        viewingUserId: null,
      }),
      null,
    );
    assert.equal(
      resolveCanonicalPath({
        activeNav: 'profile',
        detailPostId: null,
        viewingUserId: 'user-hidden-1',
        profileNotFound: false,
        profileIsPrivate: false,
        profileRestrictedForLoggedOut: true,
        page: 2,
        totalPages: 5,
      }),
      null,
    );
    assert.equal(
      resolveCanonicalPath({
        activeNav: 'profile',
        detailPostId: null,
        viewingUserId: 'user-noindex-only',
        profileNotFound: false,
        profileIsPrivate: false,
        profileNoindex: true,
        profileRestrictedForLoggedOut: false,
        page: 1,
        totalPages: 3,
      }),
      null,
    );
    assert.equal(
      resolveCanonicalPath({
        activeNav: 'starter_pack',
        detailPostId: null,
        viewingUserId: null,
        starterPackId: 'pack-hidden-1',
        starterPackNotFound: false,
        starterPackRestrictedForLoggedOut: true,
      }),
      null,
    );
    assert.equal(
      resolveCanonicalPath({
        activeNav: 'curated_list',
        detailPostId: null,
        viewingUserId: null,
        curatedListId: 'list-hidden-1',
        curatedListNotFound: false,
        curatedListRestrictedForLoggedOut: true,
        curatedListVisibility: 'public',
      }),
      null,
    );

    // Pagination links are also suppressed for restricted and noindex profiles
    assert.deepEqual(
      resolvePaginationLinks({
        activeNav: 'profile',
        detailPostId: null,
        viewingUserId: 'user-hidden-1',
        profileRestrictedForLoggedOut: true,
        page: 2,
        totalPages: 4,
      }),
      { prevPath: null, nextPath: null },
    );
    assert.deepEqual(
      resolvePaginationLinks({
        activeNav: 'profile',
        detailPostId: null,
        viewingUserId: 'user-noindex-only',
        profileNoindex: true,
        page: 2,
        totalPages: 4,
      }),
      { prevPath: null, nextPath: null },
    );

    // 2. Robots directive returns noindex, nofollow for all four restricted pages
    //    (taking precedence over detailPostHasContentProtection) and profileNoindex
    assert.equal(
      resolveRobotsDirective({
        activeNav: 'post',
        detailPostId: 'post-hidden-1',
        viewingUserId: null,
        detailPostNotFound: false,
        detailPostRestrictedForLoggedOut: true,
        detailPostVisibility: 'public',
        detailPostAuthorNoindex: false,
        detailPostHasContentProtection: true,
      }),
      NOINDEX_ROBOTS,
    );
    assert.equal(
      resolveRobotsDirective({
        activeNav: 'profile',
        detailPostId: null,
        viewingUserId: 'user-hidden-1',
        profileNotFound: false,
        profileIsPrivate: false,
        profileNoindex: false,
        profileRestrictedForLoggedOut: true,
        profilePostsCount: 10,
      }),
      NOINDEX_ROBOTS,
    );
    assert.equal(
      resolveRobotsDirective({
        activeNav: 'profile',
        detailPostId: null,
        viewingUserId: 'user-noindex-only',
        profileNotFound: false,
        profileIsPrivate: false,
        profileNoindex: true,
        profilePostsCount: 10,
      }),
      NOINDEX_ROBOTS,
    );
    assert.equal(
      resolveRobotsDirective({
        activeNav: 'starter_pack',
        detailPostId: null,
        viewingUserId: null,
        starterPackId: 'pack-hidden-1',
        starterPackNotFound: false,
        starterPackRestrictedForLoggedOut: true,
        starterPackMembersCount: 5,
      }),
      NOINDEX_ROBOTS,
    );
    assert.equal(
      resolveRobotsDirective({
        activeNav: 'curated_list',
        detailPostId: null,
        viewingUserId: null,
        curatedListId: 'list-hidden-1',
        curatedListNotFound: false,
        curatedListRestrictedForLoggedOut: true,
        curatedListVisibility: 'public',
        curatedListMembersCount: 5,
      }),
      NOINDEX_ROBOTS,
    );

    // 3. buildDetailPostMeta keeps restrictedForLoggedOut separate from notFound
    const restrictedPostMeta = buildDetailPostMeta(null, {
      postId: 'post-hidden-1',
      notFound: false,
      restrictedForLoggedOut: true,
    });
    assert.equal(restrictedPostMeta.notFound, false);
    assert.equal(restrictedPostMeta.restrictedForLoggedOut, true);
    assert.equal(restrictedPostMeta.title, null);

    // 4. Title & description align verbatim with src/lib/edge-seo.ts
    //    and take precedence over nickname/title/name/contentProtection/notFound
    const restrictedPostTitle = resolveCommunityPageTitle({
      activeNav: 'post',
      siteName,
      activeTag: '',
      sort: 'latest',
      page: 1,
      topicsPage: 1,
      detailPostMeta: {
        title: '不应泄露的标题 - 隐藏作者',
        notFound: true,
        restrictedForLoggedOut: true,
      },
      fallbackPostTitle: '缓存标题 - 隐藏作者',
    });
    assert.equal(restrictedPostTitle, `登录查看动态 - ${siteName}`);

    const restrictedPostDescription = resolveCommunitySeoDescription({
      activeNav: 'post',
      siteName,
      activeTag: '',
      detailPostMeta: {
        description: '不应泄露的正文摘要',
        notFound: true,
        restrictedForLoggedOut: true,
        hasContentProtection: true,
        contentWarning: '不应泄露的警告',
      },
      fallbackPostContent: '缓存正文',
    });
    assert.equal(
      restrictedPostDescription,
      `该动态作者已设置对未登录访客隐藏内容，请登录 ${siteName} 后查看完整内容。`,
    );

    const restrictedProfileTitle = resolveCommunityPageTitle({
      activeNav: 'profile',
      siteName,
      activeTag: '',
      sort: 'latest',
      page: 1,
      topicsPage: 1,
      profilePage: 2,
      viewingProfileMeta: {
        nickname: '真实昵称不应泄露',
        notFound: false,
        isPrivate: false,
        restrictedForLoggedOut: true,
      },
    });
    assert.equal(restrictedProfileTitle, `登录查看用户主页 - ${siteName}`);
    assert.equal(restrictedProfileTitle?.includes('真实昵称'), false);

    const restrictedProfileDescription = resolveCommunitySeoDescription({
      activeNav: 'profile',
      siteName,
      activeTag: '',
      viewingProfileMeta: {
        nickname: '真实昵称不应泄露',
        bio: '真实简介不应泄露',
        postsCount: 0,
        followersCount: 0,
        isPrivate: false,
        notFound: false,
        restrictedForLoggedOut: true,
      },
    });
    assert.equal(
      restrictedProfileDescription,
      `该用户已设置对未登录访客隐藏主页与动态，请登录 ${siteName} 后查看。`,
    );
    assert.equal(restrictedProfileDescription?.includes('真实昵称'), false);
    assert.equal(restrictedProfileDescription?.includes('0 条动态'), false);
    assert.equal(restrictedProfileDescription?.includes('0 位关注者'), false);

    const restrictedPackTitle = resolveCommunityPageTitle({
      activeNav: 'starter_pack',
      siteName,
      activeTag: '',
      sort: 'latest',
      page: 1,
      topicsPage: 1,
      starterPackMeta: {
        title: '不应泄露的关注包',
        creatorNickname: '隐藏创建者',
        notFound: true,
        restrictedForLoggedOut: true,
      },
    });
    assert.equal(restrictedPackTitle, `登录查看关注包 - ${siteName}`);

    const restrictedPackDescription = resolveCommunitySeoDescription({
      activeNav: 'starter_pack',
      siteName,
      activeTag: '',
      starterPackMeta: {
        title: '不应泄露的关注包',
        description: '不应泄露的简介',
        creatorNickname: '隐藏创建者',
        membersCount: 8,
        notFound: true,
        restrictedForLoggedOut: true,
      },
    });
    assert.equal(
      restrictedPackDescription,
      `该关注包创建者已设置对未登录访客隐藏内容，请登录 ${siteName} 后查看。`,
    );

    const restrictedListTitle = resolveCommunityPageTitle({
      activeNav: 'curated_list',
      siteName,
      activeTag: '',
      sort: 'latest',
      page: 1,
      topicsPage: 1,
      curatedListMeta: {
        name: '不应泄露的列表',
        creatorNickname: '隐藏创建者',
        notFound: true,
        restrictedForLoggedOut: true,
      },
    });
    assert.equal(restrictedListTitle, `登录查看列表 - ${siteName}`);

    const restrictedListDescription = resolveCommunitySeoDescription({
      activeNav: 'curated_list',
      siteName,
      activeTag: '',
      curatedListMeta: {
        name: '不应泄露的列表',
        description: '不应泄露的简介',
        creatorNickname: '隐藏创建者',
        membersCount: 3,
        subscribersCount: 5,
        notFound: true,
        restrictedForLoggedOut: true,
      },
    });
    assert.equal(
      restrictedListDescription,
      `该列表创建者已设置对未登录访客隐藏内容，请登录 ${siteName} 后查看。`,
    );

    // 5. syncSeoHead strips canonical, OG/Twitter, rel=me, user RSS, and oEmbed on restricted routes
    const { doc, links, metas } = createMockDocument(
      [
        {
          rel: 'canonical',
          href: 'https://community.example.com/users/user-hidden-1',
        },
        {
          rel: 'me',
          href: 'https://github.com/hidden-creator',
        },
        {
          rel: 'alternate',
          type: 'application/rss+xml',
          title: '真实昵称的动态 - dev社区 RSS',
          href: 'https://community.example.com/users/user-hidden-1/rss.xml',
        },
        {
          rel: 'alternate',
          type: 'application/json+oembed',
          title: '旧动态标题',
          href: 'https://community.example.com/api/oembed?url=https%3A%2F%2Fcommunity.example.com%2Fposts%2Fpost-1',
        },
      ],
      [
        { name: 'robots', content: DEFAULT_INDEX_ROBOTS },
        {
          name: 'description',
          content:
            '真实昵称在dev社区的个人主页，共发布 0 条动态，拥有 0 位关注者。',
        },
        { property: 'og:type', content: 'profile' },
        { property: 'og:title', content: '真实昵称的主页 - dev社区' },
        { property: 'og:description', content: '旧描述' },
        {
          property: 'og:url',
          content: 'https://community.example.com/users/user-hidden-1',
        },
        { name: 'twitter:card', content: 'summary' },
        { name: 'twitter:title', content: '真实昵称的主页 - dev社区' },
        { name: 'twitter:description', content: '旧描述' },
      ],
    );

    syncSeoHead(
      {
        robots: NOINDEX_ROBOTS,
        description: restrictedProfileDescription,
        ogType: null,
        ogTitle: null,
        ogDescription: null,
        ogUrl: null,
        twitterCard: null,
        twitterTitle: null,
        twitterDescription: null,
        canonicalHref: null,
        userRss: null,
        oembed: null,
        relMeUrls: null,
      },
      doc,
    );

    assert.equal(
      metas.find((m) => m.name === 'robots')?.content,
      NOINDEX_ROBOTS,
    );
    assert.equal(
      metas.find((m) => m.name === 'description')?.content,
      restrictedProfileDescription,
    );
    assert.equal(
      links.some((l) => l.rel === 'canonical'),
      false,
    );
    assert.equal(
      links.some((l) => l.rel === 'me'),
      false,
    );
    assert.equal(
      links.some((l) => l.type === 'application/rss+xml'),
      false,
    );
    assert.equal(
      links.some((l) => l.type === 'application/json+oembed'),
      false,
    );
    assert.equal(
      metas.some((m) => (m.getAttribute('property') ?? '').startsWith('og:')),
      false,
    );
    assert.equal(
      metas.some((m) => m.name.startsWith('twitter:')),
      false,
    );
  });
});
