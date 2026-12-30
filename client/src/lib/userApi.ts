import type {
  LabelPreferenceAction,
  LabelPreferences,
  PostSelfLabel,
} from '@shared/display-preferences';
import type { PostLanguageCode } from '@shared/languages';
import type { ProfileLink } from '@shared/profile-links';
import { requestJson } from '@/lib/apiClient';
import type {
  BatchFollowResponse,
  BookmarkActivityFilters,
  CommentActivityItem,
  CommentSortMode,
  ContrastModePreference,
  EndorsedAccountItem,
  FeaturedTagItem,
  FeaturedTagSuggestionItem,
  FollowRequestItem,
  FollowUserItem,
  FontFamilyPreference,
  FontScalePreference,
  HiddenRepostAccountItem,
  MediaDisplayMode,
  MentionCandidateItem,
  PostCleanupPolicy,
  PostCleanupPolicyInput,
  PostCleanupPolicyRules,
  PostCleanupPreviewResult,
  PostItem,
  PostSubscribedAccountItem,
  PostSubscriptionPolicy,
  PostVisibility,
  ProfileLinkVerificationResult,
  ProfileLinkVerificationSummary,
  PublicUserProfile,
  QuotePolicy,
  ReduceMotionPreference,
  ReplyActivityItem,
  ReplyPolicy,
  ReplyRule,
  UnreadByType,
  UserHoverCardProfile,
  UserProfile,
} from '@/lib/apiTypes';

export const updateProfile = (payload: {
  nickname?: string;
  bio?: string;
  avatarUrl?: string;
  bannerUrl?: string;
  links?: ProfileLink[];
  isBot?: boolean;
}) =>
  requestJson<{
    ok: true;
    user: UserProfile;
    verificationResults?: ProfileLinkVerificationResult[];
    summary?: ProfileLinkVerificationSummary;
  }>('/api/auth/profile', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });

export const verifyProfileLinks = () =>
  requestJson<{
    ok: true;
    user: UserProfile;
    verificationResults: ProfileLinkVerificationResult[];
    summary: ProfileLinkVerificationSummary;
  }>('/api/auth/profile/links/verify', {
    method: 'POST',
  });

export const searchMentionCandidates = (q = '', limit = 8) => {
  const sp = new URLSearchParams();
  if (q) sp.set('q', q);
  sp.set('limit', String(limit));
  return requestJson<{ users: MentionCandidateItem[] }>(
    `/api/users/mention-candidates?${sp.toString()}`,
  );
};

export const getUserProfile = (userId: string) =>
  requestJson<{ user: PublicUserProfile }>(
    `/api/users/${encodeURIComponent(userId)}`,
  );

export const getUserHoverCard = (userId: string) =>
  requestJson<{ user: UserHoverCardProfile }>(
    `/api/users/${encodeURIComponent(userId)}/card`,
  );

export const updateUserPrivateNote = (userId: string, note: string) =>
  requestJson<{ ok: true; privateNote: string }>(
    `/api/users/${encodeURIComponent(userId)}/note`,
    {
      method: 'PUT',
      body: JSON.stringify({ note }),
    },
  );

export const getMyFeaturedTags = () =>
  requestJson<{
    featuredTags: FeaturedTagItem[];
    maxLimit: number;
  }>('/api/users/me/featured-tags');

export const getFeaturedTagSuggestions = (limit = 12) =>
  requestJson<{
    suggestions: FeaturedTagSuggestionItem[];
  }>(`/api/users/me/featured-tags/suggestions?limit=${limit}`);

export const addFeaturedTag = (tag: string) =>
  requestJson<{
    ok: true;
    featuredTag: FeaturedTagItem | null;
    featuredTags: FeaturedTagItem[];
  }>('/api/users/me/featured-tags', {
    method: 'POST',
    body: JSON.stringify({ tag }),
  });

export const removeFeaturedTag = (tag: string) =>
  requestJson<{
    ok: true;
    featuredTags: FeaturedTagItem[];
  }>(`/api/users/me/featured-tags/${encodeURIComponent(tag)}`, {
    method: 'DELETE',
  });

export const reorderFeaturedTags = (tags: string[]) =>
  requestJson<{
    ok: true;
    featuredTags: FeaturedTagItem[];
  }>('/api/users/me/featured-tags/order', {
    method: 'PUT',
    body: JSON.stringify({ tags }),
  });

export const getMyEndorsements = () =>
  requestJson<{
    endorsedAccounts: EndorsedAccountItem[];
    endorsedAccountsCount: number;
    maxLimit: number;
  }>('/api/users/me/endorsements');

export const endorseUser = (userId: string) =>
  requestJson<{
    ok: true;
    isEndorsedByMe: true;
    endorsedAccount: EndorsedAccountItem | null;
    endorsedAccounts: EndorsedAccountItem[];
    endorsedAccountsCount: number;
  }>(`/api/users/${encodeURIComponent(userId)}/endorse`, {
    method: 'POST',
  });

export const unendorseUser = (userId: string) =>
  requestJson<{
    ok: true;
    isEndorsedByMe: false;
    endorsedAccounts: EndorsedAccountItem[];
    endorsedAccountsCount: number;
  }>(`/api/users/${encodeURIComponent(userId)}/endorse`, {
    method: 'DELETE',
  });

export const reorderEndorsedAccounts = (targetUserIds: string[]) =>
  requestJson<{
    ok: true;
    endorsedAccounts: EndorsedAccountItem[];
    endorsedAccountsCount: number;
  }>('/api/users/me/endorsements/order', {
    method: 'PUT',
    body: JSON.stringify({ targetUserIds }),
  });

export const toggleFollow = (userId: string) =>
  requestJson<{
    ok: true;
    following: boolean;
    requested?: boolean;
    followRequestStatus?: 'none' | 'pending';
    followersCount: number;
    followingCount: number;
  }>(`/api/users/${encodeURIComponent(userId)}/follow`, {
    method: 'POST',
  });

export const updateAccountPrivacy = (payload: {
  isPrivate?: boolean;
  pendingAction?: 'keep' | 'approve_all';
  postSubscriptionPolicy?: PostSubscriptionPolicy;
  hideCollections?: boolean;
  noindex?: boolean;
  hideFromLoggedOut?: boolean;
}) =>
  requestJson<{
    ok: true;
    isPrivate: boolean;
    hideCollections: boolean;
    noindex: boolean;
    hideFromLoggedOut: boolean;
    postSubscriptionPolicy: PostSubscriptionPolicy;
    approvedCount: number;
    pendingFollowRequestsCount: number;
    followersCount: number;
  }>('/api/users/me/privacy', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });

export const getPostCleanupPolicy = () =>
  requestJson<{
    ok: true;
    policy: PostCleanupPolicy;
  }>('/api/users/me/post-cleanup-policy');

export const updatePostCleanupPolicy = (payload: PostCleanupPolicyInput) =>
  requestJson<{
    ok: true;
    policy: PostCleanupPolicy;
  }>('/api/users/me/post-cleanup-policy', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });

export const previewPostCleanupPolicy = (payload: PostCleanupPolicyRules) =>
  requestJson<{ ok: true } & PostCleanupPreviewResult>(
    '/api/users/me/post-cleanup-policy/preview',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );

export const updateAccessibilityPreferences = (payload: {
  requireAltText?: boolean;
  autoplayGifs?: boolean;
  reduceMotion?: ReduceMotionPreference;
  fontScale?: FontScalePreference;
  fontFamily?: FontFamilyPreference;
  contrastMode?: ContrastModePreference;
}) =>
  requestJson<{
    ok: true;
    requireAltText: boolean;
    autoplayGifs: boolean;
    reduceMotion: ReduceMotionPreference;
    fontScale: FontScalePreference;
    fontFamily: FontFamilyPreference;
    contrastMode: ContrastModePreference;
  }>('/api/users/me/accessibility', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });

export const updateDisplayPreferences = (payload: {
  alwaysExpandCw?: boolean;
  mediaDisplayMode?: MediaDisplayMode;
  confirmBeforeUnfollow?: boolean;
  confirmBeforeRepost?: boolean;
  labelPreferences?: Partial<Record<PostSelfLabel, LabelPreferenceAction>>;
}) =>
  requestJson<{
    ok: true;
    alwaysExpandCw: boolean;
    mediaDisplayMode: MediaDisplayMode;
    confirmBeforeUnfollow: boolean;
    confirmBeforeRepost: boolean;
    labelPreferences: LabelPreferences;
  }>('/api/users/me/display-preferences', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });

export const updateLanguagePreferences = (payload: {
  preferredLanguages?: PostLanguageCode[];
  defaultPostLanguage?: PostLanguageCode | null;
}) =>
  requestJson<{
    ok: true;
    preferredLanguages: PostLanguageCode[];
    defaultPostLanguage: PostLanguageCode | null;
  }>('/api/users/me/language-preferences', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });

export const updatePostingDefaults = (payload: {
  defaultPostVisibility?: PostVisibility;
  defaultReplyPolicy?: ReplyPolicy;
  defaultReplyRules?: ReplyRule[] | null;
  defaultQuotePolicy?: QuotePolicy;
  defaultSensitiveMedia?: boolean;
}) =>
  requestJson<{
    ok: true;
    defaultPostVisibility: PostVisibility;
    defaultReplyPolicy: ReplyPolicy;
    defaultReplyRules?: ReplyRule[] | null;
    defaultQuotePolicy: QuotePolicy;
    defaultSensitiveMedia: boolean;
  }>('/api/users/me/posting-defaults', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });

export const updateFeedPreferences = (payload: {
  followingHideReposts?: boolean;
  followingHideReplies?: boolean;
  followingHideQuotes?: boolean;
}) =>
  requestJson<{
    ok: true;
    followingHideReposts: boolean;
    followingHideReplies: boolean;
    followingHideQuotes: boolean;
  }>('/api/users/me/feed-preferences', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });

export const updateCommentPreferences = (payload: {
  defaultCommentSort: CommentSortMode;
}) =>
  requestJson<{
    ok: true;
    defaultCommentSort: CommentSortMode;
  }>('/api/users/me/comment-preferences', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });

export const listHiddenRepostAccounts = (limit = 50, offset = 0) =>
  requestJson<{
    accounts: HiddenRepostAccountItem[];
    total: number;
  }>(`/api/users/me/hidden-repost-accounts?limit=${limit}&offset=${offset}`);

export const listPostSubscriptions = (limit = 50, offset = 0) =>
  requestJson<{
    accounts: PostSubscribedAccountItem[];
    total: number;
  }>(`/api/users/me/post-subscriptions?limit=${limit}&offset=${offset}`);

export const updatePostSubscription = (userId: string, enabled: boolean) =>
  requestJson<{
    ok: true;
    targetId: string;
    notifyOnPost: boolean;
  }>(`/api/users/${encodeURIComponent(userId)}/post-subscription`, {
    method: 'PUT',
    body: JSON.stringify({ enabled }),
  });

export const updateFollowPreferences = (
  userId: string,
  payload: { hideReposts: boolean },
) =>
  requestJson<{
    ok: true;
    targetId: string;
    hideReposts: boolean;
  }>(`/api/users/${encodeURIComponent(userId)}/follow-preferences`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });

export const listFollowRequests = (limit = 30, offset = 0) =>
  requestJson<{
    requests: FollowRequestItem[];
    total: number;
  }>(`/api/users/me/follow-requests?limit=${limit}&offset=${offset}`);

export const approveFollowRequest = (requesterId: string) =>
  requestJson<{
    ok: true;
    approved: boolean;
    alreadyHandled: boolean;
    followersCount: number;
    pendingFollowRequestsCount: number;
    unreadCount: number;
    unreadByType: UnreadByType;
  }>(
    `/api/users/me/follow-requests/${encodeURIComponent(requesterId)}/approve`,
    {
      method: 'POST',
    },
  );

export const rejectFollowRequest = (requesterId: string) =>
  requestJson<{
    ok: true;
    rejected: boolean;
    alreadyHandled: boolean;
    pendingFollowRequestsCount: number;
    unreadCount: number;
    unreadByType: UnreadByType;
  }>(
    `/api/users/me/follow-requests/${encodeURIComponent(requesterId)}/reject`,
    {
      method: 'POST',
    },
  );

export const removeFollower = (followerId: string) =>
  requestJson<{
    ok: true;
    removed: boolean;
    followersCount: number;
  }>(`/api/users/me/followers/${encodeURIComponent(followerId)}`, {
    method: 'DELETE',
  });

export const followUsersBatch = (userIds: string[]) =>
  requestJson<BatchFollowResponse>('/api/users/follow-batch', {
    method: 'POST',
    body: JSON.stringify({ userIds }),
  });

export const getFollows = (
  userId: string,
  type: 'following' | 'followers',
  limit = 30,
  offset = 0,
  options?: {
    q?: string;
    relation?: 'all' | 'mutual' | 'not_following_back';
  },
) => {
  const params = new URLSearchParams({
    type,
    limit: String(limit),
    offset: String(offset),
  });
  const trimmedQ = options?.q?.trim();
  if (trimmedQ) {
    params.set('q', trimmedQ);
  }
  if (options?.relation && options.relation !== 'all') {
    params.set('relation', options.relation);
  }
  return requestJson<{
    type: 'following' | 'followers';
    users: FollowUserItem[];
    total: number;
    hideCollections?: boolean;
  }>(`/api/users/${encodeURIComponent(userId)}/follows?${params.toString()}`);
};

export const getKnownFollowers = (userId: string, limit = 30, offset = 0) =>
  requestJson<{
    users: FollowUserItem[];
    total: number;
    hideCollections?: boolean;
  }>(
    `/api/users/${encodeURIComponent(userId)}/known-followers?limit=${limit}&offset=${offset}`,
  );

export const getUserActivity = <
  T = PostItem | CommentActivityItem | ReplyActivityItem,
>(
  userId: string,
  tab: 'posts' | 'media' | 'likes' | 'comments' | 'replies' | 'bookmarks',
  limit = 24,
  offset = 0,
  filters?: BookmarkActivityFilters,
) => {
  const sp = new URLSearchParams({
    tab,
    limit: String(limit),
    offset: String(offset),
  });
  if (filters?.q) sp.set('q', filters.q);
  if (filters?.tag) sp.set('tag', filters.tag);
  if (filters?.author) sp.set('author', filters.author);
  if (filters?.since) sp.set('since', filters.since);
  if (filters?.until) sp.set('until', filters.until);
  if (filters?.lang) sp.set('lang', filters.lang);
  if (filters?.collectionId) sp.set('collectionId', filters.collectionId);
  return requestJson<{
    tab: 'posts' | 'media' | 'likes' | 'comments' | 'replies' | 'bookmarks';
    items: T[];
    total: number;
    collectionIdsByPost?: Record<string, string[]>;
  }>(`/api/users/${encodeURIComponent(userId)}/activity?${sp.toString()}`);
};
