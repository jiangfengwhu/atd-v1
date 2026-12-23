import { ExternalLink, Loader2 } from 'lucide-react';
import * as React from 'react';
import { createPortal } from 'react-dom';
import { AvatarBadge } from '@/components/AvatarBadge';
import { OfficialBadge } from '@/components/OfficialBadge';
import { api, type PublicUserProfile } from '@/lib/api';
import { cn } from '@/lib/utils';

interface HoverInitialUser {
  nickname: string;
  avatarSeed?: string;
  avatarUrl?: string;
  bio?: string;
  isOfficial?: boolean;
  officialBadge?: string;
  handle?: string;
}

interface UserHoverCardProps {
  userId: string;
  initialUser?: HoverInitialUser;
  onOpenProfile?: (userId: string) => void;
  children: React.ReactNode;
  className?: string;
}

const profileCache = new Map<string, PublicUserProfile>();
const activeCardClosers = new Map<symbol, () => void>();

export function UserHoverCard({
  userId,
  initialUser,
  onOpenProfile,
  children,
  className,
}: UserHoverCardProps) {
  const instanceKeyRef = React.useRef<symbol>(Symbol('UserHoverCard'));
  const triggerRef = React.useRef<HTMLSpanElement | null>(null);
  const cardRef = React.useRef<HTMLDivElement | null>(null);
  const closeTimerRef = React.useRef<number | null>(null);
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
  const [profile, setProfile] = React.useState<PublicUserProfile | null>(
    () => profileCache.get(userId) ?? null,
  );
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState(false);

  const clearCloseTimer = React.useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  React.useEffect(() => {
    const key = instanceKeyRef.current;
    activeCardClosers.set(key, () => {
      clearCloseTimer();
      setOpen(false);
    });
    return () => {
      clearCloseTimer();
      activeCardClosers.delete(key);
    };
  }, [clearCloseTimer]);

  const updatePosition = React.useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cardWidth = 288;
    const estimatedHeight = 200;
    const margin = 8;

    const spaceBelow = window.innerHeight - rect.bottom;
    const placement: 'top' | 'bottom' =
      spaceBelow >= estimatedHeight + margin ||
      rect.top < estimatedHeight + margin
        ? 'bottom'
        : 'top';

    const top =
      placement === 'bottom'
        ? Math.min(
            window.innerHeight - estimatedHeight - margin,
            rect.bottom + margin,
          )
        : Math.max(margin, rect.top - estimatedHeight - margin);

    const left = Math.max(
      margin,
      Math.min(window.innerWidth - cardWidth - margin, rect.left),
    );

    setCoords({ top, left, placement });
  }, []);

  const ensureProfileLoaded = React.useCallback(() => {
    if (!userId) return;
    const cached = profileCache.get(userId);
    if (cached) {
      setProfile(cached);
      setError(false);
      return;
    }
    setLoading(true);
    setError(false);
    api
      .getUserProfile(userId)
      .then((res) => {
        profileCache.set(userId, res.user);
        setProfile(res.user);
      })
      .catch(() => {
        setError(true);
      })
      .finally(() => {
        setLoading(false);
      });
  }, [userId]);

  const handleOpen = React.useCallback(() => {
    clearCloseTimer();
    const myKey = instanceKeyRef.current;
    for (const [key, closeFn] of activeCardClosers.entries()) {
      if (key !== myKey) {
        closeFn();
      }
    }
    updatePosition();
    setOpen(true);
    ensureProfileLoaded();
  }, [clearCloseTimer, ensureProfileLoaded, updatePosition]);

  const scheduleClose = React.useCallback(() => {
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      setOpen(false);
    }, 160);
  }, [clearCloseTimer]);

  const handleFocusOut = React.useCallback(
    (e: FocusEvent) => {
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
    [scheduleClose],
  );

  React.useEffect(() => {
    const el = triggerRef.current;
    if (!el) return;
    el.addEventListener('mouseenter', handleOpen);
    el.addEventListener('mouseleave', scheduleClose);
    el.addEventListener('focusin', handleOpen);
    el.addEventListener('focusout', handleFocusOut);
    return () => {
      el.removeEventListener('mouseenter', handleOpen);
      el.removeEventListener('mouseleave', scheduleClose);
      el.removeEventListener('focusin', handleOpen);
      el.removeEventListener('focusout', handleFocusOut);
    };
  }, [handleOpen, scheduleClose, handleFocusOut]);

  React.useEffect(() => {
    if (!open) return;
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        const wasFocusedInsideCard = Boolean(
          cardRef.current &&
            document.activeElement &&
            cardRef.current.contains(document.activeElement),
        );
        clearCloseTimer();
        setOpen(false);
        if (wasFocusedInsideCard) {
          const focusable = triggerRef.current?.querySelector<HTMLElement>(
            'a, button, [tabindex]:not([tabindex="-1"])',
          );
          focusable?.focus();
        }
      }
    };
    document.addEventListener('keydown', handleEscape, true);
    return () => {
      document.removeEventListener('keydown', handleEscape, true);
    };
  }, [open, clearCloseTimer]);

  const displayNickname =
    profile?.nickname ?? initialUser?.nickname ?? '社区用户';
  const displaySeed = profile?.avatarSeed ?? initialUser?.avatarSeed ?? userId;
  const displayAvatarUrl = profile?.avatarUrl ?? initialUser?.avatarUrl ?? '';
  const displayBio = profile?.bio ?? initialUser?.bio ?? '';
  const displayIsOfficial =
    profile?.isOfficial ?? initialUser?.isOfficial ?? false;
  const displayBadge = profile?.officialBadge ?? initialUser?.officialBadge;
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
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-sm font-bold text-ink-primary">
                      {displayNickname}
                    </span>
                    {displayIsOfficial && (
                      <OfficialBadge label={displayBadge} />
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
              {displayBio || '这个人很低调，还没有填写个人简介 ✨'}
            </p>

            <div className="mt-3 flex items-center gap-4 border-t border-line-subtle pt-2.5 text-xs">
              {loading && !profile ? (
                <span className="inline-flex items-center gap-1.5 text-[11px] text-ink-muted">
                  <Loader2 className="h-3 w-3 animate-spin text-accent-text" />
                  加载资料中...
                </span>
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
          </section>,
          document.body,
        )}
    </>
  );
}
