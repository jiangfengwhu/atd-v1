import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { buildHeadTagsHtml, buildPostSeoDocument } from '../src/lib/edge-seo';
import {
  API_DEFAULT_CSP,
  EMBED_HTML_CSP,
  securityHeadersMiddleware,
} from '../src/lib/security-headers';
import {
  buildEmbedIframeHtml,
  EMBED_RESIZE_SCRIPT,
  embedRoutes,
  normalizeEmbedPostId,
  oembedRoutes,
  parseOEmbedPostUrl,
  parseOEmbedTheme,
  parsePositiveDimensionParam,
  renderEmbedPostHtml,
} from '../src/routes/oembed';
import { postRoutes } from '../src/routes/posts';
import { isNoIndexPath, noIndexApiMiddleware } from '../src/routes/seo';
import type { AppEnv } from '../src/types';

function createTestApp(): Hono<AppEnv> {
  const app = new Hono<AppEnv>();
  app.use('*', securityHeadersMiddleware);
  app.use('/api/*', noIndexApiMiddleware);
  app.route('/api/oembed', oembedRoutes);
  app.route('/api/posts', postRoutes);
  app.route('/embed', embedRoutes);
  return app;
}

describe('oEmbed & Embed pure helpers', () => {
  it('validates same-origin /posts/:id URLs and rejects invalid or cross-origin URLs', () => {
    const allowed = ['https://community.example.com'];

    const ok = parseOEmbedPostUrl(
      'https://community.example.com/posts/post-123?utm_source=blog',
      allowed,
    );
    assert.deepEqual(ok, {
      ok: true,
      postId: 'post-123',
      origin: 'https://community.example.com',
    });

    const trailingSlash = parseOEmbedPostUrl(
      'https://community.example.com/posts/post-456/',
      allowed,
    );
    assert.deepEqual(trailingSlash, {
      ok: true,
      postId: 'post-456',
      origin: 'https://community.example.com',
    });

    assert.equal(parseOEmbedPostUrl('', allowed).ok, false);
    assert.equal(parseOEmbedPostUrl('not-a-url', allowed).ok, false);
    assert.equal(
      parseOEmbedPostUrl('https://evil.example.com/posts/post-123', allowed).ok,
      false,
    );
    assert.equal(
      parseOEmbedPostUrl('https://community.example.com/users/u1', allowed).ok,
      false,
    );
    assert.equal(parseOEmbedPostUrl('javascript:alert(1)', allowed).ok, false);
    assert.equal(
      parseOEmbedPostUrl('https://community.example.com/posts/..', allowed).ok,
      false,
    );
  });

  it('validates theme, positive dimension params, and post IDs', () => {
    assert.deepEqual(parseOEmbedTheme(undefined), { ok: true, theme: 'auto' });
    assert.deepEqual(parseOEmbedTheme('light'), { ok: true, theme: 'light' });
    assert.deepEqual(parseOEmbedTheme('DARK'), { ok: true, theme: 'dark' });
    assert.equal(parseOEmbedTheme('sepia').ok, false);

    assert.deepEqual(parsePositiveDimensionParam(undefined, 'maxwidth'), {
      ok: true,
      value: null,
    });
    assert.deepEqual(parsePositiveDimensionParam('480', 'maxwidth'), {
      ok: true,
      value: 480,
    });
    assert.equal(parsePositiveDimensionParam('0', 'maxwidth').ok, false);
    assert.equal(parsePositiveDimensionParam('-100', 'maxheight').ok, false);
    assert.equal(parsePositiveDimensionParam('abc', 'maxwidth').ok, false);

    assert.equal(normalizeEmbedPostId('abc-123'), 'abc-123');
    assert.equal(normalizeEmbedPostId('..'), null);
    assert.equal(normalizeEmbedPostId('a%2Fb'), null);
  });

  it('marks /embed and /embed/* as noindex paths', () => {
    assert.equal(isNoIndexPath('/embed'), true);
    assert.equal(isNoIndexPath('/embed/posts/post-1'), true);
    assert.equal(isNoIndexPath('/embed/resize.js'), true);
    assert.equal(isNoIndexPath('/posts/post-1'), false);
  });

  it('escapes all HTML special characters in SSR embed card to prevent XSS', () => {
    const html = renderEmbedPostHtml({
      origin: 'https://community.example.com',
      siteName: 'dev<script>alert(0)</script>',
      theme: 'dark',
      post: {
        id: 'xss-post-1',
        author_id: 'author-1',
        content: 'Hello <script>alert("xss")</script> & <b>world</b>',
        image_url: 'https://cdn.example.com/pic.png',
        images_json: JSON.stringify([
          {
            url: 'https://cdn.example.com/pic.png',
            alt: '" onerror="alert(1)',
          },
        ]),
        content_warning: '<img src=x onerror=alert(2)>',
        is_sensitive: 1,
        language: 'zh',
        likes_count: 12,
        comments_count: 3,
        reposts_count: 2,
        shares_count: 1,
        created_at: '2026-01-01 12:00:00',
        edited_at: null,
        author_nickname: 'Alice <svg onload=alert(3)>',
        author_avatar_url: '',
        author_is_official: 1,
        author_official_badge: '官方<script>x</script>',
        quoted_id: 'q-1',
        quoted_content: 'Quoted <script>alert(4)</script>',
        quoted_created_at: '2026-01-01 10:00:00',
        quoted_author_id: 'u-2',
        quoted_author_nickname: 'Bob <iframe>',
        quoted_author_is_official: 0,
      },
    });

    assert.equal(html.includes('<script>alert'), false);
    assert.equal(html.includes('<svg onload='), false);
    assert.equal(html.includes('<img src=x'), false);
    assert.equal(html.includes('" onerror="alert(1)"'), false);
    assert.match(
      html,
      /&lt;script&gt;alert\(&quot;xss&quot;\)&lt;\/script&gt;/,
    );
    assert.match(html, /&quot; onerror=&quot;alert\(1\)/);
    assert.match(html, /data-theme="dark"/);
    assert.match(html, /<script src="\/embed\/resize\.js" defer><\/script>/);
    assert.equal(html.includes('/assets/index-'), false);
    // Only external resize script is allowed under EMBED_HTML_CSP (no inline script)
    const scriptTags = html.match(/<script\b[^>]*>/gi) ?? [];
    assert.deepEqual(scriptTags, ['<script src="/embed/resize.js" defer>']);
  });

  it('wraps content_warning and is_sensitive posts in collapsed details with blurred sensitive images', () => {
    const basePost = {
      id: 'cw-post-1',
      author_id: 'author-1',
      content: '剧透正文内容',
      image_url: 'https://cdn.example.com/sensitive-1.jpg',
      images_json: JSON.stringify([
        { url: 'https://cdn.example.com/sensitive-1.jpg', alt: '敏感配图一' },
        { url: 'https://cdn.example.com/sensitive-2.jpg', alt: '敏感配图二' },
      ]),
      content_warning: '剧透警告',
      is_sensitive: 0,
      language: 'zh',
      likes_count: 5,
      comments_count: 1,
      reposts_count: 0,
      shares_count: 0,
      created_at: '2026-01-01 12:00:00',
      edited_at: null,
      author_nickname: '作者A',
      author_avatar_url: '',
      author_is_official: 0,
      author_official_badge: '',
      quoted_id: 'q-cw-1',
      quoted_content: '被引用的敏感原帖',
      quoted_created_at: '2026-01-01 10:00:00',
      quoted_author_id: 'u-q',
      quoted_author_nickname: '原帖作者',
      quoted_author_is_official: 0,
    };

    const cwHtml = renderEmbedPostHtml({
      origin: 'https://community.example.com',
      siteName: 'dev社区',
      theme: 'auto',
      post: basePost,
    });

    // Collapsed native <details> (no open attribute)
    assert.match(cwHtml, /<details class="embed-spoiler">/);
    assert.equal(cwHtml.includes('<details class="embed-spoiler" open'), false);
    assert.match(
      cwHtml,
      /<summary class="embed-warning embed-spoiler-summary">/,
    );
    assert.match(cwHtml, /内容提示：剧透警告/);
    assert.match(cwHtml, /点击展开/);
    assert.match(cwHtml, /收起内容/);

    // Body, images, and quote are all inside <details>...</details>
    const detailsStart = cwHtml.indexOf('<details class="embed-spoiler">');
    const detailsEnd = cwHtml.indexOf('</details>');
    assert.ok(detailsStart > 0 && detailsEnd > detailsStart);
    const detailsSegment = cwHtml.slice(detailsStart, detailsEnd);
    assert.ok(detailsSegment.includes('剧透正文内容'));
    assert.ok(detailsSegment.includes('sensitive-1.jpg'));
    assert.ok(detailsSegment.includes('sensitive-2.jpg'));
    assert.ok(detailsSegment.includes('被引用的敏感原帖'));

    // Sensitive images have blur mask CSS & independent native checkbox toggles
    assert.match(cwHtml, /embed-media-item--sensitive/);
    assert.match(cwHtml, /filter:blur\(/);
    assert.match(cwHtml, /embed-media-toggle:checked ~ img\{filter:none/);
    assert.match(cwHtml, /id="embed-media-reveal-0"/);
    assert.match(cwHtml, /id="embed-media-reveal-1"/);
    assert.match(cwHtml, /敏感图片 · 点击查看/);
    assert.match(cwHtml, /重新遮罩/);

    // Sensitive-only post (empty content_warning, is_sensitive = 1)
    const sensitiveOnlyHtml = renderEmbedPostHtml({
      origin: 'https://community.example.com',
      siteName: 'dev社区',
      theme: 'light',
      post: { ...basePost, content_warning: '   ', is_sensitive: 1 },
    });
    assert.match(sensitiveOnlyHtml, /<details class="embed-spoiler">/);
    assert.match(sensitiveOnlyHtml, /内容提示：敏感内容/);
    assert.match(sensitiveOnlyHtml, /embed-media-item--sensitive/);

    // Normal post (no content_warning, is_sensitive = 0) has no spoiler or blur mask
    const normalHtml = renderEmbedPostHtml({
      origin: 'https://community.example.com',
      siteName: 'dev社区',
      theme: 'light',
      post: { ...basePost, content_warning: '   ', is_sensitive: 0 },
    });
    assert.equal(normalHtml.includes('<details class="embed-spoiler">'), false);
    assert.equal(
      normalHtml.includes(
        'class="embed-media-item embed-media-item--sensitive"',
      ),
      false,
    );
    assert.equal(normalHtml.includes('embed-media-reveal-0'), false);
  });

  it('omits overflow:hidden in buildEmbedIframeHtml and listens for details toggle in resize script', () => {
    const iframeHtml = buildEmbedIframeHtml({
      embedUrl: 'https://community.example.com/embed/posts/p-1',
      width: 550,
      height: 820,
      title: '作者 - dev社区',
    });
    assert.equal(iframeHtml.includes('overflow:hidden'), false);
    assert.match(iframeHtml, /height="820"/);
    assert.match(EMBED_RESIZE_SCRIPT, /querySelectorAll\('details'\)/);
    assert.match(
      EMBED_RESIZE_SCRIPT,
      /addEventListener\('toggle',\s*reportHeight\)/,
    );
  });
});

describe('oEmbed, standalone embed page & edge SEO integration (D1)', () => {
  let disposeProxy: (() => Promise<void>) | undefined;
  let db: D1Database;
  const app = createTestApp();
  const origin = 'https://community.example.com';

  const suffix = `oembed_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const activeUserId = `u_active_${suffix}`;
  const bannedUserId = `u_banned_${suffix}`;
  const publicPostId = `p_pub_${suffix}`;
  const unlistedPostId = `p_unlisted_${suffix}`;
  const followersPostId = `p_followers_${suffix}`;
  const bannedAuthorPostId = `p_banned_${suffix}`;
  const quotedPublicId = `p_qpub_${suffix}`;
  const quotedFollowersId = `p_qfol_${suffix}`;
  const detachedQuotedId = `p_qdet_${suffix}`;
  const quotingPublicId = `p_quoting_pub_${suffix}`;
  const quotingFollowersId = `p_quoting_fol_${suffix}`;
  const quotingDetachedId = `p_quoting_det_${suffix}`;

  before(async () => {
    const proxy = await getPlatformProxy<AppEnv['Bindings']>();
    disposeProxy = proxy.dispose;
    db = proxy.env.DB;

    const nowIso = new Date().toISOString();

    await db.batch([
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'active', ?, ?)`,
        )
        .bind(
          activeUserId,
          `${activeUserId}@example.com`,
          '嵌入测试作者',
          '嵌入测试作者',
          'seed-1',
          nowIso,
          nowIso,
        ),
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'banned', ?, ?)`,
        )
        .bind(
          bannedUserId,
          `${bannedUserId}@example.com`,
          '封禁作者',
          '封禁作者',
          'seed-2',
          nowIso,
          nowIso,
        ),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, '["测试"]', 'public', 7, 2, ?, ?)`,
        )
        .bind(
          publicPostId,
          activeUserId,
          '这是一条公开可嵌入动态 <script>alert(1)</script>',
          'https://cdn.example.com/embed-pic.jpg',
          JSON.stringify([
            { url: 'https://cdn.example.com/embed-pic.jpg', alt: '封面图' },
          ]),
          nowIso,
          nowIso,
        ),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, created_at, updated_at)
           VALUES (?, ?, ?, '', '[]', 'unlisted', ?, ?)`,
        )
        .bind(unlistedPostId, activeUserId, '未列出动态内容', nowIso, nowIso),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, created_at, updated_at)
           VALUES (?, ?, ?, '', '[]', 'followers', ?, ?)`,
        )
        .bind(
          followersPostId,
          activeUserId,
          '仅关注者可见动态内容',
          nowIso,
          nowIso,
        ),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, created_at, updated_at)
           VALUES (?, ?, ?, '', '[]', 'public', ?, ?)`,
        )
        .bind(
          bannedAuthorPostId,
          bannedUserId,
          '封禁作者发布的公开动态',
          nowIso,
          nowIso,
        ),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, created_at, updated_at)
           VALUES (?, ?, ?, '', '[]', 'public', ?, ?)`,
        )
        .bind(quotedPublicId, activeUserId, '被引用的公开原帖', nowIso, nowIso),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, created_at, updated_at)
           VALUES (?, ?, ?, '', '[]', 'followers', ?, ?)`,
        )
        .bind(
          quotedFollowersId,
          activeUserId,
          '被引用的仅关注者可见原帖',
          nowIso,
          nowIso,
        ),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, created_at, updated_at)
           VALUES (?, ?, ?, '', '[]', 'public', ?, ?)`,
        )
        .bind(
          detachedQuotedId,
          activeUserId,
          '已解除引用的公开原帖',
          nowIso,
          nowIso,
        ),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, quoted_post_id, created_at, updated_at)
           VALUES (?, ?, ?, '', '[]', 'public', ?, ?, ?)`,
        )
        .bind(
          quotingPublicId,
          activeUserId,
          '引用公开帖',
          quotedPublicId,
          nowIso,
          nowIso,
        ),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, quoted_post_id, created_at, updated_at)
           VALUES (?, ?, ?, '', '[]', 'public', ?, ?, ?)`,
        )
        .bind(
          quotingFollowersId,
          activeUserId,
          '引用非公开帖',
          quotedFollowersId,
          nowIso,
          nowIso,
        ),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, quoted_post_id, created_at, updated_at)
           VALUES (?, ?, ?, '', '[]', 'public', ?, ?, ?)`,
        )
        .bind(
          quotingDetachedId,
          activeUserId,
          '引用已解除原帖',
          detachedQuotedId,
          nowIso,
          nowIso,
        ),
      db
        .prepare(
          `INSERT INTO detached_quotes (quoted_post_id, quoting_post_id, detached_by, created_at)
           VALUES (?, ?, ?, ?)`,
        )
        .bind(detachedQuotedId, quotingDetachedId, activeUserId, nowIso),
    ]);
  });

  after(async () => {
    try {
      if (db) {
        const postIds = [
          publicPostId,
          unlistedPostId,
          followersPostId,
          bannedAuthorPostId,
          quotedPublicId,
          quotedFollowersId,
          detachedQuotedId,
          quotingPublicId,
          quotingFollowersId,
          quotingDetachedId,
        ];
        await db.batch([
          db
            .prepare(
              'DELETE FROM detached_quotes WHERE quoting_post_id = ? AND quoted_post_id = ?',
            )
            .bind(quotingDetachedId, detachedQuotedId),
          ...postIds.map((id) =>
            db.prepare('DELETE FROM post_metrics WHERE post_id = ?').bind(id),
          ),
          ...postIds.map((id) =>
            db.prepare('DELETE FROM posts WHERE id = ?').bind(id),
          ),
          db
            .prepare('DELETE FROM users WHERE id IN (?, ?)')
            .bind(activeUserId, bannedUserId),
        ]);
      }
    } finally {
      await disposeProxy?.();
    }
  });

  it('returns valid oEmbed 1.0 JSON for public active-author posts and enforces security headers', async () => {
    const postUrl = `${origin}/posts/${publicPostId}`;
    const res = await app.fetch(
      new Request(
        `${origin}/api/oembed?url=${encodeURIComponent(postUrl)}&maxwidth=420&maxheight=350&theme=dark&format=json`,
      ),
      { DB: db } as AppEnv['Bindings'],
    );

    assert.equal(res.status, 200);
    assert.equal(res.headers.get('X-Frame-Options'), 'DENY');
    assert.equal(res.headers.get('Content-Security-Policy'), API_DEFAULT_CSP);
    assert.equal(res.headers.get('X-Robots-Tag'), 'noindex, nofollow');
    assert.match(res.headers.get('Cache-Control') ?? '', /public/);

    const data = (await res.json()) as Record<string, unknown>;
    assert.equal(data.type, 'rich');
    assert.equal(data.version, '1.0');
    assert.equal(data.author_name, '嵌入测试作者');
    assert.equal(data.author_url, `${origin}/users/${activeUserId}`);
    assert.equal(data.provider_url, `${origin}/`);
    assert.equal(data.width, 420);
    assert.equal(typeof data.height, 'number');
    assert.ok((data.height as number) <= 350);
    assert.match(
      String(data.html),
      new RegExp(
        `<iframe src="${origin}/embed/posts/${publicPostId}\\?theme=dark"`,
      ),
    );
    assert.equal(String(data.html).includes('overflow:hidden'), false);
  });

  it('returns 501 for non-json format and 400 for invalid parameters on GET /api/oembed', async () => {
    const postUrl = `${origin}/posts/${publicPostId}`;

    const xmlRes = await app.fetch(
      new Request(
        `${origin}/api/oembed?url=${encodeURIComponent(postUrl)}&format=xml`,
      ),
      { DB: db } as AppEnv['Bindings'],
    );
    assert.equal(xmlRes.status, 501);

    const crossOriginRes = await app.fetch(
      new Request(
        `${origin}/api/oembed?url=${encodeURIComponent(`https://other.example.com/posts/${publicPostId}`)}`,
      ),
      { DB: db } as AppEnv['Bindings'],
    );
    assert.equal(crossOriginRes.status, 400);

    const badThemeRes = await app.fetch(
      new Request(
        `${origin}/api/oembed?url=${encodeURIComponent(postUrl)}&theme=neon`,
      ),
      { DB: db } as AppEnv['Bindings'],
    );
    assert.equal(badThemeRes.status, 400);

    const badWidthRes = await app.fetch(
      new Request(
        `${origin}/api/oembed?url=${encodeURIComponent(postUrl)}&maxwidth=abc`,
      ),
      { DB: db } as AppEnv['Bindings'],
    );
    assert.equal(badWidthRes.status, 400);
  });

  it('returns 404 on both /api/oembed and /embed/posts/:id for unlisted, followers, banned-author, and missing posts', async () => {
    const blockedIds = [
      unlistedPostId,
      followersPostId,
      bannedAuthorPostId,
      `missing_${suffix}`,
    ];

    for (const id of blockedIds) {
      const oembedRes = await app.fetch(
        new Request(
          `${origin}/api/oembed?url=${encodeURIComponent(`${origin}/posts/${id}`)}`,
        ),
        { DB: db } as AppEnv['Bindings'],
      );
      assert.equal(
        oembedRes.status,
        404,
        `Expected /api/oembed to return 404 for ${id}`,
      );

      const embedRes = await app.fetch(
        new Request(`${origin}/embed/posts/${id}`),
        { DB: db } as AppEnv['Bindings'],
      );
      assert.equal(
        embedRes.status,
        404,
        `Expected /embed/posts/${id} to return 404`,
      );
      assert.equal(embedRes.headers.get('X-Robots-Tag'), 'noindex, nofollow');
      assert.equal(embedRes.headers.get('X-Frame-Options'), null);
      assert.equal(
        embedRes.headers.get('Content-Security-Policy'),
        EMBED_HTML_CSP,
      );
      const html = await embedRes.text();
      assert.equal(html.includes('未列出动态内容'), false);
      assert.equal(html.includes('仅关注者可见动态内容'), false);
      assert.equal(html.includes('封禁作者发布的公开动态'), false);
    }
  });

  it('renders standalone SSR embed card with isolated headers, escaped HTML, and quote filtering', async () => {
    const res = await app.fetch(
      new Request(`${origin}/embed/posts/${publicPostId}?theme=dark`),
      { DB: db } as AppEnv['Bindings'],
    );
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('X-Frame-Options'), null);
    assert.equal(res.headers.get('Content-Security-Policy'), EMBED_HTML_CSP);
    assert.equal(res.headers.get('X-Robots-Tag'), 'noindex, nofollow');
    assert.equal(res.headers.get('X-Content-Type-Options'), 'nosniff');

    const html = await res.text();
    assert.match(html, /data-theme="dark"/);
    assert.match(html, /嵌入测试作者/);
    assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
    assert.equal(html.includes('<script>alert(1)</script>'), false);
    assert.match(html, /https:\/\/cdn\.example\.com\/embed-pic\.jpg/);
    assert.match(html, new RegExp(`${origin}/posts/${publicPostId}`));
    assert.equal(html.includes('/assets/index-'), false);

    // Public quote is shown
    const pubQuoteRes = await app.fetch(
      new Request(`${origin}/embed/posts/${quotingPublicId}`),
      { DB: db } as AppEnv['Bindings'],
    );
    assert.equal(pubQuoteRes.status, 200);
    assert.match(await pubQuoteRes.text(), /被引用的公开原帖/);

    // Followers-only quote is NOT shown
    const folQuoteRes = await app.fetch(
      new Request(`${origin}/embed/posts/${quotingFollowersId}`),
      { DB: db } as AppEnv['Bindings'],
    );
    assert.equal(folQuoteRes.status, 200);
    assert.equal(
      (await folQuoteRes.text()).includes('被引用的仅关注者可见原帖'),
      false,
    );

    // Detached quote is NOT shown
    const detQuoteRes = await app.fetch(
      new Request(`${origin}/embed/posts/${quotingDetachedId}`),
      { DB: db } as AppEnv['Bindings'],
    );
    assert.equal(detQuoteRes.status, 200);
    assert.equal(
      (await detQuoteRes.text()).includes('已解除引用的公开原帖'),
      false,
    );

    // Resize script serves JS with noindex & DENY and listens to details toggle
    const scriptRes = await app.fetch(
      new Request(`${origin}/embed/resize.js`),
      { DB: db } as AppEnv['Bindings'],
    );
    assert.equal(scriptRes.status, 200);
    assert.equal(scriptRes.headers.get('X-Robots-Tag'), 'noindex, nofollow');
    assert.equal(scriptRes.headers.get('X-Frame-Options'), 'DENY');
    const scriptText = await scriptRes.text();
    assert.match(scriptText, /atd:embed:resize/);
    assert.match(scriptText, /addEventListener\('toggle'/);
  });

  it('injects oEmbed auto-discovery link only for public posts in edge SEO head tags', async () => {
    const publicDoc = await buildPostSeoDocument(db, origin, publicPostId);
    assert.equal(publicDoc.status, 200);
    assert.equal(
      publicDoc.oembedUrl,
      `${origin}/api/oembed?url=${encodeURIComponent(`${origin}/posts/${publicPostId}`)}&format=json`,
    );
    const publicHead = buildHeadTagsHtml(publicDoc);
    assert.match(
      publicHead,
      /<link rel="alternate" type="application\/json\+oembed" title="[^"]+" href="https:\/\/community\.example\.com\/api\/oembed\?url=https%3A%2F%2Fcommunity\.example\.com%2Fposts%2F/,
    );

    const unlistedDoc = await buildPostSeoDocument(db, origin, unlistedPostId);
    assert.equal(unlistedDoc.status, 200);
    assert.equal(unlistedDoc.oembedUrl, undefined);
    const unlistedHead = buildHeadTagsHtml(unlistedDoc);
    assert.equal(unlistedHead.includes('application/json+oembed'), false);
  });

  it('accepts embed share channel on POST /api/posts/:id/share', async () => {
    const res = await app.fetch(
      new Request(`${origin}/api/posts/${publicPostId}/share`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channel: 'embed' }),
      }),
      { DB: db } as AppEnv['Bindings'],
    );
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      ok: boolean;
      channel: string;
      sharesCount: number;
    };
    assert.equal(body.ok, true);
    assert.equal(body.channel, 'embed');
    assert.ok(body.sharesCount >= 1);
  });
});
