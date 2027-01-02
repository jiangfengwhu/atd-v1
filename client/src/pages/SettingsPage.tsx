import {
  ArrowLeft,
  Bell,
  Clock,
  Download,
  List,
  Loader2,
  LogIn,
  Palette,
  Rss,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  UserCheck,
} from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { ThemeSwitcher } from '@/components/ThemeSwitcher';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { useTheme } from '@/hooks/useTheme';
import { syncActiveAccessibilityPreferencesUser } from '@/lib/accessibilityPreferences';
import type { UserProfile } from '@/lib/apiTypes';
import { me } from '@/lib/authApi';
import { syncActiveDisplayPreferencesUser } from '@/lib/displayPreferences';
import { navigateToPath } from '@/lib/navigation';
import {
  POSTING_DEFAULTS_EVENT,
  type PostingDefaultsEventDetail,
} from '@/lib/postingDefaults';
import { buildFeedHref } from '@/lib/routes';
import { syncPrivatePageSeoHead } from '@/lib/seo-head';
import {
  resolveSettingsNavigationGuard,
  type SettingsDirtyGuardKind,
  type SettingsDirtyRegistry,
  shouldPromptBeforeUnload,
} from '@/lib/settingsDirtyGuard';
import {
  DEFAULT_SETTINGS_SECTION,
  getSettingsSectionMeta,
  getSettingsSectionPath,
  matchSettingsSection,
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
const AppearancePreferencesPanel = React.lazy(() =>
  import('@/components/AppearancePreferencesPanel').then((m) => ({
    default: m.AppearancePreferencesPanel,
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
const NotFoundView = React.lazy(() =>
  import('@/components/NotFoundView').then((m) => ({
    default: m.NotFoundView,
  })),
);

const SECTION_ICONS: Record<SettingsSectionId, typeof UserCheck> = {
  profile: UserCheck,
  security: ShieldCheck,
  privacy: Shield,
  feed: Rss,
  appearance: Palette,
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

export function shouldSyncSettingsPreferences(state: {
  authLoading: boolean;
  sessionSyncError: boolean;
  user: UserProfile | null;
}): boolean {
  if (state.authLoading) return false;
  if (state.sessionSyncError && !state.user) return false;
  return true;
}

export function SettingsPage({ pathname }: SettingsPageProps) {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const { showToast } = useToast();

  const [authLoading, setAuthLoading] = React.useState(true);
  const [sessionSyncError, setSessionSyncError] = React.useState(false);
  const [user, setUser] = React.useState<UserProfile | null>(null);
  const [authDialogOpen, setAuthDialogOpen] = React.useState(false);
  const [dirtyRegistry, setDirtyRegistry] =
    React.useState<SettingsDirtyRegistry>({});
  const [pendingNavigationPath, setPendingNavigationPath] = React.useState<
    string | null
  >(null);
  const mobileNavRefs = React.useRef<
    Partial<Record<SettingsSectionId, HTMLAnchorElement | null>>
  >({});

  const updateSectionDirtyState = React.useCallback(
    (
      section: SettingsSectionId,
      patch: {
        dirty?: boolean;
        busy?: boolean;
        kind?: SettingsDirtyGuardKind;
      },
    ) => {
      setDirtyRegistry((prev) => {
        const current = prev[section] ?? { dirty: false, busy: false };
        const nextDirty = patch.dirty ?? current.dirty;
        const nextBusy = patch.busy ?? current.busy;
        const nextKind = patch.kind ?? current.kind;
        if (!nextDirty && !nextBusy) {
          if (!(section in prev)) return prev;
          const next = { ...prev };
          delete next[section];
          return next;
        }
        if (
          current.dirty === nextDirty &&
          current.busy === nextBusy &&
          current.kind === nextKind
        ) {
          return prev;
        }
        return {
          ...prev,
          [section]: {
            dirty: nextDirty,
            busy: nextBusy,
            kind: nextKind,
          },
        };
      });
    },
    [],
  );

  const handleProfileDirtyChange = React.useCallback(
    (dirty: boolean) => {
      updateSectionDirtyState('profile', { dirty, kind: 'profile' });
    },
    [updateSectionDirtyState],
  );

  const handleProfileBusyChange = React.useCallback(
    (busy: boolean) => {
      updateSectionDirtyState('profile', { busy, kind: 'profile' });
    },
    [updateSectionDirtyState],
  );

  const handleSecurityUnsavedRecoveryCodesChange = React.useCallback(
    (dirty: boolean) => {
      updateSectionDirtyState('security', {
        dirty,
        kind: 'security_recovery',
      });
    },
    [updateSectionDirtyState],
  );

  const handleFeedPendingAutoSaveChange = React.useCallback(
    (dirty: boolean) => {
      updateSectionDirtyState('feed', {
        dirty,
        kind: 'pending_autosave',
      });
    },
    [updateSectionDirtyState],
  );

  const handleAppearancePendingAutoSaveChange = React.useCallback(
    (dirty: boolean) => {
      updateSectionDirtyState('appearance', {
        dirty,
        kind: 'pending_autosave',
      });
    },
    [updateSectionDirtyState],
  );

  const activeSection = React.useMemo(
    () => matchSettingsSection(pathname),
    [pathname],
  );
  const focusSecuritySessions = React.useMemo(() => {
    if (activeSection !== 'security' || typeof window === 'undefined') {
      return false;
    }
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get('focus') === 'sessions';
    } catch {
      return false;
    }
  }, [activeSection]);
  const activeMeta = React.useMemo(
    () => (activeSection ? getSettingsSectionMeta(activeSection) : null),
    [activeSection],
  );
  const ActiveIcon = activeSection ? SECTION_ICONS[activeSection] : null;

  const loadSession = React.useCallback(async () => {
    setAuthLoading(true);
    setSessionSyncError(false);
    try {
      const meRes = await me();
      setSessionSyncError(false);
      setUser(meRes.authenticated ? meRes.user : null);
    } catch {
      setSessionSyncError(true);
      setUser(null);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadSession();
  }, [loadSession]);

  React.useEffect(() => {
    if (authLoading) return;
    if (
      !shouldSyncSettingsPreferences({ authLoading, sessionSyncError, user })
    ) {
      return;
    }
    syncActiveDisplayPreferencesUser(user);
    syncActiveAccessibilityPreferencesUser(user);
  }, [authLoading, sessionSyncError, user]);

  React.useEffect(() => {
    const handlePostingDefaultsUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<PostingDefaultsEventDetail>).detail;
      if (!detail) return;
      setUser((prev) => {
        if (!prev) return prev;
        if (detail.userId && detail.userId !== prev.id) return prev;
        return {
          ...prev,
          ...(detail.defaultPostVisibility !== undefined
            ? { defaultPostVisibility: detail.defaultPostVisibility }
            : {}),
          ...(detail.defaultReplyPolicy !== undefined
            ? { defaultReplyPolicy: detail.defaultReplyPolicy }
            : {}),
          ...(detail.defaultReplyRules !== undefined
            ? { defaultReplyRules: detail.defaultReplyRules }
            : {}),
          ...(detail.defaultQuotePolicy !== undefined
            ? { defaultQuotePolicy: detail.defaultQuotePolicy }
            : {}),
          ...(detail.defaultSensitiveMedia !== undefined
            ? { defaultSensitiveMedia: detail.defaultSensitiveMedia }
            : {}),
        };
      });
    };
    window.addEventListener(
      POSTING_DEFAULTS_EVENT,
      handlePostingDefaultsUpdated,
    );
    return () =>
      window.removeEventListener(
        POSTING_DEFAULTS_EVENT,
        handlePostingDefaultsUpdated,
      );
  }, []);

  React.useEffect(() => {
    if (pathname) {
      syncPrivatePageSeoHead();
    }
  }, [pathname]);

  React.useEffect(() => {
    document.title = activeMeta
      ? `${activeMeta.label} · 设置中心`
      : '页面未找到 · 设置中心';
  }, [activeMeta]);

  const hasAuthenticatedUser = Boolean(user);

  React.useEffect(() => {
    if (authLoading || !hasAuthenticatedUser || !activeSection) return;
    const activeEl = mobileNavRefs.current[activeSection];
    if (activeEl && typeof activeEl.scrollIntoView === 'function') {
      activeEl.scrollIntoView({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest',
      });
    }
  }, [activeSection, authLoading, hasAuthenticatedUser]);

  React.useEffect(() => {
    if (!user) {
      setDirtyRegistry({});
      setPendingNavigationPath(null);
      return;
    }
    setDirtyRegistry((prev) => {
      const next: SettingsDirtyRegistry = {};
      if (activeSection && prev[activeSection]) {
        next[activeSection] = prev[activeSection];
      }
      return Object.keys(next).length === Object.keys(prev).length
        ? prev
        : next;
    });
    setPendingNavigationPath(null);
  }, [activeSection, user]);

  const activeGuardDecision = React.useMemo(
    () => resolveSettingsNavigationGuard(activeSection, dirtyRegistry),
    [activeSection, dirtyRegistry],
  );

  React.useEffect(() => {
    if (!shouldPromptBeforeUnload(activeSection, dirtyRegistry)) {
      return;
    }
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [activeSection, dirtyRegistry]);

  const requestNavigate = React.useCallback(
    (nextPath: string) => {
      const decision = resolveSettingsNavigationGuard(
        activeSection,
        dirtyRegistry,
      );
      if (decision.action === 'block_busy') {
        return;
      }
      if (decision.action === 'confirm_discard') {
        setPendingNavigationPath(nextPath);
        return;
      }
      navigateToPath(nextPath);
    },
    [activeSection, dirtyRegistry],
  );

  const handleSelectSection = (section: SettingsSectionId) => {
    if (section === activeSection) return;
    const nextPath = getSettingsSectionPath(section);
    requestNavigate(nextPath);
  };

  const handleGoHome = () => {
    requestNavigate('/');
  };

  const handleConfirmDiscardNavigation = React.useCallback(() => {
    const targetPath = pendingNavigationPath;
    setPendingNavigationPath(null);
    setDirtyRegistry({});
    if (targetPath) {
      navigateToPath(targetPath);
    }
  }, [pendingNavigationPath]);

  const activeDiscardDialog =
    activeGuardDecision.action === 'confirm_discard'
      ? activeGuardDecision.dialog
      : null;

  return (
    <div
      data-testid="settings-page"
      className="min-h-screen bg-canvas text-ink-primary"
    >
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-line-subtle bg-surface/90 pt-safe backdrop-blur-md">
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
              className="scrollbar-none flex gap-1.5 overflow-x-auto pb-1 md:hidden"
            >
              {SETTINGS_SECTIONS.map((section) => {
                const Icon = SECTION_ICONS[section.id];
                const isActive = section.id === activeSection;
                return (
                  <a
                    key={section.id}
                    ref={(el) => {
                      mobileNavRefs.current[section.id] = el;
                    }}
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
            {!activeSection || !activeMeta || !ActiveIcon ? (
              <section
                data-testid="settings-section-not-found"
                className="min-w-0 rounded-2xl border border-line-subtle bg-surface p-5 shadow-card sm:p-6"
              >
                <React.Suspense fallback={<PanelLoadingFallback />}>
                  <NotFoundView
                    density="panel"
                    testId="settings-not-found-view"
                    title="设置页面未找到"
                    description="你访问的设置子页面不存在或路径有误，可从左侧导航切换设置分组，或前往个人资料设置。"
                    currentPath={pathname}
                    primaryAction={{
                      label: '前往个人资料设置',
                      href: getSettingsSectionPath(DEFAULT_SETTINGS_SECTION),
                      onClick: () =>
                        requestNavigate(
                          getSettingsSectionPath(DEFAULT_SETTINGS_SECTION),
                        ),
                      variant: 'gradient',
                      testId: 'settings-not-found-profile-btn',
                    }}
                    secondaryActions={[
                      {
                        label: '返回社区首页',
                        href: '/',
                        onClick: handleGoHome,
                        variant: 'outline',
                        testId: 'settings-not-found-home-btn',
                      },
                    ]}
                  />
                </React.Suspense>
              </section>
            ) : (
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
                  variant="section"
                  resetKeys={[activeSection, user.id]}
                >
                  <React.Suspense fallback={<PanelLoadingFallback />}>
                    {activeSection === 'profile' && (
                      <ProfileSettingsPanel
                        active
                        user={user}
                        onDirtyChange={handleProfileDirtyChange}
                        onBusyChange={handleProfileBusyChange}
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
                        focusSessions={focusSecuritySessions}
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
                        onUnsavedRecoveryCodesChange={
                          handleSecurityUnsavedRecoveryCodesChange
                        }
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
                        onHideCollectionsUpdated={(nextHideCollections) => {
                          setUser((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  hideCollections: nextHideCollections,
                                }
                              : prev,
                          );
                        }}
                        onNoindexUpdated={(nextNoindex) => {
                          setUser((prev) =>
                            prev ? { ...prev, noindex: nextNoindex } : prev,
                          );
                        }}
                        onHideFromLoggedOutUpdated={(nextHideFromLoggedOut) => {
                          setUser((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  hideFromLoggedOut: nextHideFromLoggedOut,
                                }
                              : prev,
                          );
                        }}
                        onPostSubscriptionPolicyUpdated={(nextPolicy) => {
                          setUser((prev) =>
                            prev
                              ? { ...prev, postSubscriptionPolicy: nextPolicy }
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
                                  followingHideReposts:
                                    next.followingHideReposts,
                                  followingHideReplies:
                                    next.followingHideReplies,
                                  followingHideQuotes: next.followingHideQuotes,
                                }
                              : prev,
                          );
                        }}
                        onLanguagePreferencesUpdated={(prefs) => {
                          setUser((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  preferredLanguages: prefs.preferredLanguages,
                                  defaultPostLanguage:
                                    prefs.defaultPostLanguage,
                                }
                              : prev,
                          );
                        }}
                        onPostingDefaultsUpdated={(defaults) => {
                          setUser((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  defaultPostVisibility:
                                    defaults.defaultPostVisibility,
                                  defaultReplyPolicy:
                                    defaults.defaultReplyPolicy,
                                  defaultReplyRules:
                                    defaults.defaultReplyRules ?? null,
                                  defaultQuotePolicy:
                                    defaults.defaultQuotePolicy,
                                  defaultSensitiveMedia:
                                    defaults.defaultSensitiveMedia,
                                }
                              : prev,
                          );
                        }}
                        onPendingAutoSaveChange={
                          handleFeedPendingAutoSaveChange
                        }
                        onOpenUser={(targetUserId) =>
                          navigateToPath(
                            `/users/${encodeURIComponent(targetUserId)}`,
                          )
                        }
                        onToast={showToast}
                      />
                    )}

                    {activeSection === 'appearance' && (
                      <AppearancePreferencesPanel
                        user={user}
                        theme={theme}
                        resolvedTheme={resolvedTheme}
                        setTheme={setTheme}
                        onDisplayPreferencesUpdated={(prefs) => {
                          setUser((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  alwaysExpandCw: prefs.alwaysExpandCw,
                                  mediaDisplayMode: prefs.mediaDisplayMode,
                                  confirmBeforeUnfollow:
                                    prefs.confirmBeforeUnfollow,
                                  confirmBeforeRepost:
                                    prefs.confirmBeforeRepost,
                                  labelPreferences: prefs.labelPreferences,
                                }
                              : prev,
                          );
                        }}
                        onAccessibilityUpdated={(prefs) => {
                          setUser((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  requireAltText: prefs.requireAltText,
                                  autoplayGifs: prefs.autoplayGifs,
                                  reduceMotion: prefs.reduceMotion,
                                  fontScale: prefs.fontScale,
                                  fontFamily: prefs.fontFamily,
                                  contrastMode: prefs.contrastMode,
                                }
                              : prev,
                          );
                        }}
                        onPendingAutoSaveChange={
                          handleAppearancePendingAutoSaveChange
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
                        onToast={(msg, variant = 'success') =>
                          showToast(msg, variant)
                        }
                      />
                    )}

                    {activeSection === 'lists' && (
                      <UserListsManagerPanel
                        active
                        embedded
                        onSelectListTimeline={(listId) =>
                          navigateToPath(buildFeedHref({ listId }))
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
                          navigateToPath(
                            `/posts/${encodeURIComponent(postId)}`,
                          );
                        }}
                      />
                    )}
                  </React.Suspense>
                </ErrorBoundary>
              </section>
            )}
          </div>
        )}
      </main>

      {authDialogOpen && (
        <React.Suspense fallback={null}>
          <AuthDialog
            open={authDialogOpen}
            mode="login"
            onOpenChange={setAuthDialogOpen}
            onSuccess={(authedUser, meta) => {
              setSessionSyncError(false);
              setUser(authedUser);
              setAuthDialogOpen(false);
              if (meta?.usedRecoveryCode) {
                showToast(
                  `已通过备用恢复码登录，剩余 ${meta.recoveryCodesRemaining ?? 0} 个可用恢复码，建议在安全中心重新绑定验证器或重置恢复码。`,
                  'info',
                );
              }
            }}
          />
        </React.Suspense>
      )}

      <ConfirmDialog
        open={pendingNavigationPath !== null && activeDiscardDialog !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setPendingNavigationPath(null);
          }
        }}
        testId={
          activeDiscardDialog?.testId ?? 'settings-profile-discard-dialog'
        }
        title={activeDiscardDialog?.title ?? '放弃未保存的更改？'}
        description={
          activeDiscardDialog?.description ??
          '当前存在尚未保存的更改，离开当前页面后这些更改将被丢弃。'
        }
        cancelLabel={activeDiscardDialog?.cancelLabel ?? '继续编辑'}
        confirmLabel={activeDiscardDialog?.confirmLabel ?? '放弃更改'}
        variant="destructive"
        onConfirm={handleConfirmDiscardNavigation}
      />
    </div>
  );
}
