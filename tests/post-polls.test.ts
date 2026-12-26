import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type {
  D1Database,
  DurableObjectNamespace,
} from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { sha256Hex } from '../src/lib/crypto';
import type { PollSummary } from '../src/lib/polls';
import { deletePostCascade } from '../src/lib/posts';
import { postRoutes } from '../src/routes/posts';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/posts', postRoutes);

function createNoopRealtimeNamespace(): DurableObjectNamespace {
  return {
    idFromName(name: string) {
      return { name } as unknown as ReturnType<
        DurableObjectNamespace['idFromName']
      >;
    },
    get() {
      return {
        async fetch() {
          return new Response(JSON.stringify({ ok: true }), { status: 200 });
        },
      } as unknown as ReturnType<DurableObjectNamespace['get']>;
    },
  } as unknown as DurableObjectNamespace;
}

describe('D1 native post polls (create, hydrate, vote, concurrency, cascade delete)', () => {
  let disposeProxy: () => Promise<void>;
  let db: D1Database;

  const prefix = `polls_${Date.now()}`;
  const authorId = `${prefix}_author`;
  const voter1Id = `${prefix}_voter1`;
  const voter2Id = `${prefix}_voter2`;
  const authorToken = `${prefix}_author_tok`;
  const voter1Token = `${prefix}_voter1_tok`;
  const voter2Token = `${prefix}_voter2_tok`;
  const createdPostIds: string[] = [];

  function authedHeaders(token: string) {
    return {
      'Content-Type': 'application/json',
      Cookie: `session_token=${token}`,
    };
  }

  function makeEnv() {
    return {
      DB: db,
      USER_REALTIME: createNoopRealtimeNamespace(),
    } as AppEnv['Bindings'];
  }

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve('wrangler.toml'),
      persist: { path: path.resolve('.wrangler/state/v3') },
    });
    disposeProxy = proxy.dispose;
    db = proxy.env.DB;

    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 86400_000).toISOString();
    const [authorHash, voter1Hash, voter2Hash] = await Promise.all([
      sha256Hex(authorToken),
      sha256Hex(voter1Token),
      sha256Hex(voter2Token),
    ]);

    await db.batch([
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
           VALUES (?, ?, 'PollAuthor', 'seed1', ?, ?)`,
        )
        .bind(authorId, `${authorId}@example.com`, now, now),
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
           VALUES (?, ?, 'PollVoter1', 'seed2', ?, ?)`,
        )
        .bind(voter1Id, `${voter1Id}@example.com`, now, now),
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
           VALUES (?, ?, 'PollVoter2', 'seed3', ?, ?)`,
        )
        .bind(voter2Id, `${voter2Id}@example.com`, now, now),
      db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(`${prefix}_s1`, authorId, authorHash, expiresAt, now),
      db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(`${prefix}_s2`, voter1Id, voter1Hash, expiresAt, now),
      db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(`${prefix}_s3`, voter2Id, voter2Hash, expiresAt, now),
    ]);
  });

  after(async () => {
    for (const postId of createdPostIds) {
      await deletePostCascade(makeEnv(), postId);
    }
    await db.batch([
      db
        .prepare('DELETE FROM sessions WHERE user_id IN (?, ?, ?)')
        .bind(authorId, voter1Id, voter2Id),
      db
        .prepare('DELETE FROM users WHERE id IN (?, ?, ?)')
        .bind(authorId, voter1Id, voter2Id),
    ]);
    await disposeProxy();
  });

  it('rejects invalid poll payloads and image+poll mutual exclusivity with 400', async () => {
    const cases: Array<{ name: string; body: Record<string, unknown> }> = [
      {
        name: 'image + poll mutual exclusivity',
        body: {
          content: 'Both image and poll',
          imageUrl: 'https://example.com/a.png',
          poll: {
            options: ['A', 'B'],
            multiple: false,
            durationSeconds: 3600,
          },
        },
      },
      {
        name: 'fewer than 2 options',
        body: {
          content: 'Too few options',
          poll: {
            options: ['OnlyOne'],
            multiple: false,
            durationSeconds: 3600,
          },
        },
      },
      {
        name: 'more than 4 options',
        body: {
          content: 'Too many options',
          poll: {
            options: ['1', '2', '3', '4', '5'],
            multiple: false,
            durationSeconds: 3600,
          },
        },
      },
      {
        name: 'empty option',
        body: {
          content: 'Blank option',
          poll: {
            options: ['A', '   '],
            multiple: false,
            durationSeconds: 3600,
          },
        },
      },
      {
        name: 'duplicate options',
        body: {
          content: 'Duplicate options',
          poll: {
            options: ['TypeScript', ' TypeScript '],
            multiple: false,
            durationSeconds: 3600,
          },
        },
      },
      {
        name: 'option > 50 chars',
        body: {
          content: 'Long option',
          poll: {
            options: ['A', 'x'.repeat(51)],
            multiple: false,
            durationSeconds: 3600,
          },
        },
      },
      {
        name: 'invalid duration',
        body: {
          content: 'Bad duration',
          poll: {
            options: ['A', 'B'],
            multiple: false,
            durationSeconds: 1800,
          },
        },
      },
      {
        name: 'non-boolean hideTotals',
        body: {
          content: 'Bad hideTotals',
          poll: {
            options: ['A', 'B'],
            multiple: false,
            hideTotals: 'yes',
            durationSeconds: 3600,
          },
        },
      },
    ];

    for (const tc of cases) {
      const res = await app.request(
        '/api/posts',
        {
          method: 'POST',
          headers: authedHeaders(authorToken),
          body: JSON.stringify(tc.body),
        },
        makeEnv(),
      );
      assert.equal(res.status, 400, `Expected 400 for ${tc.name}`);
      const json = (await res.json()) as { error?: string };
      assert.ok(
        typeof json.error === 'string' && json.error.length > 0,
        `Expected Chinese error message for ${tc.name}`,
      );
    }
  });

  it('creates a single-choice poll, hydrates feed/detail, handles voting, blocks duplicate & concurrent votes', async () => {
    const createRes = await app.request(
      '/api/posts',
      {
        method: 'POST',
        headers: authedHeaders(authorToken),
        body: JSON.stringify({
          content: '技术选型投票：你更喜欢哪种前端构建工具？',
          poll: {
            options: ['Vite', 'Rspack', 'Turbopack'],
            multiple: false,
            durationSeconds: 86400,
          },
        }),
      },
      makeEnv(),
    );
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as {
      ok: true;
      post: { id: string; poll: PollSummary | null };
    };
    const postId = created.post.id;
    createdPostIds.push(postId);

    assert.ok(created.post.poll);
    assert.equal(created.post.poll.multiple, false);
    assert.equal(created.post.poll.options.length, 3);
    assert.equal(created.post.poll.votesCount, 0);
    assert.equal(created.post.poll.votersCount, 0);
    assert.equal(created.post.poll.voted, false);

    const [opt0, opt1] = created.post.poll.options;

    // Unauthenticated vote should be 401
    const unauthRes = await app.request(
      `/api/posts/${postId}/poll/vote`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ optionIds: [opt0.id] }),
      },
      makeEnv(),
    );
    assert.equal(unauthRes.status, 401);

    // Selecting 2 options on single-choice poll should be 400
    const multiOnSingleRes = await app.request(
      `/api/posts/${postId}/poll/vote`,
      {
        method: 'POST',
        headers: authedHeaders(voter1Token),
        body: JSON.stringify({ optionIds: [opt0.id, opt1.id] }),
      },
      makeEnv(),
    );
    assert.equal(multiOnSingleRes.status, 400);

    // Invalid option id should be 400
    const invalidOptRes = await app.request(
      `/api/posts/${postId}/poll/vote`,
      {
        method: 'POST',
        headers: authedHeaders(voter1Token),
        body: JSON.stringify({ optionIds: ['nonexistent-option'] }),
      },
      makeEnv(),
    );
    assert.equal(invalidOptRes.status, 400);

    // Concurrent duplicate votes from voter1: exactly 1 succeeds (200), others fail (409)
    const [voteA, voteB] = await Promise.all([
      app.request(
        `/api/posts/${postId}/poll/vote`,
        {
          method: 'POST',
          headers: authedHeaders(voter1Token),
          body: JSON.stringify({ optionIds: [opt0.id] }),
        },
        makeEnv(),
      ),
      app.request(
        `/api/posts/${postId}/poll/vote`,
        {
          method: 'POST',
          headers: authedHeaders(voter1Token),
          body: JSON.stringify({ optionIds: [opt1.id] }),
        },
        makeEnv(),
      ),
    ]);
    const statuses = [voteA.status, voteB.status].sort();
    assert.deepEqual(statuses, [200, 409]);

    // Sequential duplicate vote from voter1 returns 409
    const dupRes = await app.request(
      `/api/posts/${postId}/poll/vote`,
      {
        method: 'POST',
        headers: authedHeaders(voter1Token),
        body: JSON.stringify({ optionIds: [opt0.id] }),
      },
      makeEnv(),
    );
    assert.equal(dupRes.status, 409);

    // Second user votes for opt1
    const vote2Res = await app.request(
      `/api/posts/${postId}/poll/vote`,
      {
        method: 'POST',
        headers: authedHeaders(voter2Token),
        body: JSON.stringify({ optionIds: [opt1.id] }),
      },
      makeEnv(),
    );
    assert.equal(vote2Res.status, 200);
    const vote2Json = (await vote2Res.json()) as {
      ok: true;
      poll: PollSummary;
    };
    assert.equal(vote2Json.poll.votersCount, 2);
    assert.equal(vote2Json.poll.votesCount, 2);
    assert.equal(vote2Json.poll.voted, true);
    assert.deepEqual(vote2Json.poll.ownOptionIds, [opt1.id]);

    // Verify GET /api/posts/:id hydration for voter2 vs guest
    const detailAuthedRes = await app.request(
      `/api/posts/${postId}`,
      { headers: { Cookie: `session_token=${voter2Token}` } },
      makeEnv(),
    );
    assert.equal(detailAuthedRes.status, 200);
    const detailAuthed = (await detailAuthedRes.json()) as {
      post: { poll: PollSummary | null };
    };
    assert.equal(detailAuthed.post.poll?.voted, true);
    assert.deepEqual(detailAuthed.post.poll?.ownOptionIds, [opt1.id]);

    const detailGuestRes = await app.request(
      `/api/posts/${postId}`,
      {},
      makeEnv(),
    );
    assert.equal(detailGuestRes.status, 200);
    const detailGuest = (await detailGuestRes.json()) as {
      post: { poll: PollSummary | null };
    };
    assert.equal(detailGuest.post.poll?.voted, false);
    assert.deepEqual(detailGuest.post.poll?.ownOptionIds, []);
    assert.equal(detailGuest.post.poll?.votersCount, 2);

    // Verify GET /api/posts feed hydration includes poll
    const feedRes = await app.request(
      '/api/posts?limit=10',
      { headers: { Cookie: `session_token=${voter2Token}` } },
      makeEnv(),
    );
    assert.equal(feedRes.status, 200);
    const feedJson = (await feedRes.json()) as {
      posts: Array<{ id: string; poll: PollSummary | null }>;
    };
    const found = feedJson.posts.find((p) => p.id === postId);
    assert.ok(found?.poll);
    assert.equal(found.poll.votersCount, 2);
    assert.deepEqual(found.poll.ownOptionIds, [opt1.id]);
  });

  it('supports multi-choice voting, rejects expired poll votes, and cleans up via deletePostCascade', async () => {
    const createRes = await app.request(
      '/api/posts',
      {
        method: 'POST',
        headers: authedHeaders(authorToken),
        body: JSON.stringify({
          content: '多选投票：周末想体验哪些功能？',
          poll: {
            options: ['暗色主题', '话题订阅', '投票卡片', '快捷键'],
            multiple: true,
            durationSeconds: 3600,
          },
        }),
      },
      makeEnv(),
    );
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as {
      ok: true;
      post: { id: string; poll: PollSummary };
    };
    const postId = created.post.id;
    const pollId = created.post.poll.id;
    createdPostIds.push(postId);

    const [o0, o1, o2] = created.post.poll.options;

    // Multi-choice vote with 2 options
    const voteRes = await app.request(
      `/api/posts/${postId}/poll/vote`,
      {
        method: 'POST',
        headers: authedHeaders(voter1Token),
        body: JSON.stringify({ optionIds: [o0.id, o2.id] }),
      },
      makeEnv(),
    );
    assert.equal(voteRes.status, 200);
    const voteJson = (await voteRes.json()) as { ok: true; poll: PollSummary };
    assert.equal(voteJson.poll.votersCount, 1);
    assert.equal(voteJson.poll.votesCount, 2);
    assert.deepEqual(voteJson.poll.ownOptionIds, [o0.id, o2.id]);
    assert.equal(voteJson.poll.options[0].votesCount, 1);
    assert.equal(voteJson.poll.options[1].votesCount, 0);
    assert.equal(voteJson.poll.options[2].votesCount, 1);

    // Expire the poll in DB and verify voter2 gets 400 and counts don't change
    const pastIso = new Date(Date.now() - 60_000).toISOString();
    await db
      .prepare('UPDATE post_polls SET expires_at = ? WHERE id = ?')
      .bind(pastIso, pollId)
      .run();

    const expiredVoteRes = await app.request(
      `/api/posts/${postId}/poll/vote`,
      {
        method: 'POST',
        headers: authedHeaders(voter2Token),
        body: JSON.stringify({ optionIds: [o1.id] }),
      },
      makeEnv(),
    );
    assert.equal(expiredVoteRes.status, 400);

    // Cascade delete must clean up post_polls, post_poll_options, and post_poll_votes
    await deletePostCascade(makeEnv(), postId);
    const idx = createdPostIds.indexOf(postId);
    if (idx >= 0) createdPostIds.splice(idx, 1);

    const [pollsCount, optionsCount, votesCount] = await db.batch([
      db
        .prepare('SELECT COUNT(*) AS cnt FROM post_polls WHERE id = ?')
        .bind(pollId),
      db
        .prepare(
          'SELECT COUNT(*) AS cnt FROM post_poll_options WHERE poll_id = ?',
        )
        .bind(pollId),
      db
        .prepare(
          'SELECT COUNT(*) AS cnt FROM post_poll_votes WHERE poll_id = ?',
        )
        .bind(pollId),
    ]);
    assert.equal(
      Number((pollsCount.results?.[0] as { cnt: number })?.cnt ?? -1),
      0,
    );
    assert.equal(
      Number((optionsCount.results?.[0] as { cnt: number })?.cnt ?? -1),
      0,
    );
    assert.equal(
      Number((votesCount.results?.[0] as { cnt: number })?.cnt ?? -1),
      0,
    );
  });

  it('masks option votesCount as null while active when hideTotals is enabled and reveals real counts after expiration', async () => {
    const createRes = await app.request(
      '/api/posts',
      {
        method: 'POST',
        headers: authedHeaders(authorToken),
        body: JSON.stringify({
          content: '盲投调研：截止前隐藏各选项票数',
          poll: {
            options: ['选项一', '选项二', '选项三'],
            multiple: false,
            hideTotals: true,
            durationSeconds: 86400,
          },
        }),
      },
      makeEnv(),
    );
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as {
      ok: true;
      post: { id: string; poll: PollSummary };
    };
    const postId = created.post.id;
    const pollId = created.post.poll.id;
    createdPostIds.push(postId);

    assert.equal(created.post.poll.hideTotals, true);
    assert.equal(created.post.poll.expired, false);
    assert.deepEqual(
      created.post.poll.options.map((o) => o.votesCount),
      [null, null, null],
    );

    const [opt0, opt1] = created.post.poll.options;

    // voter1 votes for opt0: response must keep option votesCount === null
    const vote1Res = await app.request(
      `/api/posts/${postId}/poll/vote`,
      {
        method: 'POST',
        headers: authedHeaders(voter1Token),
        body: JSON.stringify({ optionIds: [opt0.id] }),
      },
      makeEnv(),
    );
    assert.equal(vote1Res.status, 200);
    const vote1Json = (await vote1Res.json()) as {
      ok: true;
      poll: PollSummary;
    };
    assert.equal(vote1Json.poll.hideTotals, true);
    assert.equal(vote1Json.poll.voted, true);
    assert.deepEqual(vote1Json.poll.ownOptionIds, [opt0.id]);
    assert.equal(vote1Json.poll.votersCount, 1);
    assert.equal(vote1Json.poll.votesCount, 1);
    assert.deepEqual(
      vote1Json.poll.options.map((o) => o.votesCount),
      [null, null, null],
    );

    // voter2 votes for opt1
    const vote2Res = await app.request(
      `/api/posts/${postId}/poll/vote`,
      {
        method: 'POST',
        headers: authedHeaders(voter2Token),
        body: JSON.stringify({ optionIds: [opt1.id] }),
      },
      makeEnv(),
    );
    assert.equal(vote2Res.status, 200);
    const vote2Json = (await vote2Res.json()) as {
      ok: true;
      poll: PollSummary;
    };
    assert.equal(vote2Json.poll.votersCount, 2);
    assert.deepEqual(
      vote2Json.poll.options.map((o) => o.votesCount),
      [null, null, null],
    );

    // Detail & feed endpoints must still mask option votesCount before expiration
    const detailActiveRes = await app.request(
      `/api/posts/${postId}`,
      { headers: { Cookie: `session_token=${voter1Token}` } },
      makeEnv(),
    );
    assert.equal(detailActiveRes.status, 200);
    const detailActive = (await detailActiveRes.json()) as {
      post: { poll: PollSummary };
    };
    assert.equal(detailActive.post.poll.hideTotals, true);
    assert.equal(detailActive.post.poll.expired, false);
    assert.deepEqual(
      detailActive.post.poll.options.map((o) => o.votesCount),
      [null, null, null],
    );

    const feedActiveRes = await app.request(
      '/api/posts?limit=10',
      { headers: { Cookie: `session_token=${voter1Token}` } },
      makeEnv(),
    );
    assert.equal(feedActiveRes.status, 200);
    const feedActive = (await feedActiveRes.json()) as {
      posts: Array<{ id: string; poll: PollSummary | null }>;
    };
    const foundActive = feedActive.posts.find((p) => p.id === postId);
    assert.ok(foundActive?.poll);
    assert.equal(foundActive.poll.hideTotals, true);
    assert.deepEqual(
      foundActive.poll.options.map((o) => o.votesCount),
      [null, null, null],
    );

    // Expire the poll in DB -> server must reveal real option counts
    const pastIso = new Date(Date.now() - 60_000).toISOString();
    await db
      .prepare('UPDATE post_polls SET expires_at = ? WHERE id = ?')
      .bind(pastIso, pollId)
      .run();

    const detailExpiredRes = await app.request(
      `/api/posts/${postId}`,
      { headers: { Cookie: `session_token=${voter1Token}` } },
      makeEnv(),
    );
    assert.equal(detailExpiredRes.status, 200);
    const detailExpired = (await detailExpiredRes.json()) as {
      post: { poll: PollSummary };
    };
    assert.equal(detailExpired.post.poll.hideTotals, true);
    assert.equal(detailExpired.post.poll.expired, true);
    assert.deepEqual(
      detailExpired.post.poll.options.map((o) => o.votesCount),
      [1, 1, 0],
    );
  });
});
