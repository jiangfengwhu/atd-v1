import * as React from 'react';
import type { AccountSecurityTab } from '@/components/AccountSecurityDialog';
import type { DiscoverCardsProps } from '@/components/DiscoverSidebar';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import type { FeedSearchBoxProps } from '@/components/FeedSearchBox';
import type { MuteTarget } from '@/components/MuteOptionsDialog';
import type { ReportTarget } from '@/components/ReportDialog';
import { DialogLoadingFallback } from '@/components/ResilienceFallbacks';
import type { SafetyListsTab } from '@/components/SafetyListsDialog';
import type { ShowToastFn } from '@/components/ui/toast';
import { useRequireAltTextPreference } from '@/lib/accessibilityPreferences';
import type {
  AccountSummary,
  PostItem,
  UserListItem,
  UserProfile,
} from '@/lib/api';
import { ApiError, resetUnauthorizedThrottle } from '@/lib/apiClient';
import type { AuthPromptContext } from '@/lib/authPrompt';
import { deletePost, getPost } from '@/lib/feedApi';
import { navigateToPath } from '@/lib/navigation';
import {
  buildRedraftPayloadFromPost,
  type PostRedraftPayload,
} from '@/lib/postRedraft';
import { realtimeClient } from '@/lib/realtime';
import type { ActiveNav, FeedSort } from '@/lib/routes';
import { blockUser } from '@/lib/safetyApi';
import { emitSafetySync } from '@/lib/safetySync';

const AuthDialog = React.lazy(() =>
  import('@/components/AuthDialog').then((m) => ({ default: m.AuthDialog })),
);
const OnboardingWizardDialog = React.lazy(() =>
  import('@/components/OnboardingWizardDialog').then((m) => ({
    default: m.OnboardingWizardDialog,
  })),
);
const ComposeDialog = React.lazy(() =>
  import('@/components/ComposeDialog').then((m) => ({
    default: m.ComposeDialog,
  })),
);
const ShareViaDmDialog = React.lazy(() =>
  import('@/components/ShareViaDmDialog').then((m) => ({
    default: m.ShareViaDmDialog,
  })),
);
const QuickReplyDialog = React.lazy(() =>
  import('@/components/QuickReplyDialog').then((m) => ({
    default: m.QuickReplyDialog,
  })),
);
const ProfileDialog = React.lazy(() =>
  import('@/components/ProfileDialog').then((m) => ({
    default: m.ProfileDialog,
  })),
);
const MobileAccountDialog = React.lazy(() =>
  import('@/components/MobileAccountDialog').then((m) => ({
    default: m.MobileAccountDialog,
  })),
);
const SafetyListsDialog = React.lazy(() =>
  import('@/components/SafetyListsDialog').then((m) => ({
    default: m.SafetyListsDialog,
  })),
);
const AccountSecurityDialog = React.lazy(() =>
  import('@/components/AccountSecurityDialog').then((m) => ({
    default: m.AccountSecurityDialog,
  })),
);
const DataExportDialog = React.lazy(() =>
  import('@/components/DataExportDialog').then((m) => ({
    default: m.DataExportDialog,
  })),
);
const MobileDiscoverDrawer = React.lazy(() =>
  import('@/components/MobileDiscoverDrawer').then((m) => ({
    default: m.MobileDiscoverDrawer,
  })),
);
const MuteOptionsDialog = React.lazy(() =>
  import('@/components/MuteOptionsDialog').then((m) => ({
    default: m.MuteOptionsDialog,
  })),
);
const ConfirmDialog = React.lazy(() =>
  import('@/components/ConfirmDialog').then((m) => ({
    default: m.ConfirmDialog,
  })),
);
const ReportDialog = React.lazy(() =>
  import('@/components/ReportDialog').then((m) => ({
    default: m.ReportDialog,
  })),
);
const EditPostDialog = React.lazy(() =>
  import('@/components/EditPostDialog').then((m) => ({
    default: m.EditPostDialog,
  })),
);
const PostEditHistoryDialog = React.lazy(() =>
  import('@/components/PostEditHistoryDialog').then((m) => ({
    default: m.PostEditHistoryDialog,
  })),
);
const UserListsManagerDialog = React.lazy(() =>
  import('@/components/UserListsManagerDialog').then((m) => ({
    default: m.UserListsManagerDialog,
  })),
);
const AddToListDialog = React.lazy(() =>
  import('@/components/AddToListDialog').then((m) => ({
    default: m.AddToListDialog,
  })),
);
const BookmarkCollectionPickerDialog = React.lazy(() =>
  import('@/components/BookmarkCollectionPickerDialog').then((m) => ({
    default: m.BookmarkCollectionPickerDialog,
  })),
);
const KeyboardShortcutsDialog = React.lazy(() =>
  import('@/components/KeyboardShortcutsDialog').then((m) => ({
    default: m.KeyboardShortcutsDialog,
  })),
);
const GlobalSearchModal = React.lazy(() =>
  import('@/components/GlobalSearchModal').then((m) => ({
    default: m.GlobalSearchModal,
  })),
);

export interface CommunityDialogsHostProps {
  user: UserProfile | null;
  accounts: AccountSummary[];
  accountsLoading?: boolean;
  accountsError?: string | null;
  onRetryAccounts?: () => void;
  switchingAccountId: string | null;
  activeNav: ActiveNav;
  sort: FeedSort;
  activeTag: string;
  activeQuery: string;
  authorFilter: string;
  sinceFilter: string;
  untilFilter: string;
  langFilter: string;
  hasFilter?: string;
  excludeFilter?: string;
  mentionsFilter?: string;
  domainFilter?: string;
  activeListId: string;
  sharedDiscoverCardProps: DiscoverCardsProps;

  authOpen: boolean;
  authMode: 'login' | 'add';
  authPromptContext: AuthPromptContext | null;
  pendingAction: (() => void) | null;
  onAuthOpenChange: (open: boolean) => void;
  onClearPendingAction: () => void;

  onboardingOpen: boolean;
  onboardingInitialStep: 1 | 2 | 3;
  onboardingEntrySource: 'signup' | 'discover';
  onOnboardingOpenChange: (open: boolean) => void;
  onOpenOnboardingFromSignup: (initialStep: 1 | 2 | 3) => void;
  onReloadFollowedTopics: () => Promise<void>;

  composeOpen: boolean;
  quotingPost: PostItem | null;
  composeRedraftPayload: PostRedraftPayload | null;
  onComposeOpenChange: (open: boolean) => void;
  onPostCreated: (created: PostItem) => void;

  shareDmPost: PostItem | null;
  onCloseShareDm: () => void;
  onPostSharedCount: (postId: string, sharesCount: number) => void;

  replyingPost: PostItem | null;
  onCloseReplyingPost: () => void;
  onQuickReplyOptimisticStart: (post: PostItem) => number;
  onQuickReplyOptimisticRollback: (
    postId: string,
    previousCount: number,
  ) => void;
  onQuickReplySucceeded: (post: PostItem) => void;

  profileOpen: boolean;
  onProfileOpenChange: (open: boolean) => void;

  mobileAccountOpen: boolean;
  onMobileAccountOpenChange: (open: boolean) => void;
  onSwitchAccount: (targetUserId: string) => void;
  onAddAccount: () => void;
  onViewProfile: () => void;
  onLogout: (options?: { userId?: string; all?: boolean }) => void;

  safetyListsOpen: boolean;
  safetyListsTab: SafetyListsTab;
  onSafetyListsOpenChange: (open: boolean) => void;
  onOpenSafetyLists?: (tab?: SafetyListsTab) => void;

  accountSecurityOpen: boolean;
  accountSecurityTab: AccountSecurityTab;
  onAccountSecurityOpenChange: (open: boolean) => void;
  onOpenAccountSecurity: (tab?: AccountSecurityTab) => void;

  dataExportOpen: boolean;
  onDataExportOpenChange: (open: boolean) => void;

  discoverDrawerOpen: boolean;
  onDiscoverDrawerOpenChange: (open: boolean) => void;

  feedMuteTarget: MuteTarget | null;
  onCloseFeedMuteTarget: () => void;

  feedBlockTarget: { userId: string; nickname: string } | null;
  onCloseFeedBlockTarget: () => void;

  feedReportTarget: ReportTarget | null;
  onCloseFeedReportTarget: () => void;

  editingPost: PostItem | null;
  onCloseEditingPost: () => void;
  onSyncUpdatedPost: (
    updated: PostItem,
    options?: {
      refreshDiscover?: boolean;
      toastMessage?: string;
    },
  ) => void;

  historyPostId: string | null;
  onCloseHistoryPostId: () => void;

  deletingPost: PostItem | null;
  onCloseDeletingPost: () => void;
  redraftingPost: PostItem | null;
  onCloseRedraftingPost: () => void;
  onRedraftReady: (payload: PostRedraftPayload) => void;
  onPostDeleted: (postId: string) => void;

  listsManagerOpen: boolean;
  listsManagerInitialId: string | null;
  onListsManagerOpenChange: (open: boolean) => void;
  onSelectListTimeline: (listId: string) => void;
  onOpenCuratedList?: (listId: string) => void;
  onUserListsReplaced: (
    nextLists: UserListItem[],
    deletedListId?: string,
  ) => void;

  addToListTarget: { id: string; nickname: string } | null;
  onCloseAddToListTarget: () => void;
  onAddToListChanged: () => void;

  bookmarkCollectionTarget: { postId: string; postPreview: string } | null;
  onCloseBookmarkCollectionTarget: () => void;
  onBookmarkCollectionMembershipChanged: (
    postId: string,
    collectionIds: string[],
    autoBookmarked?: boolean,
    bookmarksCount?: number,
  ) => void;

  shortcutsHelpOpen: boolean;
  onShortcutsHelpOpenChange: (open: boolean) => void;

  globalSearchOpen: boolean;
  onGlobalSearchOpenChange: (open: boolean) => void;
  globalSearchBoxProps: Omit<
    FeedSearchBoxProps,
    'variant' | 'inputRef' | 'className'
  >;
  globalSearchRestoreFocusTarget?: HTMLElement | null;

  onUserUpdated: React.Dispatch<React.SetStateAction<UserProfile | null>>;
  onRefreshAccounts: () => void;
  onLoadUnreadSummary: (loggedInUser: UserProfile | null) => Promise<void>;
  onApplyAccountTransition: (
    nextUser: UserProfile | null,
    nextAccounts?: AccountSummary[],
    previousUserId?: string,
  ) => void;
  onBumpProfileRefresh: () => void;
  onBumpDiscoverRefresh: () => void;
  onBumpAuthRevision: () => void;
  onChangeFeedSort: (
    nextSort: FeedSort,
    options?: { resetFilters?: boolean },
  ) => void;
  onReloadFeed: () => void;
  onOpenUserProfile: (userId: string) => void;
  onOpenPostDetail: (postId: string) => void;
  onOpenModerationList: (listId: string) => void;
  onToast: ShowToastFn;
}

export function CommunityDialogsHost({
  user,
  accounts,
  accountsLoading = false,
  accountsError = null,
  onRetryAccounts,
  switchingAccountId,
  activeNav,
  sort,
  activeTag,
  activeQuery,
  authorFilter,
  sinceFilter,
  untilFilter,
  langFilter,
  hasFilter = '',
  excludeFilter = '',
  mentionsFilter = '',
  domainFilter = '',
  activeListId,
  sharedDiscoverCardProps,
  authOpen,
  authMode,
  authPromptContext,
  pendingAction,
  onAuthOpenChange,
  onClearPendingAction,
  onboardingOpen,
  onboardingInitialStep,
  onboardingEntrySource,
  onOnboardingOpenChange,
  onOpenOnboardingFromSignup,
  onReloadFollowedTopics,
  composeOpen,
  quotingPost,
  composeRedraftPayload,
  onComposeOpenChange,
  onPostCreated,
  shareDmPost,
  onCloseShareDm,
  onPostSharedCount,
  replyingPost,
  onCloseReplyingPost,
  onQuickReplyOptimisticStart,
  onQuickReplyOptimisticRollback,
  onQuickReplySucceeded,
  profileOpen,
  onProfileOpenChange,
  mobileAccountOpen,
  onMobileAccountOpenChange,
  onSwitchAccount,
  onAddAccount,
  onViewProfile,
  onLogout,
  safetyListsOpen,
  safetyListsTab,
  onSafetyListsOpenChange,
  onOpenSafetyLists,
  accountSecurityOpen,
  accountSecurityTab,
  onAccountSecurityOpenChange,
  onOpenAccountSecurity,
  dataExportOpen,
  onDataExportOpenChange,
  discoverDrawerOpen,
  onDiscoverDrawerOpenChange,
  feedMuteTarget,
  onCloseFeedMuteTarget,
  feedBlockTarget,
  onCloseFeedBlockTarget,
  feedReportTarget,
  onCloseFeedReportTarget,
  editingPost,
  onCloseEditingPost,
  onSyncUpdatedPost,
  historyPostId,
  onCloseHistoryPostId,
  deletingPost,
  onCloseDeletingPost,
  redraftingPost,
  onCloseRedraftingPost,
  onRedraftReady,
  onPostDeleted,
  listsManagerOpen,
  listsManagerInitialId,
  onListsManagerOpenChange,
  onSelectListTimeline,
  onOpenCuratedList,
  onUserListsReplaced,
  addToListTarget,
  onCloseAddToListTarget,
  onAddToListChanged,
  bookmarkCollectionTarget,
  onCloseBookmarkCollectionTarget,
  onBookmarkCollectionMembershipChanged,
  shortcutsHelpOpen,
  onShortcutsHelpOpenChange,
  globalSearchOpen,
  onGlobalSearchOpenChange,
  globalSearchBoxProps,
  globalSearchRestoreFocusTarget,
  onUserUpdated,
  onRefreshAccounts,
  onLoadUnreadSummary,
  onApplyAccountTransition,
  onBumpProfileRefresh,
  onBumpDiscoverRefresh,
  onBumpAuthRevision,
  onChangeFeedSort,
  onReloadFeed,
  onOpenUserProfile,
  onOpenPostDetail,
  onOpenModerationList,
  onToast,
}: CommunityDialogsHostProps) {
  const requireAltText = useRequireAltTextPreference(user);
  const [feedBlocking, setFeedBlocking] = React.useState(false);
  const [feedBlockError, setFeedBlockError] = React.useState<string | null>(
    null,
  );
  const [deletingPostBusy, setDeletingPostBusy] = React.useState(false);
  const [deletePostError, setDeletePostError] = React.useState<string | null>(
    null,
  );
  const [redraftingPostBusy, setRedraftingPostBusy] = React.useState(false);
  const [redraftPostError, setRedraftPostError] = React.useState<string | null>(
    null,
  );

  return (
    <>
      {authOpen && (
        <ErrorBoundary
          variant="dialog"
          resetKeys={[authOpen, authMode]}
          onClose={() => {
            onAuthOpenChange(false);
            onClearPendingAction();
          }}
        >
          <React.Suspense fallback={<DialogLoadingFallback />}>
            <AuthDialog
              open={authOpen}
              mode={authMode}
              promptContext={authPromptContext}
              onOpenChange={(v) => {
                onAuthOpenChange(v);
                if (!v) onClearPendingAction();
              }}
              onSuccess={(loggedUser, meta) => {
                resetUnauthorizedThrottle('community');
                const previousUserId = user?.id;
                realtimeClient.disconnect();
                onApplyAccountTransition(loggedUser, undefined, previousUserId);
                if (meta?.usedRecoveryCode) {
                  onToast(
                    `已通过备用恢复码登录，剩余 ${meta.recoveryCodesRemaining ?? 0} 个可用恢复码，建议前往账号安全中心重新绑定验证器或重置恢复码。`,
                    'info',
                  );
                } else if (meta?.reactivated) {
                  onToast('账号已恢复正常使用，欢迎回来！', 'success');
                }
                if (pendingAction) {
                  const act = pendingAction;
                  onClearPendingAction();
                  act();
                } else if (meta?.isNewUser && authMode === 'login') {
                  onOpenOnboardingFromSignup(1);
                }
              }}
            />
          </React.Suspense>
        </ErrorBoundary>
      )}

      {onboardingOpen && user && (
        <ErrorBoundary
          variant="dialog"
          resetKeys={[onboardingOpen, user.id]}
          onClose={() => onOnboardingOpenChange(false)}
        >
          <React.Suspense fallback={<DialogLoadingFallback />}>
            <OnboardingWizardDialog
              open={onboardingOpen}
              user={user}
              initialStep={onboardingInitialStep}
              entrySource={onboardingEntrySource}
              onOpenChange={onOnboardingOpenChange}
              onProfileUpdated={(updated) => {
                onUserUpdated(updated);
                onRefreshAccounts();
                onBumpProfileRefresh();
                onBumpDiscoverRefresh();
              }}
              onTopicsFollowed={() => {
                void onReloadFollowedTopics();
                onBumpDiscoverRefresh();
              }}
              onCompleted={({
                followedCount,
                alreadyFollowingCount = 0,
                skippedCount = 0,
                switchToFollowing,
              }) => {
                onBumpDiscoverRefresh();
                onBumpProfileRefresh();
                if (switchToFollowing) {
                  const needsNavOrFilterReset =
                    activeNav !== 'feed' ||
                    sort !== 'following' ||
                    Boolean(
                      activeTag ||
                        activeQuery ||
                        authorFilter ||
                        sinceFilter ||
                        untilFilter ||
                        langFilter ||
                        hasFilter ||
                        excludeFilter ||
                        mentionsFilter ||
                        domainFilter,
                    );
                  if (needsNavOrFilterReset) {
                    onChangeFeedSort('following', { resetFilters: true });
                  } else {
                    onReloadFeed();
                  }
                }
                if (followedCount > 0) {
                  if (skippedCount > 0) {
                    onToast(
                      `已关注 ${followedCount} 位创作者，另有 ${skippedCount} 位因拉黑或不可用被跳过`,
                    );
                  } else if (alreadyFollowingCount > 0) {
                    onToast(
                      `已新增关注 ${followedCount} 位创作者（${alreadyFollowingCount} 位此前已关注）`,
                    );
                  } else {
                    onToast(
                      onboardingEntrySource === 'discover'
                        ? `已关注 ${followedCount} 位创作者`
                        : `已关注 ${followedCount} 位创作者，欢迎来到社区！`,
                    );
                  }
                } else {
                  onToast('未新增关注，请调整勾选后重试');
                }
              }}
              onToast={onToast}
            />
          </React.Suspense>
        </ErrorBoundary>
      )}

      {composeOpen && (
        <ErrorBoundary
          variant="dialog"
          resetKeys={[
            composeOpen,
            quotingPost?.id,
            composeRedraftPayload?.sourcePostId,
          ]}
          onClose={() => onComposeOpenChange(false)}
        >
          <React.Suspense fallback={<DialogLoadingFallback />}>
            <ComposeDialog
              open={composeOpen}
              currentUser={user}
              quotedPost={quotingPost}
              initialTag={
                quotingPost || composeRedraftPayload
                  ? undefined
                  : activeTag || undefined
              }
              redraftPayload={composeRedraftPayload}
              onOpenChange={onComposeOpenChange}
              onCreated={onPostCreated}
            />
          </React.Suspense>
        </ErrorBoundary>
      )}

      {Boolean(shareDmPost) && (
        <ErrorBoundary
          variant="dialog"
          resetKeys={[shareDmPost?.id]}
          onClose={onCloseShareDm}
        >
          <React.Suspense fallback={<DialogLoadingFallback />}>
            <ShareViaDmDialog
              post={shareDmPost}
              open={Boolean(shareDmPost)}
              onOpenChange={(open) => {
                if (!open) onCloseShareDm();
              }}
              onShared={onPostSharedCount}
              onToast={onToast}
            />
          </React.Suspense>
        </ErrorBoundary>
      )}

      {Boolean(replyingPost) && (
        <ErrorBoundary
          variant="dialog"
          resetKeys={[replyingPost?.id]}
          onClose={onCloseReplyingPost}
        >
          <React.Suspense fallback={<DialogLoadingFallback />}>
            <QuickReplyDialog
              post={replyingPost}
              open={Boolean(replyingPost)}
              requireAltText={requireAltText}
              onOpenChange={(open) => {
                if (!open) onCloseReplyingPost();
              }}
              onOpenPostDetail={onOpenPostDetail}
              onOptimisticReplyStart={onQuickReplyOptimisticStart}
              onOptimisticReplyRollback={onQuickReplyOptimisticRollback}
              onReplySucceeded={onQuickReplySucceeded}
            />
          </React.Suspense>
        </ErrorBoundary>
      )}

      {profileOpen && (
        <ErrorBoundary
          variant="dialog"
          resetKeys={[profileOpen, user?.id]}
          onClose={() => onProfileOpenChange(false)}
        >
          <React.Suspense fallback={<DialogLoadingFallback />}>
            <ProfileDialog
              open={profileOpen}
              user={user}
              onOpenChange={onProfileOpenChange}
              onUpdated={(updated) => {
                onUserUpdated(updated);
                onRefreshAccounts();
                onBumpProfileRefresh();
                onBumpDiscoverRefresh();
                onBumpAuthRevision();
              }}
              onOpenAccountSecurity={(tab = 'email') => {
                onOpenAccountSecurity(tab);
              }}
            />
          </React.Suspense>
        </ErrorBoundary>
      )}

      {mobileAccountOpen && (
        <ErrorBoundary
          variant="dialog"
          resetKeys={[mobileAccountOpen, user?.id]}
          onClose={() => onMobileAccountOpenChange(false)}
        >
          <React.Suspense fallback={<DialogLoadingFallback />}>
            <MobileAccountDialog
              open={mobileAccountOpen}
              onOpenChange={onMobileAccountOpenChange}
              user={user}
              accounts={accounts}
              accountsLoading={accountsLoading}
              accountsError={accountsError}
              onRetryAccounts={onRetryAccounts}
              switchingAccountId={switchingAccountId}
              onSwitchAccount={onSwitchAccount}
              onAddAccount={onAddAccount}
              onViewProfile={onViewProfile}
              onOpenSettingsCenter={() => navigateToPath('/settings/profile')}
              onLogout={onLogout}
            />
          </React.Suspense>
        </ErrorBoundary>
      )}

      {user && safetyListsOpen && (
        <ErrorBoundary
          variant="dialog"
          resetKeys={[safetyListsOpen, user.id]}
          onClose={() => onSafetyListsOpenChange(false)}
        >
          <React.Suspense fallback={<DialogLoadingFallback />}>
            <SafetyListsDialog
              open={safetyListsOpen}
              user={user}
              initialTab={safetyListsTab}
              onOpenChange={onSafetyListsOpenChange}
              onOpenUser={onOpenUserProfile}
              onOpenPost={onOpenPostDetail}
              onOpenModerationList={onOpenModerationList}
              onOpenDataExport={() => onDataExportOpenChange(true)}
              onPrivacyUpdated={(nextPrivate) => {
                onUserUpdated((prev) =>
                  prev ? { ...prev, isPrivate: nextPrivate } : prev,
                );
                onBumpProfileRefresh();
                void onLoadUnreadSummary(user);
              }}
              onHideCollectionsUpdated={(nextHideCollections) => {
                onUserUpdated((prev) =>
                  prev
                    ? { ...prev, hideCollections: nextHideCollections }
                    : prev,
                );
                onBumpProfileRefresh();
              }}
              onNoindexUpdated={(nextNoindex) => {
                onUserUpdated((prev) =>
                  prev ? { ...prev, noindex: nextNoindex } : prev,
                );
              }}
              onHideFromLoggedOutUpdated={(nextHideFromLoggedOut) => {
                onUserUpdated((prev) =>
                  prev
                    ? { ...prev, hideFromLoggedOut: nextHideFromLoggedOut }
                    : prev,
                );
                onBumpProfileRefresh();
              }}
              onPostSubscriptionPolicyUpdated={(nextPolicy) => {
                onUserUpdated((prev) =>
                  prev ? { ...prev, postSubscriptionPolicy: nextPolicy } : prev,
                );
              }}
              onChanged={(msg, tone = 'info') => {
                onToast(msg, tone);
                void onLoadUnreadSummary(user);
              }}
            />
          </React.Suspense>
        </ErrorBoundary>
      )}

      {user && accountSecurityOpen && (
        <ErrorBoundary
          variant="dialog"
          resetKeys={[accountSecurityOpen, user.id]}
          onClose={() => onAccountSecurityOpenChange(false)}
        >
          <React.Suspense fallback={<DialogLoadingFallback />}>
            <AccountSecurityDialog
              open={accountSecurityOpen}
              user={user}
              initialTab={accountSecurityTab}
              onOpenChange={onAccountSecurityOpenChange}
              onEmailUpdated={(updated, revokedCount) => {
                onUserUpdated(updated);
                onRefreshAccounts();
                onBumpProfileRefresh();
                onBumpAuthRevision();
                onToast(
                  revokedCount > 0
                    ? `绑定邮箱已更新为 ${updated.email}，已下线其他 ${revokedCount} 台设备`
                    : `绑定邮箱已更新为 ${updated.email}`,
                  'success',
                );
              }}
              onAccountClosed={(res, reason) => {
                const previousUserId = user.id;
                realtimeClient.disconnect();
                onAccountSecurityOpenChange(false);
                onApplyAccountTransition(
                  res.activeUser,
                  res.accounts,
                  previousUserId,
                );
                if (reason === 'deactivated') {
                  onToast(
                    res.activeUser
                      ? `账号已临时停用，已切换至 ${res.activeUser.nickname}`
                      : '账号已临时停用，随时可通过原邮箱重新登录恢复',
                    'info',
                  );
                } else {
                  onToast(
                    res.activeUser
                      ? `账号已永久注销，已切换至 ${res.activeUser.nickname}`
                      : '账号已永久注销，感谢你的使用',
                    'info',
                  );
                }
              }}
              onOpenDataExport={() => {
                onAccountSecurityOpenChange(false);
                onDataExportOpenChange(true);
              }}
              onNotify={(msg, tone = 'info') => onToast(msg, tone)}
            />
          </React.Suspense>
        </ErrorBoundary>
      )}

      {user && dataExportOpen && (
        <ErrorBoundary
          variant="dialog"
          resetKeys={[dataExportOpen, user.id]}
          onClose={() => onDataExportOpenChange(false)}
        >
          <React.Suspense fallback={<DialogLoadingFallback />}>
            <DataExportDialog
              open={dataExportOpen}
              onOpenChange={onDataExportOpenChange}
              onToast={onToast}
            />
          </React.Suspense>
        </ErrorBoundary>
      )}

      {discoverDrawerOpen && (
        <ErrorBoundary
          variant="dialog"
          onClose={() => onDiscoverDrawerOpenChange(false)}
        >
          <React.Suspense fallback={<DialogLoadingFallback />}>
            <MobileDiscoverDrawer
              {...sharedDiscoverCardProps}
              open={discoverDrawerOpen}
              onOpenChange={onDiscoverDrawerOpenChange}
            />
          </React.Suspense>
        </ErrorBoundary>
      )}

      {feedMuteTarget && (
        <ErrorBoundary
          variant="dialog"
          resetKeys={[feedMuteTarget.userId]}
          onClose={onCloseFeedMuteTarget}
        >
          <React.Suspense fallback={<DialogLoadingFallback />}>
            <MuteOptionsDialog
              open={Boolean(feedMuteTarget)}
              target={feedMuteTarget}
              onOpenChange={(open) => {
                if (!open) onCloseFeedMuteTarget();
              }}
              onMuted={(result) => {
                onToast(`已屏蔽 ${result.nickname}，其动态已从信息流隐藏`);
              }}
            />
          </React.Suspense>
        </ErrorBoundary>
      )}

      {feedBlockTarget && (
        <ErrorBoundary
          variant="dialog"
          resetKeys={[feedBlockTarget.userId]}
          onClose={() => {
            onCloseFeedBlockTarget();
            setFeedBlockError(null);
          }}
        >
          <React.Suspense fallback={<DialogLoadingFallback />}>
            <ConfirmDialog
              open={Boolean(feedBlockTarget)}
              onOpenChange={(open) => {
                if (!feedBlocking && !open) {
                  onCloseFeedBlockTarget();
                  setFeedBlockError(null);
                }
              }}
              title={
                feedBlockTarget
                  ? `确认拉黑 ${feedBlockTarget.nickname}？`
                  : '确认拉黑该用户？'
              }
              description="拉黑后将自动解除双方关注，隐藏其所有动态与评论，并禁止互相私信和互动。对方不会收到拉黑通知。"
              confirmLabel="确认拉黑"
              cancelLabel="取消"
              variant="destructive"
              loading={feedBlocking}
              error={feedBlockError}
              onConfirm={async () => {
                if (!feedBlockTarget || feedBlocking) return;
                setFeedBlocking(true);
                setFeedBlockError(null);
                try {
                  await blockUser(feedBlockTarget.userId);
                  const blockedId = feedBlockTarget.userId;
                  const blockedName = feedBlockTarget.nickname;
                  emitSafetySync({
                    userId: blockedId,
                    action: 'block',
                    nickname: blockedName,
                  });
                  onCloseFeedBlockTarget();
                  onToast(`已拉黑 ${blockedName}`);
                } catch (err) {
                  setFeedBlockError(
                    err instanceof ApiError
                      ? err.message
                      : '拉黑失败，请稍后重试',
                  );
                } finally {
                  setFeedBlocking(false);
                }
              }}
              testId="feed-block-confirm-dialog"
            />
          </React.Suspense>
        </ErrorBoundary>
      )}

      {feedReportTarget && (
        <ErrorBoundary
          variant="dialog"
          resetKeys={[feedReportTarget.targetType, feedReportTarget.targetId]}
          onClose={onCloseFeedReportTarget}
        >
          <React.Suspense fallback={<DialogLoadingFallback />}>
            <ReportDialog
              open={Boolean(feedReportTarget)}
              target={feedReportTarget}
              onOpenChange={(open) => {
                if (!open) onCloseFeedReportTarget();
              }}
              onSubmitted={(msg) => onToast(msg)}
              onQuickMuted={(_authorId, nickname) => {
                onToast(`已屏蔽 ${nickname || '该用户'}`);
              }}
              onQuickBlocked={(_authorId, nickname) => {
                onToast(`已拉黑 ${nickname || '该用户'}`);
              }}
              onViewReports={
                onOpenSafetyLists
                  ? () => onOpenSafetyLists('reports')
                  : undefined
              }
            />
          </React.Suspense>
        </ErrorBoundary>
      )}

      {editingPost && (
        <ErrorBoundary
          variant="dialog"
          resetKeys={[editingPost.id]}
          onClose={onCloseEditingPost}
        >
          <React.Suspense fallback={<DialogLoadingFallback />}>
            <EditPostDialog
              open={Boolean(editingPost)}
              post={editingPost}
              currentUser={user}
              onOpenChange={(open) => {
                if (!open) onCloseEditingPost();
              }}
              onSaved={(updated) => {
                onSyncUpdatedPost(updated, {
                  refreshDiscover: true,
                  toastMessage: '动态已更新',
                });
              }}
            />
          </React.Suspense>
        </ErrorBoundary>
      )}

      {historyPostId && (
        <ErrorBoundary
          variant="dialog"
          resetKeys={[historyPostId]}
          onClose={onCloseHistoryPostId}
        >
          <React.Suspense fallback={<DialogLoadingFallback />}>
            <PostEditHistoryDialog
              open={Boolean(historyPostId)}
              postId={historyPostId}
              onOpenChange={(open) => {
                if (!open) onCloseHistoryPostId();
              }}
            />
          </React.Suspense>
        </ErrorBoundary>
      )}

      {deletingPost && (
        <ErrorBoundary
          variant="dialog"
          resetKeys={[deletingPost.id]}
          onClose={() => {
            onCloseDeletingPost();
            setDeletePostError(null);
          }}
        >
          <React.Suspense fallback={<DialogLoadingFallback />}>
            <ConfirmDialog
              open={Boolean(deletingPost)}
              onOpenChange={(open) => {
                if (!deletingPostBusy && !open) {
                  onCloseDeletingPost();
                  setDeletePostError(null);
                }
              }}
              title="确认删除这条动态？"
              description="删除后将永久移除该动态及其全部评论与互动记录，此操作无法撤销。"
              confirmLabel="确认删除"
              cancelLabel="取消"
              variant="destructive"
              loading={deletingPostBusy}
              error={deletePostError}
              testId="delete-post-confirm-dialog"
              onConfirm={async () => {
                if (!deletingPost || deletingPostBusy) return;
                setDeletingPostBusy(true);
                setDeletePostError(null);
                try {
                  await deletePost(deletingPost.id);
                  onPostDeleted(deletingPost.id);
                  onCloseDeletingPost();
                  onToast('动态已删除', 'success');
                } catch (err) {
                  setDeletePostError(
                    err instanceof ApiError
                      ? err.message
                      : '删除动态失败，请稍后重试',
                  );
                } finally {
                  setDeletingPostBusy(false);
                }
              }}
            />
          </React.Suspense>
        </ErrorBoundary>
      )}

      {redraftingPost && (
        <ErrorBoundary
          variant="dialog"
          resetKeys={[redraftingPost.id]}
          onClose={() => {
            onCloseRedraftingPost();
            setRedraftPostError(null);
          }}
        >
          <React.Suspense fallback={<DialogLoadingFallback />}>
            <ConfirmDialog
              open={Boolean(redraftingPost)}
              onOpenChange={(open) => {
                if (!redraftingPostBusy && !open) {
                  onCloseRedraftingPost();
                  setRedraftPostError(null);
                }
              }}
              title="确认删除并重新编辑？"
              description="确认后将永久删除原动态，该动态已获得的点赞、转发、评论与投票记录将全部丢失且无法撤销；原正文、已上传配图、投票选项与发布设置会自动回填到发布器，供你修改后重新发布。"
              confirmLabel="删除并重新编辑"
              cancelLabel="取消"
              variant="destructive"
              loading={redraftingPostBusy}
              error={redraftPostError}
              testId="delete-and-redraft-confirm-dialog"
              onConfirm={async () => {
                if (!redraftingPost || redraftingPostBusy) return;
                setRedraftingPostBusy(true);
                setRedraftPostError(null);
                try {
                  let fullPost = redraftingPost;
                  if (redraftingPost.contentTruncated) {
                    const detailRes = await getPost(redraftingPost.id, {
                      commentLimit: 0,
                    });
                    fullPost = detailRes.post;
                  }
                  const payload = buildRedraftPayloadFromPost(fullPost);
                  await deletePost(redraftingPost.id);
                  onPostDeleted(redraftingPost.id);
                  onCloseRedraftingPost();
                  onRedraftReady(payload);
                  onToast('原动态已删除，内容已回填至发布器', 'success');
                } catch (err) {
                  setRedraftPostError(
                    err instanceof ApiError
                      ? err.message
                      : '删除并回填失败，原动态未受影响，请稍后重试',
                  );
                } finally {
                  setRedraftingPostBusy(false);
                }
              }}
            />
          </React.Suspense>
        </ErrorBoundary>
      )}

      {listsManagerOpen && user && (
        <ErrorBoundary
          variant="dialog"
          resetKeys={[listsManagerInitialId, activeListId]}
          onClose={() => onListsManagerOpenChange(false)}
        >
          <React.Suspense fallback={<DialogLoadingFallback />}>
            <UserListsManagerDialog
              open={listsManagerOpen}
              onOpenChange={onListsManagerOpenChange}
              initialSelectedListId={listsManagerInitialId}
              activeListId={activeListId}
              onSelectListTimeline={onSelectListTimeline}
              onOpenCuratedList={onOpenCuratedList}
              onOpenUser={onOpenUserProfile}
              onListsChanged={onUserListsReplaced}
              onToast={onToast}
            />
          </React.Suspense>
        </ErrorBoundary>
      )}

      {addToListTarget && user && (
        <ErrorBoundary
          variant="dialog"
          resetKeys={[addToListTarget.id, user.id]}
          onClose={onCloseAddToListTarget}
        >
          <React.Suspense fallback={<DialogLoadingFallback />}>
            <AddToListDialog
              open={Boolean(addToListTarget)}
              onOpenChange={(open) => {
                if (!open) onCloseAddToListTarget();
              }}
              targetUser={addToListTarget}
              onToast={onToast}
              onListsChanged={onAddToListChanged}
            />
          </React.Suspense>
        </ErrorBoundary>
      )}

      {bookmarkCollectionTarget && user && (
        <ErrorBoundary
          variant="dialog"
          resetKeys={[bookmarkCollectionTarget.postId, user.id]}
          onClose={onCloseBookmarkCollectionTarget}
        >
          <React.Suspense fallback={<DialogLoadingFallback />}>
            <BookmarkCollectionPickerDialog
              open={Boolean(bookmarkCollectionTarget)}
              onOpenChange={(open) => {
                if (!open) onCloseBookmarkCollectionTarget();
              }}
              postId={bookmarkCollectionTarget.postId}
              postPreview={bookmarkCollectionTarget.postPreview}
              onToast={onToast}
              onMembershipChanged={onBookmarkCollectionMembershipChanged}
            />
          </React.Suspense>
        </ErrorBoundary>
      )}

      {shortcutsHelpOpen && (
        <ErrorBoundary
          variant="dialog"
          resetKeys={[shortcutsHelpOpen]}
          onClose={() => onShortcutsHelpOpenChange(false)}
        >
          <React.Suspense fallback={<DialogLoadingFallback />}>
            <KeyboardShortcutsDialog
              open={shortcutsHelpOpen}
              onOpenChange={onShortcutsHelpOpenChange}
            />
          </React.Suspense>
        </ErrorBoundary>
      )}

      {globalSearchOpen && (
        <ErrorBoundary
          variant="dialog"
          resetKeys={[globalSearchOpen, activeNav]}
          onClose={() => onGlobalSearchOpenChange(false)}
        >
          <React.Suspense fallback={<DialogLoadingFallback />}>
            <GlobalSearchModal
              open={globalSearchOpen}
              onOpenChange={onGlobalSearchOpenChange}
              searchBoxProps={globalSearchBoxProps}
              restoreFocusTarget={globalSearchRestoreFocusTarget}
            />
          </React.Suspense>
        </ErrorBoundary>
      )}
    </>
  );
}
