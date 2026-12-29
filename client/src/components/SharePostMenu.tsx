import { Check, Code2, Copy, Link2, Send, Share, Share2 } from 'lucide-react';
import * as React from 'react';
import type { ShowToastFn } from '@/components/ui/toast';
import { useMenuKeyboard } from '@/hooks/useMenuKeyboard';
import type { PostItem, ShareChannel } from '@/lib/api';
import { copyTextToClipboard } from '@/lib/clipboard';
import { sharePost } from '@/lib/feedApi';
import { cn } from '@/lib/utils';

const LazyEmbedPostDialog = React.lazy(() =>
  import('@/components/EmbedPostDialog').then((m) => ({
    default: m.EmbedPostDialog,
  })),
);

export interface SharePostMenuProps {
  post: PostItem;
  placement?: 'down' | 'up';
  align?: 'left' | 'right';
  triggerVariant?: 'card' | 'detail';
  defaultOpen?: boolean;
  onShareViaDm: (post: PostItem) => void;
  onShareSuccess?: (
    postId: string,
    sharesCount: number,
    channel: ShareChannel,
  ) => void;
  onToast?: ShowToastFn;
}

export function buildPostShareUrl(origin: string, postId: string): string {
  return `${origin}/posts/${encodeURIComponent(postId)}`;
}

export function buildShareCopyText(post: PostItem, shareUrl: string): string {
  const normalized = post.content.replace(/\s+/g, ' ').trim();
  const preview =
    normalized.length > 100 ? `${normalized.slice(0, 100)}...` : normalized;
  return `${post.author.nickname} 在 dev社区 分享了一条动态：\n「${preview}」\n查看详情：${shareUrl}`;
}

function isAbortError(err: unknown): boolean {
  if (err instanceof Error && err.name === 'AbortError') {
    return true;
  }
  return (
    typeof err === 'object' &&
    err !== null &&
    'name' in err &&
    (err as { name?: unknown }).name === 'AbortError'
  );
}

export interface ExecuteSharePostChannelOptions {
  post: PostItem;
  channel: ShareChannel;
  origin: string;
  copyText: (text: string) => Promise<boolean>;
  nativeShare?: ((data: ShareData) => Promise<void>) | null;
  sharePost: (
    postId: string,
    channel: ShareChannel,
  ) => Promise<{ sharesCount: number }>;
  onCopied?: () => void;
  onShareSuccess?: (
    postId: string,
    sharesCount: number,
    channel: ShareChannel,
  ) => void;
  onToast?: ShowToastFn;
}

export async function executeSharePostChannel(
  options: ExecuteSharePostChannelOptions,
): Promise<boolean> {
  const { post, channel, origin } = options;
  const shareUrl = buildPostShareUrl(origin, post.id);

  const reportShare = () => {
    void Promise.resolve()
      .then(() => options.sharePost(post.id, channel))
      .then((res) => {
        options.onShareSuccess?.(post.id, res.sharesCount, channel);
      })
      .catch(() => {
        // 分享统计接口异常不阻断也不覆盖已成功的本地分享/复制反馈
      });
  };

  if (channel === 'copy_link') {
    const copied = await options.copyText(shareUrl);
    if (!copied) {
      options.onToast?.('复制链接失败，请检查浏览器剪贴板权限后重试', 'error');
      return false;
    }
    options.onCopied?.();
    options.onToast?.('已复制分享链接', 'success');
    reportShare();
    return true;
  }

  if (channel === 'copy_text') {
    const shareText = buildShareCopyText(post, shareUrl);
    const copied = await options.copyText(shareText);
    if (!copied) {
      options.onToast?.(
        '复制分享文案失败，请检查浏览器剪贴板权限后重试',
        'error',
      );
      return false;
    }
    options.onCopied?.();
    options.onToast?.('已复制分享文案', 'success');
    reportShare();
    return true;
  }

  if (options.nativeShare) {
    try {
      await options.nativeShare({
        title: `${post.author.nickname} 的社区动态`,
        text: post.content.slice(0, 120),
        url: shareUrl,
      });
      options.onToast?.('已完成分享', 'success');
      reportShare();
      return true;
    } catch (err) {
      if (isAbortError(err)) {
        return false;
      }
    }
  }

  const shareText = buildShareCopyText(post, shareUrl);
  const copied = await options.copyText(shareText);
  if (!copied) {
    options.onToast?.(
      '分享失败，无法写入剪贴板，请检查浏览器权限后重试',
      'error',
    );
    return false;
  }
  options.onCopied?.();
  options.onToast?.('已复制带摘要的分享链接，可粘贴分享给其他应用', 'success');
  reportShare();
  return true;
}

export function SharePostMenu({
  post,
  placement = 'down',
  align = 'right',
  triggerVariant = 'card',
  defaultOpen = false,
  onShareViaDm,
  onShareSuccess,
  onToast,
}: SharePostMenuProps) {
  const [open, setOpen] = React.useState(defaultOpen);
  const [embedDialogOpen, setEmbedDialogOpen] = React.useState(false);
  const [copied, setCopied] = React.useState(false);
  const isPublicPost = (post.visibility ?? 'public') === 'public';
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const menuRef = React.useRef<HTMLDivElement | null>(null);
  const triggerRef = React.useRef<HTMLButtonElement | null>(null);
  const pendingRef = React.useRef(false);
  const copiedTimerRef = React.useRef<number | null>(null);
  const mountedRef = React.useRef(true);

  React.useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
        copiedTimerRef.current = null;
      }
    };
  }, []);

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

  const markCopied = React.useCallback(() => {
    if (!mountedRef.current) return;
    setCopied(true);
    if (copiedTimerRef.current !== null) {
      window.clearTimeout(copiedTimerRef.current);
    }
    copiedTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setCopied(false);
      }
      copiedTimerRef.current = null;
    }, 2000);
  }, []);

  const handleChannelShare = async (
    channel: ShareChannel,
    e: React.MouseEvent,
  ) => {
    e.stopPropagation();
    if (pendingRef.current) return;
    setOpen(false);
    pendingRef.current = true;

    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const nativeShare =
      typeof navigator !== 'undefined' && typeof navigator.share === 'function'
        ? (data: ShareData) => navigator.share(data)
        : null;

    try {
      await executeSharePostChannel({
        post,
        channel,
        origin,
        copyText: (text) => copyTextToClipboard(text),
        nativeShare,
        sharePost: (postId, shareChannel) => sharePost(postId, shareChannel),
        onCopied: markCopied,
        onShareSuccess,
        onToast,
      });
    } finally {
      pendingRef.current = false;
    }
  };

  const handleDmOption = (e: React.MouseEvent) => {
    e.stopPropagation();
    setOpen(false);
    onShareViaDm(post);
  };

  const handleEmbedOption = (e: React.MouseEvent) => {
    e.stopPropagation();
    setOpen(false);
    setEmbedDialogOpen(true);
  };

  return (
    <div ref={containerRef} className="relative inline-flex">
      <button
        ref={triggerRef}
        type="button"
        aria-label="分享"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        className={cn(
          triggerVariant === 'detail'
            ? 'inline-flex h-8 items-center gap-1 rounded-full border border-line-strong bg-surface px-2.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink-primary'
            : 'relative z-[1] inline-flex items-center gap-1.5 rounded-full px-2 py-1 transition-colors',
          copied
            ? triggerVariant === 'detail'
              ? 'border-success-border bg-success-bg text-success-fg'
              : 'bg-success-bg font-semibold text-success-fg'
            : triggerVariant === 'detail'
              ? ''
              : 'hover:bg-info-bg hover:text-info-fg',
        )}
      >
        {copied ? (
          <Check
            className={triggerVariant === 'detail' ? 'h-3.5 w-3.5' : 'h-4 w-4'}
          />
        ) : (
          <Share2
            className={triggerVariant === 'detail' ? 'h-3.5 w-3.5' : 'h-4 w-4'}
          />
        )}
        <span className="tabular-nums">
          {copied ? '已复制' : (post.sharesCount ?? 0)}
        </span>
      </button>

      {open && (
        <div
          ref={menuRef}
          role="menu"
          aria-label="分享方式"
          onClick={(e) => e.stopPropagation()}
          onKeyDown={handleMenuKeyDown}
          className={cn(
            'absolute z-40 w-52 max-w-[calc(100vw-2.5rem)] rounded-2xl border border-line-strong bg-surface p-1.5 shadow-xl',
            placement === 'up' ? 'bottom-full mb-2' : 'top-full mt-1.5',
            align === 'left' ? 'left-0' : 'right-0',
          )}
        >
          <button
            type="button"
            role="menuitem"
            onClick={(e) => handleChannelShare('copy_link', e)}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-ink-secondary transition hover:bg-surface-muted hover:text-ink-primary"
          >
            <Link2 className="h-3.5 w-3.5 shrink-0 text-accent-text" />
            <span>复制链接</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={handleDmOption}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-ink-secondary transition hover:bg-surface-muted hover:text-ink-primary"
          >
            <Send className="h-3.5 w-3.5 shrink-0 text-success-fg" />
            <span>通过私信发送</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={(e) => handleChannelShare('copy_text', e)}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-ink-secondary transition hover:bg-surface-muted hover:text-ink-primary"
          >
            <Copy className="h-3.5 w-3.5 shrink-0 text-warning-fg" />
            <span>复制分享文案</span>
          </button>
          {isPublicPost && (
            <button
              type="button"
              role="menuitem"
              onClick={handleEmbedOption}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-ink-secondary transition hover:bg-surface-muted hover:text-ink-primary"
            >
              <Code2 className="h-3.5 w-3.5 shrink-0 text-info-fg" />
              <span>嵌入动态</span>
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            onClick={(e) => handleChannelShare('external', e)}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-ink-secondary transition hover:bg-surface-muted hover:text-ink-primary"
          >
            <Share className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
            <span>更多方式分享</span>
          </button>
        </div>
      )}

      {isPublicPost && embedDialogOpen && (
        <React.Suspense fallback={null}>
          <LazyEmbedPostDialog
            open={embedDialogOpen}
            onOpenChange={setEmbedDialogOpen}
            post={post}
            onShareSuccess={onShareSuccess}
            onToast={onToast}
          />
        </React.Suspense>
      )}
    </div>
  );
}
