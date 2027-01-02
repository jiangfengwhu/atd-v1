import assert from 'node:assert/strict';
import test from 'node:test';
import type { PostItem } from '@/lib/apiTypes';
import {
  buildRedraftPayloadFromPost,
  resolveNearestPollDurationSeconds,
} from '@/lib/postRedraft';

function makePost(overrides: Partial<PostItem> = {}): PostItem {
  return {
    id: overrides.id ?? 'post-redraft-1',
    content: overrides.content ?? '原始动态正文 #TypeScript',
    imageUrl: overrides.imageUrl ?? '',
    images: overrides.images ?? [],
    tags: overrides.tags ?? ['TypeScript'],
    mentions: overrides.mentions ?? [],
    createdAt: overrides.createdAt ?? '2026-12-26T00:00:00.000Z',
    updatedAt: overrides.updatedAt ?? '2026-12-26T00:00:00.000Z',
    editedAt: overrides.editedAt ?? null,
    visibility: overrides.visibility ?? 'public',
    replyPolicy: overrides.replyPolicy ?? 'everyone',
    quotePolicy: overrides.quotePolicy ?? 'everyone',
    language: overrides.language ?? 'zh',
    contentWarning: overrides.contentWarning ?? '',
    isSensitive: overrides.isSensitive ?? false,
    poll: overrides.poll ?? null,
    quotedPost: overrides.quotedPost ?? null,
    likesCount: overrides.likesCount ?? 5,
    commentsCount: overrides.commentsCount ?? 2,
    viewsCount: overrides.viewsCount ?? 42,
    bookmarksCount: overrides.bookmarksCount ?? 1,
    sharesCount: overrides.sharesCount ?? 0,
    repostsCount: overrides.repostsCount ?? 1,
    quotesCount: overrides.quotesCount ?? 0,
    likedByMe: overrides.likedByMe ?? false,
    bookmarkedByMe: overrides.bookmarkedByMe ?? false,
    repostedByMe: overrides.repostedByMe ?? false,
    author: overrides.author ?? {
      id: 'author-1',
      nickname: '测试作者',
      avatarSeed: 'seed-1',
      avatarUrl: '',
      isOfficial: false,
    },
    ...overrides,
  };
}

test('buildRedraftPayloadFromPost 完整保留多图 Alt 文本、非默认焦点坐标并限制最多 4 张', () => {
  const post = makePost({
    content: '多图动态测试 #摄影',
    images: [
      {
        url: ' /api/uploads/img_1 ',
        alt: ' 焦点居中（应移除默认 focus） ',
        focus: { x: 0, y: 0 },
      },
      {
        url: '/api/uploads/img_2',
        alt: '自定义焦点',
        focus: { x: 0.25, y: 0.75 },
      },
      { url: '   ', alt: '空 URL 应忽略' },
      { url: '/api/uploads/img_3', alt: '第三张' },
      { url: '/api/uploads/img_4', alt: '第四张' },
      { url: '/api/uploads/img_5', alt: '超出上限应截断' },
    ],
    contentWarning: '  剧透警告  ',
    isSensitive: true,
    visibility: 'followers',
    replyPolicy: 'mentioned',
    quotePolicy: 'nobody',
    language: 'en',
  });

  const payload = buildRedraftPayloadFromPost(post);

  assert.equal(payload.sourcePostId, 'post-redraft-1');
  assert.equal(payload.content, '多图动态测试 #摄影');
  assert.equal(payload.poll, null);
  assert.deepEqual(payload.images, [
    { url: '/api/uploads/img_1', alt: '焦点居中（应移除默认 focus）' },
    {
      url: '/api/uploads/img_2',
      alt: '自定义焦点',
      focus: { x: 0.25, y: 0.75 },
    },
    { url: '/api/uploads/img_3', alt: '第三张' },
    { url: '/api/uploads/img_4', alt: '第四张' },
  ]);
  assert.equal(payload.contentWarning, '剧透警告');
  assert.equal(payload.isSensitive, true);
  assert.equal(payload.visibility, 'followers');
  assert.equal(payload.replyPolicy, 'mentioned');
  assert.equal(payload.quotePolicy, 'nobody');
  assert.equal(payload.language, 'en');
  assert.equal(payload.quotedPost, null);
});

test('buildRedraftPayloadFromPost 兼容旧版 imageUrl 字段回退', () => {
  const post = makePost({
    images: undefined,
    imageUrl: ' /api/uploads/legacy_img ',
  });

  const payload = buildRedraftPayloadFromPost(post);
  assert.deepEqual(payload.images, [
    { url: '/api/uploads/legacy_img', alt: '' },
  ]);
});

test('buildRedraftPayloadFromPost 按 position 排序投票选项、保留多选与就近时长并保持与配图互斥', () => {
  const post = makePost({
    createdAt: '2026-12-20T00:00:00.000Z',
    images: [{ url: '/api/uploads/should_clear', alt: '互斥忽略' }],
    poll: {
      id: 'poll-1',
      multiple: true,
      expiresAt: '2026-12-23T00:00:00.000Z',
      expired: true,
      votesCount: 12,
      votersCount: 8,
      voted: false,
      ownOptionIds: [],
      options: [
        { id: 'opt-2', position: 2, label: '  选项 C  ', votesCount: 3 },
        { id: 'opt-0', position: 0, label: '选项 A', votesCount: 5 },
        { id: 'opt-1', position: 1, label: '选项 B', votesCount: 4 },
      ],
    },
    visibility: 'unlisted',
    replyPolicy: 'none',
    quotePolicy: 'followers',
    language: null,
  });

  const payload = buildRedraftPayloadFromPost(post);

  assert.deepEqual(payload.poll, {
    options: ['选项 A', '选项 B', '选项 C'],
    multiple: true,
    durationSeconds: 259200,
  });
  assert.deepEqual(payload.images, []);
  assert.equal(payload.visibility, 'unlisted');
  assert.equal(payload.replyPolicy, 'none');
  assert.equal(payload.quotePolicy, 'followers');
  assert.equal(payload.language, '');
});

test('buildRedraftPayloadFromPost 保留投票的 hideTotals 隐藏票数开关', () => {
  const post = makePost({
    createdAt: '2026-12-20T00:00:00.000Z',
    poll: {
      id: 'poll-hide-1',
      multiple: false,
      hideTotals: true,
      expiresAt: '2026-12-21T00:00:00.000Z',
      expired: false,
      votesCount: 3,
      votersCount: 3,
      voted: true,
      ownOptionIds: ['opt-0'],
      options: [
        { id: 'opt-0', position: 0, label: '方案甲', votesCount: null },
        { id: 'opt-1', position: 1, label: '方案乙', votesCount: null },
      ],
    },
  });

  const payload = buildRedraftPayloadFromPost(post);

  assert.deepEqual(payload.poll, {
    options: ['方案甲', '方案乙'],
    multiple: false,
    hideTotals: true,
    durationSeconds: 86400,
  });
});

test('buildRedraftPayloadFromPost 保留 quotedPost 摘要信息', () => {
  const quoted = {
    id: 'quoted-99',
    unavailable: false,
    status: 'available' as const,
    content: '被引用的原帖内容',
    imageUrl: '',
    images: [],
    tags: ['React'],
    visibility: 'public' as const,
    author: {
      id: 'user-2',
      nickname: '原作者',
      avatarSeed: 'seed-2',
    },
    createdAt: '2026-12-25T10:00:00.000Z',
  };
  const post = makePost({
    content: '我的引用评论',
    quotedPost: quoted,
  });

  const payload = buildRedraftPayloadFromPost(post);
  assert.deepEqual(payload.quotedPost, quoted);
});

test('buildRedraftPayloadFromPost 完整保留组合与列表 replyRules 并兼容旧版 replyPolicy 回退', () => {
  const comboPost = makePost({
    replyPolicy: 'following',
    replyRules: [
      { type: 'followers' },
      {
        type: 'list',
        listId: 'list_vip_1',
        listName: '核心好友',
        listPrivate: true,
      },
    ],
  });
  const comboPayload = buildRedraftPayloadFromPost(comboPost);
  assert.equal(comboPayload.replyPolicy, 'following');
  assert.deepEqual(comboPayload.replyRules, [
    { type: 'followers' },
    { type: 'list', listId: 'list_vip_1' },
  ]);

  // Empty array (comments closed) must stay [] rather than falling back to null
  const closedPost = makePost({
    replyPolicy: 'none',
    replyRules: [],
  });
  const closedPayload = buildRedraftPayloadFromPost(closedPost);
  assert.deepEqual(closedPayload.replyRules, []);

  // Legacy post without replyRules falls back to legacy replyPolicy mapping
  const legacyPost = makePost({
    replyPolicy: 'mentioned',
    replyRules: undefined,
  });
  const legacyPayload = buildRedraftPayloadFromPost(legacyPost);
  assert.deepEqual(legacyPayload.replyRules, [{ type: 'mentioned' }]);
});

test('resolveNearestPollDurationSeconds 精准匹配合法档位并在异常时回退 86400 秒', () => {
  // 1 小时
  assert.equal(
    resolveNearestPollDurationSeconds(
      '2026-12-26T00:00:00.000Z',
      '2026-12-26T01:00:00.000Z',
    ),
    3600,
  );
  // 1 天
  assert.equal(
    resolveNearestPollDurationSeconds(
      '2026-12-26T00:00:00.000Z',
      '2026-12-27T00:00:00.000Z',
    ),
    86400,
  );
  // 3 天
  assert.equal(
    resolveNearestPollDurationSeconds(
      '2026-12-26T00:00:00.000Z',
      '2026-12-29T00:00:00.000Z',
    ),
    259200,
  );
  // 7 天
  assert.equal(
    resolveNearestPollDurationSeconds(
      '2026-12-26T00:00:00.000Z',
      '2027-01-02T00:00:00.000Z',
    ),
    604800,
  );
  // 非标准时长（2 小时更接近 1 小时）
  assert.equal(
    resolveNearestPollDurationSeconds(
      '2026-12-26T00:00:00.000Z',
      '2026-12-26T02:00:00.000Z',
    ),
    3600,
  );
  // 非标准时长（6 天更接近 7 天）
  assert.equal(
    resolveNearestPollDurationSeconds(
      '2026-12-26T00:00:00.000Z',
      '2027-01-01T00:00:00.000Z',
    ),
    604800,
  );
  // 非法或倒挂时间回退 86400
  assert.equal(
    resolveNearestPollDurationSeconds(
      '2026-12-26T00:00:00.000Z',
      '2026-12-25T00:00:00.000Z',
    ),
    86400,
  );
  assert.equal(resolveNearestPollDurationSeconds('invalid', 'invalid'), 86400);
  assert.equal(resolveNearestPollDurationSeconds(null, undefined), 86400);
});
