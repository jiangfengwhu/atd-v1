import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import {
  extractEntitySearchTerm,
  searchRoutes,
  truncateUtf8Bytes,
} from '../src/routes/search';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/search', searchRoutes);

describe('Unified multi-entity search API (/api/search)', () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy<AppEnv['Bindings']>>>;
  let db: D1Database;
  let env: AppEnv['Bindings'];

  const suffix = crypto.randomUUID().slice(0, 8);
  const keyword = `nebula${suffix}`;

  const viewerId = `srch_viewer_${suffix}`;
  const creatorId = `srch_creator_${suffix}`;
  const blockedByViewerId = `srch_blocked_a_${suffix}`;
  const blockerOfViewerId = `srch_blocked_b_${suffix}`;
  const bannedUserId = `srch_banned_${suffix}`;

  const viewerToken = `tok_srch_viewer_${suffix}`;
  const publicListId = `srch_pub_list_${suffix}`;
  const privateListId = `srch_priv_list_${suffix}`;
  const unlistedListId = `srch_unlisted_list_${suffix}`;
  const blockedListId = `srch_blocked_list_${suffix}`;
  const activePackId = `srch_pack_${suffix}`;
  const blockedPackId = `srch_blocked_pack_${suffix}`;
  const topicTag = `${keyword}topic`;
  const postId = `srch_post_${suffix}`;

  const createdUserIds = [
    viewerId,
    creatorId,
    blockedByViewerId,
    blockerOfViewerId,
    bannedUserId,
  ];
  const createdListIds = [
    publicListId,
    privateListId,
    unlistedListId,
    blockedListId,
  ];
  const createdPackIds = [activePackId, blockedPackId];

  function authedHeaders(token?: string): Record<string, string> {
    const headers: Record<string, string> = {};
    if (token) {
      headers.Cookie = `${USER_SESSION_COOKIE}=${token}`;
    }
    return headers;
  }

  async function seedUser(options: {
    id: string;
    nickname: string;
    status?: 'active' | 'banned';
    sessionToken?: string;
    followersCount?: number;
  }) {
    const nowIso = new Date().toISOString();
    const stmts = [
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, status, followers_count, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          options.id,
          `${options.id}@example.com`,
          options.nickname,
          options.nickname.toLowerCase(),
          options.id,
          options.status ?? 'active',
          options.followersCount ?? 10,
          nowIso,
          nowIso,
        ),
    ];
    if (options.sessionToken) {
      const tokenHash = await sha256Hex(options.sessionToken);
      const expiresAt = new Date(Date.now() + 7 * 86400_000).toISOString();
      stmts.push(
        db
          .prepare(
            `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
             VALUES (?, ?, ?, ?, ?)`,
          )
          .bind(crypto.randomUUID(), options.id, tokenHash, expiresAt, nowIso),
      );
    }
    await db.batch(stmts);
  }

  before(async () => {
    proxy = await getPlatformProxy<AppEnv['Bindings']>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    db = proxy.env.DB;
    env = proxy.env;

    await seedUser({
      id: viewerId,
      nickname: `Viewer_${suffix}`,
      sessionToken: viewerToken,
    });
    await seedUser({
      id: creatorId,
      nickname: `${keyword}Creator`,
      followersCount: 42,
    });
    await seedUser({
      id: blockedByViewerId,
      nickname: `${keyword}BlockedByMe`,
      followersCount: 30,
    });
    await seedUser({
      id: blockerOfViewerId,
      nickname: `${keyword}BlockedMe`,
      followersCount: 35,
    });
    await seedUser({
      id: bannedUserId,
      nickname: `${keyword}BannedUser`,
      status: 'banned',
      followersCount: 99,
    });

    const nowIso = new Date().toISOString();

    await db.batch([
      // Bidirectional blocks involving viewer
      db
        .prepare(
          'INSERT INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(viewerId, blockedByViewerId, nowIso),
      db
        .prepare(
          'INSERT INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(blockerOfViewerId, viewerId, nowIso),
      // Topic stats entry
      db
        .prepare(
          `INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at)
           VALUES (?, 12, 88.5, ?)`,
        )
        .bind(topicTag, nowIso),
      // Public, private, unlisted, and blocked-owner lists
      db
        .prepare(
          `INSERT INTO user_lists (id, owner_id, name, description, visibility, created_at, updated_at)
           VALUES (?, ?, ?, ?, 'public', ?, ?)`,
        )
        .bind(
          publicListId,
          creatorId,
          `${keyword} 精选列表`,
          `关于 ${keyword} 的公开策展列表`,
          nowIso,
          nowIso,
        ),
      db
        .prepare(
          `INSERT INTO user_lists (id, owner_id, name, description, visibility, created_at, updated_at)
           VALUES (?, ?, ?, ?, 'private', ?, ?)`,
        )
        .bind(
          privateListId,
          creatorId,
          `${keyword} 私密列表`,
          '仅本人可见',
          nowIso,
          nowIso,
        ),
      db
        .prepare(
          `INSERT INTO user_lists (id, owner_id, name, description, visibility, created_at, updated_at)
           VALUES (?, ?, ?, ?, 'unlisted', ?, ?)`,
        )
        .bind(
          unlistedListId,
          creatorId,
          `${keyword} 未列出列表`,
          '仅链接可见',
          nowIso,
          nowIso,
        ),
      db
        .prepare(
          `INSERT INTO user_lists (id, owner_id, name, description, visibility, created_at, updated_at)
           VALUES (?, ?, ?, ?, 'public', ?, ?)`,
        )
        .bind(
          blockedListId,
          blockedByViewerId,
          `${keyword} 被拉黑列表`,
          '不应被拉黑者搜到',
          nowIso,
          nowIso,
        ),
      // Starter packs (active & blocked)
      db
        .prepare(
          `INSERT INTO starter_packs (id, owner_id, title, description, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          activePackId,
          creatorId,
          `${keyword} 开发者关注包`,
          `探索 ${keyword} 生态的核心作者`,
          nowIso,
          nowIso,
        ),
      db
        .prepare(
          `INSERT INTO starter_pack_members (pack_id, member_user_id, added_at)
           VALUES (?, ?, ?)`,
        )
        .bind(activePackId, creatorId, nowIso),
      db
        .prepare(
          `INSERT INTO starter_packs (id, owner_id, title, description, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          blockedPackId,
          blockerOfViewerId,
          `${keyword} 屏蔽关注包`,
          '被拉黑者创建的关注包',
          nowIso,
          nowIso,
        ),
      db
        .prepare(
          `INSERT INTO starter_pack_members (pack_id, member_user_id, added_at)
           VALUES (?, ?, ?)`,
        )
        .bind(blockedPackId, creatorId, nowIso),
      // Public post matching keyword
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, visibility, language, created_at, updated_at)
           VALUES (?, ?, ?, 'public', 'zh', ?, ?)`,
        )
        .bind(
          postId,
          creatorId,
          `分享 ${keyword} 统一多实体搜索的架构实践 #${topicTag}`,
          nowIso,
          nowIso,
        ),
    ]);
  });

  after(async () => {
    try {
      if (db) {
        const userPlaceholders = createdUserIds.map(() => '?').join(', ');
        const listPlaceholders = createdListIds.map(() => '?').join(', ');
        const packPlaceholders = createdPackIds.map(() => '?').join(', ');
        await db.batch([
          db.prepare('DELETE FROM posts WHERE id = ?').bind(postId),
          db.prepare('DELETE FROM topic_stats WHERE tag = ?').bind(topicTag),
          db
            .prepare(
              `DELETE FROM starter_pack_members WHERE pack_id IN (${packPlaceholders})`,
            )
            .bind(...createdPackIds),
          db
            .prepare(
              `DELETE FROM starter_packs WHERE id IN (${packPlaceholders})`,
            )
            .bind(...createdPackIds),
          db
            .prepare(`DELETE FROM user_lists WHERE id IN (${listPlaceholders})`)
            .bind(...createdListIds),
          db
            .prepare(
              `DELETE FROM user_blocks WHERE blocker_id IN (${userPlaceholders}) OR blocked_id IN (${userPlaceholders})`,
            )
            .bind(...createdUserIds, ...createdUserIds),
          db
            .prepare(
              `DELETE FROM sessions WHERE user_id IN (${userPlaceholders})`,
            )
            .bind(...createdUserIds),
          db
            .prepare(`DELETE FROM users WHERE id IN (${userPlaceholders})`)
            .bind(...createdUserIds),
        ]);
      }
    } finally {
      if (proxy) {
        await proxy.dispose();
      }
    }
  });

  it('helper functions truncate UTF-8 safely and strip post operators', () => {
    assert.equal(
      truncateUtf8Bytes('你好世界测试字符串超长内容', 12),
      '你好世界',
    );
    assert.equal(
      extractEntitySearchTerm('react from:alice since:2026-01-01 lang:en'),
      'react',
    );
    assert.equal(extractEntitySearchTerm('from:alice lang:zh'), '');
  });

  it('returns aggregated results for all 5 entity types in type=all mode and enforces visibility + block rules', async () => {
    const res = await app.fetch(
      new Request(
        `http://localhost/api/search?q=${encodeURIComponent(keyword)}&type=all&limit=5`,
        { headers: authedHeaders(viewerToken) },
      ),
      env,
    );
    assert.equal(res.status, 200);
    const data = (await res.json()) as {
      type: string;
      sections: {
        posts: {
          items: Array<{ id: string }>;
          total: number;
          hasMore: boolean;
        };
        users: {
          items: Array<{ id: string }>;
          total: number;
          hasMore: boolean;
        };
        topics: {
          items: Array<{ tag: string }>;
          total: number;
          hasMore: boolean;
        };
        lists: {
          items: Array<{ id: string }>;
          total: number;
          hasMore: boolean;
        };
        starter_packs: {
          items: Array<{ id: string; previewMembers: Array<{ id: string }> }>;
          total: number;
          hasMore: boolean;
        };
      };
    };

    assert.equal(data.type, 'all');

    // Users: creator present; banned, blocked-by-viewer, and blocker-of-viewer excluded
    const userIds = data.sections.users.items.map((u) => u.id);
    assert.ok(userIds.includes(creatorId), 'active creator should be returned');
    assert.ok(!userIds.includes(bannedUserId), 'banned user must be excluded');
    assert.ok(
      !userIds.includes(blockedByViewerId),
      'user blocked by viewer must be excluded',
    );
    assert.ok(
      !userIds.includes(blockerOfViewerId),
      'user who blocked viewer must be excluded',
    );

    // Topics
    const tags = data.sections.topics.items.map((t) => t.tag);
    assert.ok(tags.includes(topicTag), 'matching topic should be returned');

    // Public lists: only public & non-blocked list returned
    const listIds = data.sections.lists.items.map((l) => l.id);
    assert.ok(listIds.includes(publicListId), 'public list should be returned');
    assert.ok(
      !listIds.includes(privateListId),
      'private list must never be returned',
    );
    assert.ok(
      !listIds.includes(unlistedListId),
      'unlisted list must never be returned',
    );
    assert.ok(
      !listIds.includes(blockedListId),
      'blocked user list must be excluded',
    );

    // Starter packs: active creator pack present with preview members; blocked pack excluded
    const packIds = data.sections.starter_packs.items.map((p) => p.id);
    assert.ok(packIds.includes(activePackId), 'active pack should be returned');
    assert.ok(
      !packIds.includes(blockedPackId),
      'blocked user starter pack must be excluded',
    );
    const matchedPack = data.sections.starter_packs.items.find(
      (p) => p.id === activePackId,
    );
    assert.ok(
      matchedPack && matchedPack.previewMembers.length > 0,
      'starter pack should include preview members',
    );

    // Posts
    const postIds = data.sections.posts.items.map((p) => p.id);
    assert.ok(postIds.includes(postId), 'matching post should be returned');

    // Bounded LIMIT+1 counts: under-limit results must report exact total and hasMore=false
    assert.equal(data.sections.users.hasMore, false);
    assert.equal(data.sections.users.total, data.sections.users.items.length);
    assert.equal(data.sections.topics.hasMore, false);
    assert.equal(data.sections.topics.total, data.sections.topics.items.length);
    assert.equal(data.sections.lists.hasMore, false);
    assert.equal(data.sections.lists.total, data.sections.lists.items.length);
    assert.equal(data.sections.starter_packs.hasMore, false);
    assert.equal(
      data.sections.starter_packs.total,
      data.sections.starter_packs.items.length,
    );
  });

  it('supports single-entity pagination and structured post filters', async () => {
    const res = await app.fetch(
      new Request(
        `http://localhost/api/search?q=${encodeURIComponent(keyword)}&type=posts&lang=zh&limit=1&page=1`,
        { headers: authedHeaders(viewerToken) },
      ),
      env,
    );
    assert.equal(res.status, 200);
    const data = (await res.json()) as {
      type: string;
      items: Array<{ id: string }>;
      total: number;
      hasMore: boolean;
      limit: number;
      offset: number;
    };
    assert.equal(data.type, 'posts');
    assert.equal(data.limit, 1);
    assert.equal(data.offset, 0);
    assert.ok(data.items.some((p) => p.id === postId));

    // Language filter mismatch returns 0 posts
    const enRes = await app.fetch(
      new Request(
        `http://localhost/api/search?q=${encodeURIComponent(keyword)}&type=posts&lang=en`,
        { headers: authedHeaders(viewerToken) },
      ),
      env,
    );
    assert.equal(enRes.status, 200);
    const enData = (await enRes.json()) as { items: unknown[]; total: number };
    assert.equal(enData.total, 0);
    assert.equal(enData.items.length, 0);
  });

  it('escapes LIKE wildcards and handles long UTF-8 queries without D1 errors', async () => {
    const wildcardRes = await app.fetch(
      new Request(
        `http://localhost/api/search?q=${encodeURIComponent('%_\\')}&type=users`,
        { headers: authedHeaders(viewerToken) },
      ),
      env,
    );
    assert.equal(wildcardRes.status, 200);
    const wildcardData = (await wildcardRes.json()) as {
      items: Array<{ id: string }>;
    };
    assert.ok(
      !wildcardData.items.some((u) => u.id === creatorId),
      'LIKE wildcards must be escaped and not match normal nicknames',
    );

    const longCjk =
      '人工智能大模型前端架构分布式系统全栈开发云原生容器编排微服务可观测性测试';
    const longRes = await app.fetch(
      new Request(
        `http://localhost/api/search?q=${encodeURIComponent(longCjk)}&type=all`,
      ),
      env,
    );
    assert.equal(longRes.status, 200);
  });

  it('validates invalid query parameters with HTTP 400', async () => {
    const badType = await app.fetch(
      new Request('http://localhost/api/search?q=test&type=invalid'),
      env,
    );
    assert.equal(badType.status, 400);

    const badLimit = await app.fetch(
      new Request('http://localhost/api/search?q=test&type=all&limit=99'),
      env,
    );
    assert.equal(badLimit.status, 400);

    const badPage = await app.fetch(
      new Request('http://localhost/api/search?q=test&type=users&page=0'),
      env,
    );
    assert.equal(badPage.status, 400);
  });

  it('serves lightweight user & topic suggestions and respects block/ban filters', async () => {
    const res = await app.fetch(
      new Request(
        `http://localhost/api/search/suggestions?q=${encodeURIComponent(keyword)}&limit=4`,
        { headers: authedHeaders(viewerToken) },
      ),
      env,
    );
    assert.equal(res.status, 200);
    const data = (await res.json()) as {
      users: Array<{ id: string }>;
      topics: Array<{ tag: string }>;
    };
    assert.ok(data.users.some((u) => u.id === creatorId));
    assert.ok(!data.users.some((u) => u.id === blockedByViewerId));
    assert.ok(!data.users.some((u) => u.id === blockerOfViewerId));
    assert.ok(!data.users.some((u) => u.id === bannedUserId));
    assert.ok(data.topics.some((t) => t.tag === topicTag));
  });
});
