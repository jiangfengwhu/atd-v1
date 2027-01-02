import {
  normalizePostSelfLabels,
  type PostSelfLabel,
} from '@shared/display-preferences';
import { isDefaultImageFocus, normalizeImageFocus } from '@shared/image-focus';
import type { PostLanguageCode } from '@shared/languages';
import { normalizePostImages } from '@/components/PostImagesGrid';
import type {
  CreatePollPayload,
  PostItem,
  PostVisibility,
  QuotedPostSummary,
  QuotePolicy,
  ReplyPolicy,
  ReplyRule,
} from '@/lib/apiTypes';
import type { InitialMediaImage } from '@/lib/mediaUploadQueue';
import { normalizeClientReplyRules } from '@/lib/replyPolicy';

export const REDRAFT_MAX_IMAGES = 4;
const MIN_POLL_OPTIONS = 2;
const MAX_POLL_OPTIONS = 4;

const POLL_DURATION_CHOICES: ReadonlyArray<
  CreatePollPayload['durationSeconds']
> = [3600, 86400, 259200, 604800];
const DEFAULT_POLL_DURATION_SECONDS: CreatePollPayload['durationSeconds'] = 86400;

export interface PostRedraftPayload {
  sourcePostId: string;
  content: string;
  images: InitialMediaImage[];
  poll: CreatePollPayload | null;
  contentWarning: string;
  selfLabels: PostSelfLabel[];
  isSensitive: boolean;
  hideLinkPreview: boolean;
  visibility: PostVisibility;
  replyPolicy: ReplyPolicy;
  replyRules?: ReplyRule[] | null;
  quotePolicy: QuotePolicy;
  language: PostLanguageCode | '';
  quotedPost: QuotedPostSummary | null;
}

export function resolveNearestPollDurationSeconds(
  createdAt?: string | null,
  expiresAt?: string | null,
): CreatePollPayload['durationSeconds'] {
  if (!createdAt || !expiresAt) {
    return DEFAULT_POLL_DURATION_SECONDS;
  }
  const createdMs = Date.parse(createdAt);
  const expiresMs = Date.parse(expiresAt);
  if (!Number.isFinite(createdMs) || !Number.isFinite(expiresMs)) {
    return DEFAULT_POLL_DURATION_SECONDS;
  }
  const diffSeconds = (expiresMs - createdMs) / 1000;
  if (!Number.isFinite(diffSeconds) || diffSeconds <= 0) {
    return DEFAULT_POLL_DURATION_SECONDS;
  }

  let bestChoice: CreatePollPayload['durationSeconds'] =
    DEFAULT_POLL_DURATION_SECONDS;
  let bestDiff = Number.POSITIVE_INFINITY;
  for (const choice of POLL_DURATION_CHOICES) {
    const distance = Math.abs(diffSeconds - choice);
    if (distance < bestDiff) {
      bestDiff = distance;
      bestChoice = choice;
    }
  }
  return bestChoice;
}

export function buildRedraftPayloadFromPost(
  post: PostItem,
): PostRedraftPayload {
  const normalizedImages = normalizePostImages({
    images: post.images,
    imageUrl: post.imageUrl,
  });

  const images: InitialMediaImage[] = normalizedImages
    .slice(0, REDRAFT_MAX_IMAGES)
    .map((img) => {
      const focus = normalizeImageFocus(img.focus);
      return {
        url: img.url,
        alt: img.alt,
        ...(focus && !isDefaultImageFocus(focus) ? { focus } : {}),
      };
    });

  let poll: CreatePollPayload | null = null;
  if (post.poll && Array.isArray(post.poll.options)) {
    const sortedOptions = [...post.poll.options]
      .sort((a, b) => a.position - b.position)
      .map((opt) => (opt.label ?? '').trim())
      .filter((label) => label.length > 0)
      .slice(0, MAX_POLL_OPTIONS);

    if (sortedOptions.length >= MIN_POLL_OPTIONS) {
      poll = {
        options: sortedOptions,
        multiple: Boolean(post.poll.multiple),
        ...(post.poll.hideTotals ? { hideTotals: true } : {}),
        durationSeconds: resolveNearestPollDurationSeconds(
          post.createdAt,
          post.poll.expiresAt,
        ),
      };
    }
  }

  const contentWarning = (post.contentWarning ?? '').trim();
  const visibility: PostVisibility =
    post.visibility === 'followers' || post.visibility === 'unlisted'
      ? post.visibility
      : 'public';
  const replyPolicy: ReplyPolicy =
    post.replyPolicy === 'following' ||
    post.replyPolicy === 'mentioned' ||
    post.replyPolicy === 'none'
      ? post.replyPolicy
      : 'everyone';
  const quotePolicy: QuotePolicy =
    post.quotePolicy === 'followers' || post.quotePolicy === 'nobody'
      ? post.quotePolicy
      : 'everyone';

  const replyRules = normalizeClientReplyRules(post.replyRules, replyPolicy);

  return {
    sourcePostId: post.id,
    content: post.content ?? '',
    images: poll ? [] : images,
    poll,
    contentWarning,
    selfLabels: normalizePostSelfLabels(post.selfLabels),
    isSensitive: Boolean(post.isSensitive),
    hideLinkPreview: Boolean(post.hideLinkPreview),
    visibility,
    replyPolicy,
    replyRules,
    quotePolicy,
    language: post.language ?? '',
    quotedPost: post.quotedPost ?? null,
  };
}
