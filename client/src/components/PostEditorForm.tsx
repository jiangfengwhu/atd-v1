import {
  hasMediaSensitiveSelfLabel,
  isMediaSensitiveSelfLabel,
  POST_SELF_LABEL_DEFINITIONS,
  type PostSelfLabel,
} from '@shared/display-preferences';
import { extractHashtagsFromContent } from '@shared/hashtags';
import {
  isDefaultImageFocus,
  normalizeImageFocus,
  type PostImageFocus,
} from '@shared/image-focus';
import { type PostLanguageCode, SUPPORTED_LANGUAGES } from '@shared/languages';
import {
  BarChart3,
  Globe,
  Hash,
  ImagePlus,
  Link2,
  Loader2,
  Plus,
  X,
} from 'lucide-react';
import * as React from 'react';
import { ComposerLinkPreviewControl } from '@/components/ComposerLinkPreviewControl';
import { ComposerContentWarningPanel } from '@/components/ComposerSecondaryPanels';
import { LazyDialogBoundary } from '@/components/LazyBoundaries';
import { MentionTextarea } from '@/components/MentionTextarea';
import { PostImageNoticeBanner } from '@/components/PostImageNoticeBanner';
import { PostImageQueueSection } from '@/components/PostImageQueueSection';
import {
  PostPolicySelectPill,
  type ReplyRuleUserListOption,
} from '@/components/PostPolicySelectPill';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useMediaUploadQueue } from '@/hooks/useMediaUploadQueue';
import { useRequireAltTextPreference } from '@/lib/accessibilityPreferences';
import type {
  PostImageItem,
  PostItem,
  QuotePolicy,
  ReplyPolicy,
  ReplyRule,
  UserProfile,
} from '@/lib/api';
import { ApiError } from '@/lib/apiClient';
import { listUserLists, updatePost } from '@/lib/feedApi';
import {
  isSupportedImageFile,
  MAX_POST_IMAGES,
  MAX_UPLOAD_CONCURRENCY,
} from '@/lib/mediaUploadQueue';
import {
  createPostEditorSnapshot,
  isPostEditorDirty,
  normalizeEditorImages,
  normalizeEditorSelfLabels,
  type PostEditorSnapshot,
  resolvePostEditorSyncAction,
} from '@/lib/postEditorState';
import { legacyPolicyToReplyRules } from '@/lib/replyPolicy';
import { getPrimaryPreviewUrl } from '@/lib/urlParser';
import { cn } from '@/lib/utils';

const UPLOAD_PATH_REGEX =
  /^\/api\/uploads\/[a-zA-Z0-9_-]{6,80}(?:\.(?:png|jpg|jpeg|webp|gif))?$/;
const STATIC_AVATAR_PATH_REGEX =
  /^\/avatars\/[a-zA-Z0-9_-]{1,80}\.(?:svg|png|webp|jpg|jpeg)$/;
const MEDIA_SENSITIVE_SELF_LABELS: ReadonlyArray<PostSelfLabel> =
  POST_SELF_LABEL_DEFINITIONS.filter((item) => item.isMediaSensitive).map(
    (item) => item.key,
  );

const ImageFocalPointDialog = React.lazy(() =>
  import('@/components/ImageFocalPointDialog').then((m) => ({
    default: m.ImageFocalPointDialog,
  })),
);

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

export interface PostEditorFormProps {
  post: PostItem;
  currentUser?: UserProfile | null;
  onSaved: (updated: PostItem) => void;
  onCancel: () => void;
  onBusyChange?: (busy: boolean) => void;
  onDirtyChange?: (dirty: boolean) => void;
  headerSlot?: React.ReactNode;
  className?: string;
  formTestId?: string;
  contentTestId?: string;
  submitTestId?: string;
  autoFocus?: boolean;
}

export function PostEditorForm({
  post,
  currentUser = null,
  onSaved,
  onCancel,
  onBusyChange,
  onDirtyChange,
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
  const [snapshot, setSnapshot] = React.useState<PostEditorSnapshot>(() =>
    createPostEditorSnapshot(post),
  );
  const [content, setContent] = React.useState(snapshot.content);
  const [contentWarning, setContentWarning] = React.useState(
    snapshot.contentWarning,
  );
  const [selfLabels, setSelfLabels] = React.useState<PostSelfLabel[]>(
    snapshot.selfLabels,
  );
  const [isSensitive, setIsSensitive] = React.useState(snapshot.isSensitive);
  const [hideLinkPreview, setHideLinkPreview] = React.useState(
    snapshot.hideLinkPreview,
  );
  const [replyPolicy, setReplyPolicy] = React.useState<ReplyPolicy>(
    snapshot.replyPolicy,
  );
  const [replyRules, setReplyRules] = React.useState<ReplyRule[] | null>(
    snapshot.replyRules ?? null,
  );
  const [userLists, setUserLists] = React.useState<ReplyRuleUserListOption[]>(
    [],
  );
  const [userListsLoaded, setUserListsLoaded] = React.useState(false);
  const [userListsLoading, setUserListsLoading] = React.useState(false);
  const [userListsError, setUserListsError] = React.useState<string | null>(
    null,
  );
  const loadUserLists = React.useCallback(() => {
    if (userListsLoaded || userListsLoading) return;
    setUserListsLoading(true);
    setUserListsError(null);
    void listUserLists()
      .then((res) => {
        setUserLists(
          res.lists.map((l) => ({
            id: l.id,
            name: l.name,
            visibility: l.visibility,
            membersCount: l.membersCount,
          })),
        );
        setUserListsLoaded(true);
      })
      .catch((err) => {
        setUserListsError(
          err instanceof ApiError ? err.message : '加载列表失败',
        );
      })
      .finally(() => {
        setUserListsLoading(false);
      });
  }, [userListsLoaded, userListsLoading]);
  const [quotePolicy, setQuotePolicy] = React.useState<QuotePolicy>(
    snapshot.quotePolicy,
  );
  const [language, setLanguage] = React.useState<PostLanguageCode | ''>(
    snapshot.language,
  );
  const mediaQueue = useMediaUploadQueue({
    initialImages: snapshot.images,
    maxImages: MAX_POST_IMAGES,
    maxConcurrency: MAX_UPLOAD_CONCURRENCY,
  });
  const images = mediaQueue.items;
  const uploading = mediaQueue.hasUploading;
  const hasFailedImages = mediaQueue.hasFailed;
  const { reset: resetMediaQueue } = mediaQueue;
  const [imageUrlInput, setImageUrlInput] = React.useState('');
  const [editingAltId, setEditingAltId] = React.useState<string | null>(null);
  const [focusTargetId, setFocusTargetId] = React.useState<string | null>(null);
  const [extraTags, setExtraTags] = React.useState<string[]>(
    snapshot.extraTags,
  );
  const [tagInput, setTagInput] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [imageNotice, setImageNotice] = React.useState<string | null>(null);
  const [remoteEditedNotice, setRemoteEditedNotice] = React.useState(false);
  const requireAltText = useRequireAltTextPreference(currentUser);
  const [highlightMissingAlt, setHighlightMissingAlt] = React.useState(false);
  const [altValidationError, setAltValidationError] = React.useState<
    string | null
  >(null);

  React.useEffect(() => {
    if (!requireAltText) {
      setHighlightMissingAlt(false);
      setAltValidationError(null);
    }
  }, [requireAltText]);
  const [error, setError] = React.useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const normalizedSelfLabels = React.useMemo(
    () => normalizeEditorSelfLabels(selfLabels),
    [selfLabels],
  );
  const effectiveSelfLabels = React.useMemo(
    () =>
      hasPoll
        ? normalizedSelfLabels.filter(
            (label) => !isMediaSensitiveSelfLabel(label),
          )
        : normalizedSelfLabels,
    [hasPoll, normalizedSelfLabels],
  );
  const hasMediaSensitiveLabel =
    !hasPoll && hasMediaSensitiveSelfLabel(normalizedSelfLabels);
  const effectiveIsSensitive = hasPoll
    ? false
    : hasMediaSensitiveLabel || isSensitive;

  const handleToggleSelfLabel = React.useCallback(
    (label: PostSelfLabel) => {
      setSelfLabels((prev) => {
        if (prev.includes(label)) {
          return normalizeEditorSelfLabels(
            prev.filter((item) => item !== label),
          );
        }
        if (hasPoll && isMediaSensitiveSelfLabel(label)) {
          return prev;
        }
        return normalizeEditorSelfLabels([...prev, label]);
      });
    },
    [hasPoll],
  );

  const isDirty = React.useMemo(
    () =>
      isPostEditorDirty(snapshot, {
        content,
        contentWarning,
        selfLabels: effectiveSelfLabels,
        isSensitive: effectiveIsSensitive,
        hideLinkPreview,
        replyPolicy,
        replyRules,
        quotePolicy,
        language,
        extraTags,
        images,
        pendingImageUrl: imageUrlInput,
        hasPoll,
      }),
    [
      snapshot,
      content,
      contentWarning,
      effectiveSelfLabels,
      effectiveIsSensitive,
      hideLinkPreview,
      replyPolicy,
      replyRules,
      quotePolicy,
      language,
      extraTags,
      images,
      imageUrlInput,
      hasPoll,
    ],
  );

  const isDirtyRef = React.useRef(isDirty);
  isDirtyRef.current = isDirty;
  const snapshotRef = React.useRef(snapshot);
  snapshotRef.current = snapshot;
  const isFirstPostSyncRef = React.useRef(true);

  const applySnapshotToForm = React.useCallback(
    (nextSnapshot: PostEditorSnapshot) => {
      snapshotRef.current = nextSnapshot;
      setSnapshot(nextSnapshot);
      setContent(nextSnapshot.content);
      setContentWarning(nextSnapshot.contentWarning);
      setSelfLabels(nextSnapshot.selfLabels);
      setIsSensitive(nextSnapshot.isSensitive);
      setHideLinkPreview(nextSnapshot.hideLinkPreview);
      setReplyPolicy(nextSnapshot.replyPolicy);
      setReplyRules(nextSnapshot.replyRules ?? null);
      setQuotePolicy(nextSnapshot.quotePolicy);
      setLanguage(nextSnapshot.language);
      resetMediaQueue(nextSnapshot.images);
      setImageUrlInput('');
      setEditingAltId(null);
      setFocusTargetId(null);
      setExtraTags(nextSnapshot.extraTags);
      setTagInput('');
      setImageNotice(null);
      setHighlightMissingAlt(false);
      setAltValidationError(null);
      setRemoteEditedNotice(false);
      setError(null);
    },
    [resetMediaQueue],
  );

  React.useEffect(() => {
    if (isFirstPostSyncRef.current) {
      isFirstPostSyncRef.current = false;
      return;
    }

    const { action, incomingSnapshot } = resolvePostEditorSyncAction({
      snapshot: snapshotRef.current,
      incomingPost: post,
      isDirty: isDirtyRef.current,
    });

    if (action === 'reset') {
      applySnapshotToForm(incomingSnapshot);
      return;
    }

    if (action === 'warn-remote-edit') {
      setRemoteEditedNotice(true);
      return;
    }

    if (
      !isDirtyRef.current &&
      incomingSnapshot.editedAt !== snapshotRef.current.editedAt
    ) {
      const updatedSnapshot: PostEditorSnapshot = {
        ...snapshotRef.current,
        editedAt: incomingSnapshot.editedAt,
      };
      snapshotRef.current = updatedSnapshot;
      setSnapshot(updatedSnapshot);
    }
  }, [post, applySnapshotToForm]);

  const busy = saving || uploading;
  React.useEffect(() => {
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);

  React.useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  React.useEffect(() => {
    return () => {
      onBusyChange?.(false);
      onDirtyChange?.(false);
    };
  }, [onBusyChange, onDirtyChange]);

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
    setFocusTargetId((prev) => (prev === id ? null : prev));
    setImageNotice(null);
  };

  const focusTarget = React.useMemo(
    () => images.find((img) => img.id === focusTargetId) ?? null,
    [images, focusTargetId],
  );

  const updateImageFocus = (
    id: string,
    nextFocus: PostImageFocus | undefined,
  ) => {
    mediaQueue.updateItemFocus(id, nextFocus);
  };

  const moveImage = (id: string, delta: -1 | 1) => {
    mediaQueue.moveItem(id, delta);
  };

  const updateImageAlt = (id: string, nextAlt: string) => {
    mediaQueue.updateItemAlt(id, nextAlt);
    if (nextAlt.trim().length > 0 && altValidationError) {
      setAltValidationError(null);
    }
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
          .map((item) => {
            const focus = normalizeImageFocus(item.focus);
            return {
              url: (item.uploadedUrl ?? '').trim(),
              alt: item.alt.trim(),
              ...(focus && !isDefaultImageFocus(focus) ? { focus } : {}),
            };
          });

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
      if (requireAltText) {
        setHighlightMissingAlt(true);
        setError(
          '已开启「发布前强制填写图片 Alt 文本」，请先点击「添加链接」将外链图片加入队列并填写 Alt 描述后再保存',
        );
        return;
      }
      finalImages = [...finalImages, { url: pendingUrl, alt: '' }];
    }

    if (requireAltText && !hasPoll) {
      const uploadedItems = images.filter(
        (item) => item.status === 'uploaded' && Boolean(item.uploadedUrl),
      );
      const missingIdx = uploadedItems.findIndex(
        (item) => item.alt.trim().length === 0,
      );
      if (missingIdx >= 0) {
        const targetLabel =
          uploadedItems.length > 1 ? `第 ${missingIdx + 1} 张图片` : '配图';
        const msg = `已开启「发布前强制填写图片 Alt 文本」，请先为${targetLabel}填写 Alt 描述后再保存`;
        setHighlightMissingAlt(true);
        setAltValidationError(msg);
        setEditingAltId(uploadedItems[missingIdx].id);
        setError(msg);
        return;
      }
    }

    const trimmedCw = contentWarning.trim();
    if (trimmedCw.length > 100) {
      setError('内容警告长度不能超过 100 个字符');
      return;
    }

    setHighlightMissingAlt(false);
    setAltValidationError(null);
    setSaving(true);
    setError(null);
    try {
      const res = await updatePost(post.id, {
        content: trimmed,
        images: finalImages,
        imageUrl: finalImages[0]?.url ?? '',
        tags: extraTags,
        contentWarning: trimmedCw,
        selfLabels: effectiveSelfLabels,
        isSensitive: effectiveIsSensitive,
        hideLinkPreview,
        replyPolicy,
        replyRules,
        quotePolicy,
        language: language || null,
      });
      const savedSnapshot = createPostEditorSnapshot(res.post);
      snapshotRef.current = savedSnapshot;
      setSnapshot(savedSnapshot);
      setContentWarning(savedSnapshot.contentWarning);
      setSelfLabels(savedSnapshot.selfLabels);
      setIsSensitive(savedSnapshot.isSensitive);
      setRemoteEditedNotice(false);
      resetMediaQueue(normalizeEditorImages(res.post));
      setImageUrlInput('');
      onDirtyChange?.(false);
      onSaved(res.post);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : '保存修改失败，请稍后重试',
      );
    } finally {
      setSaving(false);
    }
  };

  const primaryPreviewUrl = React.useMemo(
    () => getPrimaryPreviewUrl(content),
    [content],
  );
  const canShowLinkPreview =
    Boolean(primaryPreviewUrl) &&
    !hasPoll &&
    images.length === 0 &&
    imageUrlInput.trim().length === 0;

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

      {remoteEditedNotice && (
        <Banner
          variant="warning"
          role="status"
          data-testid="edit-remote-update-banner"
          className="flex flex-wrap items-center justify-between gap-2"
        >
          <span>
            检测到该动态在服务端已被更新，已保留你当前的编辑草稿；继续保存将覆盖服务端最新版本。
          </span>
          <button
            type="button"
            onClick={() => setRemoteEditedNotice(false)}
            className="shrink-0 font-semibold underline underline-offset-2 hover:opacity-80"
          >
            知道了
          </button>
        </Banner>
      )}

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

        {canShowLinkPreview && primaryPreviewUrl && (
          <ComposerLinkPreviewControl
            url={primaryPreviewUrl}
            hidden={hideLinkPreview}
            disabled={saving}
            onDismiss={() => setHideLinkPreview(true)}
            onRestore={() => setHideLinkPreview(false)}
            previewTestId="edit-post-link-preview"
            dismissedTestId="edit-post-link-preview-dismissed"
            restoreTestId="edit-post-restore-link-preview"
            className="pt-1.5"
          />
        )}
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

          <PostImageQueueSection
            items={images}
            editingAltId={editingAltId}
            testIdPrefix="edit"
            altEditorTestIdPrefix="edit-image-alt"
            disabled={saving}
            removeDisabled={saving}
            requireAltText={requireAltText}
            highlightMissingAlt={highlightMissingAlt}
            altErrorMessage={altValidationError}
            itemClassName="bg-surface-muted"
            singleImageClassName="max-h-56 object-cover"
            getImageAlt={(item, idx) =>
              item.alt.trim() || `配图 ${idx + 1} 预览`
            }
            getRemoveAriaLabel={(idx) => `移除第 ${idx + 1} 张配图`}
            onRemove={removeImageById}
            onRetry={mediaQueue.retryItem}
            onEditFocus={(id) => setFocusTargetId(id)}
            onToggleAlt={(id) =>
              setEditingAltId((prev) => (prev === id ? null : id))
            }
            onChangeAlt={updateImageAlt}
            onDoneAlt={() => setEditingAltId(null)}
            onMove={moveImage}
          />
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
          <PostPolicySelectPill
            kind="reply"
            variant="pill"
            value={replyPolicy}
            onChange={(next) => {
              setReplyPolicy(next);
              setReplyRules(legacyPolicyToReplyRules(next));
            }}
            replyRules={replyRules}
            onReplyRulesChange={(nextRules, derivedPolicy) => {
              setReplyRules(nextRules);
              setReplyPolicy(derivedPolicy);
            }}
            userLists={userLists}
            userListsLoading={userListsLoading}
            userListsError={userListsError}
            onLoadUserLists={loadUserLists}
            onRetryUserLists={loadUserLists}
            disabled={saving}
            testId="edit-reply-policy-select"
          />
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
          <PostPolicySelectPill
            kind="quote"
            variant="pill"
            value={quotePolicy}
            onChange={setQuotePolicy}
            disabled={saving}
            testId="edit-quote-policy-select"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle/60 pt-2.5">
          <div className="space-y-0.5">
            <span className="block text-xs font-semibold text-ink-secondary">
              动态语言
            </span>
            <span className="block text-[11px] text-ink-muted">
              用于语言筛选与按语言搜索，仅调整语言不会生成编辑历史
            </span>
          </div>
          <label className="relative inline-flex items-center">
            <Globe
              aria-hidden="true"
              className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-ink-muted"
            />
            <select
              aria-label="动态语言"
              data-testid="edit-post-language-select"
              value={language}
              disabled={saving}
              onChange={(e) =>
                setLanguage(e.target.value as PostLanguageCode | '')
              }
              className="h-7 rounded-full border border-line-subtle bg-surface pl-7 pr-2.5 text-xs font-medium text-ink-primary focus:border-accent focus:outline-none disabled:opacity-60"
            >
              <option value="">不标记语言</option>
              {SUPPORTED_LANGUAGES.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.label} ({item.shortLabel})
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {/* Optional Self-Labels, Content Warning & Sensitive Media Controls */}
      <ComposerContentWarningPanel
        inputId={cwInputId}
        testIdPrefix="edit-post"
        contentWarning={contentWarning}
        selfLabels={normalizedSelfLabels}
        disabledSelfLabels={hasPoll ? MEDIA_SENSITIVE_SELF_LABELS : undefined}
        submitting={saving}
        placeholder="输入内容警告提示（清空即移除警告，最多 100 字）..."
        helperText={
          hasPoll
            ? '当前动态包含投票，仅支持选择非媒体类标签（如剧透）；读者将按「设置 → 显示偏好」中的分类规则自动显示、折叠警告或隐藏。'
            : undefined
        }
        onChange={setContentWarning}
        onToggleSelfLabel={handleToggleSelfLabel}
      >
        {!hasPoll &&
          (images.length > 0 ||
            imageUrlInput.trim().length > 0 ||
            isSensitive ||
            hasMediaSensitiveLabel) && (
            <div className="space-y-1 border-t border-warning-border/60 pt-2">
              <label
                className={cn(
                  'inline-flex items-center gap-2 text-xs select-none',
                  saving || hasMediaSensitiveLabel
                    ? 'cursor-not-allowed text-ink-muted'
                    : 'cursor-pointer text-ink-secondary',
                )}
              >
                <input
                  type="checkbox"
                  data-testid="edit-post-sensitive-checkbox"
                  checked={effectiveIsSensitive}
                  disabled={saving || hasMediaSensitiveLabel}
                  onChange={(e) => setIsSensitive(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-line-strong text-accent focus:ring-accent disabled:cursor-not-allowed"
                />
                <span>标记为敏感图片（默认模糊遮罩）</span>
              </label>
              {hasMediaSensitiveLabel && (
                <p
                  data-testid="edit-post-sensitive-lock-hint"
                  className="text-[11px] leading-relaxed text-warning-fg"
                >
                  已选媒体敏感标签时将自动启用敏感图片遮罩，移除相关标签后可取消
                </p>
              )}
            </div>
          )}
      </ComposerContentWarningPanel>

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
      {focusTarget && (
        <LazyDialogBoundary
          resetKeys={[focusTarget.id, focusTarget.previewUrl]}
          onClose={() => setFocusTargetId(null)}
          title="图片焦点设置加载失败"
          description="焦点设置弹窗暂时无法加载，当前编辑内容与配图仍已保留。"
        >
          <ImageFocalPointDialog
            open={Boolean(focusTarget)}
            imageSrc={focusTarget.previewUrl}
            imageAlt={focusTarget.alt.trim() || '配图预览'}
            initialFocus={focusTarget.focus}
            onClose={() => setFocusTargetId(null)}
            onConfirm={(nextFocus) => {
              updateImageFocus(focusTarget.id, nextFocus);
              setFocusTargetId(null);
            }}
          />
        </LazyDialogBoundary>
      )}
    </form>
  );
}
