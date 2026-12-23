import {
  ArrowUpRight,
  AtSign,
  Crop,
  FileText,
  Globe,
  Hash,
  ImagePlus,
  Loader2,
  Trash2,
  X,
} from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { OfficialBadge } from '@/components/OfficialBadge';
import {
  QuotedPostCard,
  toQuotedPostSummary,
} from '@/components/QuotedPostCard';
import { UserHoverCard } from '@/components/UserHoverCard';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/input';
import { useMentionAutocomplete } from '@/hooks/useMentionAutocomplete';
import {
  ApiError,
  api,
  type MentionCandidateItem,
  type PostItem,
  type UserProfile,
} from '@/lib/api';
import {
  clearPostDraft,
  contentContainsTag,
  formatInitialTagPrefix,
  getPostDraftStorageKey,
  MAX_DRAFT_CONTENT_LENGTH,
  normalizeInitialTag,
  POST_DRAFT_SYNC_EVENT,
  type PostDraftSyncDetail,
  readPostDraft,
  writePostDraft,
} from '@/lib/draftStorage';
import { extractHashtagsFromContent } from '@/lib/hashtags';
import {
  compressImageFile,
  formatImageSize,
  MAX_IMAGE_EXPORT_BYTES,
} from '@/lib/image-crop';
import {
  extractMentionTokens,
  OFFICIAL_MENTION_ALIASES,
  splitEditorTextByMentions,
} from '@/lib/mentions';
import {
  extractUrlsFromContent,
  formatPastedTextWithUrls,
  isLikelyImageUrl,
  parseUrlMeta,
} from '@/lib/urlParser';
import { cn } from '@/lib/utils';

const ImageCropDialog = React.lazy(() =>
  import('@/components/ImageCropDialog').then((m) => ({
    default: m.ImageCropDialog,
  })),
);

const OFFICIAL_FEEDBACK_SEED: MentionCandidateItem = {
  id: 'official_feedback',
  nickname: '官方反馈',
  handle: 'official_feedback',
  avatarSeed: 'official_feedback',
  avatarUrl: '',
  bio: 'dev社区官方反馈与建议受理账号，发帖 @官方反馈 即可提交产品建议或问题反馈。',
  isOfficial: true,
  officialBadge: '官方',
};

function createInitialMentionLookup(): Map<string, MentionCandidateItem> {
  const map = new Map<string, MentionCandidateItem>();
  for (const alias of OFFICIAL_MENTION_ALIASES) {
    map.set(alias, OFFICIAL_FEEDBACK_SEED);
  }
  return map;
}

const ALLOWED_IMAGE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
]);

function isSupportedImageFile(file: File): boolean {
  const mime = (file.type || '').trim().toLowerCase();
  if (mime) {
    return ALLOWED_IMAGE_TYPES.has(mime);
  }
  return /\.(png|jpe?g|webp|gif)$/i.test(file.name || '');
}

function isGifImageFile(file: File): boolean {
  const mime = (file.type || '').trim().toLowerCase();
  if (mime === 'image/gif') return true;
  return !mime && /\.gif$/i.test(file.name || '');
}

function extractFilesFromTransfer(dt: DataTransfer | null | undefined): File[] {
  if (!dt) return [];
  if (dt.files && dt.files.length > 0) {
    return Array.from(dt.files);
  }
  if (dt.items && dt.items.length > 0) {
    const out: File[] = [];
    for (const item of Array.from(dt.items)) {
      if (item.kind === 'file') {
        const f = item.getAsFile();
        if (f) out.push(f);
      }
    }
    return out;
  }
  return [];
}

export interface ComposerUnsavedMediaState {
  hasLocalImage: boolean;
  compressingImage: boolean;
  cropOpen: boolean;
}

interface PostComposerProps {
  currentUser?: UserProfile | null;
  quotedPost?: PostItem | null;
  initialTag?: string | null;
  compact?: boolean;
  placeholder?: string;
  submitLabel?: string;
  autoFocus?: boolean;
  onCreated: (post: PostItem) => void;
  onCancel?: () => void;
  onUnsavedMediaChange?: (state: ComposerUnsavedMediaState) => void;
}

const DRAFT_SAVE_DEBOUNCE_MS = 250;

export function PostComposer({
  currentUser,
  quotedPost = null,
  initialTag = null,
  compact = false,
  placeholder = '有什么技术灵感或开发日常？#话题 自动打标，点击选择、拖拽或粘贴图片，粘贴外链自动识别...',
  submitLabel = '发布',
  autoFocus = false,
  onCreated,
  onCancel,
  onUnsavedMediaChange,
}: PostComposerProps) {
  const instanceId = React.useId();
  const draftKey = React.useMemo(
    () => getPostDraftStorageKey(currentUser?.id, quotedPost?.id),
    [currentUser?.id, quotedPost?.id],
  );
  const normalizedInitialTag = React.useMemo(
    () => normalizeInitialTag(initialTag),
    [initialTag],
  );
  const initialTagPrefix = React.useMemo(
    () => formatInitialTagPrefix(normalizedInitialTag),
    [normalizedInitialTag],
  );

  const [initialDraftBootstrap] = React.useState(() => {
    const saved = readPostDraft(draftKey);
    if (saved) {
      return {
        content: saved.content,
        dismissedImageUrls: saved.dismissedImageUrls,
        restored: true,
        autoPrefilledText: null as string | null,
      };
    }
    if (initialTagPrefix) {
      return {
        content: initialTagPrefix,
        dismissedImageUrls: [] as string[],
        restored: false,
        autoPrefilledText: initialTagPrefix,
      };
    }
    return {
      content: '',
      dismissedImageUrls: [] as string[],
      restored: false,
      autoPrefilledText: null as string | null,
    };
  });

  const [content, setContent] = React.useState(initialDraftBootstrap.content);
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);
  const [compressingImage, setCompressingImage] = React.useState(false);
  const [autoCompressedSize, setAutoCompressedSize] = React.useState<
    string | null
  >(null);
  const [oversizedGif, setOversizedGif] = React.useState(false);
  const [dismissedImageUrls, setDismissedImageUrls] = React.useState<string[]>(
    initialDraftBootstrap.dismissedImageUrls,
  );
  const [restoredDraft, setRestoredDraft] = React.useState(
    initialDraftBootstrap.restored,
  );
  const [failedImageUrls, setFailedImageUrls] = React.useState<string[]>([]);
  const [cropOpen, setCropOpen] = React.useState(false);
  const [isDragging, setIsDragging] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [resolvedMentionLookup, setResolvedMentionLookup] = React.useState<
    Map<string, MentionCandidateItem>
  >(() => createInitialMentionLookup());

  const textareaRef = React.useRef<HTMLTextAreaElement | null>(null);
  const backdropRef = React.useRef<HTMLDivElement | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const dragDepthRef = React.useRef(0);
  const isHandlingPasteRef = React.useRef(false);
  const compressionSeqRef = React.useRef(0);
  const checkedMentionTokensRef = React.useRef<Set<string>>(
    new Set(OFFICIAL_MENTION_ALIASES),
  );
  const pendingCaretRef = React.useRef<number | null>(
    autoFocus && initialDraftBootstrap.autoPrefilledText
      ? initialDraftBootstrap.autoPrefilledText.length
      : null,
  );
  const submitPostRef = React.useRef<() => void>(() => {});
  const autoPrefilledTextRef = React.useRef<string | null>(
    initialDraftBootstrap.autoPrefilledText,
  );
  const prevDraftKeyRef = React.useRef<string | null>(draftKey);
  const prevInitialTagPrefixRef = React.useRef<string>(initialTagPrefix);
  const isFirstPersistRenderRef = React.useRef(true);
  const skipNextPersistRef = React.useRef(false);
  const saveTimerRef = React.useRef<number | null>(null);
  const draftStateRef = React.useRef({
    draftKey,
    content,
    dismissedImageUrls,
  });
  draftStateRef.current = {
    draftKey,
    content,
    dismissedImageUrls,
  };

  const cancelPendingDraftSave = React.useCallback(() => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
  }, []);

  const flushPendingDraftSave = React.useCallback(() => {
    if (saveTimerRef.current === null) return;
    window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = null;

    const {
      draftKey: key,
      content: latestContent,
      dismissedImageUrls: latestDismissed,
    } = draftStateRef.current;
    if (!key) return;
    if (
      autoPrefilledTextRef.current &&
      latestContent === autoPrefilledTextRef.current
    ) {
      return;
    }
    if (latestContent.trim().length === 0) {
      clearPostDraft(key, instanceId);
      return;
    }
    writePostDraft(
      key,
      {
        content: latestContent,
        dismissedImageUrls: latestDismissed,
      },
      instanceId,
    );
  }, [instanceId]);

  React.useLayoutEffect(() => {
    void content;
    if (pendingCaretRef.current !== null && textareaRef.current) {
      const pos = pendingCaretRef.current;
      pendingCaretRef.current = null;
      textareaRef.current.focus();
      textareaRef.current.setSelectionRange(pos, pos);
    }
  }, [content]);

  // Reload draft cleanly when user changes (login/logout/switch) or quote target changes
  React.useEffect(() => {
    if (prevDraftKeyRef.current === draftKey) return;
    flushPendingDraftSave();
    prevDraftKeyRef.current = draftKey;
    skipNextPersistRef.current = true;

    const saved = readPostDraft(draftKey);
    if (saved) {
      autoPrefilledTextRef.current = null;
      setContent(saved.content);
      setDismissedImageUrls(saved.dismissedImageUrls);
      setRestoredDraft(true);
    } else if (draftKey && initialTagPrefix) {
      autoPrefilledTextRef.current = initialTagPrefix;
      setContent(initialTagPrefix);
      setDismissedImageUrls([]);
      setRestoredDraft(false);
      if (autoFocus) {
        pendingCaretRef.current = initialTagPrefix.length;
      }
    } else {
      autoPrefilledTextRef.current = null;
      setContent('');
      setDismissedImageUrls([]);
      setRestoredDraft(false);
    }
    setFailedImageUrls([]);
    setError(null);
  }, [draftKey, initialTagPrefix, autoFocus, flushPendingDraftSave]);

  // Update auto-prefilled topic tag when active topic changes and user has not typed custom text
  React.useEffect(() => {
    if (prevInitialTagPrefixRef.current === initialTagPrefix) return;
    prevInitialTagPrefixRef.current = initialTagPrefix;

    const isEmptyOrUnmodifiedPrefill =
      content.trim().length === 0 ||
      (autoPrefilledTextRef.current !== null &&
        content === autoPrefilledTextRef.current);

    if (!isEmptyOrUnmodifiedPrefill) return;

    cancelPendingDraftSave();
    skipNextPersistRef.current = true;
    autoPrefilledTextRef.current = initialTagPrefix || null;
    setContent(initialTagPrefix);
    setRestoredDraft(false);
    if (
      initialTagPrefix &&
      (autoFocus ||
        (textareaRef.current && document.activeElement === textareaRef.current))
    ) {
      pendingCaretRef.current = initialTagPrefix.length;
    }
  }, [initialTagPrefix, content, autoFocus, cancelPendingDraftSave]);

  // Debounced autosave to localStorage
  React.useEffect(() => {
    if (isFirstPersistRenderRef.current) {
      isFirstPersistRenderRef.current = false;
      return;
    }
    if (skipNextPersistRef.current) {
      skipNextPersistRef.current = false;
      return;
    }
    if (!draftKey) return;

    if (
      autoPrefilledTextRef.current !== null &&
      content === autoPrefilledTextRef.current
    ) {
      return;
    }

    autoPrefilledTextRef.current = null;

    if (content.trim().length === 0) {
      cancelPendingDraftSave();
      setRestoredDraft(false);
      clearPostDraft(draftKey, instanceId);
      return;
    }

    cancelPendingDraftSave();
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      writePostDraft(
        draftKey,
        {
          content,
          dismissedImageUrls,
        },
        instanceId,
      );
    }, DRAFT_SAVE_DEBOUNCE_MS);

    return () => {
      // Do not clear here if unmount flush will run; unmount cleanup handles flush
    };
  }, [
    draftKey,
    content,
    dismissedImageUrls,
    instanceId,
    cancelPendingDraftSave,
  ]);

  // Flush any pending debounced draft on pagehide and component unmount
  React.useEffect(() => {
    const handlePageHide = () => {
      flushPendingDraftSave();
    };
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      window.removeEventListener('pagehide', handlePageHide);
      flushPendingDraftSave();
    };
  }, [flushPendingDraftSave]);

  // Keep simultaneously mounted composers (inline + dialog) synchronized
  React.useEffect(() => {
    if (!draftKey) return;
    const handleDraftSync = (event: Event) => {
      const customEvent = event as CustomEvent<PostDraftSyncDetail>;
      const detail = customEvent.detail;
      if (
        !detail ||
        detail.key !== draftKey ||
        detail.sourceId === instanceId
      ) {
        return;
      }
      cancelPendingDraftSave();
      skipNextPersistRef.current = true;
      autoPrefilledTextRef.current = null;
      if (!detail.draft) {
        setContent('');
        setDismissedImageUrls([]);
        setFailedImageUrls([]);
        setRestoredDraft(false);
      } else {
        setContent(detail.draft.content);
        setDismissedImageUrls(detail.draft.dismissedImageUrls);
      }
    };
    window.addEventListener(POST_DRAFT_SYNC_EVENT, handleDraftSync);
    return () => {
      window.removeEventListener(POST_DRAFT_SYNC_EVENT, handleDraftSync);
    };
  }, [draftKey, instanceId, cancelPendingDraftSave]);

  // Warn before unloading tab when an unsaved local image is attached or compressing
  const hasUnsavedLocalMedia = Boolean(selectedFile || compressingImage);
  React.useEffect(() => {
    if (!hasUnsavedLocalMedia) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [hasUnsavedLocalMedia]);

  // Notify parent dialog about unsaved local media state for close-interception guard
  React.useEffect(() => {
    onUnsavedMediaChange?.({
      hasLocalImage: Boolean(selectedFile),
      compressingImage,
      cropOpen,
    });
  }, [onUnsavedMediaChange, selectedFile, compressingImage, cropOpen]);

  React.useEffect(() => {
    return () => {
      onUnsavedMediaChange?.({
        hasLocalImage: false,
        compressingImage: false,
        cropOpen: false,
      });
    };
  }, [onUnsavedMediaChange]);

  const handleMentionInserted = React.useCallback(
    (candidate: MentionCandidateItem) => {
      setResolvedMentionLookup((prev) => {
        const next = new Map(prev);
        next.set(candidate.nickname.toLowerCase(), candidate);
        if (candidate.handle) {
          next.set(candidate.handle.toLowerCase(), candidate);
        }
        return next;
      });
    },
    [],
  );

  const handleSubmitShortcut = React.useCallback(() => {
    if (!submitting && !compressingImage) {
      submitPostRef.current();
    }
  }, [submitting, compressingImage]);

  const {
    mentionTrigger,
    mentionCandidates,
    mentionLoading,
    activeMentionIndex,
    setActiveMentionIndex,
    syncMentionTrigger,
    resetMentionState,
    insertMention,
    handleKeyDown: handleMentionKeyDown,
    handleKeyUp: handleMentionKeyUp,
    handleClick: handleMentionClick,
    handleBlur: handleMentionBlur,
  } = useMentionAutocomplete({
    value: content,
    onChange: setContent,
    textareaRef,
    maxLength: 5000,
    onMentionInserted: handleMentionInserted,
    onSubmitShortcut: handleSubmitShortcut,
  });

  React.useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const syncBackdropScroll = React.useCallback(() => {
    if (backdropRef.current && textareaRef.current) {
      backdropRef.current.scrollTop = textareaRef.current.scrollTop;
      backdropRef.current.scrollLeft = textareaRef.current.scrollLeft;
    }
  }, []);

  const mentionTokensInContent = React.useMemo(
    () => extractMentionTokens(content),
    [content],
  );

  React.useEffect(() => {
    const missing = mentionTokensInContent.filter((tok) => {
      const lower = tok.toLowerCase();
      return (
        !resolvedMentionLookup.has(lower) &&
        !checkedMentionTokensRef.current.has(lower)
      );
    });
    if (missing.length === 0) return;

    let cancelled = false;
    const timer = window.setTimeout(() => {
      Promise.all(
        missing.map(async (tok) => {
          const lower = tok.toLowerCase();
          checkedMentionTokensRef.current.add(lower);
          try {
            const res = await api.searchMentionCandidates(tok, 8);
            const exact =
              res.users.find(
                (u) =>
                  u.nickname.toLowerCase() === lower ||
                  (u.handle && u.handle.toLowerCase() === lower),
              ) ?? null;
            return { lower, candidate: exact };
          } catch {
            return { lower, candidate: null };
          }
        }),
      ).then((results) => {
        if (cancelled) return;
        const found = results.filter(
          (r): r is { lower: string; candidate: MentionCandidateItem } =>
            Boolean(r.candidate),
        );
        if (found.length === 0) return;
        setResolvedMentionLookup((prev) => {
          const next = new Map(prev);
          for (const item of found) {
            next.set(item.lower, item.candidate);
            next.set(item.candidate.nickname.toLowerCase(), item.candidate);
          }
          return next;
        });
      });
    }, 100);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [mentionTokensInContent, resolvedMentionLookup]);

  const editorSegments = React.useMemo(
    () => splitEditorTextByMentions(content, resolvedMentionLookup),
    [content, resolvedMentionLookup],
  );

  const resolvedMentionsInEditor = React.useMemo(() => {
    const seenIds = new Set<string>();
    const list: MentionCandidateItem[] = [];
    for (const seg of editorSegments) {
      if (
        seg.type === 'mention' &&
        seg.candidate &&
        !seenIds.has(seg.candidate.id)
      ) {
        seenIds.add(seg.candidate.id);
        list.push(seg.candidate);
      }
    }
    return list;
  }, [editorSegments]);

  const hasOfficialMentionInEditor = React.useMemo(
    () => resolvedMentionsInEditor.some((m) => m.isOfficial),
    [resolvedMentionsInEditor],
  );

  const extractedTags = React.useMemo(
    () => extractHashtagsFromContent(content),
    [content],
  );

  const detectedUrls = React.useMemo(
    () => extractUrlsFromContent(content),
    [content],
  );

  const detectedUrlMetas = React.useMemo(
    () => detectedUrls.map((url) => parseUrlMeta(url)),
    [detectedUrls],
  );

  const autoImageUrl = React.useMemo(() => {
    if (selectedFile) return '';
    const candidate = detectedUrls.find(
      (url) =>
        isLikelyImageUrl(url) &&
        !dismissedImageUrls.includes(url) &&
        !failedImageUrls.includes(url),
    );
    return candidate ?? '';
  }, [selectedFile, detectedUrls, dismissedImageUrls, failedImageUrls]);

  const resetForm = () => {
    cancelPendingDraftSave();
    skipNextPersistRef.current = true;
    autoPrefilledTextRef.current = null;
    compressionSeqRef.current += 1;
    setContent('');
    setRestoredDraft(false);
    setSelectedFile(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setCompressingImage(false);
    setAutoCompressedSize(null);
    setOversizedGif(false);
    setDismissedImageUrls([]);
    setFailedImageUrls([]);
    setCropOpen(false);
    dragDepthRef.current = 0;
    setIsDragging(false);
    setError(null);
    resetMentionState();
    clearPostDraft(draftKey, instanceId);
  };

  const handleClearDraft = () => {
    cancelPendingDraftSave();
    skipNextPersistRef.current = true;
    autoPrefilledTextRef.current = null;
    setContent('');
    setRestoredDraft(false);
    setDismissedImageUrls([]);
    setFailedImageUrls([]);
    setError(null);
    resetMentionState();
    clearPostDraft(draftKey, instanceId);
    textareaRef.current?.focus();
  };

  const handleInsertInitialTag = () => {
    if (
      !initialTagPrefix ||
      contentContainsTag(content, normalizedInitialTag)
    ) {
      return;
    }
    const nextContent = `${initialTagPrefix}${content}`.slice(
      0,
      MAX_DRAFT_CONTENT_LENGTH,
    );
    autoPrefilledTextRef.current = null;
    pendingCaretRef.current = Math.min(
      initialTagPrefix.length,
      nextContent.length,
    );
    setContent(nextContent);
  };

  const showTopicInsertHint = Boolean(
    normalizedInitialTag &&
      content.trim().length > 0 &&
      !contentContainsTag(content, normalizedInitialTag),
  );

  const acceptImageFile = async (file: File) => {
    const seq = ++compressionSeqRef.current;
    setError(null);
    setOversizedGif(false);

    if (!isSupportedImageFile(file)) {
      setError('仅支持 PNG、JPEG、WEBP 或 GIF 格式图片');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('原始图片过大，请选择 10MB 以内的图片');
      return;
    }

    // Preserve GIF animation: skip lossy canvas re-encoding and surface immediate guidance
    if (isGifImageFile(file) && file.size > MAX_IMAGE_EXPORT_BYTES) {
      setCompressingImage(false);
      setAutoCompressedSize(null);
      setOversizedGif(true);
      setSelectedFile(file);
      setPreviewUrl(URL.createObjectURL(file));
      setError(
        `GIF 动图超过 2MB 限制（当前 ${formatImageSize(file.size)}），为保留动图效果不会自动压缩。请选择 2MB 以内的 GIF，或点击「裁剪编辑」转为静态图片后发布。`,
      );
      return;
    }

    if (file.size <= MAX_IMAGE_EXPORT_BYTES) {
      setCompressingImage(false);
      setAutoCompressedSize(null);
      setSelectedFile(file);
      setPreviewUrl(URL.createObjectURL(file));
      return;
    }

    setCompressingImage(true);
    try {
      const { file: compressedFile, compressed } = await compressImageFile(
        file,
        MAX_IMAGE_EXPORT_BYTES,
      );
      if (seq !== compressionSeqRef.current) return;
      if (compressedFile.size > MAX_IMAGE_EXPORT_BYTES) {
        setError(
          '图片体积过大，自动压缩后仍超过 2MB，请选择更小的图片或尝试裁剪',
        );
        return;
      }
      setSelectedFile(compressedFile);
      setPreviewUrl(URL.createObjectURL(compressedFile));
      setAutoCompressedSize(
        compressed ? formatImageSize(compressedFile.size) : null,
      );
    } catch (err) {
      if (seq !== compressionSeqRef.current) return;
      setError(
        err instanceof Error
          ? err.message
          : '图片自动压缩失败，请选择 2MB 以内的图片后重试',
      );
    } finally {
      if (seq === compressionSeqRef.current) {
        setCompressingImage(false);
      }
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    void acceptImageFile(file);
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    if (isHandlingPasteRef.current) return;
    const dt = e.clipboardData;
    if (!dt) return;

    isHandlingPasteRef.current = true;
    try {
      const files = extractFilesFromTransfer(dt);
      if (files.length > 0) {
        const imageFile =
          files.find((file) => isSupportedImageFile(file)) ?? null;
        if (imageFile) {
          e.preventDefault();
          e.stopPropagation();
          acceptImageFile(imageFile);
          return;
        }
        // Reject non-image pasted files if no plain text is present
        const plainText = dt.getData('text/plain');
        if (!plainText) {
          e.preventDefault();
          e.stopPropagation();
          setError('仅支持粘贴 PNG、JPEG、WEBP 或 GIF 格式图片');
          return;
        }
      }

      const pastedText = dt.getData('text/plain');
      if (!pastedText) return;

      const urlsInPaste = extractUrlsFromContent(pastedText);
      // Never intercept plain text without URLs — let native browser paste handle it cleanly
      if (urlsInPaste.length === 0) {
        return;
      }

      e.preventDefault();
      e.stopPropagation();
      setError(null);

      const el = textareaRef.current;
      const isFocused = Boolean(el && document.activeElement === el);
      const start =
        isFocused && el
          ? (el.selectionStart ?? content.length)
          : content.length;
      const end =
        isFocused && el ? (el.selectionEnd ?? content.length) : content.length;
      const before = content.slice(0, start);
      const after = content.slice(end);
      const beforeChar = before.slice(-1);
      const afterChar = after.slice(0, 1);

      const formatted = formatPastedTextWithUrls(
        pastedText,
        beforeChar,
        afterChar,
      );
      const nextContent = `${before}${formatted}${after}`.slice(0, 5000);
      const nextCaret = Math.min(before.length + formatted.length, 5000);

      // Re-enable preview if user explicitly pastes a previously dismissed image URL
      const pastedImageUrls = urlsInPaste.filter((u) => isLikelyImageUrl(u));
      if (pastedImageUrls.length > 0) {
        setDismissedImageUrls((prev) =>
          prev.filter((u) => !pastedImageUrls.includes(u)),
        );
        setFailedImageUrls((prev) =>
          prev.filter((u) => !pastedImageUrls.includes(u)),
        );
      }

      if (el) {
        pendingCaretRef.current = nextCaret;
      }
      setContent(nextContent);
    } finally {
      isHandlingPasteRef.current = false;
    }
  };

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current += 1;
    setIsDragging(true);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'copy';
    }
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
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

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = 0;
    setIsDragging(false);

    const files = extractFilesFromTransfer(e.dataTransfer);
    if (files.length === 0) return;

    const imageFile = files.find((f) => isSupportedImageFile(f));
    if (!imageFile) {
      setError('仅支持拖入 PNG、JPEG、WEBP 或 GIF 格式图片');
      return;
    }
    acceptImageFile(imageFile);
  };

  const clearImage = () => {
    compressionSeqRef.current += 1;
    setCompressingImage(false);
    setAutoCompressedSize(null);
    if (oversizedGif) {
      setOversizedGif(false);
      setError(null);
    }
    if (selectedFile || previewUrl) {
      setSelectedFile(null);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    } else if (autoImageUrl) {
      setDismissedImageUrls((prev) =>
        prev.includes(autoImageUrl) ? prev : [...prev, autoImageUrl],
      );
    }
  };

  const submitPost = async () => {
    if (compressingImage) return;
    setError(null);
    const trimmedContent = content.trim();
    if (!trimmedContent) {
      setError('请填写动态正文内容');
      return;
    }
    if (trimmedContent.length > 5000) {
      setError('正文内容不能超过 5000 个字符');
      return;
    }
    if (selectedFile && selectedFile.size > MAX_IMAGE_EXPORT_BYTES) {
      setError(
        oversizedGif
          ? `GIF 动图超过 2MB 限制（当前 ${formatImageSize(selectedFile.size)}），请选择 2MB 以内的 GIF，或点击「裁剪编辑」转为静态图片后发布。`
          : '图片大小不能超过 2MB，请先点击「裁剪编辑」进行压缩裁剪',
      );
      return;
    }

    setSubmitting(true);
    try {
      let finalImageUrl = autoImageUrl;
      if (selectedFile) {
        const uploaded = await api.uploadImage(selectedFile);
        finalImageUrl = uploaded.url;
      }

      const res = await api.createPost({
        content: trimmedContent,
        imageUrl: finalImageUrl || undefined,
        ...(quotedPost ? { quotedPostId: quotedPost.id } : {}),
      });

      resetForm();
      onCreated(res.post);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '发布失败，请稍后重试');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitPost();
  };

  submitPostRef.current = () => {
    void submitPost();
  };

  const activePreview = previewUrl || autoImageUrl;

  return (
    <>
      <form
        onSubmit={handleSubmit}
        onPaste={handlePaste}
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        data-testid="post-composer-form"
        className={cn(
          'relative transition-colors',
          compact
            ? 'rounded-2xl border border-line-subtle bg-surface p-3.5 sm:p-4 shadow-card'
            : 'space-y-3',
          isDragging && 'border-accent bg-accent-soft ring-2 ring-accent/20',
        )}
      >
        {isDragging && (
          <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-2xl border-2 border-dashed border-accent bg-accent-soft/90 backdrop-blur-[1px]">
            <span className="rounded-full bg-accent px-3.5 py-1.5 text-xs font-semibold text-accent-foreground shadow-sm">
              松开即可添加配图
            </span>
          </div>
        )}

        <div className={cn('flex gap-3', !compact && 'flex-col')}>
          {compact && currentUser && (
            <AvatarBadge
              nickname={currentUser.nickname}
              seed={currentUser.avatarSeed}
              avatarUrl={currentUser.avatarUrl}
              size="md"
              className="mt-0.5 shrink-0"
            />
          )}

          <div className="min-w-0 flex-1 space-y-2.5">
            {(restoredDraft || showTopicInsertHint) && (
              <div
                data-testid={
                  restoredDraft
                    ? 'composer-draft-banner'
                    : 'composer-topic-hint-banner'
                }
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line-subtle bg-surface-subtle/90 px-3 py-1.5 text-xs"
              >
                <div className="flex min-w-0 items-center gap-1.5 text-ink-secondary">
                  {restoredDraft ? (
                    <>
                      <FileText className="h-3.5 w-3.5 shrink-0 text-accent-text" />
                      <span className="truncate font-medium">
                        已恢复未发布草稿
                      </span>
                    </>
                  ) : (
                    <>
                      <Hash className="h-3.5 w-3.5 shrink-0 text-accent-text" />
                      <span className="truncate font-medium">
                        当前专题 #{normalizedInitialTag}（已保留原有草稿）
                      </span>
                    </>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {showTopicInsertHint && (
                    <button
                      type="button"
                      data-testid="composer-insert-topic-btn"
                      onClick={handleInsertInitialTag}
                      className="inline-flex items-center gap-0.5 rounded-full border border-accent/30 bg-accent-soft px-2.5 py-0.5 text-[11px] font-semibold text-accent-text transition hover:bg-accent hover:text-accent-foreground"
                    >
                      <Hash className="h-2.5 w-2.5" />
                      <span>插入 {normalizedInitialTag}</span>
                    </button>
                  )}
                  {restoredDraft && (
                    <button
                      type="button"
                      data-testid="composer-clear-draft-btn"
                      onClick={handleClearDraft}
                      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium text-ink-muted transition hover:bg-surface-muted hover:text-danger-fg"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>清空草稿</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="relative rounded-xl bg-surface-subtle transition-colors focus-within:bg-surface">
              {content.length > 0 && (
                <div
                  ref={backdropRef}
                  aria-hidden="true"
                  data-testid="composer-highlight-layer"
                  className={cn(
                    'pointer-events-none absolute inset-0 overflow-hidden whitespace-pre-wrap break-words rounded-xl border border-transparent px-3.5 py-2.5 text-sm leading-relaxed text-ink-primary',
                    compact ? 'min-h-[84px]' : 'min-h-[136px]',
                  )}
                >
                  {(() => {
                    let segOffset = 0;
                    return editorSegments.map((seg) => {
                      const start = segOffset;
                      const segText =
                        seg.type === 'mention' ? seg.raw : seg.value;
                      segOffset += segText.length;
                      return seg.type === 'mention' ? (
                        <mark
                          key={`hl-${start}-${seg.raw}`}
                          data-testid="composer-mention-highlight"
                          data-mention-official={
                            seg.candidate?.isOfficial ? 'true' : 'false'
                          }
                          className={cn(
                            'rounded-sm px-0 text-inherit',
                            seg.candidate?.isOfficial
                              ? 'bg-mention-bg text-mention-fg underline decoration-mention/60 decoration-2 underline-offset-2'
                              : seg.candidate
                                ? 'bg-info-bg text-info-fg underline decoration-info/60 decoration-2 underline-offset-2'
                                : 'bg-info-bg/70 text-info-fg',
                          )}
                        >
                          {seg.raw}
                        </mark>
                      ) : (
                        <React.Fragment key={`txt-${start}`}>
                          {seg.value}
                        </React.Fragment>
                      );
                    });
                  })()}
                  {content.endsWith('\n') ? '\n' : null}
                </div>
              )}

              <Textarea
                ref={textareaRef}
                id={compact ? 'inline-post-content' : 'dialog-post-content'}
                aria-label="动态正文"
                value={content}
                onScroll={syncBackdropScroll}
                onChange={(e) => {
                  const nextVal = e.target.value;
                  setContent(nextVal);
                  syncMentionTrigger(nextVal, e.target.selectionStart);
                  syncBackdropScroll();
                }}
                onClick={handleMentionClick}
                onFocus={(e) => {
                  if (
                    autoPrefilledTextRef.current &&
                    e.currentTarget.value === autoPrefilledTextRef.current
                  ) {
                    const end = e.currentTarget.value.length;
                    e.currentTarget.setSelectionRange(end, end);
                  }
                }}
                onKeyUp={handleMentionKeyUp}
                onBlur={() => {
                  handleMentionBlur();
                  flushPendingDraftSave();
                }}
                onKeyDown={handleMentionKeyDown}
                maxLength={5000}
                autoFocus={autoFocus}
                placeholder={placeholder}
                rows={compact ? 3 : 5}
                className={cn(
                  'relative z-10 resize-none border-line-subtle text-sm leading-relaxed',
                  content.length > 0
                    ? 'bg-transparent text-transparent caret-ink-primary selection:bg-accent/20 focus:bg-transparent'
                    : 'bg-transparent text-ink-primary focus:bg-transparent',
                  compact ? 'min-h-[84px]' : 'min-h-[136px]',
                )}
              />

              {mentionTrigger !== null && (
                <div
                  role="listbox"
                  aria-label="提及用户列表"
                  data-testid="mention-popover"
                  className="absolute left-0 right-0 top-full z-30 mt-1.5 max-h-60 overflow-y-auto rounded-2xl border border-line-subtle bg-surface-elevated p-1.5 shadow-xl"
                >
                  <div className="flex items-center justify-between px-2.5 py-1 text-[11px] font-semibold text-ink-muted">
                    <span className="inline-flex items-center gap-1">
                      <AtSign className="h-3 w-3 text-accent-text" />
                      选择要提及的账号
                    </span>
                    <span>↑↓ 选择 · Enter 插入</span>
                  </div>

                  {mentionLoading && mentionCandidates.length === 0 ? (
                    <div className="flex items-center gap-2 px-3 py-2.5 text-xs text-ink-muted">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
                      <span>正在匹配用户...</span>
                    </div>
                  ) : mentionCandidates.length === 0 ? (
                    <div className="px-3 py-2.5 text-xs text-ink-muted">
                      未找到匹配用户，可直接发布保留文本
                    </div>
                  ) : (
                    <div className="space-y-0.5">
                      {mentionCandidates.map((candidate, idx) => {
                        const isActive = idx === activeMentionIndex;
                        return (
                          <button
                            key={candidate.id}
                            type="button"
                            role="option"
                            aria-selected={isActive}
                            data-testid={`mention-option-${candidate.id}`}
                            onMouseDown={(e) => e.preventDefault()}
                            onMouseEnter={() => setActiveMentionIndex(idx)}
                            onClick={() => insertMention(candidate)}
                            className={cn(
                              'flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition',
                              isActive
                                ? 'bg-accent-soft text-ink-primary'
                                : candidate.isOfficial
                                  ? 'bg-accent-soft/50 text-ink-primary hover:bg-accent-soft'
                                  : 'text-ink-secondary hover:bg-surface-subtle hover:text-ink-primary',
                            )}
                          >
                            <AvatarBadge
                              nickname={candidate.nickname}
                              seed={candidate.avatarSeed}
                              avatarUrl={candidate.avatarUrl}
                              size="sm"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate text-xs font-bold text-ink-primary">
                                  {candidate.nickname}
                                </span>
                                {candidate.isOfficial && (
                                  <OfficialBadge
                                    label={candidate.officialBadge}
                                  />
                                )}
                              </div>
                              <p className="truncate text-[11px] text-ink-muted">
                                {candidate.bio ||
                                  `@${candidate.handle || candidate.nickname}`}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            {resolvedMentionsInEditor.length > 0 && (
              <div
                data-testid="composer-mention-preview"
                className="flex flex-wrap items-center gap-1.5"
              >
                <span className="text-[11px] font-medium text-ink-muted">
                  提及预览：
                </span>
                {resolvedMentionsInEditor.map((item) => (
                  <UserHoverCard
                    key={item.id}
                    userId={item.id}
                    initialUser={item}
                  >
                    <button
                      type="button"
                      data-testid="composer-mention-chip"
                      data-mention-user-id={item.id}
                      className={cn(
                        'inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold transition',
                        item.isOfficial
                          ? 'border-mention-border bg-mention-bg text-mention-fg hover:opacity-90'
                          : 'border-info-border bg-info-bg text-info-fg hover:opacity-90',
                      )}
                    >
                      <span>@{item.nickname}</span>
                      {item.isOfficial && (
                        <OfficialBadge label={item.officialBadge} />
                      )}
                    </button>
                  </UserHoverCard>
                ))}
                {hasOfficialMentionInEditor && (
                  <span
                    data-testid="composer-feedback-hint"
                    className="inline-flex items-center rounded-full border border-success-border bg-success-bg px-2 py-0.5 text-[11px] font-semibold text-success-fg"
                  >
                    发布后将自动创建反馈工单
                  </span>
                )}
              </div>
            )}

            {extractedTags.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {extractedTags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-0.5 rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-semibold text-accent-text"
                  >
                    <Hash className="h-2.5 w-2.5" />
                    {tag}
                  </span>
                ))}
              </div>
            )}

            {detectedUrlMetas.length > 0 && (
              <div
                data-testid="composer-detected-links"
                className="flex flex-wrap items-center gap-1.5"
              >
                {detectedUrlMetas.map((meta) => (
                  <a
                    key={meta.url}
                    href={meta.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={meta.url}
                    className="inline-flex max-w-full items-center gap-1.5 rounded-xl border border-info-border bg-info-bg px-2.5 py-1 text-xs font-medium text-info-fg transition hover:opacity-90"
                  >
                    <Globe className="h-3.5 w-3.5 shrink-0 text-info" />
                    <span className="truncate">
                      {meta.host}
                      {meta.pathPreview ? (
                        <span className="opacity-80">{meta.pathPreview}</span>
                      ) : null}
                    </span>
                    <ArrowUpRight className="h-3 w-3 shrink-0 opacity-75" />
                  </a>
                ))}
              </div>
            )}

            {compressingImage && (
              <div
                role="status"
                aria-live="polite"
                data-testid="image-compressing-indicator"
                className="flex items-center gap-2 rounded-xl border border-info-border bg-info-bg px-3 py-2 text-xs font-medium text-info-fg"
              >
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                <span>正在自动压缩图片至 2MB 以内...</span>
              </div>
            )}

            {activePreview && (
              <div className="relative overflow-hidden rounded-2xl border border-line-subtle bg-surface-subtle">
                <img
                  src={activePreview}
                  alt="配图预览"
                  onError={() => {
                    if (!previewUrl && autoImageUrl) {
                      setFailedImageUrls((prev) =>
                        prev.includes(autoImageUrl)
                          ? prev
                          : [...prev, autoImageUrl],
                      );
                    }
                  }}
                  className="max-h-56 w-full object-cover"
                />
                {previewUrl && autoCompressedSize && (
                  <span
                    data-testid="image-compression-badge"
                    className="absolute left-2.5 top-2.5 rounded-full bg-black/75 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur"
                  >
                    已自动压缩至 {autoCompressedSize}
                  </span>
                )}
                {!previewUrl && autoImageUrl && (
                  <span className="absolute left-2.5 top-2.5 rounded-full bg-black/75 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur">
                    已识别图片外链
                  </span>
                )}
                <div className="absolute right-2.5 top-2.5 flex items-center gap-1.5">
                  {previewUrl && (
                    <button
                      type="button"
                      onClick={() => setCropOpen(true)}
                      className="inline-flex items-center gap-1 rounded-full bg-black/80 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur transition hover:bg-black"
                    >
                      <Crop className="h-3.5 w-3.5" />
                      裁剪编辑
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={clearImage}
                    aria-label="移除配图"
                    className="rounded-full bg-black/75 p-1.5 text-white backdrop-blur transition hover:bg-black"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {quotedPost && (
              <QuotedPostCard
                quotedPost={toQuotedPostSummary(quotedPost)}
                interactive={false}
              />
            )}

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-danger-border bg-danger-bg px-3 py-2 text-xs font-medium text-danger-fg"
              >
                <p>{error}</p>
                {oversizedGif && previewUrl && (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="rounded-full border border-danger-border bg-surface px-2.5 py-1 text-[11px] font-semibold text-danger-fg transition hover:bg-danger-bg"
                    >
                      选择更小文件
                    </button>
                    <button
                      type="button"
                      onClick={() => setCropOpen(true)}
                      className="rounded-full bg-danger px-2.5 py-1 text-[11px] font-semibold text-white transition hover:opacity-90"
                    >
                      裁剪为静态图
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="space-y-2 pt-0.5">
              <p className="text-[11px] leading-relaxed text-ink-muted">
                支持 @提及 · 选择 / 拖拽 / 粘贴图片 · 粘贴外链自动识别 · #话题
              </p>

              <div className="flex items-center justify-between gap-2">
                <div className="flex shrink-0 items-center">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={handleFileSelect}
                    disabled={submitting || compressingImage}
                    aria-label="选择图片"
                    className="sr-only"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={submitting || compressingImage}
                    data-testid="composer-image-picker-button"
                    aria-label="添加图片"
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line-subtle bg-surface px-3 py-1.5 text-xs font-medium text-ink-primary transition hover:bg-surface-subtle active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50"
                  >
                    {compressingImage ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
                    ) : (
                      <ImagePlus className="h-3.5 w-3.5 text-ink-secondary" />
                    )}
                    <span>添加图片</span>
                  </button>
                </div>

                <div className="ml-auto flex shrink-0 items-center gap-2">
                  <span className="text-[11px] text-ink-muted tabular-nums">
                    {content.length}/5000
                  </span>
                  {onCancel && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={onCancel}
                      disabled={submitting}
                    >
                      取消
                    </Button>
                  )}
                  <Button
                    type="submit"
                    variant="gradient"
                    size={compact ? 'sm' : 'default'}
                    disabled={submitting || compressingImage || !content.trim()}
                    className={cn(
                      compact ? 'h-8 px-4 text-xs' : 'h-9 px-5 text-sm',
                    )}
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        发布中...
                      </>
                    ) : (
                      submitLabel
                    )}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </form>

      {cropOpen && (
        <React.Suspense fallback={null}>
          <ImageCropDialog
            open={cropOpen}
            imageSrc={previewUrl}
            mode="post"
            fileName={selectedFile?.name || 'post-image.png'}
            onClose={() => setCropOpen(false)}
            onConfirm={(croppedFile) => {
              compressionSeqRef.current += 1;
              setCompressingImage(false);
              setAutoCompressedSize(null);
              setOversizedGif(false);
              setError(null);
              if (previewUrl) URL.revokeObjectURL(previewUrl);
              setSelectedFile(croppedFile);
              setPreviewUrl(URL.createObjectURL(croppedFile));
            }}
          />
        </React.Suspense>
      )}
    </>
  );
}
