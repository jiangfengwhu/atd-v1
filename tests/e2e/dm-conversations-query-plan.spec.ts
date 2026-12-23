import fs from 'node:fs';
import path from 'node:path';
import { type APIRequestContext, expect, test } from '@playwright/test';
import {
  buildConversationKey,
  DM_CONVERSATIONS_QUERY,
} from '../../src/routes/messages';

interface SqliteStatement {
  all(...params: unknown[]): Array<Record<string, unknown>>;
  get(...params: unknown[]): Record<string, unknown> | undefined;
  run(...params: unknown[]): unknown;
}

interface SqliteDatabase {
  exec(sql: string): void;
  prepare(sql: string): SqliteStatement;
  close(): void;
}

async function openInMemorySqlite(): Promise<SqliteDatabase> {
  const specifier = `node:${'sqlite'}`;
  const mod = (await import(specifier)) as {
    DatabaseSync: new (filename: string) => SqliteDatabase;
  };
  return new mod.DatabaseSync(':memory:');
}

function applyAllMigrations(db: SqliteDatabase): void {
  const migrationsDir = path.resolve(process.cwd(), 'migrations');
  const files = fs
    .readdirSync(migrationsDir)
    .filter((file) => file.endsWith('.sql'))
    .sort();

  for (const file of files) {
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    db.exec(sql);
  }
}

function explainQueryPlan(
  db: SqliteDatabase,
  sql: string,
  params: unknown[],
): string[] {
  const rows = db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all(...params);
  return rows.map((row) => String(row.detail ?? ''));
}

function makeEmail(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}-${Date.now()}-${rand}@example.com`;
}

async function loginUser(
  request: APIRequestContext,
  email: string,
  nickname: string,
): Promise<{ id: string; email: string; nickname: string }> {
  const sendRes = await request.post('/api/auth/send-code', {
    data: { email },
  });
  expect(sendRes.status()).toBe(200);
  const sendJson = await sendRes.json();
  expect(sendJson.devCode).toMatch(/^\d{6}$/);

  const verifyRes = await request.post('/api/auth/verify-code', {
    data: { email, code: sendJson.devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
  const verifyJson = await verifyRes.json();
  expect(verifyJson.ok).toBe(true);
  return verifyJson.user;
}

test.describe('DM conversations SQL covering-index aggregation regression suite', () => {
  test('EXPLAIN QUERY PLAN uses covering indexes for both UNION ALL branches and PK lookups for joins', async () => {
    const db = await openInMemorySqlite();
    try {
      applyAllMigrations(db);

      const plan = explainQueryPlan(db, DM_CONVERSATIONS_QUERY, [
        'u-self',
        'u-self',
        'u-self',
        50,
        0,
      ]);
      const joined = plan.join('\n');

      // Both UNION ALL branches must use indexed lookups on direct_messages (no full table scan)
      expect(joined).toMatch(
        /SEARCH direct_messages USING (?:COVERING )?INDEX idx_dm_sender_conv_created \(sender_id=\?\)/,
      );
      expect(joined).toMatch(
        /SEARCH direct_messages USING (?:COVERING )?INDEX idx_dm_receiver_conv_created \(receiver_id=\?\)/,
      );

      // Winning rows must join via primary key lookups
      expect(joined).toContain(
        'SEARCH dm USING INDEX sqlite_autoindex_direct_messages_1 (id=?)',
      );
      expect(joined).toContain(
        'SEARCH dmps USING INDEX sqlite_autoindex_direct_message_post_shares_1 (message_id=?) LEFT-JOIN',
      );
      expect(joined).toContain(
        'SEARCH u USING INDEX sqlite_autoindex_users_1 (id=?)',
      );
      expect(joined).toContain(
        'SEARCH up USING INDEX sqlite_autoindex_user_profiles_1 (user_id=?) LEFT-JOIN',
      );

      // No full table scans on base tables
      for (const line of plan) {
        expect(line).not.toMatch(
          /^SCAN\s+(direct_messages|dm|direct_message_post_shares|dmps|users|u|user_profiles|up)(\b|$)/i,
        );
      }
    } finally {
      db.close();
    }
  });

  test('SQL aggregation handles >100 peers, same-millisecond timestamp ties, shared posts, and missing peers', async () => {
    const db = await openInMemorySqlite();
    try {
      applyAllMigrations(db);

      const now = '2026-01-01T00:00:00.000Z';
      const insertUser = db.prepare(
        'INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
      );
      const insertProfile = db.prepare(
        'INSERT INTO user_profiles (user_id, avatar_url, bio, updated_at) VALUES (?, ?, ?, ?)',
      );
      const insertDm = db.prepare(
        'INSERT INTO direct_messages (id, conversation_key, sender_id, receiver_id, content, is_read, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      );
      const insertShare = db.prepare(
        'INSERT INTO direct_message_post_shares (message_id, post_id, created_at) VALUES (?, ?, ?)',
      );

      insertUser.run(
        'u-main',
        'main@example.com',
        'MainUser',
        'seed-main',
        now,
        now,
      );

      // 1) >100 peers (120 distinct peers) — previously risked D1 bind-parameter limits with IN (...)
      const peerCount = 120;
      const baseMs = Date.parse('2026-02-01T00:00:00.000Z');
      for (let i = 1; i <= peerCount; i += 1) {
        const peerId = `u-peer-${String(i).padStart(3, '0')}`;
        insertUser.run(
          peerId,
          `${peerId}@example.com`,
          `Peer ${i}`,
          `seed-${i}`,
          now,
          now,
        );
        if (i % 2 === 0) {
          insertProfile.run(peerId, `/api/uploads/a-${i}.png`, `Bio ${i}`, now);
        }

        const convKey = buildConversationKey('u-main', peerId);
        const t1 = new Date(baseMs + i * 10_000).toISOString();
        const t2 = new Date(baseMs + i * 10_000 + 5_000).toISOString();

        // Older sent message
        insertDm.run(`m-${i}-1`, convKey, 'u-main', peerId, `Sent ${i}`, 0, t1);
        // Newer received message (unread when i % 3 === 0)
        const isRead = i % 3 === 0 ? 0 : 1;
        insertDm.run(
          `m-${i}-2`,
          convKey,
          peerId,
          'u-main',
          `Recv ${i}`,
          isRead,
          t2,
        );
      }

      // 2) Same-millisecond timestamp tie-breaking within a conversation
      const tiePeerId = 'u-tie-peer';
      insertUser.run(
        tiePeerId,
        'tie@example.com',
        'TiePeer',
        'seed-tie',
        now,
        now,
      );
      const tieConvKey = buildConversationKey('u-main', tiePeerId);
      const tieTs = '2026-03-01T12:00:00.500Z';
      insertDm.run(
        'msg-a',
        tieConvKey,
        'u-main',
        tiePeerId,
        'First tie',
        0,
        tieTs,
      );
      insertDm.run(
        'msg-z',
        tieConvKey,
        tiePeerId,
        'u-main',
        'Winning tie',
        0,
        tieTs,
      );
      insertDm.run(
        'msg-m',
        tieConvKey,
        tiePeerId,
        'u-main',
        'Middle tie',
        0,
        tieTs,
      );

      // 3) Shared post on latest message vs older message
      const sharePeerLatest = 'u-share-latest';
      insertUser.run(
        sharePeerLatest,
        'share-latest@example.com',
        'ShareLatest',
        'seed-sl',
        now,
        now,
      );
      const slConvKey = buildConversationKey('u-main', sharePeerLatest);
      insertDm.run(
        'msg-sl-1',
        slConvKey,
        'u-main',
        sharePeerLatest,
        'Plain earlier',
        1,
        '2026-03-02T00:00:00.000Z',
      );
      insertDm.run(
        'msg-sl-2',
        slConvKey,
        sharePeerLatest,
        'u-main',
        'Check this post',
        0,
        '2026-03-02T00:01:00.000Z',
      );
      insertShare.run(
        'msg-sl-2',
        'post-shared-123',
        '2026-03-02T00:01:00.000Z',
      );

      const sharePeerOlder = 'u-share-older';
      insertUser.run(
        sharePeerOlder,
        'share-older@example.com',
        'ShareOlder',
        'seed-so',
        now,
        now,
      );
      const soConvKey = buildConversationKey('u-main', sharePeerOlder);
      insertDm.run(
        'msg-so-1',
        soConvKey,
        sharePeerOlder,
        'u-main',
        'Older shared post',
        0,
        '2026-03-02T00:02:00.000Z',
      );
      insertShare.run('msg-so-1', 'post-old-456', '2026-03-02T00:02:00.000Z');
      insertDm.run(
        'msg-so-2',
        soConvKey,
        'u-main',
        sharePeerOlder,
        'Newer plain reply',
        0,
        '2026-03-02T00:03:00.000Z',
      );

      // 4) Missing peer user (must be filtered by INNER JOIN users)
      const ghostConvKey = buildConversationKey('u-main', 'u-deleted-ghost');
      insertDm.run(
        'msg-ghost-1',
        ghostConvKey,
        'u-deleted-ghost',
        'u-main',
        'Ghost message',
        0,
        '2026-03-03T00:00:00.000Z',
      );

      const rows = db
        .prepare(DM_CONVERSATIONS_QUERY)
        .all('u-main', 'u-main', 'u-main', 200, 0);

      // 120 + tiePeer + sharePeerLatest + sharePeerOlder = 123 (ghost excluded)
      expect(rows).toHaveLength(123);
      expect(Number(rows[0].total_conversations)).toBe(123);
      // Unread across all 123 valid peers (40 + 2 + 1 + 1 = 44; ghost excluded)
      expect(Number(rows[0].total_unread)).toBe(44);
      expect(rows.some((r) => r.peer_id === 'u-deleted-ghost')).toBe(false);

      // Bounded page still reports full total_unread and total_conversations via window functions
      const firstPage = db
        .prepare(DM_CONVERSATIONS_QUERY)
        .all('u-main', 'u-main', 'u-main', 10, 0);
      expect(firstPage).toHaveLength(10);
      expect(Number(firstPage[0].total_conversations)).toBe(123);
      expect(Number(firstPage[0].total_unread)).toBe(44);

      // Newest first: sharePeerOlder (00:03) -> sharePeerLatest (00:01) -> tiePeer (Mar 1) -> peer-120 -> ... -> peer-001
      expect(rows[0].peer_id).toBe(sharePeerOlder);
      expect(rows[0].id).toBe('msg-so-2');
      expect(rows[0].shared_post_id).toBeNull();
      expect(Number(rows[0].unread_count)).toBe(1);

      expect(rows[1].peer_id).toBe(sharePeerLatest);
      expect(rows[1].id).toBe('msg-sl-2');
      expect(rows[1].shared_post_id).toBe('post-shared-123');
      expect(Number(rows[1].unread_count)).toBe(1);

      expect(rows[2].peer_id).toBe(tiePeerId);
      expect(rows[2].id).toBe('msg-z');
      expect(rows[2].content).toBe('Winning tie');
      expect(Number(rows[2].unread_count)).toBe(2);

      // Check peer-120 and peer-001 profile hydration and unread counts
      expect(rows[3].peer_id).toBe('u-peer-120');
      expect(rows[3].peer_avatar_url).toBe('/api/uploads/a-120.png');
      expect(rows[3].peer_bio).toBe('Bio 120');
      expect(Number(rows[3].unread_count)).toBe(1);

      expect(rows[rows.length - 1].peer_id).toBe('u-peer-001');
      expect(rows[rows.length - 1].peer_avatar_url).toBe('');
      expect(rows[rows.length - 1].peer_bio).toBe('');
      expect(Number(rows[rows.length - 1].unread_count)).toBe(0);

      // Verify totalUnread query matches all incoming unread messages (40 + 2 + 1 + 1 + 1 ghost = 45)
      const totalUnreadRow = db
        .prepare(
          'SELECT COUNT(*) AS cnt FROM direct_messages WHERE receiver_id = ? AND is_read = 0',
        )
        .get('u-main');
      expect(Number(totalUnreadRow?.cnt)).toBe(45);
    } finally {
      db.close();
    }
  });

  test('GET /api/messages/conversations returns accurate ordering, unread counts, and sharedPostId end-to-end', async ({
    browser,
  }) => {
    const ctxA = await browser.newContext();
    const ctxB = await browser.newContext();
    const ctxC = await browser.newContext();
    try {
      const userA = await loginUser(
        ctxA.request,
        makeEmail('dm-agg-a'),
        'AggA',
      );
      const userB = await loginUser(
        ctxB.request,
        makeEmail('dm-agg-b'),
        'AggB',
      );
      const userC = await loginUser(
        ctxC.request,
        makeEmail('dm-agg-c'),
        'AggC',
      );

      // B sends two messages to A
      expect(
        (
          await ctxB.request.post(`/api/messages/with/${userA.id}`, {
            data: { content: 'B first message' },
          })
        ).status(),
      ).toBe(201);
      expect(
        (
          await ctxB.request.post(`/api/messages/with/${userA.id}`, {
            data: { content: 'B second message' },
          })
        ).status(),
      ).toBe(201);

      // C creates a post and shares it via DM to A
      const postRes = await ctxC.request.post('/api/posts', {
        data: { content: `DM conv share test ${Date.now()}` },
      });
      expect(postRes.status()).toBe(201);
      const postId: string = (await postRes.json()).post.id;

      const shareRes = await ctxC.request.post(
        `/api/posts/${postId}/share-dm`,
        {
          data: { recipientIds: [userA.id], note: 'Check this out' },
        },
      );
      expect(shareRes.status()).toBe(201);

      // A lists conversations: C should be first (with sharedPostId), B second (2 unread)
      const convRes = await ctxA.request.get('/api/messages/conversations');
      expect(convRes.status()).toBe(200);
      const convJson = await convRes.json();

      expect(convJson.totalUnread).toBe(3);
      expect(convJson.conversations).toHaveLength(2);

      expect(convJson.conversations[0].peer.id).toBe(userC.id);
      expect(convJson.conversations[0].lastMessage.content).toBe(
        'Check this out',
      );
      expect(convJson.conversations[0].lastMessage.sharedPostId).toBe(postId);
      expect(convJson.conversations[0].unreadCount).toBe(1);

      expect(convJson.conversations[1].peer.id).toBe(userB.id);
      expect(convJson.conversations[1].lastMessage.content).toBe(
        'B second message',
      );
      expect(convJson.conversations[1].lastMessage.sharedPostId).toBeNull();
      expect(convJson.conversations[1].unreadCount).toBe(2);

      // A marks B's conversation as read -> totalUnread becomes 1, B's unreadCount becomes 0
      const readRes = await ctxA.request.post(
        `/api/messages/with/${userB.id}/read`,
      );
      expect(readRes.status()).toBe(200);

      const convAfterRead = await (
        await ctxA.request.get('/api/messages/conversations')
      ).json();
      expect(convAfterRead.totalUnread).toBe(1);
      const convWithB = convAfterRead.conversations.find(
        (item: { peer: { id: string } }) => item.peer.id === userB.id,
      );
      expect(convWithB?.unreadCount).toBe(0);
    } finally {
      await ctxA.close();
      await ctxB.close();
      await ctxC.close();
    }
  });
});
