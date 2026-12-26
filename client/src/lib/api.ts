import type { CommentSortMode } from '@shared/comments';
import type { DmConversationBox, DmRequestStatus } from '@shared/dm';
import type {
  FeaturedTagItem,
  FeaturedTagSuggestionItem,
} from '@shared/featured-tags';
import type { PostLanguageCode } from '@shared/languages';
import type {
  PostCleanupPolicy,
  PostCleanupPolicyInput,
  PostCleanupPolicyRules,
  PostCleanupPreviewResult,
} from '@shared/post-cleanup';
import type { CloudPostDraftDto, PostDraftInput } from '@shared/post-drafts';
import type {
  ProfileLink,
  ProfileLinkVerificationResult,
  ProfileLinkVerificationSummary,
  ProfileLinkVerifyFailureCode,
} from '@shared/profile-links';
import type {
  PushAlertKey,
  PushAlerts,
  PushSubscriptionItem,
  PushSubscriptionStatusResponse,
} from '@shared/web-push';

export type {
  CloudPostDraftDto,
  CommentSortMode,
  DmConversationBox,
  DmRequestStatus,
  FeaturedTagItem,
  FeaturedTagSuggestionItem,
  PostCleanupPolicy,
  PostCleanupPolicyInput,
  PostCleanupPolicyRules,
  PostCleanupPreviewResult,
  ProfileLinkVerificationResult,
  ProfileLinkVerificationSummary,
  ProfileLinkVerifyFailureCode,
  PushAlertKey,
  PushAlerts,
  PushSubscriptionItem,
  PushSubscriptionStatusResponse,
};

export type DmPolicy = 'everyone' | 'following' | 'none';
export type ReplyPolicy = 'everyone' | 'following' | 'mentioned' | 'none';
export type QuotePolicy = 'everyone' | 'followers' | 'nobody';
export type PostVisibility = 'public' | 'unlisted' | 'followers';

export interface UserProfile {
  id: string;
  email: string;
  nickname: string;
  avatarSeed: string;
  avatarUrl?: string;
  bio?: string;
  bannerUrl?: string;
  links?: ProfileLink[];
  dmPolicy?: DmPolicy;
  isPrivate?: boolean;
  requireAltText?: boolean;
  postSubscriptionPolicy?: PostSubscriptionPolicy;
  followingHideReposts?: boolean;
  followingHideReplies?: boolean;
  followingHideQuotes?: boolean;
  preferredLanguages?: PostLanguageCode[];
  defaultPostLanguage?: PostLanguageCode | null;
  defaultCommentSort?: CommentSortMode;
  isOfficial?: boolean;
  officialBadge?: string;
  createdAt?: string;
}

export type PostSubscriptionPolicy = 'everyone' | 'followers' | 'none';

export interface PostSubscribedAccountItem {
  id: string;
  nickname: string;
  avatarSeed: string;
  avatarUrl: string;
  bio: string;
  isOfficial?: boolean;
  officialBadge?: string;
  followedAt: string;
  postSubscriptionPolicy: PostSubscriptionPolicy;
  isSubscriptionDisabled: boolean;
}

export type SessionClientType = 'desktop' | 'mobile' | 'tablet' | 'web';

export interface ActiveSessionItem {
  id: string;
  deviceLabel: string;
  clientType: SessionClientType;
  createdAt: string;
  lastActiveAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

export interface OtpSendResponse {
  ok: true;
  expiresInSeconds: number;
  deliveryMode: 'resend' | 'dev_fallback';
  devCode?: string;
}

export interface AccountClosedResponse {
  ok: true;
  activeUser: UserProfile | null;
  accounts: AccountSummary[];
}

export interface PostAuthor {
  id: string;
  nickname: string;
  avatarSeed: string;
  avatarUrl?: string;
  isOfficial?: boolean;
  officialBadge?: string;
}

export interface PostMentionItem {
  userId: string;
  nickname: string;
  matchedText: string;
  isOfficial: boolean;
  isFeedbackAccount?: boolean;
  officialBadge?: string;
}

export type FeedbackTicketStatus =
  'pending' | 'confirmed' | 'in_progress' | 'launched' | 'closed';

export interface FeedbackTicketSummary {
  id: string;
  postId: string;
  feedbackQueueId: string;
  status: FeedbackTicketStatus;
  statusLabel: string;
  statusNote: string;
  updatedByAdmin: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CommentTicketEvent {
  ticketId: string;
  fromStatus: FeedbackTicketStatus;
  toStatus: FeedbackTicketStatus;
  fromStatusLabel: string;
  toStatusLabel: string;
}

export interface MentionCandidateItem {
  id: string;
  nickname: string;
  handle?: string;
  avatarSeed: string;
  avatarUrl: string;
  bio: string;
  isOfficial: boolean;
  officialBadge?: string;
}

export interface QuotedPostSummary {
  id: string;
  unavailable: boolean;
  detached?: boolean;
  canRestore?: boolean;
  content: string;
  imageUrl: string;
  images: PostImageItem[];
  tags?: string[];
  contentWarning?: string;
  isSensitive?: boolean;
  filteredBy?: PostFilterMatch[];
  visibility?: PostVisibility;
  author: PostAuthor | null;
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

export interface PostImageFocus {
  x: number;
  y: number;
}

export interface PostImageItem {
  url: string;
  alt: string;
  focus?: PostImageFocus;
}

export interface PollOptionItem {
  id: string;
  position: number;
  label: string;
  votesCount: number;
}

export interface PollSummary {
  id: string;
  multiple: boolean;
  expiresAt: string;
  expired: boolean;
  votesCount: number;
  votersCount: number;
  voted: boolean;
  ownOptionIds: string[];
  options: PollOptionItem[];
}

export interface CreatePollPayload {
  options: string[];
  multiple: boolean;
  durationSeconds: 3600 | 86400 | 259200 | 604800;
}

export interface PostItem {
  id: string;
  content: string;
  contentTruncated?: boolean;
  primaryPreviewUrl?: string;
  imageUrl?: string;
  images?: PostImageItem[];
  tags: string[];
  contentWarning?: string;
  isSensitive?: boolean;
  filteredBy?: PostFilterMatch[];
  mentions?: PostMentionItem[];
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
  isPinned?: boolean;
  pinOrder?: number | null;
  quotedPost?: QuotedPostSummary | null;
  repostedBy?: RepostedByMeta;
  matchedTopicTag?: string;
  replyPolicy?: ReplyPolicy;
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
  author: PostAuthor;
  createdAt: string;
  updatedAt?: string;
  editedAt?: string | null;
}

export interface PostEditHistoryItem {
  id: string;
  postId: string;
  editorId: string;
  editor: PostAuthor;
  previousContent: string;
  previousImageUrl: string;
  previousImages?: PostImageItem[];
  previousTags: string[];
  editedAt: string;
}

export type ScheduledPostStatus =
  'pending' | 'publishing' | 'published' | 'failed' | 'cancelled';

export interface ScheduledPostItem {
  id: string;
  content: string;
  imageUrl: string;
  images: PostImageItem[];
  tags: string[];
  contentWarning: string;
  isSensitive: boolean;
  quotedPostId: string | null;
  quotedPost: QuotedPostSummary | null;
  replyPolicy: ReplyPolicy;
  quotePolicy: QuotePolicy;
  visibility: PostVisibility;
  language?: PostLanguageCode | null;
  poll: CreatePollPayload | null;
  scheduledAt: string;
  status: ScheduledPostStatus;
  publishedPostId: string | null;
  errorMessage: string;
  retryCount: number;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ScheduledPostsListResponse {
  scheduledPosts: ScheduledPostItem[];
  counts: {
    pending: number;
    failed: number;
  };
  pagination: {
    limit: number;
    offset: number;
    total: number;
    hasMore: boolean;
  };
}

export interface TrendingTopicItem {
  tag: string;
  postsCount: number;
  heatScore: number;
  isFollowing?: boolean;
}

export interface RelatedTopicItem {
  tag: string;
  coOccurrenceCount: number;
  postsCount: number;
  heatScore: number;
}

export interface TopicsDirectoryResponse {
  topics: TrendingTopicItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasPrev: boolean;
    hasNext: boolean;
  };
}

export interface FollowedTopicItem {
  tag: string;
  postsCount: number;
  heatScore: number;
  followedAt: string;
  isFollowing: true;
}

export interface TopicFollowResponse {
  ok: true;
  tag: string;
  following: boolean;
  alreadyFollowing?: boolean;
  postsCount?: number;
  heatScore?: number;
  followedAt?: string;
  followedCount: number;
}

export interface RecommendedUserItem {
  id: string;
  nickname: string;
  avatarSeed: string;
  avatarUrl: string;
  bio: string;
  isOfficial?: boolean;
  officialBadge?: string;
  isPrivate?: boolean;
  followersCount: number;
  postsCount: number;
  isFollowing: boolean;
  hasRequestedFollow?: boolean;
  followsYou?: boolean;
}

export interface StarterPackCreatorItem extends RecommendedUserItem {
  topicPostsCount: number;
}

export interface StarterPackItem {
  id: string;
  tag: string;
  title: string;
  description: string;
  postsCount: number;
  heatScore: number;
  users: StarterPackCreatorItem[];
}

export interface BatchFollowResponse {
  ok: true;
  followedCount: number;
  followedUserIds: string[];
  requestedCount?: number;
  requestedUserIds?: string[];
  alreadyFollowingUserIds?: string[];
  skippedUserIds?: string[];
  followingCount: number;
}

export interface AccountSummary extends UserProfile {
  isActive: boolean;
}

export interface CommentReplyItem {
  id: string;
  commentId: string;
  postId: string;
  content: string;
  mentions?: PostMentionItem[];
  author: PostAuthor;
  replyToUser: { id: string; nickname: string } | null;
  hiddenByAuthor?: boolean;
  hiddenAt?: string | null;
  createdAt: string;
}

export interface CommentItem {
  id: string;
  content: string;
  mentions?: PostMentionItem[];
  author: PostAuthor;
  ticketEvent?: CommentTicketEvent | null;
  replies?: CommentReplyItem[];
  hiddenByAuthor?: boolean;
  hiddenAt?: string | null;
  createdAt: string;
}

export interface CommentPagination {
  totalTopLevel: number;
  hiddenTopLevelCount?: number;
  sort?: CommentSortMode;
  hasMore: boolean;
  nextCursor: string | null;
}

export interface KnownFollowerPreview {
  id: string;
  nickname: string;
  avatarSeed: string;
  avatarUrl: string;
  isOfficial?: boolean;
  officialBadge?: string;
}

export interface UserHoverCardProfile {
  id: string;
  nickname: string;
  avatarSeed: string;
  avatarUrl: string;
  bio: string;
  isOfficial?: boolean;
  officialBadge?: string;
  handle?: string;
  isPrivate?: boolean;
  postsCount: number;
  followingCount: number;
  followersCount: number;
  isFollowing: boolean;
  hasRequestedFollow?: boolean;
  followRequestStatus?: 'none' | 'pending';
  followsYou?: boolean;
  isMutualFollow?: boolean;
  knownFollowersCount?: number;
  knownFollowers?: KnownFollowerPreview[];
  isBlockedByMe?: boolean;
  hasBlockedMe?: boolean;
  privateNote?: string;
  isSelf: boolean;
}

export interface ModerationListSourceRef {
  id: string;
  name: string;
}

export interface PublicUserProfile {
  id: string;
  nickname: string;
  avatarSeed: string;
  avatarUrl: string;
  bio: string;
  bannerUrl?: string;
  links?: ProfileLink[];
  pinnedPostId?: string | null;
  pinnedPostIds?: string[];
  email?: string;
  isOfficial?: boolean;
  officialBadge?: string;
  handle?: string;
  createdAt: string;
  postsCount: number;
  mediaCount?: number;
  followingCount: number;
  followersCount: number;
  likesCount: number;
  commentsCount: number;
  repliesCount: number;
  bookmarksCount?: number;
  starterPacksCount?: number;
  featuredTags?: FeaturedTagItem[];
  isFollowing: boolean;
  hideReposts?: boolean;
  notifyOnPost?: boolean;
  canSubscribeToPosts?: boolean;
  postSubscriptionDisabledReason?: string | null;
  postSubscriptionPolicy?: PostSubscriptionPolicy;
  isPrivate?: boolean;
  hasRequestedFollow?: boolean;
  followRequestStatus?: 'none' | 'pending';
  pendingFollowRequestsCount?: number;
  followsYou?: boolean;
  isMutualFollow?: boolean;
  knownFollowersCount?: number;
  knownFollowers?: KnownFollowerPreview[];
  isBlockedByMe?: boolean;
  isDirectlyBlockedByMe?: boolean;
  blockedByModerationLists?: ModerationListSourceRef[];
  hasBlockedMe?: boolean;
  isMutedByMe?: boolean;
  isDirectlyMutedByMe?: boolean;
  mutedByModerationLists?: ModerationListSourceRef[];
  muteNotifications?: boolean;
  muteExpiresAt?: string | null;
  canMessage?: boolean;
  dmBlockedReason?: string | null;
  dmPolicy?: DmPolicy;
  privateNote?: string;
  isSelf: boolean;
}

export interface BlockedUserItem {
  id: string;
  nickname: string;
  avatarSeed: string;
  avatarUrl: string;
  bio: string;
  blockedAt: string;
}

export interface MutedUserItem {
  id: string;
  nickname: string;
  avatarSeed: string;
  avatarUrl: string;
  bio: string;
  isOfficial?: boolean;
  officialBadge?: string;
  muteNotifications: boolean;
  expiresAt: string | null;
  mutedAt: string;
}

export interface HiddenRepostAccountItem {
  id: string;
  nickname: string;
  avatarSeed: string;
  avatarUrl: string;
  bio: string;
  isOfficial?: boolean;
  officialBadge?: string;
  followedAt: string;
}

export type UserListRepliesPolicy = 'followed' | 'list' | 'none';

export interface UserListItem {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  isPinned: boolean;
  pinOrder: number;
  isExclusive: boolean;
  repliesPolicy: UserListRepliesPolicy;
  membersCount: number;
  createdAt: string;
  updatedAt: string;
  isMember?: boolean;
}

export interface BookmarkCollectionItem {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  itemsCount: number;
  createdAt: string;
  updatedAt: string;
  hasPost?: boolean;
}

export interface BookmarkActivityFilters {
  q?: string;
  tag?: string;
  author?: string;
  since?: string;
  until?: string;
  lang?: string;
  collectionId?: string;
}

export interface SavedSearchItem {
  id: string;
  query: string;
  author: string;
  since: string;
  until: string;
  lang: string;
  label: string;
  normalizedKey: string;
  createdAt: string;
  updatedAt: string;
}

export interface SaveSearchPayload {
  query?: string;
  author?: string;
  since?: string;
  until?: string;
  lang?: string;
  label?: string;
}

export interface UserListMemberItem {
  id: string;
  nickname: string;
  avatarSeed: string;
  avatarUrl: string;
  bio: string;
  isOfficial?: boolean;
  officialBadge?: string;
  addedAt: string;
}

export type MutedWordTarget = 'content' | 'tag' | 'both';
export type MutedWordActorScope = 'all' | 'exclude_following';
export type MutedWordAction = 'hide' | 'warn';
export type MutedWordContext =
  'home' | 'discover' | 'profile' | 'notifications';

export interface PostFilterMatch {
  ruleId: string;
  keyword: string;
  action: MutedWordAction;
}

export interface MutedWordItem {
  id: string;
  keyword: string;
  target: MutedWordTarget;
  actorScope: MutedWordActorScope;
  action: MutedWordAction;
  contexts: MutedWordContext[];
  muteNotifications: boolean;
  expiresAt: string | null;
  createdAt: string;
}

export interface MessageBlockState {
  isBlockedByMe: boolean;
  hasBlockedMe: boolean;
}

export type ReportTargetType =
  'post' | 'comment' | 'user' | 'message' | 'moderation_list';

export type ModerationListActionMode = 'mute' | 'block';

export interface ModerationListOwnerInfo {
  id: string;
  nickname: string;
  avatarSeed: string;
  avatarUrl: string;
  bio: string;
  isOfficial: boolean;
  officialBadge: string;
}

export interface ModerationListSubscriptionState {
  actionMode: ModerationListActionMode;
  createdAt: string;
  updatedAt: string;
}

export interface ModerationListItem {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  recommendedMode: ModerationListActionMode;
  membersCount: number;
  subscribersCount: number;
  sharePath: string;
  isOwner: boolean;
  owner: ModerationListOwnerInfo;
  subscription: ModerationListSubscriptionState | null;
  createdAt: string;
  updatedAt: string;
}

export interface ModerationListMemberItem {
  id: string;
  nickname: string;
  avatarSeed: string;
  avatarUrl: string;
  bio: string;
  isOfficial: boolean;
  officialBadge: string;
  addedAt: string;
}

export interface ModerationListLimits {
  maxOwnedLists: number;
  maxMembersPerList: number;
  maxSubscriptions: number;
}
export type ReportStatus = 'pending' | 'resolved' | 'dismissed';
export type ReportReasonCategory =
  | 'spam'
  | 'harassment'
  | 'hate_speech'
  | 'misinformation'
  | 'inappropriate'
  | 'impersonation'
  | 'other';

export interface FollowUserItem {
  id: string;
  nickname: string;
  avatarSeed: string;
  avatarUrl: string;
  bio: string;
  isOfficial?: boolean;
  officialBadge?: string;
  isPrivate?: boolean;
  isFollowing: boolean;
  followsYou?: boolean;
  hasRequestedFollow?: boolean;
  followedAt: string;
}

export type PostInteractionTab = 'likes' | 'reposts' | 'quotes';

export interface PostInteractionUserItem {
  id: string;
  nickname: string;
  avatarSeed: string;
  avatarUrl: string;
  bio: string;
  isOfficial?: boolean;
  officialBadge?: string;
  isPrivate?: boolean;
  isFollowing: boolean;
  followsYou?: boolean;
  hasRequestedFollow?: boolean;
  interactedAt: string;
}

export interface PostQuoteInteractionItem extends PostItem {
  isDetached: boolean;
}

export interface PaginatedInteractionResponse<T> {
  items: T[];
  total: number;
  hasMore: boolean;
}

export interface CommentActivityItem {
  id: string;
  postId: string;
  postContentPreview: string;
  postContentWarning?: string;
  postIsSensitive?: boolean;
  content: string;
  author: PostAuthor;
  createdAt: string;
}

export interface ReplyActivityItem {
  id: string;
  commentId: string;
  postId: string;
  postContentPreview: string;
  postContentWarning?: string;
  postIsSensitive?: boolean;
  parentCommentContent: string;
  content: string;
  direction: 'sent' | 'received';
  author: PostAuthor;
  replyToUser: { id: string; nickname: string } | null;
  createdAt: string;
}

export type ShareChannel = 'copy_link' | 'copy_text' | 'external' | 'embed';

export interface ShareRecipientItem {
  id: string;
  nickname: string;
  avatarSeed: string;
  avatarUrl: string;
  bio: string;
  isOfficial: boolean;
  officialBadge?: string;
  isFollowing: boolean;
  isFollower: boolean;
  isMutualFollow: boolean;
  hasConversation: boolean;
  canMessage?: boolean;
  dmBlockedReason?: string | null;
}

export interface SharedPostSummary {
  id: string;
  unavailable: boolean;
  contentPreview: string;
  imageUrl: string;
  contentWarning?: string;
  isSensitive?: boolean;
  author: PostAuthor | null;
  createdAt: string | null;
}

export interface DmReactionItem {
  emoji: string;
  count: number;
  reactedByMe: boolean;
}

export interface ConversationItem {
  peer: {
    id: string;
    nickname: string;
    avatarSeed: string;
    avatarUrl: string;
    bio: string;
  };
  lastMessage: {
    id: string;
    senderId: string;
    content: string;
    imagesCount?: number;
    sharedPostId?: string | null;
    recalledAt?: string | null;
    createdAt: string;
  };
  unreadCount: number;
  requestStatus?: DmRequestStatus;
  muted?: boolean;
}

export interface DirectMessageItem {
  id: string;
  senderId: string;
  receiverId: string;
  content: string;
  images?: string[];
  sharedPost?: SharedPostSummary | null;
  recalledAt?: string | null;
  reactions?: DmReactionItem[];
  isRead: boolean;
  createdAt: string;
}

export interface DmSearchMessageItem {
  id: string;
  peer: {
    id: string;
    nickname: string;
    avatarSeed: string;
    avatarUrl: string;
    bio: string;
  };
  senderId: string;
  receiverId: string;
  content: string;
  imagesCount: number;
  sharedPostId: string | null;
  createdAt: string;
  requestStatus?: DmRequestStatus;
  muted?: boolean;
}

export interface DmSearchResponse {
  query: string;
  terms: string[];
  box: DmConversationBox | null;
  peerId: string | null;
  conversations: ConversationItem[];
  messages: DmSearchMessageItem[];
  hasMore: boolean;
  nextCursor: string | null;
}

export type NotificationType =
  | 'comment'
  | 'like'
  | 'follow'
  | 'follow_request'
  | 'mention'
  | 'repost'
  | 'quote'
  | 'new_post'
  | 'poll'
  | 'post_edit';

export interface UnreadByType {
  comment: number;
  like: number;
  follow: number;
  follow_request: number;
  mention: number;
  repost: number;
  quote: number;
  new_post: number;
  poll: number;
  post_edit: number;
}

export type NotificationFilterAction = 'accept' | 'filter' | 'drop';

export type NotificationFilteredReason =
  'not_following' | 'not_follower' | 'new_account' | 'no_avatar';

export interface NotificationPreferences {
  like: boolean;
  comment: boolean;
  mention: boolean;
  repost: boolean;
  quote: boolean;
  follow: boolean;
  newPost: boolean;
  poll: boolean;
  postEdit: boolean;
  onlyFromFollowing: boolean;
  forNotFollowing: NotificationFilterAction;
  forNotFollowers: NotificationFilterAction;
  forNewAccounts: NotificationFilterAction;
  forNoAvatar: NotificationFilterAction;
}

export type NotificationActorSummary = PostAuthor & {
  bio?: string;
  latestCreatedAt?: string;
};

export interface NotificationItem {
  id: string;
  groupKey?: string;
  type: NotificationType;
  isRead: boolean;
  contentPreview: string;
  createdAt: string;
  latestCreatedAt?: string;
  filteredReason?: NotificationFilteredReason | null;
  followRequestStatus?: 'pending' | 'approved' | 'resolved';
  actor: NotificationActorSummary;
  actors?: NotificationActorSummary[];
  actorCount?: number;
  notificationCount?: number;
  notificationIds?: string[];
  hasMoreActors?: boolean;
  post: {
    id: string;
    contentPreview: string;
    imageUrl: string;
    contentWarning?: string;
    isSensitive?: boolean;
    threadRootId?: string | null;
    threadCount?: number;
  } | null;
  isThreadMuted?: boolean;
  commentId: string | null;
}

export interface FollowRequestItem {
  requesterId: string;
  createdAt: string;
  user: PostAuthor & { bio?: string };
}

export interface MutedThreadItem {
  rootPostId: string;
  mutedAt: string;
  contentPreview: string;
  imageUrl: string;
  contentWarning?: string;
  isSensitive?: boolean;
  threadCount: number;
  postCreatedAt: string;
  author: PostAuthor;
}

export interface MuteThreadResponse {
  ok: true;
  rootPostId: string;
  isThreadMuted: boolean;
  unreadCount: number;
  unreadByType: UnreadByType;
}

export interface MutedThreadsListResponse {
  threads: MutedThreadItem[];
  total: number;
  hasMore: boolean;
}

export type ApiErrorKind =
  'unauthorized' | 'timeout' | 'offline' | 'network' | 'aborted' | 'server';

export type SessionScope = 'community' | 'admin';

export interface UnauthorizedEvent {
  scope: SessionScope;
  url: string;
  message: string;
  timestamp: number;
}

type UnauthorizedListener = (event: UnauthorizedEvent) => void;

const DEFAULT_REQUEST_TIMEOUT_MS = 15_000;
export const UPLOAD_REQUEST_TIMEOUT_MS = 60_000;
const UNAUTHORIZED_DEDUP_WINDOW_MS = 2_000;

const UNAUTHORIZED_SKIP_PATHS = new Set([
  '/api/auth/me',
  '/api/auth/send-code',
  '/api/auth/verify-code',
  '/api/auth/accounts',
  '/api/auth/logout',
  '/api/admin/me',
  '/api/admin/login',
  '/api/admin/logout',
]);

const unauthorizedListeners: Record<SessionScope, Set<UnauthorizedListener>> = {
  community: new Set(),
  admin: new Set(),
};

const lastUnauthorizedAt: Record<SessionScope, number> = {
  community: 0,
  admin: 0,
};

function normalizeApiPathname(url: string): string {
  try {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      return new URL(url).pathname;
    }
    const qIdx = url.indexOf('?');
    return qIdx >= 0 ? url.slice(0, qIdx) : url;
  } catch {
    return url;
  }
}

function resolveSessionScope(pathname: string): SessionScope {
  return pathname === '/api/admin' || pathname.startsWith('/api/admin/')
    ? 'admin'
    : 'community';
}

export function subscribeUnauthorized(
  scope: SessionScope,
  listener: UnauthorizedListener,
): () => void {
  unauthorizedListeners[scope].add(listener);
  return () => {
    unauthorizedListeners[scope].delete(listener);
  };
}

export function resetUnauthorizedThrottle(scope?: SessionScope): void {
  if (scope) {
    lastUnauthorizedAt[scope] = 0;
    return;
  }
  lastUnauthorizedAt.community = 0;
  lastUnauthorizedAt.admin = 0;
}

function dispatchUnauthorizedEvent(url: string, message: string): void {
  const pathname = normalizeApiPathname(url);
  if (UNAUTHORIZED_SKIP_PATHS.has(pathname)) {
    return;
  }
  const scope = resolveSessionScope(pathname);
  const now = Date.now();
  if (now - lastUnauthorizedAt[scope] < UNAUTHORIZED_DEDUP_WINDOW_MS) {
    return;
  }
  lastUnauthorizedAt[scope] = now;
  const event: UnauthorizedEvent = {
    scope,
    url: pathname,
    message,
    timestamp: now,
  };
  for (const listener of unauthorizedListeners[scope]) {
    try {
      listener(event);
    } catch (err) {
      console.error('Unauthorized listener error:', err);
    }
  }
}

export class ApiError extends Error {
  status: number;
  kind: ApiErrorKind;
  data?: Record<string, unknown>;
  constructor(
    status: number,
    message: string,
    kind?: ApiErrorKind,
    data?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.kind = kind ?? (status === 401 ? 'unauthorized' : 'server');
    this.data = data;
  }
}

export interface UserStarterPackCreator {
  id: string;
  nickname: string;
  avatarSeed: string;
  avatarUrl: string;
  bio: string;
  isOfficial?: boolean;
  officialBadge?: string;
}

export interface UserStarterPackPreviewMember {
  id: string;
  nickname: string;
  avatarSeed: string;
  avatarUrl: string;
}

export interface UserStarterPackMember {
  id: string;
  nickname: string;
  avatarSeed: string;
  avatarUrl: string;
  bio: string;
  followersCount: number;
  isPrivate: boolean;
  isOfficial?: boolean;
  officialBadge?: string;
  addedAt: string;
  isSelf: boolean;
  isFollowing: boolean;
  hasRequestedFollow: boolean;
  followsYou: boolean;
}

export interface UserStarterPackItem {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  membersCount: number;
  createdAt: string;
  updatedAt: string;
  isOwner: boolean;
  creator: UserStarterPackCreator;
  previewMembers?: UserStarterPackPreviewMember[];
}

export interface StarterPackFollowAllResponse extends BatchFollowResponse {
  packId: string;
  alreadyFollowingCount: number;
  skippedCount: number;
}

export interface StarterPacksDirectoryResponse {
  packs: UserStarterPackItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasPrev: boolean;
    hasNext: boolean;
  };
}

export interface RequestJsonInit extends RequestInit {
  timeoutMs?: number;
  skipUnauthorizedEvent?: boolean;
}

export async function requestJson<T>(
  url: string,
  init?: RequestJsonInit,
): Promise<T> {
  const {
    timeoutMs: explicitTimeoutMs,
    skipUnauthorizedEvent = false,
    signal: externalSignal,
    ...fetchInit
  } = init ?? {};

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new ApiError(0, '当前处于离线状态，请检查网络连接后重试', 'offline');
  }

  const isFormData = fetchInit.body instanceof FormData;
  const timeoutMs =
    explicitTimeoutMs ??
    (isFormData ? UPLOAD_REQUEST_TIMEOUT_MS : DEFAULT_REQUEST_TIMEOUT_MS);

  const controller = new AbortController();
  let timedOut = false;
  let timeoutId: ReturnType<typeof setTimeout> | null = null;

  const onExternalAbort = () => {
    controller.abort(externalSignal?.reason);
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      throw new ApiError(0, '请求已取消', 'aborted');
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  if (timeoutMs > 0) {
    timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
  }

  let res: Response;
  try {
    res = await fetch(url, {
      credentials: 'include',
      ...fetchInit,
      signal: controller.signal,
      headers: {
        ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
        ...fetchInit.headers,
      },
    });
  } catch (err) {
    if (err instanceof ApiError) {
      throw err;
    }
    if (timedOut) {
      throw new ApiError(0, '请求超时，请检查网络连接后重试', 'timeout');
    }
    if (externalSignal?.aborted) {
      throw new ApiError(0, '请求已取消', 'aborted');
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new ApiError(
        0,
        '当前处于离线状态，请检查网络连接后重试',
        'offline',
      );
    }
    throw new ApiError(0, '网络连接异常，请稍后重试', 'network');
  } finally {
    if (timeoutId !== null) {
      clearTimeout(timeoutId);
      timeoutId = null;
    }
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const message =
      typeof data.error === 'string' ? data.error : `请求失败 (${res.status})`;
    if (res.status === 401) {
      if (!skipUnauthorizedEvent) {
        dispatchUnauthorizedEvent(url, message);
      }
      throw new ApiError(401, message, 'unauthorized', data);
    }
    throw new ApiError(res.status, message, 'server', data);
  }
  return data as T;
}

export interface UploadImageOptions {
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
  timeoutMs?: number;
  skipUnauthorizedEvent?: boolean;
}

export interface UploadedImageResponse {
  ok: true;
  id: string;
  url: string;
  mimeType: string;
  sizeBytes: number;
}

function isUploadedImageResponse(
  value: unknown,
): value is UploadedImageResponse {
  if (!value || typeof value !== 'object') {
    return false;
  }
  return (
    'ok' in value &&
    value.ok === true &&
    'id' in value &&
    typeof value.id === 'string' &&
    'url' in value &&
    typeof value.url === 'string' &&
    'mimeType' in value &&
    typeof value.mimeType === 'string' &&
    'sizeBytes' in value &&
    typeof value.sizeBytes === 'number'
  );
}

export function uploadImageWithXhr(
  file: File,
  options?: UploadImageOptions,
): Promise<UploadedImageResponse> {
  const {
    onProgress,
    signal,
    timeoutMs = UPLOAD_REQUEST_TIMEOUT_MS,
    skipUnauthorizedEvent = false,
  } = options ?? {};

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return Promise.reject(
      new ApiError(0, '当前处于离线状态，请检查网络连接后重试', 'offline'),
    );
  }

  if (signal?.aborted) {
    return Promise.reject(new ApiError(0, '请求已取消', 'aborted'));
  }

  return new Promise<UploadedImageResponse>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let settled = false;
    let timedOut = false;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    const cleanup = () => {
      if (timeoutId !== null) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }
      if (signal) {
        signal.removeEventListener('abort', onExternalAbort);
      }
    };

    const settleResolve = (value: UploadedImageResponse) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(value);
    };

    const settleReject = (err: ApiError) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    };

    const onExternalAbort = () => {
      try {
        xhr.abort();
      } catch {
        // Ignore abort errors from already-closed XHR
      }
      settleReject(new ApiError(0, '请求已取消', 'aborted'));
    };

    if (signal) {
      signal.addEventListener('abort', onExternalAbort, { once: true });
    }

    if (timeoutMs > 0) {
      timeoutId = setTimeout(() => {
        timedOut = true;
        try {
          xhr.abort();
        } catch {
          // Ignore abort errors
        }
        settleReject(
          new ApiError(0, '请求超时，请检查网络连接后重试', 'timeout'),
        );
      }, timeoutMs);
    }

    xhr.open('POST', '/api/uploads', true);
    xhr.withCredentials = true;

    if (xhr.upload && onProgress) {
      xhr.upload.onprogress = (event) => {
        if (settled) return;
        if (event.lengthComputable && event.total > 0) {
          const percent = Math.min(
            100,
            Math.max(0, Math.round((event.loaded / event.total) * 100)),
          );
          onProgress(percent);
        }
      };
    }

    xhr.onload = () => {
      let data: Record<string, unknown> = {};
      if (xhr.responseText) {
        try {
          const parsed: unknown = JSON.parse(xhr.responseText);
          if (parsed && typeof parsed === 'object') {
            data = parsed as Record<string, unknown>;
          }
        } catch {
          data = {};
        }
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        if (!isUploadedImageResponse(data)) {
          settleReject(new ApiError(xhr.status, '上传响应格式无效', 'server'));
          return;
        }
        settleResolve(data);
        return;
      }

      const message =
        typeof data.error === 'string'
          ? data.error
          : `请求失败 (${xhr.status})`;
      if (xhr.status === 401) {
        if (!skipUnauthorizedEvent) {
          dispatchUnauthorizedEvent('/api/uploads', message);
        }
        settleReject(new ApiError(401, message, 'unauthorized'));
        return;
      }
      settleReject(new ApiError(xhr.status, message, 'server'));
    };

    xhr.onerror = () => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        settleReject(
          new ApiError(0, '当前处于离线状态，请检查网络连接后重试', 'offline'),
        );
        return;
      }
      settleReject(new ApiError(0, '网络连接异常，请稍后重试', 'network'));
    };

    xhr.onabort = () => {
      if (timedOut) {
        settleReject(
          new ApiError(0, '请求超时，请检查网络连接后重试', 'timeout'),
        );
        return;
      }
      settleReject(new ApiError(0, '请求已取消', 'aborted'));
    };

    xhr.ontimeout = () => {
      settleReject(
        new ApiError(0, '请求超时，请检查网络连接后重试', 'timeout'),
      );
    };

    const form = new FormData();
    form.append('file', file);
    try {
      xhr.send(form);
    } catch {
      settleReject(new ApiError(0, '网络连接异常，请稍后重试', 'network'));
    }
  });
}

export const api = {
  // Auth
  me: () =>
    requestJson<{ authenticated: boolean; user: UserProfile | null }>(
      '/api/auth/me',
    ),

  sendCode: (email: string) =>
    requestJson<{
      ok: true;
      expiresInSeconds: number;
      deliveryMode: 'resend' | 'dev_fallback';
      devCode?: string;
    }>('/api/auth/send-code', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),

  verifyCode: (payload: { email: string; code: string; nickname?: string }) =>
    requestJson<{
      ok: true;
      isNewUser: boolean;
      reactivated?: boolean;
      user: UserProfile;
    }>('/api/auth/verify-code', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  logout: (payload?: { userId?: string; all?: boolean }) =>
    requestJson<{
      ok: true;
      activeUser: UserProfile | null;
      accounts: AccountSummary[];
    }>('/api/auth/logout', {
      method: 'POST',
      ...(payload ? { body: JSON.stringify(payload) } : {}),
    }),

  listAccounts: () =>
    requestJson<{ activeUserId: string | null; accounts: AccountSummary[] }>(
      '/api/auth/accounts',
    ),

  switchAccount: (userId: string) =>
    requestJson<{ ok: true; user: UserProfile; accounts: AccountSummary[] }>(
      '/api/auth/switch',
      {
        method: 'POST',
        body: JSON.stringify({ userId }),
      },
    ),

  updateProfile: (payload: {
    nickname?: string;
    bio?: string;
    avatarUrl?: string;
    bannerUrl?: string;
    links?: ProfileLink[];
  }) =>
    requestJson<{
      ok: true;
      user: UserProfile;
      verificationResults?: ProfileLinkVerificationResult[];
      summary?: ProfileLinkVerificationSummary;
    }>('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  verifyProfileLinks: () =>
    requestJson<{
      ok: true;
      user: UserProfile;
      verificationResults: ProfileLinkVerificationResult[];
      summary: ProfileLinkVerificationSummary;
    }>('/api/auth/profile/links/verify', {
      method: 'POST',
    }),

  // Account Security Center
  listSessions: () =>
    requestJson<{ sessions: ActiveSessionItem[] }>('/api/auth/sessions'),

  revokeSession: (sessionId: string) =>
    requestJson<{ ok: true; revokedSessionId: string }>(
      `/api/auth/sessions/${encodeURIComponent(sessionId)}`,
      { method: 'DELETE' },
    ),

  revokeOtherSessions: () =>
    requestJson<{ ok: true; revokedCount: number }>(
      '/api/auth/sessions/revoke-others',
      { method: 'POST' },
    ),

  sendChangeEmailCurrentCode: () =>
    requestJson<OtpSendResponse>('/api/auth/email/send-current-code', {
      method: 'POST',
    }),

  sendChangeEmailNewCode: (payload: {
    newEmail: string;
    currentCode: string;
  }) =>
    requestJson<OtpSendResponse>('/api/auth/email/send-new-code', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  confirmChangeEmail: (payload: {
    newEmail: string;
    currentCode: string;
    newCode: string;
  }) =>
    requestJson<{
      ok: true;
      user: UserProfile;
      revokedOtherSessionsCount: number;
    }>('/api/auth/email/confirm', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deactivateAccount: () =>
    requestJson<AccountClosedResponse>('/api/auth/deactivate', {
      method: 'POST',
    }),

  sendDeleteAccountCode: () =>
    requestJson<OtpSendResponse>('/api/auth/delete/send-code', {
      method: 'POST',
    }),

  confirmDeleteAccount: (payload: {
    code: string;
    confirmAcknowledge: boolean;
  }) =>
    requestJson<AccountClosedResponse>('/api/auth/delete/confirm', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Users & Social
  searchMentionCandidates: (q = '', limit = 8) => {
    const sp = new URLSearchParams();
    if (q) sp.set('q', q);
    sp.set('limit', String(limit));
    return requestJson<{ users: MentionCandidateItem[] }>(
      `/api/users/mention-candidates?${sp.toString()}`,
    );
  },

  getUserProfile: (userId: string) =>
    requestJson<{ user: PublicUserProfile }>(
      `/api/users/${encodeURIComponent(userId)}`,
    ),

  getUserHoverCard: (userId: string) =>
    requestJson<{ user: UserHoverCardProfile }>(
      `/api/users/${encodeURIComponent(userId)}/card`,
    ),

  updateUserPrivateNote: (userId: string, note: string) =>
    requestJson<{ ok: true; privateNote: string }>(
      `/api/users/${encodeURIComponent(userId)}/note`,
      {
        method: 'PUT',
        body: JSON.stringify({ note }),
      },
    ),

  getMyFeaturedTags: () =>
    requestJson<{
      featuredTags: FeaturedTagItem[];
      maxLimit: number;
    }>('/api/users/me/featured-tags'),

  getFeaturedTagSuggestions: (limit = 12) =>
    requestJson<{
      suggestions: FeaturedTagSuggestionItem[];
    }>(`/api/users/me/featured-tags/suggestions?limit=${limit}`),

  addFeaturedTag: (tag: string) =>
    requestJson<{
      ok: true;
      featuredTag: FeaturedTagItem | null;
      featuredTags: FeaturedTagItem[];
    }>('/api/users/me/featured-tags', {
      method: 'POST',
      body: JSON.stringify({ tag }),
    }),

  removeFeaturedTag: (tag: string) =>
    requestJson<{
      ok: true;
      featuredTags: FeaturedTagItem[];
    }>(`/api/users/me/featured-tags/${encodeURIComponent(tag)}`, {
      method: 'DELETE',
    }),

  reorderFeaturedTags: (tags: string[]) =>
    requestJson<{
      ok: true;
      featuredTags: FeaturedTagItem[];
    }>('/api/users/me/featured-tags/order', {
      method: 'PUT',
      body: JSON.stringify({ tags }),
    }),

  toggleFollow: (userId: string) =>
    requestJson<{
      ok: true;
      following: boolean;
      requested?: boolean;
      followRequestStatus?: 'none' | 'pending';
      followersCount: number;
      followingCount: number;
    }>(`/api/users/${encodeURIComponent(userId)}/follow`, {
      method: 'POST',
    }),

  cancelFollowRequest: (userId: string) =>
    requestJson<{
      ok: true;
      requested: false;
      followRequestStatus: 'none';
    }>(`/api/users/${encodeURIComponent(userId)}/follow-request`, {
      method: 'DELETE',
    }),

  updateAccountPrivacy: (payload: {
    isPrivate?: boolean;
    pendingAction?: 'keep' | 'approve_all';
    postSubscriptionPolicy?: PostSubscriptionPolicy;
  }) =>
    requestJson<{
      ok: true;
      isPrivate: boolean;
      postSubscriptionPolicy: PostSubscriptionPolicy;
      approvedCount: number;
      pendingFollowRequestsCount: number;
      followersCount: number;
    }>('/api/users/me/privacy', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  getPostCleanupPolicy: () =>
    requestJson<{
      ok: true;
      policy: PostCleanupPolicy;
    }>('/api/users/me/post-cleanup-policy'),

  updatePostCleanupPolicy: (payload: PostCleanupPolicyInput) =>
    requestJson<{
      ok: true;
      policy: PostCleanupPolicy;
    }>('/api/users/me/post-cleanup-policy', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  previewPostCleanupPolicy: (payload: PostCleanupPolicyRules) =>
    requestJson<{ ok: true } & PostCleanupPreviewResult>(
      '/api/users/me/post-cleanup-policy/preview',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),

  updateAccessibilityPreferences: (payload: { requireAltText: boolean }) =>
    requestJson<{
      ok: true;
      requireAltText: boolean;
    }>('/api/users/me/accessibility', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  updateLanguagePreferences: (payload: {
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
    }),

  updateFeedPreferences: (payload: {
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
    }),

  updateCommentPreferences: (payload: {
    defaultCommentSort: CommentSortMode;
  }) =>
    requestJson<{
      ok: true;
      defaultCommentSort: CommentSortMode;
    }>('/api/users/me/comment-preferences', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  listHiddenRepostAccounts: (limit = 50, offset = 0) =>
    requestJson<{
      accounts: HiddenRepostAccountItem[];
      total: number;
    }>(`/api/users/me/hidden-repost-accounts?limit=${limit}&offset=${offset}`),

  listPostSubscriptions: (limit = 50, offset = 0) =>
    requestJson<{
      accounts: PostSubscribedAccountItem[];
      total: number;
    }>(`/api/users/me/post-subscriptions?limit=${limit}&offset=${offset}`),

  updatePostSubscription: (userId: string, enabled: boolean) =>
    requestJson<{
      ok: true;
      targetId: string;
      notifyOnPost: boolean;
    }>(`/api/users/${encodeURIComponent(userId)}/post-subscription`, {
      method: 'PUT',
      body: JSON.stringify({ enabled }),
    }),

  updateFollowPreferences: (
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
    }),

  listFollowRequests: (limit = 30, offset = 0) =>
    requestJson<{
      requests: FollowRequestItem[];
      total: number;
    }>(`/api/users/me/follow-requests?limit=${limit}&offset=${offset}`),

  approveFollowRequest: (requesterId: string) =>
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
    ),

  rejectFollowRequest: (requesterId: string) =>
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
    ),

  followUsersBatch: (userIds: string[]) =>
    requestJson<BatchFollowResponse>('/api/users/follow-batch', {
      method: 'POST',
      body: JSON.stringify({ userIds }),
    }),

  getFollows: (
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
    }>(`/api/users/${encodeURIComponent(userId)}/follows?${params.toString()}`);
  },

  getKnownFollowers: (userId: string, limit = 30, offset = 0) =>
    requestJson<{
      users: FollowUserItem[];
      total: number;
    }>(
      `/api/users/${encodeURIComponent(userId)}/known-followers?limit=${limit}&offset=${offset}`,
    ),

  getUserActivity: <T = PostItem | CommentActivityItem | ReplyActivityItem>(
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
  },

  // Discover
  getDiscoverTopics: (limit = 6) =>
    requestJson<{ topics: TrendingTopicItem[] }>(
      `/api/discover/topics?limit=${limit}`,
    ),

  getTopicsDirectory: (page = 1, limit = 24) =>
    requestJson<TopicsDirectoryResponse>(
      `/api/discover/topics/directory?page=${page}&limit=${limit}`,
    ),

  // Topic Follow & Related Topics
  getRelatedTopics: (tag: string, limit = 8) =>
    requestJson<{
      tag: string;
      topics: RelatedTopicItem[];
    }>(`/api/topics/${encodeURIComponent(tag)}/related?limit=${limit}`),

  getFollowedTopics: (limit = 100, offset = 0) =>
    requestJson<{
      topics: FollowedTopicItem[];
      total: number;
      maxLimit: number;
    }>(`/api/topics/following?limit=${limit}&offset=${offset}`),

  followTopic: (tag: string) =>
    requestJson<TopicFollowResponse>(
      `/api/topics/${encodeURIComponent(tag)}/follow`,
      { method: 'POST' },
    ),

  unfollowTopic: (tag: string) =>
    requestJson<TopicFollowResponse>(
      `/api/topics/${encodeURIComponent(tag)}/follow`,
      { method: 'DELETE' },
    ),

  getRecommendedUsers: (limit = 5) =>
    requestJson<{ users: RecommendedUserItem[] }>(
      `/api/discover/recommended-users?limit=${limit}`,
    ),

  getStarterPacks: (params?: { limit?: number; usersPerPack?: number }) => {
    const sp = new URLSearchParams();
    if (params?.limit !== undefined) sp.set('limit', String(params.limit));
    if (params?.usersPerPack !== undefined) {
      sp.set('usersPerPack', String(params.usersPerPack));
    }
    const qs = sp.toString();
    return requestJson<{ packs: StarterPackItem[] }>(
      `/api/discover/starter-packs${qs ? `?${qs}` : ''}`,
    );
  },

  // User Starter Packs (independent public shareable packs)
  getStarterPacksDirectory: (page = 1, limit = 24) => {
    const sp = new URLSearchParams();
    sp.set('page', String(page));
    sp.set('limit', String(limit));
    return requestJson<StarterPacksDirectoryResponse>(
      `/api/starter-packs/directory?${sp.toString()}`,
      { skipUnauthorizedEvent: true },
    );
  },

  listUserStarterPacks: (userId?: string) => {
    const qs = userId ? `?userId=${encodeURIComponent(userId)}` : '';
    return requestJson<{
      packs: UserStarterPackItem[];
      total: number;
      maxPacksPerUser: number;
    }>(`/api/starter-packs${qs}`, { skipUnauthorizedEvent: true });
  },

  getUserStarterPack: (packId: string) =>
    requestJson<{
      pack: UserStarterPackItem;
      members: UserStarterPackMember[];
    }>(`/api/starter-packs/${encodeURIComponent(packId)}`, {
      skipUnauthorizedEvent: true,
    }),

  createUserStarterPack: (data: {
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
    }),

  updateUserStarterPack: (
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
    }),

  deleteUserStarterPack: (packId: string) =>
    requestJson<{ ok: true; id: string }>(
      `/api/starter-packs/${encodeURIComponent(packId)}`,
      { method: 'DELETE' },
    ),

  addStarterPackMember: (packId: string, userId: string) =>
    requestJson<{
      ok: true;
      added: boolean;
      member: UserStarterPackMember | null;
      membersCount: number;
    }>(`/api/starter-packs/${encodeURIComponent(packId)}/members`, {
      method: 'POST',
      body: JSON.stringify({ userId }),
    }),

  removeStarterPackMember: (packId: string, userId: string) =>
    requestJson<{
      ok: true;
      removed: boolean;
      membersCount: number;
    }>(
      `/api/starter-packs/${encodeURIComponent(packId)}/members/${encodeURIComponent(userId)}`,
      { method: 'DELETE' },
    ),

  followAllStarterPack: (packId: string) =>
    requestJson<StarterPackFollowAllResponse>(
      `/api/starter-packs/${encodeURIComponent(packId)}/follow-all`,
      { method: 'POST' },
    ),

  // Posts
  listPosts: (params: {
    q?: string;
    tag?: string;
    author?: string;
    since?: string;
    until?: string;
    lang?: string;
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
  },

  getPost: (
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
  },

  getPostComments: (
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
  },

  createPost: (payload: {
    content: string;
    imageUrl?: string;
    images?: Array<{ url: string; alt?: string; focus?: PostImageFocus }>;
    tags?: string[];
    contentWarning?: string;
    isSensitive?: boolean;
    quotedPostId?: string;
    replyPolicy?: ReplyPolicy;
    quotePolicy?: QuotePolicy;
    visibility?: PostVisibility;
    language?: PostLanguageCode | null;
    poll?: CreatePollPayload;
  }) =>
    requestJson<{ ok: true; post: PostItem }>('/api/posts', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listScheduledPosts: (params?: {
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
  },

  createScheduledPost: (payload: {
    scheduledAt: string;
    content: string;
    imageUrl?: string;
    images?: Array<{ url: string; alt?: string; focus?: PostImageFocus }>;
    tags?: string[];
    contentWarning?: string;
    isSensitive?: boolean;
    quotedPostId?: string;
    replyPolicy?: ReplyPolicy;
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
    ),

  updateScheduledPost: (
    id: string,
    payload: {
      scheduledAt?: string;
      content?: string;
      imageUrl?: string;
      images?: Array<{ url: string; alt?: string; focus?: PostImageFocus }>;
      tags?: string[];
      contentWarning?: string;
      isSensitive?: boolean;
      quotedPostId?: string | null;
      replyPolicy?: ReplyPolicy;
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
    ),

  deleteScheduledPost: (id: string) =>
    requestJson<{ ok: true; id: string }>(
      `/api/scheduled-posts/${encodeURIComponent(id)}`,
      {
        method: 'DELETE',
      },
    ),

  publishScheduledPostNow: (id: string) =>
    requestJson<{ ok: true; postId: string }>(
      `/api/scheduled-posts/${encodeURIComponent(id)}/publish-now`,
      {
        method: 'POST',
      },
    ),

  createThread: (payload: {
    posts: Array<{
      content: string;
      imageUrl?: string;
      images?: Array<{ url: string; alt?: string; focus?: PostImageFocus }>;
      tags?: string[];
      contentWarning?: string;
      isSensitive?: boolean;
      quotedPostId?: string;
      language?: PostLanguageCode | null;
      poll?: CreatePollPayload;
    }>;
    replyPolicy?: ReplyPolicy;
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
    }),

  votePostPoll: (id: string, optionIds: string[]) =>
    requestJson<{ ok: true; poll: PollSummary }>(
      `/api/posts/${encodeURIComponent(id)}/poll/vote`,
      {
        method: 'POST',
        body: JSON.stringify({ optionIds }),
      },
    ),

  updatePost: (
    id: string,
    payload: {
      content: string;
      imageUrl?: string;
      images?: PostImageItem[];
      tags?: string[];
      contentWarning?: string;
      isSensitive?: boolean;
      replyPolicy?: ReplyPolicy;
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
    ),

  getPostLikes: (id: string, options?: { limit?: number; offset?: number }) => {
    const params = new URLSearchParams();
    if (options?.limit !== undefined)
      params.set('limit', String(options.limit));
    if (options?.offset !== undefined) {
      params.set('offset', String(options.offset));
    }
    const qs = params.toString();
    return requestJson<PaginatedInteractionResponse<PostInteractionUserItem>>(
      `/api/posts/${encodeURIComponent(id)}/likes${qs ? `?${qs}` : ''}`,
    );
  },

  getPostReposts: (
    id: string,
    options?: { limit?: number; offset?: number },
  ) => {
    const params = new URLSearchParams();
    if (options?.limit !== undefined)
      params.set('limit', String(options.limit));
    if (options?.offset !== undefined) {
      params.set('offset', String(options.offset));
    }
    const qs = params.toString();
    return requestJson<PaginatedInteractionResponse<PostInteractionUserItem>>(
      `/api/posts/${encodeURIComponent(id)}/reposts${qs ? `?${qs}` : ''}`,
    );
  },

  getPostQuotes: (
    id: string,
    options?: { limit?: number; offset?: number },
  ) => {
    const params = new URLSearchParams();
    if (options?.limit !== undefined)
      params.set('limit', String(options.limit));
    if (options?.offset !== undefined) {
      params.set('offset', String(options.offset));
    }
    const qs = params.toString();
    return requestJson<PaginatedInteractionResponse<PostQuoteInteractionItem>>(
      `/api/posts/${encodeURIComponent(id)}/quotes${qs ? `?${qs}` : ''}`,
    );
  },

  detachQuote: (quotedPostId: string, quotingPostId: string) =>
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
    ),

  restoreQuote: (quotedPostId: string, quotingPostId: string) =>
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
    ),

  getPostHistory: (id: string, limit = 20) =>
    requestJson<{
      postId: string;
      editedAt: string | null;
      contentWarning?: string;
      isSensitive?: boolean;
      currentContent?: string;
      currentTags?: string[];
      currentImages?: PostImageItem[];
      history: PostEditHistoryItem[];
    }>(`/api/posts/${encodeURIComponent(id)}/history?limit=${limit}`),

  deletePost: (id: string) =>
    requestJson<{ ok: true }>(`/api/posts/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  toggleLike: (id: string) =>
    requestJson<{ ok: true; liked: boolean; likesCount: number }>(
      `/api/posts/${encodeURIComponent(id)}/like`,
      { method: 'POST' },
    ),

  recordPostView: (id: string) =>
    requestJson<{ ok: true; viewsCount: number }>(
      `/api/posts/${encodeURIComponent(id)}/view`,
      { method: 'POST' },
    ),

  toggleBookmark: (id: string) =>
    requestJson<{ ok: true; bookmarked: boolean; bookmarksCount: number }>(
      `/api/posts/${encodeURIComponent(id)}/bookmark`,
      { method: 'POST' },
    ),

  repostPost: (id: string) =>
    requestJson<{
      ok: true;
      reposted: boolean;
      repostsCount: number;
      quotesCount: number;
    }>(`/api/posts/${encodeURIComponent(id)}/repost`, { method: 'POST' }),

  unrepostPost: (id: string) =>
    requestJson<{
      ok: true;
      reposted: boolean;
      repostsCount: number;
      quotesCount: number;
    }>(`/api/posts/${encodeURIComponent(id)}/repost`, { method: 'DELETE' }),

  sharePost: (id: string, channel?: ShareChannel) =>
    requestJson<{
      ok: true;
      sharesCount: number;
      sharePath: string;
      channel: ShareChannel;
    }>(`/api/posts/${encodeURIComponent(id)}/share`, {
      method: 'POST',
      ...(channel ? { body: JSON.stringify({ channel }) } : {}),
    }),

  sharePostViaDm: (
    id: string,
    payload: { recipientIds: string[]; note?: string },
  ) =>
    requestJson<{
      ok: true;
      postId: string;
      sharesCount: number;
      sentCount: number;
      messages: (DirectMessageItem & { conversationKey: string })[];
    }>(`/api/posts/${encodeURIComponent(id)}/share-dm`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  addComment: (
    id: string,
    content: string,
    options?: { ticketStatus?: FeedbackTicketStatus; asOfficial?: boolean },
  ) =>
    requestJson<{
      ok: true;
      comment: CommentItem & { postId: string };
      feedbackTicket?: FeedbackTicketSummary;
    }>(`/api/posts/${encodeURIComponent(id)}/comments`, {
      method: 'POST',
      body: JSON.stringify({
        content,
        ...(options?.ticketStatus
          ? { ticketStatus: options.ticketStatus }
          : {}),
        ...(options?.asOfficial !== undefined
          ? { asOfficial: options.asOfficial }
          : {}),
      }),
    }),

  addReply: (
    postId: string,
    commentId: string,
    content: string,
    replyToUserId?: string,
  ) =>
    requestJson<{ ok: true; reply: CommentReplyItem }>(
      `/api/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}/replies`,
      {
        method: 'POST',
        body: JSON.stringify({
          content,
          ...(replyToUserId ? { replyToUserId } : {}),
        }),
      },
    ),

  deleteComment: (postId: string, commentId: string) =>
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
    ),

  hideComment: (postId: string, commentId: string) =>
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
    ),

  unhideComment: (postId: string, commentId: string) =>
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
    ),

  hideCommentReply: (postId: string, commentId: string, replyId: string) =>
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
    ),

  unhideCommentReply: (postId: string, commentId: string, replyId: string) =>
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
    ),

  deleteReply: (postId: string, commentId: string, replyId: string) =>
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
    ),

  uploadImage: (file: File, options?: UploadImageOptions) =>
    uploadImageWithXhr(file, options),

  // Direct Messages
  getDmPrivacy: () =>
    requestJson<{ dmPolicy: DmPolicy }>('/api/messages/privacy'),

  updateDmPrivacy: (dmPolicy: DmPolicy) =>
    requestJson<{ ok: true; dmPolicy: DmPolicy }>('/api/messages/privacy', {
      method: 'PUT',
      body: JSON.stringify({ dmPolicy }),
    }),

  listShareRecipients: (q = '', limit = 15) => {
    const sp = new URLSearchParams();
    if (q) sp.set('q', q);
    sp.set('limit', String(limit));
    return requestJson<{ recipients: ShareRecipientItem[] }>(
      `/api/messages/share-recipients?${sp.toString()}`,
    );
  },

  listConversations: (
    limit?: number,
    offset?: number,
    box: DmConversationBox = 'inbox',
  ) => {
    const sp = new URLSearchParams();
    if (limit !== undefined) sp.set('limit', String(limit));
    if (offset !== undefined) sp.set('offset', String(offset));
    if (box && box !== 'inbox') sp.set('box', box);
    const qs = sp.toString();
    return requestJson<{
      conversations: ConversationItem[];
      totalUnread: number;
      requestCount?: number;
      hasMore: boolean;
      box?: DmConversationBox;
    }>(`/api/messages/conversations${qs ? `?${qs}` : ''}`);
  },

  searchMessages: (params: {
    q: string;
    peerId?: string;
    box?: DmConversationBox;
    limit?: number;
    cursor?: string;
  }) => {
    const sp = new URLSearchParams();
    sp.set('q', params.q);
    if (params.peerId) sp.set('peerId', params.peerId);
    if (params.box) sp.set('box', params.box);
    if (params.limit !== undefined) sp.set('limit', String(params.limit));
    if (params.cursor) sp.set('cursor', params.cursor);
    return requestJson<DmSearchResponse>(
      `/api/messages/search?${sp.toString()}`,
    );
  },

  getMessagesWith: (
    peerId: string,
    limit = 50,
    offset = 0,
    options?: {
      aroundMessageId?: string;
      beforeMessageId?: string;
      afterMessageId?: string;
    },
  ) => {
    const sp = new URLSearchParams();
    sp.set('limit', String(limit));
    sp.set('offset', String(offset));
    if (options?.aroundMessageId) {
      sp.set('aroundMessageId', options.aroundMessageId);
    } else if (options?.beforeMessageId) {
      sp.set('beforeMessageId', options.beforeMessageId);
    } else if (options?.afterMessageId) {
      sp.set('afterMessageId', options.afterMessageId);
    }
    return requestJson<{
      peer: {
        id: string;
        nickname: string;
        avatarSeed: string;
        avatarUrl: string;
        bio: string;
        isOfficial?: boolean;
        officialBadge?: string;
      };
      blockState?: MessageBlockState;
      canMessage?: boolean;
      dmBlockedReason?: string | null;
      peerDmPolicy?: DmPolicy;
      requestStatus?: DmRequestStatus;
      muted?: boolean;
      messages: DirectMessageItem[];
      total: number;
      hasMore: boolean;
      hasOlder?: boolean;
      hasNewer?: boolean;
      anchorMessageId?: string | null;
    }>(`/api/messages/with/${encodeURIComponent(peerId)}?${sp.toString()}`);
  },

  acceptConversationRequest: (peerId: string) =>
    requestJson<{
      ok: true;
      peerId: string;
      requestStatus: DmRequestStatus;
      muted: boolean;
      totalUnread: number;
      requestCount: number;
    }>(`/api/messages/with/${encodeURIComponent(peerId)}/accept`, {
      method: 'POST',
    }),

  declineConversationRequest: (peerId: string) =>
    requestJson<{
      ok: true;
      peerId: string;
      requestStatus: DmRequestStatus;
      muted: boolean;
      totalUnread: number;
      requestCount: number;
    }>(`/api/messages/with/${encodeURIComponent(peerId)}/decline`, {
      method: 'POST',
    }),

  restoreConversationRequest: (peerId: string) =>
    requestJson<{
      ok: true;
      peerId: string;
      requestStatus: DmRequestStatus;
      muted: boolean;
      totalUnread: number;
      requestCount: number;
    }>(`/api/messages/with/${encodeURIComponent(peerId)}/restore-request`, {
      method: 'POST',
    }),

  muteConversation: (peerId: string) =>
    requestJson<{
      ok: true;
      peerId: string;
      requestStatus: DmRequestStatus;
      muted: boolean;
      mutedAt: string | null;
      totalUnread: number;
      requestCount: number;
    }>(`/api/messages/with/${encodeURIComponent(peerId)}/mute`, {
      method: 'PUT',
    }),

  unmuteConversation: (peerId: string) =>
    requestJson<{
      ok: true;
      peerId: string;
      requestStatus: DmRequestStatus;
      muted: boolean;
      mutedAt: string | null;
      totalUnread: number;
      requestCount: number;
    }>(`/api/messages/with/${encodeURIComponent(peerId)}/mute`, {
      method: 'DELETE',
    }),

  sendMessage: (peerId: string, content: string, images?: string[]) =>
    requestJson<{
      ok: true;
      message: DirectMessageItem & { conversationKey: string };
    }>(`/api/messages/with/${encodeURIComponent(peerId)}`, {
      method: 'POST',
      body: JSON.stringify({
        content,
        ...(images && images.length > 0 ? { images } : {}),
      }),
    }),

  addMessageReaction: (messageId: string, emoji: string) =>
    requestJson<{
      ok: true;
      messageId: string;
      reactions: DmReactionItem[];
    }>(`/api/messages/${encodeURIComponent(messageId)}/reactions`, {
      method: 'PUT',
      body: JSON.stringify({ emoji }),
    }),

  removeMessageReaction: (messageId: string, emoji: string) =>
    requestJson<{
      ok: true;
      messageId: string;
      reactions: DmReactionItem[];
    }>(`/api/messages/${encodeURIComponent(messageId)}/reactions`, {
      method: 'DELETE',
      body: JSON.stringify({ emoji }),
    }),

  recallMessage: (messageId: string) =>
    requestJson<{
      ok: true;
      messageId: string;
      recalledAt: string;
    }>(`/api/messages/${encodeURIComponent(messageId)}/recall`, {
      method: 'POST',
    }),

  deleteMessageForSelf: (messageId: string) =>
    requestJson<{
      ok: true;
      messageId: string;
      totalUnread: number;
    }>(`/api/messages/${encodeURIComponent(messageId)}`, {
      method: 'DELETE',
    }),

  markConversationRead: (peerId: string) =>
    requestJson<{ ok: true; totalUnread: number }>(
      `/api/messages/with/${encodeURIComponent(peerId)}/read`,
      { method: 'POST' },
    ),

  // Notifications
  listNotifications: (params?: {
    type?: 'all' | 'filtered' | NotificationType;
    limit?: number;
    offset?: number;
    grouped?: boolean;
  }) => {
    const sp = new URLSearchParams();
    if (params?.type) sp.set('type', params.type);
    if (params?.limit !== undefined) sp.set('limit', String(params.limit));
    if (params?.offset !== undefined) sp.set('offset', String(params.offset));
    if (params?.grouped !== undefined) {
      sp.set('grouped', params.grouped ? 'true' : 'false');
    }
    const qs = sp.toString();
    return requestJson<{
      notifications: NotificationItem[];
      total: number;
      unreadCount: number;
      unreadByType: UnreadByType;
      filteredCount?: number;
    }>(`/api/notifications${qs ? `?${qs}` : ''}`);
  },

  listNotificationGroupActors: (
    groupKey: string,
    params?: { limit?: number; offset?: number },
  ) => {
    const sp = new URLSearchParams();
    if (params?.limit !== undefined) sp.set('limit', String(params.limit));
    if (params?.offset !== undefined) sp.set('offset', String(params.offset));
    const qs = sp.toString();
    return requestJson<{
      groupKey: string;
      actors: NotificationActorSummary[];
      total: number;
      hasMore: boolean;
    }>(
      `/api/notifications/groups/${encodeURIComponent(groupKey)}/actors${qs ? `?${qs}` : ''}`,
    );
  },

  getUnreadCount: () =>
    requestJson<{
      notificationsUnread: number;
      unreadByType: UnreadByType;
      filteredCount?: number;
      messagesUnread: number;
      totalUnread: number;
    }>('/api/notifications/unread-count'),

  approveFilteredNotification: (id: string) =>
    requestJson<{
      ok: true;
      id: string;
      alreadyApproved?: boolean;
      notification: NotificationItem | null;
      unreadCount: number;
      unreadByType: UnreadByType;
      filteredCount: number;
    }>(`/api/notifications/${encodeURIComponent(id)}/approve`, {
      method: 'POST',
    }),

  dismissFilteredNotification: (id: string) =>
    requestJson<{
      ok: true;
      id: string;
      filteredCount: number;
    }>(`/api/notifications/filtered/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  clearFilteredNotifications: () =>
    requestJson<{
      ok: true;
      deletedCount: number;
      filteredCount: number;
    }>('/api/notifications/filtered', {
      method: 'DELETE',
    }),

  markNotificationsRead: (
    payload:
      | { all: true }
      | { ids: string[] }
      | { groupKey: string }
      | { type: 'all' | NotificationType },
  ) =>
    requestJson<{ ok: true; unreadCount: number; unreadByType: UnreadByType }>(
      '/api/notifications/read',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),

  getNotificationPreferences: () =>
    requestJson<{ preferences: NotificationPreferences }>(
      '/api/notifications/preferences',
    ),

  updateNotificationPreferences: (payload: NotificationPreferences) =>
    requestJson<{ ok: true; preferences: NotificationPreferences }>(
      '/api/notifications/preferences',
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
    ),

  getPushSubscription: (endpoint?: string) => {
    const qs = endpoint ? `?endpoint=${encodeURIComponent(endpoint)}` : '';
    return requestJson<PushSubscriptionStatusResponse>(
      `/api/notifications/push-subscription${qs}`,
    );
  },

  savePushSubscription: (payload: {
    endpoint: string;
    keys: { p256dh: string; auth: string };
    alerts?: Partial<PushAlerts>;
  }) =>
    requestJson<{ ok: true; subscription: PushSubscriptionItem }>(
      '/api/notifications/push-subscription',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),

  updatePushSubscriptionAlerts: (payload: {
    endpoint: string;
    alerts: Partial<PushAlerts>;
  }) =>
    requestJson<{ ok: true; subscription: PushSubscriptionItem }>(
      '/api/notifications/push-subscription',
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
    ),

  deletePushSubscription: (endpoint: string) =>
    requestJson<{ ok: true; deleted: boolean }>(
      '/api/notifications/push-subscription',
      {
        method: 'DELETE',
        body: JSON.stringify({ endpoint }),
      },
    ),

  // Safety: Block, Mute, Report
  blockUser: (userId: string) =>
    requestJson<{
      ok: true;
      blocked: true;
      isFollowing: false;
      followersCount: number;
      followingCount: number;
    }>(`/api/users/${encodeURIComponent(userId)}/block`, {
      method: 'POST',
    }),

  unblockUser: (userId: string) =>
    requestJson<{ ok: true; blocked: false }>(
      `/api/users/${encodeURIComponent(userId)}/block`,
      { method: 'DELETE' },
    ),

  muteUser: (
    userId: string,
    payload?: { muteNotifications?: boolean; durationHours?: number | null },
  ) =>
    requestJson<{
      ok: true;
      muted: true;
      muteNotifications: boolean;
      expiresAt: string | null;
    }>(`/api/users/${encodeURIComponent(userId)}/mute`, {
      method: 'POST',
      body: JSON.stringify(payload ?? {}),
    }),

  unmuteUser: (userId: string) =>
    requestJson<{ ok: true; muted: false }>(
      `/api/users/${encodeURIComponent(userId)}/mute`,
      { method: 'DELETE' },
    ),

  listBlockedUsers: () =>
    requestJson<{ users: BlockedUserItem[] }>('/api/users/me/blocks'),

  listMutedUsers: () =>
    requestJson<{ users: MutedUserItem[] }>('/api/users/me/mutes'),

  listMutedWords: () =>
    requestJson<{ rules: MutedWordItem[]; maxRules: number }>(
      '/api/users/me/muted-words',
    ),

  createMutedWord: (payload: {
    keyword: string;
    target?: MutedWordTarget;
    actorScope?: MutedWordActorScope;
    action?: MutedWordAction;
    contexts?: MutedWordContext[];
    muteNotifications?: boolean;
    durationHours?: number | null;
  }) =>
    requestJson<{ ok: true; updated: boolean; rule: MutedWordItem }>(
      '/api/users/me/muted-words',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),

  deleteMutedWord: (ruleId: string) =>
    requestJson<{ ok: true; deleted: boolean }>(
      `/api/users/me/muted-words/${encodeURIComponent(ruleId)}`,
      { method: 'DELETE' },
    ),

  muteThread: (postId: string) =>
    requestJson<MuteThreadResponse>(
      `/api/posts/${encodeURIComponent(postId)}/mute-thread`,
      { method: 'POST' },
    ),

  unmuteThread: (postId: string) =>
    requestJson<MuteThreadResponse>(
      `/api/posts/${encodeURIComponent(postId)}/mute-thread`,
      { method: 'DELETE' },
    ),

  listMutedThreads: (params?: { limit?: number; offset?: number }) => {
    const query = new URLSearchParams();
    if (params?.limit !== undefined) query.set('limit', String(params.limit));
    if (params?.offset !== undefined)
      query.set('offset', String(params.offset));
    const qs = query.toString();
    return requestJson<MutedThreadsListResponse>(
      `/api/safety/muted-threads${qs ? `?${qs}` : ''}`,
    );
  },

  pinMyPost: (postId: string) =>
    requestJson<{
      ok: true;
      pinnedPostIds: string[];
      pinnedPostId: string | null;
    }>('/api/users/me/pinned-posts', {
      method: 'POST',
      body: JSON.stringify({ postId }),
    }),

  unpinMyPost: (postId: string) =>
    requestJson<{
      ok: true;
      pinnedPostIds: string[];
      pinnedPostId: string | null;
    }>(`/api/users/me/pinned-posts/${encodeURIComponent(postId)}`, {
      method: 'DELETE',
    }),

  reorderMyPinnedPosts: (postIds: string[]) =>
    requestJson<{
      ok: true;
      pinnedPostIds: string[];
      pinnedPostId: string | null;
    }>('/api/users/me/pinned-posts/order', {
      method: 'PUT',
      body: JSON.stringify({ postIds }),
    }),

  submitReport: (payload: {
    targetType: ReportTargetType;
    targetId: string;
    reasonCategory: ReportReasonCategory;
    details?: string;
  }) =>
    requestJson<{
      ok: true;
      duplicate: boolean;
      message: string;
      report: {
        id: string;
        targetType: ReportTargetType;
        targetId: string;
        reasonCategory: ReportReasonCategory;
        reasonLabel: string;
        status: ReportStatus;
        statusLabel: string;
        createdAt: string;
      };
    }>('/api/reports', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Private User Lists
  listUserLists: (memberUserId?: string) => {
    const qs = memberUserId
      ? `?memberUserId=${encodeURIComponent(memberUserId)}`
      : '';
    return requestJson<{ lists: UserListItem[] }>(`/api/lists${qs}`);
  },

  getUserListMemberships: (userId: string) =>
    requestJson<{
      userId: string;
      listIds: string[];
      lists: Array<UserListItem & { isMember: boolean }>;
    }>(`/api/lists/memberships/${encodeURIComponent(userId)}`),

  createUserList: (payload: {
    name: string;
    description?: string;
    isExclusive?: boolean;
    repliesPolicy?: UserListRepliesPolicy;
  }) =>
    requestJson<{ ok: true; list: UserListItem }>('/api/lists', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateUserList: (
    listId: string,
    payload: {
      name?: string;
      description?: string;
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
    ),

  reorderPinnedUserLists: (listIds: string[]) =>
    requestJson<{ ok: true; lists: UserListItem[] }>(
      '/api/lists/pinned-order',
      {
        method: 'PUT',
        body: JSON.stringify({ listIds }),
      },
    ),

  deleteUserList: (listId: string) =>
    requestJson<{ ok: true }>(`/api/lists/${encodeURIComponent(listId)}`, {
      method: 'DELETE',
    }),

  getUserListMembers: (listId: string) =>
    requestJson<{ list: UserListItem; members: UserListMemberItem[] }>(
      `/api/lists/${encodeURIComponent(listId)}/members`,
    ),

  addUserListMember: (listId: string, userId: string) =>
    requestJson<{ ok: true; added: boolean; membersCount: number }>(
      `/api/lists/${encodeURIComponent(listId)}/members`,
      {
        method: 'POST',
        body: JSON.stringify({ userId }),
      },
    ),

  removeUserListMember: (listId: string, userId: string) =>
    requestJson<{ ok: true; removed: boolean; membersCount: number }>(
      `/api/lists/${encodeURIComponent(listId)}/members/${encodeURIComponent(userId)}`,
      {
        method: 'DELETE',
      },
    ),

  // Private Bookmark Collections
  listBookmarkCollections: (postId?: string) => {
    const qs = postId ? `?postId=${encodeURIComponent(postId)}` : '';
    return requestJson<{
      collections: BookmarkCollectionItem[];
      totalBookmarks: number;
      uncategorizedCount: number;
    }>(`/api/bookmark-collections${qs}`);
  },

  getBookmarkCollectionMemberships: (postId: string) =>
    requestJson<{
      postId: string;
      isBookmarked: boolean;
      collectionIds: string[];
      collections: Array<BookmarkCollectionItem & { hasPost: boolean }>;
    }>(`/api/bookmark-collections/memberships/${encodeURIComponent(postId)}`),

  createBookmarkCollection: (payload: { name: string; description?: string }) =>
    requestJson<{ ok: true; collection: BookmarkCollectionItem }>(
      '/api/bookmark-collections',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),

  updateBookmarkCollection: (
    collectionId: string,
    payload: { name?: string; description?: string },
  ) =>
    requestJson<{ ok: true; collection: BookmarkCollectionItem }>(
      `/api/bookmark-collections/${encodeURIComponent(collectionId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    ),

  deleteBookmarkCollection: (collectionId: string) =>
    requestJson<{ ok: true }>(
      `/api/bookmark-collections/${encodeURIComponent(collectionId)}`,
      {
        method: 'DELETE',
      },
    ),

  addPostToBookmarkCollection: (collectionId: string, postId: string) =>
    requestJson<{
      ok: true;
      added: boolean;
      autoBookmarked: boolean;
      itemsCount: number;
      bookmarksCount?: number;
    }>(`/api/bookmark-collections/${encodeURIComponent(collectionId)}/items`, {
      method: 'POST',
      body: JSON.stringify({ postId }),
    }),

  removePostFromBookmarkCollection: (collectionId: string, postId: string) =>
    requestJson<{ ok: true; removed: boolean; itemsCount: number }>(
      `/api/bookmark-collections/${encodeURIComponent(collectionId)}/items/${encodeURIComponent(postId)}`,
      {
        method: 'DELETE',
      },
    ),

  // Cloud Post Drafts
  listDrafts: () =>
    requestJson<{
      drafts: CloudPostDraftDto[];
      total: number;
      maxLimit: number;
    }>('/api/drafts', { skipUnauthorizedEvent: true }),

  createDraft: (body: {
    id?: string;
    payload: PostDraftInput;
    deviceLabel?: string;
  }) =>
    requestJson<{
      ok: true;
      draft: CloudPostDraftDto;
      maxLimit: number;
    }>('/api/drafts', {
      method: 'POST',
      body: JSON.stringify(body),
      skipUnauthorizedEvent: true,
    }),

  updateDraft: (
    id: string,
    body: {
      payload: PostDraftInput;
      expectedRevision: number;
      deviceLabel?: string;
    },
  ) =>
    requestJson<{
      ok: true;
      draft: CloudPostDraftDto;
    }>(`/api/drafts/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(body),
      skipUnauthorizedEvent: true,
    }),

  migrateDrafts: (body: {
    drafts: Array<{
      id?: string;
      payload: PostDraftInput;
      updatedAt?: number;
      deviceLabel?: string;
    }>;
    deviceLabel?: string;
  }) =>
    requestJson<{
      ok: true;
      importedCount: number;
      skippedCount: number;
      drafts: CloudPostDraftDto[];
      total: number;
      maxLimit: number;
    }>('/api/drafts/migrate', {
      method: 'POST',
      body: JSON.stringify(body),
      skipUnauthorizedEvent: true,
    }),

  deleteDraft: (id: string) =>
    requestJson<{ ok: true; id: string }>(
      `/api/drafts/${encodeURIComponent(id)}`,
      {
        method: 'DELETE',
        skipUnauthorizedEvent: true,
      },
    ),

  // Cloud Saved Searches
  listSavedSearches: () =>
    requestJson<{
      savedSearches: SavedSearchItem[];
      total: number;
      maxLimit: number;
    }>('/api/saved-searches'),

  saveSearch: (payload: SaveSearchPayload) =>
    requestJson<{
      ok: true;
      alreadySaved: boolean;
      savedSearch: SavedSearchItem;
      total: number;
      maxLimit: number;
    }>('/api/saved-searches', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteSavedSearch: (id: string) =>
    requestJson<{ ok: true; id: string }>(
      `/api/saved-searches/${encodeURIComponent(id)}`,
      {
        method: 'DELETE',
      },
    ),

  // Subscribable Moderation Lists
  listMyModerationLists: () =>
    requestJson<{
      ownedLists: ModerationListItem[];
      subscriptions: ModerationListItem[];
      limits: ModerationListLimits;
    }>('/api/moderation-lists/mine'),

  getModerationList: (listId: string) =>
    requestJson<{ list: ModerationListItem }>(
      `/api/moderation-lists/${encodeURIComponent(listId)}`,
    ),

  listModerationListMembers: (
    listId: string,
    params?: { limit?: number; offset?: number },
  ) => {
    const query = new URLSearchParams();
    if (params?.limit) query.set('limit', String(params.limit));
    if (params?.offset) query.set('offset', String(params.offset));
    const qs = query.toString();
    return requestJson<{
      listId: string;
      members: ModerationListMemberItem[];
      total: number;
      hasMore: boolean;
      limit: number;
      offset: number;
    }>(
      `/api/moderation-lists/${encodeURIComponent(listId)}/members${qs ? `?${qs}` : ''}`,
    );
  },

  checkModerationListMembers: (listId: string, userIds: string[]) => {
    const query = new URLSearchParams();
    if (userIds.length > 0) {
      query.set('userIds', userIds.join(','));
    }
    const qs = query.toString();
    return requestJson<{
      listId: string;
      memberIds: string[];
    }>(
      `/api/moderation-lists/${encodeURIComponent(listId)}/members/check${qs ? `?${qs}` : ''}`,
    );
  },

  createModerationList: (payload: {
    name: string;
    description?: string;
    recommendedMode?: ModerationListActionMode;
  }) =>
    requestJson<{ ok: true; list: ModerationListItem }>(
      '/api/moderation-lists',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),

  updateModerationList: (
    listId: string,
    payload: {
      name?: string;
      description?: string;
      recommendedMode?: ModerationListActionMode;
    },
  ) =>
    requestJson<{ ok: true; list: ModerationListItem }>(
      `/api/moderation-lists/${encodeURIComponent(listId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    ),

  deleteModerationList: (listId: string) =>
    requestJson<{ ok: true; id: string }>(
      `/api/moderation-lists/${encodeURIComponent(listId)}`,
      {
        method: 'DELETE',
      },
    ),

  addModerationListMember: (listId: string, userId: string) =>
    requestJson<{
      ok: true;
      alreadyMember: boolean;
      listId: string;
      membersCount: number;
      member: ModerationListMemberItem;
    }>(`/api/moderation-lists/${encodeURIComponent(listId)}/members`, {
      method: 'POST',
      body: JSON.stringify({ userId }),
    }),

  removeModerationListMember: (listId: string, userId: string) =>
    requestJson<{
      ok: true;
      listId: string;
      userId: string;
      membersCount: number;
    }>(
      `/api/moderation-lists/${encodeURIComponent(listId)}/members/${encodeURIComponent(userId)}`,
      {
        method: 'DELETE',
      },
    ),

  subscribeModerationList: (
    listId: string,
    actionMode: ModerationListActionMode,
  ) =>
    requestJson<{
      ok: true;
      listId: string;
      subscribed: true;
      actionMode: ModerationListActionMode;
      subscribersCount: number;
      createdAt: string;
      updatedAt: string;
    }>(`/api/moderation-lists/${encodeURIComponent(listId)}/subscription`, {
      method: 'PUT',
      body: JSON.stringify({ actionMode }),
    }),

  unsubscribeModerationList: (listId: string) =>
    requestJson<{
      ok: true;
      listId: string;
      subscribed: false;
      subscribersCount: number;
    }>(`/api/moderation-lists/${encodeURIComponent(listId)}/subscription`, {
      method: 'DELETE',
    }),
};
