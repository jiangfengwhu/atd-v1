import {
  ArrowLeft,
  Bell,
  Clock,
  Download,
  List,
  Loader2,
  LogIn,
  Rss,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  UserCheck,
} from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { ThemeSwitcher } from '@/components/ThemeSwitcher';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { useTheme } from '@/hooks/useTheme';
import { type AccountSummary, api, type UserProfile } from '@/lib/api';
import { navigateToPath } from '@/lib/navigation';
import {
  getSettingsSectionMeta,
  getSettingsSectionPath,
  parseSettingsSection,
  SETTINGS_SECTIONS,
  type SettingsSectionId,
} from '@/lib/settingsRoutes';
import { cn } from '@/lib/utils';

const AuthDialog = React.lazy(() =>
  import('@/components/AuthDialog').then((m) => ({ default: m.AuthDialog })),
);
const ProfileSettingsPanel = React.lazy(() =>
  import('@/components/ProfileDialog').then((m) => ({
    default: m.ProfileSettingsPanel,
  })),
);
const AccountSecurityPanel = React.lazy(() =>
  import('@/components/AccountSecurityDialog').then((m) => ({
    default: m.AccountSecurityPanel,
  })),
);
const SafetyListsPanel = React.lazy(() =>
  import('@/components/SafetyListsDialog').then((m) => ({
    default: m.SafetyListsPanel,
  })),
);
const FollowingFeedPreferencesPanel = React.lazy(() =>
  import('@/components/FollowingFeedPreferencesPanel').then((m) => ({
    default: m.FollowingFeedPreferencesPanel,
  })),
);
const NotificationPreferencesPanel = React.lazy(() =>
  import('@/components/NotificationPreferencesDialog').then((m) => ({
    default: m.NotificationPreferencesPanel,
  })),
);
const DataExportPanel = React.lazy(() =>
  import('@/components/DataExportDialog').then((m) => ({
    default: m.DataExportPanel,
  })),
);
const UserListsManagerPanel = React.lazy(() =>
  import('@/components/UserListsManagerDialog').then((m) => ({
    default: m.UserListsManagerPanel,
  })),
);
const ScheduledPostsPanel = React.lazy(() =>
  import('@/components/ScheduledPostsDialog').then((m) => ({
    default: m.ScheduledPostsPanel,
  })),
);

const SECTION_ICONS: Record<SettingsSectionId, typeof UserCheck> = {
  profile: UserCheck,
  security: ShieldCheck,
  privacy: Shield,
  feed: Rss,
  notifications: Bell,
  export: Download,
  lists: List,
  scheduled: Clock,
};

function PanelLoadingFallback() {
  return (
    <div
      role="status"
      aria-busy="true"
      className="flex min-h-[240px] items-center justify-center gap-2 text-xs text-ink-muted"
    >
      <Loader2 className="h-4 w-4 animate-spin text-accent-text" />
      <span>正在加载设置模块...</span>
    </div>
  );
}

export interface SettingsPageProps {
  pathname: string;
}

export function SettingsPage({ pathname }: SettingsPageProps) {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const { showToast } = useToast();

  const [authLoading, setAuthLoading] = React.useState(true);
  const [user, setUser] = React.useState<UserProfile | null>(null);
  const [, setAccounts] = React.useState<AccountSummary[]>([]);
  const [authDialogOpen, setAuthDialogOpen] = React.useState(false);

  const activeSection = React.useMemo(
    () => parseSettingsSection(pathname),
    [pathname],
  );
  const activeMeta = React.useMemo(
    () => getSettingsSectionMeta(activeSection),
    [activeSection],
  );
  const ActiveIcon = SECTION_ICONS[activeSection];

  const loadSession = React.useCallback(async () => {
    setAuthLoading(true);
    try {
      const meRes = await api.me();
      setUser(meRes.authenticated ? meRes.user : null);
      if (meRes.authenticated && meRes.user) {
        const accRes = await api.listAccounts().catch(() => ({ accounts: [] }));
        setAccounts(accRes.accounts);
      } else {
        setAccounts([]);
      }
    } catch {
      setUser(null);
      setAccounts([]);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadSession();
  }, [loadSession]);

  React.useEffect(() => {
    document.title = `${activeMeta.label} · 设置中心`;
  }, [activeMeta.label]);

  const handleSelectSection = (section: SettingsSectionId) => {
    const nextPath = getSettingsSectionPath(section);
    navigateToPath(nextPath);
  };

  const handleGoHome = () => {
    navigateToPath('/');
  };

  return (
    <div
      data-testid="settings-page"
      className="min-h-screen bg-canvas text-ink-primary"
    >
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-line-subtle bg-surface/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              data-testid="settings-back-home-btn"
              onClick={handleGoHome}
              className="h-8 gap-1.5 rounded-full px-3 text-xs font-semibold text-ink-secondary hover:text-ink-primary"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>返回社区</span>
            </Button>
            <div className="h-4 w-px bg-line-subtle" aria-hidden="true" />
            <div className="flex min-w-0 items-center gap-2">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-text">
                <SlidersHorizontal className="h-3.5 w-3.5" />
              </div>
              <h1 className="truncate text-sm font-bold text-ink-primary sm:text-base">
                设置中心
              </h1>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            {user && (
              <div className="hidden items-center gap-2 rounded-full border border-line-subtle bg-surface-subtle py-1 pl-1.5 pr-3 sm:flex">
                <AvatarBadge
                  nickname={user.nickname}
                  seed={user.avatarSeed}
                  avatarUrl={user.avatarUrl}
                  size="sm"
                />
                <span className="max-w-[120px] truncate text-xs font-semibold text-ink-primary">
                  {user.nickname}
                </span>
              </div>
            )}
            <ThemeSwitcher
              theme={theme}
              resolvedTheme={resolvedTheme}
              setTheme={setTheme}
              testId="settings-theme-toggle"
              variant="segmented"
            />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
        {authLoading ? (
          <div
            role="status"
            aria-busy="true"
            className="flex min-h-[320px] items-center justify-center gap-2 rounded-2xl border border-line-subtle bg-surface text-sm text-ink-muted shadow-card"
          >
            <Loader2 className="h-5 w-5 animate-spin text-accent-text" />
            <span>正在验证登录状态...</span>
          </div>
        ) : !user ? (
          <section
            data-testid="settings-auth-gate"
            className="mx-auto max-w-md rounded-2xl border border-line-subtle bg-surface p-6 text-center shadow-card sm:p-8"
          >
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-soft text-accent-text">
              <SlidersHorizontal className="h-6 w-6" />
            </div>
            <h2 className="text-lg font-bold text-ink-primary">
              请先登录以访问设置中心
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
              管理个人资料、账号安全、隐私与屏蔽、通知偏好、数据导出及定时发布队列需要登录账号。
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <Button
                type="button"
                variant="gradient"
                data-testid="settings-auth-login-btn"
                onClick={() => setAuthDialogOpen(true)}
                className="h-9 rounded-full px-5 text-xs font-semibold"
              >
                <LogIn className="h-3.5 w-3.5" />
                登录 / 注册
              </Button>
              <Button
                type="button"
                variant="outline"
                data-testid="settings-auth-home-btn"
                onClick={handleGoHome}
                className="h-9 rounded-full px-5 text-xs font-semibold"
              >
                返回社区首页
              </Button>
            </div>
          </section>
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-[232px_minmax(0,1fr)]">
            {/* Mobile Horizontal Segmented Nav */}
            <nav
              aria-label="设置分区导航"
              data-testid="settings-mobile-nav"
              className="flex gap-1.5 overflow-x-auto pb-1 md:hidden"
            >
              {SETTINGS_SECTIONS.map((section) => {
                const Icon = SECTION_ICONS[section.id];
                const isActive = section.id === activeSection;
                return (
                  <a
                    key={section.id}
                    href={section.path}
                    data-testid={`settings-mobile-nav-${section.id}`}
                    aria-current={isActive ? 'page' : undefined}
                    onClick={(e) => {
                      if (
                        e.metaKey ||
                        e.ctrlKey ||
                        e.shiftKey ||
                        e.altKey ||
                        e.button !== 0
                      ) {
                        return;
                      }
                      e.preventDefault();
                      handleSelectSection(section.id);
                    }}
                    className={cn(
                      'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition',
                      isActive
                        ? 'border-accent bg-accent-soft text-accent-text'
                        : 'border-line-subtle bg-surface text-ink-secondary hover:bg-surface-muted hover:text-ink-primary',
                    )}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{section.label}</span>
                  </a>
                );
              })}
            </nav>

            {/* Desktop Sidebar Nav */}
            <aside className="hidden md:block">
              <nav
                aria-label="设置分区导航"
                data-testid="settings-desktop-nav"
                className="sticky top-20 space-y-1 rounded-2xl border border-line-subtle bg-surface p-2 shadow-card"
              >
                {SETTINGS_SECTIONS.map((section) => {
                  const Icon = SECTION_ICONS[section.id];
                  const isActive = section.id === activeSection;
                  return (
                    <a
                      key={section.id}
                      href={section.path}
                      data-testid={`settings-nav-${section.id}`}
                      aria-current={isActive ? 'page' : undefined}
                      onClick={(e) => {
                        if (
                          e.metaKey ||
                          e.ctrlKey ||
                          e.shiftKey ||
                          e.altKey ||
                          e.button !== 0
                        ) {
                          return;
                        }
                        e.preventDefault();
                        handleSelectSection(section.id);
                      }}
                      className={cn(
                        'flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold transition',
                        isActive
                          ? 'bg-accent-soft text-accent-text shadow-sm ring-1 ring-info-border'
                          : 'text-ink-secondary hover:bg-surface-muted hover:text-ink-primary',
                      )}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{section.label}</span>
                    </a>
                  );
                })}
              </nav>
            </aside>

            {/* Active Settings Section Content */}
            <section
              data-testid={`settings-section-${activeSection}`}
              className="min-w-0 rounded-2xl border border-line-subtle bg-surface p-5 shadow-card sm:p-6"
            >
              <div className="mb-5 flex items-start gap-3 border-b border-line-subtle pb-4">
                <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-accent-soft text-accent-text">
                  <ActiveIcon className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <h2
                    data-testid="settings-section-title"
                    className="text-lg font-bold text-ink-primary"
                  >
                    {activeMeta.label}
                  </h2>
                  <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">
                    {activeMeta.description}
                  </p>
                </div>
              </div>

              <ErrorBoundary
                variant="page"
                resetKeys={[activeSection, user.id]}
              >
                <React.Suspense fallback={<PanelLoadingFallback />}>
                  {activeSection === 'profile' && (
                    <ProfileSettingsPanel
                      active
                      user={user}
                      onUpdated={(updated) => {
                        setUser(updated);
                        showToast('个人资料已保存', 'success');
                      }}
                      onLinksVerified={(updated) => {
                        setUser(updated);
                      }}
                    />
                  )}

                  {activeSection === 'security' && (
                    <AccountSecurityPanel
                      active
                      user={user}
                      initialTab="sessions"
                      onEmailUpdated={(updated, revokedCount) => {
                        setUser(updated);
                        showToast(
                          revokedCount > 0
                            ? `绑定邮箱已更新为 ${updated.email}，已下线其他 ${revokedCount} 台设备`
                            : `绑定邮箱已更新为 ${updated.email}`,
                          'success',
                        );
                      }}
                      onAccountClosed={(res, reason) => {
                        setUser(res.activeUser);
                        setAccounts(res.accounts);
                        if (reason === 'deactivated') {
                          showToast(
                            res.activeUser
                              ? `账号已临时停用，已切换至 ${res.activeUser.nickname}`
                              : '账号已临时停用，随时可通过原邮箱重新登录恢复',
                            'info',
                          );
                        } else {
                          showToast(
                            res.activeUser
                              ? `账号已永久注销，已切换至 ${res.activeUser.nickname}`
                              : '账号已永久注销，感谢你的使用',
                            'info',
                          );
                        }
                        if (!res.activeUser) {
                          navigateToPath('/');
                        }
                      }}
                      onOpenDataExport={() => handleSelectSection('export')}
                      onAccessibilityUpdated={(nextRequireAltText) => {
                        setUser((prev) =>
                          prev
                            ? { ...prev, requireAltText: nextRequireAltText }
                            : prev,
                        );
                      }}
                      onNotify={(msg, tone = 'info') => showToast(msg, tone)}
                    />
                  )}

                  {activeSection === 'privacy' && (
                    <SafetyListsPanel
                      active
                      user={user}
                      initialTab="privacy"
                      onOpenUser={(targetUserId) =>
                        navigateToPath(
                          `/users/${encodeURIComponent(targetUserId)}`,
                        )
                      }
                      onOpenPost={(postId) =>
                        navigateToPath(`/posts/${encodeURIComponent(postId)}`)
                      }
                      onOpenModerationList={(listId) =>
                        navigateToPath(
                          `/moderation-lists/${encodeURIComponent(listId)}`,
                        )
                      }
                      onOpenDataExport={() => handleSelectSection('export')}
                      onPrivacyUpdated={(nextPrivate) => {
                        setUser((prev) =>
                          prev ? { ...prev, isPrivate: nextPrivate } : prev,
                        );
                      }}
                      onPostSubscriptionPolicyUpdated={(nextPolicy) => {
                        setUser((prev) =>
                          prev
                            ? { ...prev, postSubscriptionPolicy: nextPolicy }
                            : prev,
                        );
                      }}
                      onAccessibilityUpdated={(nextRequireAltText) => {
                        setUser((prev) =>
                          prev
                            ? { ...prev, requireAltText: nextRequireAltText }
                            : prev,
                        );
                      }}
                      onLanguagePreferencesUpdated={(prefs) => {
                        setUser((prev) =>
                          prev
                            ? {
                                ...prev,
                                preferredLanguages: prefs.preferredLanguages,
                                defaultPostLanguage: prefs.defaultPostLanguage,
                              }
                            : prev,
                        );
                      }}
                      onChanged={(msg, tone = 'info') => showToast(msg, tone)}
                    />
                  )}

                  {activeSection === 'feed' && (
                    <FollowingFeedPreferencesPanel
                      active
                      user={user}
                      onPreferencesUpdated={(next) => {
                        setUser((prev) =>
                          prev
                            ? {
                                ...prev,
                                followingHideReposts: next.followingHideReposts,
                                followingHideReplies: next.followingHideReplies,
                                followingHideQuotes: next.followingHideQuotes,
                              }
                            : prev,
                        );
                      }}
                      onOpenUser={(targetUserId) =>
                        navigateToPath(
                          `/users/${encodeURIComponent(targetUserId)}`,
                        )
                      }
                      onToast={showToast}
                    />
                  )}

                  {activeSection === 'notifications' && (
                    <NotificationPreferencesPanel
                      active
                      onOpenUser={(targetUserId) =>
                        navigateToPath(
                          `/users/${encodeURIComponent(targetUserId)}`,
                        )
                      }
                      onToast={showToast}
                    />
                  )}

                  {activeSection === 'export' && (
                    <DataExportPanel
                      active
                      onToast={(msg) => showToast(msg, 'success')}
                    />
                  )}

                  {activeSection === 'lists' && (
                    <UserListsManagerPanel
                      active
                      embedded
                      onSelectListTimeline={(listId) =>
                        navigateToPath(`/?list=${encodeURIComponent(listId)}`)
                      }
                      onOpenUser={(targetUserId) =>
                        navigateToPath(
                          `/users/${encodeURIComponent(targetUserId)}`,
                        )
                      }
                      onToast={(msg) => showToast(msg, 'success')}
                    />
                  )}

                  {activeSection === 'scheduled' && (
                    <ScheduledPostsPanel
                      active
                      embedded
                      onPublishedNow={(postId) => {
                        showToast('定时动态已立即发布', 'success');
                        navigateToPath(`/posts/${encodeURIComponent(postId)}`);
                      }}
                    />
                  )}
                </React.Suspense>
              </ErrorBoundary>
            </section>
          </div>
        )}
      </main>

      {authDialogOpen && (
        <React.Suspense fallback={null}>
          <AuthDialog
            open={authDialogOpen}
            mode="login"
            onOpenChange={setAuthDialogOpen}
            onSuccess={(authedUser) => {
              setUser(authedUser);
              setAuthDialogOpen(false);
              void api
                .listAccounts()
                .then((res) => setAccounts(res.accounts))
                .catch(() => {});
            }}
          />
        </React.Suspense>
      )}
    </div>
  );
}
