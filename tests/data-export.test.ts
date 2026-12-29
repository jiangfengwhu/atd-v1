import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type {
  D1Database,
  D1PreparedStatement,
  D1Result,
} from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import { escapeCsvCell, serializeCsv, UTF8_BOM } from '../src/lib/csv';
import {
  buildCategoryCsv,
  buildFullUserArchive,
  EXPORT_CSV_CATEGORIES,
  EXPORT_MAX_CONCURRENCY,
  type PersonalDataArchive,
  resolveExportConfig,
} from '../src/lib/data-export';
import { exportRoutes } from '../src/routes/exports';
import type { AppEnv, Bindings } from '../src/types';

function createTestApp() {
  const app = new Hono<AppEnv>();
  app.route('/api/exports', exportRoutes);
  return app;
}

async function seedUserWithSession(
  db: D1Database,
  id: string,
  nickname: string,
  bio = '',
): Promise<{ cookie: string; tokenHash: string; email: string }> {
  const now = new Date().toISOString();
  const email = `${id}@test.local`;
  const token = `tok_${id}_${crypto.randomUUID()}`;
  const tokenHash = await sha256Hex(token);
  const expiresAt = new Date(Date.now() + 86400 * 1000).toISOString();

  await db.batch([
    db
      .prepare(
        `INSERT OR REPLACE INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .bind(id, email, nickname, id, now, now),
    db
      .prepare(
        `INSERT OR REPLACE INTO user_profiles (user_id, avatar_url, bio, dm_policy, updated_at)
         VALUES (?, '', ?, 'following', ?)`,
      )
      .bind(id, bio, now),
    db
      .prepare(
        `INSERT OR REPLACE INTO sessions (id, user_id, token_hash, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .bind(`sess_${id}`, id, tokenHash, expiresAt, now),
  ]);

  return { cookie: `${USER_SESSION_COOKIE}=${token}`, tokenHash, email };
}

describe('CSV serializer unit tests', () => {
  it('escapes formula injection prefixes and applies RFC 4180 quoting with UTF-8 BOM', () => {
    assert.equal(escapeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
    assert.equal(escapeCsvCell('+cmd'), "'+cmd");
    assert.equal(escapeCsvCell('-2+3'), "'-2+3");
    assert.equal(escapeCsvCell('@mention'), "'@mention");
    assert.equal(escapeCsvCell('  =1+1'), "'  =1+1");
    assert.equal(
      escapeCsvCell('hello, "world"\nline2'),
      '"hello, ""world""\nline2"',
    );
    assert.equal(escapeCsvCell('=1,2'), `"'=1,2"`);

    const csv = serializeCsv(['a', 'b'], [['=1+1', 'hello, "csv"']]);
    assert.ok(csv.startsWith(UTF8_BOM));
    assert.equal(csv, `${UTF8_BOM}a,b\r\n'=1+1,"hello, ""csv"""\r\n`);
  });
});

describe('Personal Data Export Center API integration', () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy<{ DB: D1Database }>>>;
  let db: D1Database;
  const app = createTestApp();
  const runId = crypto.randomUUID().slice(0, 8);

  const mainUserId = `exp_main_${runId}`;
  const peerUserId = `exp_peer_${runId}`;
  const followerUserId = `exp_follower_${runId}`;
  const secretOtherUserId = `exp_secret_${runId}`;
  const bulkUserId = `exp_bulk_${runId}`;
  const truncUserId = `exp_trunc_${runId}`;

  let mainAuth!: { cookie: string; tokenHash: string; email: string };
  let peerAuth!: { cookie: string; tokenHash: string; email: string };
  let bulkAuth!: { cookie: string; tokenHash: string; email: string };
  let truncAuth!: { cookie: string; tokenHash: string; email: string };

  const secretOtpHash = `otp_secret_hash_${runId}`;
  const secretDmContent = `PRIVATE_DM_FROM_PEER_${runId}`;

  before(async () => {
    proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
      persist: { path: path.resolve(process.cwd(), '.wrangler/state/v3') },
    });
    db = proxy.env.DB;

    const now = new Date().toISOString();
    const futureIso = new Date(Date.now() + 7 * 86400 * 1000).toISOString();

    mainAuth = await seedUserWithSession(
      db,
      mainUserId,
      `Creator_${runId}`,
      'Creator bio line 1',
    );
    peerAuth = await seedUserWithSession(
      db,
      peerUserId,
      `=Peer, "Quoted"\nName_${runId}`,
      '+bio_formula, with comma',
    );
    await seedUserWithSession(
      db,
      followerUserId,
      `Follower_${runId}`,
      'Follower bio',
    );
    await seedUserWithSession(
      db,
      secretOtherUserId,
      `SecretBlocker_${runId}`,
      'Should not leak',
    );
    bulkAuth = await seedUserWithSession(db, bulkUserId, `BulkUser_${runId}`);
    truncAuth = await seedUserWithSession(
      db,
      truncUserId,
      `TruncUser_${runId}`,
    );

    // Seed OTP & private DM from peer & block from secretOtherUser -> mainUser (none of these should leak!)
    await db.batch([
      db
        .prepare(
          `INSERT INTO email_otps (id, email, code_hash, expires_at, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(`otp_${runId}`, mainAuth.email, secretOtpHash, futureIso, now),
      db
        .prepare(
          `INSERT INTO direct_messages (id, conversation_key, sender_id, receiver_id, content, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          `dm_${runId}`,
          `${mainUserId}:${peerUserId}`,
          peerUserId,
          mainUserId,
          secretDmContent,
          now,
        ),
      db
        .prepare(
          `INSERT INTO user_blocks (blocker_id, blocked_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(secretOtherUserId, mainUserId, now),
      db
        .prepare(
          `INSERT OR REPLACE INTO user_notification_preferences
           (user_id, allow_like, allow_comment, allow_mention, allow_repost, allow_quote, allow_follow, only_from_following, updated_at)
           VALUES (?, 1, 1, 0, 1, 0, 1, 1, ?)`,
        )
        .bind(mainUserId, now),
    ]);

    // Seed content assets for mainUser
    const postId = `exp_post_${runId}`;
    const peerPostId = `exp_peer_post_${runId}`;
    const commentId = `exp_comment_${runId}`;
    const replyId = `exp_reply_${runId}`;
    const listWithMemberId = `exp_list_1_${runId}`;
    const emptyListId = `exp_list_2_${runId}`;

    await db.batch([
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, content_warning, is_sensitive, reply_policy, created_at, updated_at, edited_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 1, 'following', ?, ?, ?)`,
        )
        .bind(
          postId,
          mainUserId,
          'My exported post content #export',
          '/api/uploads/img1',
          JSON.stringify([{ url: '/api/uploads/img1', alt: 'Alt 1' }]),
          JSON.stringify(['export', 'backup']),
          '剧透警告',
          now,
          now,
          now,
        ),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, created_at, updated_at)
           VALUES (?, ?, ?, '', '[]', ?, ?)`,
        )
        .bind(
          peerPostId,
          peerUserId,
          'Peer post for bookmark/like/repost',
          now,
          now,
        ),
      db
        .prepare(
          `INSERT INTO post_edit_history (id, post_id, editor_id, previous_content, previous_image_url, previous_images_json, previous_tags_json, edited_at)
           VALUES (?, ?, ?, ?, '', '[]', ?, ?)`,
        )
        .bind(
          `exp_edit_${runId}`,
          postId,
          mainUserId,
          'Original content before edit',
          JSON.stringify(['export']),
          now,
        ),
      db
        .prepare(
          `INSERT INTO comments (id, post_id, author_id, content, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(
          commentId,
          peerPostId,
          mainUserId,
          'My comment on peer post',
          now,
        ),
      db
        .prepare(
          `INSERT INTO comment_replies (id, comment_id, post_id, author_id, reply_to_user_id, content, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          replyId,
          commentId,
          peerPostId,
          mainUserId,
          peerUserId,
          'My reply content',
          now,
        ),
      db
        .prepare(
          `INSERT INTO post_bookmarks (post_id, user_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(peerPostId, mainUserId, now),
      db
        .prepare(
          `INSERT INTO post_likes (post_id, user_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(peerPostId, mainUserId, now),
      db
        .prepare(
          `INSERT INTO post_reposts (post_id, user_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(peerPostId, mainUserId, now),
      // Social & Safety
      db
        .prepare(
          `INSERT INTO user_follows (follower_id, following_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(mainUserId, peerUserId, now),
      db
        .prepare(
          `INSERT INTO user_follows (follower_id, following_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(followerUserId, mainUserId, now),
      db
        .prepare(
          `INSERT INTO user_lists (id, owner_id, name, description, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          listWithMemberId,
          mainUserId,
          '=Tech, "AI"',
          'Curated list\nline2',
          now,
          now,
        ),
      db
        .prepare(
          `INSERT INTO user_lists (id, owner_id, name, description, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          emptyListId,
          mainUserId,
          'Empty List',
          'No members yet',
          now,
          now,
        ),
      db
        .prepare(
          `INSERT INTO user_list_members (list_id, member_user_id, added_at)
           VALUES (?, ?, ?)`,
        )
        .bind(listWithMemberId, peerUserId, now),
      db
        .prepare(
          `INSERT INTO user_blocks (blocker_id, blocked_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(mainUserId, peerUserId, now),
      db
        .prepare(
          `INSERT INTO user_mutes (muter_id, muted_id, mute_notifications, expires_at, created_at)
           VALUES (?, ?, 1, ?, ?)`,
        )
        .bind(mainUserId, followerUserId, futureIso, now),
      db
        .prepare(
          `INSERT INTO user_muted_words (id, user_id, keyword, target, actor_scope, mute_notifications, expires_at, created_at)
           VALUES (?, ?, ?, 'both', 'exclude_following', 1, ?, ?)`,
        )
        .bind(`mw_${runId}`, mainUserId, '@spoiler,alert', futureIso, now),
    ]);

    // Seed 215 dummy target users for bulkUser (>200 blocks and >50 follows)
    const bulkUsersStmts = [];
    const bulkBlockStmts = [];
    const bulkFollowStmts = [];
    const truncFollowStmts = [];

    for (let i = 0; i < 215; i += 1) {
      const targetId = `exp_target_${runId}_${String(i).padStart(3, '0')}`;
      bulkUsersStmts.push(
        db
          .prepare(
            `INSERT OR REPLACE INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            targetId,
            `${targetId}@test.local`,
            `Target_${i}`,
            targetId,
            now,
            now,
          ),
      );
      bulkBlockStmts.push(
        db
          .prepare(
            `INSERT INTO user_blocks (blocker_id, blocked_id, created_at)
             VALUES (?, ?, ?)`,
          )
          .bind(bulkUserId, targetId, now),
      );
      if (i < 60) {
        bulkFollowStmts.push(
          db
            .prepare(
              `INSERT INTO user_follows (follower_id, following_id, created_at)
               VALUES (?, ?, ?)`,
            )
            .bind(bulkUserId, targetId, now),
        );
      }
      if (i < 15) {
        truncFollowStmts.push(
          db
            .prepare(
              `INSERT INTO user_follows (follower_id, following_id, created_at)
               VALUES (?, ?, ?)`,
            )
            .bind(truncUserId, targetId, now),
        );
      }
    }

    // Execute in batches of 50 statements
    const allBulkStmts = [
      ...bulkUsersStmts,
      ...bulkBlockStmts,
      ...bulkFollowStmts,
      ...truncFollowStmts,
    ];
    for (let i = 0; i < allBulkStmts.length; i += 50) {
      await db.batch(allBulkStmts.slice(i, i + 50));
    }
  });

  after(async () => {
    try {
      await db.batch([
        db
          .prepare(`DELETE FROM user_export_logs WHERE user_id LIKE ?`)
          .bind(`exp_%_${runId}%`),
        db
          .prepare(`DELETE FROM user_muted_words WHERE user_id LIKE ?`)
          .bind(`exp_%_${runId}%`),
        db
          .prepare(`DELETE FROM user_mutes WHERE muter_id LIKE ?`)
          .bind(`exp_%_${runId}%`),
        db
          .prepare(
            `DELETE FROM user_blocks WHERE blocker_id LIKE ? OR blocked_id LIKE ?`,
          )
          .bind(`exp_%_${runId}%`, `exp_%_${runId}%`),
        db
          .prepare(`DELETE FROM user_list_members WHERE list_id LIKE ?`)
          .bind(`exp_list_%_${runId}`),
        db
          .prepare(`DELETE FROM user_lists WHERE owner_id LIKE ?`)
          .bind(`exp_%_${runId}%`),
        db
          .prepare(
            `DELETE FROM user_follows WHERE follower_id LIKE ? OR following_id LIKE ?`,
          )
          .bind(`exp_%_${runId}%`, `exp_%_${runId}%`),
        db
          .prepare(`DELETE FROM post_reposts WHERE user_id LIKE ?`)
          .bind(`exp_%_${runId}%`),
        db
          .prepare(`DELETE FROM post_likes WHERE user_id LIKE ?`)
          .bind(`exp_%_${runId}%`),
        db
          .prepare(`DELETE FROM post_bookmarks WHERE user_id LIKE ?`)
          .bind(`exp_%_${runId}%`),
        db
          .prepare(`DELETE FROM comment_replies WHERE id = ?`)
          .bind(`exp_reply_${runId}`),
        db
          .prepare(`DELETE FROM comments WHERE id = ?`)
          .bind(`exp_comment_${runId}`),
        db
          .prepare(`DELETE FROM post_edit_history WHERE id = ?`)
          .bind(`exp_edit_${runId}`),
        db.prepare(`DELETE FROM posts WHERE id LIKE ?`).bind(`exp_%_${runId}`),
        db
          .prepare(`DELETE FROM direct_messages WHERE id = ?`)
          .bind(`dm_${runId}`),
        db.prepare(`DELETE FROM email_otps WHERE id = ?`).bind(`otp_${runId}`),
        db
          .prepare(
            `DELETE FROM user_notification_preferences WHERE user_id LIKE ?`,
          )
          .bind(`exp_%_${runId}%`),
        db
          .prepare(`DELETE FROM sessions WHERE user_id LIKE ?`)
          .bind(`exp_%_${runId}%`),
        db
          .prepare(`DELETE FROM user_profiles WHERE user_id LIKE ?`)
          .bind(`exp_%_${runId}%`),
        db.prepare(`DELETE FROM users WHERE id LIKE ?`).bind(`exp_%_${runId}%`),
      ]);
    } finally {
      await proxy.dispose();
    }
  });

  function makeEnv(overrides?: Partial<Bindings>): Bindings {
    return {
      DB: db,
      ...overrides,
    };
  }

  it('rejects unauthenticated requests with 401', async () => {
    const statusRes = await app.request('/api/exports/status', {}, makeEnv());
    assert.equal(statusRes.status, 401);

    const archiveRes = await app.request('/api/exports/archive', {}, makeEnv());
    assert.equal(archiveRes.status, 401);

    const csvRes = await app.request('/api/exports/csv/follows', {}, makeEnv());
    assert.equal(csvRes.status, 401);
  });

  it('exports complete personal JSON archive without sensitive credentials or private third-party data', async () => {
    const res = await app.request(
      '/api/exports/archive',
      { headers: { Cookie: mainAuth.cookie } },
      makeEnv(),
    );
    assert.equal(res.status, 200);
    assert.match(
      res.headers.get('content-type') ?? '',
      /^application\/json; charset=utf-8/i,
    );
    assert.match(
      res.headers.get('content-disposition') ?? '',
      /^attachment; filename="atd-personal-archive-\d{8}-\d{6}\.json"$/,
    );
    assert.equal(res.headers.get('x-export-schema-version'), '1.0');
    assert.equal(res.headers.get('x-export-truncated'), 'false');

    const rawText = await res.text();
    // Privacy & security assertions on raw serialized payload
    assert.ok(
      !rawText.includes(mainAuth.tokenHash),
      'must not leak session token_hash',
    );
    assert.ok(!rawText.includes(secretOtpHash), 'must not leak email_otps');
    assert.ok(
      !rawText.includes(secretDmContent),
      'must not leak incoming DM content',
    );
    assert.ok(
      !rawText.includes(secretOtherUserId),
      'must not leak who blocked the user',
    );
    assert.ok(
      !rawText.includes(peerAuth.email),
      'must not leak other users emails',
    );

    const archive = JSON.parse(rawText) as PersonalDataArchive;
    assert.equal(archive.schemaVersion, '1.0');
    assert.ok(archive.exportedAt);
    assert.equal(archive.truncated, false);
    assert.deepEqual(archive.summary.truncatedCategories, []);

    // Account & preferences
    assert.equal(archive.account.profile.id, mainUserId);
    assert.equal(archive.account.profile.email, mainAuth.email);
    assert.equal(archive.account.profile.bio, 'Creator bio line 1');
    assert.equal(archive.account.preferences.dmPolicy, 'following');
    assert.equal(archive.account.preferences.notifications.allowMention, false);
    assert.equal(
      archive.account.preferences.notifications.onlyFromFollowing,
      true,
    );

    // Content assets
    assert.equal(archive.content.posts.length, 1);
    assert.equal(archive.content.posts[0].contentWarning, '剧透警告');
    assert.equal(archive.content.posts[0].isSensitive, true);
    assert.deepEqual(archive.content.posts[0].tags, ['export', 'backup']);
    assert.equal(archive.content.posts[0].images.length, 1);
    assert.equal(archive.content.postEditHistory.length, 1);
    assert.equal(archive.content.comments.length, 1);
    assert.equal(archive.content.commentReplies.length, 1);
    assert.equal(archive.content.bookmarks.length, 1);
    assert.equal(archive.content.likes.length, 1);
    assert.equal(archive.content.reposts.length, 1);

    // Social & safety
    assert.equal(archive.social.follows.length, 1);
    assert.equal(archive.social.followers.length, 1);
    assert.equal(archive.social.lists.length, 2);
    const techList = archive.social.lists.find((l) => l.name === '=Tech, "AI"');
    assert.ok(techList);
    assert.equal(techList.members.length, 1);
    assert.equal(archive.safety.blocks.length, 1);
    assert.equal(archive.safety.mutes.length, 1);
    assert.equal(archive.safety.mutes[0].muteNotifications, true);
    assert.equal(archive.safety.mutedWords.length, 1);
    assert.equal(archive.safety.mutedWords[0].keyword, '@spoiler,alert');
  });

  it('enforces full JSON cooldown (429) while still allowing CSV exports', async () => {
    const statusRes = await app.request(
      '/api/exports/status',
      { headers: { Cookie: mainAuth.cookie } },
      makeEnv(),
    );
    assert.equal(statusRes.status, 200);
    const statusBody = (await statusRes.json()) as {
      fullJson: {
        available: boolean;
        retryAfterSeconds: number;
        nextAvailableAt: string | null;
      };
    };
    assert.equal(statusBody.fullJson.available, false);
    assert.ok(statusBody.fullJson.retryAfterSeconds > 0);
    assert.ok(statusBody.fullJson.nextAvailableAt);

    const secondArchiveRes = await app.request(
      '/api/exports/archive',
      { headers: { Cookie: mainAuth.cookie } },
      makeEnv(),
    );
    assert.equal(secondArchiveRes.status, 429);
    assert.ok(Number(secondArchiveRes.headers.get('retry-after')) > 0);
    const errBody = (await secondArchiveRes.json()) as {
      code: string;
      retryAfterSeconds: number;
    };
    assert.equal(errBody.code, 'EXPORT_COOLDOWN');
    assert.ok(errBody.retryAfterSeconds > 0);

    // CSV export should still succeed during full JSON cooldown
    const csvRes = await app.request(
      '/api/exports/csv/follows',
      { headers: { Cookie: mainAuth.cookie } },
      makeEnv(),
    );
    assert.equal(csvRes.status, 200);
    assert.match(
      csvRes.headers.get('content-disposition') ?? '',
      /^attachment; filename="atd-follows-\d{8}-\d{6}\.csv"$/,
    );
    const csvBytes = new Uint8Array(await csvRes.arrayBuffer());
    assert.deepEqual(Array.from(csvBytes.slice(0, 3)), [0xef, 0xbb, 0xbf]);
    const csvText = new TextDecoder('utf-8').decode(csvBytes);
    assert.ok(csvText.includes('user_id,nickname,bio,followed_at'));
    // Formula injection & RFC 4180 escaping on peer nickname & bio
    assert.ok(csvText.includes(`"'=Peer, ""Quoted""\nName_${runId}"`));
    assert.ok(csvText.includes(`"'+bio_formula, with comma"`));
  });

  it('exports all 5 CSV categories with proper escaping and rejects invalid category', async () => {
    const badRes = await app.request(
      '/api/exports/csv/invalid_cat',
      { headers: { Cookie: mainAuth.cookie } },
      makeEnv(),
    );
    assert.equal(badRes.status, 400);

    const mutedWordsRes = await app.request(
      '/api/exports/csv/muted_words',
      { headers: { Cookie: mainAuth.cookie } },
      makeEnv(),
    );
    assert.equal(mutedWordsRes.status, 200);
    const mwBytes = new Uint8Array(await mutedWordsRes.arrayBuffer());
    assert.deepEqual(Array.from(mwBytes.slice(0, 3)), [0xef, 0xbb, 0xbf]);
    const mwCsv = new TextDecoder('utf-8').decode(mwBytes);
    assert.ok(
      mwCsv.includes(
        'keyword,target,actor_scope,mute_notifications,expires_at,created_at',
      ),
    );
    assert.ok(mwCsv.includes(`"'@spoiler,alert"`));

    const listsRes = await app.request(
      '/api/exports/csv/lists',
      { headers: { Cookie: mainAuth.cookie } },
      makeEnv(),
    );
    assert.equal(listsRes.status, 200);
    const listsBytes = new Uint8Array(await listsRes.arrayBuffer());
    assert.deepEqual(Array.from(listsBytes.slice(0, 3)), [0xef, 0xbb, 0xbf]);
    const listsCsv = new TextDecoder('utf-8').decode(listsBytes);
    assert.ok(
      listsCsv.includes(
        'list_id,list_name,list_description,member_user_id,member_nickname,added_at',
      ),
    );
    assert.ok(listsCsv.includes(`"'=Tech, ""AI"""`));
    assert.ok(listsCsv.includes('Empty List'));

    const mutesRes = await app.request(
      '/api/exports/csv/mutes',
      { headers: { Cookie: mainAuth.cookie } },
      makeEnv(),
    );
    assert.equal(mutesRes.status, 200);
    const mutesCsv = await mutesRes.text();
    assert.ok(
      mutesCsv.includes(
        'user_id,nickname,mute_notifications,expires_at,muted_at',
      ),
    );
    assert.ok(mutesCsv.includes(followerUserId));
  });

  it('bypasses LIMIT 200 / page 50 truncation via batched pagination', async () => {
    const archiveRes = await app.request(
      '/api/exports/archive',
      { headers: { Cookie: bulkAuth.cookie } },
      makeEnv(),
    );
    assert.equal(archiveRes.status, 200);
    const archive = (await archiveRes.json()) as PersonalDataArchive;
    assert.equal(archive.truncated, false);
    assert.equal(archive.safety.blocks.length, 215);
    assert.equal(archive.social.follows.length, 60);

    const blocksCsvRes = await app.request(
      '/api/exports/csv/blocks',
      { headers: { Cookie: bulkAuth.cookie } },
      makeEnv(),
    );
    assert.equal(blocksCsvRes.status, 200);
    assert.equal(blocksCsvRes.headers.get('x-export-record-count'), '215');
    assert.equal(blocksCsvRes.headers.get('x-export-truncated'), 'false');

    const followsCsvRes = await app.request(
      '/api/exports/csv/follows',
      { headers: { Cookie: bulkAuth.cookie } },
      makeEnv(),
    );
    assert.equal(followsCsvRes.status, 200);
    assert.equal(followsCsvRes.headers.get('x-export-record-count'), '60');
  });

  it('sets truncated metadata when safety cap is exceeded and enforces CSV short-window rate limit', async () => {
    const truncRes = await app.request(
      '/api/exports/archive',
      { headers: { Cookie: truncAuth.cookie } },
      makeEnv({ EXPORT_MAX_RECORDS_PER_CATEGORY: '10' }),
    );
    assert.equal(truncRes.status, 200);
    assert.equal(truncRes.headers.get('x-export-truncated'), 'true');
    const archive = (await truncRes.json()) as PersonalDataArchive;
    assert.equal(archive.truncated, true);
    assert.equal(archive.social.follows.length, 10);
    assert.ok(archive.summary.truncatedCategories.includes('follows'));

    // CSV short-window rate limit with maxPerWindow = 2
    const csvEnv = makeEnv({
      EXPORT_CSV_WINDOW_SECONDS: '60',
      EXPORT_CSV_MAX_PER_WINDOW: '2',
    });
    const r1 = await app.request(
      '/api/exports/csv/blocks',
      { headers: { Cookie: truncAuth.cookie } },
      csvEnv,
    );
    assert.equal(r1.status, 200);
    const r2 = await app.request(
      '/api/exports/csv/blocks',
      { headers: { Cookie: truncAuth.cookie } },
      csvEnv,
    );
    assert.equal(r2.status, 200);
    const r3 = await app.request(
      '/api/exports/csv/blocks',
      { headers: { Cookie: truncAuth.cookie } },
      csvEnv,
    );
    assert.equal(r3.status, 429);
    assert.ok(Number(r3.headers.get('retry-after')) > 0);
  });
});

interface TracedQuery {
  sql: string;
  params: unknown[];
}

interface ExportD1Metrics {
  roundTrips: number;
  batchCalls: number;
  singleCalls: number;
  statementsExecuted: number;
  inFlight: number;
  maxInFlight: number;
  queries: TracedQuery[];
}

function createExportD1Metrics(): ExportD1Metrics {
  return {
    roundTrips: 0,
    batchCalls: 0,
    singleCalls: 0,
    statementsExecuted: 0,
    inFlight: 0,
    maxInFlight: 0,
    queries: [],
  };
}

function createTracingD1(
  rawDb: D1Database,
  metrics: ExportD1Metrics,
  delayMs = 0,
): D1Database {
  async function trackInFlight<T>(fn: () => Promise<T>): Promise<T> {
    metrics.inFlight += 1;
    if (metrics.inFlight > metrics.maxInFlight) {
      metrics.maxInFlight = metrics.inFlight;
    }
    try {
      if (delayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
      return await fn();
    } finally {
      metrics.inFlight -= 1;
    }
  }

  function wrapStmt(
    stmt: D1PreparedStatement,
    sql: string,
    params: unknown[] = [],
  ): D1PreparedStatement {
    return new Proxy(stmt, {
      get(target, prop, receiver) {
        if (prop === 'bind') {
          return (...values: unknown[]) =>
            wrapStmt(target.bind(...values), sql, values);
        }
        if (
          prop === 'first' ||
          prop === 'all' ||
          prop === 'run' ||
          prop === 'raw'
        ) {
          return (...args: unknown[]) => {
            metrics.roundTrips += 1;
            metrics.singleCalls += 1;
            metrics.statementsExecuted += 1;
            metrics.queries.push({ sql, params });
            return trackInFlight(() =>
              (target[prop] as (...a: unknown[]) => Promise<unknown>)(...args),
            );
          };
        }
        if (prop === '__rawStmt') return target;
        if (prop === '__sql') return sql;
        if (prop === '__params') return params;
        const val = Reflect.get(target, prop, receiver);
        return typeof val === 'function' ? val.bind(target) : val;
      },
    });
  }

  return new Proxy(rawDb, {
    get(target, prop, receiver) {
      if (prop === 'prepare') {
        return (sql: string) => wrapStmt(target.prepare(sql), sql, []);
      }
      if (prop === 'batch') {
        return <T = unknown>(
          statements: D1PreparedStatement[],
        ): Promise<D1Result<T>[]> => {
          metrics.roundTrips += 1;
          metrics.batchCalls += 1;
          metrics.statementsExecuted += statements.length;
          const rawStatements = statements.map((s) => {
            const wrapped = s as unknown as {
              __rawStmt?: D1PreparedStatement;
              __sql?: string;
              __params?: unknown[];
            };
            metrics.queries.push({
              sql: wrapped.__sql ?? '',
              params: wrapped.__params ?? [],
            });
            return wrapped.__rawStmt ?? s;
          });
          return trackInFlight(() => target.batch<T>(rawStatements));
        };
      }
      const val = Reflect.get(target, prop, receiver);
      return typeof val === 'function' ? val.bind(target) : val;
    },
  });
}

describe('Data export keyset pagination, controlled concurrency, and edit history index', () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy<{ DB: D1Database }>>>;
  let db: D1Database;
  const runId = crypto.randomUUID().slice(0, 8);

  const emptyUserId = `expks_empty_${runId}`;
  const keysetUserId = `expks_multi_${runId}`;
  const peerPrefix = `expks_peer_${runId}_`;
  const fixedNow = new Date('2026-12-25T12:00:00.000Z');
  const futureIso = '2027-01-01T00:00:00.000Z';

  // 7 records per category with intentional timestamp ties across page boundaries (batchSize=3):
  // indices 0..3 share tsA, indices 4..6 share tsB (tsA > tsB).
  const tsA = '2026-12-25T10:00:00.000Z';
  const tsB = '2026-12-25T09:00:00.000Z';

  async function explainPlan(
    sql: string,
    params: unknown[],
  ): Promise<string[]> {
    const res = await db
      .prepare(`EXPLAIN QUERY PLAN ${sql}`)
      .bind(...params)
      .all<{ detail: string }>();
    return (res.results ?? []).map((row) => String(row.detail));
  }

  before(async () => {
    proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
      persist: { path: path.resolve(process.cwd(), '.wrangler/state/v3') },
    });
    db = proxy.env.DB;

    await seedUserWithSession(db, emptyUserId, `EmptyUser_${runId}`);
    await seedUserWithSession(db, keysetUserId, `KeysetUser_${runId}`, 'bio');

    const stmts: D1PreparedStatement[] = [];
    const peerIds: string[] = [];
    const peerPostIds: string[] = [];
    const listIds: string[] = [];

    for (let i = 0; i < 7; i += 1) {
      const idx = String(i).padStart(2, '0');
      const ts = i < 4 ? tsA : tsB;
      const peerId = `${peerPrefix}${idx}`;
      const peerPostId = `expks_ppost_${runId}_${idx}`;
      const ownPostId = `expks_post_${runId}_${idx}`;
      const commentId = `expks_cm_${runId}_${idx}`;
      const replyId = `expks_rep_${runId}_${idx}`;
      const editId = `expks_edit_${runId}_${idx}`;
      const listId = `expks_list_${runId}_${idx}`;
      const mutedWordId = `expks_mw_${runId}_${idx}`;

      peerIds.push(peerId);
      peerPostIds.push(peerPostId);
      listIds.push(listId);

      stmts.push(
        db
          .prepare(
            `INSERT OR REPLACE INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?)`,
          )
          .bind(peerId, `${peerId}@test.local`, `Peer_${idx}`, peerId, ts, ts),
        db
          .prepare(
            `INSERT INTO posts (id, author_id, content, image_url, tags_json, created_at, updated_at)
             VALUES (?, ?, ?, '', '["ks"]', ?, ?)`,
          )
          .bind(ownPostId, keysetUserId, `Own post ${idx}`, ts, ts),
        db
          .prepare(
            `INSERT INTO posts (id, author_id, content, image_url, tags_json, created_at, updated_at)
             VALUES (?, ?, ?, '', '[]', ?, ?)`,
          )
          .bind(peerPostId, peerId, `Peer post ${idx}`, ts, ts),
        db
          .prepare(
            `INSERT INTO post_edit_history (id, post_id, editor_id, previous_content, previous_image_url, previous_images_json, previous_tags_json, edited_at)
             VALUES (?, ?, ?, ?, '', '[]', '["ks"]', ?)`,
          )
          .bind(editId, ownPostId, keysetUserId, `Prev content ${idx}`, ts),
        db
          .prepare(
            `INSERT INTO comments (id, post_id, author_id, content, created_at)
             VALUES (?, ?, ?, ?, ?)`,
          )
          .bind(commentId, peerPostId, keysetUserId, `Comment ${idx}`, ts),
        db
          .prepare(
            `INSERT INTO comment_replies (id, comment_id, post_id, author_id, reply_to_user_id, content, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            replyId,
            commentId,
            peerPostId,
            keysetUserId,
            peerId,
            `Reply ${idx}`,
            ts,
          ),
        db
          .prepare(
            `INSERT INTO post_bookmarks (post_id, user_id, created_at)
             VALUES (?, ?, ?)`,
          )
          .bind(peerPostId, keysetUserId, ts),
        db
          .prepare(
            `INSERT INTO post_likes (post_id, user_id, created_at)
             VALUES (?, ?, ?)`,
          )
          .bind(peerPostId, keysetUserId, ts),
        db
          .prepare(
            `INSERT INTO post_reposts (post_id, user_id, created_at)
             VALUES (?, ?, ?)`,
          )
          .bind(peerPostId, keysetUserId, ts),
        db
          .prepare(
            `INSERT INTO user_follows (follower_id, following_id, created_at)
             VALUES (?, ?, ?)`,
          )
          .bind(keysetUserId, peerId, ts),
        db
          .prepare(
            `INSERT INTO user_follows (follower_id, following_id, created_at)
             VALUES (?, ?, ?)`,
          )
          .bind(peerId, keysetUserId, ts),
        db
          .prepare(
            `INSERT INTO user_lists (id, owner_id, name, description, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?)`,
          )
          .bind(listId, keysetUserId, `List ${idx}`, `Desc ${idx}`, ts, ts),
        db
          .prepare(
            `INSERT INTO user_blocks (blocker_id, blocked_id, created_at)
             VALUES (?, ?, ?)`,
          )
          .bind(keysetUserId, peerId, ts),
        db
          .prepare(
            `INSERT INTO user_mutes (muter_id, muted_id, mute_notifications, expires_at, created_at)
             VALUES (?, ?, 1, ?, ?)`,
          )
          .bind(keysetUserId, peerId, futureIso, ts),
        db
          .prepare(
            `INSERT INTO user_muted_words (id, user_id, keyword, target, actor_scope, mute_notifications, expires_at, created_at)
             VALUES (?, ?, ?, 'both', 'all', 1, ?, ?)`,
          )
          .bind(mutedWordId, keysetUserId, `kw_${idx}`, futureIso, ts),
      );
    }

    // Seed 7 list members spanning 2 lists with identical added_at ties to exercise the 3-column cursor
    // (added_at DESC, list_id DESC, member_user_id DESC) across page boundaries.
    for (let i = 0; i < 7; i += 1) {
      const targetList = i < 4 ? listIds[0] : listIds[1];
      const ts = i < 5 ? tsA : tsB;
      stmts.push(
        db
          .prepare(
            `INSERT INTO user_list_members (list_id, member_user_id, added_at)
             VALUES (?, ?, ?)`,
          )
          .bind(targetList, peerIds[i], ts),
      );
    }

    for (let i = 0; i < stmts.length; i += 50) {
      await db.batch(stmts.slice(i, i + 50));
    }
  });

  after(async () => {
    try {
      await db.batch([
        db
          .prepare(`DELETE FROM user_muted_words WHERE user_id LIKE ?`)
          .bind(`expks_%_${runId}%`),
        db
          .prepare(`DELETE FROM user_mutes WHERE muter_id LIKE ?`)
          .bind(`expks_%_${runId}%`),
        db
          .prepare(
            `DELETE FROM user_blocks WHERE blocker_id LIKE ? OR blocked_id LIKE ?`,
          )
          .bind(`expks_%_${runId}%`, `expks_%_${runId}%`),
        db
          .prepare(`DELETE FROM user_list_members WHERE list_id LIKE ?`)
          .bind(`expks_list_${runId}_%`),
        db
          .prepare(`DELETE FROM user_lists WHERE owner_id LIKE ?`)
          .bind(`expks_%_${runId}%`),
        db
          .prepare(
            `DELETE FROM user_follows WHERE follower_id LIKE ? OR following_id LIKE ?`,
          )
          .bind(`expks_%_${runId}%`, `expks_%_${runId}%`),
        db
          .prepare(`DELETE FROM post_reposts WHERE user_id LIKE ?`)
          .bind(`expks_%_${runId}%`),
        db
          .prepare(`DELETE FROM post_likes WHERE user_id LIKE ?`)
          .bind(`expks_%_${runId}%`),
        db
          .prepare(`DELETE FROM post_bookmarks WHERE user_id LIKE ?`)
          .bind(`expks_%_${runId}%`),
        db
          .prepare(`DELETE FROM comment_replies WHERE id LIKE ?`)
          .bind(`expks_rep_${runId}_%`),
        db
          .prepare(`DELETE FROM comments WHERE id LIKE ?`)
          .bind(`expks_cm_${runId}_%`),
        db
          .prepare(`DELETE FROM post_edit_history WHERE id LIKE ?`)
          .bind(`expks_edit_${runId}_%`),
        db
          .prepare(`DELETE FROM posts WHERE id LIKE ?`)
          .bind(`expks_%_${runId}_%`),
        db
          .prepare(`DELETE FROM sessions WHERE user_id LIKE ?`)
          .bind(`expks_%_${runId}%`),
        db
          .prepare(`DELETE FROM user_profiles WHERE user_id LIKE ?`)
          .bind(`expks_%_${runId}%`),
        db
          .prepare(`DELETE FROM users WHERE id LIKE ?`)
          .bind(`expks_%_${runId}%`),
      ]);
    } finally {
      await proxy.dispose();
    }
  });

  it('creates idx_post_edit_history_editor_edited_id and EXPLAIN QUERY PLAN hits it without SCAN or TEMP B-TREE', async () => {
    const idxRes = await db
      .prepare(
        `SELECT name, sql
         FROM sqlite_master
         WHERE type = 'index'
           AND tbl_name = 'post_edit_history'
           AND name IN ('idx_post_edit_history_editor_edited_id', 'idx_post_edit_history_post_edited')
         ORDER BY name ASC`,
      )
      .all<{ name: string; sql: string }>();

    const names = (idxRes.results ?? []).map((r) => r.name);
    assert.deepEqual(names, [
      'idx_post_edit_history_editor_edited_id',
      'idx_post_edit_history_post_edited',
    ]);

    const editorIdx = (idxRes.results ?? []).find(
      (r) => r.name === 'idx_post_edit_history_editor_edited_id',
    );
    assert.ok(editorIdx?.sql);
    assert.match(
      editorIdx.sql,
      /ON\s+post_edit_history\s*\(\s*editor_id\s*,\s*edited_at\s+DESC\s*,\s*id\s+DESC\s*\)/i,
    );

    // Capture actual first-page and continuation SQL from buildFullUserArchive
    const metrics = createExportD1Metrics();
    const tracedDb = createTracingD1(db, metrics);
    const config = resolveExportConfig({});
    await buildFullUserArchive(tracedDb, keysetUserId, config, fixedNow, {
      batchSize: 3,
    });

    const editHistoryQueries = metrics.queries.filter((q) =>
      q.sql.includes('FROM post_edit_history'),
    );
    assert.ok(
      editHistoryQueries.length >= 2,
      `Expected >= 2 post_edit_history pages, got ${editHistoryQueries.length}`,
    );

    for (const q of editHistoryQueries) {
      assert.doesNotMatch(q.sql, /\bOFFSET\b/i);
      const plan = await explainPlan(q.sql, q.params);
      const planText = plan.join('\n');
      assert.match(
        planText,
        /USING INDEX idx_post_edit_history_editor_edited_id/,
        `Expected index hit, got:\n${planText}`,
      );
      assert.doesNotMatch(
        planText,
        /\bSCAN post_edit_history\b/i,
        `Unexpected full table scan:\n${planText}`,
      );
      assert.doesNotMatch(
        planText,
        /USE TEMP B-TREE FOR ORDER BY/i,
        `Unexpected TEMP B-TREE:\n${planText}`,
      );
    }
  });

  it('completes empty account full archive in <= 3 D1 round-trips (2 batches) with zero OFFSET queries', async () => {
    const metrics = createExportD1Metrics();
    const tracedDb = createTracingD1(db, metrics);
    const config = resolveExportConfig({});

    const archive = await buildFullUserArchive(
      tracedDb,
      emptyUserId,
      config,
      fixedNow,
    );

    assert.equal(archive.summary.totalRecords, 0);
    assert.equal(archive.truncated, false);
    assert.deepEqual(archive.summary.truncatedCategories, []);
    assert.ok(
      metrics.roundTrips <= 3,
      `Expected <= 3 D1 round-trips for empty account, got ${metrics.roundTrips}`,
    );
    assert.equal(metrics.roundTrips, 2);
    assert.equal(metrics.batchCalls, 2);
    assert.equal(metrics.singleCalls, 0);
    for (const q of metrics.queries) {
      assert.doesNotMatch(q.sql, /\bOFFSET\b/i);
    }

    // Also verify lists CSV on empty account batches user_lists + user_list_members into 1 round-trip
    const listsCsvMetrics = createExportD1Metrics();
    const listsCsvDb = createTracingD1(db, listsCsvMetrics);
    const listsCsv = await buildCategoryCsv(
      listsCsvDb,
      emptyUserId,
      'lists',
      config,
      fixedNow,
    );
    assert.equal(listsCsv.recordCount, 0);
    assert.equal(listsCsv.truncated, false);
    assert.equal(listsCsvMetrics.roundTrips, 1);
    assert.equal(listsCsvMetrics.batchCalls, 1);
  });

  it('matches single-page OFFSET reference field-for-field across all 14 categories with same-timestamp ties and truncation boundaries', async () => {
    const fullConfig = resolveExportConfig({
      EXPORT_MAX_RECORDS_PER_CATEGORY: '5000',
    });

    // Reference: single-page fetch (batchSize=1000 covers all 7 rows in 1 query per category)
    const referenceArchive = await buildFullUserArchive(
      db,
      keysetUserId,
      fullConfig,
      fixedNow,
      { batchSize: 1000 },
    );

    // Keyset multi-page fetch (batchSize=3 splits right across identical timestamp groups)
    const keysetMetrics = createExportD1Metrics();
    const keysetArchive = await buildFullUserArchive(
      createTracingD1(db, keysetMetrics),
      keysetUserId,
      fullConfig,
      fixedNow,
      { batchSize: 3 },
    );

    assert.deepEqual(keysetArchive, referenceArchive);
    assert.equal(keysetArchive.truncated, false);
    assert.equal(keysetArchive.summary.posts, 7);
    assert.equal(keysetArchive.summary.postEditHistory, 7);
    assert.equal(keysetArchive.summary.comments, 7);
    assert.equal(keysetArchive.summary.commentReplies, 7);
    assert.equal(keysetArchive.summary.bookmarks, 7);
    assert.equal(keysetArchive.summary.likes, 7);
    assert.equal(keysetArchive.summary.reposts, 7);
    assert.equal(keysetArchive.summary.follows, 7);
    assert.equal(keysetArchive.summary.followers, 7);
    assert.equal(keysetArchive.summary.lists, 7);
    assert.equal(keysetArchive.summary.listMembers, 7);
    assert.equal(keysetArchive.summary.blocks, 7);
    assert.equal(keysetArchive.summary.mutes, 7);
    assert.equal(keysetArchive.summary.mutedWords, 7);
    for (const q of keysetMetrics.queries) {
      assert.doesNotMatch(q.sql, /\bOFFSET\b/i);
    }

    // Boundary 1: maxRecords === exact record count (7) -> truncated MUST be false
    const exactCapArchive = await buildFullUserArchive(
      db,
      keysetUserId,
      resolveExportConfig({ EXPORT_MAX_RECORDS_PER_CATEGORY: '7' }),
      fixedNow,
      { batchSize: 3 },
    );
    assert.equal(exactCapArchive.truncated, false);
    assert.deepEqual(exactCapArchive.summary.truncatedCategories, []);
    assert.equal(exactCapArchive.summary.totalRecords, 14 * 7);

    // Boundary 2: maxRecords === 6 (multiple of batchSize=3, < 7) -> all 14 categories truncated
    const multCapArchive = await buildFullUserArchive(
      db,
      keysetUserId,
      resolveExportConfig({ EXPORT_MAX_RECORDS_PER_CATEGORY: '6' }),
      fixedNow,
      { batchSize: 3 },
    );
    assert.equal(multCapArchive.truncated, true);
    assert.equal(multCapArchive.summary.truncatedCategories.length, 14);
    assert.equal(multCapArchive.summary.posts, 6);
    assert.deepEqual(
      multCapArchive.content.posts,
      referenceArchive.content.posts.slice(0, 6),
    );
    assert.deepEqual(
      multCapArchive.content.postEditHistory,
      referenceArchive.content.postEditHistory.slice(0, 6),
    );

    // Boundary 3: maxRecords === 5 (non-multiple of batchSize=3, < 7) -> truncated
    const oddCapArchive = await buildFullUserArchive(
      db,
      keysetUserId,
      resolveExportConfig({ EXPORT_MAX_RECORDS_PER_CATEGORY: '5' }),
      fixedNow,
      { batchSize: 3 },
    );
    assert.equal(oddCapArchive.truncated, true);
    assert.equal(oddCapArchive.summary.posts, 5);
    assert.deepEqual(
      oddCapArchive.content.posts,
      referenceArchive.content.posts.slice(0, 5),
    );

    // Boundary 4: maxRecords === 2 (< batchSize=3) -> completes in 2 batched round-trips with truncated=true
    const page1CapMetrics = createExportD1Metrics();
    const page1CapArchive = await buildFullUserArchive(
      createTracingD1(db, page1CapMetrics),
      keysetUserId,
      resolveExportConfig({ EXPORT_MAX_RECORDS_PER_CATEGORY: '2' }),
      fixedNow,
      { batchSize: 3 },
    );
    assert.equal(page1CapArchive.truncated, true);
    assert.equal(page1CapArchive.summary.posts, 2);
    assert.equal(page1CapMetrics.roundTrips, 2);
    assert.equal(page1CapMetrics.singleCalls, 0);
  });

  it('enforces bounded concurrency cap on continuation pages and uses keyset pagination across all 5 CSV categories', async () => {
    const metrics = createExportD1Metrics();
    const tracedDb = createTracingD1(db, metrics, 5);
    const config = resolveExportConfig({
      EXPORT_MAX_RECORDS_PER_CATEGORY: '5000',
    });

    const archive = await buildFullUserArchive(
      tracedDb,
      keysetUserId,
      config,
      fixedNow,
      { batchSize: 2, maxConcurrency: EXPORT_MAX_CONCURRENCY },
    );

    assert.equal(archive.summary.totalRecords, 14 * 7);
    assert.ok(
      metrics.maxInFlight <= EXPORT_MAX_CONCURRENCY,
      `Expected peak concurrency <= ${EXPORT_MAX_CONCURRENCY}, got ${metrics.maxInFlight}`,
    );
    assert.ok(
      metrics.maxInFlight >= 2,
      `Expected concurrent continuation scheduling (>= 2 in-flight), got ${metrics.maxInFlight}`,
    );
    for (const q of metrics.queries) {
      assert.doesNotMatch(q.sql, /\bOFFSET\b/i);
    }

    // Verify all 5 CSV categories execute without OFFSET
    for (const category of EXPORT_CSV_CATEGORIES) {
      const csvMetrics = createExportD1Metrics();
      const csvRes = await buildCategoryCsv(
        createTracingD1(db, csvMetrics),
        keysetUserId,
        category,
        config,
        fixedNow,
      );
      assert.ok(csvRes.recordCount >= 7);
      assert.equal(csvRes.truncated, false);
      for (const q of csvMetrics.queries) {
        assert.doesNotMatch(
          q.sql,
          /\bOFFSET\b/i,
          `Unexpected OFFSET in CSV category ${category}: ${q.sql}`,
        );
      }
    }
  });

  it('preserves asymmetric follows/followers direction, dual-param nowIso filtering across pages, 3-tuple list_members order, and all 5 CSV categories fields and truncation flags', async () => {
    const asymUserId = `expks_asym_${runId}`;
    const followingIds = Array.from(
      { length: 5 },
      (_, i) => `expks_fwing_${runId}_${String(i).padStart(2, '0')}`,
    );
    const followerIds = Array.from(
      { length: 4 },
      (_, i) => `expks_fwer_${runId}_${String(i).padStart(2, '0')}`,
    );
    const expiredPeerId = `expks_exppeer_${runId}`;
    const listWithMembersId = `expks_alist_1_${runId}`;
    const emptyListId = `expks_alist_2_${runId}`;
    const pastIso = '2026-12-24T00:00:00.000Z';

    await seedUserWithSession(db, asymUserId, `AsymUser_${runId}`, 'asym bio');

    try {
      const seedStmts: D1PreparedStatement[] = [];
      for (const id of [...followingIds, ...followerIds, expiredPeerId]) {
        seedStmts.push(
          db
            .prepare(
              `INSERT OR REPLACE INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?)`,
            )
            .bind(id, `${id}@test.local`, `Nick_${id}`, id, tsA, tsA),
        );
      }

      // Asymmetric follows (asymUser -> followingIds) and followers (followerIds -> asymUser)
      for (const id of followingIds) {
        seedStmts.push(
          db
            .prepare(
              `INSERT INTO user_follows (follower_id, following_id, created_at)
               VALUES (?, ?, ?)`,
            )
            .bind(asymUserId, id, tsA),
        );
      }
      for (const id of followerIds) {
        seedStmts.push(
          db
            .prepare(
              `INSERT INTO user_follows (follower_id, following_id, created_at)
               VALUES (?, ?, ?)`,
            )
            .bind(id, asymUserId, tsA),
        );
      }

      // 5 active mutes + 1 expired mute (must stay excluded on continuation pages)
      for (const id of followingIds) {
        seedStmts.push(
          db
            .prepare(
              `INSERT INTO user_mutes (muter_id, muted_id, mute_notifications, expires_at, created_at)
               VALUES (?, ?, 1, ?, ?)`,
            )
            .bind(asymUserId, id, futureIso, tsA),
        );
      }
      seedStmts.push(
        db
          .prepare(
            `INSERT INTO user_mutes (muter_id, muted_id, mute_notifications, expires_at, created_at)
             VALUES (?, ?, 1, ?, ?)`,
          )
          .bind(asymUserId, expiredPeerId, pastIso, tsB),
      );

      // 5 active muted words + 1 expired muted word
      for (let i = 0; i < 5; i += 1) {
        seedStmts.push(
          db
            .prepare(
              `INSERT INTO user_muted_words (id, user_id, keyword, target, actor_scope, mute_notifications, expires_at, created_at)
               VALUES (?, ?, ?, 'both', 'all', 1, ?, ?)`,
            )
            .bind(
              `expks_amw_${runId}_${i}`,
              asymUserId,
              `active_kw_${i}`,
              futureIso,
              tsA,
            ),
        );
      }
      seedStmts.push(
        db
          .prepare(
            `INSERT INTO user_muted_words (id, user_id, keyword, target, actor_scope, mute_notifications, expires_at, created_at)
             VALUES (?, ?, ?, 'both', 'all', 1, ?, ?)`,
          )
          .bind(
            `expks_amw_expired_${runId}`,
            asymUserId,
            'expired_kw',
            pastIso,
            tsB,
          ),
      );

      // 2 lists: 1 with 4 members (with same added_at ties) + 1 empty list
      seedStmts.push(
        db
          .prepare(
            `INSERT INTO user_lists (id, owner_id, name, description, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            listWithMembersId,
            asymUserId,
            'Active List',
            'Has members',
            tsA,
            tsA,
          ),
        db
          .prepare(
            `INSERT INTO user_lists (id, owner_id, name, description, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            emptyListId,
            asymUserId,
            'Placeholder List',
            'No members',
            tsB,
            tsB,
          ),
      );
      for (let i = 0; i < 4; i += 1) {
        seedStmts.push(
          db
            .prepare(
              `INSERT INTO user_list_members (list_id, member_user_id, added_at)
               VALUES (?, ?, ?)`,
            )
            .bind(listWithMembersId, followingIds[i], tsA),
        );
      }

      await db.batch(seedStmts);

      const fullConfig = resolveExportConfig({
        EXPORT_MAX_RECORDS_PER_CATEGORY: '5000',
      });
      const multiPageArchive = await buildFullUserArchive(
        db,
        asymUserId,
        fullConfig,
        fixedNow,
        { batchSize: 2 },
      );
      const singlePageArchive = await buildFullUserArchive(
        db,
        asymUserId,
        fullConfig,
        fixedNow,
        { batchSize: 1000 },
      );

      assert.deepEqual(multiPageArchive, singlePageArchive);

      // Verify follows and followers are strictly distinct and ordered DESC by userId on timestamp ties
      assert.deepEqual(
        multiPageArchive.social.follows.map((f) => f.userId),
        [...followingIds].reverse(),
      );
      assert.deepEqual(
        multiPageArchive.social.followers.map((f) => f.userId),
        [...followerIds].reverse(),
      );

      // Verify expired mutes and muted_words are filtered out across continuation pages
      assert.equal(multiPageArchive.safety.mutes.length, 5);
      assert.ok(
        !multiPageArchive.safety.mutes.some((m) => m.userId === expiredPeerId),
      );
      assert.equal(multiPageArchive.safety.mutedWords.length, 5);
      assert.ok(
        !multiPageArchive.safety.mutedWords.some(
          (mw) => mw.keyword === 'expired_kw',
        ),
      );

      // Verify 3-tuple cursor ordering on user_list_members across page boundaries
      const activeList = multiPageArchive.social.lists.find(
        (l) => l.id === listWithMembersId,
      );
      assert.ok(activeList);
      assert.deepEqual(
        activeList.members.map((m) => m.userId),
        followingIds.slice(0, 4).reverse(),
      );

      // Verify all 5 CSV categories headers, record counts, and truncation flags
      const cap5Config = resolveExportConfig({
        EXPORT_MAX_RECORDS_PER_CATEGORY: '5',
      });
      const expectedHeaders: Record<
        (typeof EXPORT_CSV_CATEGORIES)[number],
        string
      > = {
        follows: 'user_id,nickname,bio,followed_at',
        blocks: 'user_id,nickname,blocked_at',
        mutes: 'user_id,nickname,mute_notifications,expires_at,muted_at',
        muted_words:
          'keyword,target,actor_scope,mute_notifications,expires_at,created_at,action,contexts,whole_word',
        lists:
          'list_id,list_name,list_description,member_user_id,member_nickname,added_at',
      };

      for (const category of EXPORT_CSV_CATEGORIES) {
        const capped = await buildCategoryCsv(
          db,
          keysetUserId,
          category,
          cap5Config,
          fixedNow,
        );
        const firstLine = capped.csv.slice(UTF8_BOM.length).split('\r\n')[0];
        assert.equal(firstLine, expectedHeaders[category]);
        assert.equal(capped.truncated, true);
        if (category !== 'lists') {
          assert.equal(capped.recordCount, 5);
        }
      }

      // Verify lists CSV keeps empty-member placeholder row and merges membersTruncated (listsTruncated=false, membersTruncated=true)
      const membersOnlyTruncRes = await buildCategoryCsv(
        db,
        asymUserId,
        'lists',
        resolveExportConfig({ EXPORT_MAX_RECORDS_PER_CATEGORY: '3' }),
        fixedNow,
      );
      assert.equal(membersOnlyTruncRes.truncated, true);
      assert.equal(membersOnlyTruncRes.recordCount, 4); // 3 truncated members + 1 empty list placeholder row
      assert.ok(
        membersOnlyTruncRes.csv.includes(
          `${emptyListId},Placeholder List,No members,,,`,
        ),
      );
    } finally {
      await db.batch([
        db
          .prepare(`DELETE FROM user_muted_words WHERE user_id = ?`)
          .bind(asymUserId),
        db
          .prepare(`DELETE FROM user_mutes WHERE muter_id = ?`)
          .bind(asymUserId),
        db
          .prepare(`DELETE FROM user_list_members WHERE list_id IN (?, ?)`)
          .bind(listWithMembersId, emptyListId),
        db
          .prepare(`DELETE FROM user_lists WHERE owner_id = ?`)
          .bind(asymUserId),
        db
          .prepare(
            `DELETE FROM user_follows WHERE follower_id = ? OR following_id = ?`,
          )
          .bind(asymUserId, asymUserId),
        db.prepare(`DELETE FROM sessions WHERE user_id = ?`).bind(asymUserId),
        db
          .prepare(`DELETE FROM user_profiles WHERE user_id = ?`)
          .bind(asymUserId),
        db
          .prepare(
            `DELETE FROM users WHERE id LIKE ? OR id LIKE ? OR id LIKE ? OR id = ?`,
          )
          .bind(
            `expks_fwing_${runId}_%`,
            `expks_fwer_${runId}_%`,
            asymUserId,
            expiredPeerId,
          ),
      ]);
    }
  });
});
