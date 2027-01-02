import type {
  D1Database,
  D1PreparedStatement,
} from '@cloudflare/workers-types';
import {
  type PostSelfLabel,
  parsePostSelfLabelsJson,
} from '../../shared/display-preferences';
import { HASHTAG_PATTERN } from '../../shared/hashtags';
import { normalizeImageFocus } from '../../shared/image-focus';
import {
  normalizeLanguageCode,
  type PostLanguageCode,
} from '../../shared/languages';
import { MENTION_PATTERN } from '../../shared/mentions';
import {
  getPrimaryPreviewUrl,
  normalizeExternalUrl,
  stripTrailingPunctuation,
  URL_PATTERN,
} from '../../shared/urls';
import {
  buildFeedbackTicketsStatementsForPostIds,
  type FeedbackTicketRow,
  type FeedbackTicketSummary,
  mapFeedbackTicketRows,
} from './feedback-tickets';
import {
  buildMentionsStatementsForPostIds,
  mapMentionRows,
  type PostMentionRow,
  type ResolvedMention,
} from './mentions';
import {
  buildPollsStatementsForPostIds,
  mapPollRows,
  type PollSummary,
  type PostPollOptionRow,
  type PostPollRow,
  type PostPollVoteRow,
} from './polls';
import {
  normalizePostVisibility,
  type PostVisibility,
  resolveVisibleFollowerPostIds,
} from './post-visibility';
import {
  buildBatchQuotePermissionStatements,
  buildDetachedQuotesStatementsForQuotingPostIds,
  type DetachedQuoteRow,
  evaluateQuotePermission,
  makeDetachedQuoteKey,
  normalizeQuotePolicy,
  type QuotePolicy,
} from './quote-policy';
import {
  buildReplyRuleListsStatements,
  extractReplyRuleListIds,
  type HydratedReplyRule,
  hydrateReplyRulesForViewer,
  normalizeReplyPolicy,
  parseReplyRulesJson,
  type ReplyPolicy,
  type ReplyRuleListRecord,
} from './reply-policy';
import {
  buildAuthorVisibilityFilter,
  buildPostMutedWordsFilter,
  buildPostWarnMutedWordMatchesStatements,
  type ModerationListSafetyGate,
  type MutedWordContext,
  matchMutedWordLower,
  needsUnicodeWordBoundaryCheck,
  type PostFilterMatch,
  type PostWarnMutedWordMatchRow,
} from './safety';
import { MAX_POST_IMAGES, type PostImageItem } from './validation';

export type { PostImageItem };

const QUERY_CHUNK_SIZE = 50;

export interface QuotedPostSummary {
  id: string;
  unavailable: boolean;
  requiresAuth?: boolean;
  detached?: boolean;
  canRestore?: boolean;
  content: string;
  imageUrl: string;
  images: PostImageItem[];
  tags?: string[];
  contentWarning: string;
  selfLabels?: PostSelfLabel[];
  isSensitive: boolean;
  filteredBy?: PostFilterMatch[];
  visibility?: PostVisibility;
  author: {
    id: string;
    nickname: string;
    avatarSeed: string;
    avatarUrl: string;
    isOfficial: boolean;
    officialBadge?: string;
  } | null;
  createdAt: string | null;
  editedAt?: string | null;
}

export interface RepostedByMeta {
  userId: string;
  nickname: string;
  avatarSeed: string;
  avatarUrl: string;
  repostedAt: string;
}

export interface QuotedPostRow {
  id: string;
  author_id: string;
  content: string;
  image_url: string;
  images_json?: string | null;
  tags_json?: string | null;
  content_warning?: string | null;
  self_labels_json?: string | null;
  is_sensitive?: number | null;
  quote_policy?: string | null;
  visibility?: string | null;
  created_at: string;
  edited_at?: string | null;
  author_nickname: string;
  author_avatar_seed: string;
  author_avatar_url?: string | null;
  author_is_official?: number | null;
  author_official_badge?: string | null;
  author_is_bot?: number | null;
  author_hide_from_logged_out?: number | null;
}

export interface PostRow {
  id: string;
  author_id: string;
  content: string;
  content_pre_truncated?: number | null;
  image_url: string;
  images_json?: string | null;
  tags_json: string;
  content_warning?: string | null;
  self_labels_json?: string | null;
  is_sensitive?: number | null;
  hide_link_preview?: number | null;
  quoted_post_id?: string | null;
  reply_policy?: string | null;
  reply_rules_json?: string | null;
  quote_policy?: string | null;
  visibility?: string | null;
  language?: string | null;
  thread_root_id?: string | null;
  parent_post_id?: string | null;
  thread_position?: number | null;
  thread_count?: number | null;
  likes_count: number;
  comments_count: number;
  views_count?: number | null;
  bookmarks_count?: number | null;
  shares_count?: number | null;
  reposts_count?: number | null;
  quotes_count?: number | null;
  created_at: string;
  updated_at?: string | null;
  edited_at?: string | null;
  author_nickname: string;
  author_avatar_seed: string;
  author_avatar_url?: string | null;
  author_is_official?: number | null;
  author_official_badge?: string | null;
  author_is_bot?: number | null;
  author_noindex?: number | null;
  author_hide_from_logged_out?: number | null;
  liked_by_me?: number;
  bookmarked_by_me?: number;
  reposted_by_me?: number;
  is_thread_muted?: number;
  is_hidden_by_me?: number | null;
  has_mentions?: number;
  has_feedback_ticket?: number;
  has_poll?: number;
  is_pinned?: number | null;
  pin_order?: number | null;
  reposted_by_id?: string | null;
  reposted_by_nickname?: string | null;
  reposted_by_avatar_seed?: string | null;
  reposted_by_avatar_url?: string | null;
  reposted_at?: string | null;
  matched_topic_tag?: string | null;
}

export interface SerializedPost {
  id: string;
  content: string;
  contentTruncated?: boolean;
  primaryPreviewUrl?: string;
  imageUrl: string;
  images: PostImageItem[];
  tags: string[];
  contentWarning: string;
  selfLabels?: PostSelfLabel[];
  isSensitive: boolean;
  hideLinkPreview?: boolean;
  filteredBy?: PostFilterMatch[];
  mentions: ResolvedMention[];
  feedbackTicket: FeedbackTicketSummary | null;
  poll?: PollSummary | null;
  likesCount: number;
  commentsCount: number;
  viewsCount: number;
  bookmarksCount: number;
  sharesCount: number;
  repostsCount: number;
  quotesCount: number;
  likedByMe: boolean;
  bookmarkedByMe: boolean;
  repostedByMe: boolean;
  isThreadMuted: boolean;
  isHiddenByMe?: boolean;
  isPinned: boolean;
  pinOrder?: number | null;
  quotedPost: QuotedPostSummary | null;
  repostedBy?: RepostedByMeta;
  matchedTopicTag?: string;
  replyPolicy: ReplyPolicy;
  replyRules?: HydratedReplyRule[] | null;
  quotePolicy: QuotePolicy;
  visibility: PostVisibility;
  language: PostLanguageCode | null;
  canReply?: boolean;
  replyDisabledReason?: string | null;
  canQuote?: boolean;
  quoteDisabledReason?: string | null;
  threadRootId: string | null;
  parentPostId: string | null;
  threadPosition: number;
  threadCount: number;
  author: {
    id: string;
    nickname: string;
    avatarSeed: string;
    avatarUrl: string;
    isOfficial: boolean;
    officialBadge?: string;
    noindex?: boolean;
  };
  createdAt: string;
  updatedAt: string;
  editedAt: string | null;
}

export interface LeanSerializedPost {
  id: string;
  content: string;
  contentTruncated?: boolean;
  primaryPreviewUrl?: string;
  imageUrl?: string;
  images?: PostImageItem[];
  tags: string[];
  contentWarning?: string;
  selfLabels?: PostSelfLabel[];
  isSensitive?: boolean;
  hideLinkPreview?: boolean;
  filteredBy?: PostFilterMatch[];
  mentions?: ResolvedMention[];
  feedbackTicket?: FeedbackTicketSummary | null;
  poll?: PollSummary | null;
  likesCount: number;
  commentsCount: number;
  viewsCount: number;
  bookmarksCount: number;
  sharesCount: number;
  repostsCount?: number;
  quotesCount?: number;
  likedByMe: boolean;
  bookmarkedByMe: boolean;
  repostedByMe?: boolean;
  isThreadMuted?: boolean;
  isHiddenByMe?: boolean;
  isPinned?: boolean;
  pinOrder?: number | null;
  quotedPost?: QuotedPostSummary | null;
  repostedBy?: RepostedByMeta;
  matchedTopicTag?: string;
  replyPolicy?: ReplyPolicy;
  replyRules?: HydratedReplyRule[] | null;
  quotePolicy?: QuotePolicy;
  visibility?: PostVisibility;
  language?: PostLanguageCode | null;
  canReply?: boolean;
  replyDisabledReason?: string | null;
  canQuote?: boolean;
  quoteDisabledReason?: string | null;
  threadRootId?: string | null;
  parentPostId?: string | null;
  threadPosition?: number;
  threadCount?: number;
  author: {
    id: string;
    nickname: string;
    avatarSeed: string;
    avatarUrl?: string;
    isOfficial?: boolean;
    officialBadge?: string;
    noindex?: boolean;
  };
  createdAt: string;
  updatedAt?: string;
  editedAt?: string | null;
}

export type PostSerializationMode = 'full' | 'list';

export interface SerializePostOptions {
  mode?: PostSerializationMode;
  maxContentChars?: number;
  filteredBy?: PostFilterMatch[];
  viewerId?: string | null;
  replyRuleListsMap?: ReadonlyMap<string, ReplyRuleListRecord> | null;
}

export const LIST_POST_CONTENT_MAX_CHARS = 300;
export const LIST_POST_CONTENT_SQL_PREFIX_CHARS = 600;
export const LIST_POST_TOKEN_LOOKAHEAD = 300;
export const LIST_QUOTED_POST_CONTENT_MAX_CHARS = 240;
const LIST_POST_CONTENT_LINE_UNITS = 88;
const LIST_POST_CONTENT_MAX_LINES = 6;

type GraphemeSegmenterLike = {
  segment(input: string): Iterable<{ segment: string; index: number }>;
};

let cachedGraphemeSegmenter: GraphemeSegmenterLike | null | undefined;

function getGraphemeSegmenter(): GraphemeSegmenterLike | null {
  if (cachedGraphemeSegmenter !== undefined) {
    return cachedGraphemeSegmenter;
  }
  const intlWithSegmenter = Intl as typeof Intl & {
    Segmenter?: new (
      locales?: string | string[],
      options?: { granularity?: 'grapheme' | 'word' | 'sentence' },
    ) => GraphemeSegmenterLike;
  };
  cachedGraphemeSegmenter =
    typeof intlWithSegmenter.Segmenter === 'function'
      ? new intlWithSegmenter.Segmenter(undefined, { granularity: 'grapheme' })
      : null;
  return cachedGraphemeSegmenter;
}

function getSegmentVisualUnits(segment: string): number {
  const code = segment.codePointAt(0) ?? 0;
  // CJK ideographs, full-width forms, Hangul, Kana, and supplementary-plane Emoji occupy ~2 columns
  if (code > 0x2e7f) {
    return 2;
  }
  return 1;
}

function findGraphemeAndLineSafeCut(
  content: string,
  maxChars: number,
  maxLines = LIST_POST_CONTENT_MAX_LINES,
  lineUnits = LIST_POST_CONTENT_LINE_UNITS,
): number {
  const segmenter = getGraphemeSegmenter();
  // Bound the input slice so Intl.Segmenter never inspects arbitrarily long tails
  const boundedContent =
    content.length > maxChars + 64 ? content.slice(0, maxChars + 64) : content;
  let lastSafeEnd = 0;
  let lines = 0;
  let col = 0;

  if (segmenter) {
    for (const seg of segmenter.segment(boundedContent)) {
      const segEnd = seg.index + seg.segment.length;
      if (segEnd > maxChars) {
        break;
      }
      if (seg.segment === '\n' || seg.segment === '\r\n') {
        lines += 1;
        col = 0;
        if (lines >= maxLines) {
          break;
        }
        lastSafeEnd = segEnd;
        continue;
      }
      const w = getSegmentVisualUnits(seg.segment);
      if (col + w > lineUnits) {
        lines += 1;
        col = w;
        if (lines >= maxLines) {
          break;
        }
      } else {
        col += w;
      }
      lastSafeEnd = segEnd;
    }
    return lastSafeEnd;
  }

  let i = 0;
  while (i < content.length && i < maxChars) {
    const code = content.charCodeAt(i);
    const step =
      code >= 0xd800 && code <= 0xdbff && i + 1 < content.length ? 2 : 1;
    if (i + step > maxChars) break;
    if (code === 10) {
      lines += 1;
      col = 0;
      if (lines >= maxLines) break;
      i += step;
      lastSafeEnd = i;
      continue;
    }
    const w = step === 2 || code > 0x2e7f ? 2 : 1;
    if (col + w > lineUnits) {
      lines += 1;
      col = w;
      if (lines >= maxLines) break;
    } else {
      col += w;
    }
    i += step;
    lastSafeEnd = i;
  }
  return lastSafeEnd;
}

/**
 * Safely truncate post content for list views without splitting UTF-16 surrogate
 * pairs, grapheme clusters (Emoji ZWJ sequences), #hashtags, @mentions, or URLs.
 * Caps both total character length and estimated visual lines (above line-clamp-5).
 */
export function truncatePostContentForList(
  content: string,
  maxChars = LIST_POST_CONTENT_MAX_CHARS,
  options?: { preTruncated?: boolean },
): { content: string; truncated: boolean } {
  const preTruncated = Boolean(options?.preTruncated);
  if (!content || maxChars <= 0) {
    return { content, truncated: preTruncated };
  }

  let cut = findGraphemeAndLineSafeCut(content, maxChars);
  if (cut >= content.length) {
    return { content, truncated: preTruncated };
  }

  const adjustForSpan = (start: number, end: number) => {
    if (start < cut && cut < end) {
      if (start > 0) {
        cut = start;
      } else {
        // Token starts at index 0: keep the whole token instead of returning empty text
        cut = end;
      }
    }
  };

  const scanWindowLimit = cut + LIST_POST_TOKEN_LOOKAHEAD;
  const scanWindow =
    content.length > scanWindowLimit
      ? content.slice(0, scanWindowLimit)
      : content;

  for (const match of scanWindow.matchAll(URL_PATTERN)) {
    const start = match.index ?? 0;
    if (start >= cut) break;
    const cleaned = stripTrailingPunctuation(match[0]);
    if (!normalizeExternalUrl(cleaned)) continue;
    adjustForSpan(start, start + cleaned.length);
  }

  for (const match of scanWindow.matchAll(HASHTAG_PATTERN)) {
    const start = match.index ?? 0;
    if (start >= cut) break;
    adjustForSpan(start, start + match[0].length);
  }

  for (const match of scanWindow.matchAll(MENTION_PATTERN)) {
    const start = match.index ?? 0;
    if (start >= cut) break;
    adjustForSpan(start, start + match[0].length);
  }

  if (cut >= content.length) {
    return { content, truncated: preTruncated };
  }

  const sliced = content.slice(0, cut);
  const trimmed = sliced.trimEnd();
  const result = trimmed.length > 0 ? trimmed : sliced;

  if (result.length >= content.length) {
    return { content, truncated: preTruncated };
  }

  return { content: result, truncated: true };
}

export interface BuildPostSelectQueryOptions {
  fromClause?: string;
  postAlias?: string;
  includeViewerState: boolean;
  fixedBookmarkedByMe?: boolean;
  contentMode?: PostSerializationMode;
  extraSelectSql?: string;
  extraJoinSql?: string;
  whereClause?: string;
  orderByClause?: string;
  limitClause?: string;
}

export function parseTagsJson(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === 'string')
      : [];
  } catch {
    return [];
  }
}

export function parsePostImages(
  imagesJson: string | null | undefined,
  fallbackImageUrl: string | null | undefined,
): PostImageItem[] {
  const out: PostImageItem[] = [];
  if (typeof imagesJson === 'string' && imagesJson.trim()) {
    try {
      const parsed = JSON.parse(imagesJson) as unknown;
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (out.length >= MAX_POST_IMAGES) break;
          if (!item || typeof item !== 'object' || Array.isArray(item)) {
            continue;
          }
          const rec = item as { url?: unknown; alt?: unknown; focus?: unknown };
          const url = typeof rec.url === 'string' ? rec.url.trim() : '';
          if (!url) continue;
          const alt = typeof rec.alt === 'string' ? rec.alt.trim() : '';
          const focus = normalizeImageFocus(rec.focus);
          out.push(focus ? { url, alt, focus } : { url, alt });
        }
      }
    } catch {
      // Ignore malformed JSON and fall back to image_url
    }
  }

  if (out.length > 0) {
    return out;
  }

  const fallback =
    typeof fallbackImageUrl === 'string' ? fallbackImageUrl.trim() : '';
  if (fallback) {
    return [{ url: fallback, alt: '' }];
  }
  return [];
}

function truncateQuotedContentSafely(
  content: string,
  maxChars = LIST_QUOTED_POST_CONTENT_MAX_CHARS,
): string {
  if (!content || content.length <= maxChars) {
    return content;
  }
  let cut = maxChars;
  const code = content.charCodeAt(cut - 1);
  if (code >= 0xd800 && code <= 0xdbff) {
    cut -= 1;
  }
  return content.slice(0, cut);
}

export function serializeQuotedPost(
  row: QuotedPostRow,
  options?: { mode?: PostSerializationMode; filteredBy?: PostFilterMatch[] },
): QuotedPostSummary {
  const isOfficial = Boolean(row.author_is_official);
  const images = parsePostImages(row.images_json, row.image_url);
  const imageUrl = row.image_url || images[0]?.url || '';
  const author = {
    id: row.author_id,
    nickname: row.author_nickname,
    avatarSeed: row.author_avatar_seed,
    avatarUrl: row.author_avatar_url ?? '',
    isOfficial,
    ...(isOfficial
      ? { officialBadge: row.author_official_badge || '官方' }
      : {}),
    ...(row.author_is_bot ? { isBot: true } : {}),
  };

  const selfLabels = parsePostSelfLabelsJson(row.self_labels_json);

  if (options?.mode === 'list') {
    return {
      id: row.id,
      unavailable: false,
      content: truncateQuotedContentSafely(row.content),
      imageUrl,
      images,
      contentWarning: row.content_warning ?? '',
      ...(selfLabels.length > 0 ? { selfLabels } : {}),
      isSensitive: Boolean(row.is_sensitive),
      ...(options?.filteredBy && options.filteredBy.length > 0
        ? { filteredBy: options.filteredBy }
        : {}),
      author,
      createdAt: row.created_at,
    };
  }

  return {
    id: row.id,
    unavailable: false,
    content: row.content,
    imageUrl,
    images,
    tags: parseTagsJson(row.tags_json ?? '[]'),
    contentWarning: row.content_warning ?? '',
    selfLabels,
    isSensitive: Boolean(row.is_sensitive),
    ...(options?.filteredBy && options.filteredBy.length > 0
      ? { filteredBy: options.filteredBy }
      : {}),
    visibility: normalizePostVisibility(row.visibility),
    author,
    createdAt: row.created_at,
    editedAt: row.edited_at ?? null,
  };
}

export function buildUnavailableQuotedPost(
  postId: string,
  options?: {
    detached?: boolean;
    canRestore?: boolean;
    mode?: PostSerializationMode;
  },
): QuotedPostSummary {
  if (options?.mode === 'list') {
    return {
      id: postId,
      unavailable: true,
      ...(options?.detached ? { detached: true } : {}),
      ...(options?.detached && options?.canRestore ? { canRestore: true } : {}),
      content: '',
      imageUrl: '',
      images: [],
      contentWarning: '',
      isSensitive: false,
      author: null,
      createdAt: null,
    };
  }
  return {
    id: postId,
    unavailable: true,
    ...(options?.detached ? { detached: true } : {}),
    ...(options?.detached && options?.canRestore ? { canRestore: true } : {}),
    content: '',
    imageUrl: '',
    images: [],
    tags: [],
    contentWarning: '',
    isSensitive: false,
    visibility: 'public',
    author: null,
    createdAt: null,
    editedAt: null,
  };
}

export function serializePost(
  row: PostRow,
  mentions?: ResolvedMention[],
  feedbackTicket?: FeedbackTicketSummary | null,
  quotedPost?: QuotedPostSummary | null,
  repostedByMeOverride?: boolean,
  poll?: PollSummary | null,
  replyPermission?: { canReply: boolean; replyDisabledReason: string | null },
  quotePermission?: { canQuote: boolean; quoteDisabledReason: string | null },
  options?: {
    mode?: 'full';
    maxContentChars?: number;
    filteredBy?: PostFilterMatch[];
    viewerId?: string | null;
    replyRuleListsMap?: ReadonlyMap<string, ReplyRuleListRecord> | null;
  },
): SerializedPost;
export function serializePost(
  row: PostRow,
  mentions: ResolvedMention[] | undefined,
  feedbackTicket: FeedbackTicketSummary | null | undefined,
  quotedPost: QuotedPostSummary | null | undefined,
  repostedByMeOverride: boolean | undefined,
  poll: PollSummary | null | undefined,
  replyPermission:
    | { canReply: boolean; replyDisabledReason: string | null }
    | undefined,
  quotePermission:
    | { canQuote: boolean; quoteDisabledReason: string | null }
    | undefined,
  options: {
    mode: 'list';
    maxContentChars?: number;
    filteredBy?: PostFilterMatch[];
    viewerId?: string | null;
    replyRuleListsMap?: ReadonlyMap<string, ReplyRuleListRecord> | null;
  },
): LeanSerializedPost;
export function serializePost(
  row: PostRow,
  mentions: ResolvedMention[] = [],
  feedbackTicket: FeedbackTicketSummary | null = null,
  quotedPost: QuotedPostSummary | null = null,
  repostedByMeOverride?: boolean,
  poll: PollSummary | null = null,
  replyPermission?: { canReply: boolean; replyDisabledReason: string | null },
  quotePermission?: { canQuote: boolean; quoteDisabledReason: string | null },
  options?: SerializePostOptions,
): SerializedPost | LeanSerializedPost {
  const isOfficial = Boolean(row.author_is_official);
  const repostedBy: RepostedByMeta | undefined =
    row.reposted_by_id && row.reposted_by_nickname
      ? {
          userId: row.reposted_by_id,
          nickname: row.reposted_by_nickname,
          avatarSeed: row.reposted_by_avatar_seed ?? '',
          avatarUrl: row.reposted_by_avatar_url ?? '',
          repostedAt: row.reposted_at ?? row.created_at,
        }
      : undefined;

  const images = parsePostImages(row.images_json, row.image_url);
  const imageUrl = row.image_url || images[0]?.url || '';
  const tags = parseTagsJson(row.tags_json);
  const contentWarning = row.content_warning ?? '';
  const selfLabels = parsePostSelfLabelsJson(row.self_labels_json);
  const isSensitive = Boolean(row.is_sensitive);
  const hideLinkPreview = Boolean(row.hide_link_preview);
  const repostsCount = Number(row.reposts_count ?? 0);
  const quotesCount = Number(row.quotes_count ?? 0);
  const repostedByMe =
    repostedByMeOverride !== undefined
      ? repostedByMeOverride
      : Boolean(row.reposted_by_me);
  const isThreadMuted = Boolean(row.is_thread_muted);
  const isHiddenByMe = Boolean(row.is_hidden_by_me);
  const isPinned = Boolean(row.is_pinned);
  const pinOrder =
    isPinned && row.pin_order !== undefined && row.pin_order !== null
      ? Number(row.pin_order)
      : null;
  const replyPolicy = normalizeReplyPolicy(row.reply_policy);
  const parsedReplyRules = parseReplyRulesJson(row.reply_rules_json);
  const hydratedReplyRules =
    parsedReplyRules !== null
      ? hydrateReplyRulesForViewer(parsedReplyRules, {
          postAuthorId: row.author_id,
          viewerId: options?.viewerId ?? null,
          listsById: options?.replyRuleListsMap,
        })
      : null;
  const quotePolicy = normalizeQuotePolicy(row.quote_policy);
  const visibility = normalizePostVisibility(row.visibility);
  const language = normalizeLanguageCode(row.language);
  const threadRootId = row.thread_root_id ?? null;
  const parentPostId = row.parent_post_id ?? null;
  const threadPosition = Number(row.thread_position ?? 0);
  const threadCount = Number(row.thread_count ?? 1);
  const authorAvatarUrl = row.author_avatar_url ?? '';
  const updatedAt = row.updated_at || row.created_at;
  const editedAt = row.edited_at ?? null;

  if (options?.mode === 'list') {
    const maxContentChars =
      options.maxContentChars ?? LIST_POST_CONTENT_MAX_CHARS;
    const preTruncated = Boolean(row.content_pre_truncated);
    const previewWindowLimit = Math.max(
      LIST_POST_CONTENT_SQL_PREFIX_CHARS,
      maxContentChars + LIST_POST_TOKEN_LOOKAHEAD,
    );
    const previewWindowClipped =
      preTruncated || row.content.length > previewWindowLimit;
    const previewWindow =
      row.content.length > previewWindowLimit
        ? row.content.slice(0, previewWindowLimit)
        : row.content;
    const candidatePreviewUrl =
      !hideLinkPreview && images.length === 0
        ? getPrimaryPreviewUrl(previewWindow)
        : null;
    const primaryPreviewUrl =
      candidatePreviewUrl &&
      previewWindowClipped &&
      previewWindow.endsWith(candidatePreviewUrl)
        ? null
        : candidatePreviewUrl;
    const { content, truncated } = truncatePostContentForList(
      row.content,
      maxContentChars,
      { preTruncated },
    );

    const leanAuthor: LeanSerializedPost['author'] = {
      id: row.author_id,
      nickname: row.author_nickname,
      avatarSeed: row.author_avatar_seed,
      ...(authorAvatarUrl ? { avatarUrl: authorAvatarUrl } : {}),
      ...(isOfficial
        ? {
            isOfficial: true,
            officialBadge: row.author_official_badge || '官方',
          }
        : {}),
      ...(row.author_is_bot ? { isBot: true } : {}),
      ...(row.author_noindex ? { noindex: true } : {}),
    };

    return {
      id: row.id,
      content,
      ...(truncated ? { contentTruncated: true } : {}),
      ...(primaryPreviewUrl ? { primaryPreviewUrl } : {}),
      ...(images.length > 0 ? { images } : imageUrl ? { imageUrl } : {}),
      tags,
      ...(contentWarning ? { contentWarning } : {}),
      ...(selfLabels.length > 0 ? { selfLabels } : {}),
      ...(isSensitive ? { isSensitive: true } : {}),
      ...(hideLinkPreview ? { hideLinkPreview: true } : {}),
      ...(options.filteredBy && options.filteredBy.length > 0
        ? { filteredBy: options.filteredBy }
        : {}),
      ...(mentions.length > 0 ? { mentions } : {}),
      ...(feedbackTicket ? { feedbackTicket } : {}),
      ...(poll ? { poll } : {}),
      likesCount: Number(row.likes_count),
      commentsCount: Number(row.comments_count),
      viewsCount: Number(row.views_count ?? 0),
      bookmarksCount: Number(row.bookmarks_count ?? 0),
      sharesCount: Number(row.shares_count ?? 0),
      ...(repostsCount > 0 ? { repostsCount } : {}),
      ...(quotesCount > 0 ? { quotesCount } : {}),
      likedByMe: Boolean(row.liked_by_me),
      bookmarkedByMe: Boolean(row.bookmarked_by_me),
      ...(repostedByMe ? { repostedByMe: true } : {}),
      ...(isThreadMuted ? { isThreadMuted: true } : {}),
      ...(isHiddenByMe ? { isHiddenByMe: true } : {}),
      ...(isPinned ? { isPinned: true } : {}),
      ...(isPinned && pinOrder !== null ? { pinOrder } : {}),
      ...(quotedPost ? { quotedPost } : {}),
      ...(repostedBy ? { repostedBy } : {}),
      ...(row.matched_topic_tag
        ? { matchedTopicTag: row.matched_topic_tag }
        : {}),
      ...(replyPolicy !== 'everyone' ? { replyPolicy } : {}),
      ...(hydratedReplyRules !== null
        ? { replyRules: hydratedReplyRules }
        : {}),
      ...(quotePolicy !== 'everyone' ? { quotePolicy } : {}),
      ...(visibility !== 'public' ? { visibility } : {}),
      ...(language ? { language } : {}),
      ...(replyPermission &&
      (!replyPermission.canReply || replyPermission.replyDisabledReason)
        ? {
            canReply: replyPermission.canReply,
            ...(replyPermission.replyDisabledReason
              ? { replyDisabledReason: replyPermission.replyDisabledReason }
              : {}),
          }
        : {}),
      ...(quotePermission &&
      (!quotePermission.canQuote || quotePermission.quoteDisabledReason)
        ? {
            canQuote: quotePermission.canQuote,
            ...(quotePermission.quoteDisabledReason
              ? { quoteDisabledReason: quotePermission.quoteDisabledReason }
              : {}),
          }
        : {}),
      ...(threadRootId ? { threadRootId } : {}),
      ...(parentPostId ? { parentPostId } : {}),
      ...(threadPosition > 0 ? { threadPosition } : {}),
      ...(threadCount > 1 ? { threadCount } : {}),
      author: leanAuthor,
      createdAt: row.created_at,
      ...(updatedAt !== row.created_at ? { updatedAt } : {}),
      ...(editedAt ? { editedAt } : {}),
    };
  }

  return {
    id: row.id,
    content: row.content,
    imageUrl,
    images,
    tags,
    contentWarning,
    selfLabels,
    isSensitive,
    ...(hideLinkPreview ? { hideLinkPreview: true } : {}),
    ...(options?.filteredBy && options.filteredBy.length > 0
      ? { filteredBy: options.filteredBy }
      : {}),
    mentions,
    feedbackTicket,
    ...(poll ? { poll } : {}),
    likesCount: Number(row.likes_count),
    commentsCount: Number(row.comments_count),
    viewsCount: Number(row.views_count ?? 0),
    bookmarksCount: Number(row.bookmarks_count ?? 0),
    sharesCount: Number(row.shares_count ?? 0),
    repostsCount,
    quotesCount,
    likedByMe: Boolean(row.liked_by_me),
    bookmarkedByMe: Boolean(row.bookmarked_by_me),
    repostedByMe,
    isThreadMuted,
    ...(isHiddenByMe ? { isHiddenByMe: true } : {}),
    isPinned,
    ...(isPinned && pinOrder !== null ? { pinOrder } : {}),
    quotedPost,
    ...(repostedBy ? { repostedBy } : {}),
    ...(row.matched_topic_tag
      ? { matchedTopicTag: row.matched_topic_tag }
      : {}),
    replyPolicy,
    ...(hydratedReplyRules !== null ? { replyRules: hydratedReplyRules } : {}),
    quotePolicy,
    visibility,
    language,
    ...(replyPermission
      ? {
          canReply: replyPermission.canReply,
          replyDisabledReason: replyPermission.replyDisabledReason,
        }
      : {}),
    ...(quotePermission
      ? {
          canQuote: quotePermission.canQuote,
          quoteDisabledReason: quotePermission.quoteDisabledReason,
        }
      : {}),
    threadRootId,
    parentPostId,
    threadPosition,
    threadCount,
    author: {
      id: row.author_id,
      nickname: row.author_nickname,
      avatarSeed: row.author_avatar_seed,
      avatarUrl: authorAvatarUrl,
      isOfficial,
      ...(isOfficial
        ? { officialBadge: row.author_official_badge || '官方' }
        : {}),
      ...(row.author_is_bot !== undefined
        ? { isBot: Boolean(row.author_is_bot) }
        : {}),
      ...(row.author_noindex !== undefined
        ? { noindex: Boolean(row.author_noindex) }
        : {}),
    },
    createdAt: row.created_at,
    updatedAt,
    editedAt,
  };
}

function normalizeClause(
  clause: string | undefined,
  keyword: string,
): string | null {
  const trimmed = clause?.trim();
  if (!trimmed) return null;
  const pattern = new RegExp(`^${keyword}\\b`, 'i');
  return pattern.test(trimmed) ? trimmed : `${keyword} ${trimmed}`;
}

export function buildPostSelectQuery(
  options: BuildPostSelectQueryOptions,
): string {
  const alias = options.postAlias?.trim() || 'p';
  const fromSql =
    normalizeClause(options.fromClause, 'FROM') ?? `FROM posts ${alias}`;
  const whereSql = normalizeClause(options.whereClause, 'WHERE');
  const orderBySql = normalizeClause(options.orderByClause, 'ORDER BY');
  const limitSql = options.limitClause?.trim() || null;
  const extraSelect = options.extraSelectSql?.trim() || null;
  const extraJoin = options.extraJoinSql?.trim() || null;

  const likedByMeExpr = options.includeViewerState
    ? 'CASE WHEN pl_me.user_id IS NOT NULL THEN 1 ELSE 0 END AS liked_by_me'
    : '0 AS liked_by_me';

  const bookmarkedByMeExpr = options.fixedBookmarkedByMe
    ? '1 AS bookmarked_by_me'
    : options.includeViewerState
      ? 'CASE WHEN pb_me.user_id IS NOT NULL THEN 1 ELSE 0 END AS bookmarked_by_me'
      : '0 AS bookmarked_by_me';

  const repostedByMeExpr = options.includeViewerState
    ? 'CASE WHEN pr_me.user_id IS NOT NULL THEN 1 ELSE 0 END AS reposted_by_me'
    : '0 AS reposted_by_me';

  const isThreadMutedExpr = options.includeViewerState
    ? 'CASE WHEN umt_me.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_thread_muted'
    : '0 AS is_thread_muted';

  const enrichmentFlagsExpr = [
    `EXISTS (SELECT 1 FROM post_mentions pm_ex WHERE pm_ex.post_id = ${alias}.id) AS has_mentions,`,
    `EXISTS (SELECT 1 FROM feedback_tickets ft_ex WHERE ft_ex.post_id = ${alias}.id) AS has_feedback_ticket,`,
    `EXISTS (SELECT 1 FROM post_polls pp_ex WHERE pp_ex.post_id = ${alias}.id) AS has_poll`,
  ].join('\n       ');

  const selectTail = extraSelect
    ? `${bookmarkedByMeExpr},\n       ${repostedByMeExpr},\n       ${isThreadMutedExpr},\n       ${enrichmentFlagsExpr},\n       ${extraSelect}`
    : `${bookmarkedByMeExpr},\n       ${repostedByMeExpr},\n       ${isThreadMutedExpr},\n       ${enrichmentFlagsExpr}`;

  const contentSelectExpr =
    options.contentMode === 'list'
      ? `SUBSTR(${alias}.content, 1, ${LIST_POST_CONTENT_SQL_PREFIX_CHARS}) AS content, CASE WHEN LENGTH(${alias}.content) > ${LIST_POST_CONTENT_SQL_PREFIX_CHARS} THEN 1 ELSE 0 END AS content_pre_truncated`
      : `${alias}.content`;

  const lines = [
    `SELECT ${alias}.id, ${alias}.author_id, ${contentSelectExpr}, ${alias}.image_url, ${alias}.images_json, ${alias}.tags_json, ${alias}.content_warning, ${alias}.self_labels_json, ${alias}.is_sensitive, ${alias}.hide_link_preview, ${alias}.quoted_post_id, ${alias}.reply_policy, ${alias}.reply_rules_json, ${alias}.quote_policy, ${alias}.visibility, ${alias}.language, ${alias}.thread_root_id, ${alias}.parent_post_id, ${alias}.thread_position,`,
    `       CASE WHEN ${alias}.thread_root_id IS NOT NULL THEN (SELECT COUNT(*) FROM posts pt_cnt WHERE pt_cnt.thread_root_id = ${alias}.thread_root_id) ELSE 1 END AS thread_count,`,
    `       ${alias}.likes_count, ${alias}.comments_count, ${alias}.created_at, ${alias}.updated_at, ${alias}.edited_at,`,
    '       COALESCE(pm.views_count, 0) AS views_count,',
    '       COALESCE(pm.bookmarks_count, 0) AS bookmarks_count,',
    '       COALESCE(pm.shares_count, 0) AS shares_count,',
    '       COALESCE(pm.reposts_count, 0) AS reposts_count,',
    '       COALESCE(pm.quotes_count, 0) AS quotes_count,',
    '       u.nickname AS author_nickname, u.avatar_seed AS author_avatar_seed,',
    '       u.noindex AS author_noindex,',
    '       COALESCE(u.hide_from_logged_out, 0) AS author_hide_from_logged_out,',
    "       COALESCE(up.avatar_url, '') AS author_avatar_url,",
    '       CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS author_is_official,',
    "       COALESCE(oa.badge_label, '') AS author_official_badge,",
    '       COALESCE(u.is_bot, 0) AS author_is_bot,',
    `       ${likedByMeExpr},`,
    `       ${selectTail}`,
    fromSql,
    `JOIN users u ON u.id = ${alias}.author_id`,
    'LEFT JOIN user_profiles up ON up.user_id = u.id',
    'LEFT JOIN official_accounts oa ON oa.user_id = u.id',
    `LEFT JOIN post_metrics pm ON pm.post_id = ${alias}.id`,
  ];

  if (options.includeViewerState) {
    lines.push(
      `LEFT JOIN post_likes pl_me ON pl_me.post_id = ${alias}.id AND pl_me.user_id = ?`,
    );
    if (!options.fixedBookmarkedByMe) {
      lines.push(
        `LEFT JOIN post_bookmarks pb_me ON pb_me.post_id = ${alias}.id AND pb_me.user_id = ?`,
      );
    }
    lines.push(
      `LEFT JOIN post_reposts pr_me ON pr_me.post_id = ${alias}.id AND pr_me.user_id = ?`,
    );
    lines.push(
      `LEFT JOIN user_muted_threads umt_me ON umt_me.user_id = ? AND umt_me.root_post_id = COALESCE(${alias}.thread_root_id, ${alias}.id)`,
    );
  }

  if (extraJoin) {
    lines.push(extraJoin);
  }

  if (whereSql) {
    lines.push(whereSql);
  }
  if (orderBySql) {
    lines.push(orderBySql);
  }
  if (limitSql) {
    lines.push(limitSql);
  }

  return lines.join('\n');
}

export interface BuildQuotedPostsStatementsOptions {
  viewerId?: string | null;
  nowIso?: string;
  includeMutedWordsFilter?: boolean;
  mutedWordsContext?: MutedWordContext;
  moderationListGate?: ModerationListSafetyGate;
  mode?: PostSerializationMode;
}

export function buildQuotedPostsStatementsForIds(
  db: D1Database,
  quotedPostIds: string[],
  options?: BuildQuotedPostsStatementsOptions,
): D1PreparedStatement[] {
  const uniqueIds = Array.from(
    new Set(quotedPostIds.filter((id) => typeof id === 'string' && id.trim())),
  );
  if (uniqueIds.length === 0) return [];

  const viewerId =
    typeof options?.viewerId === 'string' && options.viewerId.trim()
      ? options.viewerId.trim()
      : null;
  const nowIso = options?.nowIso ?? new Date().toISOString();
  const extraClauses: string[] = [];
  const extraParams: string[] = [];

  if (viewerId) {
    const authorSafety = buildAuthorVisibilityFilter(
      'p.author_id',
      viewerId,
      nowIso,
      options?.moderationListGate,
    );
    extraClauses.push(...authorSafety.clauses);
    extraParams.push(...authorSafety.params);

    if (options?.includeMutedWordsFilter !== false) {
      const mutedWords = buildPostMutedWordsFilter(
        'p',
        viewerId,
        nowIso,
        options?.mutedWordsContext,
      );
      extraClauses.push(...mutedWords.clauses);
      extraParams.push(...mutedWords.params);
    }
  }

  const extraWhereSql =
    extraClauses.length > 0
      ? `\n             AND ${extraClauses.join('\n             AND ')}`
      : '';

  const isListMode = options?.mode === 'list';
  const quotedSelectColumns = isListMode
    ? `p.id, p.author_id, SUBSTR(p.content, 1, ${LIST_QUOTED_POST_CONTENT_MAX_CHARS}) AS content, p.image_url, p.images_json, p.content_warning, p.self_labels_json, p.is_sensitive, p.visibility, p.created_at,`
    : 'p.id, p.author_id, p.content, p.image_url, p.images_json, p.tags_json, p.content_warning, p.self_labels_json, p.is_sensitive, p.quote_policy, p.visibility, p.created_at, p.edited_at,';

  const statements: D1PreparedStatement[] = [];
  for (let i = 0; i < uniqueIds.length; i += QUERY_CHUNK_SIZE) {
    const chunk = uniqueIds.slice(i, i + QUERY_CHUNK_SIZE);
    const placeholders = chunk.map(() => '?').join(', ');
    statements.push(
      db
        .prepare(
          `SELECT ${quotedSelectColumns}
                  u.nickname AS author_nickname, u.avatar_seed AS author_avatar_seed,
                  COALESCE(up.avatar_url, '') AS author_avatar_url,
                  CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS author_is_official,
                  COALESCE(oa.badge_label, '') AS author_official_badge,
                  COALESCE(u.is_bot, 0) AS author_is_bot,
                  COALESCE(u.hide_from_logged_out, 0) AS author_hide_from_logged_out
           FROM posts p
           JOIN users u ON u.id = p.author_id
           LEFT JOIN user_profiles up ON up.user_id = u.id
           LEFT JOIN official_accounts oa ON oa.user_id = u.id
           WHERE p.id IN (${placeholders})${extraWhereSql}`,
        )
        .bind(...chunk, ...extraParams),
    );
  }
  return statements;
}

export async function fetchPostEnrichments(
  db: D1Database,
  postIds: string[],
  options?: {
    quotedPostIds?: string[];
    quotingPostIds?: string[];
    quotePermissionPosts?: Array<{
      id: string;
      author_id: string;
      quote_policy?: string | null;
    }>;
    mentionPostIds?: string[];
    ticketPostIds?: string[];
    pollPostIds?: string[];
    replyRuleListIds?: string[];
    viewerId?: string | null;
    nowIso?: string;
    viewerHasActiveMutedWords?: boolean;
    viewerHasActiveHideMutedWords?: boolean;
    viewerHasActiveWarnMutedWords?: boolean;
    mutedWordsContext?: MutedWordContext;
    warnMatchPosts?: Array<{
      id: string;
      author_id: string;
      content?: string;
    }>;
    moderationListGate?: ModerationListSafetyGate;
    mode?: PostSerializationMode;
    skipQuotedPostHydration?: boolean;
  },
): Promise<{
  mentionsMap: Map<string, ResolvedMention[]>;
  ticketsMap: Map<string, FeedbackTicketSummary>;
  quotedPostsMap: Map<string, QuotedPostSummary>;
  quotedPostAuthorsMap: Map<string, string>;
  detachedQuoteKeys: Set<string>;
  quotePermissionsMap: Map<
    string,
    { canQuote: boolean; quoteDisabledReason: string | null }
  >;
  pollsMap: Map<string, PollSummary>;
  filteredByMap: Map<string, PostFilterMatch[]>;
  replyRuleListsMap?: Map<string, ReplyRuleListRecord>;
}> {
  const quotePermissionPosts = options?.quotePermissionPosts ?? [];
  const buildQuotePermissionsMap = (
    blockedAuthorIds: Set<string>,
    followedAuthorIds: Set<string>,
  ) => {
    const map = new Map<
      string,
      { canQuote: boolean; quoteDisabledReason: string | null }
    >();
    const viewerId = options?.viewerId ?? null;
    for (const post of quotePermissionPosts) {
      const perm = evaluateQuotePermission({
        quotePolicy: normalizeQuotePolicy(post.quote_policy),
        isAuthor: Boolean(viewerId && post.author_id === viewerId),
        isBlocked: blockedAuthorIds.has(post.author_id),
        viewerFollowsAuthor: followedAuthorIds.has(post.author_id),
      });
      map.set(post.id, {
        canQuote: perm.canQuote,
        quoteDisabledReason: perm.reason,
      });
    }
    return map;
  };

  if (postIds.length === 0) {
    return {
      mentionsMap: new Map(),
      ticketsMap: new Map(),
      quotedPostsMap: new Map(),
      quotedPostAuthorsMap: new Map(),
      detachedQuoteKeys: new Set(),
      quotePermissionsMap: new Map(),
      pollsMap: new Map(),
      filteredByMap: new Map(),
      replyRuleListsMap: undefined,
    };
  }

  const mentionTargetIds = options?.mentionPostIds ?? postIds;
  const ticketTargetIds = options?.ticketPostIds ?? postIds;
  const pollTargetIds = options?.pollPostIds ?? postIds;

  const mentionStmts = buildMentionsStatementsForPostIds(db, mentionTargetIds);
  const ticketStmts = buildFeedbackTicketsStatementsForPostIds(
    db,
    ticketTargetIds,
  );
  const effectiveHideMutedWords =
    options?.viewerHasActiveHideMutedWords ??
    options?.viewerHasActiveMutedWords;
  const skipQuotedPostHydration = Boolean(options?.skipQuotedPostHydration);
  const effectiveQuotedPostIds = skipQuotedPostHydration
    ? []
    : (options?.quotedPostIds ?? []);
  const effectiveQuotingPostIds = skipQuotedPostHydration
    ? []
    : (options?.quotingPostIds ?? []);
  const quotedPostStmts = buildQuotedPostsStatementsForIds(
    db,
    effectiveQuotedPostIds,
    {
      viewerId: options?.viewerId,
      nowIso: options?.nowIso,
      includeMutedWordsFilter: effectiveHideMutedWords,
      mutedWordsContext: options?.mutedWordsContext,
      moderationListGate: options?.moderationListGate,
      mode: options?.mode,
    },
  );
  const detachedQuoteStmts = buildDetachedQuotesStatementsForQuotingPostIds(
    db,
    effectiveQuotingPostIds,
  );
  const { blockByViewerStmts, blockOfViewerStmts, followStmts } =
    buildBatchQuotePermissionStatements(
      db,
      quotePermissionPosts,
      options?.viewerId,
    );
  const { pollStmts, optionStmts, voteStmts } = buildPollsStatementsForPostIds(
    db,
    pollTargetIds,
    options?.viewerId,
  );
  const hasActiveWarnMutedWords =
    options?.viewerHasActiveWarnMutedWords ??
    options?.viewerHasActiveMutedWords ??
    false;
  const warnMutedWordsViewerId =
    options?.viewerId && hasActiveWarnMutedWords && options?.mutedWordsContext
      ? options.viewerId
      : null;
  const warnTargetPostIds = warnMutedWordsViewerId
    ? [
        ...(options?.warnMatchPosts
          ? options.warnMatchPosts
              .filter((p) => p.author_id !== warnMutedWordsViewerId)
              .map((p) => p.id)
          : postIds),
        ...effectiveQuotedPostIds,
      ]
    : [];
  const warnMatchStmts =
    warnMutedWordsViewerId && warnTargetPostIds.length > 0
      ? buildPostWarnMutedWordMatchesStatements(
          db,
          warnTargetPostIds,
          warnMutedWordsViewerId,
          {
            nowIso: options?.nowIso,
            context: options?.mutedWordsContext,
            chunkSize: QUERY_CHUNK_SIZE,
          },
        )
      : [];

  const replyRuleListStmts = buildReplyRuleListsStatements(
    db,
    options?.replyRuleListIds ?? [],
  );

  const allStmts = [
    ...mentionStmts,
    ...ticketStmts,
    ...quotedPostStmts,
    ...detachedQuoteStmts,
    ...blockByViewerStmts,
    ...blockOfViewerStmts,
    ...followStmts,
    ...pollStmts,
    ...optionStmts,
    ...voteStmts,
    ...warnMatchStmts,
    ...replyRuleListStmts,
  ];

  if (allStmts.length === 0) {
    return {
      mentionsMap: new Map(),
      ticketsMap: new Map(),
      quotedPostsMap: new Map(),
      quotedPostAuthorsMap: new Map(),
      detachedQuoteKeys: new Set(),
      quotePermissionsMap: buildQuotePermissionsMap(new Set(), new Set()),
      pollsMap: new Map(),
      filteredByMap: new Map(),
      replyRuleListsMap: undefined,
    };
  }

  const batchResults = await db.batch(allStmts);

  let cursor = 0;
  const mentionRows: PostMentionRow[] = [];
  for (let i = 0; i < mentionStmts.length; i += 1, cursor += 1) {
    const rows = batchResults[cursor]?.results as PostMentionRow[] | undefined;
    if (rows) mentionRows.push(...rows);
  }

  const ticketRows: FeedbackTicketRow[] = [];
  for (let i = 0; i < ticketStmts.length; i += 1, cursor += 1) {
    const rows = batchResults[cursor]?.results as
      | FeedbackTicketRow[]
      | undefined;
    if (rows) ticketRows.push(...rows);
  }

  const rawQuotedRows: QuotedPostRow[] = [];
  for (let i = 0; i < quotedPostStmts.length; i += 1, cursor += 1) {
    const rows = batchResults[cursor]?.results as QuotedPostRow[] | undefined;
    if (rows) {
      rawQuotedRows.push(...rows);
    }
  }

  const detachedQuoteKeys = new Set<string>();
  for (let i = 0; i < detachedQuoteStmts.length; i += 1, cursor += 1) {
    const rows = batchResults[cursor]?.results as
      | DetachedQuoteRow[]
      | undefined;
    if (rows) {
      for (const row of rows) {
        detachedQuoteKeys.add(
          makeDetachedQuoteKey(row.quoted_post_id, row.quoting_post_id),
        );
      }
    }
  }

  const blockedAuthorIds = new Set<string>();
  for (let i = 0; i < blockByViewerStmts.length; i += 1, cursor += 1) {
    const rows = batchResults[cursor]?.results as
      | Array<{ author_id: string }>
      | undefined;
    if (rows) {
      for (const row of rows) blockedAuthorIds.add(row.author_id);
    }
  }
  for (let i = 0; i < blockOfViewerStmts.length; i += 1, cursor += 1) {
    const rows = batchResults[cursor]?.results as
      | Array<{ author_id: string }>
      | undefined;
    if (rows) {
      for (const row of rows) blockedAuthorIds.add(row.author_id);
    }
  }

  const followedAuthorIds = new Set<string>();
  for (let i = 0; i < followStmts.length; i += 1, cursor += 1) {
    const rows = batchResults[cursor]?.results as
      | Array<{ author_id: string }>
      | undefined;
    if (rows) {
      for (const row of rows) followedAuthorIds.add(row.author_id);
    }
  }

  const followerQuotedRows = rawQuotedRows.filter(
    (qRow) => normalizePostVisibility(qRow.visibility) === 'followers',
  );
  const visibleFollowerQuotedIds =
    followerQuotedRows.length > 0
      ? await resolveVisibleFollowerPostIds(
          db,
          followerQuotedRows,
          options?.viewerId,
        )
      : new Set<string>();

  const quotedPostsMap = new Map<string, QuotedPostSummary>();
  const quotedPostAuthorsMap = new Map<string, string>();
  for (const qRow of rawQuotedRows) {
    quotedPostAuthorsMap.set(qRow.id, qRow.author_id);
    if (!options?.viewerId && qRow.author_hide_from_logged_out) {
      quotedPostsMap.set(qRow.id, {
        id: qRow.id,
        unavailable: true,
        requiresAuth: true,
        content: '',
        imageUrl: '',
        images: [],
        contentWarning: '',
        isSensitive: false,
        author: null,
        createdAt: null,
      });
      continue;
    }
    if (
      normalizePostVisibility(qRow.visibility) === 'followers' &&
      !visibleFollowerQuotedIds.has(qRow.id)
    ) {
      continue;
    }
    quotedPostsMap.set(
      qRow.id,
      serializeQuotedPost(qRow, { mode: options?.mode }),
    );
  }

  const pollRows: PostPollRow[] = [];
  for (let i = 0; i < pollStmts.length; i += 1, cursor += 1) {
    const rows = batchResults[cursor]?.results as PostPollRow[] | undefined;
    if (rows) pollRows.push(...rows);
  }

  const pollOptionRows: PostPollOptionRow[] = [];
  for (let i = 0; i < optionStmts.length; i += 1, cursor += 1) {
    const rows = batchResults[cursor]?.results as
      | PostPollOptionRow[]
      | undefined;
    if (rows) pollOptionRows.push(...rows);
  }

  const pollVoteRows: PostPollVoteRow[] = [];
  for (let i = 0; i < voteStmts.length; i += 1, cursor += 1) {
    const rows = batchResults[cursor]?.results as PostPollVoteRow[] | undefined;
    if (rows) pollVoteRows.push(...rows);
  }

  const warnContentByPostId = new Map<string, string>();
  if (options?.warnMatchPosts) {
    for (const p of options.warnMatchPosts) {
      if (typeof p.content === 'string') {
        warnContentByPostId.set(p.id, p.content);
      }
    }
  }
  if (options?.mode !== 'list') {
    for (const qRow of rawQuotedRows) {
      if (typeof qRow.content === 'string') {
        warnContentByPostId.set(qRow.id, qRow.content);
      }
    }
  }

  const warnLowerContentByPostId = new Map<string, string>();
  const warnMatchesByPostId = new Map<string, PostFilterMatch[]>();
  for (let i = 0; i < warnMatchStmts.length; i += 1, cursor += 1) {
    const rows = batchResults[cursor]?.results as
      | PostWarnMutedWordMatchRow[]
      | undefined;
    if (!rows) continue;
    for (const row of rows) {
      if (
        row.whole_word &&
        !row.tag_matched &&
        needsUnicodeWordBoundaryCheck(row.keyword)
      ) {
        const postContent = warnContentByPostId.get(row.post_id);
        if (postContent !== undefined) {
          let lowerPostContent = warnLowerContentByPostId.get(row.post_id);
          if (lowerPostContent === undefined) {
            lowerPostContent = postContent.toLowerCase();
            warnLowerContentByPostId.set(row.post_id, lowerPostContent);
          }
          if (!matchMutedWordLower(lowerPostContent, row.keyword, true)) {
            continue;
          }
        }
      }
      const list = warnMatchesByPostId.get(row.post_id);
      const match: PostFilterMatch = {
        ruleId: row.rule_id,
        keyword: row.keyword,
        action: row.action === 'warn' ? 'warn' : 'hide',
      };
      if (list) {
        list.push(match);
      } else {
        warnMatchesByPostId.set(row.post_id, [match]);
      }
    }
  }

  const filteredByMap = new Map<string, PostFilterMatch[]>();
  if (warnMatchesByPostId.size > 0) {
    const mainPostIdSet = new Set(postIds);
    for (const [matchedPostId, matches] of warnMatchesByPostId) {
      if (mainPostIdSet.has(matchedPostId)) {
        filteredByMap.set(matchedPostId, matches);
      }
    }
    for (const qRow of rawQuotedRows) {
      const serializedQuoted = quotedPostsMap.get(qRow.id);
      if (!serializedQuoted) continue;
      const matches = warnMatchesByPostId.get(qRow.id);
      if (matches && matches.length > 0) {
        quotedPostsMap.set(qRow.id, {
          ...serializedQuoted,
          filteredBy: matches,
        });
      }
    }
  }

  let replyRuleListsMap: Map<string, ReplyRuleListRecord> | undefined;
  if (replyRuleListStmts.length > 0) {
    replyRuleListsMap = new Map<string, ReplyRuleListRecord>();
    for (let i = 0; i < replyRuleListStmts.length; i += 1, cursor += 1) {
      const rows = batchResults[cursor]?.results as
        | ReplyRuleListRecord[]
        | undefined;
      if (rows) {
        for (const row of rows) {
          replyRuleListsMap.set(row.id, row);
        }
      }
    }
  }

  return {
    mentionsMap: mapMentionRows(mentionRows),
    ticketsMap: mapFeedbackTicketRows(ticketRows),
    quotedPostsMap,
    quotedPostAuthorsMap,
    detachedQuoteKeys,
    quotePermissionsMap: buildQuotePermissionsMap(
      blockedAuthorIds,
      followedAuthorIds,
    ),
    pollsMap: mapPollRows(pollRows, pollOptionRows, pollVoteRows),
    filteredByMap,
    replyRuleListsMap,
  };
}

export interface HydratePostsOptions extends SerializePostOptions {
  nowIso?: string;
  viewerHasActiveMutedWords?: boolean;
  viewerHasActiveHideMutedWords?: boolean;
  viewerHasActiveWarnMutedWords?: boolean;
  mutedWordsContext?: MutedWordContext;
  moderationListGate?: ModerationListSafetyGate;
  skipQuotedPostHydration?: boolean;
}

export async function hydratePosts(
  db: D1Database,
  rows: PostRow[],
  viewerId?: string | null,
  options?: Omit<HydratePostsOptions, 'mode'> & { mode?: 'full' },
): Promise<SerializedPost[]>;
export async function hydratePosts(
  db: D1Database,
  rows: PostRow[],
  viewerId: string | null | undefined,
  options: Omit<HydratePostsOptions, 'mode'> & { mode: 'list' },
): Promise<LeanSerializedPost[]>;
export async function hydratePosts(
  db: D1Database,
  rows: PostRow[],
  viewerId?: string | null,
  options?: HydratePostsOptions,
): Promise<Array<SerializedPost | LeanSerializedPost>> {
  if (rows.length === 0) {
    return [];
  }

  const skipQuotedPostHydration = Boolean(options?.skipQuotedPostHydration);
  const postIds = rows.map((row) => row.id);
  const quotedPostIds = skipQuotedPostHydration
    ? []
    : rows
        .map((row) => row.quoted_post_id)
        .filter((id): id is string => typeof id === 'string' && id.length > 0);
  const quotingPostIds = skipQuotedPostHydration
    ? []
    : rows
        .filter(
          (row) =>
            typeof row.quoted_post_id === 'string' &&
            row.quoted_post_id.length > 0,
        )
        .map((row) => row.id);
  const mentionPostIds = rows
    .filter(
      (row) => row.has_mentions === undefined || Boolean(row.has_mentions),
    )
    .map((row) => row.id);
  const ticketPostIds = rows
    .filter(
      (row) =>
        row.has_feedback_ticket === undefined ||
        Boolean(row.has_feedback_ticket),
    )
    .map((row) => row.id);
  const pollPostIds = rows
    .filter((row) => row.has_poll === undefined || Boolean(row.has_poll))
    .map((row) => row.id);

  const replyRuleListIds: string[] = [];
  for (const row of rows) {
    if (row.reply_rules_json) {
      const parsed = parseReplyRulesJson(row.reply_rules_json);
      const ids = extractReplyRuleListIds(parsed);
      for (const id of ids) {
        replyRuleListIds.push(id);
      }
    }
  }

  const hasNonSelfPostsForViewer = Boolean(
    viewerId && rows.some((row) => row.author_id !== viewerId),
  );
  const needsEnrichment =
    quotedPostIds.length > 0 ||
    mentionPostIds.length > 0 ||
    ticketPostIds.length > 0 ||
    pollPostIds.length > 0 ||
    replyRuleListIds.length > 0 ||
    hasNonSelfPostsForViewer;

  const {
    mentionsMap,
    ticketsMap,
    quotedPostsMap,
    quotedPostAuthorsMap,
    detachedQuoteKeys,
    quotePermissionsMap,
    pollsMap,
    filteredByMap,
    replyRuleListsMap,
  } = needsEnrichment
    ? await fetchPostEnrichments(db, postIds, {
        quotedPostIds,
        quotingPostIds,
        quotePermissionPosts: rows,
        mentionPostIds,
        ticketPostIds,
        pollPostIds,
        replyRuleListIds,
        viewerId,
        nowIso: options?.nowIso,
        viewerHasActiveMutedWords: options?.viewerHasActiveMutedWords,
        viewerHasActiveHideMutedWords: options?.viewerHasActiveHideMutedWords,
        viewerHasActiveWarnMutedWords: options?.viewerHasActiveWarnMutedWords,
        mutedWordsContext: options?.mutedWordsContext,
        warnMatchPosts: rows,
        moderationListGate: options?.moderationListGate,
        mode: options?.mode,
        skipQuotedPostHydration,
      })
    : {
        mentionsMap: new Map<string, ResolvedMention[]>(),
        ticketsMap: new Map<string, FeedbackTicketSummary>(),
        quotedPostsMap: new Map<string, QuotedPostSummary>(),
        quotedPostAuthorsMap: new Map<string, string>(),
        detachedQuoteKeys: new Set<string>(),
        quotePermissionsMap: new Map(
          rows.map((row) => {
            const perm = evaluateQuotePermission({
              quotePolicy: normalizeQuotePolicy(row.quote_policy),
              isAuthor: Boolean(viewerId && row.author_id === viewerId),
              isBlocked: false,
              viewerFollowsAuthor: false,
            });
            return [
              row.id,
              { canQuote: perm.canQuote, quoteDisabledReason: perm.reason },
            ] as const;
          }),
        ),
        pollsMap: new Map<string, PollSummary>(),
        filteredByMap: new Map<string, PostFilterMatch[]>(),
        replyRuleListsMap: undefined,
      };

  return rows.map((row) => {
    const quotedPost =
      skipQuotedPostHydration || !row.quoted_post_id
        ? null
        : detachedQuoteKeys.has(
              makeDetachedQuoteKey(row.quoted_post_id, row.id),
            )
          ? buildUnavailableQuotedPost(row.quoted_post_id, {
              detached: true,
              canRestore: Boolean(
                viewerId &&
                  quotedPostAuthorsMap.get(row.quoted_post_id) === viewerId,
              ),
              mode: options?.mode,
            })
          : (quotedPostsMap.get(row.quoted_post_id) ??
            buildUnavailableQuotedPost(row.quoted_post_id, {
              mode: options?.mode,
            }));
    const repostedByMe = Boolean(row.reposted_by_me);
    const filteredBy = filteredByMap.get(row.id);
    if (options?.mode === 'list') {
      const serialized = serializePost(
        row,
        mentionsMap.get(row.id) ?? [],
        ticketsMap.get(row.id) ?? null,
        quotedPost,
        repostedByMe,
        pollsMap.get(row.id) ?? null,
        undefined,
        quotePermissionsMap.get(row.id),
        {
          mode: 'list',
          maxContentChars: options.maxContentChars,
          filteredBy,
          viewerId,
          replyRuleListsMap,
        },
      );
      return skipQuotedPostHydration
        ? { ...serialized, quotedPost: null }
        : serialized;
    }
    return serializePost(
      row,
      mentionsMap.get(row.id) ?? [],
      ticketsMap.get(row.id) ?? null,
      quotedPost,
      repostedByMe,
      pollsMap.get(row.id) ?? null,
      undefined,
      quotePermissionsMap.get(row.id),
      {
        ...(filteredBy ? { filteredBy } : {}),
        viewerId,
        replyRuleListsMap,
      },
    );
  });
}
