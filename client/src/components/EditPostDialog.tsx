import {
  Hash,
  ImagePlus,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import * as React from 'react';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input, Textarea } from '@/components/ui/input';
import { ApiError, api, type PostItem } from '@/lib/api';
import { extractHashtagsFromContent } from '@/lib/hashtags';

export interface EditPostDialogProps {
  open: boolean;
  post: PostItem | null;
  onOpenChange: (open: boolean) => void;
  onSaved: (updated: PostItem) => void;
}

export function EditPostDialog({
  open,
  post,
  onOpenChange,
  onSaved,
}: EditPostDialogProps) {
  const [content, setContent] = React.useState('');
  const [imageUrl, setImageUrl] = React.useState('');
  const [extraTags, setExtraTags] = React.useState<string[]>([]);
  const [tagInput, setTagInput] = React.useState('');
  const [uploading, setUploading] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    if (!open || !post) return;
    setContent(post.content);
    setImageUrl(post.imageUrl ?? '');
    const inlineSet = new Set(extractHashtagsFromContent(post.content));
    setExtraTags((post.tags ?? []).filter((t) => !inlineSet.has(t)));
    setTagInput('');
    setError(null);
  }, [open, post]);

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

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploading(true);
    setError(null);
    try {
      const uploaded = await api.uploadImage(file);
      setImageUrl(uploaded.url);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : '图片上传失败，请稍后重试',
      );
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!post || saving || uploading) return;

    const trimmed = content.trim();
    if (trimmed.length < 1 || trimmed.length > 5000) {
      setError('正文长度需在 1 到 5000 个字符之间');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const res = await api.updatePost(post.id, {
        content: trimmed,
        imageUrl: imageUrl.trim(),
        tags: extraTags,
      });
      onSaved(res.post);
      onOpenChange(false);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : '保存修改失败，请稍后重试',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && (saving || uploading)) return;
    onOpenChange(nextOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        data-testid="edit-post-dialog"
        hideClose={saving || uploading}
        className="max-w-xl p-6 max-h-[90vh] overflow-y-auto"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <DialogHeader className="space-y-1 pr-6">
            <DialogTitle className="flex items-center gap-2">
              <Pencil className="h-4 w-4 text-accent-text" />
              编辑动态
            </DialogTitle>
            <DialogDescription>
              修改后将保留原有评论、点赞与收藏，并公开记录编辑历史。
            </DialogDescription>
          </DialogHeader>

          {error && (
            <Banner variant="danger" role="alert">
              {error}
            </Banner>
          )}

          {/* Content textarea */}
          <div className="space-y-1.5">
            <label
              htmlFor="edit-post-content-input"
              className="block text-xs font-semibold text-ink-secondary"
            >
              正文内容
            </label>
            <Textarea
              id="edit-post-content-input"
              data-testid="edit-post-content"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              rows={6}
              maxLength={5000}
              placeholder="输入动态正文，支持 #话题 和 @提及..."
              className="resize-y text-sm leading-relaxed"
              disabled={saving}
            />
            <div className="flex items-center justify-between text-[11px] text-ink-muted">
              <span>正文中的 #话题 将自动同步</span>
              <span className="tabular-nums">
                {content.trim().length} / 5000
              </span>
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
                onClick={handleAddTag}
                disabled={
                  saving || !tagInput.trim() || combinedTags.length >= 8
                }
                className="h-9 shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                添加
              </Button>
            </div>
          </div>

          {/* Image editor */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-ink-secondary">
                配图（可选）
              </span>
              <div className="flex items-center gap-1.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="hidden"
                  onChange={handleFileChange}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={saving || uploading}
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
                {imageUrl && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={saving || uploading}
                    onClick={() => setImageUrl('')}
                    className="h-7 px-2 text-xs text-danger-fg hover:bg-danger-bg hover:text-danger-fg"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    移除
                  </Button>
                )}
              </div>
            </div>

            <Input
              data-testid="edit-post-image-input"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="输入图片链接（/api/uploads/... 或 https://...），留空则无配图"
              className="h-9 text-xs"
              disabled={saving || uploading}
            />

            {imageUrl.trim() && (
              <div className="overflow-hidden rounded-xl border border-line-subtle bg-surface-muted">
                <img
                  src={imageUrl.trim()}
                  alt="编辑配图预览"
                  className="max-h-56 w-full object-contain"
                />
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={saving || uploading}
              onClick={() => handleOpenChange(false)}
            >
              取消
            </Button>
            <Button
              type="submit"
              size="sm"
              data-testid="edit-post-submit"
              disabled={saving || uploading || !content.trim()}
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              保存修改
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
