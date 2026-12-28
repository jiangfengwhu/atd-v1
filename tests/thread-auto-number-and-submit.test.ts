import assert from 'node:assert/strict';
import test from 'node:test';
import type { PostItem } from '@/lib/api';
import {
  type ComposerSubmitPostItem,
  validateAndBuildComposerPayloads,
} from '@/lib/composerSubmit';
import {
  applyThreadAutoNumber,
  computeThreadPostEffectiveLength,
  formatThreadNumberSuffix,
  getPostDraftStorageKey,
  hasExplicitThreadNumberSuffix,
  MAX_DRAFT_CONTENT_LENGTH,
  POST_DRAFT_STORAGE_PREFIX,
  sanitizePostDraft,
  summarizeThreadPostLengths,
} from '@/lib/draftStorage';
import {
  applyAppendedThreadToPost,
  mergeAppendedThreadPosts,
} from '@/lib/postDetailOrchestration';

function makePostItem(id: string, content: string): ComposerSubmitPostItem {
  return {
    id,
    content,
    pollEnabled: false,
    pollOptions: [
      { id: 'o1', label: '' },
      { id: 'o2', label: '' },
    ],
    pollMultiple: false,
    pollHideTotals: false,
    pollDurationSeconds: 86400,
    autoImageAlt: '',
    dismissedImageUrls: [],
    failedImageUrls: [],
    cwEnabled: false,
    contentWarning: '',
    isSensitive: false,
    hideLinkPreview: false,
  };
}

test('hasExplicitThreadNumberSuffix detects explicit suffixes without false positives', () => {
  assert.equal(hasExplicitThreadNumberSuffix('第一条动态 1/5'), true);
  assert.equal(hasExplicitThreadNumberSuffix('第二条动态\n(2/5)'), true);
  assert.equal(hasExplicitThreadNumberSuffix('第三条动态 （3/5）'), true);
  assert.equal(hasExplicitThreadNumberSuffix('第四条动态 [4/5]'), true);
  assert.equal(hasExplicitThreadNumberSuffix('第五条动态 【5/5】'), true);
  assert.equal(hasExplicitThreadNumberSuffix('带井号 #1/3'), true);
  assert.equal(hasExplicitThreadNumberSuffix('1/2'), true);

  // Should NOT match URLs, versions, or 4-digit years
  assert.equal(
    hasExplicitThreadNumberSuffix('参考链接 https://example.com/1/2'),
    false,
  );
  assert.equal(hasExplicitThreadNumberSuffix('发布日期 2026/12'), false);
  assert.equal(hasExplicitThreadNumberSuffix('版本号 v1/2'), false);
  assert.equal(hasExplicitThreadNumberSuffix('普通正文内容'), false);
  assert.equal(hasExplicitThreadNumberSuffix('   '), false);
});

test('applyThreadAutoNumber appends N/M and skips when already numbered or disabled', () => {
  assert.equal(formatThreadNumberSuffix(4, 5), '4/5');

  const applied = applyThreadAutoNumber('继续补充背景', 4, 5, true);
  assert.equal(applied.content, '继续补充背景 4/5');
  assert.equal(applied.applied, true);
  assert.equal(applied.skippedExisting, false);
  assert.equal(applied.suffix, '4/5');

  const skipped = applyThreadAutoNumber('继续补充背景 (4/5)', 4, 5, true);
  assert.equal(skipped.content, '继续补充背景 (4/5)');
  assert.equal(skipped.applied, false);
  assert.equal(skipped.skippedExisting, true);

  const disabled = applyThreadAutoNumber('不开启编号', 1, 3, false);
  assert.equal(disabled.content, '不开启编号');
  assert.equal(disabled.applied, false);
  assert.equal(disabled.skippedExisting, false);
});

test('computeThreadPostEffectiveLength accurately accounts for auto-number suffix and 5000-char limit', () => {
  const exact = 'a'.repeat(MAX_DRAFT_CONTENT_LENGTH - 4); // + ' 1/3' (4 chars) = 5000
  const okInfo = computeThreadPostEffectiveLength(exact, 1, 3, true);
  assert.equal(okInfo.effectiveLength, MAX_DRAFT_CONTENT_LENGTH);
  assert.equal(okInfo.applied, true);
  assert.equal(okInfo.exceedsLimit, false);

  const over = 'a'.repeat(MAX_DRAFT_CONTENT_LENGTH - 3); // + ' 1/3' (4 chars) = 5001
  const overInfo = computeThreadPostEffectiveLength(over, 1, 3, true);
  assert.equal(overInfo.effectiveLength, MAX_DRAFT_CONTENT_LENGTH + 1);
  assert.equal(overInfo.applied, true);
  assert.equal(overInfo.exceedsLimit, true);

  const alreadyNumbered = `${'a'.repeat(MAX_DRAFT_CONTENT_LENGTH - 4)} 1/3`;
  const skippedInfo = computeThreadPostEffectiveLength(
    alreadyNumbered,
    1,
    3,
    true,
  );
  assert.equal(skippedInfo.effectiveLength, MAX_DRAFT_CONTENT_LENGTH);
  assert.equal(skippedInfo.skippedExisting, true);
  assert.equal(skippedInfo.exceedsLimit, false);
});

test('validateAndBuildComposerPayloads applies auto-numbering in new thread and append modes and blocks >5000 chars', () => {
  // New 3-post thread with 2nd post already explicitly numbered
  const newThreadResult = validateAndBuildComposerPayloads({
    posts: [
      makePostItem('p1', '第一条内容'),
      makePostItem('p2', '第二条已手动编号 2/3'),
      makePostItem('p3', '第三条内容'),
    ],
    getPostImages: () => [],
    requireAltText: false,
    activeQuotedPostId: null,
    threadAutoNumber: true,
    threadNumberStart: 1,
    threadTotalCount: 3,
  });
  assert.equal(newThreadResult.ok, true);
  if (newThreadResult.ok) {
    assert.deepEqual(
      newThreadResult.payloads.map((p) => p.content),
      ['第一条内容 1/3', '第二条已手动编号 2/3', '第三条内容 3/3'],
    );
  }

  // Append 2 posts to an existing 3-post thread -> 4/5 and 5/5
  const appendResult = validateAndBuildComposerPayloads({
    posts: [makePostItem('a1', '续写第四条'), makePostItem('a2', '续写第五条')],
    getPostImages: () => [],
    requireAltText: false,
    activeQuotedPostId: null,
    threadAutoNumber: true,
    threadNumberStart: 4,
    threadTotalCount: 5,
  });
  assert.equal(appendResult.ok, true);
  if (appendResult.ok) {
    assert.deepEqual(
      appendResult.payloads.map((p) => p.content),
      ['续写第四条 4/5', '续写第五条 5/5'],
    );
  }

  // Suffix pushes length over 5000 -> rejected with clear error message
  const overflowResult = validateAndBuildComposerPayloads({
    posts: [makePostItem('o1', 'x'.repeat(MAX_DRAFT_CONTENT_LENGTH - 1))],
    getPostImages: () => [],
    requireAltText: false,
    activeQuotedPostId: null,
    threadAutoNumber: true,
    threadNumberStart: 4,
    threadTotalCount: 5,
  });
  assert.equal(overflowResult.ok, false);
  if (!overflowResult.ok) {
    assert.match(
      overflowResult.error,
      /附加自动编号「4\/5」后正文超过 5000 个字符/,
    );
  }
});

test('draft storage preserves threadAutoNumber and isolates thread-append draft keys', () => {
  assert.equal(
    getPostDraftStorageKey('user-1', null, 'root-42'),
    `${POST_DRAFT_STORAGE_PREFIX}:user-1:thread-append:root-42`,
  );

  const sanitized = sanitizePostDraft({
    content: '草稿第一条',
    posts: [
      { content: '草稿第一条', dismissedImageUrls: [] },
      { content: '草稿第二条', dismissedImageUrls: [] },
    ],
    activeIndex: 1,
    threadAutoNumber: true,
    updatedAt: 1700000000000,
  });
  assert.ok(sanitized);
  assert.equal(sanitized.threadAutoNumber, true);

  const withoutAutoNumber = sanitizePostDraft({
    content: '单条草稿',
    threadAutoNumber: false,
    updatedAt: 1700000000000,
  });
  assert.ok(withoutAutoNumber);
  assert.equal(withoutAutoNumber.threadAutoNumber, undefined);
});

test('summarizeThreadPostLengths tracks active and collapsed over-limit posts across new and append thread modes', () => {
  const okSummary = summarizeThreadPostLengths({
    posts: [
      { content: 'a'.repeat(MAX_DRAFT_CONTENT_LENGTH - 4) },
      { content: '第二条正常内容' },
    ],
    activeIndex: 1,
    threadNumberOffset: 0,
    displayThreadTotal: 2,
    autoNumberEnabled: true,
  });
  assert.equal(okSummary.hasAnyOverLimitThreadPost, false);
  assert.equal(okSummary.firstOverLimitIndex, -1);
  assert.equal(okSummary.firstCollapsedOverLimitIndex, -1);
  assert.equal(okSummary.items[0].effectiveLength, MAX_DRAFT_CONTENT_LENGTH);

  // Active post exceeds limit after auto-number suffix, no collapsed over-limit
  const activeOverSummary = summarizeThreadPostLengths({
    posts: [
      { content: 'a'.repeat(MAX_DRAFT_CONTENT_LENGTH - 2) },
      { content: '第二条正常内容' },
    ],
    activeIndex: 0,
    threadNumberOffset: 0,
    displayThreadTotal: 2,
    autoNumberEnabled: true,
  });
  assert.equal(activeOverSummary.hasAnyOverLimitThreadPost, true);
  assert.equal(activeOverSummary.firstOverLimitIndex, 0);
  assert.equal(activeOverSummary.firstCollapsedOverLimitIndex, -1);
  assert.equal(
    activeOverSummary.items[0].effectiveLength,
    MAX_DRAFT_CONTENT_LENGTH + 2,
  );

  // Collapsed post exceeds limit while active post is valid (append mode offset=3, total=5 -> 4/5, 5/5)
  const collapsedOverSummary = summarizeThreadPostLengths({
    posts: [
      { content: 'a'.repeat(MAX_DRAFT_CONTENT_LENGTH - 1) },
      { content: '续写尾帖' },
    ],
    activeIndex: 1,
    threadNumberOffset: 3,
    displayThreadTotal: 5,
    autoNumberEnabled: true,
  });
  assert.equal(collapsedOverSummary.hasAnyOverLimitThreadPost, true);
  assert.equal(collapsedOverSummary.firstOverLimitIndex, 0);
  assert.equal(collapsedOverSummary.firstCollapsedOverLimitIndex, 0);
  assert.equal(collapsedOverSummary.items[0].suffix, '4/5');
  assert.equal(collapsedOverSummary.items[1].suffix, '5/5');
});

function makeDetailPost(overrides: Partial<PostItem> = {}): PostItem {
  return {
    id: overrides.id ?? 'post-root',
    content: overrides.content ?? '首帖正文',
    imageUrl: '',
    images: [],
    tags: [],
    mentions: [],
    createdAt: '2026-12-28T00:00:00.000Z',
    updatedAt: '2026-12-28T00:00:00.000Z',
    editedAt: null,
    replyPolicy: 'everyone',
    quotePolicy: 'everyone',
    language: 'zh',
    canReply: true,
    viewsCount: 1,
    likesCount: 0,
    bookmarksCount: 0,
    commentsCount: 0,
    sharesCount: 0,
    repostsCount: 0,
    quotesCount: 0,
    likedByMe: false,
    bookmarkedByMe: false,
    repostedByMe: false,
    quotedPost: null,
    isPinned: false,
    isThreadMuted: false,
    author: {
      id: 'author-1',
      nickname: '作者',
      avatarSeed: 'seed',
      isOfficial: false,
    },
    ...overrides,
  };
}

test('mergeAppendedThreadPosts and applyAppendedThreadToPost backfill threadPosition=1 on standalone first append and preserve existing positions', () => {
  const standalonePost = makeDetailPost({
    id: 'root-1',
    threadRootId: undefined,
    threadPosition: undefined,
    threadCount: undefined,
  });
  const appended = [
    makeDetailPost({
      id: 'node-2',
      content: '第二条',
      threadRootId: 'root-1',
      threadPosition: 2,
      threadCount: 3,
    }),
    makeDetailPost({
      id: 'node-3',
      content: '第三条',
      threadRootId: 'root-1',
      threadPosition: 3,
      threadCount: 3,
    }),
  ];

  const merged = mergeAppendedThreadPosts({
    prevThreadPosts: [],
    currentPost: standalonePost,
    threadRootId: 'root-1',
    threadCount: 3,
    appendedPosts: appended,
  });
  assert.deepEqual(
    merged.map((p) => ({
      id: p.id,
      threadRootId: p.threadRootId,
      threadPosition: p.threadPosition,
      threadCount: p.threadCount,
    })),
    [
      {
        id: 'root-1',
        threadRootId: 'root-1',
        threadPosition: 1,
        threadCount: 3,
      },
      {
        id: 'node-2',
        threadRootId: 'root-1',
        threadPosition: 2,
        threadCount: 3,
      },
      {
        id: 'node-3',
        threadRootId: 'root-1',
        threadPosition: 3,
        threadCount: 3,
      },
    ],
  );

  const updatedStandalone = applyAppendedThreadToPost(
    standalonePost,
    'root-1',
    3,
  );
  assert.equal(updatedStandalone.threadRootId, 'root-1');
  assert.equal(updatedStandalone.threadPosition, 1);
  assert.equal(updatedStandalone.threadCount, 3);

  // Viewing post #2 in an existing thread preserves threadPosition=2
  const updatedSecond = applyAppendedThreadToPost(appended[0], 'root-1', 4);
  assert.equal(updatedSecond.threadPosition, 2);
  assert.equal(updatedSecond.threadCount, 4);
});
