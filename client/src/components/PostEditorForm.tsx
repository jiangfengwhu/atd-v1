import {
  AlertTriangle,
  AtSign,
  BarChart3,
  Globe,
  Hash,
  ImagePlus,
  Link2,
  Loader2,
  Lock,
  Plus,
  Quote,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import * as React from 'react';
import { MediaUploadStatusOverlay } from '@/components/MediaUploadStatusOverlay';
import { MentionTextarea } from '@/components/MentionTextarea';
import { PostImageAltEditor } from '@/components/PostImageAltEditor';
import { PostImageNoticeBanner } from '@/components/PostImageNoticeBanner';
import { PostImageQueueGrid } from '@/components/PostImageQueueGrid';
import { normalizePostImages } from '@/components/PostImagesGrid';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useMediaUploadQueue } from '@/hooks/useMediaUploadQueue';
import {
  ApiError,
  api,
  type PostImageItem,
  type PostItem,
  type QuotePolicy,
  type ReplyPolicy,
} from '@/lib/api';
import { extractHashtagsFromContent } from '@/lib/hashtags';
import {
  type InitialMediaImage,
  isSupportedImageFile,
  MAX_POST_IMAGES,
  MAX_UPLOAD_CONCURRENCY,
} from '@/lib/mediaUploadQueue';
import { QUOTE_POLICY_OPTIONS } from '@/lib/quotePolicy';
import { REPLY_POLICY_OPTIONS } from '@/lib/replyPolicy';
import { cn } from '@/lib/utils';

const UPLOAD_PATH_REGEX = /^\/api\/uploads\/[a-zA-Z0-9_-]{6,80}$/;
const STATIC_AVATAR_PATH_REGEX =
  /^\/avatars\/[a-zA-Z0-9_-]{1,80}\.(?:svg|png|webp|jpg|jpeg)$/;

function isValidClientImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 1024) return false;
  if (UPLOAD_PATH_REGEX.test(trimmed)) return true;
  if (STATIC_AVATAR_PATH_REGEX.test(trimmed)) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function toInitialMediaImages(post: PostItem): InitialMediaImage[] {
  return normalizePostImages(post).map((img) => ({
    url: img.url,
    alt: img.alt,
  }));
}

export interface PostEditorFormProps {
  post: PostItem;
  onSaved: (updated: PostItem) => void;
  onCancel: () => void;
  onBusyChange?: (busy: boolean) => void;
  headerSlot?: React.ReactNode;
  className?: string;
  formTestId?: string;
  contentTestId?: string;
  submitTestId?: string;
  autoFocus?: boolean;
}

export function PostEditorForm({
  post,
  onSaved,
  onCancel,
  onBusyChange,
  headerSlot,
  className,
  formTestId = 'post-editor-form',
  contentTestId = 'edit-post-content',
  submitTestId = 'edit-post-submit',
  autoFocus = false,
}: PostEditorFormProps) {
  const contentInputId = React.useId();
  const cwInputId = React.useId();
  const hasPoll = Boolean(post.poll);
  const [content, setContent] = React.useState(post.content);
  const [contentWarning, setContentWarning] = React.useState(
    post.contentWarning ?? '',
  );
  const [isSensitive, setIsSensitive] = React.useState(
    Boolean(post.isSensitive),
  );
  const [replyPolicy, setReplyPolicy] = React.useState<ReplyPolicy>(
    post.replyPolicy ?? 'everyone',
  );
  const [quotePolicy, setQuotePolicy] = React.useState<QuotePolicy>(
    post.quotePolicy ?? 'everyone',
  );
  const mediaQueue = useMediaUploadQueue({
    initialImages: toInitialMediaImages(post),
    maxImages: MAX_POST_IMAGES,
    maxConcurrency: MAX_UPLOAD_CONCURRENCY,
  });
  const images = mediaQueue.items;
  const uploading = mediaQueue.hasUploading;
  const hasFailedImages = mediaQueue.hasFailed;
  const { reset: resetMediaQueue } = mediaQueue;
  const [imageUrlInput, setImageUrlInput] = React.useState('');
  const [editingAltId, setEditingAltId] = React.useState<string | null>(null);
  const [extraTags, setExtraTags] = React.useState<string[]>(() => {
    const inlineSet = new Set(extractHashtagsFromContent(post.content));
    return (post.tags ?? []).filter((t) => !inlineSet.has(t));
  });
  const [tagInput, setTagInput] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [imageNotice, setImageNotice] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const isFirstPostSyncRef = React.useRef(true);

  React.useEffect(() => {
    if (isFirstPostSyncRef.current) {
      isFirstPostSyncRef.current = false;
      return;
    }
    setContent(post.content);
    setContentWarning(post.contentWarning ?? '');
    setIsSensitive(Boolean(post.isSensitive));
    setReplyPolicy(post.replyPolicy ?? 'everyone');
    setQuotePolicy(post.quotePolicy ?? 'everyone');
    resetMediaQueue(toInitialMediaImages(post));
    setImageUrlInput('');
    setEditingAltId(null);
    const inlineSet = new Set(extractHashtagsFromContent(post.content));
    setExtraTags((post.tags ?? []).filter((t) => !inlineSet.has(t)));
    setTagInput('');
    setImageNotice(null);
    setError(null);
  }, [post, resetMediaQueue]);

  const busy = saving || uploading;
  React.useEffect(() => {
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);

  React.useEffect(() => {
    return () => {
      onBusyChange?.(false);
    };
  }, [onBusyChange]);

  const inlineTags = React.useMemo(
    () => extractHashtagsFromContent(content),
    [content],
  );

  const combinedTags = React.useMemo(() => {
    const out: string[] = [];
    const seen = new Set<string>();
    for (const t of [...inlineTags, ...extraTags]) {
      const clean = t.trim().replace(/^#+/, '');
      if (!clean || seen.has(clean)) continue;
      seen.add(clean);
      out.push(clean);
    }
    return out.slice(0, 8);
  }, [inlineTags, extraTags]);

  const editingAltIndex = React.useMemo(
    () =>
      editingAltId ? images.findIndex((item) => item.id === editingAltId) : -1,
    [editingAltId, images],
  );
  const editingAltItem = editingAltIndex >= 0 ? images[editingAltIndex] : null;

  const handleAddTag = () => {
    const clean = tagInput.trim().replace(/^#+/, '').slice(0, 24);
    if (!clean) return;
    if (combinedTags.includes(clean)) {
      setTagInput('');
      return;
    }
    if (combinedTags.length >= 8) {
      setError('最多可添加 8 个话题标签');
      return;
    }
    setExtraTags((prev) => [...prev, clean]);
    setTagInput('');
    setError(null);
  };

  const handleRemoveExtraTag = (tag: string) => {
    setExtraTags((prev) => prev.filter((t) => t !== tag));
  };

  const handleAddImageUrl = () => {
    if (hasPoll) {
      setError('包含投票的动态不能同时添加配图');
      return;
    }
    const trimmed = imageUrlInput.trim();
    if (!trimmed) return;
    if (images.length >= MAX_POST_IMAGES) {
      setImageNotice(`单条动态最多支持 ${MAX_POST_IMAGES} 张配图`);
      return;
    }
    if (!isValidClientImageUrl(trimmed)) {
      setError('图片链接仅支持站内上传路径或 http/https 地址');
      return;
    }
    mediaQueue.addExternalUrl(trimmed, '');
    setImageUrlInput('');
    setImageNotice(null);
    setError(null);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (hasPoll) {
      setError('包含投票的动态不能同时添加配图');
      return;
    }
    if (selectedFiles.length === 0) return;

    const remainingSlots = MAX_POST_IMAGES - images.length;
    if (remainingSlots <= 0) {
      setImageNotice(`单条动态最多支持 ${MAX_POST_IMAGES} 张配图`);
      return;
    }

    const supportedFiles = selectedFiles.filter(isSupportedImageFile);
    if (supportedFiles.length === 0) {
      setError('仅支持 PNG、JPEG、WebP、GIF 格式图片');
      return;
    }

    if (supportedFiles.length > remainingSlots) {
      setImageNotice(
        `单条动态最多支持 ${MAX_POST_IMAGES} 张配图，已自动选取前 ${remainingSlots} 张`,
      );
    } else if (supportedFiles.length < selectedFiles.length) {
      setImageNotice('已忽略非图片文件，仅支持 PNG、JPEG、WebP、GIF 格式');
    } else {
      setImageNotice(null);
    }

    setError(null);
    const result = mediaQueue.enqueueFiles(supportedFiles);
    if (result.rejectedOversizedCount > 0) {
      setError('原始图片过大，请选择 10MB 以内的图片');
    }
  };

  const removeImageById = (id: string) => {
    mediaQueue.removeItem(id);
    setEditingAltId((prev) => (prev === id ? null : prev));
    setImageNotice(null);
  };

  const moveImage = (id: string, delta: -1 | 1) => {
    mediaQueue.moveItem(id, delta);
  };

  const updateImageAlt = (id: string, nextAlt: string) => {
    mediaQueue.updateItemAlt(id, nextAlt);
  };

  const submitForm = async () => {
    if (saving) return;
    if (uploading) {
      setError('图片仍在上传中，请稍候完成后再保存');
      return;
    }
    if (hasFailedImages) {
      setError('存在上传失败的图片，请先重试或移除失败图片后再保存');
      return;
    }

    const trimmed = content.trim();
    if (trimmed.length < 1 || trimmed.length > 5000) {
      setError('正文长度需在 1 到 5000 个字符之间');
      return;
    }

    const pendingUrl = imageUrlInput.trim();
    let finalImages: PostImageItem[] = hasPoll
      ? []
      : images
          .filter(
            (item) => item.status === 'uploaded' && Boolean(item.uploadedUrl),
          )
          .map((item) => ({
            url: (item.uploadedUrl ?? '').trim(),
            alt: item.alt.trim(),
          }));

    if (hasPoll) {
      if (pendingUrl || images.length > 0) {
        setError('包含投票的动态不能同时添加配图');
        return;
      }
    } else if (pendingUrl) {
      if (finalImages.length >= MAX_POST_IMAGES) {
        setError(`单条动态最多支持 ${MAX_POST_IMAGES} 张配图`);
        return;
      }
      if (!isValidClientImageUrl(pendingUrl)) {
        setError('图片链接仅支持站内上传路径或 http/https 地址');
        return;
      }
      finalImages = [...finalImages, { url: pendingUrl, alt: '' }];
    }

    const trimmedCw = contentWarning.trim();
    if (trimmedCw.length > 100) {
      setError('内容警告长度不能超过 100 个字符');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const res = await api.updatePost(post.id, {
        content: trimmed,
        images: finalImages,
        imageUrl: finalImages[0]?.url ?? '',
        tags: extraTags,
        contentWarning: trimmedCw,
        isSensitive: hasPoll ? false : isSensitive,
        replyPolicy,
        quotePolicy,
      });
      onSaved(res.post);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : '保存修改失败，请稍后重试',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submitForm();
  };

  return (
    <form
      onSubmit={handleSubmit}
      data-testid={formTestId}
      className={cn('space-y-4', className)}
    >
      {headerSlot}

      {error && (
        <Banner variant="danger" role="alert">
          {error}
        </Banner>
      )}

      {/* Content textarea with @mention autocomplete */}
      <div className="space-y-1.5">
        <label
          htmlFor={contentInputId}
          className="block text-xs font-semibold text-ink-secondary"
        >
          正文内容
        </label>
        <MentionTextarea
          id={contentInputId}
          testId={contentTestId}
          value={content}
          onChange={setContent}
          onSubmitShortcut={() => {
            if (!saving && !uploading && !hasFailedImages && content.trim()) {
              void submitForm();
            }
          }}
          rows={6}
          minHeight={132}
          maxHeight={320}
          maxLength={5000}
          autoFocus={autoFocus}
          disabled={saving}
          placeholder="输入动态正文，支持 #话题 和 @提及..."
          textareaClassName="rounded-xl border border-line-strong bg-surface p-3.5 text-sm leading-relaxed text-ink-primary placeholder:text-ink-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent-soft transition-colors"
        />
        <div className="flex items-center justify-between text-[11px] text-ink-muted">
          <span>支持 #话题 自动同步与 @提及 补全</span>
          <span className="tabular-nums">{content.trim().length} / 5000</span>
        </div>
      </div>

      {/* Tags editor */}
      <div className="space-y-2">
        <span className="block text-xs font-semibold text-ink-secondary">
          话题标签（最多 8 个）
        </span>
        {combinedTags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {combinedTags.map((tag) => {
              const isInline = inlineTags.includes(tag);
              return (
                <span
                  key={tag}
                  data-testid={`edit-tag-chip-${tag}`}
                  className="inline-flex items-center gap-1 rounded-full border border-line-subtle bg-surface-subtle px-2.5 py-0.5 text-xs font-medium text-accent-text"
                >
                  <Hash className="h-3 w-3" />
                  <span>{tag}</span>
                  {!isInline && (
                    <button
                      type="button"
                      onClick={() => handleRemoveExtraTag(tag)}
                      aria-label={`移除标签 ${tag}`}
                      className="ml-0.5 rounded-full p-0.5 text-ink-muted hover:bg-surface-muted hover:text-ink-primary"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </span>
              );
            })}
          </div>
        )}
        <div className="flex gap-2">
          <Input
            data-testid="edit-post-tag-input"
            value={tagInput}
            onChange={(e) => setTagInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddTag();
              }
            }}
            placeholder="补充话题标签，回车添加"
            maxLength={24}
            className="h-9 text-xs"
            disabled={saving || combinedTags.length >= 8}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-testid="edit-post-tag-add"
            onClick={handleAddTag}
            disabled={saving || !tagInput.trim() || combinedTags.length >= 8}
            className="h-9 shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            添加
          </Button>
        </div>
      </div>

      {/* Multi-image editor or Poll mutual-exclusion guard */}
      {hasPoll ? (
        <div
          data-testid="edit-poll-image-guard"
          className="flex items-start gap-2.5 rounded-xl border border-line-subtle bg-surface-subtle/70 px-3.5 py-2.5 text-xs text-ink-secondary"
        >
          <BarChart3 className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
          <div className="space-y-0.5">
            <p className="font-semibold text-ink-primary">
              当前动态包含投票，暂不支持添加配图
            </p>
            <p className="text-[11px] leading-relaxed text-ink-muted">
              投票与配图互斥，已隐藏图片上传与外链入口；你仍可修改正文、话题标签、内容警告或评论权限。
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-ink-secondary">
              配图（{images.length}/{MAX_POST_IMAGES}，可选）
            </span>
            <div className="flex items-center gap-1.5">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                multiple
                className="hidden"
                onChange={handleFileChange}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                data-testid="edit-image-upload-btn"
                disabled={saving || images.length >= MAX_POST_IMAGES}
                onClick={() => fileInputRef.current?.click()}
                className="h-7 px-2.5 text-xs"
              >
                {uploading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ImagePlus className="h-3.5 w-3.5" />
                )}
                上传图片
              </Button>
            </div>
          </div>

          <div className="flex gap-2">
            <Input
              data-testid="edit-post-image-input"
              value={imageUrlInput}
              onChange={(e) => setImageUrlInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddImageUrl();
                }
              }}
              placeholder={
                images.length >= MAX_POST_IMAGES
                  ? `已达到 ${MAX_POST_IMAGES} 张配图上限`
                  : '输入图片链接（/api/uploads/... 或 https://...）添加配图'
              }
              className="h-9 text-xs"
              disabled={saving || uploading || images.length >= MAX_POST_IMAGES}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-testid="edit-post-image-add-btn"
              onClick={handleAddImageUrl}
              disabled={
                saving ||
                uploading ||
                !imageUrlInput.trim() ||
                images.length >= MAX_POST_IMAGES
              }
              className="h-9 shrink-0"
            >
              <Link2 className="h-3.5 w-3.5" />
              添加链接
            </Button>
          </div>

          {imageNotice && (
            <PostImageNoticeBanner
              notice={imageNotice}
              onDismiss={() => setImageNotice(null)}
            />
          )}

          {images.length > 0 && (
            <div className="space-y-2">
              <PostImageQueueGrid
                items={images}
                getImageSrc={(item) => item.previewUrl}
                getImageAlt={(item, idx) =>
                  item.alt.trim() || `配图 ${idx + 1} 预览`
                }
                editingAltId={editingAltId}
                testIdPrefix="edit"
                disabled={saving}
                removeDisabled={saving}
                itemClassName="bg-surface-muted"
                singleImageClassName="max-h-56 object-contain"
                getRemoveAriaLabel={(idx) => `移除第 ${idx + 1} 张配图`}
                getItemUploadStatus={(item) => item.status}
                isItemFailed={(item) =>
                  item.status === 'error' || item.status === 'aborted'
                }
                isItemUploading={(item) =>
                  item.status === 'queued' ||
                  item.status === 'compressing' ||
                  item.status === 'uploading'
                }
                renderTopLeft={(item) =>
                  item.autoCompressedSize && item.status === 'uploaded' ? (
                    <span
                      data-testid="image-compression-badge"
                      className="absolute left-2 top-2 rounded-full bg-black/75 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur"
                    >
                      已自动压缩至 {item.autoCompressedSize}
                    </span>
                  ) : null
                }
                renderOverlay={(item, idx) => (
                  <MediaUploadStatusOverlay
                    item={item}
                    index={idx}
                    testIdPrefix="edit-image"
                    onCancel={removeImageById}
                    onRetry={mediaQueue.retryItem}
                  />
                )}
                onRemove={removeImageById}
                onToggleAlt={(id) =>
                  setEditingAltId((prev) => (prev === id ? null : id))
                }
                onMove={moveImage}
              />

              {editingAltItem && (
                <PostImageAltEditor
                  inputId={`edit-alt-input-${editingAltItem.id}`}
                  label={`图 ${editingAltIndex + 1} / ${images.length} 的 Alt 描述`}
                  value={editingAltItem.alt}
                  onChange={(nextAlt) =>
                    updateImageAlt(editingAltItem.id, nextAlt)
                  }
                  onDone={() => setEditingAltId(null)}
                  disabled={saving}
                  editorTestId="edit-image-alt-editor"
                  charCountTestId="edit-image-alt-char-count"
                  textareaTestId="edit-image-alt-textarea"
                  clearButtonTestId="edit-image-alt-clear-btn"
                  doneButtonTestId="edit-image-alt-done-btn"
                />
              )}
            </div>
          )}
        </div>
      )}

      {/* Reply & Quote policy selectors */}
      <div className="space-y-2.5 rounded-xl border border-line-subtle bg-surface-subtle/60 px-3 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <span className="block text-xs font-semibold text-ink-secondary">
              评论权限
            </span>
            <span className="block text-[11px] text-ink-muted">
              仅调整评论或引用权限不会生成内容编辑历史
            </span>
          </div>
          <label className="relative inline-flex shrink-0 items-center rounded-full border border-line-subtle bg-surface pl-2.5 pr-2 py-1.5 text-xs font-medium text-ink-primary transition hover:bg-surface-subtle focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/20">
            {replyPolicy === 'everyone' ? (
              <Globe className="mr-1.5 h-3.5 w-3.5 shrink-0 text-ink-secondary" />
            ) : replyPolicy === 'following' ? (
              <UserCheck className="mr-1.5 h-3.5 w-3.5 shrink-0 text-accent" />
            ) : replyPolicy === 'mentioned' ? (
              <AtSign className="mr-1.5 h-3.5 w-3.5 shrink-0 text-accent" />
            ) : (
              <Lock className="mr-1.5 h-3.5 w-3.5 shrink-0 text-warning-fg" />
            )}
            <select
              aria-label="评论权限"
              data-testid="edit-reply-policy-select"
              value={replyPolicy}
              onChange={(e) => setReplyPolicy(e.target.value as ReplyPolicy)}
              disabled={saving}
              className="cursor-pointer bg-transparent pr-1 text-xs font-medium text-ink-primary focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
            >
              {REPLY_POLICY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle/60 pt-2.5">
          <div className="space-y-0.5">
            <span className="block text-xs font-semibold text-ink-secondary">
              引用权限
            </span>
            <span className="block text-[11px] text-ink-muted">
              控制谁可以引用转发这条动态（作者本人始终可引用）
            </span>
          </div>
          <label
            className={cn(
              'relative inline-flex shrink-0 items-center rounded-full border bg-surface pl-2.5 pr-2 py-1.5 text-xs font-medium text-ink-primary transition hover:bg-surface-subtle focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/20',
              quotePolicy === 'followers'
                ? 'border-accent/40 bg-accent-soft/50 text-accent-text'
                : quotePolicy === 'nobody'
                  ? 'border-warning-border bg-warning-bg/60 text-warning-fg'
                  : 'border-line-subtle',
            )}
          >
            {quotePolicy === 'everyone' ? (
              <Quote className="mr-1.5 h-3.5 w-3.5 shrink-0 text-ink-secondary" />
            ) : quotePolicy === 'followers' ? (
              <Users className="mr-1.5 h-3.5 w-3.5 shrink-0 text-accent" />
            ) : (
              <Lock className="mr-1.5 h-3.5 w-3.5 shrink-0 text-warning-fg" />
            )}
            <select
              aria-label="引用权限"
              data-testid="edit-quote-policy-select"
              value={quotePolicy}
              onChange={(e) => setQuotePolicy(e.target.value as QuotePolicy)}
              disabled={saving}
              className="cursor-pointer bg-transparent pr-1 text-xs font-medium text-ink-primary focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
            >
              {QUOTE_POLICY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {/* Optional Content Warning & Sensitive Media Controls */}
      <div className="space-y-2 rounded-xl border border-line-subtle bg-surface-subtle/60 p-3">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor={cwInputId}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary"
          >
            <AlertTriangle className="h-3.5 w-3.5 text-warning-fg" />
            <span>内容警告（可选，默认折叠正文）</span>
          </label>
          <span className="text-[11px] text-ink-muted tabular-nums">
            {contentWarning.length}/100
          </span>
        </div>
        <Input
          id={cwInputId}
          data-testid="edit-post-cw-input"
          type="text"
          maxLength={100}
          value={contentWarning}
          onChange={(e) => setContentWarning(e.target.value.slice(0, 100))}
          disabled={saving}
          placeholder="输入内容警告提示（清空即移除警告，最多 100 字）..."
          className="h-9 text-xs"
        />
        {!hasPoll &&
          (images.length > 0 ||
            imageUrlInput.trim().length > 0 ||
            isSensitive) && (
            <label className="inline-flex cursor-pointer items-center gap-2 pt-0.5 text-xs text-ink-secondary select-none">
              <input
                type="checkbox"
                data-testid="edit-post-sensitive-checkbox"
                checked={isSensitive}
                disabled={saving}
                onChange={(e) => setIsSensitive(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-line-strong text-accent focus:ring-accent"
              />
              <span>标记为敏感图片（默认模糊遮罩）</span>
            </label>
          )}
      </div>

      {(uploading || hasFailedImages) && (
        <div
          role={hasFailedImages ? 'alert' : 'status'}
          aria-live="polite"
          data-testid="edit-upload-status-hint"
          className={cn(
            'rounded-xl border px-3 py-2 text-xs font-medium',
            hasFailedImages
              ? 'border-danger-border bg-danger-bg text-danger-fg'
              : 'border-info-border bg-info-bg text-info-fg',
          )}
        >
          {hasFailedImages
            ? `有 ${mediaQueue.failedCount} 张图片上传失败或不符合要求，请点击图片上的「重试」或移除后再保存`
            : `正在上传图片（已完成 ${mediaQueue.uploadedCount}/${images.length}），上传完成后即可保存修改`}
        </div>
      )}

      <div className="flex items-center justify-end gap-2 pt-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          data-testid="edit-post-cancel"
          disabled={saving}
          onClick={onCancel}
        >
          取消
        </Button>
        <Button
          type="submit"
          size="sm"
          data-testid={submitTestId}
          disabled={saving || uploading || hasFailedImages || !content.trim()}
        >
          {(saving || uploading) && (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          )}
          {saving
            ? '保存中...'
            : uploading
              ? '图片上传中...'
              : hasFailedImages
                ? '请先处理失败图片'
                : '保存修改'}
        </Button>
      </div>
    </form>
  );
}
