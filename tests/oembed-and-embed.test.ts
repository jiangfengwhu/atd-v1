import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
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
  buildEmbedPostCacheKey,
  buildOEmbedCacheKey,
  buildOEmbedPayload,
  EMBED_PUBLIC_CACHE_CONTROL,
  EMBED_RESIZE_SCRIPT,
  embedRoutes,
  fetchPublicEmbedPost,
  fetchPublicOEmbedMeta,
  normalizeEmbedPostId,
  oembedRoutes,
  parseOEmbedPostUrl,
  parseOEmbedTheme,
  parsePositiveDimensionParam,
  renderEmbedPostHtml,
  resolveEmbedPostTitle,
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
    assert.match(cwHtml, /<title>内容提示：剧透警告 - dev社区<\/title>/);
    assert.equal(/<title>[^<]*剧透正文内容[^<]*<\/title>/.test(cwHtml), false);
    assert.match(
      sensitiveOnlyHtml,
      /<title>内容提示：敏感内容 - dev社区<\/title>/,
    );
    assert.equal(
      /<title>[^<]*剧透正文内容[^<]*<\/title>/.test(sensitiveOnlyHtml),
      false,
    );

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
    assert.match(normalHtml, /<title>剧透正文内容 - dev社区<\/title>/);
  });

  it('adds referrerpolicy="no-referrer" to embed images and author avatars and masks sensitive titles', () => {
    const html = renderEmbedPostHtml({
      origin: 'https://community.example.com',
      siteName: 'dev社区',
      theme: 'light',
      post: {
        id: 'ref-post-1',
        author_id: 'author-1',
        content: '带头像和外链图片的公开动态',
        image_url: 'https://cdn.example.com/cover.jpg',
        images_json: JSON.stringify([
          { url: 'https://cdn.example.com/cover.jpg', alt: '封面' },
        ]),
        content_warning: null,
        is_sensitive: 0,
        language: 'zh',
        likes_count: 1,
        comments_count: 0,
        reposts_count: 0,
        shares_count: 0,
        created_at: '2026-01-01 12:00:00',
        edited_at: null,
        author_nickname: '图片作者',
        author_avatar_url: 'https://cdn.example.com/avatar.png',
        author_is_official: 0,
        author_official_badge: '',
        quoted_id: null,
        quoted_content: null,
        quoted_created_at: null,
        quoted_author_id: null,
        quoted_author_nickname: null,
        quoted_author_is_official: null,
      },
    });

    const imgTags = html.match(/<img\b[^>]*>/gi) ?? [];
    assert.equal(
      imgTags.length,
      2,
      'Expected avatar and post image <img> tags',
    );
    for (const tag of imgTags) {
      assert.match(tag, /referrerpolicy="no-referrer"/);
    }

    assert.equal(
      resolveEmbedPostTitle({
        author_nickname: '作者',
        content_warning: '剧透预警',
        is_sensitive: 0,
        content: '原文首句不应泄露',
      }),
      '内容提示：剧透预警',
    );
    assert.equal(
      resolveEmbedPostTitle({
        author_nickname: '作者',
        content_warning: '  ',
        is_sensitive: 1,
        content_prefix: '敏感首句不应泄露',
      }),
      '内容提示：敏感内容',
    );
    assert.equal(
      resolveEmbedPostTitle({
        author_nickname: '作者',
        content_warning: null,
        is_sensitive: 0,
        content_prefix: '普通动态首句',
      }),
      '普通动态首句',
    );
  });

  it('includes /embed and /embed/* in wrangler.toml run_worker_first', () => {
    const wranglerToml = readFileSync(
      path.resolve(process.cwd(), 'wrangler.toml'),
      'utf8',
    );
    const runWorkerFirstMatch = /run_worker_first\s*=\s*\[([\s\S]*?)\]/.exec(
      wranglerToml,
    );
    assert.ok(
      runWorkerFirstMatch,
      'Expected run_worker_first array in wrangler.toml',
    );
    const listBody = runWorkerFirstMatch[1];
    assert.match(listBody, /"\/embed"/);
    assert.match(listBody, /"\/embed\/\*"/);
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

  it('normalizes whitelisted query params for /api/oembed and /embed/posts/:id cache keys', () => {
    const oembedKey1 = buildOEmbedCacheKey({
      origin: 'https://community.example.com/',
      postId: 'post-123',
      theme: 'dark',
      maxWidth: 420,
      maxHeight: null,
    });
    assert.equal(
      oembedKey1.url,
      'https://community.example.com/api/oembed?maxwidth=420&postId=post-123&theme=dark',
    );

    const oembedKey2 = buildOEmbedCacheKey({
      origin: 'https://community.example.com',
      postId: 'post-123',
      theme: 'auto',
      maxWidth: 420,
      maxHeight: 350,
    });
    assert.equal(
      oembedKey2.url,
      'https://community.example.com/api/oembed?maxheight=350&maxwidth=420&postId=post-123&theme=auto',
    );

    const embedKey = buildEmbedPostCacheKey({
      origin: 'https://community.example.com/',
      postId: 'post-123',
      theme: 'light',
    });
    assert.equal(
      embedKey.url,
      'https://community.example.com/embed/posts/post-123?theme=light',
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
  const quotingBannedId = `p_quoting_banned_${suffix}`;
  const longMultiImgPostId = `p_long_multi_${suffix}`;
  const longQuotedSourceId = `p_long_qsrc_${suffix}`;
  const quotingLongSourceId = `p_quoting_long_${suffix}`;
  const warningPostId = `p_warning_${suffix}`;
  const sensitivePostId = `p_sensitive_${suffix}`;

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
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, quoted_post_id, created_at, updated_at)
           VALUES (?, ?, ?, '', '[]', 'public', ?, ?, ?)`,
        )
        .bind(
          quotingBannedId,
          activeUserId,
          '引用封禁作者公开帖',
          bannedAuthorPostId,
          nowIso,
          nowIso,
        ),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, visibility, quoted_post_id, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, '["测试"]', 'public', ?, ?, ?)`,
        )
        .bind(
          longMultiImgPostId,
          activeUserId,
          `这是一条用于验证轻量投影一致性的超长公开动态标题。${'性能与缓存优化细节说明。'.repeat(30)}`,
          'https://cdn.example.com/multi-1.jpg',
          JSON.stringify([
            { url: 'https://cdn.example.com/multi-1.jpg', alt: '图一' },
            { url: 'https://cdn.example.com/multi-2.jpg', alt: '图二' },
          ]),
          quotedPublicId,
          nowIso,
          nowIso,
        ),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, created_at, updated_at)
           VALUES (?, ?, ?, '', '[]', 'public', ?, ?)`,
        )
        .bind(
          longQuotedSourceId,
          activeUserId,
          '超长被引用正文内容'.repeat(40),
          nowIso,
          nowIso,
        ),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, quoted_post_id, created_at, updated_at)
           VALUES (?, ?, ?, '', '[]', 'public', ?, ?, ?)`,
        )
        .bind(
          quotingLongSourceId,
          activeUserId,
          '引用超长正文动态',
          longQuotedSourceId,
          nowIso,
          nowIso,
        ),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, content_warning, is_sensitive, created_at, updated_at)
           VALUES (?, ?, ?, '', '[]', 'public', ?, 0, ?, ?)`,
        )
        .bind(
          warningPostId,
          activeUserId,
          '绝密剧透首句内容。后面还有更多正文细节。',
          '剧透警告',
          nowIso,
          nowIso,
        ),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, content_warning, is_sensitive, created_at, updated_at)
           VALUES (?, ?, ?, '', '[]', 'public', '', 1, ?, ?)`,
        )
        .bind(
          sensitivePostId,
          activeUserId,
          '高度敏感首句正文。这里包含敏感描述。',
          nowIso,
          nowIso,
        ),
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
          quotingBannedId,
          longMultiImgPostId,
          longQuotedSourceId,
          quotingLongSourceId,
          warningPostId,
          sensitivePostId,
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
    assert.equal(res.headers.get('Access-Control-Allow-Origin'), '*');
    assert.equal(res.headers.get('Access-Control-Allow-Credentials'), null);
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

    for (const errRes of [xmlRes, crossOriginRes, badThemeRes, badWidthRes]) {
      assert.equal(errRes.headers.get('Access-Control-Allow-Origin'), '*');
      assert.equal(
        errRes.headers.get('Access-Control-Allow-Credentials'),
        null,
      );
    }
  });

  it('supports CORS preflight OPTIONS and cross-origin GET on /api/oembed without widening other /api/* routes', async () => {
    const externalOrigin = 'https://third-party-blog.example.org';
    const preflightRes = await app.fetch(
      new Request(`${origin}/api/oembed`, {
        method: 'OPTIONS',
        headers: {
          Origin: externalOrigin,
          'Access-Control-Request-Method': 'GET',
          'Access-Control-Request-Headers': 'Accept, Content-Type',
        },
      }),
      { DB: db } as AppEnv['Bindings'],
    );
    assert.equal(preflightRes.status, 204);
    assert.equal(preflightRes.headers.get('Access-Control-Allow-Origin'), '*');
    assert.equal(
      preflightRes.headers.get('Access-Control-Allow-Credentials'),
      null,
    );
    assert.equal(
      preflightRes.headers.get('Access-Control-Allow-Methods'),
      'GET, OPTIONS',
    );
    assert.equal(
      preflightRes.headers.get('Access-Control-Allow-Headers'),
      'Accept, Content-Type',
    );
    assert.equal(preflightRes.headers.get('X-Robots-Tag'), 'noindex, nofollow');

    const getRes = await app.fetch(
      new Request(
        `${origin}/api/oembed?url=${encodeURIComponent(`${origin}/posts/${publicPostId}`)}`,
        {
          headers: { Origin: externalOrigin },
        },
      ),
      { DB: db } as AppEnv['Bindings'],
    );
    assert.equal(getRes.status, 200);
    assert.equal(getRes.headers.get('Access-Control-Allow-Origin'), '*');
    assert.equal(getRes.headers.get('Access-Control-Allow-Credentials'), null);

    const notFoundRes = await app.fetch(
      new Request(
        `${origin}/api/oembed?url=${encodeURIComponent(`${origin}/posts/${unlistedPostId}`)}`,
        {
          headers: { Origin: externalOrigin },
        },
      ),
      { DB: db } as AppEnv['Bindings'],
    );
    assert.equal(notFoundRes.status, 404);
    assert.equal(notFoundRes.headers.get('Access-Control-Allow-Origin'), '*');
    assert.equal(
      notFoundRes.headers.get('Access-Control-Allow-Credentials'),
      null,
    );

    // Other /api/* routes must NOT inherit wildcard CORS
    const otherApiRes = await app.fetch(
      new Request(`${origin}/api/posts/${publicPostId}/share`, {
        method: 'POST',
        headers: {
          Origin: externalOrigin,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ channel: 'embed' }),
      }),
      { DB: db } as AppEnv['Bindings'],
    );
    assert.equal(otherApiRes.headers.get('Access-Control-Allow-Origin'), null);
  });

  it('supports trailing slash on /embed/posts/:id/ with iframe-friendly CSP and noindex headers', async () => {
    const res = await app.fetch(
      new Request(`${origin}/embed/posts/${publicPostId}/?theme=dark`),
      { DB: db } as AppEnv['Bindings'],
    );
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('X-Frame-Options'), null);
    assert.equal(res.headers.get('Content-Security-Policy'), EMBED_HTML_CSP);
    assert.match(
      res.headers.get('Content-Security-Policy') ?? '',
      /frame-ancestors \*/,
    );
    assert.equal(res.headers.get('X-Robots-Tag'), 'noindex, nofollow');

    const html = await res.text();
    assert.match(html, /data-theme="dark"/);
    assert.match(html, /referrerpolicy="no-referrer"/);

    const notFoundRes = await app.fetch(
      new Request(`${origin}/embed/posts/${unlistedPostId}/`),
      { DB: db } as AppEnv['Bindings'],
    );
    assert.equal(notFoundRes.status, 404);
    assert.equal(notFoundRes.headers.get('X-Frame-Options'), null);
    assert.equal(
      notFoundRes.headers.get('Content-Security-Policy'),
      EMBED_HTML_CSP,
    );
    assert.equal(notFoundRes.headers.get('X-Robots-Tag'), 'noindex, nofollow');
  });

  it('masks oEmbed title and embed page <title> for content_warning and is_sensitive posts', async () => {
    const warnOembedRes = await app.fetch(
      new Request(
        `${origin}/api/oembed?url=${encodeURIComponent(`${origin}/posts/${warningPostId}`)}`,
      ),
      { DB: db } as AppEnv['Bindings'],
    );
    assert.equal(warnOembedRes.status, 200);
    const warnOembedData = (await warnOembedRes.json()) as { title: string };
    assert.equal(warnOembedData.title, '内容提示：剧透警告');
    assert.equal(warnOembedData.title.includes('绝密剧透首句内容'), false);

    const warnEmbedRes = await app.fetch(
      new Request(`${origin}/embed/posts/${warningPostId}`),
      { DB: db } as AppEnv['Bindings'],
    );
    assert.equal(warnEmbedRes.status, 200);
    const warnEmbedHtml = await warnEmbedRes.text();
    const warnTitleMatch = /<title>([\s\S]*?)<\/title>/.exec(warnEmbedHtml);
    assert.ok(warnTitleMatch);
    assert.match(warnTitleMatch[1], /^内容提示：剧透警告 - /);
    assert.equal(warnTitleMatch[1].includes('绝密剧透首句内容'), false);

    const sensOembedRes = await app.fetch(
      new Request(
        `${origin}/api/oembed?url=${encodeURIComponent(`${origin}/posts/${sensitivePostId}`)}`,
      ),
      { DB: db } as AppEnv['Bindings'],
    );
    assert.equal(sensOembedRes.status, 200);
    const sensOembedData = (await sensOembedRes.json()) as { title: string };
    assert.equal(sensOembedData.title, '内容提示：敏感内容');
    assert.equal(sensOembedData.title.includes('高度敏感首句正文'), false);

    const sensEmbedRes = await app.fetch(
      new Request(`${origin}/embed/posts/${sensitivePostId}`),
      { DB: db } as AppEnv['Bindings'],
    );
    assert.equal(sensEmbedRes.status, 200);
    const sensEmbedHtml = await sensEmbedRes.text();
    const sensTitleMatch = /<title>([\s\S]*?)<\/title>/.exec(sensEmbedHtml);
    assert.ok(sensTitleMatch);
    assert.match(sensTitleMatch[1], /^内容提示：敏感内容 - /);
    assert.equal(sensTitleMatch[1].includes('高度敏感首句正文'), false);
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

  it('produces identical OEmbedResponsePayload from fetchPublicOEmbedMeta and fetchPublicEmbedPost across edge cases', async () => {
    const parityIds = [
      publicPostId,
      longMultiImgPostId,
      quotingPublicId,
      quotingFollowersId,
      quotingDetachedId,
      warningPostId,
      sensitivePostId,
    ];

    for (const id of parityIds) {
      const [metaRecord, fullRecord] = await Promise.all([
        fetchPublicOEmbedMeta(db, id),
        fetchPublicEmbedPost(db, id),
      ]);
      assert.ok(metaRecord, `Expected meta record for ${id}`);
      assert.ok(fullRecord, `Expected full record for ${id}`);

      const metaPayload = buildOEmbedPayload({
        origin,
        siteName: metaRecord.siteName,
        post: metaRecord.post,
        theme: 'dark',
        maxWidth: 500,
        maxHeight: null,
      });
      const fullPayload = buildOEmbedPayload({
        origin,
        siteName: fullRecord.siteName,
        post: fullRecord.post,
        theme: 'dark',
        maxWidth: 500,
        maxHeight: null,
      });

      assert.deepEqual(
        metaPayload,
        fullPayload,
        `OEmbed payload mismatch for post ${id}`,
      );
    }

    // Verify prefix truncation & quote existence flags directly
    const longMeta = await fetchPublicOEmbedMeta(db, longMultiImgPostId);
    assert.ok(longMeta);
    assert.equal(longMeta.post.content_prefix.length, 200);
    assert.ok(longMeta.post.content_length > 200);
    assert.equal(longMeta.post.has_quoted_post, 1);

    const detachedMeta = await fetchPublicOEmbedMeta(db, quotingDetachedId);
    assert.ok(detachedMeta);
    assert.equal(detachedMeta.post.has_quoted_post, 0);

    const followersQuoteMeta = await fetchPublicOEmbedMeta(
      db,
      quotingFollowersId,
    );
    assert.ok(followersQuoteMeta);
    assert.equal(followersQuoteMeta.post.has_quoted_post, 0);

    const bannedQuoteMeta = await fetchPublicOEmbedMeta(db, quotingBannedId);
    assert.ok(bannedQuoteMeta);
    assert.equal(bannedQuoteMeta.post.has_quoted_post, 0);

    // Verify fetchPublicEmbedPost truncates quoted_content to 240 chars while renderEmbedPostHtml keeps 220-char excerpt
    const longQuoteEmbed = await fetchPublicEmbedPost(db, quotingLongSourceId);
    assert.ok(longQuoteEmbed);
    assert.equal(longQuoteEmbed.post.quoted_content?.length, 240);
    const renderedHtml = renderEmbedPostHtml({
      origin,
      siteName: longQuoteEmbed.siteName,
      post: longQuoteEmbed.post,
      theme: 'auto',
    });
    assert.match(renderedHtml, /<p class="embed-quote-text">[^<]+\.\.\.<\/p>/);

    // Verify EXPLAIN QUERY PLAN for lightweight oEmbed query avoids user_profiles, official_accounts, post_metrics
    const planResult = await db
      .prepare(
        `EXPLAIN QUERY PLAN
         SELECT p.id,
                p.author_id,
                SUBSTR(COALESCE(p.content, ''), 1, 200) AS content_prefix,
                LENGTH(TRIM(COALESCE(p.content, ''))) AS content_length,
                p.image_url,
                p.images_json,
                u.nickname AS author_nickname,
                CASE
                  WHEN p.quoted_post_id IS NOT NULL
                    AND EXISTS (
                      SELECT 1
                      FROM posts qp
                      JOIN users qu ON qu.id = qp.author_id
                      WHERE qp.id = p.quoted_post_id
                        AND qp.visibility = 'public'
                        AND qu.status = 'active'
                        AND NOT EXISTS (
                          SELECT 1
                          FROM detached_quotes dq
                          WHERE dq.quoted_post_id = qp.id
                            AND dq.quoting_post_id = p.id
                        )
                    )
                  THEN 1
                  ELSE 0
                END AS has_quoted_post
         FROM posts p
         JOIN users u ON u.id = p.author_id
         WHERE p.id = ?
           AND p.visibility = 'public'
           AND u.status = 'active'
         LIMIT 1`,
      )
      .bind(publicPostId)
      .all<{ detail?: string }>();
    const planText = (planResult.results ?? [])
      .map((row) => row.detail ?? '')
      .join('\n');
    assert.equal(planText.includes('user_profiles'), false);
    assert.equal(planText.includes('official_accounts'), false);
    assert.equal(planText.includes('post_metrics'), false);
  });

  it('caches 200 /api/oembed and /embed/posts/:id responses via caches.default with normalized keys and skips 400/404/501', async () => {
    const store = new Map<string, Response>();
    let putCount = 0;
    const putKeys: string[] = [];

    const toCacheKey = (request: RequestInfo | URL): string =>
      typeof request === 'string'
        ? request
        : request instanceof URL
          ? request.toString()
          : request.url;

    const mockCache: Cache = {
      async match(request: RequestInfo | URL): Promise<Response | undefined> {
        const found = store.get(toCacheKey(request));
        return found ? found.clone() : undefined;
      },
      async put(request: RequestInfo | URL, response: Response): Promise<void> {
        putCount += 1;
        const key = toCacheKey(request);
        putKeys.push(key);
        store.set(key, response.clone());
      },
      async delete(request: RequestInfo | URL): Promise<boolean> {
        return store.delete(toCacheKey(request));
      },
    };

    const makeExecCtx = () => {
      const pending: Promise<unknown>[] = [];
      return {
        pending,
        ctx: {
          waitUntil(promise: Promise<unknown>) {
            pending.push(promise);
          },
          passThroughOnException() {},
        },
      };
    };

    let batchCalls = 0;
    const countingDb = new Proxy(db, {
      get(target, prop, receiver) {
        if (prop === 'batch') {
          return (...args: Parameters<D1Database['batch']>) => {
            batchCalls += 1;
            return target.batch(...args);
          };
        }
        const value = Reflect.get(target, prop, receiver);
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });

    const globalRef = globalThis as unknown as {
      caches?: { default?: Cache };
    };
    const originalCaches = globalRef.caches;
    globalRef.caches = { default: mockCache };

    try {
      // 1. /api/oembed miss -> normalized cache key -> hit with zero D1 calls
      const postUrlWithNoise = `${origin}/posts/${publicPostId}/?utm_source=card`;
      const execOembed1 = makeExecCtx();
      const oembedMiss = await app.fetch(
        new Request(
          `${origin}/api/oembed?url=${encodeURIComponent(postUrlWithNoise)}&theme=DARK&maxwidth=420&format=json&cb=1`,
        ),
        { DB: countingDb } as AppEnv['Bindings'],
        execOembed1.ctx as never,
      );
      assert.equal(oembedMiss.status, 200);
      assert.equal(batchCalls, 1);
      await Promise.all(execOembed1.pending);
      assert.equal(putCount, 1);
      assert.equal(
        putKeys[0],
        `${origin}/api/oembed?maxwidth=420&postId=${encodeURIComponent(publicPostId)}&theme=dark`,
      );
      const oembedMissJson = await oembedMiss.json();

      const oembedHit = await app.fetch(
        new Request(
          `${origin}/api/oembed?url=${encodeURIComponent(`${origin}/posts/${publicPostId}`)}&theme=dark&maxwidth=420&utm_medium=social`,
        ),
        { DB: countingDb } as AppEnv['Bindings'],
      );
      assert.equal(oembedHit.status, 200);
      assert.equal(batchCalls, 1, '/api/oembed cache hit must not query D1');
      assert.equal(
        oembedHit.headers.get('cache-control'),
        EMBED_PUBLIC_CACHE_CONTROL,
      );
      assert.equal(oembedHit.headers.get('x-robots-tag'), 'noindex, nofollow');
      assert.deepEqual(await oembedHit.json(), oembedMissJson);

      // 2. /embed/posts/:id miss -> normalized cache key -> hit with zero D1 calls
      const execEmbed1 = makeExecCtx();
      const embedMiss = await app.fetch(
        new Request(
          `${origin}/embed/posts/${publicPostId}?theme=LIGHT&utm_source=blog`,
        ),
        { DB: countingDb } as AppEnv['Bindings'],
        execEmbed1.ctx as never,
      );
      assert.equal(embedMiss.status, 200);
      assert.equal(batchCalls, 2);
      await Promise.all(execEmbed1.pending);
      assert.equal(putCount, 2);
      assert.equal(
        putKeys[1],
        `${origin}/embed/posts/${encodeURIComponent(publicPostId)}?theme=light`,
      );
      const embedMissHtml = await embedMiss.text();

      const embedHit = await app.fetch(
        new Request(
          `${origin}/embed/posts/${publicPostId}?theme=light&ref=share`,
        ),
        { DB: countingDb } as AppEnv['Bindings'],
      );
      assert.equal(embedHit.status, 200);
      assert.equal(
        batchCalls,
        2,
        '/embed/posts/:id cache hit must not query D1',
      );
      assert.equal(
        embedHit.headers.get('cache-control'),
        EMBED_PUBLIC_CACHE_CONTROL,
      );
      assert.equal(embedHit.headers.get('x-robots-tag'), 'noindex, nofollow');
      assert.equal(await embedHit.text(), embedMissHtml);

      const embedTrailingSlashHit = await app.fetch(
        new Request(
          `${origin}/embed/posts/${publicPostId}/?theme=light&ref=trailing`,
        ),
        { DB: countingDb } as AppEnv['Bindings'],
      );
      assert.equal(embedTrailingSlashHit.status, 200);
      assert.equal(
        batchCalls,
        2,
        '/embed/posts/:id/ trailing-slash cache hit must not query D1',
      );
      assert.equal(embedTrailingSlashHit.headers.get('X-Frame-Options'), null);
      assert.equal(
        embedTrailingSlashHit.headers.get('Content-Security-Policy'),
        EMBED_HTML_CSP,
      );
      assert.equal(await embedTrailingSlashHit.text(), embedMissHtml);

      // 3. 400 / 404 / 501 responses must NEVER be cached
      const execErr = makeExecCtx();
      const res501 = await app.fetch(
        new Request(
          `${origin}/api/oembed?url=${encodeURIComponent(`${origin}/posts/${publicPostId}`)}&format=xml`,
        ),
        { DB: countingDb } as AppEnv['Bindings'],
        execErr.ctx as never,
      );
      assert.equal(res501.status, 501);

      const res400 = await app.fetch(
        new Request(
          `${origin}/api/oembed?url=${encodeURIComponent(`${origin}/posts/${publicPostId}`)}&theme=neon`,
        ),
        { DB: countingDb } as AppEnv['Bindings'],
        execErr.ctx as never,
      );
      assert.equal(res400.status, 400);

      const res404Oembed = await app.fetch(
        new Request(
          `${origin}/api/oembed?url=${encodeURIComponent(`${origin}/posts/${unlistedPostId}`)}`,
        ),
        { DB: countingDb } as AppEnv['Bindings'],
        execErr.ctx as never,
      );
      assert.equal(res404Oembed.status, 404);

      const res404Embed = await app.fetch(
        new Request(`${origin}/embed/posts/${unlistedPostId}`),
        { DB: countingDb } as AppEnv['Bindings'],
        execErr.ctx as never,
      );
      assert.equal(res404Embed.status, 404);

      await Promise.all(execErr.pending);
      assert.equal(putCount, 2, '400/404/501 responses must never be cached');
    } finally {
      if (originalCaches === undefined) {
        delete globalRef.caches;
      } else {
        globalRef.caches = originalCaches;
      }
    }
  });
});
