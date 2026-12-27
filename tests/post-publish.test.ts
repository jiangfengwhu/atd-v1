import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type {
  D1Database,
  D1PreparedStatement,
} from '@cloudflare/workers-types';
import type { ResolvedMention } from '../src/lib/mentions';
import {
  OFFICIAL_FEEDBACK_USER_ID,
  OFFICIAL_TRENDS_USER_ID,
} from '../src/lib/official';
import {
  buildOfficialFeedbackTicketStatements,
  buildQuoteMetricsAndHeatStatements,
  dispatchPostPublishSideEffects,
  filterPostMentionRecipients,
  findOfficialFeedbackMention,
  loadAndValidateQuotedPost,
  loadQuotedPostRow,
  QUOTED_POST_SELECT_BASE_SQL,
  runPostPublishPreflight,
  validatePostContentPayload,
  validatePostPolicies,
} from '../src/lib/post-publish';
import { POST_QUOTE_VISIBILITY_ERROR } from '../src/lib/post-visibility';
import type { QuotedPostRow } from '../src/lib/posts-query';
import {
  QUOTE_BLOCKED_REASON,
  QUOTE_POLICY_FOLLOWERS_REASON,
  QUOTE_POLICY_NOBODY_REASON,
} from '../src/lib/quote-policy';
import type { Bindings } from '../src/types';

interface RecordedStatement {
  sql: string;
  params: unknown[];
}

function createMockDb(options?: {
  onFirst?: (record: RecordedStatement) => unknown;
  onAll?: (record: RecordedStatement) => { results: unknown[] };
  onRun?: (record: RecordedStatement) => unknown;
}) {
  const prepared: RecordedStatement[] = [];
  const batchCalls: RecordedStatement[][] = [];

  const db = {
    prepare(sql: string) {
      const record: RecordedStatement = { sql, params: [] };
      prepared.push(record);
      const stmt = {
        __record: record,
        bind(...params: unknown[]) {
          record.params = params;
          return stmt;
        },
        async first() {
          return options?.onFirst ? options.onFirst(record) : null;
        },
        async all() {
          return options?.onAll ? options.onAll(record) : { results: [] };
        },
        async run() {
          return options?.onRun
            ? options.onRun(record)
            : { success: true, meta: { changes: 1 } };
        },
      };
      return stmt as unknown as D1PreparedStatement;
    },
    async batch(statements: D1PreparedStatement[]) {
      const records = statements.map(
        (stmt) => (stmt as unknown as { __record: RecordedStatement }).__record,
      );
      batchCalls.push(records);
      return records.map((record) => {
        if (options?.onAll) {
          return options.onAll(record);
        }
        return { results: [], success: true, meta: { changes: 1 } };
      });
    },
  } as unknown as D1Database;

  return { db, prepared, batchCalls };
}

function makeQuotedPostRow(
  overrides: Partial<QuotedPostRow> = {},
): QuotedPostRow {
  return {
    id: 'quoted-1',
    author_id: 'author-2',
    content: '原动态正文',
    image_url: '',
    images_json: '[]',
    tags_json: '[]',
    content_warning: '',
    is_sensitive: 0,
    quote_policy: 'everyone',
    visibility: 'public',
    created_at: '2026-01-01T00:00:00.000Z',
    edited_at: null,
    author_nickname: 'Alice',
    author_avatar_seed: 'seed-alice',
    author_avatar_url: '',
    author_is_official: 0,
    author_official_badge: '',
    ...overrides,
  };
}

describe('post-publish validatePostPolicies', () => {
  it('applies defaults for omitted, null, and empty policy fields', () => {
    const res = validatePostPolicies({
      replyPolicy: undefined,
      quotePolicy: null,
      visibility: '',
    });
    assert.deepEqual(res, {
      ok: true,
      value: {
        replyPolicy: 'everyone',
        quotePolicy: 'everyone',
        visibility: 'public',
      },
    });
  });

  it('accepts valid explicit policies and rejects invalid policy values', () => {
    const valid = validatePostPolicies({
      replyPolicy: 'following',
      quotePolicy: 'nobody',
      visibility: 'unlisted',
    });
    assert.deepEqual(valid, {
      ok: true,
      value: {
        replyPolicy: 'following',
        quotePolicy: 'nobody',
        visibility: 'unlisted',
      },
    });

    assert.deepEqual(validatePostPolicies({ replyPolicy: 'invalid' }), {
      ok: false,
      status: 400,
      error: '评论权限参数无效',
    });
    assert.deepEqual(validatePostPolicies({ quotePolicy: 'invalid' }), {
      ok: false,
      status: 400,
      error: '引用权限参数无效',
    });
    assert.deepEqual(validatePostPolicies({ visibility: 'private' }), {
      ok: false,
      status: 400,
      error: '可见范围参数无效',
    });
  });
});

describe('post-publish validatePostContentPayload', () => {
  it('validates single post payloads and merges inline and explicit tags', () => {
    const res = validatePostContentPayload({
      content: '  今天聊聊 #TypeScript 和架构  ',
      tags: ['Cloudflare', 'TypeScript'],
      contentWarning: '剧透提醒',
      isSensitive: true,
      quotedPostId: '  post-abc  ',
    });
    assert.equal(res.ok, true);
    if (!res.ok) return;
    assert.equal(res.value.content, '今天聊聊 #TypeScript 和架构');
    assert.equal(res.value.contentWarning, '剧透提醒');
    assert.equal(res.value.isSensitive, true);
    assert.equal(res.value.quotedPostId, 'post-abc');
    assert.deepEqual(res.value.tags, ['TypeScript', 'Cloudflare']);
    assert.equal(res.value.poll, null);
  });

  it('rejects empty content, poll+images conflict, invalid tags, and invalid quotedPostId', () => {
    assert.deepEqual(validatePostContentPayload({ content: '   ' }), {
      ok: false,
      status: 400,
      error: '正文长度需在 1 到 5000 个字符之间',
    });

    assert.deepEqual(
      validatePostContentPayload({
        content: '带图又带投票',
        imageUrl: 'https://example.com/a.png',
        poll: { options: ['选项A', '选项B'], durationSeconds: 86400 },
      }),
      {
        ok: false,
        status: 400,
        error: '图片与投票不能同时添加，请仅选择其一',
      },
    );

    assert.deepEqual(
      validatePostContentPayload({
        content: '正常内容',
        tags: 'not-an-array',
      }),
      {
        ok: false,
        status: 400,
        error: '话题标签格式无效',
      },
    );

    assert.deepEqual(
      validatePostContentPayload({
        content: '正常内容',
        quotedPostId: 12345,
      }),
      {
        ok: false,
        status: 400,
        error: '引用动态参数无效',
      },
    );
  });

  it('validates optional hideLinkPreview boolean with default false and thread item prefix', () => {
    const defaultRes = validatePostContentPayload({
      content: '看看这个链接 https://example.com/article',
    });
    assert.equal(defaultRes.ok, true);
    if (defaultRes.ok) {
      assert.equal(defaultRes.value.hideLinkPreview, false);
    }

    const hiddenRes = validatePostContentPayload({
      content: '看看这个链接 https://example.com/article',
      hideLinkPreview: true,
    });
    assert.equal(hiddenRes.ok, true);
    if (hiddenRes.ok) {
      assert.equal(hiddenRes.value.hideLinkPreview, true);
    }

    assert.deepEqual(
      validatePostContentPayload({
        content: '正常内容',
        hideLinkPreview: 'yes',
      }),
      {
        ok: false,
        status: 400,
        error: '隐藏链接预览标记格式无效',
      },
    );

    assert.deepEqual(
      validatePostContentPayload(
        {
          content: '正常内容',
          hideLinkPreview: 1,
        },
        { itemNumber: 2, allowQuote: false },
      ),
      {
        ok: false,
        status: 400,
        error: '第 2 条动态：隐藏链接预览标记格式无效',
      },
    );
  });

  it('formats thread item errors with itemNumber prefix and enforces allowQuote', () => {
    assert.deepEqual(
      validatePostContentPayload(
        { content: '' },
        { itemNumber: 2, allowQuote: false },
      ),
      {
        ok: false,
        status: 400,
        error: '第 2 条动态正文长度需在 1 到 5000 个字符之间',
      },
    );

    const cwErr = validatePostContentPayload(
      { content: 'ok', contentWarning: 123 },
      { itemNumber: 2, allowQuote: false },
    );
    assert.equal(cwErr.ok, false);
    if (!cwErr.ok) {
      assert.match(cwErr.error, /^第 2 条动态：/);
    }

    assert.deepEqual(
      validatePostContentPayload(
        {
          content: 'ok',
          imageUrl: 'https://example.com/img.png',
          poll: { options: ['A', 'B'], durationSeconds: 86400 },
        },
        { itemNumber: 3, allowQuote: false },
      ),
      {
        ok: false,
        status: 400,
        error: '第 3 条动态的图片与投票不能同时添加，请仅选择其一',
      },
    );

    assert.deepEqual(
      validatePostContentPayload(
        { content: 'ok', tags: { bad: true } },
        { itemNumber: 2, allowQuote: false },
      ),
      {
        ok: false,
        status: 400,
        error: '第 2 条动态的话题标签格式无效',
      },
    );

    assert.deepEqual(
      validatePostContentPayload(
        { content: 'ok', quotedPostId: 'post-1' },
        { itemNumber: 2, allowQuote: false },
      ),
      {
        ok: false,
        status: 400,
        error: '引用动态仅支持附加在串联首帖',
      },
    );
  });
});

describe('post-publish loadQuotedPostRow & loadAndValidateQuotedPost', () => {
  it('queries p.quote_policy column when loading quoted post row', async () => {
    const row = makeQuotedPostRow({ quote_policy: 'followers' });
    const { db, prepared } = createMockDb({
      onFirst: () => row,
    });

    assert.match(QUOTED_POST_SELECT_BASE_SQL, /p\.quote_policy/);
    const loaded = await loadQuotedPostRow(db, 'quoted-1');
    assert.equal(loaded?.id, 'quoted-1');
    assert.equal(prepared.length, 1);
    assert.match(prepared[0].sql, /p\.quote_policy/);
    assert.deepEqual(prepared[0].params, ['quoted-1']);
  });

  it('returns 404 when quoted post is missing or followers-only and inaccessible', async () => {
    const { db: missingDb } = createMockDb({ onFirst: () => null });
    const missing = await loadAndValidateQuotedPost(missingDb, {
      quotedPostId: 'missing-id',
      viewerId: 'viewer-1',
      visibility: 'public',
      messages: { notFound: '原引用动态已删除，无法自动发布' },
    });
    assert.deepEqual(missing, {
      ok: false,
      status: 404,
      error: '原引用动态已删除，无法自动发布',
    });

    const followersRow = makeQuotedPostRow({ visibility: 'followers' });
    const { db: hiddenDb } = createMockDb({
      onFirst: (record) => {
        if (record.sql.includes('FROM posts p')) return followersRow;
        return null;
      },
    });
    const hidden = await loadAndValidateQuotedPost(hiddenDb, {
      quotedPostId: followersRow.id,
      viewerId: 'viewer-1',
      visibility: 'followers',
      messages: { notVisible: '原引用动态已删除或不可见，无法自动发布' },
    });
    assert.deepEqual(hidden, {
      ok: false,
      status: 404,
      error: '原引用动态已删除或不可见，无法自动发布',
    });
  });

  it('supports enforceQuotePolicy toggle and enforces POST_QUOTE_VISIBILITY_ERROR', async () => {
    const nobodyQuoteRow = makeQuotedPostRow({ quote_policy: 'nobody' });
    const { db: nobodyDb } = createMockDb({
      onFirst: (record) => {
        if (record.sql.includes('FROM posts p')) return nobodyQuoteRow;
        return null;
      },
    });

    const denied = await loadAndValidateQuotedPost(nobodyDb, {
      quotedPostId: nobodyQuoteRow.id,
      viewerId: 'viewer-1',
      visibility: 'public',
      enforceQuotePolicy: true,
    });
    assert.equal(denied.ok, false);
    if (!denied.ok) {
      assert.equal(denied.status, 403);
    }

    const bypassed = await loadAndValidateQuotedPost(nobodyDb, {
      quotedPostId: nobodyQuoteRow.id,
      viewerId: 'viewer-1',
      visibility: 'public',
      enforceQuotePolicy: false,
    });
    assert.equal(bypassed.ok, true);

    const followersRow = makeQuotedPostRow({
      author_id: 'viewer-1',
      visibility: 'followers',
      quote_policy: 'everyone',
    });
    const { db: visDb } = createMockDb({
      onFirst: (record) => {
        if (record.sql.includes('FROM posts p')) return followersRow;
        return null;
      },
    });
    const visMismatch = await loadAndValidateQuotedPost(visDb, {
      quotedPostId: followersRow.id,
      viewerId: 'viewer-1',
      visibility: 'public',
    });
    assert.deepEqual(visMismatch, {
      ok: false,
      status: 403,
      error: POST_QUOTE_VISIBILITY_ERROR,
    });
  });

  it('validates purely in memory when prefetch context is supplied', async () => {
    const followersRow = makeQuotedPostRow({
      id: 'q-prefetched',
      author_id: 'author-2',
      visibility: 'followers',
      quote_policy: 'followers',
    });
    const { db, prepared } = createMockDb();

    const okResult = await loadAndValidateQuotedPost(db, {
      quotedPostId: 'q-prefetched',
      viewerId: 'viewer-1',
      visibility: 'followers',
      prefetch: {
        quotedPostsById: new Map([['q-prefetched', followersRow]]),
        followPairs: new Set(['viewer-1:author-2']),
        postMentionPairs: new Set(),
        blockPairs: new Set(),
      },
    });
    assert.equal(okResult.ok, true);
    assert.equal(prepared.length, 0);

    const blockedResult = await loadAndValidateQuotedPost(db, {
      quotedPostId: 'q-prefetched',
      viewerId: 'viewer-1',
      visibility: 'followers',
      prefetch: {
        quotedPostsById: new Map([['q-prefetched', followersRow]]),
        followPairs: new Set(['viewer-1:author-2']),
        postMentionPairs: new Set(),
        blockPairs: new Set(['author-2:viewer-1']),
      },
    });
    assert.equal(blockedResult.ok, false);
    if (!blockedResult.ok) {
      assert.equal(blockedResult.status, 403);
    }
    assert.equal(prepared.length, 0);
  });
});

describe('post-publish statement builders', () => {
  it('builds quote metrics upsert and topic heat delta statements in order', () => {
    const { db, prepared } = createMockDb();
    const nowIso = '2026-06-01T12:00:00.000Z';

    const stmts = buildQuoteMetricsAndHeatStatements(db, 'quoted-99', nowIso);
    assert.equal(stmts.length, 2);
    assert.match(prepared[0].sql, /INSERT INTO post_metrics/);
    assert.match(
      prepared[0].sql,
      /quotes_count = post_metrics\.quotes_count \+ 1/,
    );
    assert.deepEqual(prepared[0].params, ['quoted-99', nowIso]);
    assert.match(prepared[1].sql, /UPDATE topic_stats/);
  });

  it('finds official feedback mention and builds ticket/queue statements with cachedUserHash reuse', async () => {
    const mentions: ResolvedMention[] = [
      {
        userId: 'author-1',
        nickname: 'SelfOfficial',
        matchedText: 'SelfOfficial',
        isOfficial: true,
        isFeedbackAccount: true,
      },
      {
        userId: 'official-news',
        nickname: 'OfficialNews',
        matchedText: 'OfficialNews',
        isOfficial: true,
        isFeedbackAccount: false,
      },
      {
        userId: 'official-fb',
        nickname: 'AutoDev',
        matchedText: 'AutoDev',
        isOfficial: true,
        isFeedbackAccount: true,
      },
    ];

    const found = findOfficialFeedbackMention(mentions, 'author-1');
    assert.equal(found?.userId, 'official-fb');

    const { db, prepared } = createMockDb();
    const nowIso = '2026-06-01T12:00:00.000Z';
    const longContent = 'A'.repeat(1600);

    const first = await buildOfficialFeedbackTicketStatements({
      db,
      postId: 'post-1',
      authorId: 'author-1',
      authorNickname: 'Tester',
      officialUserId: 'official-fb',
      content: longContent,
      nowIso,
    });

    assert.equal(first.statements.length, 2);
    assert.match(prepared[0].sql, /INSERT INTO autodev_feedback_queue/);
    assert.match(prepared[1].sql, /INSERT INTO feedback_tickets/);
    assert.equal(first.userHash.length, 24);
    assert.equal(first.ticket.postId, 'post-1');
    assert.equal(first.ticket.status, 'pending');
    assert.equal(first.feedbackQueuePush.rowId, first.ticket.feedbackQueueId);
    assert.equal(
      (first.feedbackQueuePush.payload.content as string).length,
      1500,
    );
    assert.equal(first.feedbackQueuePush.payload.userId, first.userHash);

    const second = await buildOfficialFeedbackTicketStatements({
      db,
      postId: 'post-2',
      authorId: 'author-1',
      authorNickname: 'Tester',
      officialUserId: 'official-fb',
      content: '短反馈',
      nowIso,
      cachedUserHash: 'precomputed_hash_1234567',
    });
    assert.equal(second.userHash, 'precomputed_hash_1234567');
    assert.equal(
      second.feedbackQueuePush.payload.userId,
      'precomputed_hash_1234567',
    );
  });
});

describe('post-publish side effects dispatcher', () => {
  it('filters out author, official, and feedback mentions', () => {
    const mentions: ResolvedMention[] = [
      {
        userId: 'author-1',
        nickname: 'Author',
        matchedText: 'Author',
        isOfficial: false,
      },
      {
        userId: 'official-1',
        nickname: 'AutoDev',
        matchedText: 'AutoDev',
        isOfficial: true,
        isFeedbackAccount: true,
      },
      {
        userId: 'user-2',
        nickname: 'Bob',
        matchedText: 'Bob',
        isOfficial: false,
      },
    ];

    const recipients = filterPostMentionRecipients(mentions, 'author-1');
    assert.deepEqual(
      recipients.map((r) => r.userId),
      ['user-2'],
    );
  });

  it('dispatches mention & quote notifications via waitUntil and awaits when awaitWithoutExecutionCtx is true', async () => {
    const { db, prepared } = createMockDb({
      onFirst: () => null,
    });
    const env = { DB: db } as unknown as Bindings;

    const scheduledPromises: Promise<unknown>[] = [];
    await dispatchPostPublishSideEffects({
      env,
      authorId: 'author-1',
      notifications: [
        {
          postId: 'post-1',
          content: '包含敏感剧透的动态正文',
          contentWarning: '剧透预警',
          mentions: [
            {
              userId: 'user-2',
              nickname: 'Bob',
              matchedText: 'Bob',
              isOfficial: false,
            },
          ],
          quotedAuthorId: 'user-3',
        },
      ],
      executionCtx: {
        waitUntil(p) {
          scheduledPromises.push(p);
        },
      },
      notificationLabel: 'test-waituntil',
    });

    assert.equal(scheduledPromises.length, 1);
    await Promise.all(scheduledPromises);
    // Notifications queries ran against mock DB
    assert.ok(prepared.length > 0);

    // Without executionCtx and awaitWithoutExecutionCtx: true, notifications complete before return
    const { db: awaitDb, prepared: awaitPrepared } = createMockDb({
      onFirst: () => null,
    });
    await dispatchPostPublishSideEffects({
      env: { DB: awaitDb } as unknown as Bindings,
      authorId: 'author-1',
      notifications: [
        {
          postId: 'post-2',
          content: '直接 await 测试',
          contentWarning: '',
          mentions: [],
          quotedAuthorId: 'user-3',
        },
      ],
      awaitWithoutExecutionCtx: true,
      notificationLabel: 'test-await-fallback',
    });
    assert.ok(awaitPrepared.length > 0);

    // When backgroundContext.executionCtx throws (unit test Hono context), does not throw
    const throwingBgContext = {
      get executionCtx(): never {
        throw new Error('This context has no ExecutionContext');
      },
    };
    await assert.doesNotReject(() =>
      dispatchPostPublishSideEffects({
        env: { DB: createMockDb().db } as unknown as Bindings,
        authorId: 'author-1',
        notifications: [],
        feedbackQueuePushes: [
          { rowId: 'fb_123', payload: { content: 'feedback' } },
        ],
        backgroundContext: throwingBgContext,
      }),
    );
  });
});

describe('post-publish runPostPublishPreflight & batched quote validation', () => {
  it('skips db.batch completely for reserved official authors without quote or mentions', async () => {
    for (const officialId of [
      OFFICIAL_FEEDBACK_USER_ID,
      OFFICIAL_TRENDS_USER_ID,
    ]) {
      const { db, prepared, batchCalls } = createMockDb();
      const result = await runPostPublishPreflight(db, {
        authorId: officialId,
        quotedPostId: null,
        visibility: 'public',
        mentionTokens: [],
      });
      assert.deepEqual(result, {
        ok: true,
        quotedPostRow: null,
        quotedPostSummary: null,
        mentions: [],
        authorIsOfficial: true,
      });
      assert.equal(prepared.length, 0);
      assert.equal(batchCalls.length, 0);
    }
  });

  it('batches mention candidates and official account lookup into a single db.batch when no quote is present', async () => {
    const { db, batchCalls } = createMockDb({
      onAll: (record) => {
        if (record.sql.includes('FROM users u')) {
          return {
            results: [
              {
                id: 'user-bob',
                nickname: 'Bob',
                created_at: '2026-01-01T00:00:00.000Z',
                is_official: 0,
                is_feedback_account: 0,
                official_badge: '',
                official_handle: '',
              },
            ],
          };
        }
        if (record.sql.includes('FROM official_accounts WHERE user_id = ?')) {
          return { results: [{ ok: 1 }] };
        }
        return { results: [] };
      },
    });

    const result = await runPostPublishPreflight(db, {
      authorId: 'custom-official-user',
      quotedPostId: null,
      visibility: 'public',
      mentionTokens: ['Bob'],
    });

    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(batchCalls.length, 1);
    assert.equal(result.authorIsOfficial, true);
    assert.equal(result.quotedPostRow, null);
    assert.equal(result.mentions.length, 1);
    assert.equal(result.mentions[0]?.userId, 'user-bob');
  });

  it('uses at most 2 db.batch calls in worst-case followers visibility + followers quote policy + mentions and queries user_follows only once', async () => {
    const quotedRow = makeQuotedPostRow({
      id: 'q-worst',
      author_id: 'author-2',
      visibility: 'followers',
      quote_policy: 'followers',
    });
    const { db, prepared, batchCalls } = createMockDb({
      onAll: (record) => {
        if (record.sql.includes('FROM posts p')) {
          return { results: [quotedRow] };
        }
        if (record.sql.includes('FROM users u')) {
          return {
            results: [
              {
                id: 'user-bob',
                nickname: 'Bob',
                created_at: '2026-01-01T00:00:00.000Z',
                is_official: 0,
                is_feedback_account: 0,
                official_badge: '',
                official_handle: '',
              },
            ],
          };
        }
        if (record.sql.includes('FROM user_follows')) {
          return { results: [{ ok: 1 }] };
        }
        return { results: [] };
      },
    });

    const result = await runPostPublishPreflight(db, {
      authorId: 'viewer-1',
      quotedPostId: 'q-worst',
      visibility: 'followers',
      mentionTokens: ['Bob'],
    });

    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(batchCalls.length, 2);
    assert.equal(result.quotedPostRow?.id, 'q-worst');
    assert.equal(result.mentions.length, 1);
    assert.equal(result.authorIsOfficial, false);

    const followQueries = prepared.filter((s) =>
      s.sql.includes('FROM user_follows'),
    );
    assert.equal(followQueries.length, 1);
  });

  it('skips Batch 2 when quoting own post or quoting public post with enforceQuotePolicy disabled', async () => {
    const ownQuotedRow = makeQuotedPostRow({
      id: 'q-own',
      author_id: 'viewer-1',
      visibility: 'followers',
      quote_policy: 'nobody',
    });
    const { db: ownDb, batchCalls: ownBatches } = createMockDb({
      onAll: (record) => {
        if (record.sql.includes('FROM posts p')) {
          return { results: [ownQuotedRow] };
        }
        return { results: [] };
      },
    });

    const ownRes = await runPostPublishPreflight(ownDb, {
      authorId: 'viewer-1',
      quotedPostId: 'q-own',
      visibility: 'followers',
      mentionTokens: [],
    });
    assert.equal(ownRes.ok, true);
    assert.equal(ownBatches.length, 1);

    const publicRow = makeQuotedPostRow({
      id: 'q-pub',
      author_id: 'author-2',
      visibility: 'public',
      quote_policy: 'nobody',
    });
    const { db: pubDb, batchCalls: pubBatches } = createMockDb({
      onAll: (record) => {
        if (record.sql.includes('FROM posts p')) {
          return { results: [publicRow] };
        }
        return { results: [] };
      },
    });

    const pubRes = await runPostPublishPreflight(pubDb, {
      authorId: 'viewer-1',
      quotedPostId: 'q-pub',
      visibility: 'public',
      mentionTokens: [],
      enforceQuotePolicy: false,
    });
    assert.equal(pubRes.ok, true);
    assert.equal(pubBatches.length, 1);
  });

  it('enforces exact error precedence: 404 missing -> 404 visibility -> 403 block -> 403 policy -> 403 visibility downgrade', async () => {
    // 1. Missing quoted post -> 404 without Batch 2
    const { db: missingDb, batchCalls: missingBatches } = createMockDb();
    const missingRes = await runPostPublishPreflight(missingDb, {
      authorId: 'viewer-1',
      quotedPostId: 'does-not-exist',
      visibility: 'public',
      mentionTokens: [],
    });
    assert.deepEqual(missingRes, {
      ok: false,
      status: 404,
      error: '被引用的原动态不存在或已删除',
    });
    assert.equal(missingBatches.length, 1);

    // 2. Followers-only post where viewer does not follow and is not mentioned -> 404 even if blocked & nobody
    const hiddenBlockedRow = makeQuotedPostRow({
      id: 'q-hidden-blocked',
      author_id: 'author-2',
      visibility: 'followers',
      quote_policy: 'nobody',
    });
    const { db: hiddenBlockedDb } = createMockDb({
      onAll: (record) => {
        if (record.sql.includes('FROM posts p')) {
          return { results: [hiddenBlockedRow] };
        }
        if (record.sql.includes('FROM user_blocks')) {
          return { results: [{ ok: 1 }] };
        }
        return { results: [] };
      },
    });
    const hiddenRes = await runPostPublishPreflight(hiddenBlockedDb, {
      authorId: 'viewer-1',
      quotedPostId: 'q-hidden-blocked',
      visibility: 'public',
      mentionTokens: [],
    });
    assert.deepEqual(hiddenRes, {
      ok: false,
      status: 404,
      error: '被引用的原动态不存在或已删除',
    });

    // 3. Bidirectional block takes precedence over policy_nobody and policy_followers
    for (const quotePolicy of ['nobody', 'followers'] as const) {
      const blockedRow = makeQuotedPostRow({
        id: `q-blocked-${quotePolicy}`,
        author_id: 'author-2',
        visibility: 'public',
        quote_policy: quotePolicy,
      });
      const { db: blockedDb } = createMockDb({
        onAll: (record) => {
          if (record.sql.includes('FROM posts p')) {
            return { results: [blockedRow] };
          }
          if (record.sql.includes('FROM user_blocks')) {
            return { results: [{ ok: 1 }] };
          }
          return { results: [] };
        },
      });
      const blockedRes = await runPostPublishPreflight(blockedDb, {
        authorId: 'viewer-1',
        quotedPostId: blockedRow.id,
        visibility: 'public',
        mentionTokens: [],
      });
      assert.deepEqual(blockedRes, {
        ok: false,
        status: 403,
        error: QUOTE_BLOCKED_REASON,
      });
    }

    // 4. quote_policy = 'nobody' -> 403
    const nobodyRow = makeQuotedPostRow({
      id: 'q-nobody',
      author_id: 'author-2',
      visibility: 'public',
      quote_policy: 'nobody',
    });
    const { db: nobodyDb } = createMockDb({
      onAll: (record) => {
        if (record.sql.includes('FROM posts p')) {
          return { results: [nobodyRow] };
        }
        return { results: [] };
      },
    });
    const nobodyRes = await runPostPublishPreflight(nobodyDb, {
      authorId: 'viewer-1',
      quotedPostId: 'q-nobody',
      visibility: 'public',
      mentionTokens: [],
    });
    assert.deepEqual(nobodyRes, {
      ok: false,
      status: 403,
      error: QUOTE_POLICY_NOBODY_REASON,
    });

    // 5. quote_policy = 'followers' (viewable via mention, but not following) -> 403
    const followersPolicyRow = makeQuotedPostRow({
      id: 'q-followers-policy',
      author_id: 'author-2',
      visibility: 'followers',
      quote_policy: 'followers',
    });
    const { db: followersPolicyDb } = createMockDb({
      onAll: (record) => {
        if (record.sql.includes('FROM posts p')) {
          return { results: [followersPolicyRow] };
        }
        if (record.sql.includes('FROM post_mentions')) {
          return { results: [{ ok: 1 }] };
        }
        return { results: [] };
      },
    });
    const followersPolicyRes = await runPostPublishPreflight(
      followersPolicyDb,
      {
        authorId: 'viewer-1',
        quotedPostId: 'q-followers-policy',
        visibility: 'followers',
        mentionTokens: [],
      },
    );
    assert.deepEqual(followersPolicyRes, {
      ok: false,
      status: 403,
      error: QUOTE_POLICY_FOLLOWERS_REASON,
    });

    // 6. Public post quoting followers-only post -> 403 visibility mismatch
    const followersVisRow = makeQuotedPostRow({
      id: 'q-followers-vis',
      author_id: 'author-2',
      visibility: 'followers',
      quote_policy: 'everyone',
    });
    const { db: visMismatchDb } = createMockDb({
      onAll: (record) => {
        if (record.sql.includes('FROM posts p')) {
          return { results: [followersVisRow] };
        }
        if (record.sql.includes('FROM user_follows')) {
          return { results: [{ ok: 1 }] };
        }
        return { results: [] };
      },
    });
    const visMismatchRes = await runPostPublishPreflight(visMismatchDb, {
      authorId: 'viewer-1',
      quotedPostId: 'q-followers-vis',
      visibility: 'public',
      mentionTokens: [],
    });
    assert.deepEqual(visMismatchRes, {
      ok: false,
      status: 403,
      error: POST_QUOTE_VISIBILITY_ERROR,
    });
  });
});
