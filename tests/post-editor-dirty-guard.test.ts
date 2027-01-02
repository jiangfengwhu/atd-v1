import assert from 'node:assert/strict';
import test from 'node:test';
import type { PostItem } from '@/lib/api';
import {
  arePostEditorSnapshotsEqual,
  createPostEditorSnapshot,
  isPostEditorDirty,
  normalizeEditorSelfLabels,
  type PostEditorDraftState,
  resolvePostEditorSyncAction,
} from '@/lib/postEditorState';

function makePost(overrides: Partial<PostItem> = {}): PostItem {
  return {
    id: overrides.id ?? 'post-1',
    content: overrides.content ?? '原始正文 #前端',
    imageUrl: overrides.imageUrl ?? '',
    images: overrides.images ?? [
      { url: '/api/uploads/img_aaa111', alt: '第一张图' },
      { url: '/api/uploads/img_bbb222', alt: '第二张图' },
    ],
    tags: overrides.tags ?? ['前端', '工程化'],
    mentions: overrides.mentions ?? [],
    createdAt: overrides.createdAt ?? '2026-12-23T00:00:00.000Z',
    updatedAt: overrides.updatedAt ?? '2026-12-23T00:00:00.000Z',
    editedAt: overrides.editedAt ?? null,
    replyPolicy: overrides.replyPolicy ?? 'everyone',
    quotePolicy: overrides.quotePolicy ?? 'everyone',
    language: overrides.language ?? 'zh',
    canReply: overrides.canReply ?? true,
    viewsCount: overrides.viewsCount ?? 10,
    likesCount: overrides.likesCount ?? 2,
    bookmarksCount: overrides.bookmarksCount ?? 1,
    commentsCount: overrides.commentsCount ?? 3,
    sharesCount: overrides.sharesCount ?? 0,
    repostsCount: overrides.repostsCount ?? 0,
    quotesCount: overrides.quotesCount ?? 0,
    likedByMe: overrides.likedByMe ?? false,
    bookmarkedByMe: overrides.bookmarkedByMe ?? false,
    repostedByMe: overrides.repostedByMe ?? false,
    quotedPost: overrides.quotedPost ?? null,
    isPinned: overrides.isPinned ?? false,
    isThreadMuted: overrides.isThreadMuted ?? false,
    contentWarning: overrides.contentWarning ?? '剧透提示',
    selfLabels: overrides.selfLabels ?? [],
    isSensitive: overrides.isSensitive ?? false,
    author: overrides.author ?? {
      id: 'author-1',
      nickname: '测试作者',
      avatarSeed: 'seed-1',
      avatarUrl: undefined,
      isOfficial: false,
    },
    ...overrides,
  };
}

function makeDraftFromPost(
  post: PostItem,
  overrides: Partial<PostEditorDraftState> = {},
): PostEditorDraftState {
  const snapshot = createPostEditorSnapshot(post);
  return {
    content: snapshot.content,
    contentWarning: snapshot.contentWarning,
    selfLabels: [...snapshot.selfLabels],
    isSensitive: snapshot.isSensitive,
    hideLinkPreview: snapshot.hideLinkPreview,
    replyPolicy: snapshot.replyPolicy,
    quotePolicy: snapshot.quotePolicy,
    language: snapshot.language,
    extraTags: [...snapshot.extraTags],
    images: snapshot.images.map((img) => ({
      status: 'uploaded' as const,
      uploadedUrl: img.url,
      alt: img.alt,
    })),
    pendingImageUrl: '',
    hasPoll: Boolean(post.poll),
    ...overrides,
  };
}

test('createPostEditorSnapshot extracts normalized editable baseline without inline tags', () => {
  const post = makePost();
  const snapshot = createPostEditorSnapshot(post);
  assert.equal(snapshot.postId, 'post-1');
  assert.deepEqual(snapshot.extraTags, ['工程化']);
  assert.deepEqual(snapshot.images, [
    { url: '/api/uploads/img_aaa111', alt: '第一张图' },
    { url: '/api/uploads/img_bbb222', alt: '第二张图' },
  ]);
  assert.equal(isPostEditorDirty(snapshot, makeDraftFromPost(post)), false);
});

test('isPostEditorDirty detects changes across all editable fields and resets when reverted', () => {
  const post = makePost();
  const snapshot = createPostEditorSnapshot(post);
  const cleanDraft = makeDraftFromPost(post);

  assert.equal(isPostEditorDirty(snapshot, cleanDraft), false);
  assert.equal(
    isPostEditorDirty(snapshot, { ...cleanDraft, content: '修改后的正文' }),
    true,
  );
  assert.equal(
    isPostEditorDirty(snapshot, { ...cleanDraft, contentWarning: '新警告' }),
    true,
  );
  assert.equal(
    isPostEditorDirty(snapshot, { ...cleanDraft, isSensitive: true }),
    true,
  );
  assert.equal(
    isPostEditorDirty(snapshot, { ...cleanDraft, hideLinkPreview: true }),
    true,
  );
  assert.equal(
    isPostEditorDirty(snapshot, { ...cleanDraft, hideLinkPreview: false }),
    false,
  );
  assert.equal(
    isPostEditorDirty(snapshot, { ...cleanDraft, replyPolicy: 'following' }),
    true,
  );
  assert.equal(
    isPostEditorDirty(snapshot, { ...cleanDraft, quotePolicy: 'nobody' }),
    true,
  );
  assert.equal(
    isPostEditorDirty(snapshot, { ...cleanDraft, language: 'en' }),
    true,
  );
  assert.equal(
    isPostEditorDirty(snapshot, {
      ...cleanDraft,
      extraTags: ['工程化', '测试'],
    }),
    true,
  );
  // Image reorder
  assert.equal(
    isPostEditorDirty(snapshot, {
      ...cleanDraft,
      images: [cleanDraft.images[1], cleanDraft.images[0]],
    }),
    true,
  );
  // Image Alt edit
  assert.equal(
    isPostEditorDirty(snapshot, {
      ...cleanDraft,
      images: [
        { ...cleanDraft.images[0], alt: '更新后的描述' },
        cleanDraft.images[1],
      ],
    }),
    true,
  );
  // Pending external URL
  assert.equal(
    isPostEditorDirty(snapshot, {
      ...cleanDraft,
      pendingImageUrl: 'https://example.com/pic.png',
    }),
    true,
  );
  // Uploading / failed local images
  assert.equal(
    isPostEditorDirty(snapshot, {
      ...cleanDraft,
      images: [
        ...cleanDraft.images,
        { status: 'uploading', uploadedUrl: undefined, alt: '' },
      ],
    }),
    true,
  );
  assert.equal(
    isPostEditorDirty(snapshot, {
      ...cleanDraft,
      images: [
        ...cleanDraft.images,
        { status: 'error', uploadedUrl: undefined, alt: '' },
      ],
    }),
    true,
  );
  assert.equal(
    isPostEditorDirty(snapshot, {
      ...cleanDraft,
      images: [
        ...cleanDraft.images,
        { status: 'compressing', uploadedUrl: undefined, alt: '' },
      ],
    }),
    true,
  );
});

test('resolvePostEditorSyncAction ignores non-content updates regardless of dirty state', () => {
  const initialPost = makePost();
  const snapshot = createPostEditorSnapshot(initialPost);

  const nonContentUpdated = makePost({
    isPinned: true,
    isThreadMuted: true,
    likesCount: 99,
    commentsCount: 42,
    viewsCount: 500,
    likedByMe: true,
  });

  const cleanResult = resolvePostEditorSyncAction({
    snapshot,
    incomingPost: nonContentUpdated,
    isDirty: false,
  });
  assert.equal(cleanResult.action, 'ignore');
  assert.equal(
    arePostEditorSnapshotsEqual(snapshot, cleanResult.incomingSnapshot),
    true,
  );

  const dirtyResult = resolvePostEditorSyncAction({
    snapshot,
    incomingPost: nonContentUpdated,
    isDirty: true,
  });
  assert.equal(dirtyResult.action, 'ignore');
});

test('resolvePostEditorSyncAction resets on post.id switch or clean editable changes, and warns on dirty remote edit', () => {
  const initialPost = makePost({ editedAt: '2026-12-23T01:00:00.000Z' });
  const snapshot = createPostEditorSnapshot(initialPost);

  // Switching post.id always resets even when dirty
  const anotherPost = makePost({ id: 'post-2', content: '另一条动态' });
  assert.equal(
    resolvePostEditorSyncAction({
      snapshot,
      incomingPost: anotherPost,
      isDirty: true,
    }).action,
    'reset',
  );

  // Clean editor resets when editable fields change on server
  const serverEditedPost = makePost({
    content: '服务端更新后的正文 #前端',
    editedAt: '2026-12-23T02:00:00.000Z',
  });
  assert.equal(
    resolvePostEditorSyncAction({
      snapshot,
      incomingPost: serverEditedPost,
      isDirty: false,
    }).action,
    'reset',
  );

  // Dirty editor preserves draft and emits non-destructive warning when editedAt changes
  assert.equal(
    resolvePostEditorSyncAction({
      snapshot,
      incomingPost: serverEditedPost,
      isDirty: true,
    }).action,
    'warn-remote-edit',
  );
});

test('isPostEditorDirty detects image focus-only changes and treats centered focus as equal to undefined', () => {
  const post = makePost({
    images: [
      {
        url: '/api/uploads/img_aaa111',
        alt: '第一张图',
        focus: { x: -0.2, y: 0.6 },
      },
      { url: '/api/uploads/img_bbb222', alt: '第二张图' },
    ],
  });
  const snapshot = createPostEditorSnapshot(post);
  assert.deepEqual(snapshot.images[0].focus, { x: -0.2, y: 0.6 });
  assert.equal(snapshot.images[1].focus, undefined);

  const cleanDraft = makeDraftFromPost(post);
  // Propagate focus in cleanDraft matching snapshot
  cleanDraft.images[0].focus = { x: -0.2, y: 0.6 };
  assert.equal(isPostEditorDirty(snapshot, cleanDraft), false);

  // Changing only focus marks form dirty
  const dirtyDraft = {
    ...cleanDraft,
    images: cleanDraft.images.map((img, idx) =>
      idx === 0 ? { ...img, focus: { x: 0.5, y: 0.8 } } : img,
    ),
  };
  assert.equal(isPostEditorDirty(snapshot, dirtyDraft), true);

  // Explicit centered { x: 0, y: 0 } equals undefined on second image
  const centeredDraft = {
    ...cleanDraft,
    images: cleanDraft.images.map((img, idx) =>
      idx === 1 ? { ...img, focus: { x: 0, y: 0 } } : img,
    ),
  };
  assert.equal(isPostEditorDirty(snapshot, centeredDraft), false);
});

test('selfLabels snapshot normalizes canonical order, detects dirty edits, and tracks remote changes', () => {
  const post = makePost({
    selfLabels: ['graphic_media', 'spoiler', 'graphic_media'],
    isSensitive: true,
    editedAt: '2026-12-23T01:00:00.000Z',
  });
  const snapshot = createPostEditorSnapshot(post);
  assert.deepEqual(snapshot.selfLabels, ['spoiler', 'graphic_media']);
  assert.deepEqual(
    normalizeEditorSelfLabels(['graphic_media', 'nudity', 'spoiler']),
    ['spoiler', 'nudity', 'graphic_media'],
  );

  const cleanDraft = makeDraftFromPost(post);
  assert.equal(isPostEditorDirty(snapshot, cleanDraft), false);

  // Different input order for the same label set is not dirty
  assert.equal(
    isPostEditorDirty(snapshot, {
      ...cleanDraft,
      selfLabels: ['graphic_media', 'spoiler'],
    }),
    false,
  );

  // Removing a single label marks form dirty
  assert.equal(
    isPostEditorDirty(snapshot, {
      ...cleanDraft,
      selfLabels: ['spoiler'],
    }),
    true,
  );

  // Adding a label marks form dirty
  assert.equal(
    isPostEditorDirty(snapshot, {
      ...cleanDraft,
      selfLabels: ['spoiler', 'nudity', 'graphic_media'],
    }),
    true,
  );

  // Remote selfLabels-only change triggers reset when clean
  const remoteLabelsChanged = makePost({
    selfLabels: ['spoiler'],
    isSensitive: true,
    editedAt: '2026-12-23T02:00:00.000Z',
  });
  assert.equal(
    resolvePostEditorSyncAction({
      snapshot,
      incomingPost: remoteLabelsChanged,
      isDirty: false,
    }).action,
    'reset',
  );

  // Remote selfLabels change warns when editor is dirty and editedAt changed
  assert.equal(
    resolvePostEditorSyncAction({
      snapshot,
      incomingPost: remoteLabelsChanged,
      isDirty: true,
    }).action,
    'warn-remote-edit',
  );
});
