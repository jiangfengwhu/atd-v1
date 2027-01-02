import {
  normalizePostSelfLabels,
  POST_SELF_LABEL_KEYS,
  type PostSelfLabel,
} from '@shared/display-preferences';
import { extractHashtagsFromContent } from '@shared/hashtags';
import {
  areImageFocusEqual,
  isDefaultImageFocus,
  normalizeImageFocus,
} from '@shared/image-focus';
import type { PostLanguageCode } from '@shared/languages';
import type {
  PostImageItem,
  PostItem,
  QuotePolicy,
  ReplyPolicy,
  ReplyRule,
} from '@/lib/api';
import type {
  InitialMediaImage,
  MediaUploadItem,
} from '@/lib/mediaUploadQueue';
import {
  areReplyRulesEqual,
  normalizeClientReplyRules,
} from '@/lib/replyPolicy';

export interface PostEditorSnapshot {
  postId: string;
  editedAt: string | null;
  content: string;
  contentWarning: string;
  selfLabels: PostSelfLabel[];
  isSensitive: boolean;
  hideLinkPreview: boolean;
  replyPolicy: ReplyPolicy;
  replyRules?: ReplyRule[] | null;
  quotePolicy: QuotePolicy;
  language: PostLanguageCode | '';
  extraTags: string[];
  images: InitialMediaImage[];
}

export interface PostEditorDraftState {
  content: string;
  contentWarning: string;
  selfLabels?: readonly PostSelfLabel[];
  isSensitive: boolean;
  hideLinkPreview: boolean;
  replyPolicy: ReplyPolicy;
  replyRules?: ReplyRule[] | null;
  quotePolicy: QuotePolicy;
  language: PostLanguageCode | '';
  extraTags: string[];
  images: Pick<MediaUploadItem, 'status' | 'uploadedUrl' | 'alt' | 'focus'>[];
  pendingImageUrl?: string;
  hasPoll?: boolean;
}

export type PostEditorSyncAction = 'reset' | 'warn-remote-edit' | 'ignore';

export function normalizeEditorImages(post: {
  images?: PostImageItem[];
  imageUrl?: string;
}): InitialMediaImage[] {
  if (Array.isArray(post.images) && post.images.length > 0) {
    return post.images
      .filter((img) => Boolean(img?.url?.trim()))
      .slice(0, 4)
      .map((img) => {
        const focus = normalizeImageFocus(img.focus);
        return {
          url: img.url.trim(),
          alt: (img.alt ?? '').trim(),
          ...(focus && !isDefaultImageFocus(focus) ? { focus } : {}),
        };
      });
  }
  const fallback = (post.imageUrl ?? '').trim();
  if (fallback) {
    return [{ url: fallback, alt: '' }];
  }
  return [];
}

export function extractEditorExtraTags(
  post: Pick<PostItem, 'content' | 'tags'>,
): string[] {
  const inlineSet = new Set(extractHashtagsFromContent(post.content));
  return (post.tags ?? []).filter((tag) => !inlineSet.has(tag));
}

const POST_SELF_LABEL_RANK = new Map<PostSelfLabel, number>(
  POST_SELF_LABEL_KEYS.map((key, idx) => [key, idx]),
);

export function normalizeEditorSelfLabels(
  raw: readonly PostSelfLabel[] | null | undefined,
): PostSelfLabel[] {
  const valid = normalizePostSelfLabels(raw);
  if (valid.length <= 1) return valid;
  return [...valid].sort(
    (a, b) =>
      (POST_SELF_LABEL_RANK.get(a) ?? 0) - (POST_SELF_LABEL_RANK.get(b) ?? 0),
  );
}

export function createPostEditorSnapshot(post: PostItem): PostEditorSnapshot {
  return {
    postId: post.id,
    editedAt: post.editedAt ?? null,
    content: post.content,
    contentWarning: post.contentWarning ?? '',
    selfLabels: normalizeEditorSelfLabels(post.selfLabels),
    isSensitive: Boolean(post.isSensitive),
    hideLinkPreview: Boolean(post.hideLinkPreview),
    replyPolicy: post.replyPolicy ?? 'everyone',
    replyRules: normalizeClientReplyRules(post.replyRules, post.replyPolicy),
    quotePolicy: post.quotePolicy ?? 'everyone',
    language: post.language ?? '',
    extraTags: extractEditorExtraTags(post),
    images: normalizeEditorImages(post),
  };
}

function areStringArraysEqual(
  a: readonly string[],
  b: readonly string[],
): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function areImagesEqual(
  a: readonly InitialMediaImage[],
  b: readonly InitialMediaImage[],
): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (
      a[i].url !== b[i].url ||
      a[i].alt !== b[i].alt ||
      !areImageFocusEqual(a[i].focus, b[i].focus)
    ) {
      return false;
    }
  }
  return true;
}

export function arePostEditorSnapshotsEqual(
  a: PostEditorSnapshot,
  b: PostEditorSnapshot,
): boolean {
  return (
    a.postId === b.postId &&
    a.content === b.content &&
    a.contentWarning === b.contentWarning &&
    areStringArraysEqual(a.selfLabels, b.selfLabels) &&
    a.isSensitive === b.isSensitive &&
    a.hideLinkPreview === b.hideLinkPreview &&
    a.replyPolicy === b.replyPolicy &&
    areReplyRulesEqual(a.replyRules, b.replyRules) &&
    a.quotePolicy === b.quotePolicy &&
    a.language === b.language &&
    areStringArraysEqual(a.extraTags, b.extraTags) &&
    areImagesEqual(a.images, b.images)
  );
}

export function isPostEditorDirty(
  snapshot: PostEditorSnapshot,
  draft: PostEditorDraftState,
): boolean {
  if (draft.content !== snapshot.content) return true;
  if (draft.contentWarning !== snapshot.contentWarning) return true;
  if (
    !areStringArraysEqual(
      normalizeEditorSelfLabels(draft.selfLabels),
      snapshot.selfLabels,
    )
  ) {
    return true;
  }
  if (draft.isSensitive !== snapshot.isSensitive) return true;
  if (draft.hideLinkPreview !== snapshot.hideLinkPreview) return true;
  if (draft.replyPolicy !== snapshot.replyPolicy) return true;
  if (
    draft.replyRules !== undefined &&
    !areReplyRulesEqual(draft.replyRules, snapshot.replyRules)
  ) {
    return true;
  }
  if (draft.quotePolicy !== snapshot.quotePolicy) return true;
  if (draft.language !== snapshot.language) return true;
  if (!areStringArraysEqual(draft.extraTags, snapshot.extraTags)) return true;

  if (!draft.hasPoll) {
    if ((draft.pendingImageUrl ?? '').trim().length > 0) return true;
    for (const item of draft.images) {
      if (item.status !== 'uploaded' || !item.uploadedUrl?.trim()) {
        return true;
      }
    }
    const normalizedDraftImages: InitialMediaImage[] = draft.images.map(
      (item) => {
        const focus = normalizeImageFocus(item.focus);
        return {
          url: (item.uploadedUrl ?? '').trim(),
          alt: item.alt.trim(),
          ...(focus && !isDefaultImageFocus(focus) ? { focus } : {}),
        };
      },
    );
    if (!areImagesEqual(normalizedDraftImages, snapshot.images)) {
      return true;
    }
  }

  return false;
}

export function resolvePostEditorSyncAction(params: {
  snapshot: PostEditorSnapshot;
  incomingPost: PostItem;
  isDirty: boolean;
}): {
  action: PostEditorSyncAction;
  incomingSnapshot: PostEditorSnapshot;
} {
  const incomingSnapshot = createPostEditorSnapshot(params.incomingPost);

  if (incomingSnapshot.postId !== params.snapshot.postId) {
    return { action: 'reset', incomingSnapshot };
  }

  if (!params.isDirty) {
    if (!arePostEditorSnapshotsEqual(params.snapshot, incomingSnapshot)) {
      return { action: 'reset', incomingSnapshot };
    }
    return { action: 'ignore', incomingSnapshot };
  }

  if (
    incomingSnapshot.editedAt &&
    incomingSnapshot.editedAt !== params.snapshot.editedAt
  ) {
    return { action: 'warn-remote-edit', incomingSnapshot };
  }

  return { action: 'ignore', incomingSnapshot };
}
