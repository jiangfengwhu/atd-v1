import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  AtSign,
  BarChart3,
  Check,
  Globe,
  Hash,
  ImagePlus,
  Link2,
  Loader2,
  Lock,
  Plus,
  UserCheck,
  X,
} from 'lucide-react';
import * as React from 'react';
import { MentionTextarea } from '@/components/MentionTextarea';
import { normalizePostImages } from '@/components/PostImagesGrid';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import {
  ApiError,
  api,
  type PostImageItem,
  type PostItem,
  type ReplyPolicy,
} from '@/lib/api';
import { extractHashtagsFromContent } from '@/lib/hashtags';
import { compressImageFile, MAX_IMAGE_EXPORT_BYTES } from '@/lib/image-crop';
import { REPLY_POLICY_OPTIONS } from '@/lib/replyPolicy';
import { cn } from '@/lib/utils';

const MAX_POST_IMAGES = 4;
const MAX_IMAGE_ALT_LENGTH = 1000;
const UPLOAD_PATH_REGEX = /^\/api\/uploads\/[a-zA-Z0-9_-]{6,80}$/;
const STATIC_AVATAR_PATH_REGEX =
  /^\/avatars\/[a-zA-Z0-9_-]{1,80}\.(?:svg|png|webp|jpg|jpeg)$/;
const ALLOWED_IMAGE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
]);

interface EditorImageItem {
  id: string;
  url: string;
  alt: string;
}

function makeImageId(): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID();
  }
  return `edit_img_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function isSupportedImageFile(file: File): boolean {
  const mime = (file.type || '').trim().toLowerCase();
  if (mime) {
    return ALLOWED_IMAGE_TYPES.has(mime);
  }
  return /\.(png|jpe?g|webp|gif)$/i.test(file.name || '');
}

function isGifFile(file: File): boolean {
  const mime = (file.type || '').trim().toLowerCase();
  if (mime === 'image/gif') return true;
  return !mime && /\.gif$/i.test(file.name || '');
}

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

function toEditorImages(post: PostItem): EditorImageItem[] {
  return normalizePostImages(post).map((img) => ({
    id: makeImageId(),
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
  const [images, setImages] = React.useState<EditorImageItem[]>(() =>
    toEditorImages(post),
  );
  const [imageUrlInput, setImageUrlInput] = React.useState('');
  const [editingAltId, setEditingAltId] = React.useState<string | null>(null);
  const [extraTags, setExtraTags] = React.useState<string[]>(() => {
    const inlineSet = new Set(extractHashtagsFromContent(post.content));
    return (post.tags ?? []).filter((t) => !inlineSet.has(t));
  });
  const [tagInput, setTagInput] = React.useState('');
  const [uploading, setUploading] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [imageNotice, setImageNotice] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const imagesRef = React.useRef<EditorImageItem[]>(images);
  imagesRef.current = images;

  React.useEffect(() => {
    setContent(post.content);
    setContentWarning(post.contentWarning ?? '');
    setIsSensitive(Boolean(post.isSensitive));
    setReplyPolicy(post.replyPolicy ?? 'everyone');
    setImages(toEditorImages(post));
    setImageUrlInput('');
    setEditingAltId(null);
    const inlineSet = new Set(extractHashtagsFromContent(post.content));
    setExtraTags((post.tags ?? []).filter((t) => !inlineSet.has(t)));
    setTagInput('');
    setImageNotice(null);
    setError(null);
  }, [post]);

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
    setImages((prev) => [
      ...prev,
      { id: makeImageId(), url: trimmed, alt: '' },
    ]);
    setImageUrlInput('');
    setImageNotice(null);
    setError(null);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (hasPoll) {
      setError('包含投票的动态不能同时添加配图');
      return;
    }
    if (selectedFiles.length === 0) return;

    const remainingSlots = MAX_POST_IMAGES - imagesRef.current.length;
    if (remainingSlots <= 0) {
      setImageNotice(`单条动态最多支持 ${MAX_POST_IMAGES} 张配图`);
      return;
    }

    const supportedFiles = selectedFiles.filter(isSupportedImageFile);
    if (supportedFiles.length === 0) {
      setError('仅支持 PNG、JPEG、WebP、GIF 格式图片');
      return;
    }

    const filesToUpload = supportedFiles.slice(0, remainingSlots);
    if (supportedFiles.length > remainingSlots) {
      setImageNotice(
        `单条动态最多支持 ${MAX_POST_IMAGES} 张配图，已自动选取前 ${remainingSlots} 张`,
      );
    } else {
      setImageNotice(null);
    }

    setUploading(true);
    setError(null);
    try {
      const uploadedItems: EditorImageItem[] = [];
      for (const file of filesToUpload) {
        let uploadFile = file;
        if (file.size > MAX_IMAGE_EXPORT_BYTES) {
          if (isGifFile(file)) {
            throw new Error('GIF 动图超过 2MB 限制，请压缩后再上传');
          }
          const compressed = await compressImageFile(file);
          uploadFile = compressed.file;
        }
        const uploaded = await api.uploadImage(uploadFile);
        uploadedItems.push({
          id: makeImageId(),
          url: uploaded.url,
          alt: '',
        });
      }
      if (uploadedItems.length > 0) {
        setImages((prev) =>
          [...prev, ...uploadedItems].slice(0, MAX_POST_IMAGES),
        );
      }
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : '图片上传失败，请稍后重试',
      );
    } finally {
      setUploading(false);
    }
  };

  const removeImageById = (id: string) => {
    setImages((prev) => prev.filter((item) => item.id !== id));
    setEditingAltId((prev) => (prev === id ? null : prev));
    setImageNotice(null);
  };

  const moveImage = (id: string, delta: -1 | 1) => {
    setImages((prev) => {
      const idx = prev.findIndex((item) => item.id === id);
      const targetIdx = idx + delta;
      if (idx < 0 || targetIdx < 0 || targetIdx >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(targetIdx, 0, moved);
      return next;
    });
  };

  const updateImageAlt = (id: string, nextAlt: string) => {
    const clamped = nextAlt.slice(0, MAX_IMAGE_ALT_LENGTH);
    setImages((prev) =>
      prev.map((item) => (item.id === id ? { ...item, alt: clamped } : item)),
    );
  };

  const submitForm = async () => {
    if (saving || uploading) return;

    const trimmed = content.trim();
    if (trimmed.length < 1 || trimmed.length > 5000) {
      setError('正文长度需在 1 到 5000 个字符之间');
      return;
    }

    const pendingUrl = imageUrlInput.trim();
    let finalImages: PostImageItem[] = hasPoll
      ? []
      : images.map((item) => ({
          url: item.url.trim(),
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
            if (!saving && !uploading && content.trim()) {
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
                disabled={
                  saving || uploading || images.length >= MAX_POST_IMAGES
                }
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
            <div
              role="status"
              aria-live="polite"
              className="flex items-center justify-between gap-2 rounded-xl border border-warning-border bg-warning-bg px-3 py-2 text-xs font-medium text-warning-fg"
            >
              <span>{imageNotice}</span>
              <button
                type="button"
                aria-label="关闭提示"
                onClick={() => setImageNotice(null)}
                className="rounded-full p-0.5 transition hover:bg-black/10"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {images.length > 0 && (
            <div className="space-y-2">
              <div
                data-testid="edit-images-grid"
                className={cn(
                  'grid gap-2',
                  images.length === 1 ? 'grid-cols-1' : 'grid-cols-2',
                )}
              >
                {images.map((item, idx) => {
                  const hasAlt = item.alt.trim().length > 0;
                  const isEditingThisAlt = editingAltId === item.id;
                  return (
                    <div
                      key={item.id}
                      data-testid={`edit-image-item-${idx}`}
                      className={cn(
                        'relative overflow-hidden rounded-2xl border bg-surface-muted transition',
                        isEditingThisAlt
                          ? 'border-accent ring-2 ring-accent/25'
                          : 'border-line-subtle',
                      )}
                    >
                      <img
                        src={item.url}
                        alt={item.alt.trim() || `配图 ${idx + 1} 预览`}
                        className={cn(
                          'w-full',
                          images.length === 1
                            ? 'max-h-56 object-contain'
                            : 'h-36 object-cover sm:h-40',
                        )}
                      />

                      {/* Top-right remove button */}
                      <button
                        type="button"
                        data-testid={`edit-image-remove-btn-${idx}`}
                        onClick={() => removeImageById(item.id)}
                        disabled={saving || uploading}
                        aria-label={`移除第 ${idx + 1} 张配图`}
                        className="absolute right-2 top-2 rounded-full bg-black/75 p-1.5 text-white backdrop-blur transition hover:bg-black disabled:opacity-50"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>

                      {/* Bottom controls: ALT button + reorder arrows */}
                      <div className="absolute inset-x-2 bottom-2 flex items-center justify-between gap-1.5">
                        <button
                          type="button"
                          data-testid={`edit-image-alt-btn-${idx}`}
                          aria-label={`编辑第 ${idx + 1} 张图片的 Alt 描述`}
                          aria-expanded={isEditingThisAlt}
                          disabled={saving || uploading}
                          onClick={() =>
                            setEditingAltId((prev) =>
                              prev === item.id ? null : item.id,
                            )
                          }
                          className={cn(
                            'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold tracking-wide backdrop-blur transition',
                            hasAlt
                              ? 'bg-accent text-accent-foreground shadow-sm hover:opacity-95'
                              : 'bg-black/80 text-white hover:bg-black',
                          )}
                        >
                          <span>ALT</span>
                          {hasAlt && <Check className="h-3 w-3" />}
                        </button>

                        {images.length > 1 && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              data-testid={`edit-image-move-left-${idx}`}
                              aria-label={`将第 ${idx + 1} 张图片前移`}
                              disabled={idx === 0 || saving || uploading}
                              onClick={() => moveImage(item.id, -1)}
                              className="rounded-full bg-black/75 p-1 text-white backdrop-blur transition hover:bg-black disabled:pointer-events-none disabled:opacity-40"
                            >
                              <ArrowLeft className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              data-testid={`edit-image-move-right-${idx}`}
                              aria-label={`将第 ${idx + 1} 张图片后移`}
                              disabled={
                                idx === images.length - 1 || saving || uploading
                              }
                              onClick={() => moveImage(item.id, 1)}
                              className="rounded-full bg-black/75 p-1 text-white backdrop-blur transition hover:bg-black disabled:pointer-events-none disabled:opacity-40"
                            >
                              <ArrowRight className="h-3 w-3" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {editingAltItem && (
                <div
                  data-testid="edit-image-alt-editor"
                  className="space-y-2 rounded-xl border border-line-strong bg-surface-subtle p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor={`edit-alt-input-${editingAltItem.id}`}
                      className="text-xs font-semibold text-ink-primary"
                    >
                      图 {editingAltIndex + 1} / {images.length} 的 Alt 描述
                    </label>
                    <span
                      data-testid="edit-image-alt-char-count"
                      className="text-[11px] text-ink-muted tabular-nums"
                    >
                      {editingAltItem.alt.length}/{MAX_IMAGE_ALT_LENGTH}
                    </span>
                  </div>
                  <Textarea
                    id={`edit-alt-input-${editingAltItem.id}`}
                    data-testid="edit-image-alt-textarea"
                    value={editingAltItem.alt}
                    onChange={(e) =>
                      updateImageAlt(editingAltItem.id, e.target.value)
                    }
                    maxLength={MAX_IMAGE_ALT_LENGTH}
                    rows={2}
                    disabled={saving}
                    placeholder="为屏幕阅读器与图片加载失败场景描述这张图片的关键内容（选填，最多 1000 字）..."
                    className="resize-none border-line-subtle bg-surface text-xs leading-relaxed"
                  />
                  <div className="flex items-center justify-end gap-2">
                    {editingAltItem.alt.length > 0 && (
                      <button
                        type="button"
                        data-testid="edit-image-alt-clear-btn"
                        onClick={() => updateImageAlt(editingAltItem.id, '')}
                        className="rounded-full px-2.5 py-1 text-[11px] font-medium text-ink-secondary transition hover:bg-surface-muted hover:text-ink-primary"
                      >
                        清空
                      </button>
                    )}
                    <button
                      type="button"
                      data-testid="edit-image-alt-done-btn"
                      onClick={() => setEditingAltId(null)}
                      className="rounded-full bg-accent px-3 py-1 text-[11px] font-semibold text-accent-foreground transition hover:opacity-95"
                    >
                      完成
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Reply policy selector */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line-subtle bg-surface-subtle/60 px-3 py-2.5">
        <div className="space-y-0.5">
          <span className="block text-xs font-semibold text-ink-secondary">
            评论权限
          </span>
          <span className="block text-[11px] text-ink-muted">
            仅调整评论权限不会生成内容编辑历史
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

      <div className="flex items-center justify-end gap-2 pt-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          data-testid="edit-post-cancel"
          disabled={saving || uploading}
          onClick={onCancel}
        >
          取消
        </Button>
        <Button
          type="submit"
          size="sm"
          data-testid={submitTestId}
          disabled={saving || uploading || !content.trim()}
        >
          {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          保存修改
        </Button>
      </div>
    </form>
  );
}
