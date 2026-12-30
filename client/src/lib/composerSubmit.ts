import {
  hasMediaSensitiveSelfLabel,
  normalizePostSelfLabels,
  type PostSelfLabel,
} from '@shared/display-preferences';
import {
  isDefaultImageFocus,
  normalizeImageFocus,
  type PostImageFocus,
} from '@shared/image-focus';
import type { PostLanguageCode } from '@shared/languages';
import {
  applyThreadAutoNumber,
  MAX_DRAFT_CONTENT_LENGTH,
} from '@shared/post-drafts';
import type { ComposerPollOptionItem } from '@/components/ComposerPollEditor';
import type {
  CreatePollPayload,
  PostVisibility,
  QuotePolicy,
  ReplyPolicy,
  ReplyRule,
} from '@/lib/apiTypes';
import type { MediaUploadItem } from '@/lib/mediaUploadQueue';
import { extractUrlsFromContent, isLikelyImageUrl } from '@/lib/urlParser';

const MIN_POLL_OPTIONS = 2;
const MAX_POLL_OPTIONS = 4;
const MAX_POLL_OPTION_LENGTH = 50;

export interface ComposerSubmitPostItem {
  id: string;
  content: string;
  pollEnabled: boolean;
  pollOptions: ComposerPollOptionItem[];
  pollMultiple: boolean;
  pollHideTotals?: boolean;
  pollDurationSeconds: CreatePollPayload['durationSeconds'];
  autoImageAlt: string;
  autoImageFocus?: PostImageFocus;
  dismissedImageUrls: string[];
  failedImageUrls: string[];
  cwEnabled: boolean;
  contentWarning: string;
  selfLabels?: PostSelfLabel[];
  isSensitive: boolean;
  hideLinkPreview?: boolean;
}

export interface BuiltComposerPostPayload {
  content: string;
  imageUrl?: string;
  images?: Array<{ url: string; alt?: string; focus?: PostImageFocus }>;
  contentWarning?: string;
  selfLabels?: PostSelfLabel[];
  isSensitive?: boolean;
  hideLinkPreview?: boolean;
  quotedPostId?: string;
  poll?: CreatePollPayload;
}

function getAutoImageUrlForPost(
  postItem: ComposerSubmitPostItem,
  hasPostImages: boolean,
): string {
  if (hasPostImages) return '';
  const urls = extractUrlsFromContent(postItem.content);
  const candidate = urls.find(
    (url) =>
      isLikelyImageUrl(url) &&
      !postItem.dismissedImageUrls.includes(url) &&
      !postItem.failedImageUrls.includes(url),
  );
  return candidate ?? '';
}

function validatePostItem(
  postItem: ComposerSubmitPostItem,
  postImages: MediaUploadItem[],
  index: number,
  totalCount: number,
  requireAltText: boolean,
  autoNumber?: {
    enabled: boolean;
    position: number;
    total: number;
  },
):
  | {
      ok: true;
      trimmedContent: string;
      trimmedCw: string;
      pollPayload?: CreatePollPayload;
      autoUrl: string;
    }
  | { ok: false; error: string; missingAltTargetId?: string } {
  const prefix = totalCount > 1 ? `第 ${index + 1} 条动态：` : '';
  const rawTrimmedContent = postItem.content.trim();
  if (!rawTrimmedContent) {
    return { ok: false, error: `${prefix}请填写动态正文内容` };
  }
  const numbered = autoNumber?.enabled
    ? applyThreadAutoNumber(
        rawTrimmedContent,
        autoNumber.position,
        autoNumber.total,
        true,
      )
    : {
        content: rawTrimmedContent,
        suffix: '',
        applied: false,
        skippedExisting: false,
      };
  const trimmedContent = numbered.content;
  if (trimmedContent.length > MAX_DRAFT_CONTENT_LENGTH) {
    if (
      numbered.applied &&
      rawTrimmedContent.length <= MAX_DRAFT_CONTENT_LENGTH
    ) {
      return {
        ok: false,
        error: `${prefix}附加自动编号「${numbered.suffix}」后正文超过 ${MAX_DRAFT_CONTENT_LENGTH} 个字符（当前 ${trimmedContent.length}/${MAX_DRAFT_CONTENT_LENGTH}），请精简正文或关闭自动编号`,
      };
    }
    return {
      ok: false,
      error: `${prefix}正文内容不能超过 ${MAX_DRAFT_CONTENT_LENGTH} 个字符`,
    };
  }

  const postUploading = postImages.some(
    (img) =>
      img.status === 'queued' ||
      img.status === 'compressing' ||
      img.status === 'uploading',
  );
  if (postUploading) {
    return {
      ok: false,
      error: `${prefix}图片仍在上传中，请稍候上传完成后再发布`,
    };
  }

  const firstFailed = postImages.find(
    (img) => img.status === 'error' || img.status === 'aborted',
  );
  if (firstFailed) {
    return {
      ok: false,
      error:
        firstFailed.oversizedGif && firstFailed.errorMessage
          ? `${prefix}${firstFailed.errorMessage}`
          : `${prefix}存在上传失败的图片，请先点击图片上的「重试」或移除后再发布`,
    };
  }

  let pollPayload: CreatePollPayload | undefined;
  if (postItem.pollEnabled) {
    if (postImages.length > 0) {
      return {
        ok: false,
        error: `${prefix}图片与投票不可同时添加，请仅选择其一`,
      };
    }
    const trimmedOptions = postItem.pollOptions.map((opt) => opt.label.trim());
    if (
      trimmedOptions.length < MIN_POLL_OPTIONS ||
      trimmedOptions.length > MAX_POLL_OPTIONS
    ) {
      return {
        ok: false,
        error: `${prefix}投票选项数量需在 ${MIN_POLL_OPTIONS} 到 ${MAX_POLL_OPTIONS} 个之间`,
      };
    }
    if (trimmedOptions.some((opt) => !opt)) {
      return {
        ok: false,
        error: `${prefix}请填写完整所有投票选项，或删除空白选项`,
      };
    }
    if (trimmedOptions.some((opt) => opt.length > MAX_POLL_OPTION_LENGTH)) {
      return {
        ok: false,
        error: `${prefix}每个投票选项长度不能超过 ${MAX_POLL_OPTION_LENGTH} 个字符`,
      };
    }
    if (new Set(trimmedOptions).size !== trimmedOptions.length) {
      return { ok: false, error: `${prefix}投票选项不能重复` };
    }
    pollPayload = {
      options: trimmedOptions,
      multiple: postItem.pollMultiple,
      ...(postItem.pollHideTotals ? { hideTotals: true } : {}),
      durationSeconds: postItem.pollDurationSeconds,
    };
  }

  const trimmedCw = postItem.cwEnabled ? postItem.contentWarning.trim() : '';
  if (trimmedCw.length > 100) {
    return {
      ok: false,
      error: `${prefix}内容警告长度不能超过 100 个字符`,
    };
  }

  const autoUrl = getAutoImageUrlForPost(postItem, postImages.length > 0);
  if (requireAltText && !postItem.pollEnabled) {
    if (postImages.length > 0) {
      const missingIdx = postImages.findIndex(
        (img) => img.alt.trim().length === 0,
      );
      if (missingIdx >= 0) {
        const targetLabel =
          postImages.length > 1 ? `第 ${missingIdx + 1} 张图片` : '配图';
        return {
          ok: false,
          error: `${prefix}已开启「发布前强制填写图片 Alt 文本」，请先为${targetLabel}填写 Alt 描述后再发布`,
          missingAltTargetId: postImages[missingIdx].id,
        };
      }
    } else if (autoUrl && postItem.autoImageAlt.trim().length === 0) {
      return {
        ok: false,
        error: `${prefix}已开启「发布前强制填写图片 Alt 文本」，请先为外链图片填写 Alt 描述后再发布`,
        missingAltTargetId: '__auto__',
      };
    }
  }

  return {
    ok: true,
    trimmedContent,
    trimmedCw,
    pollPayload,
    autoUrl,
  };
}

export function validateAndBuildComposerPayloads(params: {
  posts: ComposerSubmitPostItem[];
  getPostImages: (postId: string) => MediaUploadItem[];
  requireAltText: boolean;
  activeQuotedPostId: string | null;
  threadAutoNumber?: boolean;
  threadNumberStart?: number;
  threadTotalCount?: number;
}):
  | { ok: true; payloads: BuiltComposerPostPayload[] }
  | {
      ok: false;
      index: number;
      error: string;
      missingAltTargetId?: string;
    } {
  const {
    posts,
    getPostImages,
    requireAltText,
    activeQuotedPostId,
    threadAutoNumber = false,
    threadNumberStart = 1,
    threadTotalCount = posts.length,
  } = params;
  const validatedMeta: Array<{
    postItem: ComposerSubmitPostItem;
    trimmedContent: string;
    trimmedCw: string;
    pollPayload?: CreatePollPayload;
    autoUrl: string;
  }> = [];

  const effectiveTotal = Math.max(
    threadTotalCount,
    threadNumberStart + posts.length - 1,
  );
  const autoNumberActive = Boolean(threadAutoNumber) && effectiveTotal > 1;

  for (let i = 0; i < posts.length; i += 1) {
    const check = validatePostItem(
      posts[i],
      getPostImages(posts[i].id),
      i,
      posts.length,
      requireAltText,
      autoNumberActive
        ? {
            enabled: true,
            position: threadNumberStart + i,
            total: effectiveTotal,
          }
        : undefined,
    );
    if (!check.ok) {
      return {
        ok: false,
        index: i,
        error: check.error,
        missingAltTargetId: check.missingAltTargetId,
      };
    }
    validatedMeta.push({
      postItem: posts[i],
      trimmedContent: check.trimmedContent,
      trimmedCw: check.trimmedCw,
      pollPayload: check.pollPayload,
      autoUrl: check.autoUrl,
    });
  }

  const payloads: BuiltComposerPostPayload[] = [];
  for (let i = 0; i < validatedMeta.length; i += 1) {
    const { postItem, trimmedContent, trimmedCw, pollPayload, autoUrl } =
      validatedMeta[i];
    const payloadImages: Array<{
      url: string;
      alt: string;
      focus?: PostImageFocus;
    }> = [];
    const postImages = getPostImages(postItem.id);

    if (!pollPayload && postImages.length > 0) {
      for (const item of postImages) {
        if (item.status !== 'uploaded' || !item.uploadedUrl) {
          return {
            ok: false,
            index: i,
            error: '部分图片尚未上传完成，请重试后再发布',
          };
        }
        const focus = normalizeImageFocus(item.focus);
        payloadImages.push({
          url: item.uploadedUrl,
          alt: item.alt.trim(),
          ...(focus && !isDefaultImageFocus(focus) ? { focus } : {}),
        });
      }
    } else if (!pollPayload && autoUrl) {
      const autoFocus = normalizeImageFocus(postItem.autoImageFocus);
      payloadImages.push({
        url: autoUrl,
        alt: postItem.autoImageAlt.trim(),
        ...(autoFocus && !isDefaultImageFocus(autoFocus)
          ? { focus: autoFocus }
          : {}),
      });
    }

    const normalizedSelfLabels = normalizePostSelfLabels(postItem.selfLabels);
    const effectiveSensitive =
      postItem.isSensitive || hasMediaSensitiveSelfLabel(normalizedSelfLabels);
    payloads.push({
      content: trimmedContent,
      ...(payloadImages.length > 0
        ? {
            images: payloadImages,
            imageUrl: payloadImages[0].url,
          }
        : {}),
      ...(trimmedCw ? { contentWarning: trimmedCw } : {}),
      ...(normalizedSelfLabels.length > 0
        ? { selfLabels: normalizedSelfLabels }
        : {}),
      ...(payloadImages.length > 0 && effectiveSensitive
        ? { isSensitive: true }
        : {}),
      ...(postItem.hideLinkPreview ? { hideLinkPreview: true } : {}),
      ...(pollPayload ? { poll: pollPayload } : {}),
      ...(i === 0 && activeQuotedPostId
        ? { quotedPostId: activeQuotedPostId }
        : {}),
    });
  }

  return { ok: true, payloads };
}

export async function submitScheduledComposerPost(params: {
  payloads: BuiltComposerPostPayload[];
  scheduledAtLocal: string;
  editingScheduledId: string | null;
  effectiveVisibility: PostVisibility;
  replyPolicy: ReplyPolicy;
  replyRules?: ReplyRule[] | null;
  quotePolicy: QuotePolicy;
  language: PostLanguageCode | '';
}): Promise<{ ok: true; notice: string } | { ok: false; error: string }> {
  const {
    payloads,
    scheduledAtLocal,
    editingScheduledId,
    effectiveVisibility,
    replyPolicy,
    replyRules,
    quotePolicy,
    language,
  } = params;
  if (payloads.length > 1) {
    return {
      ok: false,
      error: '串联动态暂不支持定时发布，请切回单条动态后再预约',
    };
  }
  const [scheduledUtils, scheduledApi] = await Promise.all([
    import('@/lib/scheduledPosts'),
    import('@/lib/scheduledPostsApi'),
  ]);
  const timeCheck = scheduledUtils.validateClientScheduledAt(scheduledAtLocal);
  if (!timeCheck.ok) {
    return { ok: false, error: timeCheck.error };
  }
  const singlePayload = payloads[0];
  if (editingScheduledId) {
    const res = await scheduledApi.updateScheduledPost(editingScheduledId, {
      ...singlePayload,
      images: singlePayload.images ?? [],
      imageUrl: singlePayload.imageUrl ?? '',
      contentWarning: singlePayload.contentWarning ?? '',
      selfLabels: singlePayload.selfLabels ?? [],
      isSensitive: Boolean(singlePayload.isSensitive),
      scheduledAt: timeCheck.iso,
      visibility: effectiveVisibility,
      replyPolicy,
      ...(replyRules !== undefined ? { replyRules } : {}),
      quotePolicy,
      language: language || null,
      quotedPostId: singlePayload.quotedPostId ?? null,
      poll: singlePayload.poll ?? null,
    });
    return {
      ok: true,
      notice: `已更新预约时间：${scheduledUtils.formatScheduledLocalTime(res.scheduledPost.scheduledAt)}`,
    };
  }
  const res = await scheduledApi.createScheduledPost({
    ...singlePayload,
    scheduledAt: timeCheck.iso,
    visibility: effectiveVisibility,
    replyPolicy,
    ...(replyRules !== undefined ? { replyRules } : {}),
    quotePolicy,
    language: language || null,
  });
  return {
    ok: true,
    notice: `已预约发布：${scheduledUtils.formatScheduledLocalTime(res.scheduledPost.scheduledAt)}`,
  };
}
