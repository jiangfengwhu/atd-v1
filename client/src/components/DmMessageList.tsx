import { DM_REACTION_EMOJIS, isWithinDmRecallWindow } from '@shared/dm';
import {
  AlertCircle,
  CheckCheck,
  ExternalLink,
  EyeOff,
  Flag,
  ImageOff,
  MoreHorizontal,
  Reply,
  RotateCw,
  SmilePlus,
  Trash2,
  Undo2,
} from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import {
  ProtectedSummaryText,
  ProtectedThumbnail,
} from '@/components/ContentProtectionPrimitives';
import { EMPTY_HIGHLIGHT_TERMS, HighlightedText } from '@/components/DmShared';
import { UserIdentityBadges } from '@/components/UserIdentityBadges';
import { useDismissOnOutsideClickOrEscape } from '@/hooks/useDismissOnOutsideClickOrEscape';
import type { DirectMessageItem, DmRequestStatus } from '@/lib/api';
import {
  canReactToDmMessage,
  canReplyToDmMessage,
  doesMessageMatchHighlightTerms,
  formatDmReplySnippet,
  shouldShowReciprocalReadReceiptsDisabledNotice,
} from '@/lib/dm-state';
import { buildRetryImageUrl } from '@/lib/media';
import { getPerfHook } from '@/lib/perfHook';
import { cn, formatRelativeTime } from '@/lib/utils';

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? React.useLayoutEffect : React.useEffect;

export interface DmImageLoadState {
  failedIndices: Set<number>;
  loadedIndices: Set<number>;
  retryCounts: Record<number, number>;
}

export function createInitialDmImageLoadState(): DmImageLoadState {
  return {
    failedIndices: new Set<number>(),
    loadedIndices: new Set<number>(),
    retryCounts: {},
  };
}

export function markDmImageLoaded(
  state: DmImageLoadState,
  index: number,
): DmImageLoadState {
  if (state.loadedIndices.has(index) && !state.failedIndices.has(index)) {
    return state;
  }
  const loadedIndices = new Set(state.loadedIndices);
  loadedIndices.add(index);
  const failedIndices = new Set(state.failedIndices);
  failedIndices.delete(index);
  return {
    ...state,
    loadedIndices,
    failedIndices,
  };
}

export function markDmImageFailed(
  state: DmImageLoadState,
  index: number,
): DmImageLoadState {
  if (state.failedIndices.has(index)) {
    return state;
  }
  const failedIndices = new Set(state.failedIndices);
  failedIndices.add(index);
  const loadedIndices = new Set(state.loadedIndices);
  loadedIndices.delete(index);
  return {
    ...state,
    failedIndices,
    loadedIndices,
  };
}

export function retryDmImage(
  state: DmImageLoadState,
  index: number,
): DmImageLoadState {
  const failedIndices = new Set(state.failedIndices);
  failedIndices.delete(index);
  const loadedIndices = new Set(state.loadedIndices);
  loadedIndices.delete(index);
  return {
    failedIndices,
    loadedIndices,
    retryCounts: {
      ...state.retryCounts,
      [index]: (state.retryCounts[index] ?? 0) + 1,
    },
  };
}

export function canOpenDmImageLightbox(
  state: DmImageLoadState,
  index: number,
): boolean {
  return !state.failedIndices.has(index);
}

export function buildDmLightboxImages(
  images: readonly string[],
  retryCounts: Readonly<Record<number, number>>,
): Array<{ url: string; alt: string }> {
  return images.map((url, idx) => ({
    url: buildRetryImageUrl(url, retryCounts[idx] ?? 0),
    alt: `私信图片 ${idx + 1}`,
  }));
}

export interface DmMessageItemProps {
  message: DirectMessageItem;
  isMine: boolean;
  readReceiptsEnabled?: boolean;
  canReply?: boolean;
  canReact: boolean;
  canRecall: boolean;
  canReport: boolean;
  isPickerOpen: boolean;
  isMoreMenuOpen: boolean;
  isHighlighted: boolean;
  isBusy: boolean;
  highlightTerms: readonly string[];
  reactionPickerRef: React.MutableRefObject<HTMLDivElement | null>;
  onOpenPost: (postId: string) => void;
  onOpenLightbox: (
    images: Array<{ url: string; alt: string }>,
    initialIndex: number,
  ) => void;
  onReplyMessage?: (msg: DirectMessageItem) => void;
  onJumpToReplyTarget?: (messageId: string) => void;
  onToggleReaction: (msg: DirectMessageItem, emoji: string) => void;
  onToggleReactionPicker: (msgId: string) => void;
  onToggleMoreMenu: (msgId: string) => void;
  onCloseMoreMenu: () => void;
  onRecallMessage: (msg: DirectMessageItem) => void;
  onRequestDeleteMessage: (msg: DirectMessageItem) => void;
  onReportMessage: (msg: DirectMessageItem) => void;
}

export const DmMessageItem = React.memo(function DmMessageItem({
  message: msg,
  isMine,
  readReceiptsEnabled = true,
  canReply = false,
  canReact,
  canRecall,
  canReport,
  isPickerOpen,
  isMoreMenuOpen,
  isHighlighted,
  isBusy,
  highlightTerms,
  reactionPickerRef,
  onOpenPost,
  onOpenLightbox,
  onReplyMessage,
  onJumpToReplyTarget,
  onToggleReaction,
  onToggleReactionPicker,
  onToggleMoreMenu,
  onCloseMoreMenu,
  onRecallMessage,
  onRequestDeleteMessage,
  onReportMessage,
}: DmMessageItemProps) {
  getPerfHook()?.onMessageItemRender?.(msg.id);

  const moreMenuContainerRef = React.useRef<HTMLDivElement | null>(null);
  const moreMenuTriggerRef = React.useRef<HTMLButtonElement | null>(null);
  const moreMenuPanelRef = React.useRef<HTMLDivElement | null>(null);
  const [moreMenuAlign, setMoreMenuAlign] = React.useState<'left' | 'right'>(
    isMine ? 'right' : 'left',
  );
  const [moreMenuVertical, setMoreMenuVertical] = React.useState<
    'above' | 'below'
  >('above');

  useDismissOnOutsideClickOrEscape({
    open: isMoreMenuOpen,
    onClose: onCloseMoreMenu,
    containerRef: moreMenuContainerRef,
    triggerRef: moreMenuTriggerRef,
  });

  useIsomorphicLayoutEffect(() => {
    if (!isMoreMenuOpen) {
      setMoreMenuAlign(isMine ? 'right' : 'left');
      setMoreMenuVertical('above');
      return;
    }
    const triggerEl = moreMenuTriggerRef.current;
    const menuEl = moreMenuPanelRef.current;
    if (!triggerEl || !menuEl || typeof window === 'undefined') {
      return;
    }
    const triggerRect = triggerEl.getBoundingClientRect();
    const menuRect = menuEl.getBoundingClientRect();
    const viewportPadding = 8;

    let nextAlign: 'left' | 'right' = isMine ? 'right' : 'left';
    if (
      nextAlign === 'right' &&
      triggerRect.right - menuRect.width < viewportPadding
    ) {
      nextAlign = 'left';
    } else if (
      nextAlign === 'left' &&
      triggerRect.left + menuRect.width > window.innerWidth - viewportPadding
    ) {
      nextAlign = 'right';
    }
    setMoreMenuAlign(nextAlign);

    const spaceAbove = triggerRect.top - viewportPadding;
    const spaceBelow =
      window.innerHeight - triggerRect.bottom - viewportPadding;
    if (spaceAbove < menuRect.height + 6 && spaceBelow > spaceAbove) {
      setMoreMenuVertical('below');
    } else {
      setMoreMenuVertical('above');
    }
  }, [isMoreMenuOpen, isMine]);

  const isRecalled = Boolean(msg.recalledAt);
  const hasText = Boolean(
    !isRecalled && msg.content && msg.content.trim().length > 0,
  );
  const replyTo = !isRecalled ? (msg.replyTo ?? null) : null;
  const msgImages = !isRecalled && Array.isArray(msg.images) ? msg.images : [];
  const msgReactions =
    !isRecalled && Array.isArray(msg.reactions) ? msg.reactions : [];
  const imagesKey = msgImages.join('|');
  const [imageState, setImageState] = React.useState<DmImageLoadState>(
    createInitialDmImageLoadState,
  );

  React.useEffect(() => {
    void imagesKey;
    setImageState(createInitialDmImageLoadState());
  }, [imagesKey]);

  const handleImageLoad = React.useCallback((index: number) => {
    setImageState((prev) => markDmImageLoaded(prev, index));
  }, []);

  const handleImageError = React.useCallback((index: number) => {
    setImageState((prev) => markDmImageFailed(prev, index));
  }, []);

  const handleRetryImage = React.useCallback((index: number) => {
    setImageState((prev) => retryDmImage(prev, index));
  }, []);

  const renderReplyQuote = (insideOwnBubble: boolean) => {
    if (!replyTo) return null;
    const snippet = formatDmReplySnippet(replyTo);
    if (replyTo.status === 'available') {
      return (
        <button
          type="button"
          data-testid={`dm-reply-quote-${msg.id}`}
          data-reply-target-id={replyTo.id}
          data-reply-status="available"
          aria-label={`查看被引用的消息：${replyTo.senderNickname ?? '用户'}：${snippet}`}
          onClick={() => onJumpToReplyTarget?.(replyTo.id)}
          className={cn(
            'group/quote flex w-full max-w-[300px] flex-col gap-0.5 rounded-xl border-l-2 px-2.5 py-1.5 text-left text-xs transition focus:outline-none focus:ring-2 focus:ring-accent',
            insideOwnBubble
              ? 'mb-2 border-accent-foreground/60 bg-black/15 text-accent-foreground hover:bg-black/25'
              : 'border-accent/70 bg-surface-subtle/90 text-ink-secondary hover:bg-surface-muted',
          )}
        >
          <span
            className={cn(
              'inline-flex items-center gap-1 text-[11px] font-semibold',
              insideOwnBubble
                ? 'text-accent-foreground/90'
                : 'text-ink-primary',
            )}
          >
            <Reply className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span className="truncate">{replyTo.senderNickname || '用户'}</span>
          </span>
          <span
            className={cn(
              'line-clamp-2 break-words text-[11px] leading-snug',
              insideOwnBubble
                ? 'text-accent-foreground/85'
                : 'text-ink-secondary',
            )}
          >
            {snippet}
          </span>
        </button>
      );
    }

    return (
      <div
        data-testid={`dm-reply-quote-${msg.id}`}
        data-reply-status={replyTo.status}
        aria-disabled="true"
        className={cn(
          'flex w-full max-w-[300px] select-none items-center gap-1.5 rounded-xl border-l-2 px-2.5 py-1.5 text-[11px] italic',
          insideOwnBubble
            ? 'mb-2 border-accent-foreground/40 bg-black/15 text-accent-foreground/80'
            : 'border-line-strong bg-surface-muted/80 text-ink-muted',
        )}
      >
        <Reply className="h-3 w-3 shrink-0 opacity-75" aria-hidden="true" />
        <span className="truncate">{snippet}</span>
      </div>
    );
  };

  return (
    <div
      data-testid={`dm-message-${msg.id}`}
      data-highlighted={isHighlighted ? 'true' : undefined}
      className={cn(
        'group/msg flex flex-col gap-1.5 rounded-2xl transition-all duration-300',
        isMine ? 'items-end' : 'items-start',
        isHighlighted && 'bg-accent-soft/70 p-2 -mx-2 ring-2 ring-accent/70',
      )}
    >
      {isRecalled ? (
        <div
          data-testid={`dm-recalled-msg-${msg.id}`}
          className="rounded-xl border border-dashed border-line-strong bg-surface-muted/70 px-3.5 py-2 text-xs italic text-ink-muted"
        >
          {isMine ? '你撤回了一条消息' : '对方撤回了一条消息'}
        </div>
      ) : (
        <>
          {!hasText && replyTo && renderReplyQuote(false)}

          {hasText && (
            <div
              className={cn(
                'max-w-[78%] rounded-2xl px-4 py-2.5 text-sm whitespace-pre-wrap shadow-sm',
                isMine
                  ? 'bg-accent text-accent-foreground'
                  : 'border border-line-subtle bg-surface-elevated text-ink-primary',
              )}
            >
              {replyTo && renderReplyQuote(isMine)}
              {highlightTerms.length > 0 ? (
                <HighlightedText
                  text={msg.content}
                  terms={highlightTerms}
                  markClassName={
                    isMine ? 'bg-surface/90 text-ink-primary' : undefined
                  }
                />
              ) : (
                msg.content
              )}
            </div>
          )}

          {msgImages.length > 0 && (
            <div
              data-testid={`dm-msg-images-${msg.id}`}
              className={cn(
                'grid gap-1.5 overflow-hidden',
                msgImages.length === 1
                  ? 'w-full max-w-[260px] grid-cols-1'
                  : 'w-full max-w-[300px] grid-cols-2',
              )}
            >
              {msgImages.map((imgUrl, idx) => {
                const isSingle = msgImages.length === 1;
                const isFailed = imageState.failedIndices.has(idx);
                const isLoaded = imageState.loadedIndices.has(idx);
                const retryCount = imageState.retryCounts[idx] ?? 0;
                const effectiveSrc = buildRetryImageUrl(imgUrl, retryCount);
                const tileSizeClass = isSingle
                  ? 'w-[260px] max-w-full aspect-[4/3]'
                  : 'h-32 w-full';

                if (isFailed) {
                  return (
                    <div
                      key={`${msg.id}-${imgUrl}`}
                      role="status"
                      aria-live="polite"
                      data-testid={`dm-msg-image-error-${msg.id}-${idx}`}
                      data-image-index={idx}
                      className={cn(
                        'flex flex-col items-center justify-center gap-1.5 overflow-hidden rounded-xl border border-line-subtle bg-surface-subtle/95 text-center text-ink-muted',
                        isSingle ? 'p-3' : 'p-2',
                        tileSizeClass,
                      )}
                    >
                      <span
                        className={cn(
                          'inline-flex shrink-0 items-center justify-center rounded-full bg-surface-muted text-ink-muted ring-1 ring-line-subtle',
                          isSingle ? 'h-8 w-8' : 'h-7 w-7',
                        )}
                      >
                        <ImageOff
                          className={isSingle ? 'h-4 w-4' : 'h-3.5 w-3.5'}
                          aria-hidden="true"
                        />
                      </span>
                      <p
                        className={cn(
                          'font-medium text-ink-secondary',
                          isSingle ? 'text-xs' : 'text-[11px]',
                        )}
                      >
                        图片加载失败
                      </p>
                      <button
                        type="button"
                        data-testid={`dm-msg-image-retry-${msg.id}-${idx}`}
                        aria-label={`重试加载私信图片 ${idx + 1}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRetryImage(idx);
                        }}
                        className="mt-0.5 inline-flex items-center gap-1 rounded-full border border-line-subtle bg-surface px-2.5 py-1 text-xs font-medium text-ink-primary shadow-sm transition-colors hover:border-accent/50 hover:bg-accent-soft/50 hover:text-accent-text focus:outline-none focus:ring-2 focus:ring-accent"
                      >
                        <RotateCw className="h-3 w-3" aria-hidden="true" />
                        <span>重试</span>
                      </button>
                    </div>
                  );
                }

                return (
                  <button
                    key={`${msg.id}-${imgUrl}`}
                    type="button"
                    aria-label={`查看私信图片 ${idx + 1}`}
                    data-testid={`dm-msg-image-${msg.id}-${idx}`}
                    onClick={() => {
                      if (!canOpenDmImageLightbox(imageState, idx)) {
                        return;
                      }
                      onOpenLightbox(
                        buildDmLightboxImages(
                          msgImages,
                          imageState.retryCounts,
                        ),
                        idx,
                      );
                    }}
                    className={cn(
                      'relative overflow-hidden rounded-xl border border-line-subtle bg-surface-muted transition hover:opacity-95 focus:outline-none focus:ring-2 focus:ring-accent',
                      tileSizeClass,
                    )}
                  >
                    {!isLoaded && (
                      <div
                        aria-hidden="true"
                        data-testid={`dm-msg-image-placeholder-${msg.id}-${idx}`}
                        className="pointer-events-none absolute inset-0 animate-pulse bg-surface-muted"
                      />
                    )}
                    <img
                      key={`${msg.id}-${imgUrl}-${retryCount}`}
                      ref={(el) => {
                        if (el?.complete && el.naturalWidth > 0 && !isLoaded) {
                          handleImageLoad(idx);
                        }
                      }}
                      src={effectiveSrc}
                      alt={`私信图片 ${idx + 1}`}
                      loading="lazy"
                      decoding="async"
                      onLoad={() => handleImageLoad(idx)}
                      onError={() => handleImageError(idx)}
                      className={cn(
                        'block h-full w-full object-cover transition-opacity duration-200',
                        isLoaded ? 'opacity-100' : 'opacity-0',
                      )}
                    />
                  </button>
                );
              })}
            </div>
          )}

          {msg.sharedPost &&
            (msg.sharedPost.unavailable ? (
              <div
                data-testid={`dm-shared-post-unavailable-${msg.id}`}
                aria-disabled="true"
                className="flex max-w-[320px] select-none items-center gap-2 rounded-2xl border border-dashed border-line-strong bg-surface-muted/80 px-3.5 py-2.5 text-xs text-ink-secondary"
              >
                <AlertCircle className="h-4 w-4 shrink-0 text-ink-muted" />
                <span>该动态已被删除或不可查看</span>
              </div>
            ) : (
              <button
                type="button"
                data-testid={`dm-shared-post-card-${msg.id}`}
                onClick={() => {
                  if (!msg.sharedPost || msg.sharedPost.unavailable) {
                    return;
                  }
                  onOpenPost(msg.sharedPost.id);
                }}
                className="group w-full max-w-[300px] sm:max-w-[340px] rounded-2xl border border-line-subtle bg-surface-elevated p-3 text-left shadow-sm transition hover:border-accent/50 hover:shadow-md"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    {msg.sharedPost.author && (
                      <AvatarBadge
                        nickname={msg.sharedPost.author.nickname}
                        seed={msg.sharedPost.author.avatarSeed}
                        avatarUrl={msg.sharedPost.author.avatarUrl}
                        size="sm"
                      />
                    )}
                    <span className="min-w-0 truncate text-xs font-bold text-ink-primary">
                      {msg.sharedPost.author?.nickname || '社区用户'}
                    </span>
                    <UserIdentityBadges
                      isOfficial={msg.sharedPost.author?.isOfficial}
                      officialBadge={msg.sharedPost.author?.officialBadge}
                      isBot={msg.sharedPost.author?.isBot}
                      size="sm"
                    />
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-medium text-accent-text opacity-80 group-hover:opacity-100">
                    查看动态
                    <ExternalLink className="h-3 w-3" />
                  </span>
                </div>
                {(msg.sharedPost.contentWarning?.trim() ||
                  Boolean(msg.sharedPost.selfLabels?.length) ||
                  msg.sharedPost.contentPreview) && (
                  <div className="mt-2">
                    <ProtectedSummaryText
                      variant={
                        msg.sharedPost.contentWarning?.trim() ||
                        msg.sharedPost.selfLabels?.length
                          ? 'box'
                          : 'inline'
                      }
                      text={msg.sharedPost.contentPreview}
                      contentWarning={msg.sharedPost.contentWarning}
                      selfLabels={msg.sharedPost.selfLabels}
                      className={
                        msg.sharedPost.contentWarning?.trim() ||
                        msg.sharedPost.selfLabels?.length
                          ? undefined
                          : 'block line-clamp-3 whitespace-pre-wrap text-xs leading-relaxed text-ink-secondary'
                      }
                    />
                  </div>
                )}
                {msg.sharedPost.imageUrl && (
                  <div className="mt-2">
                    <ProtectedThumbnail
                      src={msg.sharedPost.imageUrl}
                      alt="分享动态配图"
                      isSensitive={Boolean(msg.sharedPost.isSensitive)}
                      hasContentWarning={Boolean(
                        msg.sharedPost.contentWarning?.trim(),
                      )}
                      selfLabels={msg.sharedPost.selfLabels}
                      className="h-36 w-full"
                    />
                  </div>
                )}
              </button>
            ))}

          {msgReactions.length > 0 && (
            <div
              data-testid={`dm-reactions-${msg.id}`}
              className="flex flex-wrap items-center gap-1 px-0.5"
            >
              {msgReactions.map((r) => (
                <button
                  key={r.emoji}
                  type="button"
                  disabled={!canReact}
                  data-testid={`dm-reaction-pill-${msg.id}-${r.emoji}`}
                  aria-pressed={r.reactedByMe}
                  onClick={() => onToggleReaction(msg, r.emoji)}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs transition',
                    r.reactedByMe
                      ? 'border-accent bg-accent-soft text-accent-text font-semibold'
                      : 'border-line-subtle bg-surface text-ink-secondary hover:border-line-strong',
                    !canReact && 'cursor-default opacity-75',
                  )}
                >
                  <span>{r.emoji}</span>
                  <span className="text-[11px] tabular-nums">{r.count}</span>
                </button>
              ))}
            </div>
          )}
        </>
      )}

      <div
        data-testid={`dm-message-actions-${msg.id}`}
        className="relative flex flex-wrap items-center gap-x-1.5 gap-y-1 px-1"
      >
        <span className="mr-0.5 text-[10px] text-ink-muted">
          {formatRelativeTime(msg.createdAt)}
        </span>

        {isMine && !isRecalled && readReceiptsEnabled && (
          <span
            data-testid={`dm-read-status-${msg.id}`}
            className={cn(
              'mr-0.5 inline-flex items-center gap-0.5 text-[10px]',
              msg.isRead ? 'font-medium text-accent-text' : 'text-ink-muted',
            )}
          >
            {msg.isRead ? (
              <>
                <CheckCheck className="h-3 w-3" />
                <span>已读</span>
              </>
            ) : (
              <span>未读</span>
            )}
          </span>
        )}

        {canReply && onReplyMessage && (
          <button
            type="button"
            data-testid={`dm-reply-trigger-${msg.id}`}
            aria-label="引用回复"
            onClick={() => onReplyMessage(msg)}
            className="inline-flex min-h-[32px] items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:bg-surface-muted hover:text-accent-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-[26px] sm:px-2 sm:py-1 sm:text-[11px]"
          >
            <Reply className="h-3.5 w-3.5" aria-hidden="true" />
            <span>回复</span>
          </button>
        )}

        {canReact && (
          <div
            ref={isPickerOpen ? reactionPickerRef : undefined}
            className="relative"
          >
            <button
              type="button"
              data-testid={`dm-react-trigger-${msg.id}`}
              aria-label="添加表情回应"
              aria-expanded={isPickerOpen}
              onClick={() => onToggleReactionPicker(msg.id)}
              className={cn(
                'inline-flex min-h-[32px] items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-[26px] sm:px-2 sm:py-1 sm:text-[11px]',
                isPickerOpen
                  ? 'bg-accent-soft text-accent-text'
                  : 'text-ink-muted hover:bg-surface-muted hover:text-accent-text',
              )}
            >
              <SmilePlus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>回应</span>
            </button>

            {isPickerOpen && (
              <div
                role="dialog"
                aria-label="选择表情回应"
                data-testid={`dm-react-picker-${msg.id}`}
                className={cn(
                  'absolute bottom-full z-30 mb-1.5 flex items-center gap-0.5 rounded-full border border-line-subtle bg-surface px-2 py-1 shadow-lg',
                  isMine ? 'right-0' : 'left-0',
                )}
              >
                {DM_REACTION_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    data-testid={`dm-react-option-${msg.id}-${emoji}`}
                    onClick={() => onToggleReaction(msg, emoji)}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-full text-base transition hover:scale-110 hover:bg-surface-muted"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div ref={moreMenuContainerRef} className="relative">
          <button
            ref={moreMenuTriggerRef}
            type="button"
            disabled={isBusy}
            data-testid={`dm-more-trigger-${msg.id}`}
            aria-label="更多消息操作"
            aria-haspopup="menu"
            aria-expanded={isMoreMenuOpen}
            onClick={() => onToggleMoreMenu(msg.id)}
            className={cn(
              'inline-flex min-h-[32px] items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50 sm:min-h-[26px] sm:px-2 sm:py-1 sm:text-[11px]',
              isMoreMenuOpen
                ? 'bg-surface-muted text-ink-primary'
                : 'text-ink-muted hover:bg-surface-muted hover:text-ink-primary',
            )}
          >
            <MoreHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            <span>更多</span>
          </button>

          {isMoreMenuOpen && (
            <div
              ref={moreMenuPanelRef}
              role="menu"
              aria-label="更多消息操作"
              data-testid={`dm-more-menu-${msg.id}`}
              data-align={moreMenuAlign}
              className={cn(
                'absolute z-30 min-w-[132px] max-w-[calc(100vw-2rem)] rounded-xl border border-line-subtle bg-surface p-1 shadow-lg',
                moreMenuAlign === 'right' ? 'right-0' : 'left-0',
                moreMenuVertical === 'above'
                  ? 'bottom-full mb-1.5'
                  : 'top-full mt-1.5',
              )}
            >
              {canRecall && (
                <button
                  type="button"
                  role="menuitem"
                  disabled={isBusy}
                  data-testid={`dm-recall-msg-${msg.id}`}
                  onClick={() => {
                    onCloseMoreMenu();
                    onRecallMessage(msg);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-ink-primary transition-colors hover:bg-surface-muted focus-visible:bg-surface-muted focus-visible:outline-none disabled:opacity-50"
                >
                  <Undo2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>撤回</span>
                </button>
              )}

              {canRecall && (
                <hr className="my-1 border-0 border-t border-line-subtle" />
              )}

              <button
                type="button"
                role="menuitem"
                disabled={isBusy}
                data-testid={`dm-delete-msg-${msg.id}`}
                aria-label="仅自己删除"
                title="仅自己删除"
                onClick={() => {
                  onCloseMoreMenu();
                  onRequestDeleteMessage(msg);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-danger-fg transition-colors hover:bg-danger-bg/60 focus-visible:bg-danger-bg/60 focus-visible:outline-none disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>删除</span>
              </button>

              {canReport && (
                <button
                  type="button"
                  role="menuitem"
                  data-testid={`dm-report-msg-${msg.id}`}
                  aria-label="举报该私信"
                  onClick={() => {
                    onCloseMoreMenu();
                    onReportMessage(msg);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-danger-fg transition-colors hover:bg-danger-bg/60 focus-visible:bg-danger-bg/60 focus-visible:outline-none"
                >
                  <Flag className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>举报</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
});

export interface DmMessageListProps {
  messages: readonly DirectMessageItem[];
  currentUserId: string;
  hasActivePeer: boolean;
  canMessagePeer: boolean;
  isBlockedByMe: boolean;
  hasBlockedMe: boolean;
  activeRequestStatus: DmRequestStatus;
  readReceiptsEnabled?: boolean;
  selfReadReceiptsEnabled?: boolean;
  defaultOpenMoreMenuMsgId?: string | null;
  recallClockNowMs: number;
  openReactionPickerMsgId: string | null;
  busyActionMsgId: string | null;
  highlightedMessageId: string | null;
  activeHighlightTerms: readonly string[];
  reactionPickerRef: React.MutableRefObject<HTMLDivElement | null>;
  onOpenPost: (postId: string) => void;
  onOpenLightbox: (
    images: Array<{ url: string; alt: string }>,
    initialIndex: number,
  ) => void;
  onReplyMessage?: (msg: DirectMessageItem) => void;
  onJumpToReplyTarget?: (messageId: string) => void;
  onToggleReaction: (msg: DirectMessageItem, emoji: string) => void;
  onToggleReactionPicker: (msgId: string) => void;
  onRecallMessage: (msg: DirectMessageItem) => void;
  onRequestDeleteMessage: (msg: DirectMessageItem) => void;
  onReportMessage: (msg: DirectMessageItem) => void;
}

export const DmMessageList = React.memo(function DmMessageList({
  messages,
  currentUserId,
  hasActivePeer,
  canMessagePeer,
  isBlockedByMe,
  hasBlockedMe,
  activeRequestStatus,
  readReceiptsEnabled = true,
  selfReadReceiptsEnabled = false,
  defaultOpenMoreMenuMsgId = null,
  recallClockNowMs,
  openReactionPickerMsgId,
  busyActionMsgId,
  highlightedMessageId,
  activeHighlightTerms,
  reactionPickerRef,
  onOpenPost,
  onOpenLightbox,
  onReplyMessage,
  onJumpToReplyTarget,
  onToggleReaction,
  onToggleReactionPicker,
  onRecallMessage,
  onRequestDeleteMessage,
  onReportMessage,
}: DmMessageListProps) {
  getPerfHook()?.onMessageListRender?.();

  const [openMoreMenuMsgId, setOpenMoreMenuMsgId] = React.useState<
    string | null
  >(defaultOpenMoreMenuMsgId);

  React.useEffect(() => {
    if (openReactionPickerMsgId !== null) {
      setOpenMoreMenuMsgId(null);
    }
  }, [openReactionPickerMsgId]);

  const handleToggleMoreMenu = React.useCallback((msgId: string) => {
    setOpenMoreMenuMsgId((prev) => (prev === msgId ? null : msgId));
  }, []);

  const handleCloseMoreMenu = React.useCallback(() => {
    setOpenMoreMenuMsgId(null);
  }, []);

  const showReciprocalReadReceiptsDisabledNotice =
    shouldShowReciprocalReadReceiptsDisabledNotice({
      selfReadReceiptsEnabled,
      threadReadReceiptsEnabled: readReceiptsEnabled,
      messages,
      currentUserId,
    });

  if (messages.length === 0) {
    return (
      <p className="py-12 text-center text-xs text-ink-muted">
        还没有消息记录，发送第一句问候吧 👋
      </p>
    );
  }

  return (
    <>
      {messages.map((msg) => {
        const isMine = msg.senderId === currentUserId;
        const isRecalled = Boolean(msg.recalledAt);
        const canReact = canReactToDmMessage({
          recalledAt: msg.recalledAt,
          canMessagePeer,
          isBlockedByMe,
          hasBlockedMe,
          requestStatus: activeRequestStatus,
        });
        const canReply = canReplyToDmMessage({
          recalledAt: msg.recalledAt,
          canMessagePeer,
          isBlockedByMe,
          hasBlockedMe,
          requestStatus: activeRequestStatus,
        });
        const canRecall =
          isMine &&
          !isRecalled &&
          isWithinDmRecallWindow(msg.createdAt, recallClockNowMs);
        const canReport = !isMine && !isRecalled && hasActivePeer;
        const itemHighlightTerms = doesMessageMatchHighlightTerms(
          msg.content,
          msg.recalledAt,
          activeHighlightTerms,
        )
          ? activeHighlightTerms
          : EMPTY_HIGHLIGHT_TERMS;

        return (
          <DmMessageItem
            key={msg.id}
            message={msg}
            isMine={isMine}
            readReceiptsEnabled={readReceiptsEnabled}
            canReply={canReply}
            canReact={canReact}
            canRecall={canRecall}
            canReport={canReport}
            isPickerOpen={openReactionPickerMsgId === msg.id}
            isMoreMenuOpen={openMoreMenuMsgId === msg.id}
            isHighlighted={highlightedMessageId === msg.id}
            isBusy={busyActionMsgId === msg.id}
            highlightTerms={itemHighlightTerms}
            reactionPickerRef={reactionPickerRef}
            onOpenPost={onOpenPost}
            onOpenLightbox={onOpenLightbox}
            onReplyMessage={onReplyMessage}
            onJumpToReplyTarget={onJumpToReplyTarget}
            onToggleReaction={onToggleReaction}
            onToggleReactionPicker={onToggleReactionPicker}
            onToggleMoreMenu={handleToggleMoreMenu}
            onCloseMoreMenu={handleCloseMoreMenu}
            onRecallMessage={onRecallMessage}
            onRequestDeleteMessage={onRequestDeleteMessage}
            onReportMessage={onReportMessage}
          />
        );
      })}
      {showReciprocalReadReceiptsDisabledNotice && (
        <div
          data-testid="dm-read-receipts-peer-disabled-notice"
          className="flex justify-center pt-1"
        >
          <p className="inline-flex items-center gap-1.5 rounded-full border border-line-subtle bg-surface/90 px-3 py-1 text-[11px] text-ink-muted">
            <EyeOff className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>对方已关闭已读回执，双方均不显示已读状态</span>
          </p>
        </div>
      )}
    </>
  );
});
