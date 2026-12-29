import {
  formatPinActionLabel,
  formatPinnedQuotaFullMessage,
  isPinnedQuotaFull,
  MAX_PINNED_POSTS,
} from '@shared/pinned-posts';
import {
  Ban,
  Bell,
  BellOff,
  ExternalLink,
  Eye,
  EyeOff,
  Flag,
  ListPlus,
  Mail,
  MailOpen,
  MoreHorizontal,
  Pencil,
  Pin,
  PinOff,
  QrCode,
  Repeat2,
  RotateCcw,
  Rss,
  Sparkles,
  Trash2,
  UserCheck,
  Volume2,
  VolumeX,
} from 'lucide-react';
import * as React from 'react';
import { useMenuKeyboard } from '@/hooks/useMenuKeyboard';
import { cn } from '@/lib/utils';

export interface SafetyActionMenuProps {
  ariaLabel?: string;
  triggerTestId?: string;
  menuTestId?: string;
  addToListTestId?: string;
  endorseTestId?: string;
  shareProfileTestId?: string;
  copyRssTestId?: string;
  openRssTestId?: string;
  rssHref?: string;
  threadUnreadTestId?: string;
  threadMuteTestId?: string;
  hidePostTestId?: string;
  deleteTestId?: string;
  triggerClassName?: string;
  align?: 'left' | 'right';
  defaultOpen?: boolean;
  isMuted?: boolean;
  isBlocked?: boolean;
  isEndorsed?: boolean;
  isThreadUnread?: boolean;
  threadUnreadDisabled?: boolean;
  isThreadMuted?: boolean;
  isHiddenPost?: boolean;
  isPinned?: boolean;
  pinnedCount?: number;
  maxPinnedPosts?: number;
  hideReposts?: boolean;
  hideBlock?: boolean;
  reportLabel?: string;
  threadMarkUnreadLabel?: string;
  threadMarkReadLabel?: string;
  threadMuteLabel?: string;
  threadUnmuteLabel?: string;
  hidePostLabel?: string;
  unhidePostLabel?: string;
  deleteLabel?: string;
  onAddToList?: () => void;
  onEndorse?: () => void;
  onUnendorse?: () => void;
  onShareProfile?: () => void;
  onCopyRss?: () => void;
  onHideReposts?: () => void;
  onShowReposts?: () => void;
  onMarkThreadUnread?: () => void;
  onMarkThreadRead?: () => void;
  onMuteThread?: () => void;
  onUnmuteThread?: () => void;
  onHidePost?: () => void;
  onUnhidePost?: () => void;
  onTogglePin?: () => void;
  onPinnedQuotaFull?: () => void;
  onEdit?: () => void;
  onDeleteAndRedraft?: () => void;
  onDelete?: () => void;
  onMute?: () => void;
  onUnmute?: () => void;
  onBlock?: () => void;
  onUnblock?: () => void;
  onReport?: () => void;
}

export function SafetyActionMenu({
  ariaLabel = '更多操作',
  triggerTestId,
  menuTestId,
  addToListTestId = 'safety-menu-add-to-list',
  endorseTestId,
  shareProfileTestId = 'safety-menu-share-profile',
  copyRssTestId = 'safety-menu-copy-rss',
  openRssTestId = 'safety-menu-open-rss',
  rssHref,
  threadUnreadTestId,
  threadMuteTestId,
  hidePostTestId,
  deleteTestId = 'post-card-delete-action',
  triggerClassName,
  align = 'right',
  defaultOpen = false,
  isMuted = false,
  isBlocked = false,
  isEndorsed = false,
  isThreadUnread = false,
  threadUnreadDisabled = false,
  isThreadMuted = false,
  isHiddenPost = false,
  isPinned = false,
  pinnedCount,
  maxPinnedPosts = MAX_PINNED_POSTS,
  hideReposts = false,
  hideBlock = false,
  reportLabel = '举报',
  threadMarkUnreadLabel = '标为未读',
  threadMarkReadLabel = '标为已读',
  threadMuteLabel = '静音此对话',
  threadUnmuteLabel = '取消静音对话',
  hidePostLabel = '隐藏此动态',
  unhidePostLabel = '取消隐藏此动态',
  deleteLabel = '删除',
  onAddToList,
  onEndorse,
  onUnendorse,
  onShareProfile,
  onCopyRss,
  onHideReposts,
  onShowReposts,
  onMarkThreadUnread,
  onMarkThreadRead,
  onMuteThread,
  onUnmuteThread,
  onHidePost,
  onUnhidePost,
  onTogglePin,
  onPinnedQuotaFull,
  onEdit,
  onDeleteAndRedraft,
  onDelete,
  onMute,
  onUnmute,
  onBlock,
  onUnblock,
  onReport,
}: SafetyActionMenuProps) {
  const [open, setOpen] = React.useState(defaultOpen);
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const menuRef = React.useRef<HTMLDivElement | null>(null);
  const triggerRef = React.useRef<HTMLButtonElement | null>(null);

  const closeMenu = React.useCallback(() => {
    setOpen(false);
  }, []);

  const { handleMenuKeyDown } = useMenuKeyboard({
    open,
    onClose: closeMenu,
    containerRef,
    menuRef,
    triggerRef,
  });

  const isPinQuotaFull =
    !isPinned && isPinnedQuotaFull(pinnedCount, maxPinnedPosts);
  const pinActionLabel = formatPinActionLabel({
    isPinned,
    pinnedCount,
    maxPinnedPosts,
  });
  const pinQuotaFullMessage = formatPinnedQuotaFullMessage(maxPinnedPosts);

  const hasEndorseAction = isEndorsed
    ? Boolean(onUnendorse)
    : Boolean(onEndorse);
  const hasHideRepostsAction = hideReposts
    ? Boolean(onShowReposts)
    : Boolean(onHideReposts);
  const hasThreadUnreadAction = isThreadUnread
    ? Boolean(onMarkThreadRead)
    : Boolean(onMarkThreadUnread);
  const hasThreadMuteAction = isThreadMuted
    ? Boolean(onUnmuteThread)
    : Boolean(onMuteThread);
  const hasHidePostAction = isHiddenPost
    ? Boolean(onUnhidePost)
    : Boolean(onHidePost);
  const hasMuteAction = isMuted ? Boolean(onUnmute) : Boolean(onMute);
  const hasBlockAction =
    !hideBlock && (isBlocked ? Boolean(onUnblock) : Boolean(onBlock));
  const hasAnyAction =
    Boolean(onShareProfile) ||
    Boolean(onAddToList) ||
    hasEndorseAction ||
    Boolean(onCopyRss) ||
    hasHideRepostsAction ||
    hasThreadUnreadAction ||
    hasThreadMuteAction ||
    hasHidePostAction ||
    Boolean(onTogglePin) ||
    Boolean(onEdit) ||
    Boolean(onDeleteAndRedraft) ||
    Boolean(onDelete) ||
    hasMuteAction ||
    hasBlockAction ||
    Boolean(onReport);

  if (!hasAnyAction) return null;

  return (
    <div ref={containerRef} className="relative inline-flex">
      <button
        ref={triggerRef}
        type="button"
        data-testid={triggerTestId}
        aria-label={ariaLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        className={cn(
          'relative z-[1] inline-flex items-center justify-center rounded-full p-1.5 text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink-primary',
          triggerClassName,
        )}
      >
        <MoreHorizontal className="h-4 w-4" />
      </button>

      {open && (
        <div
          ref={menuRef}
          role="menu"
          data-testid={menuTestId}
          aria-label={ariaLabel}
          onClick={(e) => e.stopPropagation()}
          onKeyDown={handleMenuKeyDown}
          className={cn(
            'absolute top-full z-40 mt-1.5 min-w-[11.5rem] w-max max-w-[calc(100vw-2.5rem)] rounded-2xl border border-line-strong bg-surface p-1.5 shadow-xl',
            align === 'left' ? 'left-0' : 'right-0',
          )}
        >
          {hasThreadUnreadAction && (
            <button
              type="button"
              role="menuitem"
              disabled={threadUnreadDisabled}
              data-testid={
                threadUnreadTestId ??
                (isThreadUnread
                  ? 'safety-menu-mark-thread-read'
                  : 'safety-menu-mark-thread-unread')
              }
              onClick={(e) => {
                e.stopPropagation();
                if (threadUnreadDisabled) return;
                setOpen(false);
                if (isThreadUnread) {
                  onMarkThreadRead?.();
                } else {
                  onMarkThreadUnread?.();
                }
              }}
              className={cn(
                'flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50',
                isThreadUnread
                  ? 'text-accent-text hover:bg-accent-soft/70'
                  : 'text-ink-secondary hover:bg-surface-muted hover:text-ink-primary',
              )}
            >
              {isThreadUnread ? (
                <>
                  <MailOpen className="h-3.5 w-3.5 shrink-0 text-accent-text" />
                  <span>{threadMarkReadLabel}</span>
                </>
              ) : (
                <>
                  <Mail className="h-3.5 w-3.5 shrink-0 text-accent-text" />
                  <span>{threadMarkUnreadLabel}</span>
                </>
              )}
            </button>
          )}

          {hasThreadMuteAction && (
            <button
              type="button"
              role="menuitem"
              data-testid={
                threadMuteTestId ??
                (isThreadMuted
                  ? 'safety-menu-unmute-thread'
                  : 'safety-menu-mute-thread')
              }
              onClick={(e) => {
                e.stopPropagation();
                setOpen(false);
                if (isThreadMuted) {
                  onUnmuteThread?.();
                } else {
                  onMuteThread?.();
                }
              }}
              className={cn(
                'flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold transition',
                isThreadMuted
                  ? 'text-accent-text hover:bg-accent-soft/70'
                  : 'text-ink-secondary hover:bg-surface-muted hover:text-ink-primary',
              )}
            >
              {isThreadMuted ? (
                <>
                  <Bell className="h-3.5 w-3.5 shrink-0 text-accent-text" />
                  <span>{threadUnmuteLabel}</span>
                </>
              ) : (
                <>
                  <BellOff className="h-3.5 w-3.5 shrink-0 text-accent-text" />
                  <span>{threadMuteLabel}</span>
                </>
              )}
            </button>
          )}

          {hasHidePostAction && (
            <button
              type="button"
              role="menuitem"
              data-testid={
                hidePostTestId ??
                (isHiddenPost
                  ? 'safety-menu-unhide-post'
                  : 'safety-menu-hide-post')
              }
              onClick={(e) => {
                e.stopPropagation();
                setOpen(false);
                if (isHiddenPost) {
                  onUnhidePost?.();
                } else {
                  onHidePost?.();
                }
              }}
              className={cn(
                'flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold transition',
                isHiddenPost
                  ? 'text-accent-text hover:bg-accent-soft/70'
                  : 'text-ink-secondary hover:bg-surface-muted hover:text-ink-primary',
              )}
            >
              {isHiddenPost ? (
                <>
                  <Eye className="h-3.5 w-3.5 shrink-0 text-accent-text" />
                  <span>{unhidePostLabel}</span>
                </>
              ) : (
                <>
                  <EyeOff className="h-3.5 w-3.5 shrink-0 text-accent-text" />
                  <span>{hidePostLabel}</span>
                </>
              )}
            </button>
          )}

          {onTogglePin && (
            <button
              type="button"
              role="menuitem"
              data-testid="post-card-pin-action"
              data-pin-quota-full={isPinQuotaFull ? 'true' : undefined}
              aria-disabled={isPinQuotaFull || undefined}
              title={isPinQuotaFull ? pinQuotaFullMessage : undefined}
              onClick={(e) => {
                e.stopPropagation();
                setOpen(false);
                if (isPinQuotaFull) {
                  onPinnedQuotaFull?.();
                  return;
                }
                onTogglePin();
              }}
              className={cn(
                'flex w-full items-center gap-2.5 whitespace-nowrap rounded-xl px-3 py-2 text-left text-xs font-semibold transition',
                isPinQuotaFull
                  ? 'cursor-not-allowed text-ink-muted hover:bg-surface-subtle'
                  : 'text-ink-secondary hover:bg-surface-muted hover:text-ink-primary',
              )}
            >
              {isPinned ? (
                <>
                  <PinOff className="h-3.5 w-3.5 shrink-0 text-ink-secondary" />
                  <span>{pinActionLabel}</span>
                </>
              ) : (
                <>
                  <Pin
                    className={cn(
                      'h-3.5 w-3.5 shrink-0',
                      isPinQuotaFull ? 'text-ink-muted' : 'text-accent-text',
                    )}
                  />
                  <span>{pinActionLabel}</span>
                </>
              )}
            </button>
          )}

          {onEdit && (
            <button
              type="button"
              role="menuitem"
              data-testid="post-card-edit-action"
              onClick={(e) => {
                e.stopPropagation();
                setOpen(false);
                onEdit();
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-ink-secondary transition hover:bg-surface-muted hover:text-ink-primary"
            >
              <Pencil className="h-3.5 w-3.5 shrink-0 text-ink-secondary" />
              <span>编辑</span>
            </button>
          )}

          {onDeleteAndRedraft && (
            <button
              type="button"
              role="menuitem"
              data-testid="post-card-redraft-action"
              onClick={(e) => {
                e.stopPropagation();
                setOpen(false);
                onDeleteAndRedraft();
              }}
              className="flex w-full items-center gap-2.5 whitespace-nowrap rounded-xl px-3 py-2 text-left text-xs font-semibold text-warning-fg transition hover:bg-warning-bg"
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0" />
              <span>删除并重新编辑</span>
            </button>
          )}

          {onDelete && (
            <button
              type="button"
              role="menuitem"
              data-testid={deleteTestId}
              onClick={(e) => {
                e.stopPropagation();
                setOpen(false);
                onDelete();
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-danger-fg transition hover:bg-danger-bg"
            >
              <Trash2 className="h-3.5 w-3.5 shrink-0" />
              <span>{deleteLabel}</span>
            </button>
          )}

          {onShareProfile && (
            <button
              type="button"
              role="menuitem"
              data-testid={shareProfileTestId}
              onClick={(e) => {
                e.stopPropagation();
                setOpen(false);
                onShareProfile();
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-ink-secondary transition hover:bg-surface-muted hover:text-ink-primary"
            >
              <QrCode className="h-3.5 w-3.5 shrink-0 text-accent-text" />
              <span>分享主页二维码</span>
            </button>
          )}

          {onAddToList && (
            <button
              type="button"
              role="menuitem"
              data-testid={addToListTestId}
              onClick={(e) => {
                e.stopPropagation();
                setOpen(false);
                onAddToList();
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-ink-secondary transition hover:bg-surface-muted hover:text-ink-primary"
            >
              <ListPlus className="h-3.5 w-3.5 shrink-0 text-accent-text" />
              <span>加入列表</span>
            </button>
          )}

          {hasEndorseAction && (
            <button
              type="button"
              role="menuitem"
              data-testid={
                endorseTestId ??
                (isEndorsed ? 'safety-menu-unendorse' : 'safety-menu-endorse')
              }
              onClick={(e) => {
                e.stopPropagation();
                setOpen(false);
                if (isEndorsed) {
                  onUnendorse?.();
                } else {
                  onEndorse?.();
                }
              }}
              className={cn(
                'flex w-full items-center gap-2.5 whitespace-nowrap rounded-xl px-3 py-2 text-left text-xs font-semibold transition',
                isEndorsed
                  ? 'text-accent-text hover:bg-accent-soft/70'
                  : 'text-ink-secondary hover:bg-surface-muted hover:text-ink-primary',
              )}
            >
              {isEndorsed ? (
                <>
                  <UserCheck className="h-3.5 w-3.5 shrink-0 text-accent-text" />
                  <span>取消主页推荐</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5 shrink-0 text-accent-text" />
                  <span>推荐到我的主页</span>
                </>
              )}
            </button>
          )}

          {onCopyRss && (
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                role="menuitem"
                data-testid={copyRssTestId}
                onClick={(e) => {
                  e.stopPropagation();
                  setOpen(false);
                  onCopyRss();
                }}
                className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl py-2 pl-3 pr-2 text-left text-xs font-semibold text-ink-secondary transition hover:bg-surface-muted hover:text-ink-primary"
              >
                <Rss className="h-3.5 w-3.5 shrink-0 text-accent-text" />
                <span className="truncate">复制 RSS 链接</span>
              </button>
              {rssHref && (
                <a
                  href={rssHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  role="menuitem"
                  data-testid={openRssTestId}
                  aria-label="在新标签页打开 RSS"
                  title="在新标签页打开 RSS"
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpen(false);
                  }}
                  className="inline-flex h-8 w-7 shrink-0 items-center justify-center rounded-xl text-ink-muted transition hover:bg-surface-muted hover:text-ink-primary"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          )}

          {hasHideRepostsAction && (
            <button
              type="button"
              role="menuitem"
              data-testid={
                hideReposts
                  ? 'safety-menu-show-reposts'
                  : 'safety-menu-hide-reposts'
              }
              onClick={(e) => {
                e.stopPropagation();
                setOpen(false);
                if (hideReposts) {
                  onShowReposts?.();
                } else {
                  onHideReposts?.();
                }
              }}
              className={cn(
                'flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold transition',
                hideReposts
                  ? 'text-accent-text hover:bg-accent-soft/70'
                  : 'text-ink-secondary hover:bg-surface-muted hover:text-ink-primary',
              )}
            >
              <Repeat2
                className={cn(
                  'h-3.5 w-3.5 shrink-0',
                  hideReposts ? 'text-accent-text' : 'text-ink-muted',
                )}
              />
              <span>{hideReposts ? '恢复此人转发' : '隐藏此人转发'}</span>
            </button>
          )}

          {hasMuteAction && (
            <button
              type="button"
              role="menuitem"
              data-testid={isMuted ? 'safety-menu-unmute' : 'safety-menu-mute'}
              onClick={(e) => {
                e.stopPropagation();
                setOpen(false);
                if (isMuted) {
                  onUnmute?.();
                } else {
                  onMute?.();
                }
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-ink-secondary transition hover:bg-surface-muted hover:text-ink-primary"
            >
              {isMuted ? (
                <>
                  <Volume2 className="h-3.5 w-3.5 shrink-0 text-accent-text" />
                  <span>取消屏蔽</span>
                </>
              ) : (
                <>
                  <VolumeX className="h-3.5 w-3.5 shrink-0 text-warning-fg" />
                  <span>屏蔽作者</span>
                </>
              )}
            </button>
          )}

          {hasBlockAction && (
            <button
              type="button"
              role="menuitem"
              data-testid={
                isBlocked ? 'safety-menu-unblock' : 'safety-menu-block'
              }
              onClick={(e) => {
                e.stopPropagation();
                setOpen(false);
                if (isBlocked) {
                  onUnblock?.();
                } else {
                  onBlock?.();
                }
              }}
              className={cn(
                'flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold transition',
                isBlocked
                  ? 'text-ink-secondary hover:bg-surface-muted hover:text-ink-primary'
                  : 'text-danger-fg hover:bg-danger-bg',
              )}
            >
              <Ban className="h-3.5 w-3.5 shrink-0" />
              <span>{isBlocked ? '解除拉黑' : '拉黑作者'}</span>
            </button>
          )}

          {onReport && (
            <button
              type="button"
              role="menuitem"
              data-testid="safety-menu-report"
              onClick={(e) => {
                e.stopPropagation();
                setOpen(false);
                onReport();
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-danger-fg transition hover:bg-danger-bg"
            >
              <Flag className="h-3.5 w-3.5 shrink-0" />
              <span>{reportLabel}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
