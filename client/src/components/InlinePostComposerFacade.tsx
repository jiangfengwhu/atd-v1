import { Image as ImageIcon } from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import type { UserProfile } from '@/lib/api';
import type { ComposerInitialHandoff } from '@/lib/inlineComposerDraftCheck';
import { cn } from '@/lib/utils';

const DEFAULT_PLACEHOLDER =
  '有什么技术灵感或开发日常？#话题 自动打标，点击选择、拖拽或粘贴图片，粘贴外链自动识别...';

const MAX_POST_IMAGES = 4;

interface InlinePostComposerFacadeProps {
  currentUser: UserProfile;
  placeholder?: string;
  onPreload: () => void;
  onActivate: (handoff?: ComposerInitialHandoff) => void;
}

function extractTransferFiles(dataTransfer: DataTransfer | null): File[] {
  if (!dataTransfer) return [];
  const files: File[] = [];
  if (dataTransfer.files && dataTransfer.files.length > 0) {
    for (let i = 0; i < dataTransfer.files.length; i += 1) {
      const file = dataTransfer.files.item(i);
      if (file) files.push(file);
    }
    return files;
  }
  if (dataTransfer.items && dataTransfer.items.length > 0) {
    for (let i = 0; i < dataTransfer.items.length; i += 1) {
      const item = dataTransfer.items[i];
      if (item && item.kind === 'file') {
        const file = item.getAsFile();
        if (file) files.push(file);
      }
    }
  }
  return files;
}

export function InlinePostComposerFacade({
  currentUser,
  placeholder = DEFAULT_PLACEHOLDER,
  onPreload,
  onActivate,
}: InlinePostComposerFacadeProps) {
  const [isDragging, setIsDragging] = React.useState(false);
  const dragDepthRef = React.useRef(0);

  const handleDragEnter = (e: React.DragEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    onPreload();
    dragDepthRef.current += 1;
    setIsDragging(true);
  };

  const handleDragOver = (e: React.DragEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'copy';
    }
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (
      dragDepthRef.current === 0 ||
      !e.currentTarget.contains(e.relatedTarget as Node)
    ) {
      dragDepthRef.current = 0;
      setIsDragging(false);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = 0;
    setIsDragging(false);

    const files = extractTransferFiles(e.dataTransfer);
    onActivate(files.length > 0 ? { files, fileSource: 'drop' } : undefined);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLElement>) => {
    const dt = e.clipboardData;
    if (!dt) return;
    const files = extractTransferFiles(dt);
    const text = dt.getData('text/plain');
    if (files.length === 0 && !text) return;
    e.preventDefault();
    e.stopPropagation();
    onActivate({
      ...(files.length > 0 ? { files, fileSource: 'paste' as const } : {}),
      ...(text ? { text } : {}),
    });
  };

  return (
    <section
      aria-label="发布新动态"
      data-testid="inline-post-composer-facade"
      onPointerEnter={onPreload}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onPaste={handlePaste}
      className={cn(
        'relative rounded-2xl border border-line-subtle bg-surface p-3.5 shadow-card transition-colors sm:p-4',
        isDragging && 'border-accent bg-accent-soft ring-2 ring-accent/20',
      )}
    >
      {isDragging && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-2xl border-2 border-dashed border-accent bg-accent-soft/90 backdrop-blur-[1px]">
          <span className="rounded-full bg-accent px-3.5 py-1.5 text-xs font-semibold text-accent-foreground shadow-sm">
            松开即可添加配图（最多 {MAX_POST_IMAGES} 张）
          </span>
        </div>
      )}

      <div className="flex gap-3">
        <AvatarBadge
          nickname={currentUser.nickname}
          seed={currentUser.avatarSeed}
          avatarUrl={currentUser.avatarUrl}
          size="md"
          className="mt-0.5 shrink-0"
        />

        <div className="min-w-0 flex-1 space-y-2.5">
          <button
            type="button"
            data-testid="inline-post-composer-trigger"
            aria-label="展开动态输入框"
            onFocus={onPreload}
            onClick={() => onActivate()}
            className="flex min-h-[84px] w-full cursor-text items-start rounded-xl border border-line-subtle bg-surface-subtle/50 px-3 py-2 text-left text-sm leading-relaxed text-ink-muted transition-colors hover:border-line-strong hover:bg-surface-subtle/80 focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
          >
            {placeholder}
          </button>

          <div className="space-y-2 pt-0.5">
            <p className="text-[11px] leading-relaxed text-ink-muted">
              支持 @提及 · 图片（最多 {MAX_POST_IMAGES} 张）或投票（2–4
              项，二者互斥）· 粘贴外链自动识别 · #话题
            </p>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  tabIndex={-1}
                  aria-hidden="true"
                  onClick={() => onActivate()}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line-subtle bg-surface px-3 py-1.5 text-xs font-medium text-ink-primary transition hover:bg-surface-subtle"
                >
                  <ImageIcon className="h-3.5 w-3.5 text-ink-secondary" />
                  <span>添加图片</span>
                </button>
              </div>

              <div className="ml-auto flex shrink-0 items-center gap-2">
                <span className="text-[11px] text-ink-muted tabular-nums">
                  0/5000
                </span>
                <button
                  type="button"
                  tabIndex={-1}
                  aria-hidden="true"
                  onClick={() => onActivate()}
                  className="inline-flex h-8 items-center justify-center rounded-full bg-accent/50 px-4 text-xs font-semibold text-accent-foreground opacity-60 transition hover:opacity-80"
                >
                  发布
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
