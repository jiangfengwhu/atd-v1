import { extractPostHeadline } from '@shared/post-headline';
import { Bell, Bookmark, MessageSquare } from 'lucide-react';
import * as React from 'react';
import type { AuthGateCardProps } from '@/components/AuthGateCard';
import type { CuratedListMetaUpdate } from '@/components/CuratedListDetailView';
import type { ReportTarget } from '@/components/ReportDialog';
import { ViewFallback } from '@/components/ResilienceFallbacks';
import type { SafetyListsTab } from '@/components/SafetyListsDialog';
import type { StarterPackMetaUpdate } from '@/components/StarterPackDetailView';
import type { ShowToastFn } from '@/components/ui/toast';
import type { PostSyncState, ShareSyncState } from '@/hooks/usePostActions';
import type {
  PollSummary,
  PostItem,
  PostVisibility,
  QuotedPostSummary,
  TrendingTopicItem,
  UserProfile,
} from '@/lib/api';
import type { RequireAuthHandler } from '@/lib/authPrompt';
import { shouldRefreshDiscoverForPostUpdate } from '@/lib/postDetailOrchestration';
import type { ActiveNav } from '@/lib/routes';
import { cn } from '@/lib/utils';

const PostDetailView = React.lazy(() =>
  import('@/components/PostDetailView').then((m) => ({
    default: m.PostDetailView,
  })),
);
const BookmarksView = React.lazy(() =>
  import('@/components/BookmarksView').then((m) => ({
    default: m.BookmarksView,
  })),
);
const TopicsHubView = React.lazy(() =>
  import('@/components/TopicsHubView').then((m) => ({
    default: m.TopicsHubView,
  })),
);
const ModerationListDetailView = React.lazy(() =>
  import('@/components/ModerationListDetailView').then((m) => ({
    default: m.ModerationListDetailView,
  })),
);
const StarterPacksDirectoryView = React.lazy(() =>
  import('@/components/StarterPacksDirectoryView').then((m) => ({
    default: m.StarterPacksDirectoryView,
  })),
);
const StarterPackDetailView = React.lazy(() =>
  import('@/components/StarterPackDetailView').then((m) => ({
    default: m.StarterPackDetailView,
  })),
);
const CuratedListDetailView = React.lazy(() =>
  import('@/components/CuratedListDetailView').then((m) => ({
    default: m.CuratedListDetailView,
  })),
);
const NotificationsView = React.lazy(() =>
  import('@/components/NotificationsView').then((m) => ({
    default: m.NotificationsView,
  })),
);
const MessagesView = React.lazy(() =>
  import('@/components/MessagesView').then((m) => ({
    default: m.MessagesView,
  })),
);
const LazyAuthGateCard = React.lazy(() =>
  import('@/components/AuthGateCard').then((m) => ({
    default: m.AuthGateCard,
  })),
);

function AuthGateCard(props: AuthGateCardProps) {
  return (
    <React.Suspense fallback={<ViewFallback />}>
      <LazyAuthGateCard {...props} />
    </React.Suspense>
  );
}

export interface CommunitySecondaryViewsProps {
  activeNav: ActiveNav;
  isBookmarksMounted: boolean;
  isMobileImmersiveChat: boolean;
  user: UserProfile | null;
  currentUserPinnedCount?: number;
  authLoaded: boolean;
  authRevision: number;
  isAdmin: boolean;
  detailPostId: string | null;
  detailCommentId: string | null;
  detailInitialEditMode: boolean;
  detailInitialFocusReply: boolean;
  detailInitialOpenHistory: boolean;
  shareSync: ShareSyncState | null;
  postSync: PostSyncState | null;
  discoverTopics: TrendingTopicItem[];
  bookmarksRefreshKey: number;
  curatedListRefreshKey?: number;
  topicsPage: number;
  starterPacksPage: number;
  viewingModerationListId: string | null;
  viewingStarterPackId: string | null;
  viewingCuratedListId: string | null;
  messagePeerId: string | null;

  onEditModeConsumed: () => void;
  onFocusReplyConsumed: () => void;
  onOpenHistoryConsumed: () => void;
  onClosePostDetail: () => void;
  onGoFeed: () => void;
  onOpenPost: (
    postId: string,
    options?: {
      commentId?: string | null;
      initialEditMode?: boolean;
      focusReply?: boolean;
      openHistory?: boolean;
    },
  ) => void;
  onRequireAuth: RequireAuthHandler;
  onSyncUpdatedPost: (
    updated: PostItem,
    options?: {
      includeEngagement?: boolean;
      pinChanged?: boolean;
      pinnedPostIds?: string[];
      refreshDiscover?: boolean;
    },
  ) => void;
  onPostDeleted: (deletedId: string) => void;
  onQuotePost: (post: PostItem) => void;
  onDetachQuote: (
    quotedPostId: string,
    quotingPostId: string,
  ) => void | Promise<void>;
  onRestoreQuote: (
    quotedPostId: string,
    quotingPostId: string,
  ) => void | Promise<void>;
  onQuoteDetachedChange: (
    quotingPostId: string,
    quotedPost: QuotedPostSummary,
  ) => void;
  onShareViaDm: (post: PostItem) => void;
  onPostShared: (postId: string, sharesCount: number) => void;
  onToast: ShowToastFn;
  onOpenUserProfile: (userId: string) => void;
  onSelectTagFromAnyView: (tag: string) => void;
  onDetailPostMetaChange: (meta: {
    postId: string;
    title: string | null;
    description?: string | null;
    notFound?: boolean;
    visibility?: PostVisibility;
    authorNoindex?: boolean;
  }) => void;
  onBookmarkChanged: (
    postId: string,
    bookmarked: boolean,
    bookmarksCount: number,
  ) => void;
  onManageBookmarkCollections?: (post: PostItem, e?: React.MouseEvent) => void;
  onLikeChanged: (postId: string, liked: boolean, likesCount: number) => void;
  onPollUpdated: (postId: string, poll: PollSummary) => void;
  onAddAuthorToList: (author: PostItem['author']) => void;
  onMuteAuthor: (author: PostItem['author']) => void;
  onBlockAuthor: (author: PostItem['author']) => void;
  onReportPost: (post: PostItem) => void;
  onReportTarget: (target: ReportTarget) => void;
  onEditPost: (post: PostItem) => void;
  onDeleteAndRedraftPost: (post: PostItem) => void;
  onDeletePost: (post: PostItem) => void;
  onTogglePin: (post: PostItem) => void;
  onViewHistory: (post: PostItem) => void;
  onChangeTopicsPage: (page: number) => void;
  onTopicsPaginationMetaChange?: (meta: {
    page: number;
    totalPages: number;
    isOutOfRange: boolean;
  }) => void;
  onChangeStarterPacksPage: (page: number) => void;
  onStarterPacksPaginationMetaChange?: (meta: {
    page: number;
    totalPages: number;
    total?: number;
    isOutOfRange: boolean;
  }) => void;
  onOpenStarterPack: (packId: string) => void;
  onStarterPackMetaChange: (meta: StarterPackMetaUpdate) => void;
  onStarterPackFollowStateChanged: () => void;
  onOpenListManager?: (listId: string) => void;
  onCuratedListMetaChange?: (meta: CuratedListMetaUpdate) => void;
  onListSubscriptionChanged?: () => void;
  onNotificationsUnreadUpdated: (count: number) => void;
  onGoNotifications: () => void;
  onMessagesUnreadUpdated: (count: number) => void;
  onActiveMessagePeerChange: (active: boolean) => void;
  onGoMessages: () => void;
  onOpenSafetyLists?: (tab?: SafetyListsTab) => void;
}

export function CommunitySecondaryViews({
  activeNav,
  isBookmarksMounted,
  isMobileImmersiveChat,
  user,
  currentUserPinnedCount,
  authLoaded,
  authRevision,
  isAdmin,
  detailPostId,
  detailCommentId,
  detailInitialEditMode,
  detailInitialFocusReply,
  detailInitialOpenHistory,
  shareSync,
  postSync,
  discoverTopics,
  bookmarksRefreshKey,
  curatedListRefreshKey,
  topicsPage,
  starterPacksPage,
  viewingModerationListId,
  viewingStarterPackId,
  viewingCuratedListId,
  messagePeerId,
  onEditModeConsumed,
  onFocusReplyConsumed,
  onOpenHistoryConsumed,
  onClosePostDetail,
  onGoFeed,
  onOpenPost,
  onRequireAuth,
  onSyncUpdatedPost,
  onPostDeleted,
  onQuotePost,
  onDetachQuote,
  onRestoreQuote,
  onQuoteDetachedChange,
  onShareViaDm,
  onPostShared,
  onToast,
  onOpenUserProfile,
  onSelectTagFromAnyView,
  onDetailPostMetaChange,
  onBookmarkChanged,
  onManageBookmarkCollections,
  onLikeChanged,
  onPollUpdated,
  onAddAuthorToList,
  onMuteAuthor,
  onBlockAuthor,
  onReportPost,
  onReportTarget,
  onEditPost,
  onDeleteAndRedraftPost,
  onDeletePost,
  onTogglePin,
  onViewHistory,
  onChangeTopicsPage,
  onTopicsPaginationMetaChange,
  onChangeStarterPacksPage,
  onStarterPacksPaginationMetaChange,
  onOpenStarterPack,
  onStarterPackMetaChange,
  onStarterPackFollowStateChanged,
  onOpenListManager,
  onCuratedListMetaChange,
  onListSubscriptionChanged,
  onNotificationsUnreadUpdated,
  onGoNotifications,
  onMessagesUnreadUpdated,
  onActiveMessagePeerChange,
  onGoMessages,
  onOpenSafetyLists,
}: CommunitySecondaryViewsProps) {
  return (
    <>
      {activeNav === 'post' && detailPostId && (
        <React.Suspense fallback={<ViewFallback />}>
          <PostDetailView
            postId={detailPostId}
            targetCommentId={detailCommentId}
            currentUser={user}
            myPinnedCount={currentUserPinnedCount}
            authRevision={authRevision}
            isAdmin={isAdmin}
            initialEditMode={detailInitialEditMode}
            onEditModeConsumed={onEditModeConsumed}
            initialFocusReply={detailInitialFocusReply}
            onFocusReplyConsumed={onFocusReplyConsumed}
            initialOpenHistory={detailInitialOpenHistory}
            onOpenHistoryConsumed={onOpenHistoryConsumed}
            shareSync={shareSync}
            postSync={postSync}
            topics={discoverTopics}
            onBack={onClosePostDetail}
            onGoFeed={onGoFeed}
            onOpenPost={onOpenPost}
            onRequireAuth={onRequireAuth}
            onPostUpdated={(updated, meta) => {
              onSyncUpdatedPost(updated, {
                includeEngagement: true,
                pinChanged: meta?.pinChanged,
                pinnedPostIds: meta?.pinnedPostIds,
                refreshDiscover: shouldRefreshDiscoverForPostUpdate(meta),
              });
            }}
            onPostDeleted={onPostDeleted}
            onDeleteAndRedraftPost={onDeleteAndRedraftPost}
            onQuotePost={onQuotePost}
            onDetachQuote={onDetachQuote}
            onRestoreQuote={onRestoreQuote}
            onQuoteDetachedChange={onQuoteDetachedChange}
            onShareViaDm={onShareViaDm}
            onPostShared={onPostShared}
            onManageBookmarkCollections={onManageBookmarkCollections}
            onToast={onToast}
            onOpenAuthor={onOpenUserProfile}
            onOpenSafetyLists={onOpenSafetyLists}
            onSelectTag={onSelectTagFromAnyView}
            onPostLoaded={(loadedPost, loadErr, loadMeta) => {
              onDetailPostMetaChange({
                postId: detailPostId,
                title: loadedPost
                  ? `${extractPostHeadline(loadedPost.content, 60)} - ${loadedPost.author.nickname}`
                  : null,
                description: loadedPost ? loadedPost.content : null,
                notFound: Boolean(!loadedPost && loadErr && loadMeta?.notFound),
                visibility: loadedPost?.visibility,
                authorNoindex: Boolean(loadedPost?.author?.noindex),
              });
            }}
          />
        </React.Suspense>
      )}

      {isBookmarksMounted && (
        <div className={cn('pt-5', activeNav !== 'bookmarks' && 'hidden')}>
          {user ? (
            <React.Suspense fallback={<ViewFallback />}>
              <BookmarksView
                hidden={activeNav !== 'bookmarks'}
                currentUser={user}
                currentUserPinnedCount={currentUserPinnedCount}
                refreshKey={bookmarksRefreshKey}
                shareSync={shareSync}
                postSync={postSync}
                onRequireAuth={onRequireAuth}
                onOpenPost={onOpenPost}
                onOpenAuthor={onOpenUserProfile}
                onSelectTag={onSelectTagFromAnyView}
                onQuotePost={onQuotePost}
                onDetachQuote={onDetachQuote}
                onRestoreQuote={onRestoreQuote}
                onShareViaDm={onShareViaDm}
                onPostShared={onPostShared}
                onToast={onToast}
                onGoFeed={onGoFeed}
                onBookmarkChanged={onBookmarkChanged}
                onLikeChanged={onLikeChanged}
                onPollUpdated={onPollUpdated}
                onAddAuthorToList={onAddAuthorToList}
                onMuteAuthor={onMuteAuthor}
                onBlockAuthor={onBlockAuthor}
                onReportPost={onReportPost}
                onEditPost={onEditPost}
                onDeleteAndRedraftPost={onDeleteAndRedraftPost}
                onDeletePost={onDeletePost}
                onTogglePin={onTogglePin}
                onViewHistory={onViewHistory}
              />
            </React.Suspense>
          ) : authLoaded ? (
            <AuthGateCard
              icon={<Bookmark className="h-10 w-10 text-ink-muted" />}
              title="登录后查看个人收藏"
              description="保存你喜欢的技术文章与动态，随时在收藏页集中回顾"
              onLogin={() => onRequireAuth()}
            />
          ) : (
            <ViewFallback />
          )}
        </div>
      )}

      {activeNav === 'topics' && (
        <div className="pt-5">
          <React.Suspense fallback={<ViewFallback />}>
            <TopicsHubView
              page={topicsPage}
              onChangePage={onChangeTopicsPage}
              onPaginationMetaChange={onTopicsPaginationMetaChange}
              onSelectTag={onSelectTagFromAnyView}
              onGoFeed={onGoFeed}
            />
          </React.Suspense>
        </div>
      )}

      {activeNav === 'moderation_list' && viewingModerationListId && (
        <div className="pt-5">
          <React.Suspense fallback={<ViewFallback />}>
            <ModerationListDetailView
              listId={viewingModerationListId}
              user={user}
              onGoBack={onGoFeed}
              onOpenUserProfile={onOpenUserProfile}
              onRequireAuth={onRequireAuth}
              onReportTarget={onReportTarget}
              onToast={onToast}
            />
          </React.Suspense>
        </div>
      )}

      {activeNav === 'starter_packs' && (
        <div className="pt-5">
          <React.Suspense fallback={<ViewFallback />}>
            <StarterPacksDirectoryView
              page={starterPacksPage}
              onChangePage={onChangeStarterPacksPage}
              onPaginationMetaChange={onStarterPacksPaginationMetaChange}
              onOpenStarterPack={onOpenStarterPack}
              onOpenUserProfile={onOpenUserProfile}
              onGoFeed={onGoFeed}
            />
          </React.Suspense>
        </div>
      )}

      {activeNav === 'starter_pack' && viewingStarterPackId && (
        <div className="pt-5">
          <React.Suspense fallback={<ViewFallback />}>
            <StarterPackDetailView
              packId={viewingStarterPackId}
              user={user}
              onGoBack={onGoFeed}
              onOpenStarterPacks={() => onChangeStarterPacksPage(1)}
              onOpenUserProfile={onOpenUserProfile}
              onRequireAuth={onRequireAuth}
              onToast={onToast}
              onPackMetaChange={onStarterPackMetaChange}
              onFollowStateChanged={onStarterPackFollowStateChanged}
            />
          </React.Suspense>
        </div>
      )}

      {activeNav === 'curated_list' && viewingCuratedListId && (
        <div className="pt-5">
          <React.Suspense fallback={<ViewFallback />}>
            <CuratedListDetailView
              listId={viewingCuratedListId}
              user={user}
              currentUserPinnedCount={currentUserPinnedCount}
              refreshKey={curatedListRefreshKey}
              shareSync={shareSync}
              postSync={postSync}
              preferredLanguages={user?.preferredLanguages}
              onGoBack={onGoFeed}
              onOpenPost={(postId) => onOpenPost(postId)}
              onOpenUserProfile={onOpenUserProfile}
              onSelectTag={onSelectTagFromAnyView}
              onRequireAuth={onRequireAuth}
              onToast={onToast}
              onQuotePost={onQuotePost}
              onDetachQuote={onDetachQuote}
              onRestoreQuote={onRestoreQuote}
              onShareViaDm={onShareViaDm}
              onPostShared={onPostShared}
              onBookmarkChanged={onBookmarkChanged}
              onManageBookmarkCollections={onManageBookmarkCollections}
              onLikeChanged={onLikeChanged}
              onPollUpdated={onPollUpdated}
              onAddAuthorToList={onAddAuthorToList}
              onMuteAuthor={onMuteAuthor}
              onBlockAuthor={onBlockAuthor}
              onReportPost={onReportPost}
              onEditPost={onEditPost}
              onDeleteAndRedraftPost={onDeleteAndRedraftPost}
              onDeletePost={onDeletePost}
              onTogglePin={onTogglePin}
              onViewHistory={onViewHistory}
              onOpenListManager={onOpenListManager}
              onListSubscriptionChanged={onListSubscriptionChanged}
              onListMetaChange={onCuratedListMetaChange}
            />
          </React.Suspense>
        </div>
      )}

      {activeNav === 'notifications' && (
        <div className="pt-5">
          {user ? (
            <React.Suspense fallback={<ViewFallback />}>
              <NotificationsView
                key={user.id}
                currentUserId={user.id}
                onUnreadUpdated={onNotificationsUnreadUpdated}
                onOpenPost={onOpenPost}
                onOpenUserProfile={onOpenUserProfile}
                onOpenSafetyLists={onOpenSafetyLists}
                onToast={onToast}
              />
            </React.Suspense>
          ) : authLoaded ? (
            <AuthGateCard
              icon={<Bell className="h-10 w-10 text-ink-muted" />}
              title="登录后查看通知中心"
              description="实时接收好友的点赞、评论与新增关注提醒"
              onLogin={onGoNotifications}
            />
          ) : (
            <ViewFallback />
          )}
        </div>
      )}

      {activeNav === 'messages' && (
        <div
          className={cn(
            'md:flex md:min-h-0 md:flex-1 md:flex-col md:pt-5 md:pb-5',
            isMobileImmersiveChat ? 'pt-0' : 'pt-3',
          )}
        >
          {user ? (
            <React.Suspense fallback={<ViewFallback />}>
              <MessagesView
                key={user.id}
                currentUser={user}
                initialPeerId={messagePeerId}
                onOpenPost={onOpenPost}
                onOpenUserProfile={onOpenUserProfile}
                onOpenSafetyLists={onOpenSafetyLists}
                onUnreadUpdated={onMessagesUnreadUpdated}
                onActivePeerChange={onActiveMessagePeerChange}
              />
            </React.Suspense>
          ) : authLoaded ? (
            <AuthGateCard
              icon={<MessageSquare className="h-10 w-10 text-ink-muted" />}
              title="登录后查看站内私信"
              description="使用邮箱验证码登录，即可与社区好友实时发送私信"
              onLogin={onGoMessages}
            />
          ) : (
            <ViewFallback />
          )}
        </div>
      )}
    </>
  );
}
