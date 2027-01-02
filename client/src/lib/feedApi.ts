import type { PostSelfLabel } from '@shared/display-preferences';
import type { PostLanguageCode } from '@shared/languages';
import { requestJson } from '@/lib/apiClient';
import type {
  BookmarkCollectionItem,
  CommentItem,
  CommentPagination,
  CommentReplyItem,
  CommentSortMode,
  CreatePollPayload,
  FeedbackTicketStatus,
  FeedbackTicketSummary,
  FollowedTopicItem,
  HomePinnedTabItem,
  HomePinnedTabsResponse,
  HomePinnedTabType,
  PaginatedInteractionResponse,
  PollSummary,
  PostCommentContextResponse,
  PostEditHistoryItem,
  PostImageFocus,
  PostImageItem,
  PostInteractionUserItem,
  PostItem,
  PostMentionItem,
  PostQuoteInteractionItem,
  PostTranslationResponse,
  PostVisibility,
  QuotedPostSummary,
  QuotePolicy,
  RecommendedUserItem,
  RelatedTopicItem,
  ReplyPolicy,
  ReplyRule,
  SavedSearchItem,
  SaveSearchPayload,
  ShareChannel,
  StarterPackFollowAllResponse,
  StarterPackItem,
  StarterPacksDirectoryResponse,
  TopicFollowResponse,
  TopicsDirectoryResponse,
  TrendingTopicItem,
  UserListItem,
  UserListMemberItem,
  UserListRepliesPolicy,
  UserListSubscriptionState,
  UserListVisibility,
  UserStarterPackItem,
  UserStarterPackMember,
} from '@/lib/apiTypes';

export const getDiscoverTopics = (limit = 6) =>
  requestJson<{ topics: TrendingTopicItem[] }>(
    `/api/discover/topics?limit=${limit}`,
  );

export const getTopicsDirectory = (page = 1, limit = 24) =>
  requestJson<TopicsDirectoryResponse>(
    `/api/discover/topics/directory?page=${page}&limit=${limit}`,
  );

export const getRelatedTopics = (tag: string, limit = 8) =>
  requestJson<{
    tag: string;
    topics: RelatedTopicItem[];
  }>(`/api/topics/${encodeURIComponent(tag)}/related?limit=${limit}`);

export const getFollowedTopics = (limit = 100, offset = 0) =>
  requestJson<{
    topics: FollowedTopicItem[];
    total: number;
    maxLimit: number;
  }>(`/api/topics/following?limit=${limit}&offset=${offset}`);

export const followTopic = (tag: string) =>
  requestJson<TopicFollowResponse>(
    `/api/topics/${encodeURIComponent(tag)}/follow`,
    { method: 'POST' },
  );

export const unfollowTopic = (tag: string) =>
  requestJson<TopicFollowResponse>(
    `/api/topics/${encodeURIComponent(tag)}/follow`,
    { method: 'DELETE' },
  );

export const getRecommendedUsers = (limit = 5) =>
  requestJson<{ users: RecommendedUserItem[] }>(
    `/api/discover/recommended-users?limit=${limit}`,
  );

export const getStarterPacks = (params?: {
  limit?: number;
  usersPerPack?: number;
}) => {
  const sp = new URLSearchParams();
  if (params?.limit !== undefined) sp.set('limit', String(params.limit));
  if (params?.usersPerPack !== undefined) {
    sp.set('usersPerPack', String(params.usersPerPack));
  }
  const qs = sp.toString();
  return requestJson<{ packs: StarterPackItem[] }>(
    `/api/discover/starter-packs${qs ? `?${qs}` : ''}`,
  );
};

export const getStarterPacksDirectory = (page = 1, limit = 24) => {
  const sp = new URLSearchParams();
  sp.set('page', String(page));
  sp.set('limit', String(limit));
  return requestJson<StarterPacksDirectoryResponse>(
    `/api/starter-packs/directory?${sp.toString()}`,
    { skipUnauthorizedEvent: true },
  );
};

export const listUserStarterPacks = (userId?: string) => {
  const qs = userId ? `?userId=${encodeURIComponent(userId)}` : '';
  return requestJson<{
    packs: UserStarterPackItem[];
    total: number;
    maxPacksPerUser: number;
  }>(`/api/starter-packs${qs}`, { skipUnauthorizedEvent: true });
};

export const getUserStarterPack = (packId: string) =>
  requestJson<{
    pack: UserStarterPackItem;
    members: UserStarterPackMember[];
  }>(`/api/starter-packs/${encodeURIComponent(packId)}`, {
    skipUnauthorizedEvent: true,
  });

export const createUserStarterPack = (data: {
  title: string;
  description?: string;
  memberUserIds?: string[];
}) =>
  requestJson<{
    pack: UserStarterPackItem;
    members: UserStarterPackMember[];
  }>('/api/starter-packs', {
    method: 'POST',
    body: JSON.stringify(data),
  });

export const updateUserStarterPack = (
  packId: string,
  data: {
    title?: string;
    description?: string;
    memberUserIds?: string[];
  },
) =>
  requestJson<{
    pack: UserStarterPackItem;
    members: UserStarterPackMember[];
  }>(`/api/starter-packs/${encodeURIComponent(packId)}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });

export const deleteUserStarterPack = (packId: string) =>
  requestJson<{ ok: true; id: string }>(
    `/api/starter-packs/${encodeURIComponent(packId)}`,
    { method: 'DELETE' },
  );

export const removeStarterPackMember = (packId: string, userId: string) =>
  requestJson<{
    ok: true;
    removed: boolean;
    membersCount: number;
  }>(
    `/api/starter-packs/${encodeURIComponent(packId)}/members/${encodeURIComponent(userId)}`,
    { method: 'DELETE' },
  );

export const followAllStarterPack = (packId: string) =>
  requestJson<StarterPackFollowAllResponse>(
    `/api/starter-packs/${encodeURIComponent(packId)}/follow-all`,
    { method: 'POST' },
  );

export const listPosts = (params: {
  q?: string;
  tag?: string;
  author?: string;
  since?: string;
  until?: string;
  lang?: string;
  has?: string;
  exclude?: string;
  mentions?: string;
  domain?: string;
  listId?: string;
  sort?: 'latest' | 'hot' | 'following';
  limit?: number;
  offset?: number;
}) => {
  const sp = new URLSearchParams();
  if (params.q) sp.set('q', params.q);
  if (params.tag) sp.set('tag', params.tag);
  if (params.author) sp.set('author', params.author);
  if (params.since) sp.set('since', params.since);
  if (params.until) sp.set('until', params.until);
  if (params.lang) sp.set('lang', params.lang);
  if (params.has) sp.set('has', params.has);
  if (params.exclude) sp.set('exclude', params.exclude);
  if (params.mentions) sp.set('mentions', params.mentions);
  if (params.domain) sp.set('domain', params.domain);
  if (params.listId) sp.set('listId', params.listId);
  if (params.sort) sp.set('sort', params.sort);
  if (params.limit !== undefined) sp.set('limit', String(params.limit));
  if (params.offset !== undefined) sp.set('offset', String(params.offset));
  const qs = sp.toString();
  return requestJson<{
    posts: PostItem[];
    total: number;
    hasMore?: boolean;
    siteName?: string;
  }>(`/api/posts${qs ? `?${qs}` : ''}`, { skipUnauthorizedEvent: true });
};

export interface PostAnchorContextResponse {
  posts: PostItem[];
  anchorId: string | null;
  anchorFound: boolean;
  fallbackByTimestamp: boolean;
  resolvedAnchorId: string | null;
  hasNewer: boolean;
  hasOlder: boolean;
  newerCount: number;
  remainingNewerCount?: number;
  newerCountCapped?: boolean;
}

export const getPostAnchorContext = (params: {
  anchorId?: string;
  anchorAt?: string;
  sort?: 'latest' | 'following';
  before?: number;
  after?: number;
  direction?: 'around' | 'newer' | 'older';
  cursorId?: string;
  cursorAt?: string;
  limit?: number;
}) => {
  const sp = new URLSearchParams();
  if (params.anchorId) sp.set('anchorId', params.anchorId);
  if (params.anchorAt) sp.set('anchorAt', params.anchorAt);
  if (params.sort) sp.set('sort', params.sort);
  if (params.before !== undefined) sp.set('before', String(params.before));
  if (params.after !== undefined) sp.set('after', String(params.after));
  if (params.direction) sp.set('direction', params.direction);
  if (params.cursorId) sp.set('cursorId', params.cursorId);
  if (params.cursorAt) sp.set('cursorAt', params.cursorAt);
  if (params.limit !== undefined) sp.set('limit', String(params.limit));
  const qs = sp.toString();
  return requestJson<PostAnchorContextResponse>(
    `/api/posts/anchor-context${qs ? `?${qs}` : ''}`,
    { skipUnauthorizedEvent: true },
  );
};

export interface FeedNewPostsHeadItem {
  id: string;
  createdAt: string;
}

export interface CheckNewPostsParams {
  sort?: 'latest' | 'following';
  listId?: string;
  tag?: string;
  lang?: string;
  afterAt?: string;
  afterId?: string;
}

export type CheckNewPostsResponse =
  | {
      mode: 'public-head';
      items: FeedNewPostsHeadItem[];
      latestPostId: string | null;
      latestAt: string | null;
    }
  | {
      mode: 'count';
      count: number;
      hasMore: boolean;
      latestPostId: string | null;
      latestAt: string | null;
    };

export const checkNewPosts = (params: CheckNewPostsParams) => {
  const sp = new URLSearchParams();
  if (params.sort) sp.set('sort', params.sort);
  if (params.listId) sp.set('listId', params.listId);
  if (params.tag) sp.set('tag', params.tag);
  if (params.lang) sp.set('lang', params.lang);
  if (params.afterAt) sp.set('afterAt', params.afterAt);
  if (params.afterId) sp.set('afterId', params.afterId);
  const qs = sp.toString();
  return requestJson<CheckNewPostsResponse>(
    `/api/posts/new-count${qs ? `?${qs}` : ''}`,
    { skipUnauthorizedEvent: true },
  );
};

export const getPost = (
  id: string,
  options?: {
    commentLimit?: number;
    commentOffset?: number;
    sort?: CommentSortMode;
    hiddenOnly?: boolean;
  },
) => {
  const sp = new URLSearchParams();
  if (options?.commentLimit !== undefined) {
    sp.set('commentLimit', String(options.commentLimit));
  }
  if (options?.commentOffset !== undefined) {
    sp.set('commentOffset', String(options.commentOffset));
  }
  if (options?.sort) {
    sp.set('sort', options.sort);
  }
  if (options?.hiddenOnly) {
    sp.set('hiddenOnly', '1');
  }
  const qs = sp.toString();
  return requestJson<{
    post: PostItem;
    comments: CommentItem[];
    commentPagination?: CommentPagination;
    threadPosts?: PostItem[];
  }>(`/api/posts/${encodeURIComponent(id)}${qs ? `?${qs}` : ''}`);
};

export const getPostComments = (
  id: string,
  params?: {
    cursor?: string | null;
    limit?: number;
    sort?: CommentSortMode;
    hiddenOnly?: boolean;
  },
) => {
  const sp = new URLSearchParams();
  if (params?.cursor) sp.set('cursor', params.cursor);
  if (params?.limit !== undefined) sp.set('limit', String(params.limit));
  if (params?.sort) sp.set('sort', params.sort);
  if (params?.hiddenOnly) sp.set('hiddenOnly', '1');
  const qs = sp.toString();
  return requestJson<{
    comments: CommentItem[];
    commentPagination: CommentPagination;
  }>(`/api/posts/${encodeURIComponent(id)}/comments${qs ? `?${qs}` : ''}`);
};

export const getPostCommentContext = (postId: string, commentId: string) =>
  requestJson<PostCommentContextResponse>(
    `/api/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}/context`,
  );

export const createPost = (payload: {
  content: string;
  imageUrl?: string;
  images?: Array<{ url: string; alt?: string; focus?: PostImageFocus }>;
  tags?: string[];
  contentWarning?: string;
  selfLabels?: PostSelfLabel[];
  isSensitive?: boolean;
  hideLinkPreview?: boolean;
  quotedPostId?: string;
  replyPolicy?: ReplyPolicy;
  replyRules?: ReplyRule[] | null;
  quotePolicy?: QuotePolicy;
  visibility?: PostVisibility;
  language?: PostLanguageCode | null;
  poll?: CreatePollPayload;
}) =>
  requestJson<{ ok: true; post: PostItem }>('/api/posts', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const createThread = (payload: {
  posts: Array<{
    content: string;
    imageUrl?: string;
    images?: Array<{ url: string; alt?: string; focus?: PostImageFocus }>;
    tags?: string[];
    contentWarning?: string;
    selfLabels?: PostSelfLabel[];
    isSensitive?: boolean;
    hideLinkPreview?: boolean;
    quotedPostId?: string;
    language?: PostLanguageCode | null;
    poll?: CreatePollPayload;
  }>;
  replyPolicy?: ReplyPolicy;
  replyRules?: ReplyRule[] | null;
  quotePolicy?: QuotePolicy;
  visibility?: PostVisibility;
  language?: PostLanguageCode | null;
}) =>
  requestJson<{
    ok: true;
    threadRootId: string;
    post: PostItem;
    posts: PostItem[];
  }>('/api/posts/threads', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const appendToThread = (
  postId: string,
  payload: {
    posts: Array<{
      content: string;
      imageUrl?: string;
      images?: Array<{ url: string; alt?: string; focus?: PostImageFocus }>;
      tags?: string[];
      contentWarning?: string;
      selfLabels?: PostSelfLabel[];
      isSensitive?: boolean;
      hideLinkPreview?: boolean;
      language?: PostLanguageCode | null;
      poll?: CreatePollPayload;
    }>;
    language?: PostLanguageCode | null;
  },
) =>
  requestJson<{
    ok: true;
    threadRootId: string;
    threadCount: number;
    post: PostItem;
    posts: PostItem[];
  }>(`/api/posts/${encodeURIComponent(postId)}/thread`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const votePostPoll = (id: string, optionIds: string[]) =>
  requestJson<{ ok: true; poll: PollSummary }>(
    `/api/posts/${encodeURIComponent(id)}/poll/vote`,
    {
      method: 'POST',
      body: JSON.stringify({ optionIds }),
    },
  );

export const updatePost = (
  id: string,
  payload: {
    content: string;
    imageUrl?: string;
    images?: PostImageItem[];
    tags?: string[];
    contentWarning?: string;
    selfLabels?: PostSelfLabel[];
    isSensitive?: boolean;
    hideLinkPreview?: boolean;
    replyPolicy?: ReplyPolicy;
    replyRules?: ReplyRule[] | null;
    quotePolicy?: QuotePolicy;
    language?: PostLanguageCode | null;
  },
) =>
  requestJson<{ ok: true; post: PostItem }>(
    `/api/posts/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  );

export const getPostLikes = (
  id: string,
  options?: { limit?: number; offset?: number },
) => {
  const params = new URLSearchParams();
  if (options?.limit !== undefined) params.set('limit', String(options.limit));
  if (options?.offset !== undefined) {
    params.set('offset', String(options.offset));
  }
  const qs = params.toString();
  return requestJson<PaginatedInteractionResponse<PostInteractionUserItem>>(
    `/api/posts/${encodeURIComponent(id)}/likes${qs ? `?${qs}` : ''}`,
  );
};

export const getPostReposts = (
  id: string,
  options?: { limit?: number; offset?: number },
) => {
  const params = new URLSearchParams();
  if (options?.limit !== undefined) params.set('limit', String(options.limit));
  if (options?.offset !== undefined) {
    params.set('offset', String(options.offset));
  }
  const qs = params.toString();
  return requestJson<PaginatedInteractionResponse<PostInteractionUserItem>>(
    `/api/posts/${encodeURIComponent(id)}/reposts${qs ? `?${qs}` : ''}`,
  );
};

export const getPostQuotes = (
  id: string,
  options?: { limit?: number; offset?: number },
) => {
  const params = new URLSearchParams();
  if (options?.limit !== undefined) params.set('limit', String(options.limit));
  if (options?.offset !== undefined) {
    params.set('offset', String(options.offset));
  }
  const qs = params.toString();
  return requestJson<PaginatedInteractionResponse<PostQuoteInteractionItem>>(
    `/api/posts/${encodeURIComponent(id)}/quotes${qs ? `?${qs}` : ''}`,
  );
};

export const detachQuote = (quotedPostId: string, quotingPostId: string) =>
  requestJson<{
    ok: true;
    detached: boolean;
    quotedPostId: string;
    quotingPostId: string;
  }>(
    `/api/posts/${encodeURIComponent(quotedPostId)}/quotes/${encodeURIComponent(quotingPostId)}/detach`,
    {
      method: 'POST',
    },
  );

export const restoreQuote = (quotedPostId: string, quotingPostId: string) =>
  requestJson<{
    ok: true;
    detached: boolean;
    quotedPostId: string;
    quotingPostId: string;
    quotedPost?: QuotedPostSummary;
  }>(
    `/api/posts/${encodeURIComponent(quotedPostId)}/quotes/${encodeURIComponent(quotingPostId)}/detach`,
    {
      method: 'DELETE',
    },
  );

export const getPostHistory = (id: string, limit = 20) =>
  requestJson<{
    postId: string;
    editedAt: string | null;
    contentWarning?: string;
    isSensitive?: boolean;
    currentContent?: string;
    currentTags?: string[];
    currentImages?: PostImageItem[];
    history: PostEditHistoryItem[];
  }>(`/api/posts/${encodeURIComponent(id)}/history?limit=${limit}`);

export const deletePost = (id: string) =>
  requestJson<{ ok: true }>(`/api/posts/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });

export const toggleLike = (id: string) =>
  requestJson<{ ok: true; liked: boolean; likesCount: number }>(
    `/api/posts/${encodeURIComponent(id)}/like`,
    { method: 'POST' },
  );

export const toggleCommentLike = (postId: string, commentId: string) =>
  requestJson<{ ok: true; liked: boolean; likesCount: number }>(
    `/api/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}/like`,
    { method: 'POST' },
  );

export const toggleReplyLike = (
  postId: string,
  commentId: string,
  replyId: string,
) =>
  requestJson<{ ok: true; liked: boolean; likesCount: number }>(
    `/api/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}/replies/${encodeURIComponent(replyId)}/like`,
    { method: 'POST' },
  );

export const recordPostView = (id: string) =>
  requestJson<{ ok: true; viewsCount: number }>(
    `/api/posts/${encodeURIComponent(id)}/view`,
    { method: 'POST' },
  );

export interface ToggleBookmarkOptions {
  restoreCollectionIds?: string[];
}

export interface ToggleBookmarkResponse {
  ok: true;
  bookmarked: boolean;
  bookmarksCount: number;
  removedCollectionIds?: string[];
  restoredCollectionIds?: string[];
}

export const toggleBookmark = (id: string, options?: ToggleBookmarkOptions) =>
  requestJson<ToggleBookmarkResponse>(
    `/api/posts/${encodeURIComponent(id)}/bookmark`,
    {
      method: 'POST',
      ...(options?.restoreCollectionIds !== undefined
        ? {
            body: JSON.stringify({
              restoreCollectionIds: options.restoreCollectionIds,
            }),
          }
        : {}),
    },
  );

export const repostPost = (id: string) =>
  requestJson<{
    ok: true;
    reposted: boolean;
    repostsCount: number;
    quotesCount: number;
  }>(`/api/posts/${encodeURIComponent(id)}/repost`, { method: 'POST' });

export const unrepostPost = (id: string) =>
  requestJson<{
    ok: true;
    reposted: boolean;
    repostsCount: number;
    quotesCount: number;
  }>(`/api/posts/${encodeURIComponent(id)}/repost`, { method: 'DELETE' });

export const sharePost = (id: string, channel?: ShareChannel) =>
  requestJson<{
    ok: true;
    sharesCount: number;
    sharePath: string;
    channel: ShareChannel;
  }>(`/api/posts/${encodeURIComponent(id)}/share`, {
    method: 'POST',
    ...(channel ? { body: JSON.stringify({ channel }) } : {}),
  });

export const addComment = (
  id: string,
  content: string,
  options?: {
    images?: PostImageItem[];
    ticketStatus?: FeedbackTicketStatus;
    asOfficial?: boolean;
  },
) =>
  requestJson<{
    ok: true;
    comment: CommentItem & { postId: string };
    feedbackTicket?: FeedbackTicketSummary;
  }>(`/api/posts/${encodeURIComponent(id)}/comments`, {
    method: 'POST',
    body: JSON.stringify({
      content,
      ...(options?.images && options.images.length > 0
        ? { images: options.images }
        : {}),
      ...(options?.ticketStatus ? { ticketStatus: options.ticketStatus } : {}),
      ...(options?.asOfficial !== undefined
        ? { asOfficial: options.asOfficial }
        : {}),
    }),
  });

export const addReply = (
  postId: string,
  commentId: string,
  content: string,
  replyToUserId?: string,
  options?: { images?: PostImageItem[] },
) =>
  requestJson<{ ok: true; reply: CommentReplyItem }>(
    `/api/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}/replies`,
    {
      method: 'POST',
      body: JSON.stringify({
        content,
        ...(replyToUserId ? { replyToUserId } : {}),
        ...(options?.images && options.images.length > 0
          ? { images: options.images }
          : {}),
      }),
    },
  );

export const updateComment = (
  postId: string,
  commentId: string,
  content: string,
) =>
  requestJson<{
    ok: true;
    comment: {
      id: string;
      postId: string;
      content: string;
      images?: PostImageItem[];
      mentions: PostMentionItem[];
      editedAt: string | null;
      createdAt: string;
    };
  }>(
    `/api/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ content }),
    },
  );

export const updateReply = (
  postId: string,
  commentId: string,
  replyId: string,
  content: string,
) =>
  requestJson<{
    ok: true;
    reply: {
      id: string;
      commentId: string;
      postId: string;
      content: string;
      mentions: PostMentionItem[];
      editedAt: string | null;
      createdAt: string;
    };
  }>(
    `/api/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}/replies/${encodeURIComponent(replyId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ content }),
    },
  );

export const deleteComment = (postId: string, commentId: string) =>
  requestJson<{
    ok: true;
    deletedCount: number;
    deletedCommentId: string;
    deletedRepliesCount: number;
    commentsCount: number;
  }>(
    `/api/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}`,
    {
      method: 'DELETE',
    },
  );

export const hideComment = (postId: string, commentId: string) =>
  requestJson<{
    ok: true;
    commentId: string;
    hiddenByAuthor: true;
    hiddenAt: string | null;
  }>(
    `/api/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}/hide`,
    {
      method: 'POST',
    },
  );

export const unhideComment = (postId: string, commentId: string) =>
  requestJson<{
    ok: true;
    commentId: string;
    hiddenByAuthor: false;
    hiddenAt: null;
  }>(
    `/api/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}/hide`,
    {
      method: 'DELETE',
    },
  );

export const hideCommentReply = (
  postId: string,
  commentId: string,
  replyId: string,
) =>
  requestJson<{
    ok: true;
    commentId: string;
    replyId: string;
    hiddenByAuthor: true;
    hiddenAt: string | null;
  }>(
    `/api/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}/replies/${encodeURIComponent(replyId)}/hide`,
    {
      method: 'POST',
    },
  );

export const unhideCommentReply = (
  postId: string,
  commentId: string,
  replyId: string,
) =>
  requestJson<{
    ok: true;
    commentId: string;
    replyId: string;
    hiddenByAuthor: false;
    hiddenAt: null;
  }>(
    `/api/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}/replies/${encodeURIComponent(replyId)}/hide`,
    {
      method: 'DELETE',
    },
  );

export const deleteReply = (
  postId: string,
  commentId: string,
  replyId: string,
) =>
  requestJson<{
    ok: true;
    deletedCount: number;
    deletedReplyId: string;
    commentId: string;
    commentsCount: number;
  }>(
    `/api/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}/replies/${encodeURIComponent(replyId)}`,
    {
      method: 'DELETE',
    },
  );

export const pinMyPost = (postId: string) =>
  requestJson<{
    ok: true;
    pinnedPostIds: string[];
    pinnedPostId: string | null;
  }>('/api/users/me/pinned-posts', {
    method: 'POST',
    body: JSON.stringify({ postId }),
  });

export const unpinMyPost = (postId: string) =>
  requestJson<{
    ok: true;
    pinnedPostIds: string[];
    pinnedPostId: string | null;
  }>(`/api/users/me/pinned-posts/${encodeURIComponent(postId)}`, {
    method: 'DELETE',
  });

export const reorderMyPinnedPosts = (postIds: string[]) =>
  requestJson<{
    ok: true;
    pinnedPostIds: string[];
    pinnedPostId: string | null;
  }>('/api/users/me/pinned-posts/order', {
    method: 'PUT',
    body: JSON.stringify({ postIds }),
  });

export const listUserLists = (memberUserId?: string) => {
  const qs = memberUserId
    ? `?memberUserId=${encodeURIComponent(memberUserId)}`
    : '';
  return requestJson<{
    lists: UserListItem[];
    subscribedLists?: UserListItem[];
  }>(`/api/lists${qs}`);
};

export const listPublicUserLists = (userId: string) =>
  requestJson<{ lists: UserListItem[] }>(
    `/api/lists?userId=${encodeURIComponent(userId)}`,
  );

export const getUserListDetail = (listId: string) =>
  requestJson<{ list: UserListItem }>(
    `/api/lists/${encodeURIComponent(listId)}`,
  );

export const getUserListMemberships = (userId: string) =>
  requestJson<{
    userId: string;
    listIds: string[];
    lists: Array<UserListItem & { isMember: boolean }>;
  }>(`/api/lists/memberships/${encodeURIComponent(userId)}`);

export const createUserList = (payload: {
  name: string;
  description?: string;
  visibility?: UserListVisibility;
  isExclusive?: boolean;
  repliesPolicy?: UserListRepliesPolicy;
}) =>
  requestJson<{ ok: true; list: UserListItem }>('/api/lists', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const updateUserList = (
  listId: string,
  payload: {
    name?: string;
    description?: string;
    visibility?: UserListVisibility;
    isPinned?: boolean;
    pinOrder?: number;
    isExclusive?: boolean;
    repliesPolicy?: UserListRepliesPolicy;
  },
) =>
  requestJson<{ ok: true; list: UserListItem }>(
    `/api/lists/${encodeURIComponent(listId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  );

export const reorderPinnedUserLists = (listIds: string[]) =>
  requestJson<{
    ok: true;
    lists: UserListItem[];
    subscribedLists?: UserListItem[];
  }>('/api/lists/pinned-order', {
    method: 'PUT',
    body: JSON.stringify({ listIds }),
  });

export const deleteUserList = (listId: string) =>
  requestJson<{ ok: true }>(`/api/lists/${encodeURIComponent(listId)}`, {
    method: 'DELETE',
  });

export const getUserListMembers = (
  listId: string,
  options?: { limit?: number; offset?: number },
) => {
  const params = new URLSearchParams();
  if (typeof options?.limit === 'number' && options.limit > 0) {
    params.set('limit', String(options.limit));
  }
  if (typeof options?.offset === 'number' && options.offset > 0) {
    params.set('offset', String(options.offset));
  }
  const qs = params.toString() ? `?${params.toString()}` : '';
  return requestJson<{
    list: UserListItem;
    members: UserListMemberItem[];
    total?: number;
    limit?: number;
    offset?: number;
    hasMore?: boolean;
  }>(`/api/lists/${encodeURIComponent(listId)}/members${qs}`);
};

export const subscribeUserList = (
  listId: string,
  payload?: { isPinned?: boolean },
) =>
  requestJson<{
    ok: true;
    subscribed: true;
    subscription: UserListSubscriptionState;
    subscribersCount: number;
    list: UserListItem | null;
  }>(`/api/lists/${encodeURIComponent(listId)}/subscribe`, {
    method: 'POST',
    body: JSON.stringify(payload ?? {}),
  });

export const updateUserListSubscription = (
  listId: string,
  payload: { isPinned?: boolean; pinOrder?: number },
) =>
  requestJson<{
    ok: true;
    subscription: UserListSubscriptionState;
    list: UserListItem | null;
  }>(`/api/lists/${encodeURIComponent(listId)}/subscription`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });

export const unsubscribeUserList = (listId: string) =>
  requestJson<{
    ok: true;
    subscribed: false;
    subscribersCount: number;
  }>(`/api/lists/${encodeURIComponent(listId)}/subscribe`, {
    method: 'DELETE',
  });

export const addUserListMember = (listId: string, userId: string) =>
  requestJson<{ ok: true; added: boolean; membersCount: number }>(
    `/api/lists/${encodeURIComponent(listId)}/members`,
    {
      method: 'POST',
      body: JSON.stringify({ userId }),
    },
  );

export const removeUserListMember = (listId: string, userId: string) =>
  requestJson<{ ok: true; removed: boolean; membersCount: number }>(
    `/api/lists/${encodeURIComponent(listId)}/members/${encodeURIComponent(userId)}`,
    {
      method: 'DELETE',
    },
  );

export const listBookmarkCollections = (postId?: string) => {
  const qs = postId ? `?postId=${encodeURIComponent(postId)}` : '';
  return requestJson<{
    collections: BookmarkCollectionItem[];
    totalBookmarks: number;
    uncategorizedCount: number;
  }>(`/api/bookmark-collections${qs}`);
};

export const getBookmarkCollectionMemberships = (postId: string) =>
  requestJson<{
    postId: string;
    isBookmarked: boolean;
    collectionIds: string[];
    collections: Array<BookmarkCollectionItem & { hasPost: boolean }>;
  }>(`/api/bookmark-collections/memberships/${encodeURIComponent(postId)}`);

export const createBookmarkCollection = (payload: {
  name: string;
  description?: string;
}) =>
  requestJson<{ ok: true; collection: BookmarkCollectionItem }>(
    '/api/bookmark-collections',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );

export const updateBookmarkCollection = (
  collectionId: string,
  payload: { name?: string; description?: string },
) =>
  requestJson<{ ok: true; collection: BookmarkCollectionItem }>(
    `/api/bookmark-collections/${encodeURIComponent(collectionId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  );

export const deleteBookmarkCollection = (collectionId: string) =>
  requestJson<{ ok: true }>(
    `/api/bookmark-collections/${encodeURIComponent(collectionId)}`,
    {
      method: 'DELETE',
    },
  );

export const addPostToBookmarkCollection = (
  collectionId: string,
  postId: string,
) =>
  requestJson<{
    ok: true;
    added: boolean;
    autoBookmarked: boolean;
    itemsCount: number;
    bookmarksCount?: number;
  }>(`/api/bookmark-collections/${encodeURIComponent(collectionId)}/items`, {
    method: 'POST',
    body: JSON.stringify({ postId }),
  });

export const removePostFromBookmarkCollection = (
  collectionId: string,
  postId: string,
) =>
  requestJson<{ ok: true; removed: boolean; itemsCount: number }>(
    `/api/bookmark-collections/${encodeURIComponent(collectionId)}/items/${encodeURIComponent(postId)}`,
    {
      method: 'DELETE',
    },
  );

export const listSavedSearches = () =>
  requestJson<{
    savedSearches: SavedSearchItem[];
    total: number;
    maxLimit: number;
  }>('/api/saved-searches');

export const saveSearch = (payload: SaveSearchPayload) =>
  requestJson<{
    ok: true;
    alreadySaved: boolean;
    savedSearch: SavedSearchItem;
    total: number;
    maxLimit: number;
  }>('/api/saved-searches', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const deleteSavedSearch = (id: string) =>
  requestJson<{ ok: true; id: string }>(
    `/api/saved-searches/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
    },
  );

export const listHomePinnedTabs = () =>
  requestJson<HomePinnedTabsResponse>('/api/home-pinned-tabs');

export const pinHomeTab = (payload: {
  targetType: HomePinnedTabType;
  targetId: string;
}) =>
  requestJson<{
    ok: true;
    alreadyPinned: boolean;
    tab: HomePinnedTabItem | null;
    tabs: HomePinnedTabItem[];
    total: number;
    maxLimit: number;
  }>('/api/home-pinned-tabs', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const unpinHomeTab = (tabId: string) =>
  requestJson<{
    ok: true;
    id: string;
    tabs: HomePinnedTabItem[];
    total: number;
    maxLimit: number;
  }>(`/api/home-pinned-tabs/${encodeURIComponent(tabId)}`, {
    method: 'DELETE',
  });

export const unpinHomeTabByTarget = (
  targetType: HomePinnedTabType,
  targetId: string,
) =>
  requestJson<{
    ok: true;
    id: string;
    tabs: HomePinnedTabItem[];
    total: number;
    maxLimit: number;
  }>(
    `/api/home-pinned-tabs?targetType=${encodeURIComponent(targetType)}&targetId=${encodeURIComponent(targetId)}`,
    {
      method: 'DELETE',
    },
  );

export const reorderHomePinnedTabs = (tabIds: string[]) =>
  requestJson<{
    ok: true;
    tabs: HomePinnedTabItem[];
    total: number;
    maxLimit: number;
  }>('/api/home-pinned-tabs/order', {
    method: 'PUT',
    body: JSON.stringify({ tabIds }),
  });

export const translatePost = (
  postId: string,
  payload?: { targetLang?: PostLanguageCode },
) =>
  requestJson<PostTranslationResponse>(
    `/api/posts/${encodeURIComponent(postId)}/translate`,
    {
      method: 'POST',
      body: JSON.stringify(payload ?? {}),
      skipUnauthorizedEvent: true,
    },
  );
