import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import { userRoutes } from '../src/routes/users';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/users', userRoutes);

interface UserResponse {
  user: {
    id: string;
    isSelf: boolean;
    privateNote?: string;
    [key: string]: unknown;
  };
}

interface NoteUpdateResponse {
  ok?: boolean;
  privateNote?: string;
  error?: string;
}

describe('User private notes API (PUT /api/users/:id/note & GET /:id, /:id/card)', () => {
  let disposeProxy: (() => Promise<void>) | undefined;
  let db: D1Database;

  const prefix = `privnote_${Date.now()}`;
  const authorId = `${prefix}_author`;
  const targetId = `${prefix}_target`;
  const otherViewerId = `${prefix}_other`;
  const blockedTargetId = `${prefix}_blocked`;
  const mutedTargetId = `${prefix}_muted`;
  const suspendedTargetId = `${prefix}_suspended`;

  const authorToken = `${prefix}_author_tok`;
  const targetToken = `${prefix}_target_tok`;
  const otherToken = `${prefix}_other_tok`;

  const nowIso = '2026-06-01T00:00:00.000Z';
  const futureExp = '2099-01-01T00:00:00.000Z';

  const allUserIds = [
    authorId,
    targetId,
    otherViewerId,
    blockedTargetId,
    mutedTargetId,
    suspendedTargetId,
  ];

  async function req(
    pathname: string,
    options: {
      method?: string;
      token?: string;
      body?: unknown;
      rawBody?: string;
    } = {},
  ): Promise<Response> {
    const headers: Record<string, string> = {};
    if (options.token) {
      headers.Cookie = `${USER_SESSION_COOKIE}=${options.token}`;
    }
    let bodyStr: string | undefined;
    if (options.rawBody !== undefined) {
      headers['Content-Type'] = 'application/json';
      bodyStr = options.rawBody;
    } else if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      bodyStr = JSON.stringify(options.body);
    }
    return app.fetch(
      new Request(`http://localhost${pathname}`, {
        method: options.method ?? 'GET',
        headers,
        body: bodyStr,
      }),
      { DB: db },
    );
  }

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    db = proxy.env.DB;
    disposeProxy = proxy.dispose;

    const users = [
      { id: authorId, nick: 'NoteAuthor', status: 'active' },
      { id: targetId, nick: 'NoteTarget', status: 'active' },
      { id: otherViewerId, nick: 'NoteOther', status: 'active' },
      { id: blockedTargetId, nick: 'NoteBlocked', status: 'active' },
      { id: mutedTargetId, nick: 'NoteMuted', status: 'active' },
      { id: suspendedTargetId, nick: 'NoteSuspended', status: 'suspended' },
    ];

    for (const u of users) {
      await db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, status, is_private, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`,
        )
        .bind(
          u.id,
          `${u.id}@example.com`,
          u.nick,
          u.nick.toLowerCase(),
          `seed_${u.id}`,
          u.status,
          nowIso,
          nowIso,
        )
        .run();
    }

    const sessions: Array<[string, string]> = [
      [authorId, authorToken],
      [targetId, targetToken],
      [otherViewerId, otherToken],
    ];
    for (const [uid, tok] of sessions) {
      const tokenHash = await sha256Hex(tok);
      await db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(crypto.randomUUID(), uid, tokenHash, futureExp, nowIso)
        .run();
    }

    await db
      .prepare(
        `INSERT INTO user_blocks (blocker_id, blocked_id, created_at)
         VALUES (?, ?, ?)`,
      )
      .bind(authorId, blockedTargetId, nowIso)
      .run();

    await db
      .prepare(
        `INSERT INTO user_mutes (muter_id, muted_id, mute_notifications, expires_at, created_at)
         VALUES (?, ?, 1, NULL, ?)`,
      )
      .bind(authorId, mutedTargetId, nowIso)
      .run();
  });

  after(async () => {
    try {
      const ph = allUserIds.map(() => '?').join(', ');
      await db.batch([
        db
          .prepare(
            `DELETE FROM user_private_notes WHERE author_id IN (${ph}) OR target_user_id IN (${ph})`,
          )
          .bind(...allUserIds, ...allUserIds),
        db
          .prepare(
            `DELETE FROM user_blocks WHERE blocker_id IN (${ph}) OR blocked_id IN (${ph})`,
          )
          .bind(...allUserIds, ...allUserIds),
        db
          .prepare(
            `DELETE FROM user_mutes WHERE muter_id IN (${ph}) OR muted_id IN (${ph})`,
          )
          .bind(...allUserIds, ...allUserIds),
        db
          .prepare(`DELETE FROM sessions WHERE user_id IN (${ph})`)
          .bind(...allUserIds),
        db.prepare(`DELETE FROM users WHERE id IN (${ph})`).bind(...allUserIds),
      ]);
    } finally {
      await disposeProxy?.();
    }
  });

  it('rejects unauthenticated writes, self notes, missing/suspended targets, and invalid payloads', async () => {
    // 1. Unauthenticated -> 401
    const unauth = await req(`/api/users/${targetId}/note`, {
      method: 'PUT',
      body: { note: '未登录备注' },
    });
    assert.equal(unauth.status, 401);

    // 2. Self via own id -> 400
    const selfById = await req(`/api/users/${authorId}/note`, {
      method: 'PUT',
      token: authorToken,
      body: { note: '给自己备注' },
    });
    assert.equal(selfById.status, 400);

    // 3. Self via 'me' -> 400
    const selfByMe = await req('/api/users/me/note', {
      method: 'PUT',
      token: authorToken,
      body: { note: '给自己备注' },
    });
    assert.equal(selfByMe.status, 400);

    // 4. Non-existent target -> 404
    const missing = await req(`/api/users/${prefix}_missing/note`, {
      method: 'PUT',
      token: authorToken,
      body: { note: '不存在的用户' },
    });
    assert.equal(missing.status, 404);

    // 5. Suspended target -> 404
    const suspended = await req(`/api/users/${suspendedTargetId}/note`, {
      method: 'PUT',
      token: authorToken,
      body: { note: '已封禁用户' },
    });
    assert.equal(suspended.status, 404);

    // 6. Malformed JSON -> 400
    const malformed = await req(`/api/users/${targetId}/note`, {
      method: 'PUT',
      token: authorToken,
      rawBody: '{not-valid-json',
    });
    assert.equal(malformed.status, 400);

    // 7. Non-string note -> 400
    const nonString = await req(`/api/users/${targetId}/note`, {
      method: 'PUT',
      token: authorToken,
      body: { note: 12345 },
    });
    assert.equal(nonString.status, 400);
  });

  it('enforces 500 Unicode code point limit (including CJK and emoji) and trims whitespace', async () => {
    // 500 Unicode characters consisting of 499 CJK chars + 1 surrogate-pair emoji (UTF-16 length = 501, code points = 500)
    const exact500 = `${'备'.repeat(499)}😀`;
    assert.equal(exact500.length, 501);
    assert.equal(Array.from(exact500).length, 500);

    const okRes = await req(`/api/users/${targetId}/note`, {
      method: 'PUT',
      token: authorToken,
      body: { note: `  ${exact500}  \n` },
    });
    assert.equal(okRes.status, 200);
    const okData = (await okRes.json()) as NoteUpdateResponse;
    assert.equal(okData.ok, true);
    assert.equal(okData.privateNote, exact500);

    // 501 Unicode characters -> 400
    const over500 = `${'备'.repeat(500)}😀`;
    assert.equal(Array.from(over500).length, 501);
    const failRes = await req(`/api/users/${targetId}/note`, {
      method: 'PUT',
      token: authorToken,
      body: { note: over500 },
    });
    assert.equal(failRes.status, 400);
  });

  it('upserts, enforces strict privacy isolation on /:id and /:id/card, and deletes row on empty/whitespace note', async () => {
    // Save note by author for target
    const saveRes = await req(`/api/users/${targetId}/note`, {
      method: 'PUT',
      token: authorToken,
      body: { note: '  技术沙龙认识的后端工程师  ' },
    });
    assert.equal(saveRes.status, 200);
    assert.equal(saveRes.headers.get('cache-control'), 'private, no-store');
    const saved = (await saveRes.json()) as NoteUpdateResponse;
    assert.equal(saved.ok, true);
    assert.equal(saved.privateNote, '技术沙龙认识的后端工程师');

    // Author sees note on both GET /:id and GET /:id/card with private cache headers
    const [authorProfileRes, authorCardRes] = await Promise.all([
      req(`/api/users/${targetId}`, { token: authorToken }),
      req(`/api/users/${targetId}/card`, { token: authorToken }),
    ]);
    assert.equal(authorProfileRes.status, 200);
    assert.equal(authorCardRes.status, 200);
    assert.equal(authorProfileRes.headers.get('vary'), 'Cookie');
    assert.equal(
      authorProfileRes.headers.get('cache-control'),
      'private, no-store',
    );
    assert.equal(authorCardRes.headers.get('vary'), 'Cookie');
    assert.equal(
      authorCardRes.headers.get('cache-control'),
      'private, no-store',
    );
    const authorProfile = ((await authorProfileRes.json()) as UserResponse)
      .user;
    const authorCard = ((await authorCardRes.json()) as UserResponse).user;
    assert.equal(authorProfile.privateNote, '技术沙龙认识的后端工程师');
    assert.equal(authorCard.privateNote, '技术沙龙认识的后端工程师');

    // Other logged-in user sees empty privateNote (strict isolation)
    const [otherProfileRes, otherCardRes] = await Promise.all([
      req(`/api/users/${targetId}`, { token: otherToken }),
      req(`/api/users/${targetId}/card`, { token: otherToken }),
    ]);
    const otherProfile = ((await otherProfileRes.json()) as UserResponse).user;
    const otherCard = ((await otherCardRes.json()) as UserResponse).user;
    assert.equal(otherProfile.privateNote, '');
    assert.equal(otherCard.privateNote, '');

    // Target viewing self omits privateNote completely
    const [selfProfileRes, selfCardRes] = await Promise.all([
      req('/api/users/me', { token: targetToken }),
      req('/api/users/me/card', { token: targetToken }),
    ]);
    const selfProfile = ((await selfProfileRes.json()) as UserResponse).user;
    const selfCard = ((await selfCardRes.json()) as UserResponse).user;
    assert.equal('privateNote' in selfProfile, false);
    assert.equal('privateNote' in selfCard, false);

    // Anonymous visitor omits privateNote completely
    const [anonProfileRes, anonCardRes] = await Promise.all([
      req(`/api/users/${targetId}`),
      req(`/api/users/${targetId}/card`),
    ]);
    const anonProfile = ((await anonProfileRes.json()) as UserResponse).user;
    const anonCard = ((await anonCardRes.json()) as UserResponse).user;
    assert.equal('privateNote' in anonProfile, false);
    assert.equal('privateNote' in anonCard, false);

    // Update existing note via UPSERT
    const updateRes = await req(`/api/users/${targetId}/note`, {
      method: 'PUT',
      token: authorToken,
      body: { note: '已更新的私密备注' },
    });
    assert.equal(updateRes.status, 200);
    const updatedCardRes = await req(`/api/users/${targetId}/card`, {
      token: authorToken,
    });
    const updatedCard = ((await updatedCardRes.json()) as UserResponse).user;
    assert.equal(updatedCard.privateNote, '已更新的私密备注');

    // Clear with whitespace-only note -> deletes DB row
    const clearRes = await req(`/api/users/${targetId}/note`, {
      method: 'PUT',
      token: authorToken,
      body: { note: '   \n\t  ' },
    });
    assert.equal(clearRes.status, 200);
    const cleared = (await clearRes.json()) as NoteUpdateResponse;
    assert.equal(cleared.ok, true);
    assert.equal(cleared.privateNote, '');

    const rowAfterClear = await db
      .prepare(
        'SELECT note FROM user_private_notes WHERE author_id = ? AND target_user_id = ?',
      )
      .bind(authorId, targetId)
      .first<{ note: string }>();
    assert.equal(rowAfterClear, null);

    const afterClearProfile = (
      (await (
        await req(`/api/users/${targetId}`, { token: authorToken })
      ).json()) as UserResponse
    ).user;
    assert.equal(afterClearProfile.privateNote, '');
  });

  it('allows viewing, editing, and clearing private notes for blocked and muted targets', async () => {
    for (const [id, text] of [
      [blockedTargetId, '拉黑原因：频繁垃圾广告'],
      [mutedTargetId, '屏蔽原因：近期刷屏'],
    ] as const) {
      const saveRes = await req(`/api/users/${id}/note`, {
        method: 'PUT',
        token: authorToken,
        body: { note: text },
      });
      assert.equal(saveRes.status, 200);

      const [profileRes, cardRes] = await Promise.all([
        req(`/api/users/${id}`, { token: authorToken }),
        req(`/api/users/${id}/card`, { token: authorToken }),
      ]);
      const profile = ((await profileRes.json()) as UserResponse).user;
      const card = ((await cardRes.json()) as UserResponse).user;
      assert.equal(profile.privateNote, text);
      assert.equal(card.privateNote, text);

      const clearRes = await req(`/api/users/${id}/note`, {
        method: 'PUT',
        token: authorToken,
        body: { note: '' },
      });
      assert.equal(clearRes.status, 200);
      const afterCard = (
        (await (
          await req(`/api/users/${id}/card`, { token: authorToken })
        ).json()) as UserResponse
      ).user;
      assert.equal(afterCard.privateNote, '');
    }
  });
});
