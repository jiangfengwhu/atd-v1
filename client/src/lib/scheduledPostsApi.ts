import type { PostSelfLabel } from '@shared/display-preferences';
import type { PostLanguageCode } from '@shared/languages';
import { requestJson } from '@/lib/apiClient';
import type {
  CreatePollPayload,
  PostImageFocus,
  PostVisibility,
  QuotePolicy,
  ReplyPolicy,
  ReplyRule,
  ScheduledPostItem,
  ScheduledPostsListResponse,
} from '@/lib/apiTypes';

export const listScheduledPosts = (params?: {
  status?: 'all' | 'pending' | 'failed';
  limit?: number;
  offset?: number;
}) => {
  const sp = new URLSearchParams();
  if (params?.status) sp.set('status', params.status);
  if (params?.limit !== undefined) sp.set('limit', String(params.limit));
  if (params?.offset !== undefined) sp.set('offset', String(params.offset));
  const qs = sp.toString();
  return requestJson<ScheduledPostsListResponse>(
    `/api/scheduled-posts${qs ? `?${qs}` : ''}`,
  );
};

export const createScheduledPost = (payload: {
  scheduledAt: string;
  content: string;
  imageUrl?: string;
  images?: Array<{ url: string; alt?: string; focus?: PostImageFocus }>;
  tags?: string[];
  contentWarning?: string;
  selfLabels?: PostSelfLabel[];
  isSensitive?: boolean;
  quotedPostId?: string;
  replyPolicy?: ReplyPolicy;
  replyRules?: ReplyRule[] | null;
  quotePolicy?: QuotePolicy;
  visibility?: PostVisibility;
  language?: PostLanguageCode | null;
  poll?: CreatePollPayload;
}) =>
  requestJson<{ ok: true; scheduledPost: ScheduledPostItem }>(
    '/api/scheduled-posts',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );

export const updateScheduledPost = (
  id: string,
  payload: {
    scheduledAt?: string;
    content?: string;
    imageUrl?: string;
    images?: Array<{ url: string; alt?: string; focus?: PostImageFocus }>;
    tags?: string[];
    contentWarning?: string;
    selfLabels?: PostSelfLabel[];
    isSensitive?: boolean;
    quotedPostId?: string | null;
    replyPolicy?: ReplyPolicy;
    replyRules?: ReplyRule[] | null;
    quotePolicy?: QuotePolicy;
    visibility?: PostVisibility;
    language?: PostLanguageCode | null;
    poll?: CreatePollPayload | null;
  },
) =>
  requestJson<{ ok: true; scheduledPost: ScheduledPostItem }>(
    `/api/scheduled-posts/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  );

export const deleteScheduledPost = (id: string) =>
  requestJson<{ ok: true; id: string }>(
    `/api/scheduled-posts/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
    },
  );

export const publishScheduledPostNow = (id: string) =>
  requestJson<{ ok: true; postId: string }>(
    `/api/scheduled-posts/${encodeURIComponent(id)}/publish-now`,
    {
      method: 'POST',
    },
  );
