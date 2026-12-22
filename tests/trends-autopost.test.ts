import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { sha256Hex } from '../src/lib/crypto';
import { resolveMentionedUsers } from '../src/lib/mentions';
import {
  isOfficialAccountEmail,
  isOfficialUserId,
  isReservedOfficialNickname,
  OFFICIAL_FEEDBACK_USER_ID,
  OFFICIAL_TRENDS_EMAIL,
  OFFICIAL_TRENDS_NICKNAME,
  OFFICIAL_TRENDS_USER_ID,
} from '../src/lib/official';
import {
  buildTrendPostDraft,
  parseGoogleTrendsRss,
  runTrendsSync,
  scoreAndFilterTrendItems,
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
    await db
      .prepare(
        `INSERT INTO admin_sessions (id, token_hash, expires_at, created_at)
         VALUES (?, ?, '2030-01-01T00:00:00.000Z', ?)`,
      )
      .bind(crypto.randomUUID(), tokenHash, nowIso)
      .run();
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
        `SELECT u.id, u.email, u.nickname, oa.handle, oa.badge_label, oa.is_feedback_account
         FROM users u
         JOIN official_accounts oa ON oa.user_id = u.id
         WHERE u.id = ?`,
      )
      .bind(OFFICIAL_TRENDS_USER_ID)
      .first<{
        id: string;
        email: string;
        nickname: string;
        handle: string;
        badge_label: string;
        is_feedback_account: number;
      }>();

    assert.ok(row, 'official_trends account should exist from migration 0011');
    assert.equal(row.nickname, OFFICIAL_TRENDS_NICKNAME);
    assert.equal(row.email, OFFICIAL_TRENDS_EMAIL);
    assert.equal(row.badge_label, '官方');
    assert.equal(row.is_feedback_account, 0);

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
    assert.ok(draft.tags.length >= 2 && draft.tags.length <= 8);
    for (const tag of draft.tags) {
      assert.ok(tag.length >= 1 && tag.length <= 20);
    }
  });

  it('3. Idempotent sync: second run on same RSS creates zero duplicate posts and preserves topic_stats accuracy', async () => {
    const fixedNow = new Date('2026-12-22T09:00:00.000Z');
    const first = await runTrendsSync(db, {
      triggerSource: 'cron',
      geo: 'US',
      maxPostsPerRun: 2,
      filterMode: 'tech_only',
      now: fixedNow,
      rssXmlOverride: makeSampleRssXml(false),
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
    assert.ok(postTags.includes('热点观察'));

    const tagStatBefore = await db
      .prepare('SELECT posts_count, heat_score FROM topic_stats WHERE tag = ?')
      .bind('热点观察')
      .first<{ posts_count: number; heat_score: number }>();
    assert.ok(tagStatBefore);
    assert.ok(tagStatBefore.posts_count >= 2);

    // Second run with boosted traffic on same trends -> 0 new posts, 3 updated topics
    const second = await runTrendsSync(db, {
      triggerSource: 'cron',
      geo: 'US',
      maxPostsPerRun: 2,
      filterMode: 'tech_only',
      now: new Date('2026-12-22T11:00:00.000Z'),
      rssXmlOverride: makeSampleRssXml(true),
    });

    assert.equal(second.run.status, 'success');
    assert.equal(second.run.publishedCount, 0);
    assert.equal(second.run.updatedCount, 3);
    assert.equal(second.publishedPostIds.length, 0);

    const tagStatAfter = await db
      .prepare('SELECT posts_count, heat_score FROM topic_stats WHERE tag = ?')
      .bind('热点观察')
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
    assert.ok(returnedTags.includes('热点观察'));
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
    assert.match(indexTs, /ctx\.waitUntil\(/);
    assert.match(indexTs, /runTrendsSync\(/);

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
    };
    assert.equal(statusJson.config.geo, 'JP');
    assert.ok(statusJson.recentRuns.length >= 3);
    assert.ok(statusJson.recentTopics.length >= 3);
    assert.ok(statusJson.stats.totalPublished >= 2);
  });
});
