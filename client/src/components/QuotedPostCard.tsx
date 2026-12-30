import {
  formatPostSelfLabelsText,
  type LabelPreferences,
  type MediaDisplayMode,
  resolvePostLabelDisplay,
  shouldBlurMediaWithSelfLabels,
} from '@shared/display-preferences';
import { imageFocusToObjectPosition } from '@shared/image-focus';
import {
  AlertCircle,
  AlertTriangle,
  Eye,
  EyeOff,
  ImageOff,
  Link2Off,
  Lock,
} from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { GifAwareImage } from '@/components/GifAwareImage';
import { normalizePostImages } from '@/components/PostImagesGrid';
import { UserIdentityBadges } from '@/components/UserIdentityBadges';
import type { PostItem, QuotedPostSummary } from '@/lib/api';
import {
  AUTH_PROMPT_CONTEXTS,
  type RequireAuthHandler,
} from '@/lib/authPrompt';
import {
  useAlwaysExpandCw,
  useLabelPreferences,
  useMediaDisplayMode,
} from '@/lib/displayPreferences';
import {
  buildPostHref,
  handleClientNavigation,
  isModifiedClick,
} from '@/lib/routes';
import { cn, formatRelativeTime } from '@/lib/utils';

export function toQuotedPostSummary(post: PostItem): QuotedPostSummary {
  const images = normalizePostImages(post);
  return {
    id: post.id,
    unavailable: false,
    content: post.content,
    imageUrl: post.images?.[0]?.url || post.imageUrl || '',
    images,
    tags: post.tags,
    contentWarning: post.contentWarning ?? '',
    selfLabels: post.selfLabels ?? [],
    isSensitive: Boolean(post.isSensitive),
    visibility: post.visibility,
    author: post.author,
    createdAt: post.createdAt,
    editedAt: post.editedAt ?? null,
  };
}

interface QuotedPostCardProps {
  quotedPost: QuotedPostSummary;
  interactive?: boolean;
  onOpenPost?: (postId: string) => void;
  quotingPostId?: string;
  quotingPostAuthorId?: string;
  currentUserId?: string | null;
  onDetachQuote?: (
    quotedPostId: string,
    quotingPostId: string,
  ) => Promise<void> | void;
  onRestoreQuote?: (
    quotedPostId: string,
    quotingPostId: string,
  ) => Promise<void> | void;
  onRequireAuth?: RequireAuthHandler;
  alwaysExpandCw?: boolean;
  mediaDisplayMode?: MediaDisplayMode;
  labelPreferences?: LabelPreferences;
  className?: string;
}

export const QuotedPostCard = React.memo(function QuotedPostCard({
  quotedPost,
  interactive = true,
  onOpenPost,
  quotingPostId,
  quotingPostAuthorId,
  currentUserId,
  onDetachQuote,
  onRestoreQuote,
  onRequireAuth,
  alwaysExpandCw,
  mediaDisplayMode,
  labelPreferences,
  className,
}: QuotedPostCardProps) {
  const subscribedAlwaysExpandCw = useAlwaysExpandCw();
  const subscribedMediaDisplayMode = useMediaDisplayMode();
  const subscribedLabelPreferences = useLabelPreferences();
  const effectiveAlwaysExpandCw = alwaysExpandCw ?? subscribedAlwaysExpandCw;
  const effectiveMediaDisplayMode =
    mediaDisplayMode ?? subscribedMediaDisplayMode;
  const effectiveLabelPreferences =
    labelPreferences ?? subscribedLabelPreferences;
  const [imgError, setImgError] = React.useState(false);
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [detaching, setDetaching] = React.useState(false);
  const [restoring, setRestoring] = React.useState(false);
  const [mutedWordExpandedKey, setMutedWordExpandedKey] = React.useState<
    string | null
  >(null);
  const [cwOverride, setCwOverride] = React.useState<{
    key: string;
    expanded: boolean;
  } | null>(null);
  const confirmContainerRef = React.useRef<HTMLDivElement | null>(null);

  const mediaImages = React.useMemo(
    () => normalizePostImages(quotedPost),
    [quotedPost],
  );
  const firstImage = mediaImages[0];
  const firstImageUrl = firstImage?.url ?? '';
  const extraImagesCount = Math.max(0, mediaImages.length - 1);

  React.useEffect(() => {
    void quotedPost.id;
    void firstImageUrl;
    setImgError(false);
    setConfirmOpen(false);
  }, [quotedPost.id, firstImageUrl]);

  React.useEffect(() => {
    void effectiveAlwaysExpandCw;
    void effectiveLabelPreferences;
    setCwOverride(null);
  }, [effectiveAlwaysExpandCw, effectiveLabelPreferences]);

  React.useEffect(() => {
    if (!confirmOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        confirmContainerRef.current &&
        !confirmContainerRef.current.contains(event.target as Node)
      ) {
        setConfirmOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setConfirmOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [confirmOpen]);

  if (quotedPost.unavailable || !quotedPost.author) {
    const isDetached = Boolean(quotedPost.detached);
    const isRequiresAuth = Boolean(quotedPost.requiresAuth);
    const canRestore = Boolean(
      interactive &&
        isDetached &&
        quotedPost.canRestore &&
        quotingPostId &&
        onRestoreQuote,
    );

    const handleRestoreClick = async (e: React.MouseEvent) => {
      e.stopPropagation();
      e.preventDefault();
      if (!onRestoreQuote || !quotingPostId || restoring) return;
      setRestoring(true);
      try {
        await onRestoreQuote(quotedPost.id, quotingPostId);
      } finally {
        setRestoring(false);
      }
    };

    if (!canRestore) {
      if (isRequiresAuth && interactive && onRequireAuth) {
        return (
          <button
            type="button"
            data-testid="quoted-post-unavailable"
            data-requires-auth="true"
            onClick={(e) => {
              e.stopPropagation();
              e.preventDefault();
              onRequireAuth(
                undefined,
                AUTH_PROMPT_CONTEXTS.restrictedQuotedPost,
              );
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.stopPropagation();
              }
            }}
            className={cn(
              'relative z-[1] flex w-full items-center justify-between gap-2 rounded-xl border border-line-subtle bg-surface-muted/70 px-3.5 py-3 text-left text-xs text-ink-secondary transition-colors hover:border-line-strong hover:bg-surface-muted focus:outline-none focus:ring-2 focus:ring-accent',
              className,
            )}
          >
            <span className="flex min-w-0 items-center gap-2">
              <Lock
                aria-hidden="true"
                className="h-4 w-4 shrink-0 text-ink-muted"
              />
              <span className="truncate">登录后查看引用动态</span>
            </span>
            <span className="shrink-0 font-semibold text-accent-text">
              立即登录
            </span>
          </button>
        );
      }

      return (
        <div
          data-testid="quoted-post-unavailable"
          data-detached={isDetached ? 'true' : undefined}
          data-requires-auth={isRequiresAuth ? 'true' : undefined}
          className={cn(
            'flex items-center gap-2 rounded-xl border border-line-subtle bg-surface-muted/70 px-3.5 py-3 text-xs text-ink-muted',
            className,
          )}
        >
          {isDetached ? (
            <Link2Off
              aria-hidden="true"
              className="h-4 w-4 shrink-0 text-ink-muted"
            />
          ) : isRequiresAuth ? (
            <Lock
              aria-hidden="true"
              className="h-4 w-4 shrink-0 text-ink-muted"
            />
          ) : (
            <AlertCircle
              aria-hidden="true"
              className="h-4 w-4 shrink-0 text-ink-muted"
            />
          )}
          <span>
            {isDetached
              ? '作者已解除引用'
              : isRequiresAuth
                ? '登录后查看引用动态'
                : '原动态已删除或不可见'}
          </span>
        </div>
      );
    }

    return (
      // biome-ignore lint/a11y/noStaticElementInteractions: Container stops click/key propagation to parent PostCard while housing inline restore button
      <div
        data-testid="quoted-post-unavailable"
        data-detached="true"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
        className={cn(
          'relative z-[1] flex items-center justify-between gap-2 rounded-xl border border-line-subtle bg-surface-muted/70 px-3.5 py-3 text-xs text-ink-muted',
          className,
        )}
      >
        <div className="flex min-w-0 items-center gap-2">
          <Link2Off
            aria-hidden="true"
            className="h-4 w-4 shrink-0 text-ink-muted"
          />
          <span className="truncate">作者已解除引用</span>
        </div>
        <button
          type="button"
          data-testid="restore-quote-trigger"
          disabled={restoring}
          onClick={handleRestoreClick}
          className="shrink-0 rounded-lg border border-line-strong bg-surface px-2.5 py-1 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-subtle hover:text-accent-text disabled:cursor-not-allowed disabled:opacity-50"
        >
          {restoring ? '恢复中...' : '恢复引用'}
        </button>
      </div>
    );
  }

  const href = buildPostHref(quotedPost.id);
  const author = quotedPost.author;
  const quotedWarning = (quotedPost.contentWarning ?? '').trim();
  const quotedLabelDisplay = resolvePostLabelDisplay(
    quotedPost.selfLabels,
    effectiveLabelPreferences,
  );
  const isQuotedHiddenByLabel = quotedLabelDisplay.action === 'hide';
  const hasQuotedSelfLabelWarning = quotedLabelDisplay.action === 'warn';
  const quotedWarnedLabelsText = hasQuotedSelfLabelWarning
    ? formatPostSelfLabelsText(quotedLabelDisplay.warnedLabels)
    : '';
  const quotedHiddenLabelsText = isQuotedHiddenByLabel
    ? formatPostSelfLabelsText(quotedLabelDisplay.hiddenLabels)
    : '';
  const hasQuotedWarningBanner =
    !isQuotedHiddenByLabel &&
    (Boolean(quotedWarning) || hasQuotedSelfLabelWarning);
  const quotedCwKey = `${quotedPost.id}:${quotedWarning}:${quotedLabelDisplay.warnedLabels.join(',')}`;
  const defaultQuotedCwExpanded = hasQuotedSelfLabelWarning
    ? false
    : effectiveAlwaysExpandCw;
  const cwExpanded =
    cwOverride?.key === quotedCwKey
      ? cwOverride.expanded
      : defaultQuotedCwExpanded;
  const quotedFilteredBy = quotedPost.filteredBy ?? [];
  const quotedFilteredKeywords = Array.from(
    new Set(quotedFilteredBy.map((item) => item.keyword)),
  );
  const hasQuotedMutedWordWarning = quotedFilteredKeywords.length > 0;
  const quotedMutedWordKey = `${quotedPost.id}:${quotedFilteredBy.map((item) => item.ruleId).join(',')}`;
  const mutedWordExpanded =
    hasQuotedMutedWordWarning && mutedWordExpandedKey === quotedMutedWordKey;
  const thumbnailAlt =
    firstImage?.alt.trim() || quotedPost.content.slice(0, 30) || '引用配图';

  const canDetach = Boolean(
    interactive &&
      currentUserId &&
      author.id === currentUserId &&
      quotingPostId &&
      quotingPostAuthorId &&
      quotingPostAuthorId !== currentUserId &&
      onDetachQuote,
  );

  const handleConfirmDetach = async (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    if (!onDetachQuote || !quotingPostId || detaching) return;
    setDetaching(true);
    try {
      await onDetachQuote(quotedPost.id, quotingPostId);
      setConfirmOpen(false);
    } finally {
      setDetaching(false);
    }
  };

  const shouldBlurThumbnail = shouldBlurMediaWithSelfLabels({
    isSensitive: Boolean(quotedPost.isSensitive),
    selfLabels: quotedPost.selfLabels,
    mediaDisplayMode: effectiveMediaDisplayMode,
    labelPreferences: effectiveLabelPreferences,
  });

  const renderQuotedTextAndThumb = () => (
    <div className="flex items-start gap-2.5">
      <p className="min-w-0 flex-1 line-clamp-3 whitespace-pre-wrap text-xs leading-relaxed text-ink-secondary">
        {quotedPost.content}
      </p>
      {firstImageUrl && (
        <div
          data-sensitive-blurred={shouldBlurThumbnail ? 'true' : 'false'}
          className="pointer-events-none relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-line-subtle bg-surface-muted"
        >
          {!imgError ? (
            <GifAwareImage
              src={firstImageUrl}
              alt={thumbnailAlt}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              isBlurred={shouldBlurThumbnail}
              blurClassName="scale-110 blur-md"
              showGifBadge
              gifBadgeTestId="quoted-post-gif-badge"
              gifBadgeClassName={
                extraImagesCount > 0
                  ? 'left-0.5 top-0.5 px-1 py-0.5 text-[9px] leading-none'
                  : 'bottom-0.5 right-0.5 px-1 py-0.5 text-[9px] leading-none'
              }
              onError={() => setImgError(true)}
              style={{
                objectPosition: imageFocusToObjectPosition(firstImage?.focus),
              }}
              className="h-full w-full object-cover"
            />
          ) : (
            <div
              data-testid="quoted-post-image-fallback"
              role="img"
              aria-label={
                mediaImages.length > 1
                  ? `图片加载失败（共 ${mediaImages.length} 张图片）`
                  : '图片加载失败'
              }
              className={cn(
                'flex h-full w-full flex-col items-center justify-center gap-0.5 bg-surface-muted px-1 text-ink-muted',
                extraImagesCount > 0 && 'pb-3',
              )}
            >
              <ImageOff className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="text-[10px] leading-none">图片失效</span>
            </div>
          )}
          {shouldBlurThumbnail && !imgError && (
            <span
              data-testid="quoted-post-sensitive-overlay"
              className={cn(
                'pointer-events-none absolute inset-0 flex items-center justify-center bg-black/25',
                extraImagesCount > 0 && 'pb-2',
              )}
            >
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-black/55 text-white shadow-sm backdrop-blur-[2px]">
                <EyeOff aria-hidden="true" className="h-3.5 w-3.5" />
              </span>
              <span className="sr-only">敏感媒体已模糊隐藏</span>
            </span>
          )}
          {extraImagesCount > 0 && (
            <span
              data-testid="quoted-post-image-count"
              title={`共 ${mediaImages.length} 张图片`}
              className="pointer-events-none absolute bottom-0.5 right-0.5 z-10 rounded bg-black/75 px-1 py-0.5 text-[10px] font-semibold leading-none text-white"
            >
              <span aria-hidden="true">+{extraImagesCount}</span>
              <span className="sr-only">共 {mediaImages.length} 张图片</span>
            </span>
          )}
        </div>
      )}
    </div>
  );

  const renderContentBody = () => {
    if (isQuotedHiddenByLabel) {
      return (
        <div
          data-testid="quoted-post-label-hidden"
          data-hidden-labels={quotedLabelDisplay.hiddenLabels.join(',')}
          className="flex items-center gap-2 rounded-lg border border-line-subtle bg-surface-muted/70 px-2.5 py-2 text-xs text-ink-muted"
        >
          <EyeOff aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
          <span className="min-w-0 flex-1">
            已按你的标签偏好隐藏引用内容（
            {quotedHiddenLabelsText || '敏感标签'}）
          </span>
        </div>
      );
    }

    if (hasQuotedWarningBanner) {
      const bannerTitle =
        hasQuotedSelfLabelWarning && quotedWarning
          ? '内容标签与警告：'
          : hasQuotedSelfLabelWarning
            ? '内容标签警告：'
            : '内容警告：';
      const bannerBody =
        hasQuotedSelfLabelWarning && quotedWarning
          ? `${quotedWarnedLabelsText} · ${quotedWarning}`
          : hasQuotedSelfLabelWarning
            ? `含「${quotedWarnedLabelsText}」内容`
            : quotedWarning;
      return (
        <div className="space-y-1.5">
          <div
            data-testid="quoted-post-cw"
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-warning-border bg-warning-bg px-2.5 py-1.5 text-xs"
          >
            <div className="flex min-w-0 flex-1 items-start gap-1.5">
              <AlertTriangle
                aria-hidden="true"
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning-fg"
              />
              <p className="min-w-0 flex-1 line-clamp-2 text-ink-primary">
                <span className="font-semibold text-warning-fg">
                  {bannerTitle}
                </span>
                {bannerBody}
              </p>
            </div>
            {interactive && (
              <button
                type="button"
                data-testid="quoted-post-cw-toggle"
                aria-expanded={cwExpanded}
                aria-label={
                  cwExpanded ? '收起内容警告正文' : '展开内容警告正文'
                }
                onClick={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  setCwOverride({ key: quotedCwKey, expanded: !cwExpanded });
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.stopPropagation();
                  }
                }}
                className="relative z-10 inline-flex shrink-0 items-center gap-1 rounded-full border border-warning-border bg-surface px-2 py-0.5 text-[11px] font-semibold text-ink-primary shadow-sm transition-colors hover:bg-surface-muted focus:outline-none focus:ring-2 focus:ring-accent"
              >
                {cwExpanded ? (
                  <>
                    <EyeOff
                      aria-hidden="true"
                      className="h-3 w-3 text-ink-secondary"
                    />
                    <span>收起</span>
                  </>
                ) : (
                  <>
                    <Eye
                      aria-hidden="true"
                      className="h-3 w-3 text-warning-fg"
                    />
                    <span>展开</span>
                  </>
                )}
              </button>
            )}
          </div>
          {cwExpanded && renderQuotedTextAndThumb()}
        </div>
      );
    }

    return renderQuotedTextAndThumb();
  };

  const renderBody = () =>
    hasQuotedMutedWordWarning ? (
      <div className="space-y-1.5">
        <div
          data-testid="quoted-post-muted-word-warning"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-warning-border bg-warning-bg px-2.5 py-1.5 text-xs"
        >
          <div className="flex min-w-0 flex-1 items-start gap-1.5">
            <AlertTriangle
              aria-hidden="true"
              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning-fg"
            />
            <p className="min-w-0 flex-1 line-clamp-2 text-ink-primary">
              <span className="font-semibold text-warning-fg">
                屏蔽词折叠：
              </span>
              已命中屏蔽词「{quotedFilteredKeywords.join('、')}」
            </p>
          </div>
          {interactive && (
            <button
              type="button"
              data-testid="quoted-post-muted-word-toggle"
              aria-expanded={mutedWordExpanded}
              aria-label={mutedWordExpanded ? '收起引用内容' : '展开引用内容'}
              onClick={(e) => {
                e.stopPropagation();
                e.preventDefault();
                setMutedWordExpandedKey((prev) =>
                  prev === quotedMutedWordKey ? null : quotedMutedWordKey,
                );
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.stopPropagation();
                }
              }}
              className="relative z-10 inline-flex shrink-0 items-center gap-1 rounded-full border border-warning-border bg-surface px-2 py-0.5 text-[11px] font-semibold text-ink-primary shadow-sm transition-colors hover:bg-surface-muted focus:outline-none focus:ring-2 focus:ring-accent"
            >
              {mutedWordExpanded ? (
                <>
                  <EyeOff
                    aria-hidden="true"
                    className="h-3 w-3 text-ink-secondary"
                  />
                  <span>收起</span>
                </>
              ) : (
                <>
                  <Eye aria-hidden="true" className="h-3 w-3 text-warning-fg" />
                  <span>展开</span>
                </>
              )}
            </button>
          )}
        </div>
        {mutedWordExpanded && renderContentBody()}
      </div>
    ) : (
      renderContentBody()
    );

  const authorMeta = (
    <div className="flex items-center gap-1.5 min-w-0">
      <AvatarBadge
        nickname={author.nickname}
        seed={author.avatarSeed}
        avatarUrl={author.avatarUrl}
        size="sm"
      />
      <span className="min-w-0 truncate text-xs font-bold text-ink-primary">
        {author.nickname}
      </span>
      <UserIdentityBadges
        isOfficial={author.isOfficial}
        officialBadge={author.officialBadge}
        isBot={author.isBot}
        size="sm"
      />
      {quotedPost.createdAt && (
        <span className="shrink-0 text-[11px] text-ink-muted">
          ·{' '}
          <time dateTime={quotedPost.createdAt}>
            {formatRelativeTime(quotedPost.createdAt)}
          </time>
        </span>
      )}
    </div>
  );

  if (!interactive) {
    return (
      <div
        data-testid="quoted-post-preview"
        className={cn(
          'rounded-xl border border-line-subtle bg-surface-subtle/80 p-3',
          className,
        )}
      >
        <div className="space-y-1.5">
          {authorMeta}
          {renderBody()}
        </div>
      </div>
    );
  }

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: Container stops click/key propagation to parent PostCard while housing stretched link and interactive buttons
    <div
      ref={canDetach ? confirmContainerRef : undefined}
      data-testid="quoted-post-card"
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && confirmOpen) {
          setConfirmOpen(false);
        }
        e.stopPropagation();
      }}
      className={cn(
        'relative z-[1] rounded-xl border border-line-subtle bg-surface-subtle/60 p-3 text-left transition-colors hover:border-line-strong hover:bg-surface-muted/60 focus-within:ring-2 focus-within:ring-accent/40',
        className,
      )}
    >
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <a
            href={href}
            data-testid="quoted-post-link"
            aria-label={`查看引用的 ${author.nickname} 的原动态`}
            onClick={(e) => {
              e.stopPropagation();
              if (isModifiedClick(e)) return;
              if (onOpenPost) {
                handleClientNavigation(e, () => onOpenPost(quotedPost.id));
              }
            }}
            className="min-w-0 flex-1 rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-accent after:absolute after:inset-0 after:z-0 after:rounded-xl after:content-['']"
          >
            {authorMeta}
          </a>
          {canDetach && (
            <button
              type="button"
              data-testid="detach-quote-trigger"
              disabled={detaching}
              onClick={(e) => {
                e.stopPropagation();
                e.preventDefault();
                setConfirmOpen((prev) => !prev);
              }}
              className="relative z-10 shrink-0 rounded-lg px-2 py-0.5 text-xs font-medium text-ink-muted transition-colors hover:bg-surface-muted hover:text-accent-text disabled:cursor-not-allowed disabled:opacity-50"
            >
              解除引用
            </button>
          )}
        </div>

        {renderBody()}

        {canDetach && confirmOpen && (
          <div
            data-testid="detach-quote-confirm-popover"
            role="dialog"
            aria-label="确认解除引用"
            className="relative z-10 mt-2 ml-auto w-full sm:w-72 rounded-xl border border-line-strong bg-surface p-3.5 shadow-lg"
          >
            <p className="text-xs leading-relaxed text-ink-primary">
              解除后该引用帖将不再显示你的原动态
            </p>
            <div className="mt-3 flex items-center justify-end gap-2">
              <button
                type="button"
                data-testid="detach-quote-cancel"
                disabled={detaching}
                onClick={(e) => {
                  e.stopPropagation();
                  setConfirmOpen(false);
                }}
                className="h-7 rounded-lg border border-line-strong bg-surface px-3 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink-primary disabled:opacity-50"
              >
                取消
              </button>
              <button
                type="button"
                data-testid="detach-quote-confirm"
                disabled={detaching}
                onClick={handleConfirmDetach}
                className="h-7 rounded-lg bg-accent px-3 text-xs font-medium text-accent-foreground transition-colors hover:bg-accent/90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {detaching ? '解除中...' : '确认解除'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
});
