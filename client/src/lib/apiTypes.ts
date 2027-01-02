import type {
  ContrastModePreference,
  FontFamilyPreference,
  FontScalePreference,
  ReduceMotionPreference,
} from '@shared/accessibility-preferences';
import type { CommentSortMode } from '@shared/comments';
import type {
  LabelPreferenceAction,
  LabelPreferences,
  MediaDisplayMode,
  PostSelfLabel,
} from '@shared/display-preferences';
import type {
  DmConversationBox,
  DmReplyToStatus,
  DmReplyToSummary,
  DmRequestStatus,
} from '@shared/dm';
import type { EndorsedAccountItem } from '@shared/endorsed-accounts';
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
import type { CloudPostDraftDto } from '@shared/post-drafts';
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
  ContrastModePreference,
  DmConversationBox,
  DmRequestStatus,
  EndorsedAccountItem,
  FeaturedTagItem,
  FeaturedTagSuggestionItem,
  FontFamilyPreference,
  FontScalePreference,
  MediaDisplayMode,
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
  ReduceMotionPreference,
};

export type DmPolicy = 'everyone' | 'following' | 'none';
export type ReplyPolicy = 'everyone' | 'following' | 'mentioned' | 'none';
export type ReplyRule =
  | { type: 'followers' }
  | { type: 'following' }
  | { type: 'mentioned' }
  | { type: 'list'; listId: string };
export type ReplyRuleItem =
  | { type: 'followers' }
  | { type: 'following' }
  | { type: 'mentioned' }
  | {
      type: 'list';
      listId: string;
      listName?: string;
      listPrivate?: boolean;
    };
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
  dmReadReceipts?: boolean;
  isPrivate?: boolean;
  hideCollections?: boolean;
  noindex?: boolean;
  hideFromLoggedOut?: boolean;
  requireAltText?: boolean;
  autoplayGifs?: boolean;
  reduceMotion?: ReduceMotionPreference;
  fontScale?: FontScalePreference;
  fontFamily?: FontFamilyPreference;
  contrastMode?: ContrastModePreference;
  postSubscriptionPolicy?: PostSubscriptionPolicy;
  followingHideReposts?: boolean;
  followingHideReplies?: boolean;
  followingHideQuotes?: boolean;
  preferredLanguages?: PostLanguageCode[];
  defaultPostLanguage?: PostLanguageCode | null;
  defaultPostVisibility?: PostVisibility;
  defaultReplyPolicy?: ReplyPolicy;
  defaultReplyRules?: ReplyRule[] | null;
  defaultQuotePolicy?: QuotePolicy;
  defaultSensitiveMedia?: boolean;
  defaultCommentSort?: CommentSortMode;
  alwaysExpandCw?: boolean;
  mediaDisplayMode?: MediaDisplayMode;
  confirmBeforeUnfollow?: boolean;
  confirmBeforeRepost?: boolean;
  labelPreferences?: LabelPreferences;
  isOfficial?: boolean;
  officialBadge?: string;
  isBot?: boolean;
  loginAlertNewDeviceEmail?: boolean;
  pinnedPostIds?: string[];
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

export type LoginAuthMethod = 'email_otp' | 'totp' | 'recovery_code';

export type LoginHistoryStatus =
  'active' | 'logged_out' | 'revoked' | 'expired';

export type LoginAlertEmailStatus =
  | 'not_needed'
  | 'skipped_disabled'
  | 'skipped_unconfigured'
  | 'pending'
  | 'sent'
  | 'failed';

export interface LoginHistoryItem {
  id: string;
  sessionId: string | null;
  deviceLabel: string;
  clientType: SessionClientType;
  authMethod: LoginAuthMethod;
  isNewDevice: boolean;
  status: LoginHistoryStatus;
  isCurrent: boolean;
  alertEmailStatus: LoginAlertEmailStatus;
  alertEmailSentAt: string | null;
  alertAcknowledgedAt: string | null;
  endedAt: string | null;
  expiresAt: string;
  createdAt: string;
}

export interface UnacknowledgedNewDeviceAlert {
  id: string;
  sessionId: string | null;
  deviceLabel: string;
  clientType: SessionClientType;
  authMethod: LoginAuthMethod;
  status: LoginHistoryStatus;
  isCurrent: boolean;
  alertEmailStatus: LoginAlertEmailStatus;
  createdAt: string;
}

export interface UnacknowledgedNewDeviceAlertsResponse {
  alerts: UnacknowledgedNewDeviceAlert[];
  count: number;
}

export interface LoginHistoryResponse {
  loginAlertNewDeviceEmail: boolean;
  history: LoginHistoryItem[];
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

export interface TwoFactorChallengeResponse {
  ok: true;
  requiresTwoFactor: true;
  challengeToken: string;
  expiresInSeconds: number;
  methods: Array<'totp' | 'recovery_code'>;
}

export interface AuthVerifySuccessResponse {
  ok: true;
  requiresTwoFactor?: false;
  isNewUser: boolean;
  reactivated?: boolean;
  usedRecoveryCode?: boolean;
  recoveryCodesRemaining?: number;
  user: UserProfile;
}

export type VerifyCodeResponse =
  AuthVerifySuccessResponse | TwoFactorChallengeResponse;

export interface TwoFactorStatusResponse {
  enabled: boolean;
  enabledAt: string | null;
  recoveryCodesRemaining: number;
  isOfficial: boolean;
  configured: boolean;
}

export interface TotpSetupResponse {
  ok: true;
  secret: string;
  otpauthUri: string;
  issuer: string;
  accountName: string;
}

export interface TotpEnableResponse {
  ok: true;
  enabled: true;
  enabledAt: string;
  recoveryCodes: string[];
  recoveryCodesRemaining: number;
}

export interface RecoveryCodesRegenerateResponse {
  ok: true;
  recoveryCodes: string[];
  recoveryCodesRemaining: number;
}

export interface TotpDisableResponse {
  ok: true;
  enabled: false;
  recoveryCodesRemaining: number;
}

export interface PostAuthor {
  id: string;
  nickname: string;
  avatarSeed: string;
  avatarUrl?: string;
  isOfficial?: boolean;
  officialBadge?: string;
  isBot?: boolean;
  noindex?: boolean;
}

export interface PostMentionItem {
  userId: string;
  nickname: string;
  matchedText: string;
  isOfficial: boolean;
  isFeedbackAccount?: boolean;
  officialBadge?: string;
}

export interface PostTranslationResponse {
  postId: string;
  sourceLang: PostLanguageCode | null;
  targetLang: PostLanguageCode;
  translatedContent: string;
  provider: string;
  providerLabel: string;
  cached: boolean;
  updatedAt: string;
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
  requiresAuth?: boolean;
  canRestore?: boolean;
  content: string;
  imageUrl: string;
  images: PostImageItem[];
  tags?: string[];
  contentWarning?: string;
  selfLabels?: PostSelfLabel[];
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
  votesCount: number | null;
}

export interface PollSummary {
  id: string;
  multiple: boolean;
  hideTotals?: boolean;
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
  hideTotals?: boolean;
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
  selfLabels?: PostSelfLabel[];
  isSensitive?: boolean;
  hideLinkPreview?: boolean;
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
  isHiddenByMe?: boolean;
  isPinned?: boolean;
  pinOrder?: number | null;
  quotedPost?: QuotedPostSummary | null;
  repostedBy?: RepostedByMeta;
  matchedTopicTag?: string;
  replyPolicy?: ReplyPolicy;
  replyRules?: ReplyRuleItem[] | null;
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
  selfLabels?: PostSelfLabel[];
  isSensitive: boolean;
  quotedPostId: string | null;
  quotedPost: QuotedPostSummary | null;
  replyPolicy: ReplyPolicy;
  replyRules?: ReplyRule[] | null;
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
  images?: PostImageItem[];
  mentions?: PostMentionItem[];
  author: PostAuthor;
  replyToUser: { id: string; nickname: string } | null;
  likesCount?: number;
  likedByMe?: boolean;
  hiddenByAuthor?: boolean;
  hiddenAt?: string | null;
  editedAt?: string | null;
  createdAt: string;
}

export interface CommentItem {
  id: string;
  content: string;
  images?: PostImageItem[];
  mentions?: PostMentionItem[];
  author: PostAuthor;
  ticketEvent?: CommentTicketEvent | null;
  replies?: CommentReplyItem[];
  likesCount?: number;
  likedByMe?: boolean;
  hiddenByAuthor?: boolean;
  hiddenAt?: string | null;
  editedAt?: string | null;
  createdAt: string;
}

export interface CommentPagination {
  totalTopLevel: number;
  hiddenTopLevelCount?: number;
  sort?: CommentSortMode;
  hasMore: boolean;
  nextCursor: string | null;
}

export type CommentContextStatus =
  'visible' | 'hidden_reply' | 'hidden_top_level' | 'not_found';

export interface PostCommentContextResponse {
  status: CommentContextStatus;
  comment: CommentItem | null;
  targetCommentId: string;
  parentCommentId: string | null;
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
  isBot?: boolean;
  handle?: string;
  isPrivate?: boolean;
  hideCollections?: boolean;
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
  isBot?: boolean;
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
  publicListsCount?: number;
  featuredTags?: FeaturedTagItem[];
  endorsedAccounts?: EndorsedAccountItem[];
  endorsedAccountsCount?: number;
  isFollowing: boolean;
  isEndorsedByMe?: boolean;
  hideReposts?: boolean;
  notifyOnPost?: boolean;
  canSubscribeToPosts?: boolean;
  postSubscriptionDisabledReason?: string | null;
  postSubscriptionPolicy?: PostSubscriptionPolicy;
  isPrivate?: boolean;
  hideCollections?: boolean;
  noindex?: boolean;
  hideFromLoggedOut?: boolean;
  restrictedForLoggedOut?: boolean;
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
export type UserListVisibility = 'private' | 'unlisted' | 'public';

export interface UserListOwnerSummary {
  id: string;
  nickname: string;
  avatarSeed: string;
  avatarUrl: string;
  bio?: string;
  isPrivate?: boolean;
  noindex?: boolean;
  isOfficial?: boolean;
  officialBadge?: string;
}

export interface UserListSubscriptionState {
  isPinned: boolean;
  pinOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface UserListItem {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  visibility?: UserListVisibility;
  isPinned: boolean;
  pinOrder: number;
  isExclusive: boolean;
  repliesPolicy: UserListRepliesPolicy;
  membersCount: number;
  subscribersCount?: number;
  sharePath?: string;
  isOwner?: boolean;
  isSubscribed?: boolean;
  owner?: UserListOwnerSummary;
  subscription?: UserListSubscriptionState | null;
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
  has: string;
  exclude: string;
  mentions: string;
  domain: string;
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
  has?: string;
  exclude?: string;
  mentions?: string;
  domain?: string;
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
  wholeWord?: boolean;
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
  postSelfLabels?: PostSelfLabel[];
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
  postSelfLabels?: PostSelfLabel[];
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
  isBot?: boolean;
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
  selfLabels?: PostSelfLabel[];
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
    isBot?: boolean;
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
  markedUnread?: boolean;
  markedUnreadAt?: string | null;
}

export type { DmReplyToStatus, DmReplyToSummary };

export interface DirectMessageItem {
  id: string;
  senderId: string;
  receiverId: string;
  content: string;
  images?: string[];
  sharedPost?: SharedPostSummary | null;
  replyToMessageId?: string | null;
  replyTo?: DmReplyToSummary | null;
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
    isBot?: boolean;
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
  | 'post_edit'
  | 'report_resolved'
  | 'security_new_device_login';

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
  report_resolved: number;
  security_new_device_login: number;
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
    selfLabels?: PostSelfLabel[];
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
  selfLabels?: PostSelfLabel[];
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

export interface HiddenPostItem {
  postId: string;
  hiddenAt: string;
  contentPreview: string;
  imageUrl: string;
  contentWarning?: string;
  selfLabels?: PostSelfLabel[];
  isSensitive?: boolean;
  postCreatedAt: string;
  author: PostAuthor;
}

export interface HidePostResponse {
  ok: true;
  postId: string;
  isHiddenByMe: boolean;
}

export interface HiddenPostsListResponse {
  posts: HiddenPostItem[];
  total: number;
  hasMore: boolean;
}

export interface MyReportSnapshotSummary {
  targetType: ReportTargetType;
  authorNickname: string;
  previewText: string;
}

export interface MyReportItem {
  id: string;
  targetType: ReportTargetType;
  targetId: string;
  reasonCategory: ReportReasonCategory;
  reasonLabel: string;
  details: string;
  status: ReportStatus;
  statusLabel: string;
  resolutionNote: string;
  handledAt: string | null;
  createdAt: string;
  updatedAt: string;
  snapshotSummary: MyReportSnapshotSummary;
}

export interface MyReportCounts {
  all: number;
  pending: number;
  resolved: number;
  dismissed: number;
}

export interface MyReportsListResponse {
  reports: MyReportItem[];
  total: number;
  hasMore: boolean;
  counts: MyReportCounts;
}

export interface UserStarterPackCreator {
  id: string;
  nickname: string;
  avatarSeed: string;
  avatarUrl: string;
  bio: string;
  isPrivate?: boolean;
  noindex?: boolean;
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

export type HomePinnedTabType = 'list' | 'topic' | 'saved_search';

export interface HomePinnedTabListMeta {
  id: string;
  name: string;
  visibility: UserListVisibility;
  isOwner: boolean;
  ownerNickname: string;
  membersCount: number;
}

export interface HomePinnedTabTopicMeta {
  tag: string;
  postsCount: number;
  heatScore: number;
}

export interface HomePinnedTabItem {
  id: string;
  targetType: HomePinnedTabType;
  targetId: string;
  pinOrder: number;
  label: string;
  createdAt: string;
  updatedAt: string;
  list?: HomePinnedTabListMeta;
  topic?: HomePinnedTabTopicMeta;
  savedSearch?: SavedSearchItem;
}

export interface HomePinnedTabsResponse {
  tabs: HomePinnedTabItem[];
  total: number;
  maxLimit: number;
}
