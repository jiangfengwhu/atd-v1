import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { CANONICAL_PILLAR_TOPICS } from '../shared/topic-taxonomy';
import { sha256Hex } from '../src/lib/crypto';
import { parseImageDimensions } from '../src/lib/image-dimensions';
import { resolveMentionedUsers } from '../src/lib/mentions';
import {
  isOfficialAccountEmail,
  isOfficialUserId,
  isReservedOfficialNickname,
  OFFICIAL_FEEDBACK_USER_ID,
  OFFICIAL_TRENDS_AVATAR_URL,
  OFFICIAL_TRENDS_EMAIL,
  OFFICIAL_TRENDS_NICKNAME,
  OFFICIAL_TRENDS_USER_ID,
} from '../src/lib/official';
import {
  buildTrendImagesJson,
  buildTrendPostDraft,
  extractCoverImageFromHtml,
  extractExplicitCoverWidth,
  fetchArticleCoverImage,
  fetchGoogleTrendsRss,
  getTrendsAdminStatus,
  isBlockedSsrfHost,
  isLowResTrendThumbnailUrl,
  MAX_TREND_HEADLINE_LENGTH,
  MAX_TREND_IMAGE_URL_LENGTH,
  MAX_TREND_NEWS_URL_LENGTH,
  parseGoogleTrendsRss,
  probeTrendCoverImage,
  resolveTrendCoverImage,
  resolveTrendImageUrl,
  runTrendsSync,
  sanitizeHttpsUrl,
  sanitizePublicHttpsUrl,
  scoreAndFilterTrendItems,
  scoreTrendItem,
  TREND_COVER_CONCURRENCY,
  updateTrendConfig,
} from '../src/lib/trends';
import { adminRoutes } from '../src/routes/admin';
import { discoverRoutes } from '../src/routes/discover';
import { postRoutes } from '../src/routes/posts';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/admin', adminRoutes);
app.route('/api/discover', discoverRoutes);
app.route('/api/posts', postRoutes);

const OLD_LIFESTYLE_TAGS = [
  '日常碎碎念',
  '摄影美学',
  '好物分享',
  '咖啡时光',
  '数码桌搭',
  '城市漫步',
  '胶片日记',
  '周末探店',
  '读书笔记',
  '极简生活',
  '旅行攻略',
  '美食记录',
];

function makeSampleRssXml(trafficBoost = false): string {
  const cfTraffic = trafficBoost ? '200,000+' : '50,000+';
  const aiTraffic = trafficBoost ? '500,000+' : '100,000+';
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:ht="https://trends.google.com/trending/rss">
  <channel>
    <title>Daily Search Trends</title>
    <item>
      <title><![CDATA[Cloudflare Workers D1]]></title>
      <ht:approx_traffic>${cfTraffic}</ht:approx_traffic>
      <pubDate>Tue, 22 Dec 2026 08:00:00 GMT</pubDate>
      <link>https://trends.google.com/trending/rss?geo=US</link>
      <ht:picture>https://cdn.example.com/images/cloudflare-d1-hero.jpg</ht:picture>
      <ht:news_item>
        <ht:news_item_title><![CDATA[Cloudflare announces faster edge SQLite &amp; Cron triggers]]></ht:news_item_title>
        <ht:news_item_url>https://example.com/cf-d1</ht:news_item_url>
        <ht:news_item_source>TechCrunch</ht:news_item_source>
        <ht:news_item_snippet>Developers can run low-latency edge SQLite workloads globally.</ht:news_item_snippet>
      </ht:news_item>
    </item>
    <item>
      <title>OpenAI Agent SDK</title>
      <ht:approx_traffic>${aiTraffic}</ht:approx_traffic>
      <pubDate>Tue, 22 Dec 2026 07:30:00 GMT</pubDate>
      <ht:picture>https://cdn.example.com/images/openai-agent-sdk-hero.jpg</ht:picture>
      <ht:news_item>
        <ht:news_item_title>OpenAI releases open source TypeScript Agent SDK for developers</ht:news_item_title>
        <ht:news_item_url>https://example.com/openai-sdk</ht:news_item_url>
        <ht:news_item_source>The Verge</ht:news_item_source>
        <ht:news_item_snippet>New LLM tooling for AI engineering workflows.</ht:news_item_snippet>
      </ht:news_item>
    </item>
    <item>
      <title>Rust WebAssembly Runtime</title>
      <ht:approx_traffic>20,000+</ht:approx_traffic>
      <pubDate>Tue, 22 Dec 2026 07:00:00 GMT</pubDate>
      <ht:picture>https://cdn.example.com/images/rust-wasm-hero.jpg</ht:picture>
      <ht:news_item>
        <ht:news_item_title>Rust WASM tooling improves server-side performance</ht:news_item_title>
        <ht:news_item_url>https://example.com/rust-wasm</ht:news_item_url>
        <ht:news_item_source>InfoQ</ht:news_item_source>
        <ht:news_item_snippet>Open source runtime gains adoption.</ht:news_item_snippet>
      </ht:news_item>
    </item>
    <item>
      <title>NBA Playoffs Game 7</title>
      <ht:approx_traffic>1,000,000+</ht:approx_traffic>
      <pubDate>Tue, 22 Dec 2026 06:00:00 GMT</pubDate>
      <ht:news_item>
        <ht:news_item_title>NBA Playoffs thrilling finish</ht:news_item_title>
        <ht:news_item_url>https://example.com/nba</ht:news_item_url>
        <ht:news_item_source>ESPN</ht:news_item_source>
        <ht:news_item_snippet>Basketball highlights.</ht:news_item_snippet>
      </ht:news_item>
    </item>
    <item>
      <title>Powerball Lottery Winning Numbers</title>
      <ht:approx_traffic>500,000+</ht:approx_traffic>
      <pubDate>Tue, 22 Dec 2026 05:00:00 GMT</pubDate>
    </item>
  </channel>
</rss>`;
}

function makeMockPngBytes(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(24);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  // IHDR chunk length (13) and type
  bytes.set([0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52], 8);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width, false);
  view.setUint32(20, height, false);
  return bytes;
}

const DEFAULT_MOCK_HD_PNG = makeMockPngBytes(1600, 900);

function withDohMock(
  handler: typeof fetch,
  dohOverrides?: Record<
    string,
    {
      A?: Array<{ type: number; data: string }>;
      AAAA?: Array<{ type: number; data: string }>;
      status?: number;
      httpStatus?: number;
    }
  >,
  options?: { mockHdCdnImages?: boolean },
): typeof fetch {
  const mockHdCdnImages = options?.mockHdCdnImages ?? true;
  return async (input, init) => {
    const urlStr =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;
    const parsed = new URL(urlStr);
    if (
      parsed.hostname === 'cloudflare-dns.com' &&
      parsed.pathname === '/dns-query'
    ) {
      if (init?.signal?.aborted) {
        const err = new Error('Aborted');
        err.name = 'AbortError';
        throw err;
      }
      const name = (parsed.searchParams.get('name') || '').toLowerCase();
      const type = parsed.searchParams.get('type') === 'AAAA' ? 'AAAA' : 'A';
      const override = dohOverrides?.[name];
      if (override?.httpStatus && override.httpStatus !== 200) {
        return new Response('DoH error', { status: override.httpStatus });
      }
      const records = override
        ? type === 'A'
          ? (override.A ?? [])
          : (override.AAAA ?? [])
        : type === 'A'
          ? [{ type: 1, data: '93.184.216.34' }]
          : [];
      return new Response(
        JSON.stringify({ Status: override?.status ?? 0, Answer: records }),
        {
          status: 200,
          headers: { 'content-type': 'application/dns-json' },
        },
      );
    }
    if (mockHdCdnImages && parsed.hostname === 'cdn.example.com') {
      return new Response(DEFAULT_MOCK_HD_PNG, {
        status: 206,
        headers: { 'content-type': 'image/png' },
      });
    }
    return handler(input, init);
  };
}

const mockHdCdnImageFetch = withDohMock(
  async () => new Response('Not Found', { status: 404 }),
);

describe('Google Trends RSS cron & auto-post loop', () => {
  let disposeProxy: () => Promise<void>;
  let db: D1Database;
  let adminCookie = '';
  const createdPostIds: string[] = [];

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    db = proxy.env.DB;
    disposeProxy = proxy.dispose;

    // Clean any previous test trend state so assertions are deterministic
    await db.batch([
      db.prepare('DELETE FROM trend_topics'),
      db.prepare('DELETE FROM trend_runs'),
      db.prepare(
        `UPDATE trend_config
         SET enabled = 1, geo = 'US', max_posts_per_run = 2, filter_mode = 'tech_only', dedup_window_hours = 72
         WHERE id = 1`,
      ),
    ]);

    const rawAdminToken = `trends_admin_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const tokenHash = await sha256Hex(rawAdminToken);
    const nowIso = new Date().toISOString();
    await db.batch([
      db
        .prepare(
          `INSERT INTO admin_config (id, password_hash, is_default_password, updated_at)
           VALUES (1, 'trends_test_configured_hash', 0, ?)
           ON CONFLICT(id) DO UPDATE SET
             password_hash = CASE WHEN trim(password_hash) = '' THEN 'trends_test_configured_hash' ELSE password_hash END,
             is_default_password = 0,
             updated_at = excluded.updated_at`,
        )
        .bind(nowIso),
      db
        .prepare(
          `INSERT INTO admin_sessions (id, token_hash, expires_at, created_at)
           VALUES (?, ?, '2030-01-01T00:00:00.000Z', ?)`,
        )
        .bind(crypto.randomUUID(), tokenHash, nowIso),
    ]);
    adminCookie = `admin_session=${rawAdminToken}`;
  });

  after(async () => {
    // Remove test posts created during this suite so local DB stays tidy
    for (const postId of createdPostIds) {
      await app.fetch(
        new Request(`http://127.0.0.1/api/admin/posts/${postId}`, {
          method: 'DELETE',
          headers: { cookie: adminCookie },
        }),
        { DB: db } as never,
      );
    }
    await db.batch([
      db.prepare('DELETE FROM trend_topics'),
      db.prepare('DELETE FROM trend_runs'),
      db.prepare(
        `UPDATE trend_config
         SET enabled = 1, geo = 'US', max_posts_per_run = 3, filter_mode = 'tech_only', dedup_window_hours = 72
         WHERE id = 1`,
      ),
    ]);
    await disposeProxy();
  });

  it('1. Official trends account is seeded with is_feedback_account = 0 and protected without breaking @官方反馈', async () => {
    const row = await db
      .prepare(
        `SELECT u.id, u.email, u.nickname, COALESCE(up.avatar_url, '') AS avatar_url, oa.handle, oa.badge_label, oa.is_feedback_account
         FROM users u
         LEFT JOIN user_profiles up ON up.user_id = u.id
         JOIN official_accounts oa ON oa.user_id = u.id
         WHERE u.id = ?`,
      )
      .bind(OFFICIAL_TRENDS_USER_ID)
      .first<{
        id: string;
        email: string;
        nickname: string;
        avatar_url: string;
        handle: string;
        badge_label: string;
        is_feedback_account: number;
      }>();

    assert.ok(row, 'official_trends account should exist from migration 0011');
    assert.equal(row.nickname, OFFICIAL_TRENDS_NICKNAME);
    assert.equal(row.email, OFFICIAL_TRENDS_EMAIL);
    assert.equal(row.avatar_url, OFFICIAL_TRENDS_AVATAR_URL);
    assert.equal(row.badge_label, '官方');
    assert.equal(row.is_feedback_account, 0);

    const avatarAssetPath = path.resolve(
      process.cwd(),
      'client/public',
      OFFICIAL_TRENDS_AVATAR_URL.replace(/^\/+/, ''),
    );
    assert.equal(
      fs.existsSync(avatarAssetPath),
      true,
      `Static avatar asset must exist at ${avatarAssetPath}`,
    );
    const avatarSvg = fs.readFileSync(avatarAssetPath, 'utf8');
    assert.ok(
      avatarSvg.includes('<svg') && avatarSvg.includes('</svg>'),
      'official_trends avatar asset must be a valid SVG document',
    );

    assert.equal(isReservedOfficialNickname('热点观察'), true);
    assert.equal(isReservedOfficialNickname('official_trends'), true);
    assert.equal(await isOfficialAccountEmail(db, OFFICIAL_TRENDS_EMAIL), true);
    assert.equal(await isOfficialUserId(db, OFFICIAL_TRENDS_USER_ID), true);

    // @官方反馈 and @官方 must still resolve to official_feedback with isFeedbackAccount = true
    const feedbackMentions = await resolveMentionedUsers(db, ['官方反馈']);
    assert.equal(feedbackMentions.length, 1);
    assert.equal(feedbackMentions[0].userId, OFFICIAL_FEEDBACK_USER_ID);
    assert.equal(feedbackMentions[0].isFeedbackAccount, true);

    const genericOfficialMentions = await resolveMentionedUsers(db, ['官方']);
    assert.equal(genericOfficialMentions.length, 1);
    assert.equal(genericOfficialMentions[0].userId, OFFICIAL_FEEDBACK_USER_ID);
    assert.equal(genericOfficialMentions[0].isFeedbackAccount, true);
  });

  it('2. Parses Google Trends RSS XML, filters tech topics, rejects sports/lottery, and builds valid SEO posts', () => {
    const parsed = parseGoogleTrendsRss(makeSampleRssXml(false));
    assert.equal(parsed.length, 5);
    assert.equal(parsed[0].title, 'Cloudflare Workers D1');
    assert.equal(parsed[0].approxTrafficNum, 50_000);
    assert.equal(parsed[0].newsItems.length, 1);
    assert.equal(
      parsed[0].newsItems[0].title,
      'Cloudflare announces faster edge SQLite & Cron triggers',
    );

    const filtered = scoreAndFilterTrendItems(parsed, 'tech_only');
    assert.equal(filtered.length, 3);
    const titles = filtered.map((f) => f.title);
    assert.ok(titles.includes('Cloudflare Workers D1'));
    assert.ok(titles.includes('OpenAI Agent SDK'));
    assert.ok(titles.includes('Rust WebAssembly Runtime'));
    assert.ok(!titles.includes('NBA Playoffs Game 7'));
    assert.ok(!titles.includes('Powerball Lottery Winning Numbers'));

    const draft = buildTrendPostDraft(filtered[0], 'US');
    assert.ok(draft.content.length >= 20 && draft.content.length <= 5000);
    assert.ok(draft.content.includes('Google Trends'));
    assert.ok(draft.content.includes('深度观察：'));
    assert.ok(draft.content.includes('讨论引导：'));
    assert.ok(draft.content.includes('参考出处：'));
    assert.ok(draft.tags.length >= 1 && draft.tags.length <= 8);
    for (const tag of draft.tags) {
      assert.ok(tag.length >= 1 && tag.length <= 20);
      assert.ok(
        CANONICAL_PILLAR_TOPICS.includes(tag),
        `Expected canonical pillar topic, got "${tag}"`,
      );
    }
    assert.ok(!draft.tags.includes('热点观察'));
  });

  it('3. Cron sync runs in observe-only mode (0 posts created) while manual sync remains idempotent and preserves topic_stats accuracy', async () => {
    const fixedNow = new Date('2026-12-22T09:00:00.000Z');
    const postsCountBeforeCron =
      (
        await db
          .prepare('SELECT COUNT(*) AS cnt FROM posts')
          .first<{ cnt: number }>()
      )?.cnt ?? 0;

    let cronFetchCalls = 0;
    const cronFirst = await runTrendsSync(db, {
      triggerSource: 'cron',
      geo: 'US',
      maxPostsPerRun: 2,
      filterMode: 'tech_only',
      now: fixedNow,
      rssXmlOverride: makeSampleRssXml(false),
      fetchImpl: async () => {
        cronFetchCalls += 1;
        return new Response('should not fetch covers in cron observe-only', {
          status: 500,
        });
      },
    });

    assert.equal(cronFirst.run.status, 'success');
    assert.equal(cronFirst.run.triggerSource, 'cron');
    assert.equal(cronFirst.run.fetchedCount, 5);
    assert.equal(cronFirst.run.matchedCount, 3);
    assert.equal(cronFirst.run.publishedCount, 0);
    assert.equal(cronFirst.run.updatedCount, 0);
    assert.equal(cronFirst.publishedPostIds.length, 0);
    assert.equal(cronFetchCalls, 0);

    const postsCountAfterCron =
      (
        await db
          .prepare('SELECT COUNT(*) AS cnt FROM posts')
          .first<{ cnt: number }>()
      )?.cnt ?? 0;
    assert.equal(
      postsCountAfterCron,
      postsCountBeforeCron,
      'Cron observe-only run must not insert any posts',
    );

    const observedTopics = await db
      .prepare(
        `SELECT normalized_slug, status, post_id FROM trend_topics ORDER BY normalized_slug ASC`,
      )
      .all<{
        normalized_slug: string;
        status: string;
        post_id: string | null;
      }>();
    assert.equal(observedTopics.results?.length, 3);
    for (const row of observedTopics.results ?? []) {
      assert.equal(row.status, 'observed');
      assert.equal(row.post_id, null);
    }

    // Second cron run on same RSS with boosted traffic updates observed topics without publishing posts
    const cronSecond = await runTrendsSync(db, {
      triggerSource: 'cron',
      geo: 'US',
      maxPostsPerRun: 2,
      filterMode: 'tech_only',
      now: new Date('2026-12-22T10:00:00.000Z'),
      rssXmlOverride: makeSampleRssXml(true),
      fetchImpl: async () => {
        cronFetchCalls += 1;
        return new Response('should not fetch covers in cron observe-only', {
          status: 500,
        });
      },
    });
    assert.equal(cronSecond.run.status, 'success');
    assert.equal(cronSecond.run.publishedCount, 0);
    assert.equal(cronSecond.run.updatedCount, 3);
    assert.equal(cronSecond.publishedPostIds.length, 0);
    assert.equal(cronFetchCalls, 0);

    // Clear observed topics and verify explicit publishPosts: true manual sync publishes idempotently
    await db.prepare('DELETE FROM trend_topics').run();

    const first = await runTrendsSync(db, {
      triggerSource: 'manual',
      force: true,
      publishPosts: true,
      geo: 'US',
      maxPostsPerRun: 2,
      filterMode: 'tech_only',
      now: fixedNow,
      rssXmlOverride: makeSampleRssXml(false),
      fetchImpl: mockHdCdnImageFetch,
    });

    assert.equal(first.run.status, 'success');
    assert.equal(first.run.fetchedCount, 5);
    assert.equal(first.run.matchedCount, 3);
    assert.equal(first.run.publishedCount, 2);
    assert.equal(first.run.updatedCount, 0);
    assert.equal(first.publishedPostIds.length, 2);
    createdPostIds.push(...first.publishedPostIds);

    // Check posts & post_tags & topic_stats were written atomically
    const firstPost = await db
      .prepare('SELECT id, author_id, tags_json FROM posts WHERE id = ?')
      .bind(first.publishedPostIds[0])
      .first<{ id: string; author_id: string; tags_json: string }>();
    assert.ok(firstPost);
    assert.equal(firstPost.author_id, OFFICIAL_TRENDS_USER_ID);
    const postTags = JSON.parse(firstPost.tags_json) as string[];
    assert.ok(postTags.length >= 1);
    for (const tag of postTags) {
      assert.ok(
        CANONICAL_PILLAR_TOPICS.includes(tag),
        `Published trend post tag "${tag}" must belong to CANONICAL_PILLAR_TOPICS`,
      );
    }
    assert.ok(!postTags.includes('热点观察'));

    const primaryTag = postTags[0];
    const tagStatBefore = await db
      .prepare('SELECT posts_count, heat_score FROM topic_stats WHERE tag = ?')
      .bind(primaryTag)
      .first<{ posts_count: number; heat_score: number }>();
    assert.ok(tagStatBefore);
    assert.ok(tagStatBefore.posts_count >= 1);

    // Second manual run with boosted traffic on same trends -> 0 new posts, 3 updated topics
    const second = await runTrendsSync(db, {
      triggerSource: 'manual',
      force: true,
      publishPosts: true,
      geo: 'US',
      maxPostsPerRun: 2,
      filterMode: 'tech_only',
      now: new Date('2026-12-22T11:00:00.000Z'),
      rssXmlOverride: makeSampleRssXml(true),
      fetchImpl: mockHdCdnImageFetch,
    });

    assert.equal(second.run.status, 'success');
    assert.equal(second.run.publishedCount, 0);
    assert.equal(second.run.updatedCount, 3);
    assert.equal(second.publishedPostIds.length, 0);

    const tagStatAfter = await db
      .prepare('SELECT posts_count, heat_score FROM topic_stats WHERE tag = ?')
      .bind(primaryTag)
      .first<{ posts_count: number; heat_score: number }>();
    assert.deepEqual(tagStatAfter, tagStatBefore);
  });

  it('4. Handles external RSS failure and paused cron state gracefully', async () => {
    const failed = await runTrendsSync(db, {
      triggerSource: 'manual',
      force: true,
      geo: 'US',
      fetchImpl: async () => new Response('Too Many Requests', { status: 429 }),
    });
    assert.equal(failed.run.status, 'failed');
    assert.ok(failed.run.errorMessage.includes('429'));

    await updateTrendConfig(db, { enabled: false });
    const skipped = await runTrendsSync(db, {
      triggerSource: 'cron',
      rssXmlOverride: makeSampleRssXml(false),
    });
    assert.equal(skipped.run.status, 'skipped');
    assert.equal(skipped.run.publishedCount, 0);
    await updateTrendConfig(db, { enabled: true });
  });

  it('5. GET /api/discover/topics excludes old lifestyle tags and returns trend/developer topics', async () => {
    const res = await app.fetch(
      new Request('http://127.0.0.1/api/discover/topics?limit=12'),
      { DB: db } as never,
    );
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      topics: Array<{ tag: string; postsCount: number; heatScore: number }>;
    };
    assert.equal(body.topics.length, 12);
    const returnedTags = body.topics.map((t) => t.tag);
    for (const oldTag of OLD_LIFESTYLE_TAGS) {
      assert.ok(
        !returnedTags.includes(oldTag),
        `Old lifestyle fallback tag "${oldTag}" must not be returned`,
      );
    }
    assert.ok(
      returnedTags.some((tag) => CANONICAL_PILLAR_TOPICS.includes(tag)),
      'Expected canonical pillar topics in discover topics response',
    );
  });

  it('6. wrangler.toml declares crons, src/index.ts exports scheduled+fetch, and admin trends APIs work', async () => {
    const wranglerToml = fs.readFileSync(
      path.resolve(process.cwd(), 'wrangler.toml'),
      'utf8',
    );
    assert.match(wranglerToml, /\[triggers\]/);
    assert.match(wranglerToml, /crons\s*=\s*\[/);

    const indexTs = fs.readFileSync(
      path.resolve(process.cwd(), 'src/index.ts'),
      'utf8',
    );
    assert.match(indexTs, /scheduled\s*\(/);
    assert.match(indexTs, /dispatchScheduledCron\(/);

    const scheduledCronTs = fs.readFileSync(
      path.resolve(process.cwd(), 'src/lib/scheduled-cron.ts'),
      'utf8',
    );
    assert.match(scheduledCronTs, /ctx\.waitUntil\(/);
    assert.match(scheduledCronTs, /runTrendsSync/);

    // Admin trends config update & status endpoints
    const putRes = await app.fetch(
      new Request('http://127.0.0.1/api/admin/trends/config', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          cookie: adminCookie,
        },
        body: JSON.stringify({
          enabled: true,
          geo: 'JP',
          maxPostsPerRun: 4,
          filterMode: 'balanced',
        }),
      }),
      { DB: db } as never,
    );
    assert.equal(putRes.status, 200);
    const putJson = (await putRes.json()) as {
      ok: boolean;
      config: { geo: string; maxPostsPerRun: number; filterMode: string };
    };
    assert.equal(putJson.ok, true);
    assert.equal(putJson.config.geo, 'JP');
    assert.equal(putJson.config.maxPostsPerRun, 4);
    assert.equal(putJson.config.filterMode, 'balanced');

    // Admin manual sync endpoint (POST /api/admin/trends/sync) remains operational
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(makeSampleRssXml(false), {
        status: 200,
        headers: { 'content-type': 'application/rss+xml; charset=utf-8' },
      })) as typeof fetch;
    try {
      const syncRes = await app.fetch(
        new Request('http://127.0.0.1/api/admin/trends/sync', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            cookie: adminCookie,
          },
          body: JSON.stringify({
            geo: 'US',
            maxPostsPerRun: 1,
            filterMode: 'tech_only',
          }),
        }),
        { DB: db } as never,
      );
      assert.equal(syncRes.status, 200);
      const syncJson = (await syncRes.json()) as {
        ok: boolean;
        run: { status: string; triggerSource: string; publishedCount: number };
        publishedPostIds: string[];
      };
      assert.equal(syncJson.ok, true);
      assert.equal(syncJson.run.status, 'success');
      assert.equal(syncJson.run.triggerSource, 'manual');
      assert.equal(syncJson.run.publishedCount, 0);
      assert.equal(syncJson.publishedPostIds.length, 0);
      createdPostIds.push(...syncJson.publishedPostIds);
    } finally {
      globalThis.fetch = originalFetch;
    }

    const statusRes = await app.fetch(
      new Request('http://127.0.0.1/api/admin/trends/status', {
        headers: { cookie: adminCookie },
      }),
      { DB: db } as never,
    );
    assert.equal(statusRes.status, 200);
    const statusJson = (await statusRes.json()) as {
      config: { geo: string };
      recentRuns: unknown[];
      recentTopics: unknown[];
      stats: { totalRuns: number; totalPublished: number };
      pipelineHealth: {
        totalPublishedPosts: number;
        latestPublishedAt: string | null;
        isStaleOver6h: boolean;
        missingCoverCount: number;
        missingLanguageCount: number;
      };
    };
    assert.equal(statusJson.config.geo, 'JP');
    assert.ok(statusJson.recentRuns.length >= 3);
    assert.ok(statusJson.recentTopics.length >= 3);
    assert.ok(statusJson.stats.totalPublished >= 2);
    assert.equal(
      typeof statusJson.pipelineHealth.totalPublishedPosts,
      'number',
    );
    assert.equal(typeof statusJson.pipelineHealth.isStaleOver6h, 'boolean');
    assert.equal(typeof statusJson.pipelineHealth.missingCoverCount, 'number');
    assert.equal(
      typeof statusJson.pipelineHealth.missingLanguageCount,
      'number',
    );
  });

  it('7. Extracts <ht:picture> with <ht:news_item_picture> fallback and blocks non-HTTPS or overlong URLs', () => {
    const overlongImageUrl = `https://encrypted-tbn0.gstatic.com/images?q=${'a'.repeat(MAX_TREND_IMAGE_URL_LENGTH)}`;
    const overlongNewsUrl = `https://example.com/news?id=${'b'.repeat(MAX_TREND_NEWS_URL_LENGTH)}`;
    const rss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:ht="https://trends.google.com/trending/rss">
  <channel>
    <item>
      <title>Cloudflare Workers AI</title>
      <ht:approx_traffic>50,000+</ht:approx_traffic>
      <ht:picture>https://encrypted-tbn0.gstatic.com/images?q=tbn:item-pic&amp;s=1</ht:picture>
      <ht:news_item>
        <ht:news_item_title>Workers AI launches edge inference</ht:news_item_title>
        <ht:news_item_url>https://example.com/workers-ai?ref=trends&amp;utm=1</ht:news_item_url>
        <ht:news_item_picture>https://encrypted-tbn1.gstatic.com/images?q=tbn:news-pic-1</ht:news_item_picture>
        <ht:news_item_source>Cloudflare Blog</ht:news_item_source>
      </ht:news_item>
    </item>
    <item>
      <title>Docker Kubernetes Security</title>
      <ht:approx_traffic>30,000+</ht:approx_traffic>
      <ht:news_item>
        <ht:news_item_title>HTTP picture should be ignored</ht:news_item_title>
        <ht:news_item_url>http://insecure.example.com/docker</ht:news_item_url>
        <ht:news_item_picture>http://insecure.example.com/pic.jpg</ht:news_item_picture>
        <ht:news_item_source>Insecure News</ht:news_item_source>
      </ht:news_item>
      <ht:news_item>
        <ht:news_item_title>Fallback HTTPS news picture</ht:news_item_title>
        <ht:news_item_url>https://example.com/docker-k8s</ht:news_item_url>
        <ht:news_item_picture>https://encrypted-tbn2.gstatic.com/images?q=tbn:news-pic-2</ht:news_item_picture>
        <ht:news_item_source>CNCF</ht:news_item_source>
      </ht:news_item>
    </item>
    <item>
      <title>Rust Compiler Safety</title>
      <ht:approx_traffic>25,000+</ht:approx_traffic>
      <ht:picture>javascript:alert(1)</ht:picture>
      <ht:news_item>
        <ht:news_item_title>Dangerous data URI and javascript link</ht:news_item_title>
        <ht:news_item_url>javascript:void(0)</ht:news_item_url>
        <ht:news_item_picture>data:image/png;base64,iVBORw0KGgo=</ht:news_item_picture>
        <ht:news_item_source>BadSource</ht:news_item_source>
      </ht:news_item>
      <ht:news_item>
        <ht:news_item_title>Overlong URLs should be rejected</ht:news_item_title>
        <ht:news_item_url>${overlongNewsUrl}</ht:news_item_url>
        <ht:news_item_picture>${overlongImageUrl}</ht:news_item_picture>
        <ht:news_item_source>LongSource</ht:news_item_source>
      </ht:news_item>
    </item>
  </channel>
</rss>`;

    const parsed = parseGoogleTrendsRss(rss);
    assert.equal(parsed.length, 3);

    // Item 1: prefers <ht:picture> over <ht:news_item_picture> and decodes XML entities
    assert.equal(
      parsed[0].picture,
      'https://encrypted-tbn0.gstatic.com/images?q=tbn:item-pic&s=1',
    );
    assert.equal(
      parsed[0].newsItems[0].picture,
      'https://encrypted-tbn1.gstatic.com/images?q=tbn:news-pic-1',
    );
    assert.equal(
      parsed[0].newsItems[0].url,
      'https://example.com/workers-ai?ref=trends&utm=1',
    );
    assert.equal(
      resolveTrendImageUrl(parsed[0]),
      'https://encrypted-tbn0.gstatic.com/images?q=tbn:item-pic&s=1',
    );

    // Item 2: no <ht:picture>, first news picture is http:, falls back to second HTTPS news picture
    assert.equal(parsed[1].picture, '');
    assert.equal(parsed[1].newsItems[0].url, '');
    assert.equal(parsed[1].newsItems[0].picture, '');
    assert.equal(
      parsed[1].newsItems[1].picture,
      'https://encrypted-tbn2.gstatic.com/images?q=tbn:news-pic-2',
    );
    assert.equal(
      resolveTrendImageUrl(parsed[1]),
      'https://encrypted-tbn2.gstatic.com/images?q=tbn:news-pic-2',
    );

    // Item 3: javascript:, data:, and overlong URLs are all stripped
    assert.equal(parsed[2].picture, '');
    assert.equal(parsed[2].newsItems[0].url, '');
    assert.equal(parsed[2].newsItems[0].picture, '');
    assert.equal(parsed[2].newsItems[1].url, '');
    assert.equal(parsed[2].newsItems[1].picture, '');
    assert.equal(resolveTrendImageUrl(parsed[2]), '');

    // Direct sanitizeHttpsUrl edge cases
    assert.equal(sanitizeHttpsUrl('http://example.com/a.png', 1024), '');
    assert.equal(sanitizeHttpsUrl('javascript:alert(1)', 1024), '');
    assert.equal(sanitizeHttpsUrl('data:image/png;base64,abc', 1024), '');
    assert.equal(sanitizeHttpsUrl('not-a-valid-url', 1024), '');
    assert.equal(
      sanitizeHttpsUrl('https://example.com/has space.png', 1024),
      '',
    );
    assert.equal(
      sanitizeHttpsUrl('https://example.com/ok.png', 1024),
      'https://example.com/ok.png',
    );
  });

  it('8. buildTrendPostDraft outputs editorial sections, canonical tags, <=80-char headline, filters low-res fallback cover, and preserves trailing hashtags when truncating', () => {
    const validDraft = buildTrendPostDraft(
      {
        title: 'TypeScript Compiler',
        approxTraffic: '80,000+',
        approxTrafficNum: 80_000,
        pubDate: 'Tue, 22 Dec 2026 08:00:00 GMT',
        link: 'https://trends.google.com/trending/rss?geo=US',
        description: '',
        picture: '',
        newsItems: [
          {
            title: 'TypeScript speeds up builds',
            url: 'https://example.com/ts-fast',
            source: 'DevBlog',
            snippet: '',
            picture: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ts-fast',
          },
          {
            title: 'Insecure reference should omit URL',
            url: 'http://insecure.example.com/ts',
            source: 'OtherBlog',
            snippet: '',
            picture: '',
          },
        ],
        normalizedSlug: 'typescript-compiler',
        normalizedTag: 'TypeScriptCompiler',
        relevanceScore: 50,
        matchedKeywords: ['typescript'],
        categoryTag: '软件工程',
      },
      'US',
    );

    assert.equal(
      validDraft.imageUrl,
      '',
      'Fallback path must filter low-res encrypted-tbn thumbnail',
    );
    assert.ok(validDraft.content.includes('深度观察：'));
    assert.ok(validDraft.content.includes('讨论引导：'));
    assert.ok(validDraft.content.includes('参考出处：'));
    assert.ok(
      validDraft.content.includes(
        '- TypeScript speeds up builds（DevBlog） https://example.com/ts-fast',
      ),
    );
    assert.ok(
      validDraft.content.includes(
        '- Insecure reference should omit URL（OtherBlog）',
      ),
    );
    assert.ok(!validDraft.content.includes('http://insecure.example.com/ts'));
    assert.deepEqual(validDraft.tags, ['软件工程']);

    // High-res fallback cover is preserved when imageUrlOverride is omitted
    const hdFallbackDraft = buildTrendPostDraft(
      {
        title: 'NVIDIA Blackwell Ultra',
        approxTraffic: '150,000+',
        approxTrafficNum: 150_000,
        pubDate: 'Tue, 22 Dec 2026 08:00:00 GMT',
        link: 'https://trends.google.com/trending/rss?geo=US',
        description: '',
        picture: 'https://cdn.example.com/images/blackwell-hero.jpg?w=1600',
        newsItems: [],
        normalizedSlug: 'nvidia-blackwell-ultra',
        normalizedTag: 'NVIDIABlackwellUltra',
        relevanceScore: 70,
        matchedKeywords: ['nvidia'],
        categoryTag: '半导体',
      },
      'US',
    );
    assert.equal(
      hdFallbackDraft.imageUrl,
      'https://cdn.example.com/images/blackwell-hero.jpg?w=1600',
    );
    assert.deepEqual(hdFallbackDraft.tags, ['半导体', '英伟达']);

    // Extremely long title & body content (> 4900 chars) must clamp headline <= 80 chars and preserve trailing canonical hashtags
    const overlongTitle =
      'Cloudflare Workers Edge Runtime Global Distributed Architecture Benchmark Analysis Report 2026 Edition';
    const longNewsTitle = '极长技术报道标题'.repeat(220);
    const longUrl = `https://example.com/article/${'x'.repeat(420)}`;
    const truncatedDraft = buildTrendPostDraft(
      {
        title: overlongTitle,
        approxTraffic: '100,000+',
        approxTrafficNum: 100_000,
        pubDate: 'Tue, 22 Dec 2026 08:00:00 GMT',
        link: 'https://trends.google.com/trending/rss?geo=US',
        description: '',
        picture: 'https://cdn.example.com/thumb/cf-edge.jpg',
        newsItems: [
          {
            title: longNewsTitle,
            url: longUrl,
            source: 'SourceA',
            snippet: '',
            picture: '',
          },
          {
            title: longNewsTitle,
            url: `${longUrl}2`,
            source: 'SourceB',
            snippet: '',
            picture: '',
          },
          {
            title: longNewsTitle,
            url: `${longUrl}3`,
            source: 'SourceC',
            snippet: '',
            picture: '',
          },
        ],
        normalizedSlug: 'cloudflare-workers-edge',
        normalizedTag: 'CloudflareWorkersEdg',
        relevanceScore: 60,
        matchedKeywords: ['cloudflare'],
        categoryTag: '云计算',
      },
      'US',
    );

    assert.ok(
      truncatedDraft.content.length <= 4900,
      `Expected truncated content <= 4900 chars, got ${truncatedDraft.content.length}`,
    );
    const firstLine = truncatedDraft.content.split('\n')[0] ?? '';
    assert.ok(
      firstLine.startsWith('【热点观察】'),
      'First line must keep 【热点观察】 prefix',
    );
    assert.ok(
      firstLine.length <= MAX_TREND_HEADLINE_LENGTH,
      `First line must be <= ${MAX_TREND_HEADLINE_LENGTH} chars, got ${firstLine.length}`,
    );
    const lastLine = truncatedDraft.content.split('\n').at(-1) ?? '';
    assert.ok(
      !lastLine.includes('#热点观察'),
      'Must not emit legacy #热点观察',
    );
    assert.ok(
      !lastLine.includes('#CloudflareWorkersEdg'),
      'Must not emit free-form normalizedTag in post hashtags',
    );
    assert.ok(
      lastLine.includes('#云计算'),
      'Must preserve canonical category tag',
    );
    assert.equal(
      truncatedDraft.imageUrl,
      '',
      'Fallback path must reject low-quality /thumb/ cover URL',
    );
  });

  it('9. runTrendsSync persists posts.image_url on publish and backfills empty images without overwriting existing ones', async () => {
    await db.batch([
      db.prepare('DELETE FROM trend_topics'),
      db.prepare('DELETE FROM trend_runs'),
    ]);

    const initialRss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:ht="https://trends.google.com/trending/rss">
  <channel>
    <item>
      <title>TypeScript 6 Compiler</title>
      <ht:approx_traffic>120,000+</ht:approx_traffic>
      <ht:picture>https://cdn.example.com/images/ts6-main.jpg</ht:picture>
      <ht:news_item>
        <ht:news_item_title>TypeScript 6 preview released</ht:news_item_title>
        <ht:news_item_url>https://example.com/ts6-preview</ht:news_item_url>
        <ht:news_item_source>InfoQ</ht:news_item_source>
      </ht:news_item>
    </item>
    <item>
      <title>Kubernetes Edge Gateway</title>
      <ht:approx_traffic>90,000+</ht:approx_traffic>
      <ht:news_item>
        <ht:news_item_title>Kubernetes gateway API reaches GA</ht:news_item_title>
        <ht:news_item_url>https://example.com/k8s-gateway</ht:news_item_url>
        <ht:news_item_source>CNCF</ht:news_item_source>
      </ht:news_item>
    </item>
  </channel>
</rss>`;

    const baseNow = new Date('2026-12-22T12:00:00.000Z');
    const first = await runTrendsSync(db, {
      triggerSource: 'manual',
      force: true,
      publishPosts: true,
      geo: 'US',
      maxPostsPerRun: 3,
      filterMode: 'tech_only',
      now: baseNow,
      rssXmlOverride: initialRss,
      fetchImpl: mockHdCdnImageFetch,
    });

    assert.equal(first.run.status, 'success');
    // Only TypeScript 6 Compiler has an approved HD cover; coverless Kubernetes Edge Gateway downgrades to observed
    assert.equal(first.run.publishedCount, 1);
    createdPostIds.push(...first.publishedPostIds);

    const tsTopic = await db
      .prepare(
        `SELECT id, post_id FROM trend_topics WHERE normalized_slug = 'typescript-6-compiler' LIMIT 1`,
      )
      .first<{ id: string; post_id: string | null }>();
    const k8sTopic = await db
      .prepare(
        `SELECT id, status, post_id FROM trend_topics WHERE normalized_slug = 'kubernetes-edge-gateway' LIMIT 1`,
      )
      .first<{ id: string; status: string; post_id: string | null }>();

    assert.ok(tsTopic?.post_id);
    assert.equal(k8sTopic?.status, 'observed');
    assert.equal(k8sTopic?.post_id, null);

    const tsPost1 = await db
      .prepare('SELECT content, image_url FROM posts WHERE id = ?')
      .bind(tsTopic.post_id)
      .first<{ content: string; image_url: string }>();

    assert.equal(
      tsPost1?.image_url,
      'https://cdn.example.com/images/ts6-main.jpg',
    );
    assert.ok(tsPost1?.content.includes('https://example.com/ts6-preview'));

    // Second run: TS loses its picture (must NOT clear existing image_url)
    const secondRss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:ht="https://trends.google.com/trending/rss">
  <channel>
    <item>
      <title>TypeScript 6 Compiler</title>
      <ht:approx_traffic>200,000+</ht:approx_traffic>
      <ht:news_item>
        <ht:news_item_title>TypeScript 6 preview released</ht:news_item_title>
        <ht:news_item_url>https://example.com/ts6-preview</ht:news_item_url>
        <ht:news_item_source>InfoQ</ht:news_item_source>
      </ht:news_item>
    </item>
    <item>
      <title>Kubernetes Edge Gateway</title>
      <ht:approx_traffic>150,000+</ht:approx_traffic>
      <ht:news_item>
        <ht:news_item_title>Kubernetes gateway API reaches GA</ht:news_item_title>
        <ht:news_item_url>https://example.com/k8s-gateway</ht:news_item_url>
        <ht:news_item_picture>https://cdn.example.com/images/k8s-backfill.jpg</ht:news_item_picture>
        <ht:news_item_source>CNCF</ht:news_item_source>
      </ht:news_item>
    </item>
  </channel>
</rss>`;

    const second = await runTrendsSync(db, {
      triggerSource: 'manual',
      force: true,
      publishPosts: true,
      geo: 'US',
      maxPostsPerRun: 3,
      filterMode: 'tech_only',
      now: new Date('2026-12-22T13:00:00.000Z'),
      rssXmlOverride: secondRss,
      fetchImpl: mockHdCdnImageFetch,
    });

    assert.equal(second.run.status, 'success');
    assert.equal(second.run.publishedCount, 0);
    assert.equal(second.run.updatedCount, 2);

    const tsPost2 = await db
      .prepare('SELECT image_url FROM posts WHERE id = ?')
      .bind(tsTopic.post_id)
      .first<{ image_url: string }>();

    assert.equal(
      tsPost2?.image_url,
      'https://cdn.example.com/images/ts6-main.jpg',
      'Existing image_url must not be cleared when upstream RSS loses picture',
    );

    // Third run: TS has a different picture -> must NOT overwrite already populated HD image_url
    const thirdRss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:ht="https://trends.google.com/trending/rss">
  <channel>
    <item>
      <title>TypeScript 6 Compiler</title>
      <ht:approx_traffic>220,000+</ht:approx_traffic>
      <ht:picture>https://cdn.example.com/images/ts6-new-pic.jpg</ht:picture>
      <ht:news_item>
        <ht:news_item_title>TypeScript 6 preview released</ht:news_item_title>
        <ht:news_item_url>https://example.com/ts6-preview</ht:news_item_url>
        <ht:news_item_source>InfoQ</ht:news_item_source>
      </ht:news_item>
    </item>
  </channel>
</rss>`;

    const third = await runTrendsSync(db, {
      triggerSource: 'manual',
      force: true,
      publishPosts: true,
      geo: 'US',
      maxPostsPerRun: 3,
      filterMode: 'tech_only',
      now: new Date('2026-12-22T14:00:00.000Z'),
      rssXmlOverride: thirdRss,
      fetchImpl: mockHdCdnImageFetch,
    });
    assert.equal(third.run.status, 'success');
    assert.equal(third.run.publishedCount, 0);
    assert.equal(third.run.updatedCount, 1);

    const tsPost3 = await db
      .prepare('SELECT image_url FROM posts WHERE id = ?')
      .bind(tsTopic.post_id)
      .first<{ image_url: string }>();
    assert.equal(
      tsPost3?.image_url,
      'https://cdn.example.com/images/ts6-main.jpg',
      'Non-empty HD image_url must not be overwritten by subsequent updates',
    );

    // Verify existingByKey backfill branch (last_seen_at older than windowCutoffIso, same trend_key bucket)
    await db.batch([
      db
        .prepare("UPDATE posts SET image_url = '' WHERE id = ?")
        .bind(tsTopic.post_id),
      db
        .prepare(
          "UPDATE trend_topics SET last_seen_at = '2020-01-01T00:00:00.000Z' WHERE id = ?",
        )
        .bind(tsTopic.id),
    ]);

    const fourth = await runTrendsSync(db, {
      triggerSource: 'manual',
      force: true,
      publishPosts: true,
      geo: 'US',
      maxPostsPerRun: 3,
      filterMode: 'tech_only',
      now: new Date('2026-12-22T14:30:00.000Z'),
      rssXmlOverride: thirdRss,
      fetchImpl: mockHdCdnImageFetch,
    });
    assert.equal(fourth.run.status, 'success');
    assert.equal(fourth.run.publishedCount, 0);
    assert.equal(fourth.run.updatedCount, 1);

    const tsPost4 = await db
      .prepare('SELECT image_url FROM posts WHERE id = ?')
      .bind(tsTopic.post_id)
      .first<{ image_url: string }>();
    assert.equal(
      tsPost4?.image_url,
      'https://cdn.example.com/images/ts6-new-pic.jpg',
      'existingByKey idempotent update must backfill empty image_url',
    );
  });

  it('10. Extracts og:image & twitter:image with attribute order, entity decoding, relative paths, and encrypted-tbn filtering', () => {
    const baseUrl = 'https://news.example.com/tech/2026/article.html';

    // Standard og:image with HTML entities (&amp;)
    const ogHtml = `<!doctype html><html><head>
      <meta property="og:image" content="https://cdn.example.com/cover.jpg?w=1920&amp;h=1080&amp;q=85" />
      <meta name="twitter:image" content="https://cdn.example.com/twitter.jpg" />
    </head><body></body></html>`;
    assert.equal(
      extractCoverImageFromHtml(ogHtml, baseUrl),
      'https://cdn.example.com/cover.jpg?w=1920&h=1080&q=85',
    );

    // Reversed attribute order (content before property) & single quotes
    const reversedHtml = `<html><head>
      <meta content='https://cdn.example.com/reversed-og.png' property='og:image'>
    </head></html>`;
    assert.equal(
      extractCoverImageFromHtml(reversedHtml, baseUrl),
      'https://cdn.example.com/reversed-og.png',
    );

    // twitter:image fallback with relative path when og:image is absent
    const relativeTwitterHtml = `<html><head>
      <meta content="/assets/images/hero-hd.webp" name="twitter:image" />
    </head></html>`;
    assert.equal(
      extractCoverImageFromHtml(relativeTwitterHtml, baseUrl),
      'https://news.example.com/assets/images/hero-hd.webp',
    );

    // Protocol-relative URL resolved against HTTPS base
    const protoRelativeHtml = `<html><head>
      <meta property="og:image" content="//images.example.org/banner.jpg" />
    </head></html>`;
    assert.equal(
      extractCoverImageFromHtml(protoRelativeHtml, baseUrl),
      'https://images.example.org/banner.jpg',
    );

    // Rejects encrypted-tbn og:image and falls through to valid twitter:image
    const lowResOgHtml = `<html><head>
      <meta property="og:image" content="https://encrypted-tbn0.gstatic.com/images?q=tbn:lowres" />
      <meta name="twitter:image" content="https://cdn.example.com/hd-twitter.jpg" />
    </head></html>`;
    assert.equal(
      extractCoverImageFromHtml(lowResOgHtml, baseUrl),
      'https://cdn.example.com/hd-twitter.jpg',
    );

    // Rejects non-HTTPS og:image and SSRF internal og:image
    const insecureAndInternalHtml = `<html><head>
      <meta property="og:image" content="http://cdn.example.com/insecure.jpg" />
      <meta name="twitter:image" content="https://127.0.0.1/secret.jpg" />
    </head></html>`;
    assert.equal(
      extractCoverImageFromHtml(insecureAndInternalHtml, baseUrl),
      '',
    );

    assert.equal(
      isLowResTrendThumbnailUrl(
        'https://encrypted-tbn1.gstatic.com/images?q=tbn:abc',
      ),
      true,
    );
    assert.equal(isLowResTrendThumbnailUrl('not-a-valid-url'), true);
    assert.equal(
      isLowResTrendThumbnailUrl('http://cdn.example.com/hero.jpg'),
      true,
    );
    assert.equal(
      isLowResTrendThumbnailUrl('https://thumb.example.com/hero.jpg'),
      true,
    );
    assert.equal(
      isLowResTrendThumbnailUrl('https://favicon.example.com/icon.png'),
      true,
    );
    assert.equal(
      isLowResTrendThumbnailUrl('https://cdn.example.com/images/thumb_01.jpg'),
      true,
    );
    assert.equal(
      isLowResTrendThumbnailUrl('https://cdn.example.com/thumbnail/card.webp'),
      true,
    );
    assert.equal(
      isLowResTrendThumbnailUrl('https://cdn.example.com/thumbs/a.png'),
      true,
    );
    assert.equal(
      isLowResTrendThumbnailUrl('https://cdn.example.com/brand-logo.png'),
      true,
    );
    assert.equal(
      isLowResTrendThumbnailUrl('https://cdn.example.com/favicon.ico'),
      true,
    );
    assert.equal(
      isLowResTrendThumbnailUrl('https://cdn.example.com/hero.jpg?w=800'),
      true,
    );
    assert.equal(
      isLowResTrendThumbnailUrl(
        'https://cdn.example.com/hero.jpg?width=1199px',
      ),
      true,
    );
    assert.equal(
      isLowResTrendThumbnailUrl(
        'https://cdn.example.com/hero.jpg?resize=640,360',
      ),
      true,
    );
    assert.equal(
      isLowResTrendThumbnailUrl('https://cdn.example.com/hero.jpg?w=1200'),
      false,
    );
    assert.equal(
      isLowResTrendThumbnailUrl(
        'https://cdn.example.com/hero.jpg?resize=1600x900',
      ),
      false,
    );
    assert.equal(
      isLowResTrendThumbnailUrl('https://cdn.example.com/hero.jpg'),
      false,
    );
  });

  it('11. Enforces SSRF protection, HTTPS-only, timeout, error isolation, and HTML byte-size cap in fetchArticleCoverImage', async () => {
    // Direct SSRF host & URL validation checks
    const blockedUrls = [
      'http://news.example.com/article',
      'https://localhost/article',
      'https://sub.localhost/article',
      'https://myprinter.local/article',
      'https://metadata.google.internal/computeMetadata/v1/',
      'https://intranet/article',
      'https://127.0.0.1/article',
      'https://10.0.0.5/article',
      'https://172.16.0.1/article',
      'https://192.168.1.1/article',
      'https://169.254.169.254/latest/meta-data/',
      'https://100.64.0.1/article',
      'https://[::1]/article',
      'https://[fc00::1]/article',
      'https://[fe80::1]/article',
      'https://[::ffff:127.0.0.1]/article',
      'https://news.example.com:8443/article',
      'https://user:pass@news.example.com/article',
    ];
    for (const badUrl of blockedUrls) {
      assert.equal(
        sanitizePublicHttpsUrl(badUrl, MAX_TREND_IMAGE_URL_LENGTH),
        '',
        `Expected SSRF/insecure URL to be blocked: ${badUrl}`,
      );
    }
    assert.equal(isBlockedSsrfHost('127.0.0.1'), true);
    assert.equal(isBlockedSsrfHost('news.example.com'), false);
    assert.equal(
      sanitizePublicHttpsUrl(
        'https://news.example.com/ok',
        MAX_TREND_IMAGE_URL_LENGTH,
      ),
      'https://news.example.com/ok',
    );

    // SSRF URL must never invoke fetch
    let fetchCalled = false;
    const guardFetch: typeof fetch = async () => {
      fetchCalled = true;
      return new Response('<html></html>', { status: 200 });
    };
    assert.equal(
      await fetchArticleCoverImage('https://169.254.169.254/latest', {
        fetchImpl: guardFetch,
      }),
      '',
    );
    assert.equal(fetchCalled, false, 'Blocked SSRF URL must not call fetch');

    // Redirect to private IP must be blocked
    let hopCount = 0;
    const redirectToPrivateFetch = withDohMock(async () => {
      hopCount += 1;
      return new Response(null, {
        status: 302,
        headers: { location: 'https://127.0.0.1/internal' },
      });
    });
    assert.equal(
      await fetchArticleCoverImage('https://news.example.com/redirect-ssrf', {
        fetchImpl: redirectToPrivateFetch,
      }),
      '',
    );
    assert.equal(
      hopCount,
      1,
      'Must stop before following redirect to private IP',
    );

    // Redirect downgrade to HTTP must be blocked (httpsOnly: true)
    let downgradedHttpFetched = false;
    const downgradeFetch = withDohMock(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === 'https://news.example.com/downgrade') {
        return new Response(null, {
          status: 302,
          headers: { location: 'http://news.example.com/plain' },
        });
      }
      downgradedHttpFetched = true;
      return new Response(
        '<html><head><meta property="og:image" content="https://cdn.example.com/plain.jpg"></head></html>',
        { status: 200, headers: { 'content-type': 'text/html' } },
      );
    });
    assert.equal(
      await fetchArticleCoverImage('https://news.example.com/downgrade', {
        fetchImpl: downgradeFetch,
      }),
      '',
    );
    assert.equal(
      downgradedHttpFetched,
      false,
      'Must reject redirect downgrade to http://',
    );

    // DNS rebinding to private IP and CNAME to internal host must be blocked before fetching article
    let rebindArticleFetched = false;
    let cnameArticleFetched = false;
    const dohSsrfFetch = withDohMock(
      async (input) => {
        const url = typeof input === 'string' ? input : input.toString();
        if (url.includes('rebind.example.com')) rebindArticleFetched = true;
        if (url.includes('cname-ssrf.example.com')) cnameArticleFetched = true;
        return new Response(
          '<html><head><meta property="og:image" content="https://cdn.example.com/should-not-leak.jpg"></head></html>',
          { status: 200, headers: { 'content-type': 'text/html' } },
        );
      },
      {
        'rebind.example.com': {
          A: [{ type: 1, data: '10.0.0.5' }],
        },
        'cname-ssrf.example.com': {
          A: [
            { type: 5, data: 'metadata.google.internal' },
            { type: 1, data: '93.184.216.34' },
          ],
        },
      },
    );
    assert.equal(
      await fetchArticleCoverImage('https://rebind.example.com/article', {
        fetchImpl: dohSsrfFetch,
      }),
      '',
    );
    assert.equal(rebindArticleFetched, false);
    assert.equal(
      await fetchArticleCoverImage('https://cname-ssrf.example.com/article', {
        fetchImpl: dohSsrfFetch,
      }),
      '',
    );
    assert.equal(cnameArticleFetched, false);

    // Redirect to valid public HTTPS URL should succeed
    const validRedirectFetch = withDohMock(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === 'https://news.example.com/old') {
        return new Response(null, {
          status: 301,
          headers: { location: '/new-article' },
        });
      }
      return new Response(
        '<html><head><meta property="og:image" content="/covers/hd.jpg"></head></html>',
        {
          status: 200,
          headers: { 'content-type': 'text/html; charset=utf-8' },
        },
      );
    });
    assert.equal(
      await fetchArticleCoverImage('https://news.example.com/old', {
        fetchImpl: validRedirectFetch,
      }),
      'https://news.example.com/covers/hd.jpg',
    );

    // Empty Content-Type HTML response is still allowed (allowEmptyContentType: true)
    const emptyContentTypeFetch = withDohMock(
      async () =>
        new Response(
          new TextEncoder().encode(
            '<html><head><meta property="og:image" content="https://cdn.example.com/no-ct.jpg"></head></html>',
          ),
          { status: 200 },
        ),
    );
    assert.equal(
      await fetchArticleCoverImage('https://news.example.com/no-ct', {
        fetchImpl: emptyContentTypeFetch,
      }),
      'https://cdn.example.com/no-ct.jpg',
    );

    // Timeout returns empty string without throwing
    const slowFetch = withDohMock(
      async (_input, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            const err = new Error('Aborted');
            err.name = 'AbortError';
            reject(err);
          });
        }),
    );
    assert.equal(
      await fetchArticleCoverImage('https://news.example.com/slow', {
        fetchImpl: slowFetch,
        timeoutMs: 60,
      }),
      '',
    );

    // Network exception returns empty string without throwing
    const errorFetch = withDohMock(async () => {
      throw new Error('ECONNRESET');
    });
    assert.equal(
      await fetchArticleCoverImage('https://news.example.com/error', {
        fetchImpl: errorFetch,
      }),
      '',
    );

    // Max HTML bytes limit: meta tag placed beyond maxHtmlBytes must not be read
    const oversizedHtml = `<html><head>${' '.repeat(2048)}<meta property="og:image" content="https://cdn.example.com/too-late.jpg"></head></html>`;
    const bigFetch = withDohMock(
      async () =>
        new Response(oversizedHtml, {
          status: 200,
          headers: { 'content-type': 'text/html' },
        }),
    );
    assert.equal(
      await fetchArticleCoverImage('https://news.example.com/big', {
        fetchImpl: bigFetch,
        maxHtmlBytes: 1024,
      }),
      '',
    );
    assert.equal(
      await fetchArticleCoverImage('https://news.example.com/big', {
        fetchImpl: bigFetch,
        maxHtmlBytes: 4096,
      }),
      'https://cdn.example.com/too-late.jpg',
    );
  });

  it('12. runTrendsSync prefers HD og:image, falls back to RSS picture on failure, and idempotently upgrades encrypted-tbn without overwriting HD images', async () => {
    await db.batch([
      db.prepare('DELETE FROM trend_topics'),
      db.prepare('DELETE FROM trend_runs'),
    ]);

    const rss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:ht="https://trends.google.com/trending/rss">
  <channel>
    <item>
      <title>Cloudflare AI Gateway</title>
      <ht:approx_traffic>150,000+</ht:approx_traffic>
      <ht:picture>https://encrypted-tbn0.gstatic.com/images?q=tbn:cf-lowres</ht:picture>
      <ht:news_item>
        <ht:news_item_title>Cloudflare launches AI Gateway v2</ht:news_item_title>
        <ht:news_item_url>https://news.example.com/cf-ai-gateway</ht:news_item_url>
        <ht:news_item_source>Cloudflare Blog</ht:news_item_source>
      </ht:news_item>
    </item>
    <item>
      <title>PostgreSQL Vector Engine</title>
      <ht:approx_traffic>90,000+</ht:approx_traffic>
      <ht:picture>https://encrypted-tbn1.gstatic.com/images?q=tbn:pg-fallback</ht:picture>
      <ht:news_item>
        <ht:news_item_title>PostgreSQL vector indexing benchmark</ht:news_item_title>
        <ht:news_item_url>https://news.example.com/pg-vector</ht:news_item_url>
        <ht:news_item_source>InfoQ</ht:news_item_source>
      </ht:news_item>
    </item>
  </channel>
</rss>`;

    // Run 1: cf-ai-gateway returns HD og:image; pg-vector fails with 500 -> falls back to RSS picture
    const mockFetchRun1 = withDohMock(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === 'https://news.example.com/cf-ai-gateway') {
        return new Response(
          '<html><head><meta property="og:image" content="https://cdn.example.com/cf-ai-hd.jpg?w=1920&amp;q=90"></head></html>',
          { status: 200, headers: { 'content-type': 'text/html' } },
        );
      }
      return new Response('Internal Server Error', { status: 500 });
    });

    const run1 = await runTrendsSync(db, {
      triggerSource: 'manual',
      force: true,
      publishPosts: true,
      geo: 'US',
      maxPostsPerRun: 3,
      filterMode: 'tech_only',
      now: new Date('2026-12-22T15:00:00.000Z'),
      rssXmlOverride: rss,
      fetchImpl: mockFetchRun1,
    });

    assert.equal(run1.run.status, 'success');
    // cf-ai-gateway has HD og:image -> published; pg-vector fails with 500 & only has encrypted-tbn -> downgraded to observed
    assert.equal(run1.run.publishedCount, 1);
    createdPostIds.push(...run1.publishedPostIds);

    const cfTopic = await db
      .prepare(
        `SELECT post_id FROM trend_topics WHERE normalized_slug = 'cloudflare-ai-gateway' LIMIT 1`,
      )
      .first<{ post_id: string | null }>();
    const pgTopic = await db
      .prepare(
        `SELECT id, status, post_id FROM trend_topics WHERE normalized_slug = 'postgresql-vector-engine' LIMIT 1`,
      )
      .first<{ id: string; status: string; post_id: string | null }>();
    assert.ok(cfTopic?.post_id);
    assert.equal(pgTopic?.status, 'observed');
    assert.equal(pgTopic?.post_id, null);

    const cfPost1 = await db
      .prepare('SELECT image_url FROM posts WHERE id = ?')
      .bind(cfTopic.post_id)
      .first<{ image_url: string }>();

    assert.equal(
      cfPost1?.image_url,
      'https://cdn.example.com/cf-ai-hd.jpg?w=1920&q=90',
      'New post must prefer HD og:image over encrypted-tbn RSS thumbnail',
    );

    // Seed an existing legacy post with encrypted-tbn linked to pgTopic to test HD upgrade on Run 2
    const legacyPgPostId = crypto.randomUUID();
    await db.batch([
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, language, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, 'Legacy PG Vector Post', 'https://encrypted-tbn1.gstatic.com/images?q=tbn:pg-fallback', '[]', '["AI"]', 'zh', 0, 0, '2026-12-22T15:00:00.000Z', '2026-12-22T15:00:00.000Z')`,
        )
        .bind(legacyPgPostId, OFFICIAL_TRENDS_USER_ID),
      db
        .prepare(
          `UPDATE trend_topics SET status = 'published', post_id = ? WHERE id = ?`,
        )
        .bind(legacyPgPostId, pgTopic.id),
    ]);
    createdPostIds.push(legacyPgPostId);

    // Run 2: pg-vector now returns HD twitter:image -> upgrades encrypted-tbn cover to HD;
    // cf-ai-gateway already has HD image -> must NOT be overwritten even if upstream changes.
    let cfFetchedOnRun2 = false;
    const mockFetchRun2 = withDohMock(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === 'https://news.example.com/cf-ai-gateway') {
        cfFetchedOnRun2 = true;
        return new Response(
          '<html><head><meta property="og:image" content="https://cdn.example.com/cf-different.jpg"></head></html>',
          { status: 200, headers: { 'content-type': 'text/html' } },
        );
      }
      if (url === 'https://news.example.com/pg-vector') {
        return new Response(
          '<html><head><meta name="twitter:image" content="https://cdn.example.com/pg-vector-hd.png"></head></html>',
          { status: 200, headers: { 'content-type': 'text/html' } },
        );
      }
      return new Response('Not Found', { status: 404 });
    });

    const run2 = await runTrendsSync(db, {
      triggerSource: 'manual',
      force: true,
      publishPosts: true,
      geo: 'US',
      maxPostsPerRun: 3,
      filterMode: 'tech_only',
      now: new Date('2026-12-22T16:00:00.000Z'),
      rssXmlOverride: rss,
      fetchImpl: mockFetchRun2,
    });

    assert.equal(run2.run.status, 'success');
    assert.equal(run2.run.publishedCount, 0);
    assert.equal(run2.run.updatedCount, 2);
    assert.equal(
      cfFetchedOnRun2,
      false,
      'Post with existing HD cover should not refetch or overwrite',
    );

    const cfPost2 = await db
      .prepare('SELECT image_url, images_json FROM posts WHERE id = ?')
      .bind(cfTopic.post_id)
      .first<{ image_url: string; images_json: string }>();
    const pgPost2 = await db
      .prepare('SELECT image_url, images_json FROM posts WHERE id = ?')
      .bind(legacyPgPostId)
      .first<{ image_url: string; images_json: string }>();

    assert.equal(
      cfPost2?.image_url,
      'https://cdn.example.com/cf-ai-hd.jpg?w=1920&q=90',
      'Existing HD image must not be overwritten',
    );
    const cfImages = JSON.parse(cfPost2?.images_json || '[]') as Array<{
      url: string;
      alt: string;
    }>;
    assert.equal(cfImages.length, 1);
    assert.equal(
      cfImages[0].url,
      'https://cdn.example.com/cf-ai-hd.jpg?w=1920&q=90',
    );
    assert.ok(cfImages[0].alt.includes('相关新闻配图'));

    assert.equal(
      pgPost2?.image_url,
      'https://cdn.example.com/pg-vector-hd.png',
      'Existing encrypted-tbn image must be idempotently upgraded to HD cover',
    );
    const pgImages = JSON.parse(pgPost2?.images_json || '[]') as Array<{
      url: string;
      alt: string;
    }>;
    assert.equal(pgImages.length, 1);
    assert.equal(pgImages[0].url, 'https://cdn.example.com/pg-vector-hd.png');
    assert.ok(pgImages[0].alt.includes('相关新闻配图'));

    // Empty imageUrl must serialize to '[]' rather than an empty-url object
    assert.equal(
      buildTrendImagesJson('', { title: 'Empty Image Topic', newsItems: [] }),
      '[]',
    );

    // Direct resolveTrendCoverImage fallback test with encrypted-tbn <ht:news_item_picture>
    // Must return empty imageUrl instead of leaking low-res encrypted-tbn thumbnail
    const fallbackResult = await resolveTrendCoverImage(
      {
        picture: '',
        newsItems: [
          {
            title: 'Broken article',
            url: 'https://news.example.com/broken',
            source: 'Test',
            snippet: '',
            picture:
              'https://encrypted-tbn2.gstatic.com/images?q=tbn:news-item-fallback',
          },
        ],
      },
      {
        fetchImpl: async () => new Response('Not Found', { status: 404 }),
      },
    );
    assert.equal(fallbackResult.imageUrl, '');
    assert.equal(fallbackResult.isHdCover, false);

    // Non-low-res HTTPS RSS fallback is still accepted as HD cover once live probe verifies >= 1200px
    const hdRssFallbackResult = await resolveTrendCoverImage(
      {
        picture: 'https://cdn.example.com/rss-hd-cover-1600x900.jpg',
        newsItems: [
          {
            title: 'Broken article with HD RSS picture',
            url: 'https://news.example.com/broken-hd',
            source: 'Test',
            snippet: '',
            picture: '',
          },
        ],
      },
      {
        fetchImpl: mockHdCdnImageFetch,
      },
    );
    assert.equal(
      hdRssFallbackResult.imageUrl,
      'https://cdn.example.com/rss-hd-cover-1600x900.jpg',
    );
    assert.equal(hdRssFallbackResult.isHdCover, true);
  });

  it('13. Migration 0014 upgrades all 5 seeded 2026-12-22 trend posts to verified HTTPS HD cover images', async () => {
    const seededIds = [
      'trend_20261222_chatgpt_indie_dev',
      'trend_20261222_nvidia_jensen_letter',
      'trend_20261222_samsung_exynos_2700',
      'trend_20261222_redmi_note18_promax',
      'trend_20261222_ps_physical_games',
    ];
    const rows = await db
      .prepare(
        `SELECT id, image_url, images_json FROM posts
         WHERE id IN (?, ?, ?, ?, ?)`,
      )
      .bind(...seededIds)
      .all<{ id: string; image_url: string; images_json: string }>();

    assert.equal(rows.results?.length, 5);
    for (const row of rows.results ?? []) {
      assert.ok(
        row.image_url.startsWith('https://'),
        `${row.id} must have an https:// image_url`,
      );
      assert.equal(
        isLowResTrendThumbnailUrl(row.image_url),
        false,
        `${row.id} must no longer use encrypted-tbn thumbnail`,
      );
      const parsedImages = JSON.parse(row.images_json || '[]') as Array<{
        url: string;
        alt: string;
      }>;
      assert.equal(
        parsedImages.length,
        1,
        `${row.id} must have backfilled images_json from migration 0035`,
      );
      assert.equal(parsedImages[0].url, row.image_url);
      assert.ok(
        parsedImages[0].alt.trim().length > 0,
        `${row.id} must have non-empty Chinese alt text in images_json`,
      );
    }
  });

  it('14. fetchGoogleTrendsRss translates both TimeoutError and AbortError into Chinese timeout error message', async () => {
    let observedSignal: AbortSignal | null | undefined;
    const timeoutErrorFetch: typeof fetch = async (_input, init) => {
      observedSignal = init?.signal;
      throw new DOMException(
        'The operation was aborted due to timeout',
        'TimeoutError',
      );
    };

    await assert.rejects(
      () => fetchGoogleTrendsRss('US', timeoutErrorFetch),
      (err: unknown) => {
        assert.ok(err instanceof Error);
        assert.equal(err.message, '请求 Google Trends RSS 超时（超过 8 秒）');
        return true;
      },
    );
    assert.ok(
      observedSignal instanceof AbortSignal,
      'fetchGoogleTrendsRss must pass an AbortSignal to fetchImpl',
    );

    const abortErrorFetch: typeof fetch = async () => {
      const err = new Error('The operation was aborted');
      err.name = 'AbortError';
      throw err;
    };

    await assert.rejects(
      () => fetchGoogleTrendsRss('US', abortErrorFetch),
      (err: unknown) => {
        assert.ok(err instanceof Error);
        assert.equal(err.message, '请求 Google Trends RSS 超时（超过 8 秒）');
        return true;
      },
    );

    const networkErrorFetch: typeof fetch = async () => {
      throw new Error('ECONNRESET');
    };

    await assert.rejects(
      () => fetchGoogleTrendsRss('US', networkErrorFetch),
      (err: unknown) => {
        assert.ok(err instanceof Error);
        assert.equal(err.message, 'ECONNRESET');
        return true;
      },
    );
  });

  it('15. resolveTrendCoverImage fetches up to 3 links concurrently, preserves news order priority, and aborts lower-priority slow requests', async () => {
    const makeDelayedFetch = (
      behaviors: Record<
        string,
        { delayMs: number; coverUrl?: string; status?: number }
      >,
    ) => {
      let inflight = 0;
      let peakConcurrency = 0;
      const abortedUrls: string[] = [];

      const fetchImpl = withDohMock(async (input, init) => {
        const url = typeof input === 'string' ? input : input.toString();
        const cfg = behaviors[url] ?? { delayMs: 10, status: 404 };
        inflight += 1;
        peakConcurrency = Math.max(peakConcurrency, inflight);

        try {
          await new Promise<void>((resolve, reject) => {
            if (init?.signal?.aborted) {
              abortedUrls.push(url);
              const err = new Error('Aborted');
              err.name = 'AbortError';
              reject(err);
              return;
            }
            const timer = setTimeout(resolve, cfg.delayMs);
            init?.signal?.addEventListener(
              'abort',
              () => {
                clearTimeout(timer);
                abortedUrls.push(url);
                const err = new Error('Aborted');
                err.name = 'AbortError';
                reject(err);
              },
              { once: true },
            );
          });

          if (cfg.coverUrl) {
            return new Response(
              `<html><head><meta property="og:image" content="${cfg.coverUrl}"></head></html>`,
              { status: 200, headers: { 'content-type': 'text/html' } },
            );
          }
          return new Response('Not Found', { status: cfg.status ?? 404 });
        } finally {
          inflight -= 1;
        }
      });

      return {
        fetchImpl,
        getPeakConcurrency: () => peakConcurrency,
        abortedUrls,
      };
    };

    const threeNewsItem = {
      picture: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:fallback',
      newsItems: [
        {
          title: 'Primary',
          url: 'https://news.example.com/p0',
          source: 'A',
          snippet: '',
          picture: '',
        },
        {
          title: 'Secondary',
          url: 'https://news.example.com/p1',
          source: 'B',
          snippet: '',
          picture: '',
        },
        {
          title: 'Tertiary',
          url: 'https://news.example.com/p2',
          source: 'C',
          snippet: '',
          picture: '',
        },
      ],
    };

    // Case A: First link succeeds quickly -> aborts slow lower-priority links #1 and #2 immediately
    const caseA = makeDelayedFetch({
      'https://news.example.com/p0': {
        delayMs: 30,
        coverUrl: 'https://cdn.example.com/p0-hd.jpg',
      },
      'https://news.example.com/p1': {
        delayMs: 1200,
        coverUrl: 'https://cdn.example.com/p1-hd.jpg',
      },
      'https://news.example.com/p2': {
        delayMs: 1200,
        coverUrl: 'https://cdn.example.com/p2-hd.jpg',
      },
    });
    const tA0 = performance.now();
    const resA = await resolveTrendCoverImage(threeNewsItem, {
      fetchImpl: caseA.fetchImpl,
    });
    const elapsedA = performance.now() - tA0;
    assert.equal(resA.imageUrl, 'https://cdn.example.com/p0-hd.jpg');
    assert.equal(resA.isHdCover, true);
    assert.equal(
      caseA.getPeakConcurrency(),
      3,
      'Must launch up to 3 news links concurrently',
    );
    assert.ok(
      elapsedA < 400,
      `Expected early return on first link hit, took ${Math.round(elapsedA)}ms`,
    );
    assert.ok(
      caseA.abortedUrls.includes('https://news.example.com/p1'),
      'Slow link #1 must be aborted once link #0 succeeds',
    );
    assert.ok(
      caseA.abortedUrls.includes('https://news.example.com/p2'),
      'Slow link #2 must be aborted once link #0 succeeds',
    );

    // Case B: Link #1 finishes faster (30ms) than link #0 (120ms), both return HD covers ->
    // Link #0 must still win (strict priority order), while link #2 is aborted immediately at 30ms.
    const caseB = makeDelayedFetch({
      'https://news.example.com/p0': {
        delayMs: 120,
        coverUrl: 'https://cdn.example.com/p0-priority.jpg',
      },
      'https://news.example.com/p1': {
        delayMs: 30,
        coverUrl: 'https://cdn.example.com/p1-faster.jpg',
      },
      'https://news.example.com/p2': {
        delayMs: 1200,
        coverUrl: 'https://cdn.example.com/p2-slow.jpg',
      },
    });
    const tB0 = performance.now();
    const resB = await resolveTrendCoverImage(threeNewsItem, {
      fetchImpl: caseB.fetchImpl,
    });
    const elapsedB = performance.now() - tB0;
    assert.equal(
      resB.imageUrl,
      'https://cdn.example.com/p0-priority.jpg',
      'Higher-priority news link #0 must win even if link #1 returns earlier',
    );
    assert.equal(resB.isHdCover, true);
    assert.ok(
      elapsedB < 500,
      `Expected priority resolution without waiting for slow link #2, took ${Math.round(elapsedB)}ms`,
    );
    assert.ok(
      caseB.abortedUrls.includes('https://news.example.com/p2'),
      'Slow link #2 must be aborted once link #1 succeeds',
    );

    // Case C: Link #1 finishes fast (30ms), link #0 fails (404 at 90ms) -> link #1 wins and link #2 is aborted
    const caseC = makeDelayedFetch({
      'https://news.example.com/p0': { delayMs: 90, status: 404 },
      'https://news.example.com/p1': {
        delayMs: 30,
        coverUrl: 'https://cdn.example.com/p1-winner.jpg',
      },
      'https://news.example.com/p2': {
        delayMs: 1200,
        coverUrl: 'https://cdn.example.com/p2-unused.jpg',
      },
    });
    const resC = await resolveTrendCoverImage(threeNewsItem, {
      fetchImpl: caseC.fetchImpl,
    });
    assert.equal(resC.imageUrl, 'https://cdn.example.com/p1-winner.jpg');
    assert.equal(resC.isHdCover, true);
    assert.ok(caseC.abortedUrls.includes('https://news.example.com/p2'));
  });

  it('16. runTrendsSync batches D1 reads/writes, skips cover fetches for observed/HD items, and accelerates 10-candidate slow sync', async () => {
    await db.batch([
      db.prepare('DELETE FROM trend_topics'),
      db.prepare('DELETE FROM trend_runs'),
    ]);

    const keywords = [
      'Cloudflare',
      'OpenAI',
      'TypeScript',
      'Kubernetes',
      'Rust',
      'PostgreSQL',
      'Docker',
      'GitHub',
      'Linux',
      'Python',
      'React',
      'Redis',
    ];
    const itemsXml = keywords
      .map(
        (kw, i) => `
      <item>
        <title>${kw} Perf Batch Topic ${i + 1}</title>
        <ht:approx_traffic>${(200 - i * 10) * 1000}+</ht:approx_traffic>
        <pubDate>Tue, 22 Dec 2026 08:00:00 GMT</pubDate>
        <ht:picture>https://encrypted-tbn0.gstatic.com/images?q=tbn:perf-${i}</ht:picture>
        <ht:news_item>
          <ht:news_item_title>${kw} news 1</ht:news_item_title>
          <ht:news_item_url>https://news.example.com/perf-${i}/link-1</ht:news_item_url>
          <ht:news_item_source>TechNews</ht:news_item_source>
        </ht:news_item>
        <ht:news_item>
          <ht:news_item_title>${kw} news 2</ht:news_item_title>
          <ht:news_item_url>https://news.example.com/perf-${i}/link-2</ht:news_item_url>
          <ht:news_item_source>TechNews</ht:news_item_source>
        </ht:news_item>
        <ht:news_item>
          <ht:news_item_title>${kw} news 3</ht:news_item_title>
          <ht:news_item_url>https://news.example.com/perf-${i}/link-3</ht:news_item_url>
          <ht:news_item_source>TechNews</ht:news_item_source>
        </ht:news_item>
      </item>`,
      )
      .join('\n');
    const rssXml = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:ht="https://trends.google.com/trending/rss"><channel>${itemsXml}</channel></rss>`;

    const createSpyDb = (targetDb: D1Database) => {
      const selectSqls: string[] = [];
      let prepareCount = 0;
      let batchCount = 0;
      const proxyDb = new Proxy(targetDb, {
        get(target, prop) {
          if (prop === 'prepare') {
            return (sql: string) => {
              prepareCount += 1;
              if (/^\s*SELECT\b/i.test(sql)) {
                selectSqls.push(sql);
              }
              return target.prepare(sql);
            };
          }
          if (prop === 'batch') {
            return (stmts: Parameters<D1Database['batch']>[0]) => {
              batchCount += 1;
              return target.batch(stmts);
            };
          }
          const value = Reflect.get(target, prop);
          return typeof value === 'function' ? value.bind(target) : value;
        },
      });
      return {
        proxyDb,
        getStats: () => ({
          selectCount: selectSqls.length,
          candidateSelectCount: selectSqls.filter(
            (sql) =>
              /\bFROM\s+trend_topics\b/i.test(sql) ||
              /\bFROM\s+posts\b/i.test(sql),
          ).length,
          prepareCount,
          batchCount,
        }),
      };
    };

    const postsCountBefore =
      (
        await db
          .prepare('SELECT posts_count FROM users WHERE id = ?')
          .bind(OFFICIAL_TRENDS_USER_ID)
          .first<{ posts_count: number }>()
      )?.posts_count ?? 0;

    let inflight = 0;
    let peakConcurrency = 0;
    const fetchedUrlsRun1: string[] = [];
    const slowFetchRun1 = withDohMock(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      fetchedUrlsRun1.push(url);
      inflight += 1;
      peakConcurrency = Math.max(peakConcurrency, inflight);
      try {
        await new Promise<void>((resolve, reject) => {
          const timer = setTimeout(resolve, 200);
          init?.signal?.addEventListener(
            'abort',
            () => {
              clearTimeout(timer);
              const err = new Error('Aborted');
              err.name = 'AbortError';
              reject(err);
            },
            { once: true },
          );
        });
        if (url.endsWith('/link-3')) {
          const slug = url.split('/').slice(-2).join('-');
          return new Response(
            `<html><head><meta property="og:image" content="https://cdn.example.com/${slug}.jpg"></head></html>`,
            { status: 200, headers: { 'content-type': 'text/html' } },
          );
        }
        return new Response('Not Found', { status: 404 });
      } finally {
        inflight -= 1;
      }
    });

    // Run 1: 12 candidates, maxPostsPerRun = 10 -> 10 published (all slow 3-link fetches), 2 observed (0 cover fetches)
    const spy1 = createSpyDb(db);
    const t0 = performance.now();
    const run1 = await runTrendsSync(spy1.proxyDb, {
      triggerSource: 'manual',
      force: true,
      publishPosts: true,
      geo: 'US',
      maxPostsPerRun: 10,
      filterMode: 'tech_only',
      now: new Date('2026-12-22T18:00:00.000Z'),
      rssXmlOverride: rssXml,
      fetchImpl: slowFetchRun1,
    });
    const elapsedRun1 = performance.now() - t0;
    const stats1 = spy1.getStats();

    assert.equal(run1.run.status, 'success');
    assert.equal(run1.run.matchedCount, 12);
    assert.equal(run1.run.publishedCount, 10);
    assert.equal(run1.publishedPostIds.length, 10);
    createdPostIds.push(...run1.publishedPostIds);

    // D1 candidate pre-query must be constant (<= 2 SELECTs, NOT 20-30 O(N) SELECTs)
    assert.ok(
      stats1.candidateSelectCount <= 2,
      `Expected <= 2 candidate D1 SELECT queries, got ${stats1.candidateSelectCount}`,
    );
    assert.ok(
      stats1.batchCount <= 3,
      `Expected chunked db.batch calls <= 3, got ${stats1.batchCount}`,
    );

    // Concurrency & latency: serial 10 * 3 * 200ms >= 6000ms; concurrent pool must finish well under 2500ms
    assert.ok(
      peakConcurrency >= 4 && peakConcurrency <= TREND_COVER_CONCURRENCY * 3,
      `Expected bounded concurrent cover fetches in [4, ${TREND_COVER_CONCURRENCY * 3}], got ${peakConcurrency}`,
    );
    assert.ok(
      elapsedRun1 < 2500,
      `Expected concurrent 10-topic slow sync < 2500ms (serial baseline >= 6000ms), got ${Math.round(elapsedRun1)}ms`,
    );

    // Observed topics (beyond maxPostsPerRun) must NOT trigger any cover fetch
    const observedRows = await db
      .prepare(
        `SELECT normalized_slug FROM trend_topics WHERE status = 'observed'`,
      )
      .all<{ normalized_slug: string }>();
    assert.equal(observedRows.results?.length, 2);
    assert.equal(
      fetchedUrlsRun1.length,
      30,
      'Only the 10 published topics (3 links each) should trigger cover fetches, never observed topics',
    );

    // users.posts_count consistency
    const postsCountAfter =
      (
        await db
          .prepare('SELECT posts_count FROM users WHERE id = ?')
          .bind(OFFICIAL_TRENDS_USER_ID)
          .first<{ posts_count: number }>()
      )?.posts_count ?? 0;
    assert.equal(postsCountAfter, postsCountBefore + 10);

    // Run 2: downgrade 2 posts to low-res encrypted-tbn and 1 post to empty image_url, keep 7 HD posts
    const lowResPostId1 = run1.publishedPostIds[0];
    const lowResPostId2 = run1.publishedPostIds[1];
    const emptyPostId = run1.publishedPostIds[2];
    await db.batch([
      db
        .prepare(
          `UPDATE posts SET image_url = 'https://encrypted-tbn0.gstatic.com/images?q=tbn:old-1' WHERE id = ?`,
        )
        .bind(lowResPostId1),
      db
        .prepare(
          `UPDATE posts SET image_url = 'https://encrypted-tbn1.gstatic.com/images?q=tbn:old-2' WHERE id = ?`,
        )
        .bind(lowResPostId2),
      db
        .prepare(`UPDATE posts SET image_url = '' WHERE id = ?`)
        .bind(emptyPostId),
    ]);

    const fetchedTopicsRun2 = new Set<string>();
    const spy2 = createSpyDb(db);
    const run2 = await runTrendsSync(spy2.proxyDb, {
      triggerSource: 'manual',
      force: true,
      publishPosts: true,
      geo: 'US',
      maxPostsPerRun: 10,
      filterMode: 'tech_only',
      now: new Date('2026-12-22T19:00:00.000Z'),
      rssXmlOverride: rssXml,
      fetchImpl: withDohMock(async (input) => {
        const url = typeof input === 'string' ? input : input.toString();
        const topicMatch = url.match(/\/(perf-\d+)\//);
        if (topicMatch) fetchedTopicsRun2.add(topicMatch[1]);
        if (url.endsWith('/link-1')) {
          const slug = url.split('/').slice(-2).join('-');
          return new Response(
            `<html><head><meta property="og:image" content="https://cdn.example.com/upgraded-${slug}.jpg"></head></html>`,
            { status: 200, headers: { 'content-type': 'text/html' } },
          );
        }
        return new Response('Not Found', { status: 404 });
      }),
    });
    const stats2 = spy2.getStats();

    assert.equal(run2.run.status, 'success');
    assert.equal(run2.run.publishedCount, 0);
    assert.equal(run2.run.updatedCount, 12);
    assert.ok(
      stats2.candidateSelectCount <= 2,
      `Expected <= 2 candidate D1 SELECT queries (1 trend_topics + 1 posts) on update run, got ${stats2.candidateSelectCount}`,
    );
    assert.equal(
      stats2.batchCount,
      1,
      `Expected single db.batch for 12 topic updates + 3 image backfills, got ${stats2.batchCount}`,
    );
    assert.equal(
      fetchedTopicsRun2.size,
      3,
      `Only the 3 topics with empty/low-res images should fetch covers, got ${fetchedTopicsRun2.size}`,
    );

    const upgradedPosts = await db
      .prepare(`SELECT id, image_url FROM posts WHERE id IN (?, ?, ?)`)
      .bind(lowResPostId1, lowResPostId2, emptyPostId)
      .all<{ id: string; image_url: string }>();
    assert.equal(upgradedPosts.results?.length, 3);
    for (const row of upgradedPosts.results ?? []) {
      assert.ok(
        row.image_url.startsWith('https://cdn.example.com/upgraded-'),
        `Expected ${row.id} to be upgraded/backfilled to HD cover, got ${row.image_url}`,
      );
    }
  });

  it('17. runTrendsSync enforces coverSyncBudgetMs and falls back cleanly when external sources hang', async () => {
    await db.batch([
      db.prepare('DELETE FROM trend_topics'),
      db.prepare('DELETE FROM trend_runs'),
    ]);

    const keywords = [
      'Cloudflare',
      'OpenAI',
      'TypeScript',
      'Kubernetes',
      'Rust',
      'PostgreSQL',
    ];
    const itemsXml = keywords
      .map(
        (kw, i) => `
      <item>
        <title>${kw} Budget Hanging Topic ${i + 1}</title>
        <ht:approx_traffic>${(100 - i * 5) * 1000}+</ht:approx_traffic>
        <pubDate>Tue, 22 Dec 2026 08:00:00 GMT</pubDate>
        <ht:picture>https://encrypted-tbn0.gstatic.com/images?q=tbn:budget-${i}</ht:picture>
        <ht:news_item>
          <ht:news_item_title>${kw} hanging article</ht:news_item_title>
          <ht:news_item_url>https://news.example.com/hang-${i}</ht:news_item_url>
          <ht:news_item_source>SlowNews</ht:news_item_source>
        </ht:news_item>
      </item>`,
      )
      .join('\n');
    const rssXml = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:ht="https://trends.google.com/trending/rss"><channel>${itemsXml}</channel></rss>`;

    let abortCount = 0;
    const hangingFetch = withDohMock(
      async (_input, init) =>
        new Promise((_resolve, reject) => {
          if (init?.signal?.aborted) {
            abortCount += 1;
            const err = new Error('Aborted');
            err.name = 'AbortError';
            reject(err);
            return;
          }
          init?.signal?.addEventListener(
            'abort',
            () => {
              abortCount += 1;
              const err = new Error('Aborted');
              err.name = 'AbortError';
              reject(err);
            },
            { once: true },
          );
        }),
    );

    const t0 = performance.now();
    const res = await runTrendsSync(db, {
      triggerSource: 'manual',
      force: true,
      publishPosts: true,
      geo: 'US',
      maxPostsPerRun: 6,
      filterMode: 'tech_only',
      now: new Date('2026-12-22T20:00:00.000Z'),
      rssXmlOverride: rssXml,
      fetchImpl: hangingFetch,
      coverConcurrency: 4,
      coverFetchTimeoutMs: 4_000,
      coverSyncBudgetMs: 250,
    });
    const elapsedMs = performance.now() - t0;

    assert.equal(res.run.status, 'success');
    // All 6 hanging items only have low-res encrypted-tbn fallback -> must downgrade to observed instead of publishing coverless posts
    assert.equal(res.run.publishedCount, 0);
    assert.equal(res.publishedPostIds.length, 0);
    assert.ok(
      elapsedMs < 1500,
      `Expected sync budget (250ms) to cap hanging fetches well under 1500ms, got ${Math.round(elapsedMs)}ms`,
    );
    assert.ok(
      abortCount >= 4,
      `Expected hanging fetches to be aborted by sync budget, got ${abortCount}`,
    );

    const observedTopics = await db
      .prepare('SELECT status, post_id FROM trend_topics')
      .all<{ status: string; post_id: string | null }>();
    assert.equal(observedTopics.results?.length, 6);
    for (const row of observedTopics.results ?? []) {
      assert.equal(row.status, 'observed');
      assert.equal(row.post_id, null);
    }
  });

  it('18. buildTrendPostDraft excludes [#106]/#2026/non-canonical noise and emits only canonical pillarTopics with 行业观察 fallback', () => {
    const draft = buildTrendPostDraft(
      {
        title: 'Toyotarou AI Drawing',
        approxTraffic: '50,000+',
        approxTrafficNum: 50_000,
        pubDate: 'Thu, 24 Dec 2026 08:00:00 GMT',
        link: 'https://trends.google.com/trending/rss?geo=US',
        description: '',
        picture: '',
        newsItems: [
          {
            title:
              '[#106] Toyotarou Tried To Draw #2026 #ExternalNewsTag #AI安全',
            url: 'https://example.com/toyotarou-106',
            source: 'ComicNews',
            snippet: '',
            picture: '',
          },
        ],
        normalizedSlug: 'toyotarou-ai-drawing',
        normalizedTag: 'ToyotarouAI',
        relevanceScore: 45,
        matchedKeywords: ['ai'],
        categoryTag: '人工智能',
      },
      'US',
    );

    assert.ok(!draft.tags.includes('106'), 'Must exclude [#106] noise tag');
    assert.ok(!draft.tags.includes('2026'), 'Must exclude #2026 numeric tag');
    assert.ok(
      !draft.tags.includes('ExternalNewsTag'),
      'Must exclude non-canonical external hashtag',
    );
    assert.ok(!draft.tags.includes('热点观察'), 'Must exclude legacy 热点观察');
    assert.ok(
      !draft.tags.includes('ToyotarouAI'),
      'Must exclude free-form normalizedTag',
    );
    assert.deepEqual(draft.tags, ['人工智能', 'AI安全']);

    // Unrecognized legacy category falls back to canonical '行业观察'
    const fallbackDraft = buildTrendPostDraft(
      {
        title: 'Unknown Niche Event',
        approxTraffic: '10,000+',
        approxTrafficNum: 10_000,
        pubDate: 'Thu, 24 Dec 2026 08:00:00 GMT',
        link: 'https://trends.google.com/trending/rss?geo=US',
        description: '',
        picture: '',
        newsItems: [],
        normalizedSlug: 'unknown-niche-event',
        normalizedTag: 'UnknownNicheEvent',
        relevanceScore: 10,
        matchedKeywords: [],
        categoryTag: '旧版未知分类',
      },
      'US',
    );
    assert.deepEqual(fallbackDraft.tags, ['行业观察']);

    // scoreTrendItem maps keywords across categories to canonical pillarTopics while preserving normalizedTag
    const samples = [
      { title: 'OpenAI GPT Release', expected: '人工智能' },
      { title: 'NVIDIA GPU Launch', expected: '半导体' },
      { title: 'TypeScript React Update', expected: '软件工程' },
      { title: 'Linux Open Source Kernel', expected: '开源生态' },
      { title: 'PostgreSQL Database Engine', expected: '基础设施' },
      { title: 'Kubernetes Docker Cloud', expected: '云计算' },
      { title: 'Zero-Day Cybersecurity CVE', expected: '网络安全' },
      { title: 'Random Unmatched Trend', expected: '行业观察' },
    ];
    for (const sample of samples) {
      const scored = scoreTrendItem(
        {
          title: sample.title,
          approxTraffic: '50,000+',
          approxTrafficNum: 50_000,
          pubDate: 'Thu, 24 Dec 2026 08:00:00 GMT',
          link: 'https://trends.google.com/trending/rss?geo=US',
          description: '',
          picture: '',
          newsItems: [],
        },
        'all',
      );
      assert.ok(scored, `Expected scored item for ${sample.title}`);
      assert.equal(scored.categoryTag, sample.expected);
      assert.ok(CANONICAL_PILLAR_TOPICS.includes(scored.categoryTag));
      assert.ok(scored.normalizedTag.length > 0);
    }
  });

  it('19. Migration 0053 idempotently cleans historical Cron template posts and dirty numeric tags while preserving trend_* curated posts', async () => {
    interface NodeSqliteStatement {
      get: (...params: unknown[]) => unknown;
      run: (...params: unknown[]) => unknown;
    }
    interface NodeSqliteDatabase {
      exec: (sql: string) => void;
      prepare: (sql: string) => NodeSqliteStatement;
      close: () => void;
    }
    const sqliteModName = 'node:sqlite';
    const { DatabaseSync } = (await import(sqliteModName)) as {
      DatabaseSync: new (location: string) => NodeSqliteDatabase;
    };

    const migrationsDir = path.resolve(process.cwd(), 'migrations');
    const migrationFiles = fs
      .readdirSync(migrationsDir)
      .filter((name) => name.endsWith('.sql'))
      .sort();

    const memDb = new DatabaseSync(':memory:');
    try {
      // Apply all migrations prior to 0053
      for (const file of migrationFiles) {
        if (file === '0053_cleanup_cron_template_posts_and_dirty_tags.sql') {
          break;
        }
        memDb.exec(fs.readFileSync(path.join(migrationsDir, file), 'utf8'));
      }

      const curatedBefore = Number(
        (
          memDb
            .prepare(
              `SELECT COUNT(*) AS cnt FROM posts WHERE author_id = 'official_trends' AND id LIKE 'trend_%'`,
            )
            .get() as { cnt: number }
        ).cnt,
      );
      assert.ok(curatedBefore > 0, 'Expected curated trend_* posts to exist');

      // Seed 2 legacy Cron template posts + linked trend_topics + post_tags (including #106) + post_metrics
      const cronPostId1 = '95170d77-c9dd-43be-8bb2-8532b929ba3c';
      const cronPostId2 = '11111111-2222-3333-4444-555555555555';
      const nowIso = '2026-12-24T08:00:59.185Z';
      memDb.exec(`
        INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, likes_count, comments_count, created_at, updated_at)
        VALUES
          ('${cronPostId1}', 'official_trends', '【热点观察】toyotarou\n\n- [#106] Toyotarou Tried To Draw\n\n数据来源：Google Trends 实时趋势（US） · 官方热点观察自动同步\n#106 #热点观察', '', '[]', '["106","热点观察"]', 0, 0, '${nowIso}', '${nowIso}'),
          ('${cronPostId2}', 'official_trends', '【热点观察】rockets vs 76ers\n\n数据来源：Google Trends 实时趋势（US） · 官方热点观察自动同步\n#rocketsvs76ers #热点观察', '', '[]', '["rocketsvs76ers","热点观察"]', 0, 0, '${nowIso}', '${nowIso}');
        INSERT INTO post_metrics (post_id, views_count, bookmarks_count, shares_count, updated_at)
        VALUES
          ('${cronPostId1}', 12, 0, 0, '${nowIso}'),
          ('${cronPostId2}', 8, 0, 0, '${nowIso}');
        INSERT OR IGNORE INTO post_tags (post_id, tag, post_created_at)
        VALUES
          ('${cronPostId1}', '106', '${nowIso}'),
          ('${cronPostId1}', '热点观察', '${nowIso}'),
          ('${cronPostId2}', 'rocketsvs76ers', '${nowIso}'),
          ('${cronPostId2}', '热点观察', '${nowIso}');
        INSERT INTO trend_topics (id, trend_key, geo, normalized_slug, raw_title, normalized_tag, approx_traffic, approx_traffic_num, relevance_score, news_items_json, source_attribution, status, post_id, first_seen_at, last_seen_at, updated_at)
        VALUES
          ('tt_cron_1', 'US:toyotarou:999', 'US', 'toyotarou', 'toyotarou', 'toyotarou', '50,000+', 50000, 10, '[]', 'Google Trends RSS', 'published', '${cronPostId1}', '${nowIso}', '${nowIso}', '${nowIso}');
        UPDATE users SET posts_count = posts_count + 2 WHERE id = 'official_trends';
      `);

      // Also inject a stray numeric tag '2026' on an existing curated post to verify residual cleanup
      const anyCurated = memDb
        .prepare(
          `SELECT id FROM posts WHERE author_id = 'official_trends' AND id LIKE 'trend_%' LIMIT 1`,
        )
        .get() as { id: string };
      memDb
        .prepare(
          `INSERT OR IGNORE INTO post_tags (post_id, tag, post_created_at) VALUES (?, '2026', ?)`,
        )
        .run(anyCurated.id, nowIso);

      const migration0053Sql = fs.readFileSync(
        path.join(
          migrationsDir,
          '0053_cleanup_cron_template_posts_and_dirty_tags.sql',
        ),
        'utf8',
      );

      // Run migration 0053 twice to verify strict idempotency
      memDb.exec(migration0053Sql);
      const snapshotAfterPass1 = {
        posts: Number(
          (
            memDb.prepare('SELECT COUNT(*) AS c FROM posts').get() as {
              c: number;
            }
          ).c,
        ),
        curated: Number(
          (
            memDb
              .prepare(
                `SELECT COUNT(*) AS c FROM posts WHERE author_id = 'official_trends' AND id LIKE 'trend_%'`,
              )
              .get() as { c: number }
          ).c,
        ),
        officialPostsCount: Number(
          (
            memDb
              .prepare(
                `SELECT posts_count AS c FROM users WHERE id = 'official_trends'`,
              )
              .get() as { c: number }
          ).c,
        ),
        postTags: Number(
          (
            memDb.prepare('SELECT COUNT(*) AS c FROM post_tags').get() as {
              c: number;
            }
          ).c,
        ),
        topicStats: Number(
          (
            memDb.prepare('SELECT COUNT(*) AS c FROM topic_stats').get() as {
              c: number;
            }
          ).c,
        ),
      };

      memDb.exec(migration0053Sql);
      const snapshotAfterPass2 = {
        posts: Number(
          (
            memDb.prepare('SELECT COUNT(*) AS c FROM posts').get() as {
              c: number;
            }
          ).c,
        ),
        curated: Number(
          (
            memDb
              .prepare(
                `SELECT COUNT(*) AS c FROM posts WHERE author_id = 'official_trends' AND id LIKE 'trend_%'`,
              )
              .get() as { c: number }
          ).c,
        ),
        officialPostsCount: Number(
          (
            memDb
              .prepare(
                `SELECT posts_count AS c FROM users WHERE id = 'official_trends'`,
              )
              .get() as { c: number }
          ).c,
        ),
        postTags: Number(
          (
            memDb.prepare('SELECT COUNT(*) AS c FROM post_tags').get() as {
              c: number;
            }
          ).c,
        ),
        topicStats: Number(
          (
            memDb.prepare('SELECT COUNT(*) AS c FROM topic_stats').get() as {
              c: number;
            }
          ).c,
        ),
      };

      assert.deepEqual(snapshotAfterPass2, snapshotAfterPass1);
      assert.equal(
        snapshotAfterPass1.curated,
        curatedBefore,
        'All curated trend_* posts must be preserved',
      );

      // Verify both Cron template posts are deleted
      const remainingCron = Number(
        (
          memDb
            .prepare(`SELECT COUNT(*) AS c FROM posts WHERE id IN (?, ?)`)
            .get(cronPostId1, cronPostId2) as { c: number }
        ).c,
      );
      assert.equal(remainingCron, 0);

      // Verify official_trends.posts_count matches actual posts count
      const actualOfficialPosts = Number(
        (
          memDb
            .prepare(
              `SELECT COUNT(*) AS c FROM posts WHERE author_id = 'official_trends'`,
            )
            .get() as { c: number }
        ).c,
      );
      assert.equal(snapshotAfterPass1.officialPostsCount, actualOfficialPosts);

      // Verify linked trend_topics was marked removed and unlinked
      const cleanedTopic = memDb
        .prepare(
          `SELECT status, post_id FROM trend_topics WHERE id = 'tt_cron_1'`,
        )
        .get() as { status: string; post_id: string | null };
      assert.equal(cleanedTopic.status, 'removed');
      assert.equal(cleanedTopic.post_id, null);

      // Verify #106, #2026, and #rocketsvs76ers are completely gone from post_tags and topic_stats
      const dirtyPostTags = Number(
        (
          memDb
            .prepare(
              `SELECT COUNT(*) AS c FROM post_tags WHERE tag IN ('106', '2026', 'rocketsvs76ers')`,
            )
            .get() as { c: number }
        ).c,
      );
      assert.equal(dirtyPostTags, 0);

      const dirtyTopicStats = Number(
        (
          memDb
            .prepare(
              `SELECT COUNT(*) AS c FROM topic_stats WHERE tag IN ('106', '2026', 'rocketsvs76ers')`,
            )
            .get() as { c: number }
        ).c,
      );
      assert.equal(dirtyTopicStats, 0);
    } finally {
      memDb.close();
    }
  });

  it('20. POST /api/admin/trends/sync defaults to observe-only and publishes with language=zh only when publishTemplates: true', async () => {
    await db.batch([
      db.prepare('DELETE FROM trend_topics'),
      db.prepare('DELETE FROM trend_runs'),
    ]);

    const postsBefore =
      (
        await db
          .prepare('SELECT COUNT(*) AS c FROM posts WHERE author_id = ?')
          .bind(OFFICIAL_TRENDS_USER_ID)
          .first<{ c: number }>()
      )?.c ?? 0;

    const originalFetch = globalThis.fetch;
    globalThis.fetch = withDohMock(
      async () =>
        new Response(makeSampleRssXml(false), {
          status: 200,
          headers: { 'content-type': 'application/rss+xml; charset=utf-8' },
        }),
    );

    try {
      // 1. Default empty/standard payload -> observe-only, 0 posts published
      const defaultRes = await app.fetch(
        new Request('http://127.0.0.1/api/admin/trends/sync', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            cookie: adminCookie,
          },
          body: JSON.stringify({
            geo: 'US',
            maxPostsPerRun: 2,
            filterMode: 'tech_only',
          }),
        }),
        { DB: db } as never,
      );
      assert.equal(defaultRes.status, 200);
      const defaultJson = (await defaultRes.json()) as {
        ok: boolean;
        run: {
          status: string;
          publishedCount: number;
          matchedCount: number;
        };
        publishedPostIds: string[];
      };
      assert.equal(defaultJson.ok, true);
      assert.equal(defaultJson.run.status, 'success');
      assert.equal(defaultJson.run.matchedCount, 3);
      assert.equal(defaultJson.run.publishedCount, 0);
      assert.deepEqual(defaultJson.publishedPostIds, []);

      const postsAfterDefault =
        (
          await db
            .prepare('SELECT COUNT(*) AS c FROM posts WHERE author_id = ?')
            .bind(OFFICIAL_TRENDS_USER_ID)
            .first<{ c: number }>()
        )?.c ?? 0;
      assert.equal(postsAfterDefault, postsBefore);

      const observedRows = await db
        .prepare('SELECT status, post_id FROM trend_topics')
        .all<{ status: string; post_id: string | null }>();
      assert.equal(observedRows.results?.length, 3);
      for (const row of observedRows.results ?? []) {
        assert.equal(row.status, 'observed');
        assert.equal(row.post_id, null);
      }

      // 2. Non-boolean truthy publishTemplates ('true') must still stay observe-only
      await db.prepare('DELETE FROM trend_topics').run();
      const nonBoolRes = await app.fetch(
        new Request('http://127.0.0.1/api/admin/trends/sync', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            cookie: adminCookie,
          },
          body: JSON.stringify({
            geo: 'US',
            maxPostsPerRun: 2,
            filterMode: 'tech_only',
            publishTemplates: 'true',
          }),
        }),
        { DB: db } as never,
      );
      assert.equal(nonBoolRes.status, 200);
      const nonBoolJson = (await nonBoolRes.json()) as {
        ok: boolean;
        run: { publishedCount: number };
        publishedPostIds: string[];
      };
      assert.equal(nonBoolJson.ok, true);
      assert.equal(nonBoolJson.run.publishedCount, 0);
      assert.deepEqual(nonBoolJson.publishedPostIds, []);

      // 3. Explicit publishTemplates: true -> publishes posts with language = 'zh'
      await db.prepare('DELETE FROM trend_topics').run();
      const publishRes = await app.fetch(
        new Request('http://127.0.0.1/api/admin/trends/sync', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            cookie: adminCookie,
          },
          body: JSON.stringify({
            geo: 'US',
            maxPostsPerRun: 2,
            filterMode: 'tech_only',
            publishTemplates: true,
          }),
        }),
        { DB: db } as never,
      );
      assert.equal(publishRes.status, 200);
      const publishJson = (await publishRes.json()) as {
        ok: boolean;
        run: { status: string; publishedCount: number };
        publishedPostIds: string[];
      };
      assert.equal(publishJson.ok, true);
      assert.equal(publishJson.run.status, 'success');
      assert.equal(publishJson.run.publishedCount, 2);
      assert.equal(publishJson.publishedPostIds.length, 2);
      createdPostIds.push(...publishJson.publishedPostIds);

      for (const postId of publishJson.publishedPostIds) {
        const postRow = await db
          .prepare('SELECT author_id, language FROM posts WHERE id = ?')
          .bind(postId)
          .first<{ author_id: string; language: string | null }>();
        assert.ok(postRow);
        assert.equal(postRow.author_id, OFFICIAL_TRENDS_USER_ID);
        assert.equal(postRow.language, 'zh');
      }
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('21. getTrendsAdminStatus() aggregates official_trends posts telemetry including stale-over-6h, missing cover, and missing language counts', async () => {
    const baseline = await getTrendsAdminStatus(db);
    const freshPostId = `test_health_fresh_${Date.now()}`;
    const missingCoverAndLangPostId = `test_health_missing_${Date.now()}`;
    const latestIso = '2029-05-01T12:00:00.000Z';
    const earlierIso = '2029-05-01T10:00:00.000Z';

    await db.batch([
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, language, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, '健康度测试正常帖', 'https://cdn.example.com/health-ok.jpg', '[{"url":"https://cdn.example.com/health-ok.jpg","alt":"测试图"}]', '["AI"]', 'zh', 0, 0, ?, ?)`,
        )
        .bind(freshPostId, OFFICIAL_TRENDS_USER_ID, latestIso, latestIso),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, language, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, '健康度测试无封面无语言帖', '', '[]', '["AI"]', NULL, 0, 0, ?, ?)`,
        )
        .bind(
          missingCoverAndLangPostId,
          OFFICIAL_TRENDS_USER_ID,
          earlierIso,
          earlierIso,
        ),
    ]);
    createdPostIds.push(freshPostId, missingCoverAndLangPostId);

    // Within 6 hours of latestIso -> isStaleOver6h = false
    const freshStatus = await getTrendsAdminStatus(db, {
      now: new Date('2029-05-01T15:00:00.000Z'),
    });
    assert.equal(
      freshStatus.pipelineHealth.totalPublishedPosts,
      baseline.pipelineHealth.totalPublishedPosts + 2,
    );
    assert.equal(freshStatus.pipelineHealth.latestPublishedAt, latestIso);
    assert.equal(freshStatus.pipelineHealth.isStaleOver6h, false);
    assert.equal(
      freshStatus.pipelineHealth.missingCoverCount,
      baseline.pipelineHealth.missingCoverCount + 1,
    );
    assert.equal(
      freshStatus.pipelineHealth.missingLanguageCount,
      baseline.pipelineHealth.missingLanguageCount + 1,
    );
    // Backward-compatible stats fields remain present
    assert.equal(typeof freshStatus.stats.totalRuns, 'number');
    assert.equal(typeof freshStatus.stats.totalPublished, 'number');

    // More than 6 hours after latestIso -> isStaleOver6h = true
    const staleStatus = await getTrendsAdminStatus(db, {
      now: new Date('2029-05-01T18:05:00.000Z'),
    });
    assert.equal(staleStatus.pipelineHealth.latestPublishedAt, latestIso);
    assert.equal(staleStatus.pipelineHealth.isStaleOver6h, true);
  });

  it('22. Upgrades non-encrypted-tbn low-res covers with optimistic concurrency guard, filters low-res imageUrlOverride, and downgrades coverless trends to observed', async () => {
    // 1. buildTrendPostDraft() must reject low-res URLs even when passed via imageUrlOverride
    const baseItem = scoreTrendItem(
      {
        title: 'TypeScript WebGPU Compiler',
        approxTraffic: '80,000+',
        approxTrafficNum: 80_000,
        pubDate: 'Tue, 22 Dec 2026 08:00:00 GMT',
        link: 'https://trends.google.com/trending/rss?geo=US',
        description: '',
        picture: '',
        newsItems: [
          {
            title: 'TypeScript WebGPU compute benchmarks',
            url: 'https://news.example.com/webgpu',
            source: 'Chrome Developers',
            snippet: 'Fast GPU compute in browsers.',
            picture: '',
          },
        ],
      },
      'tech_only',
    );
    assert.ok(baseItem);

    for (const lowResOverride of [
      'https://cdn.example.com/uploads/thumb/webgpu.jpg',
      'https://cdn.example.com/assets/logo.png',
      'https://cdn.example.com/hero.jpg?w=600',
      'https://encrypted-tbn0.gstatic.com/images?q=tbn:webgpu',
    ]) {
      const draft = buildTrendPostDraft(baseItem, 'US', lowResOverride);
      assert.equal(
        draft.imageUrl,
        '',
        `Expected imageUrlOverride "${lowResOverride}" to be cleared`,
      );
      assert.equal(draft.imagesJson, '[]');
    }

    const hdDraft = buildTrendPostDraft(
      baseItem,
      'US',
      'https://cdn.example.com/hero-hd.jpg?w=1600',
    );
    assert.equal(
      hdDraft.imageUrl,
      'https://cdn.example.com/hero-hd.jpg?w=1600',
    );

    // 2. Non-encrypted-tbn low-res covers (thumb, logo, ?w=600) must upgrade via optimistic concurrency guard,
    // while a concurrent manual edit during cover fetch must NOT be overwritten.
    await db.batch([
      db.prepare('DELETE FROM trend_topics'),
      db.prepare('DELETE FROM trend_runs'),
    ]);

    const thumbPostId = crypto.randomUUID();
    const widthPostId = crypto.randomUUID();
    const concurrentPostId = crypto.randomUUID();
    const nowIso = '2026-12-26T10:00:00.000Z';
    const manualEditedCover =
      'https://cdn.example.com/manual-editor-choice.jpg';

    await db.batch([
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, language, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, 'Thumb LowRes Post', 'https://cdn.example.com/thumb/rust-lowres.jpg', '[]', '["AI"]', 'zh', 0, 0, ?, ?)`,
        )
        .bind(thumbPostId, OFFICIAL_TRENDS_USER_ID, nowIso, nowIso),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, language, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, 'Width LowRes Post', 'https://cdn.example.com/k8s-cover.jpg?w=600', '[]', '["AI"]', 'zh', 0, 0, ?, ?)`,
        )
        .bind(widthPostId, OFFICIAL_TRENDS_USER_ID, nowIso, nowIso),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, language, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, 'Concurrent Edit Post', 'https://cdn.example.com/logo/openai-badge.png', '[]', '["AI"]', 'zh', 0, 0, ?, ?)`,
        )
        .bind(concurrentPostId, OFFICIAL_TRENDS_USER_ID, nowIso, nowIso),
      db
        .prepare(
          `INSERT INTO trend_topics (id, trend_key, geo, normalized_slug, raw_title, normalized_tag, approx_traffic, approx_traffic_num, relevance_score, news_items_json, source_attribution, status, post_id, first_seen_at, last_seen_at, updated_at)
           VALUES ('tt_thumb_upgrade', 'US:rust-compiler-thumb:2026-12-26', 'US', 'rust-compiler-thumb', 'Rust Compiler Thumb', 'AI', '50,000+', 50000, 60, '[]', 'Google Trends RSS', 'published', ?, ?, ?, ?)`,
        )
        .bind(thumbPostId, nowIso, nowIso, nowIso),
      db
        .prepare(
          `INSERT INTO trend_topics (id, trend_key, geo, normalized_slug, raw_title, normalized_tag, approx_traffic, approx_traffic_num, relevance_score, news_items_json, source_attribution, status, post_id, first_seen_at, last_seen_at, updated_at)
           VALUES ('tt_width_upgrade', 'US:kubernetes-width-param:2026-12-26', 'US', 'kubernetes-width-param', 'Kubernetes Width Param', 'AI', '50,000+', 50000, 60, '[]', 'Google Trends RSS', 'published', ?, ?, ?, ?)`,
        )
        .bind(widthPostId, nowIso, nowIso, nowIso),
      db
        .prepare(
          `INSERT INTO trend_topics (id, trend_key, geo, normalized_slug, raw_title, normalized_tag, approx_traffic, approx_traffic_num, relevance_score, news_items_json, source_attribution, status, post_id, first_seen_at, last_seen_at, updated_at)
           VALUES ('tt_concurrent_guard', 'US:openai-concurrent-edit:2026-12-26', 'US', 'openai-concurrent-edit', 'OpenAI Concurrent Edit', 'AI', '50,000+', 50000, 60, '[]', 'Google Trends RSS', 'published', ?, ?, ?, ?)`,
        )
        .bind(concurrentPostId, nowIso, nowIso, nowIso),
    ]);
    createdPostIds.push(thumbPostId, widthPostId, concurrentPostId);

    const upgradeRss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:ht="https://trends.google.com/trending/rss">
  <channel>
    <item>
      <title>Rust Compiler Thumb</title>
      <ht:approx_traffic>120,000+</ht:approx_traffic>
      <ht:news_item>
        <ht:news_item_title>Rust compiler update</ht:news_item_title>
        <ht:news_item_url>https://news.example.com/rust-thumb</ht:news_item_url>
        <ht:news_item_source>InfoQ</ht:news_item_source>
      </ht:news_item>
    </item>
    <item>
      <title>Kubernetes Width Param</title>
      <ht:approx_traffic>110,000+</ht:approx_traffic>
      <ht:news_item>
        <ht:news_item_title>Kubernetes release notes</ht:news_item_title>
        <ht:news_item_url>https://news.example.com/k8s-width</ht:news_item_url>
        <ht:news_item_source>CNCF</ht:news_item_source>
      </ht:news_item>
    </item>
    <item>
      <title>OpenAI Concurrent Edit</title>
      <ht:approx_traffic>105,000+</ht:approx_traffic>
      <ht:news_item>
        <ht:news_item_title>OpenAI release</ht:news_item_title>
        <ht:news_item_url>https://news.example.com/openai-concurrent</ht:news_item_url>
        <ht:news_item_source>TechCrunch</ht:news_item_source>
      </ht:news_item>
    </item>
    <item>
      <title>Cloudflare Coverless New Topic</title>
      <ht:approx_traffic>95,000+</ht:approx_traffic>
      <ht:news_item>
        <ht:news_item_title>Cloudflare update without og:image</ht:news_item_title>
        <ht:news_item_url>https://news.example.com/cf-no-cover</ht:news_item_url>
        <ht:news_item_source>Blog</ht:news_item_source>
      </ht:news_item>
    </item>
  </channel>
</rss>`;

    const upgradeFetch = withDohMock(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === 'https://news.example.com/rust-thumb') {
        return new Response(
          '<html><head><meta property="og:image" content="https://cdn.example.com/rust-hd-1600.jpg"></head></html>',
          { status: 200, headers: { 'content-type': 'text/html' } },
        );
      }
      if (url === 'https://news.example.com/k8s-width') {
        return new Response(
          '<html><head><meta property="og:image" content="https://cdn.example.com/k8s-hd-1920.jpg?w=1920"></head></html>',
          { status: 200, headers: { 'content-type': 'text/html' } },
        );
      }
      if (url === 'https://news.example.com/openai-concurrent') {
        // Simulate a human editor replacing the cover concurrently before db.batch runs
        await db
          .prepare('UPDATE posts SET image_url = ? WHERE id = ?')
          .bind(manualEditedCover, concurrentPostId)
          .run();
        return new Response(
          '<html><head><meta property="og:image" content="https://cdn.example.com/openai-auto-hd.jpg"></head></html>',
          { status: 200, headers: { 'content-type': 'text/html' } },
        );
      }
      return new Response('<html><head><title>No image</title></head></html>', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      });
    });

    const syncRes = await runTrendsSync(db, {
      triggerSource: 'manual',
      force: true,
      publishPosts: true,
      geo: 'US',
      maxPostsPerRun: 4,
      filterMode: 'tech_only',
      now: new Date('2026-12-26T11:00:00.000Z'),
      rssXmlOverride: upgradeRss,
      fetchImpl: upgradeFetch,
    });

    assert.equal(syncRes.run.status, 'success');
    assert.equal(syncRes.run.publishedCount, 0);
    assert.equal(syncRes.run.updatedCount, 3);

    const thumbAfter = await db
      .prepare('SELECT image_url FROM posts WHERE id = ?')
      .bind(thumbPostId)
      .first<{ image_url: string }>();
    const widthAfter = await db
      .prepare('SELECT image_url FROM posts WHERE id = ?')
      .bind(widthPostId)
      .first<{ image_url: string }>();
    const concurrentAfter = await db
      .prepare('SELECT image_url FROM posts WHERE id = ?')
      .bind(concurrentPostId)
      .first<{ image_url: string }>();
    const coverlessTopic = await db
      .prepare(
        `SELECT status, post_id FROM trend_topics WHERE normalized_slug = 'cloudflare-coverless-new-topic' LIMIT 1`,
      )
      .first<{ status: string; post_id: string | null }>();

    assert.equal(
      thumbAfter?.image_url,
      'https://cdn.example.com/rust-hd-1600.jpg',
      'Non-encrypted-tbn thumb cover must upgrade to HD',
    );
    assert.equal(
      widthAfter?.image_url,
      'https://cdn.example.com/k8s-hd-1920.jpg?w=1920',
      'Narrow ?w=600 cover must upgrade to HD',
    );
    assert.equal(
      concurrentAfter?.image_url,
      manualEditedCover,
      'Optimistic concurrency guard must preserve concurrent manual cover edits',
    );
    assert.equal(
      coverlessTopic?.status,
      'observed',
      'Coverless new trend must downgrade to observed',
    );
    assert.equal(coverlessTopic?.post_id, null);
  });

  it('23. extractCoverImageFromHtml filters narrow og:image:width metadata and isLowResTrendThumbnailUrl detects CDN narrow-URL patterns', () => {
    const baseUrl = 'https://news.example.com/story/2026';

    // 1. Grouped og:image:width < 1200 is skipped in favor of next >= 1200 candidate
    const multiOgHtml = `
      <html><head>
        <meta property="og:image" content="https://cdn.example.com/narrow-og.jpg">
        <meta property="og:image:width" content="800">
        <meta property="og:image:height" content="450">
        <meta property="og:image" content="https://cdn.example.com/wide-og.jpg">
        <meta property="og:image:width" content="1600">
        <meta property="og:image:height" content="900">
      </head></html>`;
    assert.equal(
      extractCoverImageFromHtml(multiOgHtml, baseUrl),
      'https://cdn.example.com/wide-og.jpg',
    );

    // 2. og:image:secure_url paired with narrow og:image:width < 1200 is also skipped, falling back to twitter:image
    const narrowSecureFallbackHtml = `
      <html><head>
        <meta property="og:image" content="http://cdn.example.com/card.jpg">
        <meta property="og:image:secure_url" content="https://cdn.example.com/card.jpg">
        <meta property="og:image:width" content="1024">
        <meta property="og:image:height" content="576">
        <meta name="twitter:image" content="https://cdn.example.com/twitter-hd.jpg">
      </head></html>`;
    assert.equal(
      extractCoverImageFromHtml(narrowSecureFallbackHtml, baseUrl),
      'https://cdn.example.com/twitter-hd.jpg',
    );

    // 3. Explicit >= 1200px og:image is preferred over an earlier unknown-width og:image
    const preferExplicitHdHtml = `
      <html><head>
        <meta property="og:image" content="https://cdn.example.com/unknown-width.jpg">
        <meta property="og:image" content="https://cdn.example.com/explicit-hd.jpg">
        <meta property="og:image:width" content="1200">
        <meta property="og:image:height" content="630">
      </head></html>`;
    assert.equal(
      extractCoverImageFromHtml(preferExplicitHdHtml, baseUrl),
      'https://cdn.example.com/explicit-hd.jpg',
    );

    // 4. CDN narrow-URL patterns: WordPress -WxH, Cloudinary/CNN w_NNN, path segments
    const narrowUrls = [
      'https://cdn.arstechnica.net/wp-content/uploads/2026/12/GettyImages-2298538510-1024x648.jpg',
      'https://cdn.arstechnica.net/wp-content/uploads/2023/09/code-vulnerability-security-1000x648.jpg',
      'https://media.cnn.com/api/v1/images/stellar/prod/pia17462.jpg?c=16x9&q=w_800,c_fill',
      'https://res.cloudinary.com/tikr/images/w_600,h_400,c_scale/f_webp/sample.png',
      'https://ichef.bbci.co.uk/news/1024/branded_news/3e46/live/example.jpg',
      'https://cdn.decrypt.co/resize/1024/height/512/wp-content/uploads/2025/06/btc.png',
      'https://www.srf.ch/static/cms/images/960w/9df44db.jpg',
      'https://img.ltn.com.tw/Upload/business/page/800/2026/12/23/phpcQhMYB.jpg',
      'https://imgcdn.cna.com.tw/www/webphotos/WebCover/800/20261223/853x639.jpg',
      'https://fdn.gsmarena.com/imgroot/news/26/12/samsung-exynos/-952x498w6/gsmarena_001.jpg',
      'https://i.pcmag.com/imagery/articles/sample.fit_lim.size_1000x562.webp',
    ];
    for (const url of narrowUrls) {
      assert.equal(
        isLowResTrendThumbnailUrl(url),
        true,
        `Expected narrow URL to be rejected: ${url}`,
      );
      const w = extractExplicitCoverWidth(new URL(url));
      assert.ok(
        w !== null && w < 1200,
        `Expected extracted width < 1200 for ${url}, got ${w}`,
      );
    }

    // 5. >= 1200px upgraded variants must NOT be rejected
    const hdUrls = [
      'https://cdn.example.com/hero-1600x900.jpg',
      'https://media.cnn.com/api/v1/images/stellar/prod/pia17462.jpg?c=16x9&q=w_1600,c_fill',
      'https://res.cloudinary.com/globes/image/upload/w_1280,c_scale/v1797857279/800_azfu3u.jpg',
      'https://ichef.bbci.co.uk/news/1536/branded_news/3e46/live/example.jpg',
      'https://cdn.decrypt.co/resize/1600/height/800/wp-content/uploads/2025/06/btc.png',
      'https://www.srf.ch/static/cms/images/1280w/9df44db.jpg',
      'https://fdn.gsmarena.com/imgroot/news/26/12/samsung-exynos/-1220x526/gsmarena_001.jpg',
      'https://i.pcmag.com/imagery/articles/sample.fit_lim.size_1600x900.webp',
    ];
    for (const url of hdUrls) {
      assert.equal(
        isLowResTrendThumbnailUrl(url),
        false,
        `Expected HD URL to be accepted: ${url}`,
      );
    }
  });

  it('24. parseImageDimensions decodes PNG, JPEG, WebP (VP8/VP8L/VP8X), and AVIF headers', () => {
    // PNG 1920x1080
    const png = makeMockPngBytes(1920, 1080);
    assert.deepEqual(parseImageDimensions(png), {
      width: 1920,
      height: 1080,
      format: 'png',
    });

    // JPEG SOF0 1600x900
    const jpeg = new Uint8Array([
      0xff,
      0xd8, // SOI
      0xff,
      0xe0,
      0x00,
      0x04,
      0x00,
      0x00, // APP0 (len 4)
      0xff,
      0xc0,
      0x00,
      0x0b,
      0x08, // SOF0
      0x03,
      0x84, // height 900
      0x06,
      0x40, // width 1600
      0x03,
      0x01,
      0x11,
      0x00,
    ]);
    assert.deepEqual(parseImageDimensions(jpeg), {
      width: 1600,
      height: 900,
      format: 'jpeg',
    });

    // WebP VP8X 1280x720
    const webp = new Uint8Array(30);
    webp.set([0x52, 0x49, 0x46, 0x46], 0); // RIFF
    webp.set([0x57, 0x45, 0x42, 0x50], 8); // WEBP
    webp.set([0x56, 0x50, 0x38, 0x58], 12); // VP8X
    const wMinus1 = 1280 - 1;
    const hMinus1 = 720 - 1;
    webp[24] = wMinus1 & 0xff;
    webp[25] = (wMinus1 >> 8) & 0xff;
    webp[26] = (wMinus1 >> 16) & 0xff;
    webp[27] = hMinus1 & 0xff;
    webp[28] = (hMinus1 >> 8) & 0xff;
    webp[29] = (hMinus1 >> 16) & 0xff;
    assert.deepEqual(parseImageDimensions(webp), {
      width: 1280,
      height: 720,
      format: 'webp',
    });

    // AVIF ftyp + meta(4-byte fullbox) -> iprp -> ipco -> ispe (1440x810)
    const ispe = new Uint8Array(20);
    new DataView(ispe.buffer).setUint32(0, 20, false);
    ispe.set([0x69, 0x73, 0x70, 0x65], 4); // 'ispe'
    new DataView(ispe.buffer).setUint32(12, 1440, false);
    new DataView(ispe.buffer).setUint32(16, 810, false);

    const ipco = new Uint8Array(8 + ispe.length);
    new DataView(ipco.buffer).setUint32(0, ipco.length, false);
    ipco.set([0x69, 0x70, 0x63, 0x6f], 4);
    ipco.set(ispe, 8);

    const iprp = new Uint8Array(8 + ipco.length);
    new DataView(iprp.buffer).setUint32(0, iprp.length, false);
    iprp.set([0x69, 0x70, 0x72, 0x70], 4);
    iprp.set(ipco, 8);

    const meta = new Uint8Array(12 + iprp.length);
    new DataView(meta.buffer).setUint32(0, meta.length, false);
    meta.set([0x6d, 0x65, 0x74, 0x61], 4);
    meta.set(iprp, 12);

    const ftyp = new Uint8Array(16);
    new DataView(ftyp.buffer).setUint32(0, 16, false);
    ftyp.set([0x66, 0x74, 0x79, 0x70, 0x61, 0x76, 0x69, 0x66], 4); // 'ftypavif'

    const avif = new Uint8Array(ftyp.length + meta.length);
    avif.set(ftyp, 0);
    avif.set(meta, ftyp.length);
    assert.deepEqual(parseImageDimensions(avif), {
      width: 1440,
      height: 810,
      format: 'avif',
    });

    // Unrecognized bytes -> null
    assert.equal(
      parseImageDimensions(
        new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]),
      ),
      null,
    );
  });

  it('25. probeTrendCoverImage & resolveTrendCoverImage enforce Range probe, 416 fallback, narrow rejection, conservative degradation, and SSRF guard', async () => {
    const hdPng = makeMockPngBytes(1600, 900);
    const narrowPng = makeMockPngBytes(800, 450);

    // 1. 416 Range Not Satisfiable degrades cleanly to truncated GET without Range header
    const rangeHeadersSeen: Array<string | null> = [];
    const fetch416Fallback = withDohMock(
      async (_input, init) => {
        const range = new Headers(init?.headers).get('range');
        rangeHeadersSeen.push(range);
        if (range) {
          return new Response('Range Not Satisfiable', { status: 416 });
        }
        return new Response(hdPng, {
          status: 200,
          headers: { 'content-type': 'image/png' },
        });
      },
      undefined,
      { mockHdCdnImages: false },
    );
    const res416 = await probeTrendCoverImage(
      'https://images.example.org/416-fallback.png',
      { fetchImpl: fetch416Fallback },
    );
    assert.equal(res416.ok, true);
    assert.equal(res416.isHdCover, true);
    assert.equal(res416.width, 1600);
    assert.equal(res416.reason, 'hd_verified');
    assert.equal(rangeHeadersSeen.length, 2);
    assert.equal(rangeHeadersSeen[0], 'bytes=0-65535');
    assert.equal(rangeHeadersSeen[1], null);

    // 2. First candidate returns real width 800px (<1200) -> rejected; second candidate returns 1600px -> wins
    const fetchNarrowThenHd = withDohMock(
      async (input) => {
        const url = typeof input === 'string' ? input : input.toString();
        if (url === 'https://news.example.org/a') {
          return new Response(
            '<html><head><meta property="og:image" content="https://img.example.org/small.png"></head></html>',
            { status: 200, headers: { 'content-type': 'text/html' } },
          );
        }
        if (url === 'https://news.example.org/b') {
          return new Response(
            '<html><head><meta property="og:image" content="https://img.example.org/big.png"></head></html>',
            { status: 200, headers: { 'content-type': 'text/html' } },
          );
        }
        if (url === 'https://img.example.org/small.png') {
          return new Response(narrowPng, {
            status: 206,
            headers: { 'content-type': 'image/png' },
          });
        }
        if (url === 'https://img.example.org/big.png') {
          return new Response(hdPng, {
            status: 206,
            headers: { 'content-type': 'image/png' },
          });
        }
        return new Response('Not Found', { status: 404 });
      },
      undefined,
      { mockHdCdnImages: false },
    );
    const resolvedFallback = await resolveTrendCoverImage(
      {
        picture: '',
        newsItems: [
          {
            title: 'A',
            url: 'https://news.example.org/a',
            source: 'A',
            snippet: '',
            picture: '',
          },
          {
            title: 'B',
            url: 'https://news.example.org/b',
            source: 'B',
            snippet: '',
            picture: '',
          },
        ],
      },
      { fetchImpl: fetchNarrowThenHd },
    );
    assert.equal(resolvedFallback.imageUrl, 'https://img.example.org/big.png');
    assert.equal(resolvedFallback.isHdCover, true);

    // 3. Non-image Content-Type (text/html) -> rejected
    const fetchNonImage = withDohMock(
      async () =>
        new Response('<html>blocked</html>', {
          status: 200,
          headers: { 'content-type': 'text/html' },
        }),
      undefined,
      { mockHdCdnImages: false },
    );
    const nonImgRes = await probeTrendCoverImage(
      'https://img.example.org/not-an-image.jpg',
      { fetchImpl: fetchNonImage },
    );
    assert.equal(nonImgRes.ok, false);
    assert.equal(nonImgRes.isHdCover, false);
    assert.equal(nonImgRes.reason, 'invalid_content_type');

    // 4. Unsupported binary format (GIF) -> conservative degradation (isHdCover: false)
    const fetchGif = withDohMock(
      async () =>
        new Response(new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]), {
          status: 200,
          headers: { 'content-type': 'image/gif' },
        }),
      undefined,
      { mockHdCdnImages: false },
    );
    const gifRes = await probeTrendCoverImage(
      'https://img.example.org/anim.gif',
      { fetchImpl: fetchGif },
    );
    assert.equal(gifRes.ok, false);
    assert.equal(gifRes.isHdCover, false);
    assert.equal(gifRes.reason, 'unparseable_dimensions');

    // 5. Short timeout -> conservative degradation without throwing or falsely marking HD
    const fetchHang = withDohMock(
      async (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener(
            'abort',
            () => {
              const err = new Error('Aborted');
              err.name = 'AbortError';
              reject(err);
            },
            { once: true },
          );
        }),
      undefined,
      { mockHdCdnImages: false },
    );
    const timeoutRes = await probeTrendCoverImage(
      'https://img.example.org/hang.png',
      { fetchImpl: fetchHang, timeoutMs: 80 },
    );
    assert.equal(timeoutRes.ok, false);
    assert.equal(timeoutRes.isHdCover, false);
    assert.equal(timeoutRes.reason, 'timeout_or_network');

    // 6. Anti-SSRF: private IP redirect target is blocked
    const fetchSsrfRedirect = withDohMock(
      async () =>
        new Response(null, {
          status: 302,
          headers: { location: 'https://127.0.0.1/secret.png' },
        }),
      undefined,
      { mockHdCdnImages: false },
    );
    const ssrfRes = await probeTrendCoverImage(
      'https://img.example.org/redirect-private.png',
      { fetchImpl: fetchSsrfRedirect },
    );
    assert.equal(ssrfRes.ok, false);
    assert.equal(ssrfRes.isHdCover, false);
    assert.equal(ssrfRes.reason, 'invalid_url');
  });

  it('26. runTrendsSync writes post_links with domain_reversed in publish batch and triggers clean up on delete', async () => {
    const slugTag = `post-links-sync-${Date.now()}`;
    const rssXml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:ht="https://trends.google.com/trending/rss">
  <channel>
    <item>
      <title>OpenAI ${slugTag}</title>
      <ht:approx_traffic>50,000+</ht:approx_traffic>
      <ht:news_item>
        <ht:news_item_title>OpenAI releases ${slugTag} benchmark report</ht:news_item_title>
        <ht:news_item_url>https://tech.reuters.example.com/ai/${slugTag}</ht:news_item_url>
        <ht:news_item_source>Reuters Tech</ht:news_item_source>
      </ht:news_item>
    </item>
  </channel>
</rss>`;

    const preparedSqls: string[] = [];
    const spyDb = new Proxy(db, {
      get(target, prop) {
        if (prop === 'prepare') {
          return (sql: string) => {
            preparedSqls.push(sql);
            return target.prepare(sql);
          };
        }
        const value = Reflect.get(target, prop);
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });

    const fetchImpl = withDohMock(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === `https://tech.reuters.example.com/ai/${slugTag}`) {
        return new Response(
          `<html><head><meta property="og:image" content="https://cdn.example.com/${slugTag}.jpg"></head></html>`,
          { status: 200, headers: { 'content-type': 'text/html' } },
        );
      }
      return new Response('Not Found', { status: 404 });
    });

    const res = await runTrendsSync(spyDb, {
      triggerSource: 'manual',
      force: true,
      publishPosts: true,
      geo: 'US',
      maxPostsPerRun: 1,
      filterMode: 'tech_only',
      now: new Date('2026-12-28T14:00:00.000Z'),
      rssXmlOverride: rssXml,
      fetchImpl,
    });

    assert.equal(res.run.status, 'success');
    assert.equal(res.run.publishedCount, 1);
    assert.equal(res.publishedPostIds.length, 1);

    const postId = res.publishedPostIds[0];
    createdPostIds.push(postId);

    assert.ok(
      preparedSqls.some((sql) =>
        /INSERT\s+OR\s+IGNORE\s+INTO\s+post_links\b/i.test(sql),
      ),
      'Expected runTrendsSync publish batch to prepare INSERT OR IGNORE INTO post_links via buildInsertPostLinksStatements',
    );

    const linkRows = await db
      .prepare(
        `SELECT domain_lower, domain_reversed, url
         FROM post_links
         WHERE post_id = ?
         ORDER BY url`,
      )
      .bind(postId)
      .all<{ domain_lower: string; domain_reversed: string; url: string }>();

    assert.deepEqual(linkRows.results, [
      {
        domain_lower: 'tech.reuters.example.com',
        domain_reversed: 'com.example.reuters.tech',
        url: `https://tech.reuters.example.com/ai/${slugTag}`,
      },
    ]);

    // Deleting the published post cleans up post_links via trg_post_links_ad
    await db.prepare('DELETE FROM posts WHERE id = ?').bind(postId).run();
    const afterDelete = await db
      .prepare('SELECT COUNT(*) AS cnt FROM post_links WHERE post_id = ?')
      .bind(postId)
      .first<{ cnt: number }>();
    assert.equal(Number(afterDelete?.cnt ?? -1), 0);
  });
});
