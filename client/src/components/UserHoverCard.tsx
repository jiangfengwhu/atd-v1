import { Clock, ExternalLink, Loader2, Lock } from 'lucide-react';
import * as React from 'react';
import { createPortal } from 'react-dom';
import { AvatarBadge } from '@/components/AvatarBadge';
import { UserIdentityBadges } from '@/components/UserIdentityBadges';
import type { UserHoverCardProfile } from '@/lib/api';
import {
  AUTH_PROMPT_CONTEXTS,
  type RequireAuthHandler,
} from '@/lib/authPrompt';
import { formatKnownFollowersText } from '@/lib/known-followers';
import { isLoggedOutRestrictedError } from '@/lib/restrictedAuth';
import {
  closeOtherUserHoverCards,
  getCachedUserHoverCard,
  getUserHoverCardCacheEpoch,
  getUserHoverCardViewer,
  invalidateUserHoverCardCache,
  loadUserHoverCard,
  registerUserHoverCardCloser,
  setUserHoverCardViewer,
  subscribeUserHoverCardCacheInvalidation,
} from '@/lib/userHoverCardCache';
import { cn } from '@/lib/utils';

export {
  getCachedUserHoverCard,
  getUserHoverCardViewer,
  invalidateUserHoverCardCache,
  loadUserHoverCard,
  setUserHoverCardViewer,
};

interface HoverInitialUser {
  nickname: string;
  avatarSeed?: string;
  avatarUrl?: string;
  bio?: string;
  isOfficial?: boolean;
  officialBadge?: string;
  isBot?: boolean;
  isPrivate?: boolean;
  handle?: string;
}

interface UserHoverCardProps {
  userId: string;
  initialUser?: HoverInitialUser;
  onOpenProfile?: (userId: string) => void;
  onRequireAuth?: RequireAuthHandler;
  children: React.ReactNode;
  className?: string;
  initialOpenTriggerRef?: React.MutableRefObject<'hover' | 'focus' | null>;
}

const HOVER_OPEN_DELAY_MS = 180;
const FOCUS_OPEN_DELAY_MS = 350;
const CLOSE_DELAY_MS = 160;
const MAX_SCROLL_DRIFT_PX = 400;

function isFinePointerDevice(): boolean {
  if (
    typeof window === 'undefined' ||
    typeof window.matchMedia !== 'function'
  ) {
    return true;
  }
  return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
}

export function UserHoverCard({
  userId,
  initialUser,
  onOpenProfile,
  onRequireAuth,
  children,
  className,
  initialOpenTriggerRef,
}: UserHoverCardProps) {
  const instanceKeyRef = React.useRef<symbol>(Symbol('UserHoverCard'));
  const triggerRef = React.useRef<HTMLSpanElement | null>(null);
  const cardRef = React.useRef<HTMLDivElement | null>(null);
  const openTimerRef = React.useRef<number | null>(null);
  const closeTimerRef = React.useRef<number | null>(null);
  const rafIdRef = React.useRef<number | null>(null);
  const openTriggerTopRef = React.useRef<number | null>(null);
  const lastPointerDownAtRef = React.useRef<number>(0);
  const [open, setOpen] = React.useState(false);
  const [coords, setCoords] = React.useState<{
    top: number;
    left: number;
    placement: 'top' | 'bottom';
  }>({
    top: 0,
    left: 0,
    placement: 'bottom',
  });
  const [profile, setProfile] = React.useState<UserHoverCardProfile | null>(
    () => getCachedUserHoverCard(userId) ?? null,
  );
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState(false);
  const [authRequired, setAuthRequired] = React.useState(false);
  const activeUserIdRef = React.useRef(userId);
  activeUserIdRef.current = userId;
  const invalidationVersionRef = React.useRef(0);

  const clearOpenTimer = React.useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
  }, []);

  const clearCloseTimer = React.useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const cancelPositionRaf = React.useCallback(() => {
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
  }, []);

  const closeImmediately = React.useCallback(() => {
    clearOpenTimer();
    clearCloseTimer();
    cancelPositionRaf();
    openTriggerTopRef.current = null;
    setOpen(false);
  }, [clearOpenTimer, clearCloseTimer, cancelPositionRaf]);

  React.useEffect(() => {
    setProfile(getCachedUserHoverCard(userId) ?? null);
    setError(false);
    setAuthRequired(false);
  }, [userId]);

  React.useEffect(() => {
    return subscribeUserHoverCardCacheInvalidation((targetUserId) => {
      if (!targetUserId || targetUserId === userId) {
        invalidationVersionRef.current += 1;
        setProfile(null);
        setLoading(false);
        setError(false);
        setAuthRequired(false);
      }
    });
  }, [userId]);

  React.useEffect(() => {
    const key = instanceKeyRef.current;
    const unregister = registerUserHoverCardCloser(key, closeImmediately);
    return () => {
      closeImmediately();
      unregister();
    };
  }, [closeImmediately]);

  const updatePosition = React.useCallback((): boolean => {
    const el = triggerRef.current;
    if (!el?.isConnected) return false;
    const rect = el.getBoundingClientRect();
    const isOffscreen =
      (rect.width === 0 && rect.height === 0) ||
      rect.bottom <= 0 ||
      rect.top >= window.innerHeight ||
      rect.right <= 0 ||
      rect.left >= window.innerWidth;
    if (isOffscreen) return false;

    const cardWidth = cardRef.current?.offsetWidth || 288;
    const cardHeight = cardRef.current?.offsetHeight || 200;
    const margin = 8;

    const spaceBelow = window.innerHeight - rect.bottom;
    const placement: 'top' | 'bottom' =
      spaceBelow >= cardHeight + margin || rect.top < cardHeight + margin
        ? 'bottom'
        : 'top';

    const top =
      placement === 'bottom'
        ? Math.min(
            window.innerHeight - cardHeight - margin,
            rect.bottom + margin,
          )
        : Math.max(margin, rect.top - cardHeight - margin);

    const left = Math.max(
      margin,
      Math.min(window.innerWidth - cardWidth - margin, rect.left),
    );

    setCoords((prev) =>
      prev.top === top && prev.left === left && prev.placement === placement
        ? prev
        : { top, left, placement },
    );
    return true;
  }, []);

  const ensureProfileLoaded = React.useCallback(() => {
    if (!userId) return;
    const cached = getCachedUserHoverCard(userId);
    if (cached) {
      setProfile(cached);
      setError(false);
      setAuthRequired(false);
      return;
    }
    setLoading(true);
    setError(false);
    setAuthRequired(false);
    const requestedUserId = userId;
    const requestEpoch = getUserHoverCardCacheEpoch();
    const requestInvalidationVersion = invalidationVersionRef.current;
    const isRequestCurrent = () =>
      activeUserIdRef.current === requestedUserId &&
      getUserHoverCardCacheEpoch() === requestEpoch &&
      invalidationVersionRef.current === requestInvalidationVersion;

    loadUserHoverCard(requestedUserId)
      .then((cardUser) => {
        if (!isRequestCurrent()) return;
        setProfile(cardUser);
        setAuthRequired(false);
        setError(false);
      })
      .catch((err) => {
        if (!isRequestCurrent()) return;
        if (isLoggedOutRestrictedError(err)) {
          setAuthRequired(true);
          setError(false);
        } else {
          setAuthRequired(false);
          setError(true);
        }
      })
      .finally(() => {
        if (!isRequestCurrent()) return;
        setLoading(false);
      });
  }, [userId]);

  const handleOpen = React.useCallback(() => {
    clearOpenTimer();
    clearCloseTimer();
    const el = triggerRef.current;
    if (!el?.isConnected) return;
    if (!updatePosition()) return;

    closeOtherUserHoverCards(instanceKeyRef.current);
    openTriggerTopRef.current = el.getBoundingClientRect().top;
    setOpen(true);
    ensureProfileLoaded();
  }, [clearOpenTimer, clearCloseTimer, ensureProfileLoaded, updatePosition]);

  const scheduleOpen = React.useCallback(
    (delayMs: number) => {
      clearCloseTimer();
      if (open) return;
      clearOpenTimer();
      openTimerRef.current = window.setTimeout(() => {
        openTimerRef.current = null;
        handleOpen();
      }, delayMs);
    },
    [clearCloseTimer, clearOpenTimer, handleOpen, open],
  );

  const scheduleClose = React.useCallback(() => {
    clearOpenTimer();
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      openTriggerTopRef.current = null;
      setOpen(false);
    }, CLOSE_DELAY_MS);
  }, [clearOpenTimer, clearCloseTimer]);

  const handleFocusOut = React.useCallback(
    (e: FocusEvent) => {
      clearOpenTimer();
      const nextTarget = e.relatedTarget as Node | null;
      if (
        nextTarget &&
        (triggerRef.current?.contains(nextTarget) ||
          cardRef.current?.contains(nextTarget))
      ) {
        return;
      }
      scheduleClose();
    },
    [clearOpenTimer, scheduleClose],
  );

  React.useEffect(() => {
    const el = triggerRef.current;
    if (!el) return;

    const handlePointerEnter = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || !isFinePointerDevice()) return;
      scheduleOpen(HOVER_OPEN_DELAY_MS);
    };

    const handlePointerLeave = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      scheduleClose();
    };

    const handlePointerDown = () => {
      lastPointerDownAtRef.current = Date.now();
      clearOpenTimer();
    };

    const handleFocusIn = () => {
      if (!isFinePointerDevice()) return;
      if (Date.now() - lastPointerDownAtRef.current < 300) return;
      scheduleOpen(FOCUS_OPEN_DELAY_MS);
    };

    el.addEventListener('pointerenter', handlePointerEnter);
    el.addEventListener('pointerleave', handlePointerLeave);
    el.addEventListener('pointerdown', handlePointerDown);
    el.addEventListener('focusin', handleFocusIn);
    el.addEventListener('focusout', handleFocusOut);
    return () => {
      el.removeEventListener('pointerenter', handlePointerEnter);
      el.removeEventListener('pointerleave', handlePointerLeave);
      el.removeEventListener('pointerdown', handlePointerDown);
      el.removeEventListener('focusin', handleFocusIn);
      el.removeEventListener('focusout', handleFocusOut);
    };
  }, [scheduleOpen, scheduleClose, clearOpenTimer, handleFocusOut]);

  React.useEffect(() => {
    const initialTrigger = initialOpenTriggerRef?.current;
    if (!initialTrigger || !isFinePointerDevice()) return;
    initialOpenTriggerRef.current = null;
    if (initialTrigger === 'hover') {
      scheduleOpen(HOVER_OPEN_DELAY_MS);
    } else if (initialTrigger === 'focus') {
      const focusable = triggerRef.current?.querySelector<HTMLElement>(
        'a, button, [tabindex]:not([tabindex="-1"])',
      );
      if (
        focusable &&
        document.activeElement !== focusable &&
        (!document.activeElement || document.activeElement === document.body)
      ) {
        focusable.focus({ preventScroll: true });
      }
      scheduleOpen(Math.max(0, FOCUS_OPEN_DELAY_MS - 120));
    }
  }, [initialOpenTriggerRef, scheduleOpen]);

  React.useEffect(() => {
    if (!open) return;

    const handleViewportChange = () => {
      if (rafIdRef.current !== null) return;
      rafIdRef.current = window.requestAnimationFrame(() => {
        rafIdRef.current = null;
        const el = triggerRef.current;
        if (!el?.isConnected) {
          closeImmediately();
          return;
        }
        const rect = el.getBoundingClientRect();
        const driftedTooFar =
          openTriggerTopRef.current !== null &&
          Math.abs(rect.top - openTriggerTopRef.current) > MAX_SCROLL_DRIFT_PX;
        if (driftedTooFar || !updatePosition()) {
          closeImmediately();
        }
      });
    };

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        const wasFocusedInsideCard = Boolean(
          cardRef.current &&
            document.activeElement &&
            cardRef.current.contains(document.activeElement),
        );
        closeImmediately();
        if (wasFocusedInsideCard) {
          const focusable = triggerRef.current?.querySelector<HTMLElement>(
            'a, button, [tabindex]:not([tabindex="-1"])',
          );
          focusable?.focus();
        }
      }
    };

    window.addEventListener('scroll', handleViewportChange, true);
    window.addEventListener('resize', handleViewportChange);
    document.addEventListener('keydown', handleEscape, true);
    return () => {
      cancelPositionRaf();
      window.removeEventListener('scroll', handleViewportChange, true);
      window.removeEventListener('resize', handleViewportChange);
      document.removeEventListener('keydown', handleEscape, true);
    };
  }, [open, closeImmediately, updatePosition, cancelPositionRaf]);

  const displayNickname =
    profile?.nickname ?? initialUser?.nickname ?? '社区用户';
  const displaySeed = profile?.avatarSeed ?? initialUser?.avatarSeed ?? userId;
  const displayAvatarUrl = profile?.avatarUrl ?? initialUser?.avatarUrl ?? '';
  const displayBio = profile?.bio ?? initialUser?.bio ?? '';
  const displayIsOfficial =
    profile?.isOfficial ?? initialUser?.isOfficial ?? false;
  const displayBadge = profile?.officialBadge ?? initialUser?.officialBadge;
  const displayIsBot = profile?.isBot ?? initialUser?.isBot ?? false;
  const displayIsPrivate =
    profile?.isPrivate ?? initialUser?.isPrivate ?? false;
  const displayHandle = profile?.handle ?? initialUser?.handle;

  return (
    <>
      <span
        ref={triggerRef}
        className={cn('inline-flex items-center align-middle', className)}
      >
        {children}
      </span>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <section
            ref={cardRef}
            aria-label={`${displayNickname} 的用户资料名片`}
            data-testid="user-hover-card"
            data-user-id={userId}
            onMouseEnter={clearCloseTimer}
            onMouseLeave={scheduleClose}
            onFocus={clearCloseTimer}
            onBlur={(e) => {
              const nextTarget = e.relatedTarget as Node | null;
              if (
                nextTarget &&
                (cardRef.current?.contains(nextTarget) ||
                  triggerRef.current?.contains(nextTarget))
              ) {
                return;
              }
              scheduleClose();
            }}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              top: `${coords.top}px`,
              left: `${coords.left}px`,
              zIndex: 80,
            }}
            className="w-72 rounded-2xl border border-line-strong bg-surface p-4 shadow-xl ring-1 ring-line-subtle animate-in fade-in-0 zoom-in-95 duration-150"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <AvatarBadge
                  nickname={displayNickname}
                  seed={displaySeed}
                  avatarUrl={displayAvatarUrl}
                  size="lg"
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-sm font-bold text-ink-primary">
                      {displayNickname}
                    </span>
                    {displayIsPrivate && (
                      <span
                        data-testid="hover-card-private-badge"
                        title="私密账号：新关注需经本人手动审批"
                        className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-semibold text-accent-text"
                      >
                        <Lock className="h-2.5 w-2.5" />
                        私密账号
                      </span>
                    )}
                    <UserIdentityBadges
                      isOfficial={displayIsOfficial}
                      officialBadge={displayBadge}
                      isBot={displayIsBot}
                      size="sm"
                    />
                    {profile &&
                      !profile.isSelf &&
                      !profile.isBlockedByMe &&
                      !profile.hasBlockedMe &&
                      (profile.isMutualFollow ||
                      (profile.isFollowing && profile.followsYou) ? (
                        <span
                          data-testid="hover-card-relation-badge"
                          className="inline-flex shrink-0 items-center rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-medium text-accent-text"
                        >
                          互相关注
                        </span>
                      ) : profile.followsYou ? (
                        <span
                          data-testid="hover-card-relation-badge"
                          className="inline-flex shrink-0 items-center rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-medium text-accent-text"
                        >
                          关注了你
                        </span>
                      ) : null)}
                    {profile &&
                      !profile.isSelf &&
                      !profile.isBlockedByMe &&
                      !profile.hasBlockedMe &&
                      !profile.isFollowing &&
                      (profile.hasRequestedFollow ||
                        profile.followRequestStatus === 'pending') && (
                        <span
                          data-testid="hover-card-pending-badge"
                          className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-line-strong bg-surface-subtle px-2 py-0.5 text-[10px] font-medium text-ink-secondary"
                        >
                          <Clock className="h-2.5 w-2.5" />
                          已申请
                        </span>
                      )}
                  </div>
                  <p className="truncate text-[11px] text-ink-muted">
                    @{displayHandle || displayNickname}
                  </p>
                </div>
              </div>

              {onOpenProfile && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpen(false);
                    onOpenProfile(userId);
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-line-strong bg-surface-subtle px-2.5 py-1 text-[11px] font-semibold text-ink-secondary transition hover:border-accent/50 hover:bg-accent-soft hover:text-accent-text"
                >
                  <span>主页</span>
                  <ExternalLink className="h-2.5 w-2.5" />
                </button>
              )}
            </div>

            <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-ink-secondary">
              {displayBio ||
                (authRequired && !profile
                  ? '该用户已设置对未登录访客隐藏资料'
                  : '这个人很低调，还没有填写个人简介 ✨')}
            </p>

            {profile && !profile.isSelf && profile.privateNote?.trim() && (
              <div
                data-testid="hover-card-private-note"
                className="mt-2 flex items-start gap-1.5 rounded-lg border border-line-subtle bg-surface-subtle/80 px-2.5 py-1.5 text-[11px] text-ink-secondary"
              >
                <Lock
                  className="mt-0.5 h-3 w-3 shrink-0 text-ink-muted"
                  aria-hidden="true"
                />
                <span className="line-clamp-2 min-w-0 break-words leading-relaxed">
                  <span className="mr-1 font-medium text-ink-muted">
                    仅自己可见 ·
                  </span>
                  {profile.privateNote.trim()}
                </span>
              </div>
            )}

            <div className="mt-3 flex items-center gap-4 border-t border-line-subtle pt-2.5 text-xs">
              {loading && !profile ? (
                <span className="inline-flex items-center gap-1.5 text-[11px] text-ink-muted">
                  <Loader2 className="h-3 w-3 animate-spin text-accent-text" />
                  加载资料中...
                </span>
              ) : authRequired && !profile ? (
                <div
                  data-testid="hover-card-auth-required"
                  className="flex w-full items-center justify-between gap-2 text-[11px] text-ink-secondary"
                >
                  <span className="inline-flex items-center gap-1.5 text-ink-muted">
                    <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>登录后查看资料</span>
                  </span>
                  {onRequireAuth && (
                    <button
                      type="button"
                      data-testid="hover-card-login-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        e.preventDefault();
                        closeImmediately();
                        onRequireAuth(
                          undefined,
                          AUTH_PROMPT_CONTEXTS.restrictedProfile,
                        );
                      }}
                      className="shrink-0 rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-semibold text-accent-text transition-colors hover:bg-accent hover:text-accent-foreground"
                    >
                      立即登录
                    </button>
                  )}
                </div>
              ) : error && !profile ? (
                <span className="text-[11px] text-ink-muted">
                  暂无法获取统计数据
                </span>
              ) : profile ? (
                <>
                  <div className="flex items-baseline gap-1">
                    <span className="font-bold tabular-nums text-ink-primary">
                      {profile.postsCount}
                    </span>
                    <span className="text-[11px] text-ink-muted">发帖</span>
                  </div>
                  <div className="flex items-baseline gap-1">
                    <span className="font-bold tabular-nums text-ink-primary">
                      {profile.followingCount}
                    </span>
                    <span className="text-[11px] text-ink-muted">关注</span>
                  </div>
                  <div className="flex items-baseline gap-1">
                    <span className="font-bold tabular-nums text-ink-primary">
                      {profile.followersCount}
                    </span>
                    <span className="text-[11px] text-ink-muted">粉丝</span>
                  </div>
                </>
              ) : null}
            </div>

            {profile &&
              !profile.isSelf &&
              !profile.isBlockedByMe &&
              !profile.hasBlockedMe &&
              !profile.hideCollections &&
              (profile.knownFollowersCount ?? 0) > 0 && (
                <div
                  data-testid="hover-card-known-followers"
                  className="mt-2.5 flex items-center gap-2 border-t border-line-subtle pt-2.5"
                >
                  {(profile.knownFollowers?.length ?? 0) > 0 && (
                    <div className="flex shrink-0 -space-x-1.5">
                      {(profile.knownFollowers ?? []).slice(0, 3).map((kf) => (
                        <AvatarBadge
                          key={kf.id}
                          nickname={kf.nickname}
                          seed={kf.avatarSeed}
                          avatarUrl={kf.avatarUrl}
                          size="sm"
                          className="h-5 w-5 text-[10px] ring-2 ring-surface"
                        />
                      ))}
                    </div>
                  )}
                  <span className="min-w-0 truncate text-[11px] text-ink-muted">
                    {formatKnownFollowersText(
                      profile.knownFollowers,
                      profile.knownFollowersCount,
                    )}
                  </span>
                </div>
              )}
          </section>,
          document.body,
        )}
    </>
  );
}
