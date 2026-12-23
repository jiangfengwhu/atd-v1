import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  AtSign,
  BarChart3,
  Check,
  Crop,
  EyeOff,
  FileText,
  Globe,
  Hash,
  ImagePlus,
  Loader2,
  Lock,
  Plus,
  Trash2,
  UserCheck,
  Users,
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
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { useMentionAutocomplete } from '@/hooks/useMentionAutocomplete';
import {
  ApiError,
  api,
  type CreatePollPayload,
  type MentionCandidateItem,
  type PostItem,
  type PostVisibility,
  type ReplyPolicy,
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
import { POST_VISIBILITY_OPTIONS } from '@/lib/postVisibility';
import { REPLY_POLICY_OPTIONS } from '@/lib/replyPolicy';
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

const MAX_POST_IMAGES = 4;
const MAX_IMAGE_ALT_LENGTH = 1000;
const MIN_POLL_OPTIONS = 2;
const MAX_POLL_OPTIONS = 4;
const MAX_POLL_OPTION_LENGTH = 50;
const POLL_DURATION_OPTIONS: Array<{
  label: string;
  seconds: CreatePollPayload['durationSeconds'];
}> = [
  { label: '1 小时', seconds: 3600 },
  { label: '24 小时', seconds: 86400 },
  { label: '3 天', seconds: 259200 },
  { label: '7 天', seconds: 604800 },
];

interface ComposerPollOptionItem {
  id: string;
  label: string;
}

let pollOptionSeq = 0;
function createPollOption(label = ''): ComposerPollOptionItem {
  pollOptionSeq += 1;
  return { id: `poll_opt_${pollOptionSeq}`, label };
}

function createInitialPollOptions(): ComposerPollOptionItem[] {
  return [createPollOption(''), createPollOption('')];
}

interface ComposerImageItem {
  id: string;
  file: File;
  previewUrl: string;
  alt: string;
  uploadedUrl?: string;
  autoCompressedSize: string | null;
  oversizedGif: boolean;
}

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

function makeImageItemId(): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID();
  }
  return `img_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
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
  const [images, setImages] = React.useState<ComposerImageItem[]>([]);
  const [pollEnabled, setPollEnabled] = React.useState(false);
  const [pollOptions, setPollOptions] = React.useState<
    ComposerPollOptionItem[]
  >(() => createInitialPollOptions());
  const [pollMultiple, setPollMultiple] = React.useState(false);
  const [pollDurationSeconds, setPollDurationSeconds] =
    React.useState<CreatePollPayload['durationSeconds']>(86400);
  const [autoImageAlt, setAutoImageAlt] = React.useState('');
  const [editingAltId, setEditingAltId] = React.useState<string | null>(null);
  const [compressingImage, setCompressingImage] = React.useState(false);
  const [imageNotice, setImageNotice] = React.useState<string | null>(null);
  const [dismissedImageUrls, setDismissedImageUrls] = React.useState<string[]>(
    initialDraftBootstrap.dismissedImageUrls,
  );
  const [restoredDraft, setRestoredDraft] = React.useState(
    initialDraftBootstrap.restored,
  );
  const [failedImageUrls, setFailedImageUrls] = React.useState<string[]>([]);
  const [cropTargetId, setCropTargetId] = React.useState<string | null>(null);
  const [isDragging, setIsDragging] = React.useState(false);
  const isQuotingFollowersOnly = quotedPost?.visibility === 'followers';
  const [visibility, setVisibility] = React.useState<PostVisibility>(() =>
    quotedPost?.visibility === 'followers' ? 'followers' : 'public',
  );
  React.useEffect(() => {
    if (isQuotingFollowersOnly) {
      setVisibility('followers');
    }
  }, [isQuotingFollowersOnly]);
  const [replyPolicy, setReplyPolicy] = React.useState<ReplyPolicy>('everyone');
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [cwEnabled, setCwEnabled] = React.useState(false);
  const [contentWarning, setContentWarning] = React.useState('');
  const [isSensitive, setIsSensitive] = React.useState(false);
  const sensitiveManualOverrideRef = React.useRef(false);
  const [resolvedMentionLookup, setResolvedMentionLookup] = React.useState<
    Map<string, MentionCandidateItem>
  >(() => createInitialMentionLookup());

  const textareaRef = React.useRef<HTMLTextAreaElement | null>(null);
  const backdropRef = React.useRef<HTMLDivElement | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const dragDepthRef = React.useRef(0);
  const isHandlingPasteRef = React.useRef(false);
  const compressionSeqRef = React.useRef(0);
  const imagesRef = React.useRef<ComposerImageItem[]>([]);
  const createdObjectUrlsRef = React.useRef<Set<string>>(new Set());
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

  imagesRef.current = images;

  const createTrackedObjectUrl = React.useCallback((file: File): string => {
    const url = URL.createObjectURL(file);
    createdObjectUrlsRef.current.add(url);
    return url;
  }, []);

  const revokeTrackedObjectUrl = React.useCallback((url: string) => {
    if (createdObjectUrlsRef.current.has(url)) {
      URL.revokeObjectURL(url);
      createdObjectUrlsRef.current.delete(url);
    }
  }, []);

  React.useEffect(() => {
    const urls = createdObjectUrlsRef.current;
    return () => {
      for (const url of urls) {
        URL.revokeObjectURL(url);
      }
      urls.clear();
    };
  }, []);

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
  const hasLocalImage = images.length > 0;
  const cropOpen = Boolean(cropTargetId);
  const hasUnsavedLocalMedia = Boolean(hasLocalImage || compressingImage);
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
      hasLocalImage,
      compressingImage,
      cropOpen,
    });
  }, [onUnsavedMediaChange, hasLocalImage, compressingImage, cropOpen]);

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
    if (images.length > 0) return '';
    const candidate = detectedUrls.find(
      (url) =>
        isLikelyImageUrl(url) &&
        !dismissedImageUrls.includes(url) &&
        !failedImageUrls.includes(url),
    );
    return candidate ?? '';
  }, [images.length, detectedUrls, dismissedImageUrls, failedImageUrls]);

  const oversizedGifItem = React.useMemo(
    () => images.find((img) => img.oversizedGif) ?? null,
    [images],
  );

  const cropTarget = React.useMemo(
    () => images.find((img) => img.id === cropTargetId) ?? null,
    [images, cropTargetId],
  );

  const editingAltItem = React.useMemo(
    () =>
      editingAltId && editingAltId !== '__auto__'
        ? (images.find((img) => img.id === editingAltId) ?? null)
        : null,
    [images, editingAltId],
  );

  const editingAltIndex = React.useMemo(
    () =>
      editingAltItem
        ? images.findIndex((img) => img.id === editingAltItem.id)
        : -1,
    [images, editingAltItem],
  );

  const hasComposerImages = images.length > 0 || Boolean(autoImageUrl);

  React.useEffect(() => {
    if (!hasComposerImages) {
      setIsSensitive(false);
      sensitiveManualOverrideRef.current = false;
      return;
    }
    if (sensitiveManualOverrideRef.current) {
      return;
    }
    const hasNonEmptyCw = cwEnabled && contentWarning.trim().length > 0;
    setIsSensitive(hasNonEmptyCw);
  }, [hasComposerImages, cwEnabled, contentWarning]);

  const resetForm = () => {
    cancelPendingDraftSave();
    skipNextPersistRef.current = true;
    autoPrefilledTextRef.current = null;
    compressionSeqRef.current += 1;
    setContent('');
    setCwEnabled(false);
    setContentWarning('');
    setIsSensitive(false);
    sensitiveManualOverrideRef.current = false;
    setRestoredDraft(false);
    for (const item of imagesRef.current) {
      revokeTrackedObjectUrl(item.previewUrl);
    }
    setImages([]);
    setPollEnabled(false);
    setPollOptions(createInitialPollOptions());
    setPollMultiple(false);
    setPollDurationSeconds(86400);
    setAutoImageAlt('');
    setEditingAltId(null);
    setCompressingImage(false);
    setImageNotice(null);
    setDismissedImageUrls([]);
    setFailedImageUrls([]);
    setCropTargetId(null);
    setVisibility(isQuotingFollowersOnly ? 'followers' : 'public');
    setReplyPolicy('everyone');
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

  const acceptImageFiles = async (
    incomingFiles: File[],
    source: 'select' | 'drop' | 'paste',
  ) => {
    if (incomingFiles.length === 0) return;

    const supportedFiles = incomingFiles.filter((file) =>
      isSupportedImageFile(file),
    );
    if (supportedFiles.length === 0) {
      setError(
        source === 'drop'
          ? '仅支持拖入 PNG、JPEG、WEBP 或 GIF 格式图片'
          : source === 'paste'
            ? '仅支持粘贴 PNG、JPEG、WEBP 或 GIF 格式图片'
            : '仅支持 PNG、JPEG、WEBP 或 GIF 格式图片',
      );
      return;
    }

    if (pollEnabled) {
      setError('图片与投票不可同时添加，请先移除投票后再上传图片');
      return;
    }

    const currentCount = imagesRef.current.length;
    const remainingSlots = MAX_POST_IMAGES - currentCount;
    if (remainingSlots <= 0) {
      setImageNotice(`单条动态最多支持 ${MAX_POST_IMAGES} 张图片，已达到上限`);
      return;
    }

    setError(null);
    if (supportedFiles.length > remainingSlots) {
      setImageNotice(
        `单条动态最多支持 ${MAX_POST_IMAGES} 张图片，已自动保留前 ${MAX_POST_IMAGES} 张`,
      );
    } else if (supportedFiles.length < incomingFiles.length) {
      setImageNotice('已忽略非图片文件，仅支持 PNG、JPEG、WEBP 或 GIF 格式');
    } else {
      setImageNotice(null);
    }

    const filesToProcess = supportedFiles.slice(0, remainingSlots);
    const needsCompression = filesToProcess.some(
      (file) =>
        file.size > MAX_IMAGE_EXPORT_BYTES &&
        file.size <= 10 * 1024 * 1024 &&
        !isGifImageFile(file),
    );

    const seq = ++compressionSeqRef.current;
    if (needsCompression) {
      setCompressingImage(true);
    }

    const addedItems: ComposerImageItem[] = [];
    let lastError: string | null = null;

    try {
      for (const file of filesToProcess) {
        if (seq !== compressionSeqRef.current) return;

        if (file.size > 10 * 1024 * 1024) {
          lastError = '原始图片过大，请选择 10MB 以内的图片';
          continue;
        }

        // Preserve GIF animation: skip lossy canvas re-encoding and surface immediate guidance
        if (isGifImageFile(file) && file.size > MAX_IMAGE_EXPORT_BYTES) {
          addedItems.push({
            id: makeImageItemId(),
            file,
            previewUrl: createTrackedObjectUrl(file),
            alt: '',
            autoCompressedSize: null,
            oversizedGif: true,
          });
          lastError = `GIF 动图超过 2MB 限制（当前 ${formatImageSize(file.size)}），为保留动图效果不会自动压缩。请选择 2MB 以内的 GIF，或点击「裁剪编辑」转为静态图片后发布。`;
          continue;
        }

        if (file.size <= MAX_IMAGE_EXPORT_BYTES) {
          addedItems.push({
            id: makeImageItemId(),
            file,
            previewUrl: createTrackedObjectUrl(file),
            alt: '',
            autoCompressedSize: null,
            oversizedGif: false,
          });
          continue;
        }

        try {
          const { file: compressedFile, compressed } = await compressImageFile(
            file,
            MAX_IMAGE_EXPORT_BYTES,
          );
          if (seq !== compressionSeqRef.current) return;
          if (compressedFile.size > MAX_IMAGE_EXPORT_BYTES) {
            lastError =
              '图片体积过大，自动压缩后仍超过 2MB，请选择更小的图片或尝试裁剪';
            continue;
          }
          addedItems.push({
            id: makeImageItemId(),
            file: compressedFile,
            previewUrl: createTrackedObjectUrl(compressedFile),
            alt: '',
            autoCompressedSize: compressed
              ? formatImageSize(compressedFile.size)
              : null,
            oversizedGif: false,
          });
        } catch (err) {
          if (seq !== compressionSeqRef.current) return;
          lastError =
            err instanceof Error
              ? err.message
              : '图片自动压缩失败，请选择 2MB 以内的图片后重试';
        }
      }

      if (seq !== compressionSeqRef.current) {
        for (const item of addedItems) {
          revokeTrackedObjectUrl(item.previewUrl);
        }
        return;
      }

      if (addedItems.length > 0) {
        setImages((prev) => {
          const slots = Math.max(0, MAX_POST_IMAGES - prev.length);
          const accepted = addedItems.slice(0, slots);
          const dropped = addedItems.slice(slots);
          for (const d of dropped) {
            revokeTrackedObjectUrl(d.previewUrl);
          }
          return [...prev, ...accepted];
        });
      }

      if (lastError) {
        setError(lastError);
      }
    } finally {
      if (seq === compressionSeqRef.current) {
        setCompressingImage(false);
      }
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (files.length === 0) return;
    void acceptImageFiles(files, 'select');
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    if (isHandlingPasteRef.current) return;
    const dt = e.clipboardData;
    if (!dt) return;

    isHandlingPasteRef.current = true;
    try {
      const files = extractFilesFromTransfer(dt);
      if (files.length > 0) {
        const imageFiles = files.filter((file) => isSupportedImageFile(file));
        if (imageFiles.length > 0) {
          e.preventDefault();
          e.stopPropagation();
          void acceptImageFiles(imageFiles, 'paste');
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

    void acceptImageFiles(files, 'drop');
  };

  const removeImageById = (id: string) => {
    const target = imagesRef.current.find((img) => img.id === id);
    if (!target) return;
    revokeTrackedObjectUrl(target.previewUrl);

    const next = imagesRef.current.filter((img) => img.id !== id);
    setImages(next);
    setImageNotice(null);
    if (editingAltId === id) {
      setEditingAltId(null);
    }
    if (cropTargetId === id) {
      setCropTargetId(null);
    }
    if (target.oversizedGif && !next.some((img) => img.oversizedGif)) {
      setError(null);
    }
  };

  const moveImage = (id: string, direction: -1 | 1) => {
    setImages((prev) => {
      const idx = prev.findIndex((img) => img.id === id);
      if (idx < 0) return prev;
      const targetIdx = idx + direction;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(targetIdx, 0, moved);
      return copy;
    });
  };

  const updateImageAlt = (id: string, nextAlt: string) => {
    const clamped = nextAlt.slice(0, MAX_IMAGE_ALT_LENGTH);
    setImages((prev) =>
      prev.map((img) => (img.id === id ? { ...img, alt: clamped } : img)),
    );
  };

  const clearAutoImage = () => {
    if (!autoImageUrl) return;
    setDismissedImageUrls((prev) =>
      prev.includes(autoImageUrl) ? prev : [...prev, autoImageUrl],
    );
    setAutoImageAlt('');
    if (editingAltId === '__auto__') {
      setEditingAltId(null);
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

    const oversizedItem = images.find(
      (img) => img.file.size > MAX_IMAGE_EXPORT_BYTES,
    );
    if (oversizedItem) {
      setError(
        oversizedItem.oversizedGif
          ? `GIF 动图超过 2MB 限制（当前 ${formatImageSize(oversizedItem.file.size)}），请选择 2MB 以内的 GIF，或点击「裁剪编辑」转为静态图片后发布。`
          : '图片大小不能超过 2MB，请先点击「裁剪编辑」进行压缩裁剪',
      );
      return;
    }

    let pollPayload: CreatePollPayload | undefined;
    if (pollEnabled) {
      if (images.length > 0) {
        setError('图片与投票不可同时添加，请仅选择其一');
        return;
      }
      const trimmedOptions = pollOptions.map((opt) => opt.label.trim());
      if (
        trimmedOptions.length < MIN_POLL_OPTIONS ||
        trimmedOptions.length > MAX_POLL_OPTIONS
      ) {
        setError(
          `投票选项数量需在 ${MIN_POLL_OPTIONS} 到 ${MAX_POLL_OPTIONS} 个之间`,
        );
        return;
      }
      if (trimmedOptions.some((opt) => !opt)) {
        setError('请填写完整所有投票选项，或删除空白选项');
        return;
      }
      if (trimmedOptions.some((opt) => opt.length > MAX_POLL_OPTION_LENGTH)) {
        setError(`每个投票选项长度不能超过 ${MAX_POLL_OPTION_LENGTH} 个字符`);
        return;
      }
      if (new Set(trimmedOptions).size !== trimmedOptions.length) {
        setError('投票选项不能重复');
        return;
      }
      pollPayload = {
        options: trimmedOptions,
        multiple: pollMultiple,
        durationSeconds: pollDurationSeconds,
      };
    }

    setSubmitting(true);
    try {
      const payloadImages: Array<{ url: string; alt: string }> = [];

      if (!pollPayload && images.length > 0) {
        const snapshot = [...images];
        for (const item of snapshot) {
          let url = item.uploadedUrl;
          if (!url) {
            const uploaded = await api.uploadImage(item.file);
            url = uploaded.url;
            setImages((prev) =>
              prev.map((curr) =>
                curr.id === item.id ? { ...curr, uploadedUrl: url } : curr,
              ),
            );
          }
          payloadImages.push({
            url,
            alt: item.alt.trim(),
          });
        }
      } else if (!pollPayload && autoImageUrl) {
        payloadImages.push({
          url: autoImageUrl,
          alt: autoImageAlt.trim(),
        });
      }

      const trimmedCw = cwEnabled ? contentWarning.trim() : '';
      if (trimmedCw.length > 100) {
        setError('内容警告长度不能超过 100 个字符');
        setSubmitting(false);
        return;
      }

      const res = await api.createPost({
        content: trimmedContent,
        ...(payloadImages.length > 0
          ? {
              images: payloadImages,
              imageUrl: payloadImages[0].url,
            }
          : {}),
        ...(trimmedCw ? { contentWarning: trimmedCw } : {}),
        ...(payloadImages.length > 0 && isSensitive
          ? { isSensitive: true }
          : {}),
        ...(pollPayload ? { poll: pollPayload } : {}),
        ...(quotedPost ? { quotedPostId: quotedPost.id } : {}),
        visibility: isQuotingFollowersOnly ? 'followers' : visibility,
        replyPolicy,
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

  const isAtImageLimit = images.length >= MAX_POST_IMAGES;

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
              松开即可添加配图（最多 {MAX_POST_IMAGES} 张）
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

            {cwEnabled && (
              <div
                data-testid="composer-cw-panel"
                className="space-y-1 rounded-xl border border-warning-border bg-warning-bg px-3 py-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor={`composer-cw-input-${instanceId}`}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-warning-fg"
                  >
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span>内容警告（默认折叠正文）</span>
                  </label>
                  <span
                    data-testid="composer-cw-counter"
                    className="text-[11px] text-ink-muted tabular-nums"
                  >
                    {contentWarning.length}/100
                  </span>
                </div>
                <Input
                  id={`composer-cw-input-${instanceId}`}
                  data-testid="composer-cw-input"
                  type="text"
                  maxLength={100}
                  value={contentWarning}
                  onChange={(e) =>
                    setContentWarning(e.target.value.slice(0, 100))
                  }
                  disabled={submitting}
                  placeholder="输入内容警告提示（如：电影剧透、长报错截图等，最多 100 字）..."
                  className="h-8 border-warning-border/70 bg-surface text-xs"
                />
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

            {imageNotice && (
              <div
                role="status"
                aria-live="polite"
                data-testid="composer-image-limit-notice"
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

            {/* Multi-Image Attachment Queue Preview */}
            {images.length > 0 && (
              <div className="space-y-2">
                <div
                  data-testid="composer-images-grid"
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
                        data-testid={`composer-image-item-${idx}`}
                        className={cn(
                          'relative overflow-hidden rounded-2xl border bg-surface-subtle transition',
                          isEditingThisAlt
                            ? 'border-accent ring-2 ring-accent/25'
                            : 'border-line-subtle',
                        )}
                      >
                        <img
                          src={item.previewUrl}
                          alt={item.alt.trim() || '配图预览'}
                          className={cn(
                            'w-full object-cover',
                            images.length === 1 ? 'max-h-56' : 'h-36 sm:h-40',
                          )}
                        />

                        {item.autoCompressedSize && (
                          <span
                            data-testid="image-compression-badge"
                            className="absolute left-2 top-2 rounded-full bg-black/75 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur"
                          >
                            已自动压缩至 {item.autoCompressedSize}
                          </span>
                        )}

                        {/* Top-Right Controls: Crop & Remove */}
                        <div className="absolute right-2 top-2 flex items-center gap-1">
                          <button
                            type="button"
                            data-testid={`composer-image-crop-btn-${idx}`}
                            onClick={() => setCropTargetId(item.id)}
                            className="inline-flex items-center gap-1 rounded-full bg-black/80 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur transition hover:bg-black"
                          >
                            <Crop className="h-3 w-3" />
                            <span>裁剪编辑</span>
                          </button>
                          <button
                            type="button"
                            data-testid={`composer-image-remove-btn-${idx}`}
                            onClick={() => removeImageById(item.id)}
                            aria-label="移除配图"
                            className="rounded-full bg-black/75 p-1.5 text-white backdrop-blur transition hover:bg-black"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        {/* Bottom Controls: ALT Button + Reorder Arrows */}
                        <div className="absolute inset-x-2 bottom-2 flex items-center justify-between gap-1.5">
                          <button
                            type="button"
                            data-testid={`composer-image-alt-btn-${idx}`}
                            aria-label={`编辑第 ${idx + 1} 张图片的 Alt 描述`}
                            aria-expanded={isEditingThisAlt}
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
                                data-testid={`composer-image-move-left-${idx}`}
                                aria-label={`将第 ${idx + 1} 张图片前移`}
                                disabled={idx === 0}
                                onClick={() => moveImage(item.id, -1)}
                                className="rounded-full bg-black/75 p-1 text-white backdrop-blur transition hover:bg-black disabled:pointer-events-none disabled:opacity-40"
                              >
                                <ArrowLeft className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                data-testid={`composer-image-move-right-${idx}`}
                                aria-label={`将第 ${idx + 1} 张图片后移`}
                                disabled={idx === images.length - 1}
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

                {/* Inline Per-Image Alt Text Editor */}
                {editingAltItem && (
                  <div
                    data-testid="composer-alt-editor"
                    className="rounded-xl border border-line-strong bg-surface-subtle p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor={`composer-alt-input-${editingAltItem.id}`}
                        className="text-xs font-semibold text-ink-primary"
                      >
                        图 {editingAltIndex + 1} / {images.length} 的 Alt 描述
                      </label>
                      <span
                        data-testid="composer-alt-char-count"
                        className="text-[11px] text-ink-muted tabular-nums"
                      >
                        {editingAltItem.alt.length}/{MAX_IMAGE_ALT_LENGTH}
                      </span>
                    </div>
                    <Textarea
                      id={`composer-alt-input-${editingAltItem.id}`}
                      data-testid="composer-alt-textarea"
                      value={editingAltItem.alt}
                      onChange={(e) =>
                        updateImageAlt(editingAltItem.id, e.target.value)
                      }
                      maxLength={MAX_IMAGE_ALT_LENGTH}
                      rows={2}
                      placeholder="为屏幕阅读器与图片加载失败场景描述这张图片的关键内容（选填，最多 1000 字）..."
                      className="resize-none border-line-subtle bg-surface text-xs leading-relaxed"
                    />
                    <div className="flex items-center justify-end gap-2">
                      {editingAltItem.alt.length > 0 && (
                        <button
                          type="button"
                          data-testid="composer-alt-clear-btn"
                          onClick={() => updateImageAlt(editingAltItem.id, '')}
                          className="rounded-full px-2.5 py-1 text-[11px] font-medium text-ink-secondary transition hover:bg-surface-muted hover:text-ink-primary"
                        >
                          清空
                        </button>
                      )}
                      <button
                        type="button"
                        data-testid="composer-alt-done-btn"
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

            {/* Auto-Detected External Image URL Preview (when no uploaded files) */}
            {images.length === 0 && autoImageUrl && (
              <div className="space-y-2">
                <div className="relative overflow-hidden rounded-2xl border border-line-subtle bg-surface-subtle">
                  <img
                    src={autoImageUrl}
                    alt={autoImageAlt.trim() || '配图预览'}
                    onError={() => {
                      setFailedImageUrls((prev) =>
                        prev.includes(autoImageUrl)
                          ? prev
                          : [...prev, autoImageUrl],
                      );
                    }}
                    className="max-h-56 w-full object-cover"
                  />
                  <span className="absolute left-2.5 top-2.5 rounded-full bg-black/75 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur">
                    已识别图片外链
                  </span>
                  <div className="absolute right-2.5 top-2.5 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={clearAutoImage}
                      aria-label="移除配图"
                      className="rounded-full bg-black/75 p-1.5 text-white backdrop-blur transition hover:bg-black"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="absolute bottom-2.5 left-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        setEditingAltId((prev) =>
                          prev === '__auto__' ? null : '__auto__',
                        )
                      }
                      className={cn(
                        'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold tracking-wide backdrop-blur transition',
                        autoImageAlt.trim()
                          ? 'bg-accent text-accent-foreground shadow-sm hover:opacity-95'
                          : 'bg-black/80 text-white hover:bg-black',
                      )}
                    >
                      <span>ALT</span>
                      {autoImageAlt.trim() && <Check className="h-3 w-3" />}
                    </button>
                  </div>
                </div>

                {editingAltId === '__auto__' && (
                  <div
                    data-testid="composer-alt-editor"
                    className="rounded-xl border border-line-strong bg-surface-subtle p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="composer-alt-input-auto"
                        className="text-xs font-semibold text-ink-primary"
                      >
                        配图 Alt 描述
                      </label>
                      <span className="text-[11px] text-ink-muted tabular-nums">
                        {autoImageAlt.length}/{MAX_IMAGE_ALT_LENGTH}
                      </span>
                    </div>
                    <Textarea
                      id="composer-alt-input-auto"
                      data-testid="composer-alt-textarea"
                      value={autoImageAlt}
                      onChange={(e) =>
                        setAutoImageAlt(
                          e.target.value.slice(0, MAX_IMAGE_ALT_LENGTH),
                        )
                      }
                      maxLength={MAX_IMAGE_ALT_LENGTH}
                      rows={2}
                      placeholder="为屏幕阅读器与图片加载失败场景描述这张图片的关键内容（选填，最多 1000 字）..."
                      className="resize-none border-line-subtle bg-surface text-xs leading-relaxed"
                    />
                    <div className="flex items-center justify-end gap-2">
                      {autoImageAlt.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setAutoImageAlt('')}
                          className="rounded-full px-2.5 py-1 text-[11px] font-medium text-ink-secondary transition hover:bg-surface-muted hover:text-ink-primary"
                        >
                          清空
                        </button>
                      )}
                      <button
                        type="button"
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

            {pollEnabled && (
              <div
                data-testid="composer-poll-panel"
                className="space-y-3 rounded-2xl border border-line-subtle bg-surface-subtle/70 p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-ink-primary">
                    <BarChart3 className="h-3.5 w-3.5 text-accent" />
                    <span>发起投票</span>
                    <span className="font-normal text-ink-muted">
                      ({pollOptions.length}/{MAX_POLL_OPTIONS} 项)
                    </span>
                  </div>
                  <button
                    type="button"
                    data-testid="composer-poll-remove-button"
                    onClick={() => {
                      setPollEnabled(false);
                      setPollOptions(createInitialPollOptions());
                      setPollMultiple(false);
                      setPollDurationSeconds(86400);
                      setError(null);
                    }}
                    disabled={submitting}
                    className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium text-ink-muted transition hover:bg-danger-bg hover:text-danger-fg disabled:opacity-50"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>移除投票</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {pollOptions.map((opt, idx) => (
                    <div key={opt.id} className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <input
                          type="text"
                          value={opt.label}
                          maxLength={MAX_POLL_OPTION_LENGTH}
                          disabled={submitting}
                          data-testid={`composer-poll-option-${idx}`}
                          aria-label={`投票选项 ${idx + 1}`}
                          placeholder={`选项 ${idx + 1}`}
                          onChange={(e) => {
                            const val = e.target.value;
                            setPollOptions((prev) =>
                              prev.map((curr) =>
                                curr.id === opt.id
                                  ? { ...curr, label: val }
                                  : curr,
                              ),
                            );
                            if (error) setError(null);
                          }}
                          className="w-full rounded-xl border border-line-subtle bg-surface py-1.5 pl-3 pr-12 text-xs text-ink-primary placeholder:text-ink-muted focus:border-accent focus:outline-none sm:text-[13px]"
                        />
                        <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] tabular-nums text-ink-muted">
                          {opt.label.length}/{MAX_POLL_OPTION_LENGTH}
                        </span>
                      </div>
                      {pollOptions.length > MIN_POLL_OPTIONS && (
                        <button
                          type="button"
                          disabled={submitting}
                          aria-label={`删除选项 ${idx + 1}`}
                          data-testid={`composer-poll-option-remove-${idx}`}
                          onClick={() =>
                            setPollOptions((prev) =>
                              prev.filter((curr) => curr.id !== opt.id),
                            )
                          }
                          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-line-subtle bg-surface text-ink-muted transition hover:bg-danger-bg hover:text-danger-fg disabled:opacity-50"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {pollOptions.length < MAX_POLL_OPTIONS && (
                      <button
                        type="button"
                        disabled={submitting}
                        data-testid="composer-poll-add-option-button"
                        onClick={() =>
                          setPollOptions((prev) => [
                            ...prev,
                            createPollOption(''),
                          ])
                        }
                        className="inline-flex items-center gap-1 rounded-full border border-line-subtle bg-surface px-2.5 py-1 text-[11px] font-medium text-ink-primary transition hover:bg-surface-muted disabled:opacity-50"
                      >
                        <Plus className="h-3 w-3" />
                        <span>添加选项</span>
                      </button>
                    )}

                    <button
                      type="button"
                      role="switch"
                      aria-checked={pollMultiple}
                      disabled={submitting}
                      data-testid="composer-poll-multiple-toggle"
                      onClick={() => setPollMultiple((prev) => !prev)}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition disabled:opacity-50',
                        pollMultiple
                          ? 'border-accent bg-accent-soft text-accent-text'
                          : 'border-line-subtle bg-surface text-ink-secondary hover:bg-surface-muted',
                      )}
                    >
                      <span>{pollMultiple ? '多选模式' : '单选模式'}</span>
                    </button>
                  </div>

                  <label className="inline-flex items-center gap-1.5 text-[11px] text-ink-muted">
                    <span>截止时长</span>
                    <select
                      value={pollDurationSeconds}
                      disabled={submitting}
                      data-testid="composer-poll-duration-select"
                      aria-label="投票截止时长"
                      onChange={(e) =>
                        setPollDurationSeconds(
                          Number(
                            e.target.value,
                          ) as CreatePollPayload['durationSeconds'],
                        )
                      }
                      className="rounded-lg border border-line-subtle bg-surface px-2 py-1 text-[11px] font-medium text-ink-primary focus:border-accent focus:outline-none"
                    >
                      {POLL_DURATION_OPTIONS.map((item) => (
                        <option key={item.seconds} value={item.seconds}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                  </label>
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
              <Banner variant="danger" className="px-3 py-2">
                <p>{error}</p>
                {oversizedGifItem && (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="rounded-full border border-current/30 bg-surface px-2.5 py-1 text-[11px] font-semibold text-danger-fg transition hover:bg-danger-bg"
                    >
                      选择更小文件
                    </button>
                    <button
                      type="button"
                      onClick={() => setCropTargetId(oversizedGifItem.id)}
                      className="rounded-full bg-danger px-2.5 py-1 text-[11px] font-semibold text-white transition hover:opacity-90"
                    >
                      裁剪为静态图
                    </button>
                  </div>
                )}
              </Banner>
            )}

            {hasComposerImages && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-line-subtle bg-surface-subtle/70 px-3 py-2">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-ink-secondary select-none">
                  <input
                    type="checkbox"
                    data-testid="composer-sensitive-checkbox"
                    checked={isSensitive}
                    disabled={submitting}
                    onChange={(e) => {
                      sensitiveManualOverrideRef.current = true;
                      setIsSensitive(e.target.checked);
                    }}
                    className="h-3.5 w-3.5 rounded border-line-strong text-accent focus:ring-accent"
                  />
                  <span>标记为敏感图片（默认模糊遮罩）</span>
                </label>
              </div>
            )}

            <div className="space-y-2 pt-0.5">
              <p className="text-[11px] leading-relaxed text-ink-muted">
                支持 @提及 · 图片（最多 {MAX_POST_IMAGES} 张）或投票（2–4
                项，二者互斥）· 粘贴外链自动识别 · #话题
              </p>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={handleFileSelect}
                    disabled={
                      submitting ||
                      compressingImage ||
                      isAtImageLimit ||
                      pollEnabled
                    }
                    aria-label="选择图片"
                    className="sr-only"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={
                      submitting ||
                      compressingImage ||
                      isAtImageLimit ||
                      pollEnabled
                    }
                    title={pollEnabled ? '图片与投票不可同时添加' : undefined}
                    data-testid="composer-image-picker-button"
                    aria-label="添加图片"
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line-subtle bg-surface px-3 py-1.5 text-xs font-medium text-ink-primary transition hover:bg-surface-subtle active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50"
                  >
                    {compressingImage ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
                    ) : (
                      <ImagePlus className="h-3.5 w-3.5 text-ink-secondary" />
                    )}
                    <span>
                      添加图片
                      {images.length > 0
                        ? ` (${images.length}/${MAX_POST_IMAGES})`
                        : ''}
                    </span>
                  </button>
                  <button
                    type="button"
                    data-testid="composer-cw-toggle-button"
                    aria-pressed={cwEnabled}
                    aria-expanded={cwEnabled}
                    aria-label="切换内容警告"
                    disabled={submitting}
                    onClick={() => {
                      setCwEnabled((prev) => {
                        const next = !prev;
                        if (!next) {
                          setContentWarning('');
                        }
                        return next;
                      });
                    }}
                    className={cn(
                      'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50',
                      cwEnabled
                        ? 'border-warning-border bg-warning-bg text-warning-fg'
                        : 'border-line-subtle bg-surface text-ink-primary hover:bg-surface-subtle',
                    )}
                  >
                    <AlertTriangle
                      className={cn(
                        'h-3.5 w-3.5',
                        cwEnabled ? 'text-warning-fg' : 'text-ink-secondary',
                      )}
                    />
                    <span>CW / 内容警告</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (images.length > 0) {
                        setError('图片与投票不可同时添加，请先移除已选图片');
                        return;
                      }
                      setError(null);
                      setPollEnabled((prev) => !prev);
                    }}
                    disabled={
                      submitting || compressingImage || images.length > 0
                    }
                    title={
                      images.length > 0 ? '图片与投票不可同时添加' : undefined
                    }
                    data-testid="composer-poll-toggle-button"
                    aria-label={pollEnabled ? '收起投票' : '添加投票'}
                    aria-pressed={pollEnabled}
                    className={cn(
                      'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50',
                      pollEnabled
                        ? 'border-accent bg-accent-soft text-accent-text'
                        : 'border-line-subtle bg-surface text-ink-primary hover:bg-surface-subtle',
                    )}
                  >
                    <BarChart3 className="h-3.5 w-3.5" />
                    <span>{pollEnabled ? '已添加投票' : '添加投票'}</span>
                  </button>

                  <label
                    title={
                      isQuotingFollowersOnly
                        ? '引用仅关注者动态时，可见范围自动锁定为“仅关注者”'
                        : POST_VISIBILITY_OPTIONS.find(
                            (opt) => opt.value === visibility,
                          )?.description
                    }
                    className={cn(
                      'relative inline-flex shrink-0 items-center rounded-full border bg-surface pl-2.5 pr-2 py-1.5 text-xs font-medium text-ink-primary transition hover:bg-surface-subtle focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/20',
                      visibility === 'followers'
                        ? 'border-accent/40 bg-accent-soft/50 text-accent-text'
                        : visibility === 'unlisted'
                          ? 'border-line-strong bg-surface-subtle text-ink-primary'
                          : 'border-line-subtle',
                    )}
                  >
                    {visibility === 'public' ? (
                      <Globe className="mr-1.5 h-3.5 w-3.5 shrink-0 text-ink-secondary" />
                    ) : visibility === 'unlisted' ? (
                      <EyeOff className="mr-1.5 h-3.5 w-3.5 shrink-0 text-ink-secondary" />
                    ) : (
                      <Users className="mr-1.5 h-3.5 w-3.5 shrink-0 text-accent" />
                    )}
                    <select
                      aria-label="可见范围"
                      data-testid="composer-visibility-select"
                      value={isQuotingFollowersOnly ? 'followers' : visibility}
                      onChange={(e) =>
                        setVisibility(e.target.value as PostVisibility)
                      }
                      disabled={submitting || isQuotingFollowersOnly}
                      className="cursor-pointer bg-transparent pr-1 text-xs font-medium text-ink-primary focus:outline-none disabled:cursor-not-allowed disabled:opacity-70"
                    >
                      {POST_VISIBILITY_OPTIONS.map((opt) => (
                        <option
                          key={opt.value}
                          value={opt.value}
                          disabled={
                            isQuotingFollowersOnly && opt.value !== 'followers'
                          }
                        >
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>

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
                      data-testid="composer-reply-policy-select"
                      value={replyPolicy}
                      onChange={(e) =>
                        setReplyPolicy(e.target.value as ReplyPolicy)
                      }
                      disabled={submitting}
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

      {cropTarget && (
        <React.Suspense fallback={null}>
          <ImageCropDialog
            open={Boolean(cropTarget)}
            imageSrc={cropTarget.previewUrl}
            mode="post"
            fileName={cropTarget.file.name || 'post-image.png'}
            onClose={() => setCropTargetId(null)}
            onConfirm={(croppedFile) => {
              const targetId = cropTarget.id;
              const oldUrl = cropTarget.previewUrl;
              const nextUrl = createTrackedObjectUrl(croppedFile);
              revokeTrackedObjectUrl(oldUrl);
              setImages((prev) =>
                prev.map((img) =>
                  img.id === targetId
                    ? {
                        ...img,
                        file: croppedFile,
                        previewUrl: nextUrl,
                        uploadedUrl: undefined,
                        autoCompressedSize: null,
                        oversizedGif: false,
                      }
                    : img,
                ),
              );
              setError(null);
              setCropTargetId(null);
            }}
          />
        </React.Suspense>
      )}
    </>
  );
}
