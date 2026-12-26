import { Check, Code2, Copy, Monitor, Moon, Sun } from 'lucide-react';
import * as React from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { ShowToastFn } from '@/components/ui/toast';
import { api, type PostItem, type ShareChannel } from '@/lib/api';
import { cn } from '@/lib/utils';

export type EmbedThemeOption = 'auto' | 'light' | 'dark';

export interface EmbedPostDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  post: PostItem;
  onShareSuccess?: (
    postId: string,
    sharesCount: number,
    channel: ShareChannel,
  ) => void;
  onToast?: ShowToastFn;
}

const THEME_OPTIONS: Array<{
  value: EmbedThemeOption;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { value: 'auto', label: '跟随系统', icon: Monitor },
  { value: 'light', label: '浅色', icon: Sun },
  { value: 'dark', label: '深色', icon: Moon },
];

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function buildClientEmbedIframeCode(options: {
  origin: string;
  postId: string;
  authorNickname: string;
  theme: EmbedThemeOption;
  height?: number;
}): string {
  const height = Math.max(
    180,
    Math.min(1200, Math.round(options.height ?? 360)),
  );
  const query =
    options.theme === 'auto'
      ? ''
      : `?theme=${encodeURIComponent(options.theme)}`;
  const src = `${options.origin}/embed/posts/${encodeURIComponent(options.postId)}${query}`;
  const title = `${options.authorNickname} 的动态 - dev社区`;
  return `<iframe src="${escapeHtmlAttr(src)}" width="550" height="${height}" frameborder="0" style="border:0;max-width:100%;overflow:hidden;border-radius:16px;" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" title="${escapeHtmlAttr(title)}"></iframe>`;
}

export function EmbedPostDialog({
  open,
  onOpenChange,
  post,
  onShareSuccess,
  onToast,
}: EmbedPostDialogProps) {
  const [theme, setTheme] = React.useState<EmbedThemeOption>('auto');
  const [previewHeight, setPreviewHeight] = React.useState(280);
  const [copied, setCopied] = React.useState(false);
  const [copying, setCopying] = React.useState(false);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const previewSrc = `/embed/posts/${encodeURIComponent(post.id)}?theme=${encodeURIComponent(theme)}`;
  const embedCode = React.useMemo(
    () =>
      buildClientEmbedIframeCode({
        origin,
        postId: post.id,
        authorNickname: post.author.nickname,
        theme,
        height: previewHeight,
      }),
    [origin, post.id, post.author.nickname, theme, previewHeight],
  );

  React.useEffect(() => {
    if (!open || typeof window === 'undefined') return;
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data as
        | { type?: unknown; postId?: unknown; height?: unknown }
        | null
        | undefined;
      if (
        data?.type !== 'atd:embed:resize' ||
        data.postId !== post.id ||
        typeof data.height !== 'number' ||
        !Number.isFinite(data.height)
      ) {
        return;
      }
      const nextHeight = Math.max(160, Math.min(640, Math.ceil(data.height)));
      setPreviewHeight(nextHeight);
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [open, post.id]);

  const handleCopyEmbedCode = async () => {
    if (copying) return;
    setCopying(true);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(embedCode).catch(() => {});
      }
      const res = await api.sharePost(post.id, 'embed');
      onShareSuccess?.(post.id, res.sharesCount, 'embed');
      setCopied(true);
      onToast?.('已复制嵌入代码', 'success');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onToast?.('复制嵌入代码失败，请稍后重试', 'error');
    } finally {
      setCopying(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-w-xl"
        mobileLayout="drawer"
        onClick={(e) => e.stopPropagation()}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Code2 className="h-5 w-5 text-accent-text" />
            <span>嵌入动态</span>
          </DialogTitle>
          <DialogDescription>
            将此公开动态以只读卡片形式嵌入博客、文档或第三方网页。
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-ink-secondary">
              卡片主题
            </span>
            <fieldset
              aria-label="嵌入卡片主题"
              className="inline-flex rounded-full border border-line-strong bg-surface-muted p-0.5"
            >
              {THEME_OPTIONS.map((option) => {
                const Icon = option.icon;
                const active = theme === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setTheme(option.value)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors',
                      active
                        ? 'bg-surface text-ink-primary shadow-sm'
                        : 'text-ink-muted hover:text-ink-primary',
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{option.label}</span>
                  </button>
                );
              })}
            </fieldset>
          </div>

          <div className="max-h-[340px] overflow-y-auto rounded-2xl border border-line-subtle bg-surface-muted/60 p-3">
            <iframe
              key={`${post.id}-${theme}`}
              src={previewSrc}
              title={`${post.author.nickname} 的动态嵌入预览`}
              className="w-full rounded-2xl border-0 bg-transparent transition-[height] duration-150"
              style={{ height: `${previewHeight}px` }}
            />
          </div>

          <div className="space-y-2">
            <label
              htmlFor={`embed-code-${post.id}`}
              className="block text-xs font-semibold text-ink-secondary"
            >
              HTML 嵌入代码
            </label>
            <textarea
              id={`embed-code-${post.id}`}
              readOnly
              rows={3}
              value={embedCode}
              onFocus={(e) => e.currentTarget.select()}
              className="w-full resize-none rounded-xl border border-line-strong bg-surface-muted px-3 py-2 font-mono text-xs text-ink-primary focus:border-accent focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="rounded-full border border-line-strong px-4 py-2 text-xs font-semibold text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink-primary"
            >
              关闭
            </button>
            <button
              type="button"
              disabled={copying}
              onClick={handleCopyEmbedCode}
              className="inline-flex items-center gap-1.5 rounded-full bg-accent px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  <span>已复制嵌入代码</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>复制嵌入代码</span>
                </>
              )}
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
