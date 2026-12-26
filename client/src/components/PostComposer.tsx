import { extractHashtagsFromContent } from '@shared/hashtags';
import {
  hasCustomImageFocus,
  imageFocusToObjectPosition,
  isDefaultImageFocus,
  normalizeImageFocus,
  type PostImageFocus,
} from '@shared/image-focus';
import {
  formatLanguageLabel,
  formatLanguageShortLabel,
  type PostLanguageCode,
  SUPPORTED_LANGUAGES,
} from '@shared/languages';
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  AtSign,
  BarChart3,
  CalendarClock,
  Check,
  ChevronDown,
  Clock,
  Cloud,
  CloudOff,
  Crop,
  Crosshair,
  EyeOff,
  FileText,
  FolderOpen,
  Globe,
  Hash,
  ImagePlus,
  Loader2,
  Lock,
  Plus,
  Quote,
  RefreshCw,
  Save,
  SlidersHorizontal,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { HashtagPopover } from '@/components/HashtagPopover';
import {
  getLazyMenuErrorMessage,
  LazyMenuBoundary,
} from '@/components/LazyBoundaries';
import { LazyEmojiPickerPopover } from '@/components/LazyEmojiPickerPopover';
import { MentionPopover } from '@/components/MentionPopover';
import { OfficialBadge } from '@/components/OfficialBadge';
import { PostImageAltEditor } from '@/components/PostImageAltEditor';
import { PostImageNoticeBanner } from '@/components/PostImageNoticeBanner';
import {
  isMediaUploadItemUploading,
  PostImageQueueSection,
} from '@/components/PostImageQueueSection';
import {
  QuotedPostCard,
  toQuotedPostSummary,
} from '@/components/QuotedPostCard';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { useDualAutocompleteTriggers } from '@/hooks/useDualAutocompleteTriggers';
import { useThreadMediaUploadQueues } from '@/hooks/useMediaUploadQueue';
import { useRequireAltTextPreference } from '@/lib/accessibilityPreferences';
import {
  ApiError,
  api,
  type CreatePollPayload,
  type MentionCandidateItem,
  type PostItem,
  type PostVisibility,
  type QuotedPostSummary,
  type QuotePolicy,
  type ReplyPolicy,
  type ScheduledPostItem,
  type UserProfile,
} from '@/lib/api';
import {
  bootstrapCloudDrafts,
  CLOUD_DRAFT_SYNC_DEBOUNCE_MS,
  createOfflineDraftSyncError,
  type DraftCloudSyncStatus,
  type DraftConflictInfo,
  type DraftSyncError,
  flushPendingCloudDeletes,
  flushPendingLocalDraftsToCloud,
  pushLocalDraftToCloud,
  resolveDraftConflictSaveAsNew,
  resolveDraftConflictWithCloud,
} from '@/lib/draftCloudSync';
import {
  addPendingCloudDeleteId,
  clearPostDraft,
  contentContainsTag,
  deletePostDraftFromList,
  formatInitialTagPrefix,
  getPostDraftStorageKey,
  getPostDraftsV2StorageKey,
  hasPostDraftContent,
  MAX_DRAFT_CONTENT_LENGTH,
  MAX_SAVED_DRAFTS,
  MAX_THREAD_POSTS,
  normalizeInitialTag,
  POST_DRAFT_SYNC_EVENT,
  type PostDraft,
  type PostDraftInput,
  type PostDraftPoll,
  type PostDraftSyncDetail,
  readPostDraft,
  readPostDraftList,
  removePendingCloudDeleteId,
  type SavedPostDraft,
  savePostDraftToList,
  switchActivePostDraft,
  type ThreadPostDraftItem,
  writePostDraft,
} from '@/lib/draftStorage';
import type { ComposerInitialHandoff } from '@/lib/inlineComposerDraftCheck';
import {
  resolveInitialComposerLanguage,
  setLastPostLanguage,
  useDefaultPostLanguagePreference,
} from '@/lib/languagePreferences';
import {
  type InitialMediaImage,
  isSupportedImageFile,
  MAX_POST_IMAGES,
  MAX_UPLOAD_CONCURRENCY,
} from '@/lib/mediaUploadQueue';
import {
  extractMentionTokens,
  OFFICIAL_MENTION_ALIASES,
  splitEditorTextByMentions,
} from '@/lib/mentions';
import { getPerfHook } from '@/lib/perfHook';
import {
  getDefaultPostVisibility,
  getPostVisibilityOption,
} from '@/lib/postVisibility';
import { getQuotePolicyOption } from '@/lib/quotePolicy';
import { getReplyPolicyOption } from '@/lib/replyPolicy';
import {
  formatScheduledLocalTime,
  getDefaultScheduledDate,
  getLocalTimeZoneLabel,
  toDateTimeLocalValue,
  validateClientScheduledAt,
} from '@/lib/scheduledPosts';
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

const ImageFocalPointDialog = React.lazy(() =>
  import('@/components/ImageFocalPointDialog').then((m) => ({
    default: m.ImageFocalPointDialog,
  })),
);

const ScheduledPostsDialog = React.lazy(() =>
  import('@/components/ScheduledPostsDialog').then((m) => ({
    default: m.ScheduledPostsDialog,
  })),
);

const loadComposerPublishSettingsPopover = () =>
  import('@/components/ComposerPublishSettingsPopover');

const LazyComposerPublishSettingsPopover = React.lazy(() =>
  loadComposerPublishSettingsPopover().then((m) => ({
    default: m.ComposerPublishSettingsPopover,
  })),
);

const loadUserHoverCard = () => import('@/components/UserHoverCard');

const LazyUserHoverCard = React.lazy(() =>
  loadUserHoverCard().then((m) => ({
    default: m.UserHoverCard,
  })),
);

function LazyComposerUserHoverCard({
  userId,
  initialUser,
  children,
}: {
  userId: string;
  initialUser: MentionCandidateItem;
  children: React.ReactNode;
}) {
  const [activated, setActivated] = React.useState(false);
  const triggerRef = React.useRef<HTMLSpanElement | null>(null);
  const pendingTriggerRef = React.useRef<'hover' | 'focus' | null>(null);

  React.useEffect(() => {
    const el = triggerRef.current;
    if (!el || activated) return;

    const handlePointerEnter = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      pendingTriggerRef.current = 'hover';
      setActivated(true);
    };

    const handleFocusIn = () => {
      pendingTriggerRef.current = 'focus';
      setActivated(true);
    };

    el.addEventListener('pointerenter', handlePointerEnter);
    el.addEventListener('focusin', handleFocusIn);
    return () => {
      el.removeEventListener('pointerenter', handlePointerEnter);
      el.removeEventListener('focusin', handleFocusIn);
    };
  }, [activated]);

  const idleSpan = (
    <span ref={triggerRef} className="inline-flex items-center align-middle">
      {children}
    </span>
  );

  if (!activated) {
    return idleSpan;
  }

  return (
    <LazyMenuBoundary
      fallback={idleSpan}
      onError={() => {
        setActivated(false);
        pendingTriggerRef.current = null;
      }}
    >
      <React.Suspense fallback={idleSpan}>
        <LazyUserHoverCard
          userId={userId}
          initialUser={initialUser}
          initialOpenTriggerRef={pendingTriggerRef}
        >
          {children}
        </LazyUserHoverCard>
      </React.Suspense>
    </LazyMenuBoundary>
  );
}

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

interface ComposerPostItem {
  id: string;
  content: string;
  pollEnabled: boolean;
  pollOptions: ComposerPollOptionItem[];
  pollMultiple: boolean;
  pollDurationSeconds: CreatePollPayload['durationSeconds'];
  autoImageAlt: string;
  autoImageFocus?: PostImageFocus;
  editingAltId: string | null;
  dismissedImageUrls: string[];
  failedImageUrls: string[];
  cwEnabled: boolean;
  contentWarning: string;
  isSensitive: boolean;
  sensitiveManualOverride: boolean;
}

interface DraftItemConfig {
  poll?: PostDraftPoll;
  cwEnabled?: boolean;
  contentWarning?: string;
  isSensitive?: boolean;
}

function resolveDraftItemConfig(
  item: ThreadPostDraftItem,
  draft: PostDraft,
  idx: number,
): DraftItemConfig {
  if (idx !== 0) {
    return {
      poll: item.poll,
      cwEnabled: item.cwEnabled,
      contentWarning: item.contentWarning,
      isSensitive: item.isSensitive,
    };
  }
  const poll = item.poll ?? draft.poll;
  const cwEnabled = Boolean(item.cwEnabled ?? draft.cwEnabled);
  const contentWarning = item.cwEnabled
    ? (item.contentWarning ?? '')
    : (item.contentWarning ?? draft.contentWarning ?? '');
  const isSensitive = Boolean(item.isSensitive ?? draft.isSensitive);
  return {
    poll,
    cwEnabled,
    contentWarning: cwEnabled ? contentWarning : '',
    isSensitive,
  };
}

function hasExtraComposerConfig(
  posts: ComposerPostItem[],
  visibility: PostVisibility,
  defaultVisibility: PostVisibility,
  replyPolicy: ReplyPolicy,
  quotePolicy: QuotePolicy,
): boolean {
  return (
    posts.some(
      (p) =>
        p.pollEnabled ||
        p.cwEnabled ||
        p.contentWarning.trim().length > 0 ||
        p.isSensitive,
    ) ||
    visibility !== defaultVisibility ||
    replyPolicy !== 'everyone' ||
    quotePolicy !== 'everyone'
  );
}

let composerPostSeq = 0;
function createComposerPostItem(
  content = '',
  dismissedImageUrls: string[] = [],
  draftConfig?: DraftItemConfig | null,
): ComposerPostItem {
  composerPostSeq += 1;
  return {
    id: `composer_post_${composerPostSeq}`,
    content,
    pollEnabled: Boolean(draftConfig?.poll?.enabled),
    pollOptions: draftConfig
      ? createPollOptionsFromDraft(draftConfig)
      : createInitialPollOptions(),
    pollMultiple: Boolean(draftConfig?.poll?.multiple),
    pollDurationSeconds: draftConfig?.poll?.durationSeconds ?? 86400,
    autoImageAlt: '',
    autoImageFocus: undefined,
    editingAltId: null,
    dismissedImageUrls,
    failedImageUrls: [],
    cwEnabled: Boolean(draftConfig?.cwEnabled),
    contentWarning: draftConfig?.contentWarning ?? '',
    isSensitive: Boolean(draftConfig?.isSensitive),
    sensitiveManualOverride: Boolean(draftConfig),
  };
}
function createComposerPostsFromDraft(draft: PostDraft): {
  posts: ComposerPostItem[];
  activeIndex: number;
} {
  const posts =
    draft.posts && draft.posts.length > 0
      ? draft.posts.map((p, idx) =>
          createComposerPostItem(
            p.content,
            p.dismissedImageUrls,
            resolveDraftItemConfig(p, draft, idx),
          ),
        )
      : [
          createComposerPostItem(
            draft.content,
            draft.dismissedImageUrls,
            draft,
          ),
        ];
  const activeIndex = Math.max(
    0,
    Math.min(draft.activeIndex ?? 0, posts.length - 1),
  );
  return { posts, activeIndex };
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

function formatDraftTimestamp(ts: number): string {
  const diffMs = Date.now() - ts;
  if (diffMs < 60_000) return '刚刚';
  if (diffMs < 3_600_000) return `${Math.floor(diffMs / 60_000)} 分钟前`;
  if (diffMs < 86_400_000) return `${Math.floor(diffMs / 3_600_000)} 小时前`;
  const d = new Date(ts);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${mm}-${dd} ${hh}:${min}`;
}

function formatDraftSummary(
  draft:
    | { content?: string; posts?: Array<{ content?: string }> }
    | null
    | undefined,
  maxLength = 48,
): string {
  if (!draft) return '（无正文内容）';
  const raw =
    (draft.content ?? '').trim() ||
    (
      draft.posts?.find((p) => (p.content ?? '').trim().length > 0)?.content ??
      ''
    ).trim();
  if (!raw) return '（无正文内容）';
  const firstLine = raw.split(/\r?\n/, 1)[0]?.trim() || raw;
  if (firstLine.length <= maxLength) return firstLine;
  return `${firstLine.slice(0, maxLength)}…`;
}

function createPollOptionsFromDraft(
  draft: DraftItemConfig | null | undefined,
): ComposerPollOptionItem[] {
  if (draft?.poll?.enabled && draft.poll.options.length >= MIN_POLL_OPTIONS) {
    return draft.poll.options
      .slice(0, MAX_POLL_OPTIONS)
      .map((label) => createPollOption(label));
  }
  return createInitialPollOptions();
}
export interface ComposerUnsavedMediaState {
  hasLocalImage: boolean;
  compressingImage: boolean;
  cropOpen: boolean;
  hasDraftChanges: boolean;
  hasTextContent: boolean;
  hasPollConfig: boolean;
  hasContentWarning: boolean;
  hasSensitiveFlag: boolean;
  hasNonDefaultVisibility: boolean;
  hasNonDefaultReplyPolicy: boolean;
  hasNonDefaultQuotePolicy: boolean;
  draftSaveFailed: boolean;
}

export type ComposerCloseGuardState = ComposerUnsavedMediaState;

export interface ComposerDraftActions {
  flushDraft: () => boolean;
  discardDraft: () => void;
}

interface PostComposerProps {
  currentUser?: UserProfile | null;
  quotedPost?: PostItem | null;
  initialTag?: string | null;
  compact?: boolean;
  placeholder?: string;
  submitLabel?: string;
  autoFocus?: boolean;
  initialHandoff?: ComposerInitialHandoff | null;
  onInitialHandoffConsumed?: () => void;
  onCreated: (post: PostItem) => void;
  onCancel?: () => void;
  onUnsavedMediaChange?: (state: ComposerUnsavedMediaState) => void;
  draftActionsRef?: React.MutableRefObject<ComposerDraftActions | null>;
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
  initialHandoff = null,
  onInitialHandoffConsumed,
  onCreated,
  onCancel,
  onUnsavedMediaChange,
  draftActionsRef,
}: PostComposerProps) {
  getPerfHook()?.onPostComposerRender?.();
  const instanceId = React.useId();
  const userId = currentUser?.id ?? null;
  const isMultiDraftMode = Boolean(userId && !quotedPost);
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
    let saved: PostDraft | null = null;
    let activeDraftId: string | null = null;
    let savedDrafts: SavedPostDraft[] = [];
    const fallbackVisibility: PostVisibility =
      quotedPost?.visibility === 'followers'
        ? 'followers'
        : getDefaultPostVisibility(currentUser?.id);

    if (isMultiDraftMode && userId) {
      const store = readPostDraftList(userId);
      savedDrafts = store.drafts;
      const active = store.activeDraftId
        ? (store.drafts.find((d) => d.id === store.activeDraftId) ?? null)
        : null;
      saved = active;
      activeDraftId = active?.id ?? null;
    } else {
      saved = readPostDraft(draftKey);
    }

    if (saved) {
      const { posts: savedPosts, activeIndex: savedActiveIdx } =
        createComposerPostsFromDraft(saved);
      return {
        posts: savedPosts,
        activeIndex: savedActiveIdx,
        visibility:
          quotedPost?.visibility === 'followers'
            ? ('followers' as PostVisibility)
            : (saved.visibility ?? fallbackVisibility),
        replyPolicy: saved.replyPolicy ?? ('everyone' as ReplyPolicy),
        quotePolicy: saved.quotePolicy ?? ('everyone' as QuotePolicy),
        restored: true,
        autoPrefilledText: null as string | null,
        activeDraftId,
        savedDrafts,
      };
    }
    if (initialTagPrefix) {
      return {
        posts: [createComposerPostItem(initialTagPrefix, [])],
        activeIndex: 0,
        visibility: fallbackVisibility,
        replyPolicy: 'everyone' as ReplyPolicy,
        quotePolicy: 'everyone' as QuotePolicy,
        restored: false,
        autoPrefilledText: initialTagPrefix,
        activeDraftId: null as string | null,
        savedDrafts,
      };
    }
    return {
      posts: [createComposerPostItem('', [])],
      activeIndex: 0,
      visibility: fallbackVisibility,
      replyPolicy: 'everyone' as ReplyPolicy,
      quotePolicy: 'everyone' as QuotePolicy,
      restored: false,
      autoPrefilledText: null as string | null,
      activeDraftId: null as string | null,
      savedDrafts,
    };
  });

  const [threadPosts, setThreadPosts] = React.useState<ComposerPostItem[]>(
    initialDraftBootstrap.posts,
  );
  const [activePostIndex, setActivePostIndex] = React.useState<number>(
    initialDraftBootstrap.activeIndex,
  );
  const threadPostsRef = React.useRef<ComposerPostItem[]>(threadPosts);
  threadPostsRef.current = threadPosts;
  const activePostIndexRef = React.useRef<number>(activePostIndex);
  activePostIndexRef.current = activePostIndex;

  const safeActiveIndex = Math.max(
    0,
    Math.min(activePostIndex, threadPosts.length - 1),
  );
  const activePost = threadPosts[safeActiveIndex] ?? threadPosts[0];
  const isThreadMode = threadPosts.length > 1;

  const threadQueues = useThreadMediaUploadQueues({
    maxImages: MAX_POST_IMAGES,
    maxConcurrency: MAX_UPLOAD_CONCURRENCY,
  });

  const updatePostAtIndex = React.useCallback(
    (index: number, updater: (prev: ComposerPostItem) => ComposerPostItem) => {
      setThreadPosts((prev) =>
        prev.map((item, idx) => (idx === index ? updater(item) : item)),
      );
    },
    [],
  );

  const updateActivePost = React.useCallback(
    (updater: (prev: ComposerPostItem) => ComposerPostItem) => {
      setThreadPosts((prev) => {
        const idx = Math.max(
          0,
          Math.min(activePostIndexRef.current, prev.length - 1),
        );
        return prev.map((item, i) => (i === idx ? updater(item) : item));
      });
    },
    [],
  );

  const content = activePost.content;
  const images = threadQueues.getItems(activePost.id);
  const pollEnabled = activePost.pollEnabled;
  const pollOptions = activePost.pollOptions;
  const pollMultiple = activePost.pollMultiple;
  const pollDurationSeconds = activePost.pollDurationSeconds;
  const autoImageAlt = activePost.autoImageAlt;
  const autoImageFocus = activePost.autoImageFocus;
  const editingAltId = activePost.editingAltId;
  const dismissedImageUrls = activePost.dismissedImageUrls;
  const failedImageUrls = activePost.failedImageUrls;
  const cwEnabled = activePost.cwEnabled;
  const contentWarning = activePost.contentWarning;
  const isSensitive = activePost.isSensitive;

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

  let compressingImage = false;
  let uploadingImages = false;
  let hasFailedImages = false;
  let hasLocalImage = false;
  let activeUploadedCount = 0;
  let activeFailedCount = 0;
  for (const postItem of threadPosts) {
    const postImages = threadQueues.getItems(postItem.id);
    if (postImages.length > 0) {
      hasLocalImage = true;
    }
    for (const img of postImages) {
      if (img.status === 'compressing') {
        compressingImage = true;
        uploadingImages = true;
      } else if (img.status === 'queued' || img.status === 'uploading') {
        uploadingImages = true;
      } else if (img.status === 'error' || img.status === 'aborted') {
        hasFailedImages = true;
      }
    }
  }
  for (const img of images) {
    if (img.status === 'uploaded') {
      activeUploadedCount += 1;
    } else if (img.status === 'error' || img.status === 'aborted') {
      activeFailedCount += 1;
    }
  }

  const setContent = React.useCallback(
    (next: React.SetStateAction<string>) => {
      updateActivePost((prev) => ({
        ...prev,
        content: typeof next === 'function' ? next(prev.content) : next,
      }));
    },
    [updateActivePost],
  );
  const setPollEnabled = React.useCallback(
    (next: React.SetStateAction<boolean>) => {
      updateActivePost((prev) => ({
        ...prev,
        pollEnabled: typeof next === 'function' ? next(prev.pollEnabled) : next,
      }));
    },
    [updateActivePost],
  );
  const setPollOptions = React.useCallback(
    (next: React.SetStateAction<ComposerPollOptionItem[]>) => {
      updateActivePost((prev) => ({
        ...prev,
        pollOptions: typeof next === 'function' ? next(prev.pollOptions) : next,
      }));
    },
    [updateActivePost],
  );
  const setPollMultiple = React.useCallback(
    (next: React.SetStateAction<boolean>) => {
      updateActivePost((prev) => ({
        ...prev,
        pollMultiple:
          typeof next === 'function' ? next(prev.pollMultiple) : next,
      }));
    },
    [updateActivePost],
  );
  const setPollDurationSeconds = React.useCallback(
    (next: React.SetStateAction<CreatePollPayload['durationSeconds']>) => {
      updateActivePost((prev) => ({
        ...prev,
        pollDurationSeconds:
          typeof next === 'function' ? next(prev.pollDurationSeconds) : next,
      }));
    },
    [updateActivePost],
  );
  const setAutoImageAlt = React.useCallback(
    (next: React.SetStateAction<string>) => {
      updateActivePost((prev) => ({
        ...prev,
        autoImageAlt:
          typeof next === 'function' ? next(prev.autoImageAlt) : next,
      }));
    },
    [updateActivePost],
  );
  const setAutoImageFocus = React.useCallback(
    (nextFocus: PostImageFocus | undefined) => {
      const normalized = normalizeImageFocus(nextFocus);
      const resolved =
        normalized && !isDefaultImageFocus(normalized) ? normalized : undefined;
      updateActivePost((prev) => ({
        ...prev,
        autoImageFocus: resolved,
      }));
    },
    [updateActivePost],
  );
  const setEditingAltId = React.useCallback(
    (next: React.SetStateAction<string | null>) => {
      updateActivePost((prev) => ({
        ...prev,
        editingAltId:
          typeof next === 'function' ? next(prev.editingAltId) : next,
      }));
    },
    [updateActivePost],
  );
  const setDismissedImageUrls = React.useCallback(
    (next: React.SetStateAction<string[]>) => {
      updateActivePost((prev) => ({
        ...prev,
        dismissedImageUrls:
          typeof next === 'function' ? next(prev.dismissedImageUrls) : next,
      }));
    },
    [updateActivePost],
  );
  const setFailedImageUrls = React.useCallback(
    (next: React.SetStateAction<string[]>) => {
      updateActivePost((prev) => ({
        ...prev,
        failedImageUrls:
          typeof next === 'function' ? next(prev.failedImageUrls) : next,
      }));
    },
    [updateActivePost],
  );
  const setCwEnabled = React.useCallback(
    (next: React.SetStateAction<boolean>) => {
      updateActivePost((prev) => ({
        ...prev,
        cwEnabled: typeof next === 'function' ? next(prev.cwEnabled) : next,
      }));
    },
    [updateActivePost],
  );
  const setContentWarning = React.useCallback(
    (next: React.SetStateAction<string>) => {
      updateActivePost((prev) => ({
        ...prev,
        contentWarning:
          typeof next === 'function' ? next(prev.contentWarning) : next,
      }));
    },
    [updateActivePost],
  );
  const setIsSensitive = React.useCallback(
    (next: React.SetStateAction<boolean>) => {
      updateActivePost((prev) => ({
        ...prev,
        isSensitive: typeof next === 'function' ? next(prev.isSensitive) : next,
      }));
    },
    [updateActivePost],
  );
  const setSensitiveManualOverride = React.useCallback(
    (value: boolean) => {
      updateActivePost((prev) => ({
        ...prev,
        sensitiveManualOverride: value,
      }));
    },
    [updateActivePost],
  );
  const [imageNotice, setImageNotice] = React.useState<string | null>(null);
  const [restoredDraft, setRestoredDraft] = React.useState(
    initialDraftBootstrap.restored,
  );
  const [activeDraftId, setActiveDraftId] = React.useState<string | null>(
    initialDraftBootstrap.activeDraftId,
  );
  const [savedDrafts, setSavedDrafts] = React.useState<SavedPostDraft[]>(
    initialDraftBootstrap.savedDrafts,
  );
  const [draftsPanelOpen, setDraftsPanelOpen] = React.useState(false);
  const [draftSaveFailed, setDraftSaveFailed] = React.useState(false);
  const [draftActionNotice, setDraftActionNotice] = React.useState<
    string | null
  >(null);
  const [cloudSyncStatus, setCloudSyncStatus] =
    React.useState<DraftCloudSyncStatus>('idle');
  const [cloudSyncError, setCloudSyncError] =
    React.useState<DraftSyncError | null>(null);
  const [conflictsByDraftId, setConflictsByDraftId] = React.useState<
    Record<string, DraftConflictInfo>
  >({});
  const [resolvingConflict, setResolvingConflict] = React.useState(false);
  const cloudSyncTimerRef = React.useRef<number | null>(null);
  const cloudSyncInFlightRef = React.useRef<Set<string>>(new Set());
  const pendingCloudDeletesRef = React.useRef<Set<string>>(new Set());
  const isMountedRef = React.useRef(true);
  const latestUserIdRef = React.useRef<string | null>(userId);
  latestUserIdRef.current = userId;
  const [cropTargetId, setCropTargetId] = React.useState<string | null>(null);
  const [focusTarget, setFocusTarget] = React.useState<
    { type: 'queue'; id: string } | { type: 'auto' } | null
  >(null);
  const [isDragging, setIsDragging] = React.useState(false);
  const [editingScheduledId, setEditingScheduledId] = React.useState<
    string | null
  >(null);
  const [stashedDraftContext, setStashedDraftContext] = React.useState<
    | { mode: 'multi'; draftId: string }
    | { mode: 'single'; draftKey: string }
    | null
  >(null);
  const stashedDraftContextRef = React.useRef<
    | { mode: 'multi'; draftId: string }
    | { mode: 'single'; draftKey: string }
    | null
  >(null);
  const [restoredQuotedPost, setRestoredQuotedPost] =
    React.useState<QuotedPostSummary | null>(null);
  const propQuotedPostSummary = React.useMemo(
    () => (quotedPost ? toQuotedPostSummary(quotedPost) : null),
    [quotedPost],
  );
  const activeQuotedPost = editingScheduledId
    ? restoredQuotedPost
    : (propQuotedPostSummary ?? restoredQuotedPost);
  const isQuotingFollowersOnly = activeQuotedPost?.visibility === 'followers';
  const defaultVisibility = React.useMemo<PostVisibility>(
    () =>
      isQuotingFollowersOnly ? 'followers' : getDefaultPostVisibility(userId),
    [isQuotingFollowersOnly, userId],
  );
  const [visibility, setVisibility] = React.useState<PostVisibility>(
    initialDraftBootstrap.visibility,
  );
  React.useEffect(() => {
    if (isQuotingFollowersOnly) {
      setVisibility('followers');
    }
  }, [isQuotingFollowersOnly]);
  const [replyPolicy, setReplyPolicy] = React.useState<ReplyPolicy>(
    initialDraftBootstrap.replyPolicy,
  );
  const [quotePolicy, setQuotePolicy] = React.useState<QuotePolicy>(
    initialDraftBootstrap.quotePolicy,
  );
  const defaultPostLanguage = useDefaultPostLanguagePreference(currentUser);
  const [language, setLanguage] = React.useState<PostLanguageCode | ''>(() =>
    resolveInitialComposerLanguage(currentUser),
  );
  React.useEffect(() => {
    if (editingScheduledId) return;
    setLanguage(
      resolveInitialComposerLanguage({
        id: userId,
        defaultPostLanguage,
      }),
    );
  }, [defaultPostLanguage, editingScheduledId, userId]);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [publishSettingsOpen, setPublishSettingsOpen] = React.useState(false);
  const publishSettingsTriggerRef = React.useRef<HTMLButtonElement | null>(
    null,
  );
  const [scheduleEnabled, setScheduleEnabled] = React.useState(false);
  const [scheduledAtLocal, setScheduledAtLocal] = React.useState(() =>
    toDateTimeLocalValue(getDefaultScheduledDate()),
  );
  const [suspendedSchedule, setSuspendedSchedule] = React.useState<{
    scheduledAtLocal: string;
    editingScheduledId: string | null;
  } | null>(null);
  const [scheduledQueueOpen, setScheduledQueueOpen] = React.useState(false);
  const [scheduledCounts, setScheduledCounts] = React.useState({
    pending: 0,
    failed: 0,
  });
  const [scheduleSuccessNotice, setScheduleSuccessNotice] = React.useState<
    string | null
  >(null);
  const localTimeZoneLabel = React.useMemo(() => getLocalTimeZoneLabel(), []);
  const scheduledTotalCount = scheduledCounts.pending + scheduledCounts.failed;

  const refreshScheduledCounts = React.useCallback(async () => {
    if (!userId) {
      setScheduledCounts({ pending: 0, failed: 0 });
      return;
    }
    try {
      const res = await api.listScheduledPosts({ status: 'all', limit: 1 });
      setScheduledCounts(res.counts);
    } catch {
      // Non-blocking background count fetch
    }
  }, [userId]);

  React.useEffect(() => {
    void refreshScheduledCounts();
  }, [refreshScheduledCounts]);

  // Defensive fallback: if thread mode is entered while schedule is active (e.g. draft restore),
  // preserve the previous schedule for one-click recovery instead of silently clearing it.
  React.useEffect(() => {
    if (isThreadMode && scheduleEnabled) {
      setSuspendedSchedule(
        (prev) =>
          prev ?? {
            scheduledAtLocal,
            editingScheduledId,
          },
      );
      setScheduleEnabled(false);
      setEditingScheduledId(null);
    }
  }, [isThreadMode, scheduleEnabled, scheduledAtLocal, editingScheduledId]);

  const handleToggleSchedule = () => {
    if (isThreadMode) {
      setError('串联动态暂不支持定时发布，请切回单条动态后再预约');
      return;
    }
    setError(null);
    setScheduleSuccessNotice(null);
    setSuspendedSchedule(null);
    if (!scheduleEnabled) {
      setScheduledAtLocal(toDateTimeLocalValue(getDefaultScheduledDate()));
      setScheduleEnabled(true);
    } else {
      handleDisableSchedule();
    }
  };

  const exitScheduledEditSessionRef = React.useRef<() => void>(() => undefined);

  const handleDisableSchedule = () => {
    if (draftStateRef.current.editingScheduledId) {
      exitScheduledEditSessionRef.current();
      return;
    }
    setScheduleEnabled(false);
    setEditingScheduledId(null);
    setSuspendedSchedule(null);
  };

  const handleRestoreSuspendedSchedule = () => {
    if (!suspendedSchedule) return;
    const extras = threadPosts.slice(1);
    for (const extra of extras) {
      threadQueues.disposePost(extra.id);
    }
    const primaryPost = threadPosts[0] ?? createComposerPostItem('', []);
    setThreadPosts([primaryPost]);
    setActivePostIndex(0);
    setScheduledAtLocal(suspendedSchedule.scheduledAtLocal);
    draftStateRef.current.editingScheduledId =
      suspendedSchedule.editingScheduledId;
    setEditingScheduledId(suspendedSchedule.editingScheduledId);
    setScheduleEnabled(true);
    setSuspendedSchedule(null);
    setError(null);
  };
  const [resolvedMentionLookup, setResolvedMentionLookup] = React.useState<
    Map<string, MentionCandidateItem>
  >(() => createInitialMentionLookup());

  const textareaRef = React.useRef<HTMLTextAreaElement | null>(null);
  const backdropRef = React.useRef<HTMLDivElement | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const dragDepthRef = React.useRef(0);
  const isHandlingPasteRef = React.useRef(false);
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
    userId,
    isMultiDraftMode,
    draftKey,
    activeDraftId,
    editingScheduledId,
    threadPosts,
    activePostIndex: safeActiveIndex,
    visibility,
    defaultVisibility,
    replyPolicy,
    quotePolicy,
  });
  draftStateRef.current = {
    userId,
    isMultiDraftMode,
    draftKey,
    activeDraftId,
    editingScheduledId,
    threadPosts,
    activePostIndex: safeActiveIndex,
    visibility,
    defaultVisibility,
    replyPolicy,
    quotePolicy,
  };

  const { disposeAll: disposeAllQueues } = threadQueues;

  const applyDraftFields = React.useCallback(
    (draft: PostDraft | null) => {
      disposeAllQueues();
      if (!draft) {
        setThreadPosts([createComposerPostItem('', [])]);
        setActivePostIndex(0);
        setVisibility(
          isQuotingFollowersOnly
            ? 'followers'
            : getDefaultPostVisibility(userId),
        );
        setReplyPolicy('everyone');
        setQuotePolicy('everyone');
        return;
      }
      const { posts, activeIndex } = createComposerPostsFromDraft(draft);
      setThreadPosts(posts);
      setActivePostIndex(activeIndex);
      setVisibility(
        isQuotingFollowersOnly
          ? 'followers'
          : (draft.visibility ?? getDefaultPostVisibility(userId)),
      );
      setReplyPolicy(draft.replyPolicy ?? 'everyone');
      setQuotePolicy(draft.quotePolicy ?? 'everyone');
    },
    [disposeAllQueues, isQuotingFollowersOnly, userId],
  );

  const buildDraftPayloadFromRef = React.useCallback((): PostDraftInput => {
    const s = draftStateRef.current;
    const primary = s.threadPosts[0] ?? createComposerPostItem();
    return {
      content: primary.content,
      dismissedImageUrls: primary.dismissedImageUrls,
      posts: s.threadPosts.map((p) => ({
        content: p.content,
        dismissedImageUrls: p.dismissedImageUrls,
        poll: p.pollEnabled
          ? {
              enabled: true,
              options: p.pollOptions.map((o) => o.label),
              multiple: p.pollMultiple,
              durationSeconds: p.pollDurationSeconds,
            }
          : undefined,
        cwEnabled: p.cwEnabled,
        contentWarning: p.cwEnabled ? p.contentWarning : '',
        isSensitive: p.isSensitive,
      })),
      activeIndex: s.activePostIndex,
      poll: primary.pollEnabled
        ? {
            enabled: true,
            options: primary.pollOptions.map((o) => o.label),
            multiple: primary.pollMultiple,
            durationSeconds: primary.pollDurationSeconds,
          }
        : undefined,
      cwEnabled: primary.cwEnabled,
      contentWarning: primary.cwEnabled ? primary.contentWarning : '',
      isSensitive: primary.isSensitive,
      visibility: s.visibility,
      replyPolicy: s.replyPolicy,
      quotePolicy: s.quotePolicy,
    };
  }, []);

  const cancelPendingDraftSave = React.useCallback(() => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
  }, []);

  const cancelPendingCloudSync = React.useCallback(() => {
    if (cloudSyncTimerRef.current !== null) {
      window.clearTimeout(cloudSyncTimerRef.current);
      cloudSyncTimerRef.current = null;
    }
  }, []);

  const clearConflictForDraftId = React.useCallback((targetDraftId: string) => {
    setConflictsByDraftId((prev) => {
      if (!(targetDraftId in prev)) return prev;
      const next = { ...prev };
      delete next[targetDraftId];
      return next;
    });
  }, []);

  const mergeConflictsIntoMap = React.useCallback(
    (conflicts: DraftConflictInfo[]) => {
      if (conflicts.length === 0) return;
      setConflictsByDraftId((prev) => {
        const next = { ...prev };
        for (const item of conflicts) {
          next[item.draftId] = item;
        }
        return next;
      });
    },
    [],
  );

  const deleteCloudDraftFireAndForget = React.useCallback(
    (
      targetUserId: string | null | undefined,
      targetDraftId: string | null | undefined,
    ) => {
      if (!targetDraftId) return;
      if (targetUserId) {
        addPendingCloudDeleteId(targetUserId, targetDraftId);
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return;
      }
      pendingCloudDeletesRef.current.add(targetDraftId);
      void api
        .deleteDraft(targetDraftId)
        .then(() => {
          if (targetUserId) {
            removePendingCloudDeleteId(targetUserId, targetDraftId);
          }
        })
        .catch((err) => {
          if (targetUserId && err instanceof ApiError && err.status === 404) {
            removePendingCloudDeleteId(targetUserId, targetDraftId);
          }
        })
        .finally(() => {
          pendingCloudDeletesRef.current.delete(targetDraftId);
        });
    },
    [],
  );

  const scheduleCloudDraftSyncRef = React.useRef<
    (targetUserId: string, targetDraftId: string) => void
  >(() => undefined);

  const syncDraftToCloudNow = React.useCallback(
    async (targetUserId: string | null, targetDraftId: string | null) => {
      if (!targetUserId || !targetDraftId) return;
      if (cloudSyncInFlightRef.current.has(targetDraftId)) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        if (isMountedRef.current && latestUserIdRef.current === targetUserId) {
          setCloudSyncStatus('local_only');
          setCloudSyncError(createOfflineDraftSyncError());
        }
        return;
      }

      cloudSyncInFlightRef.current.add(targetDraftId);
      if (isMountedRef.current && latestUserIdRef.current === targetUserId) {
        setCloudSyncStatus('syncing');
        setCloudSyncError(null);
      }

      try {
        const res = await pushLocalDraftToCloud(targetUserId, targetDraftId, {
          sourceId: instanceId,
        });
        if (!isMountedRef.current || latestUserIdRef.current !== targetUserId) {
          return;
        }
        setSavedDrafts(res.store.drafts);
        if (res.outcome === 'synced') {
          clearConflictForDraftId(targetDraftId);
          setCloudSyncError(null);
          if (res.needsFollowupSync) {
            scheduleCloudDraftSyncRef.current(targetUserId, targetDraftId);
          } else {
            setCloudSyncStatus('synced');
          }
        } else if (res.outcome === 'conflict') {
          mergeConflictsIntoMap([res.conflict]);
          setCloudSyncError(null);
          if (draftStateRef.current.activeDraftId === targetDraftId) {
            setCloudSyncStatus('conflict');
          }
        } else if (res.outcome === 'local_only') {
          setCloudSyncStatus('local_only');
          setCloudSyncError(res.error);
        } else if (res.outcome === 'skipped') {
          setCloudSyncStatus('idle');
        }
      } finally {
        cloudSyncInFlightRef.current.delete(targetDraftId);
      }
    },
    [instanceId, clearConflictForDraftId, mergeConflictsIntoMap],
  );

  const scheduleCloudDraftSync = React.useCallback(
    (targetUserId: string | null, targetDraftId: string | null) => {
      cancelPendingCloudSync();
      if (!targetUserId || !targetDraftId) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setCloudSyncStatus('local_only');
        setCloudSyncError(createOfflineDraftSyncError());
        return;
      }
      cloudSyncTimerRef.current = window.setTimeout(() => {
        cloudSyncTimerRef.current = null;
        void syncDraftToCloudNow(targetUserId, targetDraftId);
      }, CLOUD_DRAFT_SYNC_DEBOUNCE_MS);
    },
    [cancelPendingCloudSync, syncDraftToCloudNow],
  );

  scheduleCloudDraftSyncRef.current = scheduleCloudDraftSync;

  const resetPostQueue = threadQueues.resetPost;
  const getPostQueueItems = threadQueues.getItems;

  const persistDraftNow = React.useCallback(
    (forceEvenWithoutTimer = false): boolean => {
      if (draftStateRef.current.editingScheduledId) {
        if (saveTimerRef.current !== null) {
          window.clearTimeout(saveTimerRef.current);
          saveTimerRef.current = null;
        }
        return true;
      }
      if (!forceEvenWithoutTimer && saveTimerRef.current === null) {
        return true;
      }
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }

      const s = draftStateRef.current;
      const payload = buildDraftPayloadFromRef();
      const primary = s.threadPosts[0];
      const hasExtraConfig = hasExtraComposerConfig(
        s.threadPosts,
        s.visibility,
        s.defaultVisibility,
        s.replyPolicy,
        s.quotePolicy,
      );

      if (
        s.threadPosts.length === 1 &&
        autoPrefilledTextRef.current !== null &&
        primary?.content === autoPrefilledTextRef.current &&
        !hasExtraConfig
      ) {
        return true;
      }

      if (!s.draftKey) {
        return !hasPostDraftContent(payload, s.defaultVisibility);
      }

      if (!hasPostDraftContent(payload, s.defaultVisibility)) {
        if (s.isMultiDraftMode && s.userId) {
          if (s.activeDraftId) {
            const deletedId = s.activeDraftId;
            const res = deletePostDraftFromList(
              s.userId,
              deletedId,
              instanceId,
            );
            cancelPendingCloudSync();
            deleteCloudDraftFireAndForget(s.userId, deletedId);
            draftStateRef.current.activeDraftId = null;
            setActiveDraftId(null);
            setSavedDrafts(res.store.drafts);
            clearConflictForDraftId(deletedId);
            setDraftSaveFailed(false);
            return res.ok;
          }
          clearPostDraft(s.draftKey, instanceId);
          setDraftSaveFailed(false);
          return true;
        }
        const cleared = clearPostDraft(s.draftKey, instanceId);
        setDraftSaveFailed(false);
        return cleared;
      }

      if (s.isMultiDraftMode && s.userId) {
        const res = savePostDraftToList(s.userId, payload, {
          draftId: s.activeDraftId,
          sourceId: instanceId,
        });
        if (res.draft) {
          draftStateRef.current.activeDraftId = res.draft.id;
          setActiveDraftId(res.draft.id);
          if (res.ok) {
            if (forceEvenWithoutTimer) {
              cancelPendingCloudSync();
              void syncDraftToCloudNow(s.userId, res.draft.id);
            } else {
              scheduleCloudDraftSync(s.userId, res.draft.id);
            }
          }
        }
        setSavedDrafts(res.store.drafts);
        setDraftSaveFailed(!res.ok);
        return res.ok;
      }

      const ok = writePostDraft(s.draftKey, payload, instanceId);
      setDraftSaveFailed(!ok);
      return ok;
    },
    [
      instanceId,
      buildDraftPayloadFromRef,
      cancelPendingCloudSync,
      clearConflictForDraftId,
      deleteCloudDraftFireAndForget,
      scheduleCloudDraftSync,
      syncDraftToCloudNow,
    ],
  );

  const restoreStashedDraftOrReset = React.useCallback(() => {
    const stashed = stashedDraftContextRef.current;
    stashedDraftContextRef.current = null;
    setStashedDraftContext(null);
    skipNextPersistRef.current = true;
    autoPrefilledTextRef.current = null;
    setLanguage(
      resolveInitialComposerLanguage({
        id: userId,
        defaultPostLanguage,
      }),
    );

    if (stashed?.mode === 'multi' && isMultiDraftMode && userId) {
      const store = readPostDraftList(userId);
      const target = store.drafts.find((d) => d.id === stashed.draftId) ?? null;
      if (target) {
        const res = switchActivePostDraft(userId, target.id, instanceId);
        draftStateRef.current.activeDraftId = target.id;
        setActiveDraftId(target.id);
        setSavedDrafts(res.store.drafts);
        applyDraftFields(res.draft ?? target);
        setRestoredDraft(true);
        setDraftSaveFailed(false);
        setDraftActionNotice(null);
        return;
      }
      setSavedDrafts(store.drafts);
    } else if (
      stashed?.mode === 'single' &&
      !isMultiDraftMode &&
      stashed.draftKey === draftKey
    ) {
      const saved = readPostDraft(draftKey);
      if (saved) {
        applyDraftFields(saved);
        setRestoredDraft(true);
        setDraftSaveFailed(false);
        setDraftActionNotice(null);
        return;
      }
    }

    draftStateRef.current.activeDraftId = null;
    setActiveDraftId(null);
    applyDraftFields(null);
    setRestoredDraft(false);
    setDraftSaveFailed(false);
    setDraftActionNotice(null);
  }, [
    userId,
    defaultPostLanguage,
    isMultiDraftMode,
    draftKey,
    instanceId,
    applyDraftFields,
  ]);

  const exitScheduledEditSession = React.useCallback(() => {
    cancelPendingDraftSave();
    skipNextPersistRef.current = true;
    draftStateRef.current.editingScheduledId = null;
    setEditingScheduledId(null);
    setScheduleEnabled(false);
    setSuspendedSchedule(null);
    setRestoredQuotedPost(null);
    setPublishSettingsOpen(false);
    setError(null);
    setScheduleSuccessNotice(null);
    restoreStashedDraftOrReset();
    textareaRef.current?.focus();
  }, [cancelPendingDraftSave, restoreStashedDraftOrReset]);

  exitScheduledEditSessionRef.current = exitScheduledEditSession;

  const handleEditScheduledItem = React.useCallback(
    (item: ScheduledPostItem) => {
      const hasInProgressUploads = threadPostsRef.current.some((postItem) =>
        getPostQueueItems(postItem.id).some(
          (img) =>
            img.status === 'compressing' ||
            img.status === 'queued' ||
            img.status === 'uploading',
        ),
      );
      if (hasInProgressUploads) {
        setError(
          '当前草稿有媒体正在上传，请等待上传完成或先取消上传后再编辑定时动态',
        );
        return;
      }

      if (!draftStateRef.current.editingScheduledId) {
        const s = draftStateRef.current;
        const payload = buildDraftPayloadFromRef();
        const primary = s.threadPosts[0];
        const hasExtraConfig = hasExtraComposerConfig(
          s.threadPosts,
          s.visibility,
          s.defaultVisibility,
          s.replyPolicy,
          s.quotePolicy,
        );
        const isUnmodifiedPrefill =
          s.threadPosts.length === 1 &&
          autoPrefilledTextRef.current !== null &&
          primary?.content === autoPrefilledTextRef.current &&
          !hasExtraConfig;

        if (
          !isUnmodifiedPrefill &&
          hasPostDraftContent(payload, s.defaultVisibility)
        ) {
          persistDraftNow(true);
          const flushedDraftId = draftStateRef.current.activeDraftId;
          if (s.isMultiDraftMode && s.userId && flushedDraftId) {
            const nextStashed = {
              mode: 'multi' as const,
              draftId: flushedDraftId,
            };
            stashedDraftContextRef.current = nextStashed;
            setStashedDraftContext(nextStashed);
          } else if (!s.isMultiDraftMode && s.draftKey) {
            const nextStashed = {
              mode: 'single' as const,
              draftKey: s.draftKey,
            };
            stashedDraftContextRef.current = nextStashed;
            setStashedDraftContext(nextStashed);
          } else {
            stashedDraftContextRef.current = null;
            setStashedDraftContext(null);
          }
        } else {
          cancelPendingDraftSave();
          stashedDraftContextRef.current = null;
          setStashedDraftContext(null);
        }

        draftStateRef.current.activeDraftId = null;
        setActiveDraftId(null);
      } else {
        cancelPendingDraftSave();
      }

      draftStateRef.current.editingScheduledId = item.id;
      skipNextPersistRef.current = true;
      autoPrefilledTextRef.current = null;
      const pollOpts =
        item.poll && item.poll.options.length >= MIN_POLL_OPTIONS
          ? item.poll.options.map((label) => createPollOption(label))
          : createInitialPollOptions();
      const singlePost: ComposerPostItem = {
        ...createComposerPostItem(item.content, []),
        cwEnabled: Boolean(item.contentWarning),
        contentWarning: item.contentWarning || '',
        isSensitive: Boolean(item.isSensitive),
        sensitiveManualOverride: Boolean(item.isSensitive),
        pollEnabled: Boolean(item.poll),
        pollOptions: pollOpts,
        pollMultiple: Boolean(item.poll?.multiple),
        pollDurationSeconds: item.poll?.durationSeconds ?? 86400,
      };
      const restoredImages: InitialMediaImage[] =
        item.images.length > 0
          ? item.images.map((img) => {
              const focus = normalizeImageFocus(img.focus);
              return {
                url: img.url,
                alt: img.alt || '',
                ...(focus && !isDefaultImageFocus(focus) ? { focus } : {}),
              };
            })
          : item.imageUrl
            ? [{ url: item.imageUrl, alt: '' }]
            : [];
      disposeAllQueues();
      if (restoredImages.length > 0) {
        resetPostQueue(singlePost.id, restoredImages);
      }
      setThreadPosts([singlePost]);
      setActivePostIndex(0);
      setRestoredQuotedPost(item.quotedPost ?? null);
      setVisibility(item.visibility);
      setReplyPolicy(item.replyPolicy);
      setQuotePolicy(item.quotePolicy ?? 'everyone');
      setLanguage(item.language ?? '');
      setEditingScheduledId(item.id);
      setScheduleEnabled(true);
      setSuspendedSchedule(null);
      setRestoredDraft(false);
      setDraftsPanelOpen(false);
      setPublishSettingsOpen(true);
      const existingMs = Date.parse(item.scheduledAt);
      const nextDate =
        Number.isFinite(existingMs) && existingMs > Date.now() + 5 * 60 * 1000
          ? new Date(existingMs)
          : getDefaultScheduledDate();
      setScheduledAtLocal(toDateTimeLocalValue(nextDate));
      setError(null);
      setScheduleSuccessNotice(null);
      textareaRef.current?.focus();
    },
    [
      getPostQueueItems,
      buildDraftPayloadFromRef,
      persistDraftNow,
      cancelPendingDraftSave,
      disposeAllQueues,
      resetPostQueue,
    ],
  );

  const flushPendingDraftSave = React.useCallback(() => {
    void persistDraftNow(false);
  }, [persistDraftNow]);

  React.useLayoutEffect(() => {
    void content;
    void safeActiveIndex;
    if (pendingCaretRef.current !== null && textareaRef.current) {
      const pos = pendingCaretRef.current;
      pendingCaretRef.current = null;
      textareaRef.current.focus();
      textareaRef.current.setSelectionRange(pos, pos);
    }
  }, [content, safeActiveIndex]);

  // Reload draft cleanly when user changes (login/logout/switch) or quote target changes
  React.useEffect(() => {
    if (prevDraftKeyRef.current === draftKey) return;
    flushPendingDraftSave();
    prevDraftKeyRef.current = draftKey;
    skipNextPersistRef.current = true;
    draftStateRef.current.editingScheduledId = null;
    setEditingScheduledId(null);
    setScheduleEnabled(false);
    setSuspendedSchedule(null);
    setRestoredQuotedPost(null);
    stashedDraftContextRef.current = null;
    setStashedDraftContext(null);
    setDraftsPanelOpen(false);
    setDraftSaveFailed(false);
    setDraftActionNotice(null);

    let saved: PostDraft | null = null;
    if (isMultiDraftMode && userId) {
      const store = readPostDraftList(userId);
      setSavedDrafts(store.drafts);
      const active = store.activeDraftId
        ? (store.drafts.find((d) => d.id === store.activeDraftId) ?? null)
        : null;
      saved = active;
      setActiveDraftId(active?.id ?? null);
    } else {
      setSavedDrafts([]);
      setActiveDraftId(null);
      saved = readPostDraft(draftKey);
    }

    if (saved) {
      autoPrefilledTextRef.current = null;
      applyDraftFields(saved);
      setRestoredDraft(true);
    } else if (draftKey && initialTagPrefix) {
      autoPrefilledTextRef.current = initialTagPrefix;
      setThreadPosts([createComposerPostItem(initialTagPrefix, [])]);
      setActivePostIndex(0);
      setVisibility(
        isQuotingFollowersOnly ? 'followers' : getDefaultPostVisibility(userId),
      );
      setReplyPolicy('everyone');
      setQuotePolicy('everyone');
      setRestoredDraft(false);
      if (autoFocus) {
        pendingCaretRef.current = initialTagPrefix.length;
      }
    } else {
      autoPrefilledTextRef.current = null;
      applyDraftFields(null);
      setRestoredDraft(false);
    }
    setError(null);
  }, [
    draftKey,
    userId,
    isMultiDraftMode,
    isQuotingFollowersOnly,
    initialTagPrefix,
    autoFocus,
    flushPendingDraftSave,
    applyDraftFields,
  ]);

  // Update auto-prefilled topic tag when active topic changes and user has not typed custom text
  React.useEffect(() => {
    if (prevInitialTagPrefixRef.current === initialTagPrefix) return;
    prevInitialTagPrefixRef.current = initialTagPrefix;
    if (draftStateRef.current.editingScheduledId) return;

    const currentPosts = threadPostsRef.current;
    const hasExtraConfig = hasExtraComposerConfig(
      currentPosts,
      visibility,
      defaultVisibility,
      replyPolicy,
      quotePolicy,
    );
    const isEmptyOrUnmodifiedPrefill =
      !hasExtraConfig &&
      currentPosts.length === 1 &&
      (currentPosts[0].content.trim().length === 0 ||
        (autoPrefilledTextRef.current !== null &&
          currentPosts[0].content === autoPrefilledTextRef.current));

    if (!isEmptyOrUnmodifiedPrefill) return;

    cancelPendingDraftSave();
    skipNextPersistRef.current = true;
    autoPrefilledTextRef.current = initialTagPrefix || null;
    updatePostAtIndex(0, (prev) => ({ ...prev, content: initialTagPrefix }));
    setRestoredDraft(false);
    if (
      initialTagPrefix &&
      (autoFocus ||
        (textareaRef.current && document.activeElement === textareaRef.current))
    ) {
      pendingCaretRef.current = initialTagPrefix.length;
    }
  }, [
    initialTagPrefix,
    visibility,
    defaultVisibility,
    replyPolicy,
    quotePolicy,
    autoFocus,
    cancelPendingDraftSave,
    updatePostAtIndex,
  ]);

  const draftSignature = React.useMemo(
    () =>
      JSON.stringify({
        activeIndex: safeActiveIndex,
        visibility,
        replyPolicy,
        quotePolicy,
        posts: threadPosts.map((p) => ({
          content: p.content,
          dismissedImageUrls: p.dismissedImageUrls,
          pollEnabled: p.pollEnabled,
          pollOptions: p.pollOptions.map((o) => o.label),
          pollMultiple: p.pollMultiple,
          pollDurationSeconds: p.pollDurationSeconds,
          cwEnabled: p.cwEnabled,
          contentWarning: p.cwEnabled ? p.contentWarning : '',
          isSensitive: p.isSensitive,
        })),
      }),
    [threadPosts, safeActiveIndex, visibility, replyPolicy, quotePolicy],
  );

  // Debounced autosave to localStorage
  React.useEffect(() => {
    void draftSignature;
    if (isFirstPersistRenderRef.current) {
      isFirstPersistRenderRef.current = false;
      return;
    }
    if (editingScheduledId || draftStateRef.current.editingScheduledId) {
      cancelPendingDraftSave();
      skipNextPersistRef.current = false;
      return;
    }
    if (skipNextPersistRef.current) {
      skipNextPersistRef.current = false;
      return;
    }
    if (!draftKey) return;

    const latestPosts = threadPostsRef.current;
    const hasExtraConfig = hasExtraComposerConfig(
      latestPosts,
      visibility,
      defaultVisibility,
      replyPolicy,
      quotePolicy,
    );

    if (
      latestPosts.length === 1 &&
      autoPrefilledTextRef.current !== null &&
      latestPosts[0].content === autoPrefilledTextRef.current &&
      !hasExtraConfig
    ) {
      return;
    }

    autoPrefilledTextRef.current = null;

    const currentPayload = buildDraftPayloadFromRef();
    if (!hasPostDraftContent(currentPayload, defaultVisibility)) {
      cancelPendingDraftSave();
      setRestoredDraft(false);
      setDraftSaveFailed(false);
      if (isMultiDraftMode && userId) {
        if (activeDraftId) {
          const deletedId = activeDraftId;
          const res = deletePostDraftFromList(userId, deletedId, instanceId);
          cancelPendingCloudSync();
          deleteCloudDraftFireAndForget(userId, deletedId);
          setActiveDraftId(null);
          setSavedDrafts(res.store.drafts);
          clearConflictForDraftId(deletedId);
        } else {
          clearPostDraft(draftKey, instanceId);
        }
      } else {
        clearPostDraft(draftKey, instanceId);
      }
      return;
    }

    cancelPendingDraftSave();
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      if (draftStateRef.current.editingScheduledId) return;
      const latestPayload = buildDraftPayloadFromRef();
      if (isMultiDraftMode && userId) {
        const res = savePostDraftToList(userId, latestPayload, {
          draftId: draftStateRef.current.activeDraftId,
          sourceId: instanceId,
        });
        if (res.draft) {
          draftStateRef.current.activeDraftId = res.draft.id;
          setActiveDraftId(res.draft.id);
          if (res.ok) {
            scheduleCloudDraftSync(userId, res.draft.id);
          }
        }
        setSavedDrafts(res.store.drafts);
        setDraftSaveFailed(!res.ok);
      } else {
        const ok = writePostDraft(draftKey, latestPayload, instanceId);
        setDraftSaveFailed(!ok);
      }
    }, DRAFT_SAVE_DEBOUNCE_MS);

    return () => {
      // Do not clear here if unmount flush will run; unmount cleanup handles flush
    };
  }, [
    draftKey,
    userId,
    isMultiDraftMode,
    activeDraftId,
    editingScheduledId,
    visibility,
    defaultVisibility,
    replyPolicy,
    quotePolicy,
    draftSignature,
    instanceId,
    cancelPendingDraftSave,
    cancelPendingCloudSync,
    clearConflictForDraftId,
    deleteCloudDraftFireAndForget,
    scheduleCloudDraftSync,
    buildDraftPayloadFromRef,
  ]);

  // Track mount lifecycle and flush any pending debounced draft on pagehide/unmount
  React.useEffect(() => {
    isMountedRef.current = true;
    const handlePageHide = () => {
      flushPendingDraftSave();
    };
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      isMountedRef.current = false;
      window.removeEventListener('pagehide', handlePageHide);
      cancelPendingCloudSync();
      flushPendingDraftSave();
    };
  }, [flushPendingDraftSave, cancelPendingCloudSync]);

  // Bootstrap cloud drafts (initial fetch + one-time silent migration of local drafts)
  React.useEffect(() => {
    setConflictsByDraftId({});
    setCloudSyncError(null);
    if (!isMultiDraftMode || !userId) {
      setCloudSyncStatus('idle');
      return;
    }

    let cancelled = false;
    const isOfflineNow =
      typeof navigator !== 'undefined' && navigator.onLine === false;
    setCloudSyncStatus(isOfflineNow ? 'local_only' : 'syncing');
    if (isOfflineNow) {
      setCloudSyncError(createOfflineDraftSyncError());
    }

    void (async () => {
      const boot = await bootstrapCloudDrafts(userId, {
        sourceId: instanceId,
        deletedIds: pendingCloudDeletesRef.current,
      });
      if (cancelled || !isMountedRef.current) return;
      setSavedDrafts(boot.store.drafts);
      setCloudSyncStatus(boot.status);
      setCloudSyncError(boot.error ?? null);

      if (boot.ok) {
        const flushed = await flushPendingLocalDraftsToCloud(userId, {
          sourceId: instanceId,
        });
        if (cancelled || !isMountedRef.current) return;
        setSavedDrafts(flushed.store.drafts);
        mergeConflictsIntoMap(flushed.conflicts);
        const currentActiveId = draftStateRef.current.activeDraftId;
        const activeHasConflict = Boolean(
          currentActiveId &&
            flushed.conflicts.some((c) => c.draftId === currentActiveId),
        );
        if (activeHasConflict) {
          setCloudSyncStatus('conflict');
          setCloudSyncError(null);
        } else if (flushed.failedCount > 0) {
          setCloudSyncStatus('local_only');
          setCloudSyncError(flushed.lastError);
        } else {
          setCloudSyncStatus('synced');
          setCloudSyncError(null);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isMultiDraftMode, userId, instanceId, mergeConflictsIntoMap]);

  // Sync pending drafts when network reconnects or window regains focus
  React.useEffect(() => {
    if (!isMultiDraftMode || !userId) return;

    const handleOffline = () => {
      setCloudSyncStatus((prev) => (prev === 'conflict' ? prev : 'local_only'));
      setCloudSyncError(createOfflineDraftSyncError());
    };

    const handleReconnectOrFocus = () => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return;
      }
      void (async () => {
        const deleted = await flushPendingCloudDeletes(userId);
        if (!isMountedRef.current || latestUserIdRef.current !== userId) return;

        const flushed = await flushPendingLocalDraftsToCloud(userId, {
          sourceId: instanceId,
        });
        if (!isMountedRef.current || latestUserIdRef.current !== userId) return;
        setSavedDrafts(flushed.store.drafts);
        mergeConflictsIntoMap(flushed.conflicts);
        const currentActiveId = draftStateRef.current.activeDraftId;
        const activeHasConflict = Boolean(
          currentActiveId &&
            flushed.conflicts.some((c) => c.draftId === currentActiveId),
        );
        if (activeHasConflict) {
          setCloudSyncStatus('conflict');
          setCloudSyncError(null);
        } else if (flushed.failedCount > 0) {
          setCloudSyncStatus('local_only');
          setCloudSyncError(flushed.lastError);
        } else if (deleted.failedIds.length > 0) {
          setCloudSyncStatus('local_only');
          setCloudSyncError(deleted.lastError);
        } else if (flushed.syncedCount > 0 || deleted.deletedIds.length > 0) {
          setCloudSyncStatus('synced');
          setCloudSyncError(null);
        }
      })();
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleReconnectOrFocus);
    window.addEventListener('focus', handleReconnectOrFocus);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleReconnectOrFocus);
      window.removeEventListener('focus', handleReconnectOrFocus);
    };
  }, [isMultiDraftMode, userId, instanceId, mergeConflictsIntoMap]);

  // Keep simultaneously mounted composers (inline + dialog) and other tabs synchronized
  React.useEffect(() => {
    if (!draftKey) return;

    const syncComposerFromDraft = (
      draft: PostDraft | null,
      nextDraftId?: string | null,
      nextDrafts?: SavedPostDraft[],
    ) => {
      if (draftStateRef.current.editingScheduledId) {
        if (Array.isArray(nextDrafts)) {
          setSavedDrafts(nextDrafts);
        }
        return;
      }
      cancelPendingDraftSave();
      skipNextPersistRef.current = true;
      autoPrefilledTextRef.current = null;
      if (Array.isArray(nextDrafts)) {
        setSavedDrafts(nextDrafts);
      }
      if (nextDraftId !== undefined) {
        draftStateRef.current.activeDraftId = nextDraftId;
        setActiveDraftId(nextDraftId);
      }
      if (!draft) {
        applyDraftFields(null);
        setRestoredDraft(false);
        setDraftSaveFailed(false);
        return;
      }

      const syncedPosts =
        draft.posts && draft.posts.length > 0
          ? draft.posts.map((p, idx) => {
              const existing = threadPostsRef.current[idx];
              const itemConfig = resolveDraftItemConfig(p, draft, idx);
              const base = existing
                ? {
                    ...existing,
                    content: p.content,
                    dismissedImageUrls: p.dismissedImageUrls,
                  }
                : createComposerPostItem(p.content, p.dismissedImageUrls);
              return {
                ...base,
                pollEnabled: Boolean(itemConfig.poll?.enabled),
                pollOptions: createPollOptionsFromDraft(itemConfig),
                pollMultiple: Boolean(itemConfig.poll?.multiple),
                pollDurationSeconds: itemConfig.poll?.durationSeconds ?? 86400,
                cwEnabled: Boolean(itemConfig.cwEnabled),
                contentWarning: itemConfig.contentWarning ?? '',
                isSensitive: Boolean(itemConfig.isSensitive),
                sensitiveManualOverride: true,
              };
            })
          : [
              {
                ...(threadPostsRef.current[0] ?? createComposerPostItem()),
                content: draft.content,
                dismissedImageUrls: draft.dismissedImageUrls,
                pollEnabled: Boolean(draft.poll?.enabled),
                pollOptions: createPollOptionsFromDraft(draft),
                pollMultiple: Boolean(draft.poll?.multiple),
                pollDurationSeconds: draft.poll?.durationSeconds ?? 86400,
                cwEnabled: Boolean(draft.cwEnabled),
                contentWarning: draft.contentWarning ?? '',
                isSensitive: Boolean(draft.isSensitive),
                sensitiveManualOverride: true,
              },
            ];
      setThreadPosts(syncedPosts);
      if (typeof draft.activeIndex === 'number') {
        setActivePostIndex(
          Math.max(0, Math.min(draft.activeIndex, syncedPosts.length - 1)),
        );
      }
      setVisibility(
        isQuotingFollowersOnly
          ? 'followers'
          : (draft.visibility ?? getDefaultPostVisibility(userId)),
      );
      setReplyPolicy(draft.replyPolicy ?? 'everyone');
      setQuotePolicy(draft.quotePolicy ?? 'everyone');
    };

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
      syncComposerFromDraft(detail.draft, detail.draftId, detail.drafts);
    };

    const handleStorageSync = (event: StorageEvent) => {
      if (isMultiDraftMode && userId) {
        const v2Key = getPostDraftsV2StorageKey(userId);
        if (event.key !== null && event.key !== v2Key) return;
        const store = readPostDraftList(userId);
        const active = store.activeDraftId
          ? (store.drafts.find((d) => d.id === store.activeDraftId) ?? null)
          : null;
        syncComposerFromDraft(active, active?.id ?? null, store.drafts);
        return;
      }
      if (event.key !== null && event.key !== draftKey) return;
      const nextDraft = readPostDraft(draftKey);
      syncComposerFromDraft(nextDraft);
    };

    window.addEventListener(POST_DRAFT_SYNC_EVENT, handleDraftSync);
    window.addEventListener('storage', handleStorageSync);
    return () => {
      window.removeEventListener(POST_DRAFT_SYNC_EVENT, handleDraftSync);
      window.removeEventListener('storage', handleStorageSync);
    };
  }, [
    draftKey,
    userId,
    isMultiDraftMode,
    isQuotingFollowersOnly,
    instanceId,
    cancelPendingDraftSave,
    applyDraftFields,
  ]);

  // Compute dirty state for close guard and beforeunload protection
  const cropOpen = Boolean(cropTargetId || focusTarget);
  const isProcessingMedia = Boolean(compressingImage || uploadingImages);
  const hasUnsavedLocalMedia = Boolean(hasLocalImage || isProcessingMedia);
  const isUnmodifiedTopicPrefill =
    threadPosts.length === 1 &&
    autoPrefilledTextRef.current !== null &&
    threadPosts[0].content === autoPrefilledTextRef.current;
  const hasTextContent =
    threadPosts.some((p) => p.content.trim().length > 0) &&
    !isUnmodifiedTopicPrefill;
  const hasPollConfig = threadPosts.some((p) => p.pollEnabled);
  const hasContentWarning = threadPosts.some(
    (p) => p.cwEnabled || p.contentWarning.trim().length > 0,
  );
  const hasSensitiveFlag = threadPosts.some((p) => p.isSensitive);
  const hasNonDefaultVisibility =
    !isQuotingFollowersOnly && visibility !== defaultVisibility;
  const hasNonDefaultReplyPolicy = replyPolicy !== 'everyone';
  const hasNonDefaultQuotePolicy = quotePolicy !== 'everyone';
  const hasDraftChanges =
    hasTextContent ||
    hasPollConfig ||
    hasContentWarning ||
    hasSensitiveFlag ||
    hasNonDefaultVisibility ||
    hasNonDefaultReplyPolicy ||
    hasNonDefaultQuotePolicy;

  const shouldGuardUnload =
    hasUnsavedLocalMedia || (draftSaveFailed && hasDraftChanges);
  React.useEffect(() => {
    if (!shouldGuardUnload) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [shouldGuardUnload]);

  // Notify parent dialog about unsaved media & draft state for close-interception guard
  React.useEffect(() => {
    onUnsavedMediaChange?.({
      hasLocalImage,
      compressingImage: isProcessingMedia,
      cropOpen,
      hasDraftChanges,
      hasTextContent,
      hasPollConfig,
      hasContentWarning,
      hasSensitiveFlag,
      hasNonDefaultVisibility,
      hasNonDefaultReplyPolicy,
      hasNonDefaultQuotePolicy,
      draftSaveFailed,
    });
  }, [
    onUnsavedMediaChange,
    hasLocalImage,
    isProcessingMedia,
    cropOpen,
    hasDraftChanges,
    hasTextContent,
    hasPollConfig,
    hasContentWarning,
    hasSensitiveFlag,
    hasNonDefaultVisibility,
    hasNonDefaultReplyPolicy,
    hasNonDefaultQuotePolicy,
    draftSaveFailed,
  ]);

  React.useEffect(() => {
    return () => {
      onUnsavedMediaChange?.({
        hasLocalImage: false,
        compressingImage: false,
        cropOpen: false,
        hasDraftChanges: false,
        hasTextContent: false,
        hasPollConfig: false,
        hasContentWarning: false,
        hasSensitiveFlag: false,
        hasNonDefaultVisibility: false,
        hasNonDefaultReplyPolicy: false,
        hasNonDefaultQuotePolicy: false,
        draftSaveFailed: false,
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
    if (!submitting && !uploadingImages && !hasFailedImages) {
      submitPostRef.current();
    }
  }, [submitting, uploadingImages, hasFailedImages]);

  const textareaId = compact ? 'inline-post-content' : 'dialog-post-content';

  const {
    syncTriggers: syncComposerAutocompleteTriggers,
    comboboxAriaProps,
    handleKeyDown: handleComposerKeyDown,
    handleKeyUp: handleComposerKeyUp,
    handleClick: handleComposerClick,
    handleBlur: handleComposerAutocompleteBlur,
    handleCompositionStart: handleComposerCompositionStart,
    handleCompositionEnd: handleComposerCompositionEnd,
    resetMentionState,
    resetHashtagState,
    mentionPopoverProps,
    hashtagPopoverProps,
  } = useDualAutocompleteTriggers({
    value: content,
    onChange: setContent,
    textareaRef,
    maxLength: 5000,
    hashtagDisabled: submitting,
    idPrefix: textareaId,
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

  const effectiveAutoImageUrl = pollEnabled ? '' : autoImageUrl;

  const activeFocusTarget = React.useMemo(() => {
    if (!focusTarget) return null;
    if (focusTarget.type === 'auto') {
      if (!effectiveAutoImageUrl) return null;
      return {
        type: 'auto' as const,
        imageSrc: effectiveAutoImageUrl,
        imageAlt: autoImageAlt.trim() || '配图预览',
        focus: autoImageFocus,
      };
    }
    const item = images.find((img) => img.id === focusTarget.id);
    if (!item) return null;
    return {
      type: 'queue' as const,
      id: item.id,
      imageSrc: item.previewUrl,
      imageAlt: item.alt.trim() || '配图预览',
      focus: item.focus,
    };
  }, [
    focusTarget,
    effectiveAutoImageUrl,
    autoImageAlt,
    autoImageFocus,
    images,
  ]);
  const hasComposerImages = images.length > 0 || Boolean(effectiveAutoImageUrl);

  React.useEffect(() => {
    if (!hasComposerImages) {
      if (activePost.isSensitive || activePost.sensitiveManualOverride) {
        updateActivePost((prev) => ({
          ...prev,
          isSensitive: false,
          sensitiveManualOverride: false,
        }));
      }
      return;
    }
    if (activePost.sensitiveManualOverride) {
      return;
    }
    const hasNonEmptyCw = cwEnabled && contentWarning.trim().length > 0;
    if (activePost.isSensitive !== hasNonEmptyCw) {
      setIsSensitive(hasNonEmptyCw);
    }
  }, [
    hasComposerImages,
    cwEnabled,
    contentWarning,
    activePost.isSensitive,
    activePost.sensitiveManualOverride,
    updateActivePost,
    setIsSensitive,
  ]);

  const resetForm = () => {
    const wasEditingScheduled = Boolean(
      draftStateRef.current.editingScheduledId,
    );
    cancelPendingDraftSave();
    skipNextPersistRef.current = true;
    autoPrefilledTextRef.current = null;
    setDraftSaveFailed(false);
    setDraftActionNotice(null);
    setDraftsPanelOpen(false);
    setImageNotice(null);
    setCropTargetId(null);
    setRestoredQuotedPost(null);
    setScheduleEnabled(false);
    draftStateRef.current.editingScheduledId = null;
    setEditingScheduledId(null);
    setSuspendedSchedule(null);
    setPublishSettingsOpen(false);
    dragDepthRef.current = 0;
    setIsDragging(false);
    setError(null);
    resetMentionState();
    resetHashtagState();

    if (wasEditingScheduled) {
      restoreStashedDraftOrReset();
      return;
    }

    applyDraftFields(null);
    setRestoredDraft(false);
    setVisibility(
      quotedPost?.visibility === 'followers'
        ? 'followers'
        : getDefaultPostVisibility(userId),
    );
    setLanguage(
      resolveInitialComposerLanguage({
        id: userId,
        defaultPostLanguage,
      }),
    );
    if (isMultiDraftMode && userId) {
      const currentActiveId = draftStateRef.current.activeDraftId;
      if (currentActiveId) {
        cancelPendingCloudSync();
        const res = deletePostDraftFromList(
          userId,
          currentActiveId,
          instanceId,
        );
        deleteCloudDraftFireAndForget(userId, currentActiveId);
        draftStateRef.current.activeDraftId = null;
        setActiveDraftId(null);
        setSavedDrafts(res.store.drafts);
        clearConflictForDraftId(currentActiveId);
      } else {
        clearPostDraft(draftKey, instanceId);
      }
    } else {
      clearPostDraft(draftKey, instanceId);
    }
  };

  const handleClearDraft = React.useCallback(() => {
    if (draftStateRef.current.editingScheduledId) {
      exitScheduledEditSession();
      return;
    }
    cancelPendingDraftSave();
    cancelPendingCloudSync();
    skipNextPersistRef.current = true;
    autoPrefilledTextRef.current = null;
    applyDraftFields(null);
    setRestoredDraft(false);
    setDraftSaveFailed(false);
    setDraftActionNotice(null);
    setRestoredQuotedPost(null);
    setSuspendedSchedule(null);
    setPublishSettingsOpen(false);
    setVisibility(
      quotedPost?.visibility === 'followers'
        ? 'followers'
        : getDefaultPostVisibility(userId),
    );
    setError(null);
    resetMentionState();
    resetHashtagState();
    if (isMultiDraftMode && userId) {
      const currentActiveId = draftStateRef.current.activeDraftId;
      if (currentActiveId) {
        const res = deletePostDraftFromList(
          userId,
          currentActiveId,
          instanceId,
        );
        deleteCloudDraftFireAndForget(userId, currentActiveId);
        clearConflictForDraftId(currentActiveId);
        setActiveDraftId(null);
        setSavedDrafts(res.store.drafts);
      } else {
        clearPostDraft(draftKey, instanceId);
      }
    } else {
      clearPostDraft(draftKey, instanceId);
    }
    pendingCaretRef.current = 0;
    textareaRef.current?.focus();
  }, [
    exitScheduledEditSession,
    cancelPendingDraftSave,
    cancelPendingCloudSync,
    clearConflictForDraftId,
    deleteCloudDraftFireAndForget,
    applyDraftFields,
    resetMentionState,
    resetHashtagState,
    quotedPost?.visibility,
    isMultiDraftMode,
    userId,
    instanceId,
    draftKey,
  ]);

  // Expose imperative flush/discard actions to parent ComposeDialog
  React.useEffect(() => {
    if (!draftActionsRef) return;
    draftActionsRef.current = {
      flushDraft: () => persistDraftNow(true),
      discardDraft: () => handleClearDraft(),
    };
    return () => {
      draftActionsRef.current = null;
    };
  }, [draftActionsRef, persistDraftNow, handleClearDraft]);

  const handleSaveAsNewDraft = () => {
    if (
      !isMultiDraftMode ||
      !userId ||
      !hasDraftChanges ||
      draftStateRef.current.editingScheduledId
    ) {
      return;
    }
    cancelPendingDraftSave();
    cancelPendingCloudSync();
    const payload = buildDraftPayloadFromRef();
    const res = savePostDraftToList(userId, payload, {
      createNew: true,
      sourceId: instanceId,
    });
    if (res.draft) {
      draftStateRef.current.activeDraftId = res.draft.id;
      setActiveDraftId(res.draft.id);
      void syncDraftToCloudNow(userId, res.draft.id);
    }
    setSavedDrafts(res.store.drafts);
    setDraftSaveFailed(!res.ok);
    setRestoredDraft(false);
    setDraftActionNotice(
      res.ok ? '已另存为新草稿' : '保存失败：当前浏览器存储受限',
    );
  };

  const handleSelectSavedDraft = (targetId: string) => {
    if (!isMultiDraftMode || !userId) return;
    if (
      !draftStateRef.current.editingScheduledId &&
      targetId === activeDraftId
    ) {
      setDraftsPanelOpen(false);
      return;
    }
    if (draftStateRef.current.editingScheduledId) {
      cancelPendingDraftSave();
      draftStateRef.current.editingScheduledId = null;
      setEditingScheduledId(null);
      setScheduleEnabled(false);
      setSuspendedSchedule(null);
      setRestoredQuotedPost(null);
      setPublishSettingsOpen(false);
      stashedDraftContextRef.current = null;
      setStashedDraftContext(null);
    } else if (hasDraftChanges) {
      // Flush current draft before switching
      persistDraftNow(true);
    } else {
      cancelPendingDraftSave();
    }
    const res = switchActivePostDraft(userId, targetId, instanceId);
    skipNextPersistRef.current = true;
    autoPrefilledTextRef.current = null;
    draftStateRef.current.activeDraftId = res.draft?.id ?? null;
    setActiveDraftId(res.draft?.id ?? null);
    setSavedDrafts(res.store.drafts);
    applyDraftFields(res.draft);
    setError(null);
    setRestoredDraft(Boolean(res.draft));
    setDraftSaveFailed(!res.ok);
    setDraftActionNotice(null);
    setDraftsPanelOpen(false);
    textareaRef.current?.focus();
  };

  const handleCreateBlankDraft = () => {
    if (!isMultiDraftMode || !userId) return;
    if (draftStateRef.current.editingScheduledId) {
      cancelPendingDraftSave();
      draftStateRef.current.editingScheduledId = null;
      setEditingScheduledId(null);
      setScheduleEnabled(false);
      setSuspendedSchedule(null);
      setRestoredQuotedPost(null);
      setPublishSettingsOpen(false);
      stashedDraftContextRef.current = null;
      setStashedDraftContext(null);
    } else if (hasDraftChanges) {
      persistDraftNow(true);
    } else {
      cancelPendingDraftSave();
    }
    const res = switchActivePostDraft(userId, null, instanceId);
    skipNextPersistRef.current = true;
    autoPrefilledTextRef.current = null;
    draftStateRef.current.activeDraftId = null;
    setActiveDraftId(null);
    setSavedDrafts(res.store.drafts);
    applyDraftFields(null);
    setError(null);
    setRestoredDraft(false);
    setDraftSaveFailed(!res.ok);
    setDraftActionNotice(null);
    setDraftsPanelOpen(false);
    textareaRef.current?.focus();
  };

  const handleDeleteSavedDraft = (targetId: string) => {
    if (!isMultiDraftMode || !userId) return;
    if (
      stashedDraftContextRef.current?.mode === 'multi' &&
      stashedDraftContextRef.current.draftId === targetId
    ) {
      stashedDraftContextRef.current = null;
      setStashedDraftContext(null);
    }
    const isTargetActive = targetId === activeDraftId;
    if (isTargetActive) {
      cancelPendingDraftSave();
      cancelPendingCloudSync();
      skipNextPersistRef.current = true;
      autoPrefilledTextRef.current = null;
    }
    const res = deletePostDraftFromList(userId, targetId, instanceId);
    deleteCloudDraftFireAndForget(userId, targetId);
    setSavedDrafts(res.store.drafts);
    setDraftSaveFailed(!res.ok);
    clearConflictForDraftId(targetId);
    if (res.deletedActive || isTargetActive) {
      setActiveDraftId(null);
      applyDraftFields(null);
      setRestoredDraft(false);
    }
    if (res.store.drafts.length === 0) {
      setDraftsPanelOpen(false);
    }
  };

  const activeDraftConflict = activeDraftId
    ? (conflictsByDraftId[activeDraftId] ?? null)
    : null;
  const backgroundConflictCount = Object.keys(conflictsByDraftId).filter(
    (id) => id !== activeDraftId,
  ).length;
  const effectiveCloudSyncStatus: DraftCloudSyncStatus = activeDraftConflict
    ? 'conflict'
    : cloudSyncStatus === 'conflict'
      ? 'synced'
      : cloudSyncStatus;

  const handleRetryCloudSync = async () => {
    if (!isMultiDraftMode || !userId || cloudSyncStatus === 'syncing') return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setCloudSyncStatus('local_only');
      setCloudSyncError(createOfflineDraftSyncError());
      return;
    }

    cancelPendingCloudSync();
    setCloudSyncStatus('syncing');
    setCloudSyncError(null);

    const deleted = await flushPendingCloudDeletes(userId);
    if (!isMountedRef.current || latestUserIdRef.current !== userId) return;

    if (saveTimerRef.current !== null && hasDraftChanges) {
      persistDraftNow(false);
    }

    const currentActiveId = draftStateRef.current.activeDraftId;
    let activeResult: Awaited<ReturnType<typeof pushLocalDraftToCloud>> | null =
      null;
    if (currentActiveId) {
      activeResult = await pushLocalDraftToCloud(userId, currentActiveId, {
        sourceId: instanceId,
      });
      if (!isMountedRef.current || latestUserIdRef.current !== userId) return;
      setSavedDrafts(activeResult.store.drafts);
      if (activeResult.outcome === 'synced') {
        clearConflictForDraftId(currentActiveId);
      } else if (activeResult.outcome === 'conflict') {
        mergeConflictsIntoMap([activeResult.conflict]);
      }
    }

    const flushed = await flushPendingLocalDraftsToCloud(userId, {
      sourceId: instanceId,
      excludeDraftId: currentActiveId,
    });
    if (!isMountedRef.current || latestUserIdRef.current !== userId) return;
    setSavedDrafts(flushed.store.drafts);
    mergeConflictsIntoMap(flushed.conflicts);

    if (activeResult?.outcome === 'conflict') {
      setCloudSyncStatus('conflict');
      setCloudSyncError(null);
      return;
    }
    if (activeResult?.outcome === 'local_only') {
      setCloudSyncStatus('local_only');
      setCloudSyncError(activeResult.error);
      return;
    }
    if (flushed.failedCount > 0) {
      setCloudSyncStatus('local_only');
      setCloudSyncError(flushed.lastError);
      return;
    }
    if (deleted.failedIds.length > 0) {
      setCloudSyncStatus('local_only');
      setCloudSyncError(deleted.lastError);
      return;
    }

    if (!currentActiveId && flushed.syncedCount === 0) {
      const boot = await bootstrapCloudDrafts(userId, {
        sourceId: instanceId,
        deletedIds: pendingCloudDeletesRef.current,
      });
      if (!isMountedRef.current || latestUserIdRef.current !== userId) return;
      setSavedDrafts(boot.store.drafts);
      setCloudSyncStatus(boot.status);
      setCloudSyncError(boot.error ?? null);
      return;
    }

    setCloudSyncStatus('synced');
    setCloudSyncError(null);
  };

  const handleLoadCloudConflictDraft = (targetConflict?: DraftConflictInfo) => {
    const conflict = targetConflict ?? activeDraftConflict;
    if (!isMultiDraftMode || !userId || !conflict) return;
    const isConflictActive =
      conflict.draftId === draftStateRef.current.activeDraftId;
    if (isConflictActive) {
      cancelPendingDraftSave();
      cancelPendingCloudSync();
    }
    const res = resolveDraftConflictWithCloud(userId, conflict.serverDraft, {
      sourceId: instanceId,
      setActive: isConflictActive,
    });
    clearConflictForDraftId(conflict.draftId);
    setSavedDrafts(res.store.drafts);
    if (isConflictActive) {
      skipNextPersistRef.current = true;
      autoPrefilledTextRef.current = null;
      draftStateRef.current.activeDraftId = res.draft?.id ?? null;
      setActiveDraftId(res.draft?.id ?? null);
      applyDraftFields(res.draft);
      setCloudSyncStatus('synced');
      setCloudSyncError(null);
      setRestoredDraft(false);
    }
    setDraftActionNotice('已加载云端最新版本');
  };

  const handleSaveConflictAsNewDraft = async (
    targetConflict?: DraftConflictInfo,
  ) => {
    const conflict = targetConflict ?? activeDraftConflict;
    if (!isMultiDraftMode || !userId || !conflict || resolvingConflict) {
      return;
    }
    const isConflictActive =
      conflict.draftId === draftStateRef.current.activeDraftId;
    if (isConflictActive) {
      cancelPendingDraftSave();
      cancelPendingCloudSync();
    }
    setResolvingConflict(true);
    try {
      // Only read live editor content when resolving the currently active draft;
      // for background conflicts, let resolveDraftConflictSaveAsNew read the conflicted draftId from storage.
      const payload = isConflictActive ? buildDraftPayloadFromRef() : null;
      const res = await resolveDraftConflictSaveAsNew(
        userId,
        conflict.serverDraft,
        payload,
        {
          sourceId: instanceId,
          setNewDraftActive: isConflictActive,
        },
      );
      if (!isMountedRef.current || latestUserIdRef.current !== userId) return;
      clearConflictForDraftId(conflict.draftId);
      setSavedDrafts(res.store.drafts);
      if (isConflictActive && res.newDraft) {
        draftStateRef.current.activeDraftId = res.newDraft.id;
        setActiveDraftId(res.newDraft.id);
      }
      if (res.pushResult?.outcome === 'synced') {
        setCloudSyncStatus('synced');
        setCloudSyncError(null);
      } else if (res.pushResult?.outcome === 'local_only') {
        setCloudSyncStatus('local_only');
        setCloudSyncError(res.pushResult.error);
      }
      if (isConflictActive) {
        setRestoredDraft(false);
      }
      setDraftActionNotice('已将本地修改另存为新草稿，云端版本已保留');
    } finally {
      if (isMountedRef.current) {
        setResolvingConflict(false);
      }
    }
  };

  const handleFocusThreadPost = (index: number) => {
    if (index < 0 || index >= threadPosts.length) return;
    if (index === safeActiveIndex) {
      textareaRef.current?.focus();
      return;
    }
    resetMentionState();
    resetHashtagState();
    setCropTargetId(null);
    setImageNotice(null);
    setActivePostIndex(index);
    const targetLen = threadPosts[index]?.content.length ?? 0;
    pendingCaretRef.current = targetLen;
  };

  const handleAddThreadPost = () => {
    if (
      threadPosts.length >= MAX_THREAD_POSTS ||
      submitting ||
      compressingImage
    ) {
      return;
    }
    if (editingScheduledId || draftStateRef.current.editingScheduledId) {
      setError('编辑定时动态期间暂不支持添加串联动态');
      return;
    }
    if (scheduleEnabled) {
      setSuspendedSchedule({
        scheduledAtLocal,
        editingScheduledId,
      });
      setScheduleEnabled(false);
      setEditingScheduledId(null);
      setPublishSettingsOpen(false);
    }
    resetMentionState();
    resetHashtagState();
    setCropTargetId(null);
    setImageNotice(null);
    setError(null);
    const nextIndex = threadPosts.length;
    setThreadPosts((prev) => [...prev, createComposerPostItem('', [])]);
    setActivePostIndex(nextIndex);
    pendingCaretRef.current = 0;
  };

  const handleRemoveThreadPost = (index: number) => {
    if (threadPosts.length <= 1 || index < 0 || index >= threadPosts.length) {
      return;
    }
    const target = threadPosts[index];
    if (target) {
      threadQueues.disposePost(target.id);
    }
    resetMentionState();
    resetHashtagState();
    setCropTargetId(null);
    setImageNotice(null);
    setError(null);
    const nextPosts = threadPosts.filter((_, i) => i !== index);
    const nextActiveIndex =
      safeActiveIndex >= nextPosts.length
        ? nextPosts.length - 1
        : index < safeActiveIndex
          ? safeActiveIndex - 1
          : safeActiveIndex;
    setThreadPosts(nextPosts);
    setActivePostIndex(Math.max(0, nextActiveIndex));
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

  const acceptImageFiles = (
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

    const remainingSlots = MAX_POST_IMAGES - images.length;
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

    const result = threadQueues.enqueueFiles(activePost.id, supportedFiles);
    if (result.oversizedGifMessages.length > 0) {
      setError(result.oversizedGifMessages[0]);
    } else if (result.rejectedOversizedCount > 0) {
      setError('原始图片过大，请选择 10MB 以内的图片');
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (files.length === 0) return;
    acceptImageFiles(files, 'select');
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

  const didAutoFocusOnMountRef = React.useRef(false);
  React.useEffect(() => {
    if (!autoFocus || didAutoFocusOnMountRef.current) return;
    didAutoFocusOnMountRef.current = true;
    const el = textareaRef.current;
    if (!el) return;
    if (document.activeElement !== el) {
      el.focus();
    }
    const end = el.value.length;
    if (end > 0) {
      try {
        el.setSelectionRange(end, end);
      } catch {
        // Ignore selection range errors on non-focusable elements
      }
    }
  }, [autoFocus]);

  const consumedInitialHandoffRef = React.useRef<ComposerInitialHandoff | null>(
    null,
  );
  const handoffActionsRef = React.useRef({
    acceptImageFiles,
    content,
    setContent,
    onInitialHandoffConsumed,
  });
  handoffActionsRef.current = {
    acceptImageFiles,
    content,
    setContent,
    onInitialHandoffConsumed,
  };
  React.useEffect(() => {
    if (
      !initialHandoff ||
      consumedInitialHandoffRef.current === initialHandoff
    ) {
      return;
    }
    consumedInitialHandoffRef.current = initialHandoff;

    const actions = handoffActionsRef.current;

    if (initialHandoff.files && initialHandoff.files.length > 0) {
      const source = initialHandoff.fileSource ?? 'drop';
      if (source === 'paste') {
        const imageFiles = initialHandoff.files.filter((file) =>
          isSupportedImageFile(file),
        );
        if (imageFiles.length > 0) {
          void actions.acceptImageFiles(imageFiles, 'paste');
        } else if (!initialHandoff.text) {
          setError('仅支持粘贴 PNG、JPEG、WEBP 或 GIF 格式图片');
        }
      } else {
        void actions.acceptImageFiles(initialHandoff.files, 'drop');
      }
    }

    if (initialHandoff.text) {
      const incoming = initialHandoff.text;
      const base = actions.content;
      const nextContent = `${base}${incoming}`.slice(0, 5000);
      pendingCaretRef.current = nextContent.length;
      actions.setContent(nextContent);
    }

    actions.onInitialHandoffConsumed?.();
  }, [initialHandoff]);

  const removeImageById = (id: string) => {
    const target = images.find((img) => img.id === id);
    if (!target) return;
    const hasOtherOversizedGif = images.some(
      (img) => img.id !== id && img.oversizedGif,
    );
    threadQueues.removeItem(activePost.id, id);
    setImageNotice(null);
    if (editingAltId === id) {
      setEditingAltId(null);
    }
    if (cropTargetId === id) {
      setCropTargetId(null);
    }
    if (focusTarget?.type === 'queue' && focusTarget.id === id) {
      setFocusTarget(null);
    }
    if (target.oversizedGif && !hasOtherOversizedGif) {
      setError(null);
    }
  };

  const moveImage = (id: string, direction: -1 | 1) => {
    threadQueues.moveItem(activePost.id, id, direction);
  };

  const updateImageAlt = (id: string, nextAlt: string) => {
    threadQueues.updateItemAlt(activePost.id, id, nextAlt);
    if (nextAlt.trim().length > 0 && altValidationError) {
      setAltValidationError(null);
    }
  };

  const clearAutoImage = () => {
    if (!autoImageUrl) return;
    setDismissedImageUrls((prev) =>
      prev.includes(autoImageUrl) ? prev : [...prev, autoImageUrl],
    );
    setAutoImageAlt('');
    setAutoImageFocus(undefined);
    if (editingAltId === '__auto__') {
      setEditingAltId(null);
    }
    if (focusTarget?.type === 'auto') {
      setFocusTarget(null);
    }
  };

  const getAutoImageUrlForPost = (postItem: ComposerPostItem): string => {
    if (threadQueues.getItems(postItem.id).length > 0) return '';
    const urls = extractUrlsFromContent(postItem.content);
    const candidate = urls.find(
      (url) =>
        isLikelyImageUrl(url) &&
        !postItem.dismissedImageUrls.includes(url) &&
        !postItem.failedImageUrls.includes(url),
    );
    return candidate ?? '';
  };

  const validateAndBuildPostPayload = (
    postItem: ComposerPostItem,
    index: number,
    totalCount: number,
  ):
    | {
        ok: true;
        trimmedContent: string;
        trimmedCw: string;
        pollPayload?: CreatePollPayload;
        autoUrl: string;
      }
    | { ok: false; error: string; missingAltTargetId?: string } => {
    const prefix = totalCount > 1 ? `第 ${index + 1} 条动态：` : '';
    const trimmedContent = postItem.content.trim();
    if (!trimmedContent) {
      return { ok: false, error: `${prefix}请填写动态正文内容` };
    }
    if (trimmedContent.length > 5000) {
      return { ok: false, error: `${prefix}正文内容不能超过 5000 个字符` };
    }

    const postImages = threadQueues.getItems(postItem.id);
    const postUploading = postImages.some(
      (img) =>
        img.status === 'queued' ||
        img.status === 'compressing' ||
        img.status === 'uploading',
    );
    if (postUploading) {
      return {
        ok: false,
        error: `${prefix}图片仍在上传中，请稍候上传完成后再发布`,
      };
    }

    const firstFailed = postImages.find(
      (img) => img.status === 'error' || img.status === 'aborted',
    );
    if (firstFailed) {
      return {
        ok: false,
        error:
          firstFailed.oversizedGif && firstFailed.errorMessage
            ? `${prefix}${firstFailed.errorMessage}`
            : `${prefix}存在上传失败的图片，请先点击图片上的「重试」或移除后再发布`,
      };
    }

    let pollPayload: CreatePollPayload | undefined;
    if (postItem.pollEnabled) {
      if (postImages.length > 0) {
        return {
          ok: false,
          error: `${prefix}图片与投票不可同时添加，请仅选择其一`,
        };
      }
      const trimmedOptions = postItem.pollOptions.map((opt) =>
        opt.label.trim(),
      );
      if (
        trimmedOptions.length < MIN_POLL_OPTIONS ||
        trimmedOptions.length > MAX_POLL_OPTIONS
      ) {
        return {
          ok: false,
          error: `${prefix}投票选项数量需在 ${MIN_POLL_OPTIONS} 到 ${MAX_POLL_OPTIONS} 个之间`,
        };
      }
      if (trimmedOptions.some((opt) => !opt)) {
        return {
          ok: false,
          error: `${prefix}请填写完整所有投票选项，或删除空白选项`,
        };
      }
      if (trimmedOptions.some((opt) => opt.length > MAX_POLL_OPTION_LENGTH)) {
        return {
          ok: false,
          error: `${prefix}每个投票选项长度不能超过 ${MAX_POLL_OPTION_LENGTH} 个字符`,
        };
      }
      if (new Set(trimmedOptions).size !== trimmedOptions.length) {
        return { ok: false, error: `${prefix}投票选项不能重复` };
      }
      pollPayload = {
        options: trimmedOptions,
        multiple: postItem.pollMultiple,
        durationSeconds: postItem.pollDurationSeconds,
      };
    }

    const trimmedCw = postItem.cwEnabled ? postItem.contentWarning.trim() : '';
    if (trimmedCw.length > 100) {
      return {
        ok: false,
        error: `${prefix}内容警告长度不能超过 100 个字符`,
      };
    }

    const autoUrl = getAutoImageUrlForPost(postItem);
    if (requireAltText && !postItem.pollEnabled) {
      if (postImages.length > 0) {
        const missingIdx = postImages.findIndex(
          (img) => img.alt.trim().length === 0,
        );
        if (missingIdx >= 0) {
          const targetLabel =
            postImages.length > 1 ? `第 ${missingIdx + 1} 张图片` : '配图';
          return {
            ok: false,
            error: `${prefix}已开启「发布前强制填写图片 Alt 文本」，请先为${targetLabel}填写 Alt 描述后再发布`,
            missingAltTargetId: postImages[missingIdx].id,
          };
        }
      } else if (autoUrl && postItem.autoImageAlt.trim().length === 0) {
        return {
          ok: false,
          error: `${prefix}已开启「发布前强制填写图片 Alt 文本」，请先为外链图片填写 Alt 描述后再发布`,
          missingAltTargetId: '__auto__',
        };
      }
    }

    return {
      ok: true,
      trimmedContent,
      trimmedCw,
      pollPayload,
      autoUrl,
    };
  };

  const submitPost = async () => {
    if (submitting || uploadingImages) return;
    setError(null);
    setAltValidationError(null);

    const snapshotPosts = [...threadPostsRef.current];
    const validatedMeta: Array<{
      postItem: ComposerPostItem;
      trimmedContent: string;
      trimmedCw: string;
      pollPayload?: CreatePollPayload;
      autoUrl: string;
    }> = [];

    for (let i = 0; i < snapshotPosts.length; i += 1) {
      const check = validateAndBuildPostPayload(
        snapshotPosts[i],
        i,
        snapshotPosts.length,
      );
      if (!check.ok) {
        if (check.missingAltTargetId) {
          const targetAltId = check.missingAltTargetId;
          setHighlightMissingAlt(true);
          setAltValidationError(check.error);
          setThreadPosts((prev) =>
            prev.map((item, idx) =>
              idx === i ? { ...item, editingAltId: targetAltId } : item,
            ),
          );
        }
        setActivePostIndex(i);
        setError(check.error);
        return;
      }
      validatedMeta.push({
        postItem: snapshotPosts[i],
        trimmedContent: check.trimmedContent,
        trimmedCw: check.trimmedCw,
        pollPayload: check.pollPayload,
        autoUrl: check.autoUrl,
      });
    }
    setHighlightMissingAlt(false);

    setSubmitting(true);
    try {
      const builtPayloads: Array<{
        content: string;
        imageUrl?: string;
        images?: Array<{ url: string; alt?: string; focus?: PostImageFocus }>;
        contentWarning?: string;
        isSensitive?: boolean;
        quotedPostId?: string;
        poll?: CreatePollPayload;
      }> = [];

      for (let i = 0; i < validatedMeta.length; i += 1) {
        const { postItem, trimmedContent, trimmedCw, pollPayload, autoUrl } =
          validatedMeta[i];
        const payloadImages: Array<{
          url: string;
          alt: string;
          focus?: PostImageFocus;
        }> = [];
        const postImages = threadQueues.getItems(postItem.id);

        if (!pollPayload && postImages.length > 0) {
          for (const item of postImages) {
            if (item.status !== 'uploaded' || !item.uploadedUrl) {
              setActivePostIndex(i);
              setError('部分图片尚未上传完成，请重试后再发布');
              setSubmitting(false);
              return;
            }
            const focus = normalizeImageFocus(item.focus);
            payloadImages.push({
              url: item.uploadedUrl,
              alt: item.alt.trim(),
              ...(focus && !isDefaultImageFocus(focus) ? { focus } : {}),
            });
          }
        } else if (!pollPayload && autoUrl) {
          const autoFocus = normalizeImageFocus(postItem.autoImageFocus);
          payloadImages.push({
            url: autoUrl,
            alt: postItem.autoImageAlt.trim(),
            ...(autoFocus && !isDefaultImageFocus(autoFocus)
              ? { focus: autoFocus }
              : {}),
          });
        }
        builtPayloads.push({
          content: trimmedContent,
          ...(payloadImages.length > 0
            ? {
                images: payloadImages,
                imageUrl: payloadImages[0].url,
              }
            : {}),
          ...(trimmedCw ? { contentWarning: trimmedCw } : {}),
          ...(payloadImages.length > 0 && postItem.isSensitive
            ? { isSensitive: true }
            : {}),
          ...(pollPayload ? { poll: pollPayload } : {}),
          ...(i === 0 && activeQuotedPost
            ? { quotedPostId: activeQuotedPost.id }
            : {}),
        });
      }

      const effectiveVisibility: PostVisibility = isQuotingFollowersOnly
        ? 'followers'
        : visibility;

      if (scheduleEnabled) {
        if (builtPayloads.length > 1) {
          setError('串联动态暂不支持定时发布，请切回单条动态后再预约');
          setSubmitting(false);
          return;
        }
        const timeCheck = validateClientScheduledAt(scheduledAtLocal);
        if (!timeCheck.ok) {
          setError(timeCheck.error);
          setSubmitting(false);
          return;
        }
        const singlePayload = builtPayloads[0];
        if (editingScheduledId) {
          const res = await api.updateScheduledPost(editingScheduledId, {
            ...singlePayload,
            images: singlePayload.images ?? [],
            imageUrl: singlePayload.imageUrl ?? '',
            contentWarning: singlePayload.contentWarning ?? '',
            isSensitive: Boolean(singlePayload.isSensitive),
            scheduledAt: timeCheck.iso,
            visibility: effectiveVisibility,
            replyPolicy,
            quotePolicy,
            language: language || null,
            quotedPostId: singlePayload.quotedPostId ?? null,
            poll: singlePayload.poll ?? null,
          });
          resetForm();
          setScheduleSuccessNotice(
            `已更新预约时间：${formatScheduledLocalTime(res.scheduledPost.scheduledAt)}`,
          );
          void refreshScheduledCounts();
        } else {
          const res = await api.createScheduledPost({
            ...singlePayload,
            scheduledAt: timeCheck.iso,
            visibility: effectiveVisibility,
            replyPolicy,
            quotePolicy,
            language: language || null,
          });
          resetForm();
          setScheduleSuccessNotice(
            `已预约发布：${formatScheduledLocalTime(res.scheduledPost.scheduledAt)}`,
          );
          void refreshScheduledCounts();
        }
      } else if (builtPayloads.length === 1) {
        const res = await api.createPost({
          ...builtPayloads[0],
          visibility: effectiveVisibility,
          replyPolicy,
          quotePolicy,
          language: language || null,
        });
        resetForm();
        setScheduleSuccessNotice(null);
        onCreated(res.post);
      } else {
        const res = await api.createThread({
          posts: builtPayloads,
          visibility: effectiveVisibility,
          replyPolicy,
          quotePolicy,
          language: language || null,
        });
        resetForm();
        setScheduleSuccessNotice(null);
        onCreated(res.post);
      }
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
  const hasAnyEmptyThreadPost = threadPosts.some((p) => !p.content.trim());

  const renderCollapsedThreadCard = (
    item: ComposerPostItem,
    index: number,
    hasNext: boolean,
  ) => {
    const itemImageCount = threadQueues.getItems(item.id).length;
    return (
      <div
        key={item.id}
        data-testid={`composer-thread-item-${index}`}
        className="flex gap-2.5"
      >
        <div className="flex flex-col items-center pt-1">
          <button
            type="button"
            onClick={() => handleFocusThreadPost(index)}
            aria-label={`切换到第 ${index + 1} 条串联`}
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-line-strong bg-surface-subtle text-[11px] font-bold text-ink-secondary transition hover:border-accent hover:text-accent-text"
          >
            {index + 1}
          </button>
          {hasNext && <div className="mt-1 w-0.5 flex-1 bg-line-strong" />}
        </div>
        <div className="min-w-0 flex-1 pb-2.5">
          <div className="group flex items-start justify-between gap-2 rounded-xl border border-line-subtle bg-surface-subtle/70 px-3 py-2 text-left transition hover:border-accent/50 hover:bg-surface">
            <button
              type="button"
              onClick={() => handleFocusThreadPost(index)}
              className="min-w-0 flex-1 cursor-pointer space-y-1 text-left focus:outline-none"
            >
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-ink-muted">
                <span className="font-semibold text-ink-secondary">
                  串联 {index + 1}/{threadPosts.length}
                </span>
                {itemImageCount > 0 && (
                  <span className="rounded-full bg-surface-muted px-1.5 py-0.5 text-[10px]">
                    {itemImageCount} 张图
                  </span>
                )}
                {item.pollEnabled && (
                  <span className="rounded-full bg-accent-soft px-1.5 py-0.5 text-[10px] text-accent-text">
                    含投票
                  </span>
                )}
                {item.cwEnabled && item.contentWarning.trim() && (
                  <span className="rounded-full bg-warning-bg px-1.5 py-0.5 text-[10px] text-warning-fg">
                    CW
                  </span>
                )}
                <span className="tabular-nums">{item.content.length}/5000</span>
              </div>
              <p
                className={cn(
                  'line-clamp-2 whitespace-pre-wrap break-words text-xs leading-relaxed',
                  item.content.trim()
                    ? 'text-ink-primary'
                    : 'italic text-ink-muted',
                )}
              >
                {item.content.trim() || '（待填写正文，点击编辑此条串联）'}
              </p>
            </button>
            <button
              type="button"
              data-testid={`composer-remove-thread-post-${index}`}
              aria-label={`删除第 ${index + 1} 条串联`}
              disabled={submitting}
              onClick={() => handleRemoveThreadPost(index)}
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-ink-muted transition hover:bg-danger-bg hover:text-danger-fg disabled:pointer-events-none disabled:opacity-50"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    );
  };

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
            {editingScheduledId && (
              <div
                role="status"
                aria-live="polite"
                data-testid="composer-editing-scheduled-banner"
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-accent/40 bg-accent-soft/70 px-3 py-2 text-xs text-accent-text"
              >
                <div className="flex min-w-0 items-center gap-1.5">
                  <CalendarClock className="h-3.5 w-3.5 shrink-0" />
                  <span className="font-medium leading-relaxed">
                    {stashedDraftContext
                      ? '正在编辑定时动态，原草稿已暂存'
                      : '正在编辑定时动态（不影响已保存草稿）'}
                  </span>
                </div>
                <button
                  type="button"
                  data-testid="composer-exit-scheduled-edit-btn"
                  disabled={submitting}
                  onClick={handleDisableSchedule}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-accent/35 bg-surface px-2.5 py-0.5 text-[11px] font-semibold text-accent-text transition hover:bg-accent hover:text-accent-foreground disabled:opacity-50"
                >
                  <X className="h-3 w-3" />
                  <span>退出定时编辑</span>
                </button>
              </div>
            )}

            {(restoredDraft ||
              showTopicInsertHint ||
              Boolean(activeDraftConflict) ||
              backgroundConflictCount > 0 ||
              (isMultiDraftMode &&
                (savedDrafts.length > 0 || hasDraftChanges)) ||
              (draftSaveFailed && hasDraftChanges) ||
              (Boolean(userId) &&
                (scheduledTotalCount > 0 ||
                  Boolean(scheduleSuccessNotice)))) && (
              <div className="space-y-1.5">
                <div
                  data-testid={
                    restoredDraft
                      ? 'composer-draft-banner'
                      : showTopicInsertHint
                        ? 'composer-topic-hint-banner'
                        : 'composer-drafts-bar'
                  }
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line-subtle bg-surface-subtle/90 px-3 py-1.5 text-xs"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-1.5 text-ink-secondary">
                    {scheduleSuccessNotice ? (
                      <>
                        <CalendarClock className="h-3.5 w-3.5 shrink-0 text-accent-text" />
                        <span
                          data-testid="composer-schedule-success-notice"
                          className="truncate font-medium text-accent-text"
                        >
                          {scheduleSuccessNotice}
                        </span>
                      </>
                    ) : restoredDraft ? (
                      <>
                        <FileText className="h-3.5 w-3.5 shrink-0 text-accent-text" />
                        <span className="truncate font-medium">
                          {isThreadMode
                            ? `已恢复未发布串联草稿（共 ${threadPosts.length} 条）`
                            : '已恢复未发布草稿'}
                        </span>
                      </>
                    ) : showTopicInsertHint ? (
                      <>
                        <Hash className="h-3.5 w-3.5 shrink-0 text-accent-text" />
                        <span className="truncate font-medium">
                          当前专题 #{normalizedInitialTag}（已保留原有草稿）
                        </span>
                      </>
                    ) : draftSaveFailed && hasDraftChanges ? (
                      <>
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-warning-fg" />
                        <span
                          data-testid="composer-draft-save-failed-notice"
                          className="truncate font-medium text-warning-fg"
                        >
                          本地存储受限，草稿未自动保存
                        </span>
                      </>
                    ) : (
                      <>
                        <FileText className="h-3.5 w-3.5 shrink-0 text-accent-text" />
                        <span className="truncate font-medium">
                          {editingScheduledId
                            ? '定时编辑不覆盖草稿'
                            : draftActionNotice ||
                              (hasDraftChanges
                                ? '草稿已自动保存'
                                : '定时发布队列就绪')}
                        </span>
                      </>
                    )}
                  </div>

                  <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
                    {isMultiDraftMode &&
                      effectiveCloudSyncStatus !== 'idle' &&
                      (hasDraftChanges ||
                        savedDrafts.length > 0 ||
                        effectiveCloudSyncStatus === 'conflict' ||
                        Boolean(cloudSyncError)) &&
                      (effectiveCloudSyncStatus === 'local_only' ? (
                        <div
                          data-testid="composer-draft-sync-status"
                          data-sync-status={effectiveCloudSyncStatus}
                          data-sync-error-code={cloudSyncError?.code ?? ''}
                          className={cn(
                            'inline-flex flex-wrap items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium',
                            cloudSyncError?.code === 'payload_too_large' ||
                              cloudSyncError?.code === 'unauthorized'
                              ? 'border-warning-border bg-warning-bg/80 text-warning-fg'
                              : 'border-line-subtle bg-surface-muted text-ink-secondary',
                          )}
                        >
                          {cloudSyncError?.code === 'payload_too_large' ||
                          cloudSyncError?.code === 'unauthorized' ? (
                            <AlertTriangle className="h-3 w-3 shrink-0" />
                          ) : (
                            <CloudOff className="h-3 w-3 shrink-0" />
                          )}
                          <span data-testid="composer-draft-sync-error-reason">
                            {cloudSyncError?.message || '仅本地保存'}
                          </span>
                          {cloudSyncError?.code !== 'unauthorized' && (
                            <button
                              type="button"
                              data-testid="composer-draft-sync-retry-btn"
                              onClick={() => void handleRetryCloudSync()}
                              className="inline-flex items-center gap-0.5 rounded-full border border-current/25 bg-surface px-1.5 py-0.2 text-[10px] font-semibold text-ink-primary transition hover:bg-surface-subtle"
                            >
                              <RefreshCw className="h-2.5 w-2.5" />
                              <span>重试同步</span>
                            </button>
                          )}
                        </div>
                      ) : (
                        <span
                          data-testid="composer-draft-sync-status"
                          data-sync-status={effectiveCloudSyncStatus}
                          data-sync-error-code=""
                          className={cn(
                            'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium',
                            effectiveCloudSyncStatus === 'synced'
                              ? 'bg-accent-soft/70 text-accent-text'
                              : effectiveCloudSyncStatus === 'syncing'
                                ? 'bg-surface-muted text-ink-secondary'
                                : 'bg-warning-bg text-warning-fg',
                          )}
                        >
                          {effectiveCloudSyncStatus === 'syncing' ? (
                            <>
                              <Loader2 className="h-3 w-3 animate-spin" />
                              <span>同步中</span>
                            </>
                          ) : effectiveCloudSyncStatus === 'synced' ? (
                            <>
                              <Cloud className="h-3 w-3" />
                              <span>已同步云端</span>
                            </>
                          ) : (
                            <>
                              <AlertTriangle className="h-3 w-3" />
                              <span>存在云端冲突</span>
                            </>
                          )}
                        </span>
                      ))}
                    {userId && (
                      <button
                        type="button"
                        data-testid="composer-scheduled-queue-button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => setScheduledQueueOpen(true)}
                        className={cn(
                          'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition',
                          scheduledCounts.failed > 0
                            ? 'border-danger-border bg-danger-bg text-danger-fg hover:opacity-90'
                            : scheduledCounts.pending > 0
                              ? 'border-accent/30 bg-accent-soft text-accent-text hover:bg-accent hover:text-accent-foreground'
                              : 'border-line-subtle bg-surface text-ink-secondary hover:bg-surface-muted',
                        )}
                      >
                        <Clock className="h-3 w-3" />
                        <span>定时队列</span>
                        {scheduledTotalCount > 0 && (
                          <span
                            data-testid="composer-scheduled-queue-badge"
                            className="inline-flex min-w-[16px] items-center justify-center rounded-full bg-surface px-1 text-[10px] font-bold tabular-nums text-ink-primary"
                          >
                            {scheduledTotalCount}
                          </span>
                        )}
                      </button>
                    )}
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
                    {isMultiDraftMode &&
                      hasDraftChanges &&
                      !editingScheduledId && (
                        <button
                          type="button"
                          data-testid="composer-save-as-new-draft-btn"
                          onClick={handleSaveAsNewDraft}
                          disabled={submitting}
                          className="inline-flex items-center gap-1 rounded-full border border-line-subtle bg-surface px-2.5 py-0.5 text-[11px] font-medium text-ink-secondary transition hover:border-accent/40 hover:text-accent-text disabled:opacity-50"
                        >
                          <Save className="h-3 w-3" />
                          <span>存为新草稿</span>
                        </button>
                      )}
                    {isMultiDraftMode && savedDrafts.length > 0 && (
                      <button
                        type="button"
                        data-testid="composer-drafts-toggle-btn"
                        aria-expanded={draftsPanelOpen}
                        onClick={() => setDraftsPanelOpen((prev) => !prev)}
                        className={cn(
                          'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition',
                          draftsPanelOpen
                            ? 'border-accent bg-accent-soft text-accent-text'
                            : 'border-line-subtle bg-surface text-ink-primary hover:bg-surface-muted',
                        )}
                      >
                        <FolderOpen className="h-3 w-3" />
                        <span>草稿箱 ({savedDrafts.length})</span>
                        {backgroundConflictCount > 0 && (
                          <span
                            data-testid="composer-drafts-conflict-count"
                            className="inline-flex items-center gap-0.5 rounded-full bg-warning-bg px-1.5 py-0.2 text-[10px] font-semibold text-warning-fg"
                          >
                            <AlertTriangle className="h-2.5 w-2.5" />
                            <span>冲突 {backgroundConflictCount}</span>
                          </span>
                        )}
                        <ChevronDown
                          className={cn(
                            'h-3 w-3 transition-transform',
                            draftsPanelOpen && 'rotate-180',
                          )}
                        />
                      </button>
                    )}
                    {restoredDraft && !editingScheduledId && (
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

                {isMultiDraftMode &&
                  activeDraftConflict &&
                  (() => {
                    const localConflictDraft =
                      savedDrafts.find(
                        (d) => d.id === activeDraftConflict.draftId,
                      ) ?? null;
                    const localDraftSummary = formatDraftSummary(
                      localConflictDraft ?? {
                        content: threadPosts[0]?.content ?? '',
                        posts: threadPosts.map((p) => ({ content: p.content })),
                      },
                      36,
                    );
                    const cloudUpdatedMs = Date.parse(
                      activeDraftConflict.serverDraft.updatedAt,
                    );
                    const cloudUpdatedText = Number.isFinite(cloudUpdatedMs)
                      ? formatDraftTimestamp(cloudUpdatedMs)
                      : '刚刚';
                    const cloudPreview = formatDraftSummary(
                      activeDraftConflict.serverDraft.payload,
                      80,
                    );
                    return (
                      <div
                        data-testid="composer-draft-conflict-banner"
                        data-conflict-draft-id={activeDraftConflict.draftId}
                        className="flex flex-col gap-2 rounded-xl border border-warning-border bg-warning-bg/80 px-3 py-2 text-xs text-warning-fg"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                              <span
                                data-testid="composer-draft-conflict-draft-title"
                                className="font-semibold"
                              >
                                草稿「{localDraftSummary}」存在云端冲突
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-warning-fg/90">
                              <span data-testid="composer-draft-conflict-device">
                                云端设备：
                                {activeDraftConflict.serverDraft.deviceLabel ||
                                  '其他设备'}
                              </span>
                              <span data-testid="composer-draft-conflict-updated-at">
                                云端更新：{cloudUpdatedText}
                              </span>
                            </div>
                            <div
                              data-testid="composer-draft-conflict-cloud-preview"
                              className="rounded-lg bg-surface/70 px-2 py-1 text-[11px] text-ink-secondary"
                            >
                              云端内容预览：{cloudPreview}
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              data-testid="composer-draft-conflict-load-cloud"
                              disabled={resolvingConflict}
                              onClick={() => handleLoadCloudConflictDraft()}
                              className="inline-flex items-center gap-1 rounded-full border border-warning-border bg-surface px-2.5 py-0.5 text-[11px] font-semibold text-ink-primary transition hover:bg-surface-muted disabled:opacity-50"
                            >
                              <span>加载云端版</span>
                            </button>
                            <button
                              type="button"
                              data-testid="composer-draft-conflict-save-as-new"
                              disabled={resolvingConflict}
                              onClick={() =>
                                void handleSaveConflictAsNewDraft()
                              }
                              className="inline-flex items-center gap-1 rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-semibold text-accent-foreground transition hover:opacity-90 disabled:opacity-50"
                            >
                              <span>另存为新草稿</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                {isMultiDraftMode &&
                  draftsPanelOpen &&
                  savedDrafts.length > 0 && (
                    <div
                      data-testid="composer-drafts-panel"
                      className="rounded-xl border border-line-subtle bg-surface p-2.5 shadow-sm space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2 px-1">
                        <span className="text-[11px] font-semibold text-ink-muted">
                          已保存草稿 ({savedDrafts.length}/{MAX_SAVED_DRAFTS})
                        </span>
                        <button
                          type="button"
                          data-testid="composer-new-draft-btn"
                          onClick={handleCreateBlankDraft}
                          className="inline-flex items-center gap-1 rounded-full border border-accent/30 bg-accent-soft px-2.5 py-0.5 text-[11px] font-semibold text-accent-text transition hover:bg-accent hover:text-accent-foreground"
                        >
                          <Plus className="h-3 w-3" />
                          <span>新建空白草稿</span>
                        </button>
                      </div>

                      <div className="max-h-52 space-y-1.5 overflow-y-auto pr-0.5">
                        {savedDrafts.map((item) => {
                          const isCurrent = item.id === activeDraftId;
                          const itemConflict =
                            conflictsByDraftId[item.id] ?? null;
                          const preview = item.content.trim();
                          const draftPoll = item.poll?.enabled
                            ? item.poll
                            : item.posts?.find((p) => p.poll?.enabled)?.poll;
                          const hasDraftCw =
                            Boolean(item.cwEnabled) ||
                            Boolean(item.posts?.some((p) => p.cwEnabled));
                          const hasDraftSensitive =
                            Boolean(item.isSensitive) ||
                            Boolean(item.posts?.some((p) => p.isSensitive));
                          const visibilityBadge =
                            item.visibility && item.visibility !== 'public'
                              ? getPostVisibilityOption(item.visibility)
                                  .badgeLabel
                              : null;
                          const policyBadge =
                            item.replyPolicy && item.replyPolicy !== 'everyone'
                              ? getReplyPolicyOption(item.replyPolicy)
                                  .badgeLabel
                              : null;

                          return (
                            <div
                              key={item.id}
                              data-testid="composer-draft-item"
                              data-draft-id={item.id}
                              data-draft-active={isCurrent ? 'true' : 'false'}
                              data-draft-conflict={
                                itemConflict ? 'true' : 'false'
                              }
                              className={cn(
                                'flex items-start justify-between gap-2 rounded-xl border px-2.5 py-2 transition',
                                itemConflict
                                  ? 'border-warning-border bg-warning-bg/30'
                                  : isCurrent
                                    ? 'border-accent/50 bg-accent-soft/50'
                                    : 'border-line-subtle bg-surface-subtle/50 hover:border-line-strong hover:bg-surface-subtle',
                              )}
                            >
                              <button
                                type="button"
                                data-testid="composer-draft-select-btn"
                                onClick={() => handleSelectSavedDraft(item.id)}
                                className="min-w-0 flex-1 text-left space-y-1"
                              >
                                <div className="flex items-center gap-1.5">
                                  {isCurrent && (
                                    <span className="shrink-0 rounded-full bg-accent px-1.5 py-0.2 text-[10px] font-semibold text-accent-foreground">
                                      当前
                                    </span>
                                  )}
                                  {itemConflict && (
                                    <span
                                      data-testid="composer-draft-item-conflict-badge"
                                      className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-warning-bg px-1.5 py-0.2 text-[10px] font-semibold text-warning-fg"
                                    >
                                      <AlertTriangle className="h-2.5 w-2.5" />
                                      <span>云端冲突</span>
                                    </span>
                                  )}
                                  <span className="truncate text-xs font-medium text-ink-primary">
                                    {preview || '（无正文内容）'}
                                  </span>
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-ink-muted">
                                  <span>
                                    {formatDraftTimestamp(item.updatedAt)}
                                  </span>
                                  {item.deviceLabel && (
                                    <span
                                      data-testid="composer-draft-device-label"
                                      className="truncate max-w-[140px]"
                                    >
                                      · {item.deviceLabel}
                                    </span>
                                  )}
                                  {(item.cloudSynced === false ||
                                    item.revision === undefined) && (
                                    <span className="rounded-full bg-surface-muted px-1.5 py-0.5 font-medium text-ink-muted">
                                      仅本地
                                    </span>
                                  )}
                                  {visibilityBadge && (
                                    <span className="rounded-full bg-accent-soft px-1.5 py-0.5 font-medium text-accent-text">
                                      {visibilityBadge}
                                    </span>
                                  )}
                                  {draftPoll?.enabled && (
                                    <span className="rounded-full bg-accent-soft px-1.5 py-0.5 font-medium text-accent-text">
                                      投票 · {draftPoll.options.length}项
                                    </span>
                                  )}
                                  {hasDraftCw && (
                                    <span className="rounded-full bg-warning-bg px-1.5 py-0.5 font-medium text-warning-fg">
                                      内容警告
                                    </span>
                                  )}
                                  {hasDraftSensitive && (
                                    <span className="rounded-full bg-danger-bg px-1.5 py-0.5 font-medium text-danger-fg">
                                      敏感图
                                    </span>
                                  )}
                                  {policyBadge && (
                                    <span className="rounded-full bg-surface-muted px-1.5 py-0.5 font-medium text-ink-secondary">
                                      {policyBadge}
                                    </span>
                                  )}
                                </div>
                              </button>
                              <div className="mt-0.5 flex shrink-0 items-center gap-1">
                                {itemConflict && !isCurrent && (
                                  <button
                                    type="button"
                                    data-testid="composer-draft-item-conflict-locate"
                                    onClick={() =>
                                      handleSelectSavedDraft(item.id)
                                    }
                                    className="rounded-full border border-warning-border bg-surface px-2 py-0.5 text-[10px] font-semibold text-warning-fg transition hover:bg-warning-bg"
                                  >
                                    定位冲突
                                  </button>
                                )}
                                <button
                                  type="button"
                                  data-testid="composer-draft-delete-btn"
                                  aria-label="删除草稿"
                                  onClick={() =>
                                    handleDeleteSavedDraft(item.id)
                                  }
                                  className="rounded-full p-1 text-ink-muted transition hover:bg-danger-bg hover:text-danger-fg"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
              </div>
            )}

            {isThreadMode &&
              threadPosts
                .slice(0, safeActiveIndex)
                .map((item, idx) => renderCollapsedThreadCard(item, idx, true))}

            {isThreadMode && (
              <div
                data-testid={`composer-thread-item-${safeActiveIndex}`}
                className="flex items-center justify-between gap-2 rounded-xl border border-accent/30 bg-accent-soft/40 px-3 py-1.5 text-xs"
              >
                <div className="flex items-center gap-2">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-accent text-[11px] font-bold text-accent-foreground">
                    {safeActiveIndex + 1}
                  </span>
                  <span className="font-semibold text-accent-text">
                    正在编辑第 {safeActiveIndex + 1} / {threadPosts.length}{' '}
                    条串联
                    {safeActiveIndex === 0 ? '（首帖）' : ''}
                  </span>
                </div>
                <button
                  type="button"
                  data-testid={`composer-remove-thread-post-${safeActiveIndex}`}
                  aria-label={`删除第 ${safeActiveIndex + 1} 条串联`}
                  disabled={submitting}
                  onClick={() => handleRemoveThreadPost(safeActiveIndex)}
                  className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium text-ink-muted transition hover:bg-danger-bg hover:text-danger-fg disabled:pointer-events-none disabled:opacity-50"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>移除此条</span>
                </button>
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
                id={textareaId}
                {...comboboxAriaProps}
                aria-label="动态正文"
                value={content}
                onScroll={syncBackdropScroll}
                onChange={(e) => {
                  const nextVal = e.target.value;
                  setContent(nextVal);
                  syncComposerAutocompleteTriggers(
                    nextVal,
                    e.target.selectionStart,
                  );
                  syncBackdropScroll();
                }}
                onClick={handleComposerClick}
                onFocus={(e) => {
                  if (
                    autoPrefilledTextRef.current &&
                    e.currentTarget.value === autoPrefilledTextRef.current
                  ) {
                    const end = e.currentTarget.value.length;
                    e.currentTarget.setSelectionRange(end, end);
                  }
                }}
                onKeyUp={handleComposerKeyUp}
                onBlur={() => {
                  handleComposerAutocompleteBlur();
                  flushPendingDraftSave();
                }}
                onKeyDown={handleComposerKeyDown}
                onCompositionStart={handleComposerCompositionStart}
                onCompositionEnd={handleComposerCompositionEnd}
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

              <MentionPopover
                {...mentionPopoverProps}
                className="right-0 max-w-none"
                emptyText="未找到匹配用户，可直接发布保留文本"
              />

              <HashtagPopover
                {...hashtagPopoverProps}
                className="right-0 max-w-none"
              />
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
                  <LazyComposerUserHoverCard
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
                  </LazyComposerUserHoverCard>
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
              <PostImageNoticeBanner
                notice={imageNotice}
                onDismiss={() => setImageNotice(null)}
                testId="composer-image-limit-notice"
              />
            )}

            {/* Multi-Image Attachment Queue Preview */}
            <PostImageQueueSection
              items={images}
              editingAltId={editingAltId}
              testIdPrefix="composer"
              requireAltText={requireAltText}
              highlightMissingAlt={highlightMissingAlt}
              altErrorMessage={altValidationError}
              renderTopRightExtra={(item, idx) =>
                item.file && !isMediaUploadItemUploading(item) ? (
                  <button
                    type="button"
                    data-testid={`composer-image-crop-btn-${idx}`}
                    onClick={() => setCropTargetId(item.id)}
                    className="inline-flex items-center gap-1 rounded-full bg-black/80 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur transition hover:bg-black"
                  >
                    <Crop className="h-3 w-3" />
                    <span>裁剪编辑</span>
                  </button>
                ) : null
              }
              onRemove={removeImageById}
              onRetry={(itemId) =>
                threadQueues.retryItem(activePost.id, itemId)
              }
              onEditFocus={(id) => setFocusTarget({ type: 'queue', id })}
              onToggleAlt={(id) =>
                setEditingAltId((prev) => (prev === id ? null : id))
              }
              onChangeAlt={updateImageAlt}
              onDoneAlt={() => setEditingAltId(null)}
              onMove={moveImage}
            />

            {/* Auto-Detected External Image URL Preview (when no uploaded files and no poll) */}
            {images.length === 0 && effectiveAutoImageUrl && (
              <div className="space-y-2">
                <div
                  data-testid="composer-auto-image-item"
                  data-alt-missing={
                    requireAltText && !autoImageAlt.trim() ? 'true' : undefined
                  }
                  className={cn(
                    'relative overflow-hidden rounded-2xl border bg-surface-subtle transition',
                    highlightMissingAlt &&
                      requireAltText &&
                      !autoImageAlt.trim()
                      ? 'border-warning-border ring-2 ring-warning/40'
                      : editingAltId === '__auto__'
                        ? 'border-accent ring-2 ring-accent/25'
                        : 'border-line-subtle',
                  )}
                >
                  <img
                    src={effectiveAutoImageUrl}
                    alt={autoImageAlt.trim() || '配图预览'}
                    style={{
                      objectPosition:
                        imageFocusToObjectPosition(autoImageFocus),
                    }}
                    onError={() => {
                      setFailedImageUrls((prev) =>
                        prev.includes(effectiveAutoImageUrl)
                          ? prev
                          : [...prev, effectiveAutoImageUrl],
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
                  <div className="absolute bottom-2.5 left-2.5 flex items-center gap-1.5">
                    <button
                      type="button"
                      data-testid="composer-auto-image-alt-btn"
                      data-alt-missing={
                        requireAltText && !autoImageAlt.trim()
                          ? 'true'
                          : undefined
                      }
                      onClick={() =>
                        setEditingAltId((prev) =>
                          prev === '__auto__' ? null : '__auto__',
                        )
                      }
                      className={cn(
                        'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold tracking-wide backdrop-blur transition',
                        autoImageAlt.trim()
                          ? 'bg-accent text-accent-foreground shadow-sm hover:opacity-95'
                          : requireAltText
                            ? 'bg-warning text-white shadow-sm hover:opacity-95'
                            : 'bg-black/80 text-white hover:bg-black',
                      )}
                    >
                      {requireAltText && !autoImageAlt.trim() && (
                        <AlertCircle className="h-3 w-3 shrink-0" />
                      )}
                      <span>
                        {requireAltText && !autoImageAlt.trim()
                          ? '缺少 ALT'
                          : 'ALT'}
                      </span>
                      {autoImageAlt.trim() && <Check className="h-3 w-3" />}
                    </button>

                    <button
                      type="button"
                      data-testid="composer-auto-image-focus-btn"
                      data-has-focus={
                        hasCustomImageFocus(autoImageFocus) ? 'true' : undefined
                      }
                      aria-label="设置外链配图的缩略图焦点"
                      onClick={() => setFocusTarget({ type: 'auto' })}
                      className={cn(
                        'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold tracking-wide backdrop-blur transition',
                        hasCustomImageFocus(autoImageFocus)
                          ? 'bg-accent text-accent-foreground shadow-sm hover:opacity-95'
                          : 'bg-black/80 text-white hover:bg-black',
                      )}
                    >
                      <Crosshair
                        className="h-3 w-3 shrink-0"
                        aria-hidden="true"
                      />
                      <span>焦点</span>
                      {hasCustomImageFocus(autoImageFocus) && (
                        <Check className="h-3 w-3" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                {editingAltId === '__auto__' && (
                  <PostImageAltEditor
                    inputId="composer-alt-input-auto"
                    label="配图 Alt 描述"
                    value={autoImageAlt}
                    onChange={(next) => {
                      setAutoImageAlt(next);
                      if (next.trim().length > 0 && altValidationError) {
                        setAltValidationError(null);
                      }
                    }}
                    onDone={() => setEditingAltId(null)}
                    required={requireAltText}
                    errorMessage={
                      requireAltText && !autoImageAlt.trim()
                        ? altValidationError
                        : null
                    }
                    editorTestId="composer-alt-editor"
                    textareaTestId="composer-alt-textarea"
                  />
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

                {autoImageUrl && (
                  <div
                    role="status"
                    aria-live="polite"
                    data-testid="composer-poll-auto-image-notice"
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning-border bg-warning-bg px-3 py-2 text-xs text-warning-fg"
                  >
                    <span className="leading-relaxed">
                      自动识别的封面图片与投票互斥，已停用图片外链预览；发布时将仅创建投票，正文中的链接文本仍会保留。
                    </span>
                    <button
                      type="button"
                      data-testid="composer-poll-restore-auto-image-btn"
                      disabled={submitting}
                      onClick={() => {
                        setPollEnabled(false);
                        setError(null);
                      }}
                      className="shrink-0 rounded-full border border-current/30 bg-surface px-2.5 py-0.5 text-[11px] font-semibold text-warning-fg transition hover:bg-warning-bg disabled:opacity-50"
                    >
                      改为保留图片
                    </button>
                  </div>
                )}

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

            {activeQuotedPost && (
              <div
                className="relative"
                data-testid="composer-quoted-post-preview"
              >
                <QuotedPostCard
                  quotedPost={activeQuotedPost}
                  interactive={false}
                />
                {restoredQuotedPost &&
                  (editingScheduledId !== null || !quotedPost) && (
                    <button
                      type="button"
                      data-testid="composer-remove-quoted-post-btn"
                      onClick={() => setRestoredQuotedPost(null)}
                      aria-label="移除引用动态"
                      className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full border border-line-subtle bg-surface/95 px-2 py-0.5 text-[11px] font-medium text-ink-secondary shadow-sm transition hover:bg-surface-subtle hover:text-ink-primary"
                    >
                      <X className="h-3 w-3" />
                      移除引用
                    </button>
                  )}
              </div>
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
                      setSensitiveManualOverride(true);
                      setIsSensitive(e.target.checked);
                    }}
                    className="h-3.5 w-3.5 rounded border-line-strong text-accent focus:ring-accent"
                  />
                  <span>标记为敏感图片（默认模糊遮罩）</span>
                </label>
              </div>
            )}

            {(uploadingImages || (hasFailedImages && !oversizedGifItem)) && (
              <div
                role="status"
                aria-live="polite"
                data-testid="composer-upload-status-hint"
                className={cn(
                  'rounded-xl border px-3 py-2 text-xs font-medium',
                  hasFailedImages
                    ? 'border-danger-border bg-danger-bg text-danger-fg'
                    : 'border-info-border bg-info-bg text-info-fg',
                )}
              >
                {hasFailedImages
                  ? activeFailedCount > 0
                    ? `有 ${activeFailedCount} 张图片上传失败，请点击卡片上的「重试」或移除后再发布`
                    : '其他串联动态存在上传失败的图片，请切换处理后再发布'
                  : images.length > 0
                    ? `正在上传图片（已完成 ${activeUploadedCount}/${images.length}），上传完成后即可发布`
                    : '其他串联动态的图片正在上传中，上传完成后即可发布'}
              </div>
            )}

            {isThreadMode &&
              threadPosts.slice(safeActiveIndex + 1).map((item, relIdx) => {
                const realIdx = safeActiveIndex + 1 + relIdx;
                return renderCollapsedThreadCard(
                  item,
                  realIdx,
                  realIdx < threadPosts.length - 1,
                );
              })}

            {suspendedSchedule && isThreadMode && (
              <div
                role="status"
                aria-live="polite"
                data-testid="composer-thread-schedule-notice"
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning-border bg-warning-bg px-3 py-2 text-xs text-warning-fg"
              >
                <div className="flex min-w-0 items-center gap-1.5">
                  <CalendarClock className="h-3.5 w-3.5 shrink-0" />
                  <span className="leading-relaxed">
                    串联动态暂不支持定时发布，已自动取消定时（原预约：
                    {formatScheduledLocalTime(
                      suspendedSchedule.scheduledAtLocal,
                    )}
                    ）
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="composer-restore-schedule-button"
                    disabled={submitting}
                    onClick={handleRestoreSuspendedSchedule}
                    className="rounded-full border border-current/30 bg-surface px-2.5 py-0.5 text-[11px] font-semibold text-warning-fg transition hover:bg-warning-bg disabled:opacity-50"
                  >
                    切回单条并恢复定时
                  </button>
                  <button
                    type="button"
                    aria-label="关闭定时取消提示"
                    onClick={() => setSuspendedSchedule(null)}
                    className="inline-flex h-5 w-5 items-center justify-center rounded-full text-warning-fg/80 transition hover:bg-warning-fg/10 hover:text-warning-fg"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              </div>
            )}

            {(() => {
              const effectiveVisibility: PostVisibility = isQuotingFollowersOnly
                ? 'followers'
                : visibility;
              const isNonDefaultVisibility = effectiveVisibility !== 'public';
              const isNonDefaultReply = replyPolicy !== 'everyone';
              const isNonDefaultQuote = quotePolicy !== 'everyone';
              const isScheduleActive = Boolean(userId) && scheduleEnabled;
              const activeSettingsCount =
                Number(isNonDefaultVisibility) +
                Number(isNonDefaultReply) +
                Number(isNonDefaultQuote) +
                Number(isScheduleActive);

              return (
                <div className="relative space-y-2 pt-0.5">
                  {activeSettingsCount > 0 && (
                    <div
                      data-testid="composer-active-settings-summary"
                      className="flex flex-wrap items-center gap-1.5"
                    >
                      {isNonDefaultVisibility && (
                        <button
                          type="button"
                          data-testid="composer-summary-visibility"
                          onClick={() => setPublishSettingsOpen(true)}
                          className={cn(
                            'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition hover:opacity-90',
                            effectiveVisibility === 'followers'
                              ? 'border-accent/40 bg-accent-soft/60 text-accent-text'
                              : 'border-line-strong bg-surface-subtle text-ink-secondary',
                          )}
                        >
                          {effectiveVisibility === 'unlisted' ? (
                            <EyeOff className="h-3 w-3 shrink-0" />
                          ) : (
                            <Users className="h-3 w-3 shrink-0" />
                          )}
                          <span>
                            {
                              getPostVisibilityOption(effectiveVisibility)
                                .badgeLabel
                            }
                          </span>
                          {isQuotingFollowersOnly && (
                            <Lock className="h-2.5 w-2.5 shrink-0 opacity-80" />
                          )}
                        </button>
                      )}

                      {isNonDefaultReply && (
                        <button
                          type="button"
                          data-testid="composer-summary-reply-policy"
                          onClick={() => setPublishSettingsOpen(true)}
                          className={cn(
                            'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition hover:opacity-90',
                            replyPolicy === 'none'
                              ? 'border-warning-border bg-warning-bg/70 text-warning-fg'
                              : 'border-accent/40 bg-accent-soft/60 text-accent-text',
                          )}
                        >
                          {replyPolicy === 'following' ? (
                            <UserCheck className="h-3 w-3 shrink-0" />
                          ) : replyPolicy === 'mentioned' ? (
                            <AtSign className="h-3 w-3 shrink-0" />
                          ) : (
                            <Lock className="h-3 w-3 shrink-0" />
                          )}
                          <span>
                            {getReplyPolicyOption(replyPolicy).badgeLabel}
                          </span>
                        </button>
                      )}

                      {isNonDefaultQuote && (
                        <button
                          type="button"
                          data-testid="composer-summary-quote-policy"
                          onClick={() => setPublishSettingsOpen(true)}
                          className={cn(
                            'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition hover:opacity-90',
                            quotePolicy === 'nobody'
                              ? 'border-warning-border bg-warning-bg/70 text-warning-fg'
                              : 'border-accent/40 bg-accent-soft/60 text-accent-text',
                          )}
                        >
                          {quotePolicy === 'followers' ? (
                            <Quote className="h-3 w-3 shrink-0" />
                          ) : (
                            <Lock className="h-3 w-3 shrink-0" />
                          )}
                          <span>
                            {getQuotePolicyOption(quotePolicy).badgeLabel}
                          </span>
                        </button>
                      )}

                      {isScheduleActive && (
                        <span
                          data-testid="composer-summary-schedule"
                          className="inline-flex items-center gap-1 rounded-full border border-accent/40 bg-accent-soft/60 pl-2 pr-1 py-0.5 text-[11px] font-medium text-accent-text"
                        >
                          <button
                            type="button"
                            onClick={() => setPublishSettingsOpen(true)}
                            className="inline-flex items-center gap-1 hover:underline"
                          >
                            <CalendarClock className="h-3 w-3 shrink-0" />
                            <span>
                              {editingScheduledId ? '编辑预约：' : '定时：'}
                              {formatScheduledLocalTime(scheduledAtLocal)}
                            </span>
                          </button>
                          <button
                            type="button"
                            aria-label="取消定时发布"
                            onClick={handleDisableSchedule}
                            className="inline-flex h-4 w-4 items-center justify-center rounded-full text-accent-text/80 transition hover:bg-accent/15 hover:text-accent-text"
                          >
                            <X className="h-2.5 w-2.5" />
                          </button>
                        </span>
                      )}
                    </div>
                  )}

                  <div
                    data-testid="composer-primary-toolbar"
                    className="flex flex-nowrap items-center justify-between gap-1 sm:flex-wrap sm:gap-2"
                  >
                    <div className="flex min-w-0 items-center gap-0.5 sm:gap-1.5">
                      <input
                        ref={fileInputRef}
                        type="file"
                        multiple
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        onChange={handleFileSelect}
                        disabled={submitting || isAtImageLimit || pollEnabled}
                        aria-label="选择图片"
                        className="sr-only"
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={submitting || isAtImageLimit || pollEnabled}
                        title={
                          pollEnabled
                            ? '图片与投票不可同时添加'
                            : `添加图片（最多 ${MAX_POST_IMAGES} 张）`
                        }
                        data-testid="composer-image-picker-button"
                        aria-label="添加图片"
                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center gap-1 rounded-full border border-line-subtle bg-surface text-xs font-medium text-ink-primary transition hover:bg-surface-subtle active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 sm:h-8 sm:w-auto sm:px-2.5"
                      >
                        {uploadingImages ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
                        ) : (
                          <ImagePlus className="h-3.5 w-3.5 text-ink-secondary" />
                        )}
                        <span className="sr-only sm:not-sr-only">
                          <span className="sr-only">添加</span>图片
                          {images.length > 0
                            ? ` (${images.length}/${MAX_POST_IMAGES})`
                            : ''}
                        </span>
                        {images.length > 0 && (
                          <span
                            aria-hidden="true"
                            className="text-[10px] font-semibold tabular-nums text-accent-text sm:hidden"
                          >
                            {images.length}
                          </span>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (images.length > 0) {
                            setError(
                              '图片与投票不可同时添加，请先移除已选图片',
                            );
                            return;
                          }
                          setError(null);
                          setPollEnabled((prev) => {
                            const next = !prev;
                            if (next) {
                              threadQueues.resetPost(activePost.id, []);
                              if (editingAltId === '__auto__') {
                                setEditingAltId(null);
                              }
                            }
                            return next;
                          });
                        }}
                        disabled={
                          submitting || uploadingImages || images.length > 0
                        }
                        title={
                          images.length > 0
                            ? '图片与投票不可同时添加'
                            : !pollEnabled && autoImageUrl
                              ? '自动识别的图片链接与投票互斥，开启投票将停用封面图预览'
                              : pollEnabled
                                ? '收起投票'
                                : '添加投票'
                        }
                        data-testid="composer-poll-toggle-button"
                        aria-label={pollEnabled ? '收起投票' : '添加投票'}
                        aria-pressed={pollEnabled}
                        className={cn(
                          'inline-flex h-7 w-7 shrink-0 items-center justify-center gap-1 rounded-full border text-xs font-medium transition active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 sm:h-8 sm:w-auto sm:px-2.5',
                          pollEnabled
                            ? 'border-accent bg-accent-soft text-accent-text'
                            : 'border-line-subtle bg-surface text-ink-primary hover:bg-surface-subtle',
                        )}
                      >
                        <BarChart3 className="h-3.5 w-3.5" />
                        <span className="sr-only sm:not-sr-only">
                          {pollEnabled ? '已添投票' : '投票'}
                        </span>
                      </button>

                      <button
                        type="button"
                        data-testid="composer-cw-toggle-button"
                        aria-pressed={cwEnabled}
                        aria-expanded={cwEnabled}
                        aria-label="切换内容警告"
                        title="内容警告 (CW)"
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
                          'inline-flex h-7 w-7 shrink-0 items-center justify-center gap-1 rounded-full border text-xs font-medium transition active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 sm:h-8 sm:w-auto sm:px-2.5',
                          cwEnabled
                            ? 'border-warning-border bg-warning-bg text-warning-fg'
                            : 'border-line-subtle bg-surface text-ink-primary hover:bg-surface-subtle',
                        )}
                      >
                        <AlertTriangle
                          className={cn(
                            'h-3.5 w-3.5',
                            cwEnabled
                              ? 'text-warning-fg'
                              : 'text-ink-secondary',
                          )}
                        />
                        <span className="sr-only sm:not-sr-only">CW</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleAddThreadPost}
                        disabled={
                          submitting ||
                          compressingImage ||
                          Boolean(editingScheduledId) ||
                          threadPosts.length >= MAX_THREAD_POSTS
                        }
                        title={
                          editingScheduledId
                            ? '编辑定时动态期间暂不支持串联动态'
                            : threadPosts.length >= MAX_THREAD_POSTS
                              ? `单次串联最多支持 ${MAX_THREAD_POSTS} 条`
                              : '添加下一条串联动态'
                        }
                        data-testid="composer-add-thread-post-button"
                        aria-label="添加下一条串联"
                        className={cn(
                          'inline-flex h-7 w-7 shrink-0 items-center justify-center gap-1 rounded-full border text-xs font-medium transition active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 sm:h-8 sm:w-auto sm:px-2.5',
                          isThreadMode
                            ? 'border-accent/50 bg-accent-soft/60 text-accent-text'
                            : 'border-line-subtle bg-surface text-ink-primary hover:border-accent/50 hover:bg-accent-soft hover:text-accent-text',
                        )}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span className="sr-only sm:not-sr-only">串联</span>
                        {isThreadMode && (
                          <span className="text-[10px] font-semibold tabular-nums">
                            {threadPosts.length}
                          </span>
                        )}
                      </button>

                      <LazyEmojiPickerPopover
                        value={content}
                        onChange={setContent}
                        textareaRef={textareaRef}
                        maxLength={5000}
                        disabled={submitting}
                        variant="toolbar"
                        align="right"
                        testIdPrefix="composer-emoji"
                        onEmojiInserted={() => {
                          syncBackdropScroll();
                        }}
                      />
                    </div>

                    <div className="flex shrink-0 items-center gap-1 sm:gap-2">
                      <div
                        title={
                          language
                            ? `动态语言：${formatLanguageLabel(language)}`
                            : '标记动态语言，用于语言筛选与按语言搜索'
                        }
                        className={cn(
                          'relative inline-flex h-7 shrink-0 items-center justify-center gap-1 rounded-full border px-1.5 text-xs font-medium transition focus-within:ring-2 focus-within:ring-accent/40 sm:h-8 sm:px-2.5',
                          submitting && 'pointer-events-none opacity-50',
                          language
                            ? 'border-accent/50 bg-accent-soft/70 text-accent-text'
                            : 'border-line-subtle bg-surface text-ink-secondary hover:bg-surface-subtle hover:text-ink-primary',
                        )}
                      >
                        <Globe
                          aria-hidden="true"
                          className="h-3.5 w-3.5 shrink-0"
                        />
                        <span
                          className={cn(
                            'whitespace-nowrap',
                            language
                              ? 'text-[11px] font-semibold'
                              : 'sr-only sm:not-sr-only',
                          )}
                        >
                          {language
                            ? formatLanguageShortLabel(language)
                            : '语言'}
                        </span>
                        <select
                          aria-label="动态语言"
                          data-testid="composer-language-select"
                          value={language}
                          disabled={submitting}
                          onChange={(e) => {
                            const nextLang = e.target.value as
                              | PostLanguageCode
                              | '';
                            setLanguage(nextLang);
                            setLastPostLanguage(nextLang, userId);
                          }}
                          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                        >
                          <option value="">不标记语言</option>
                          {SUPPORTED_LANGUAGES.map((item) => (
                            <option key={item.code} value={item.code}>
                              {item.label} ({item.nativeLabel})
                            </option>
                          ))}
                        </select>
                      </div>
                      <button
                        ref={publishSettingsTriggerRef}
                        type="button"
                        onPointerEnter={() => {
                          void loadComposerPublishSettingsPopover().catch(
                            () => {},
                          );
                        }}
                        onFocus={() => {
                          void loadComposerPublishSettingsPopover().catch(
                            () => {},
                          );
                        }}
                        onClick={() => setPublishSettingsOpen((prev) => !prev)}
                        disabled={submitting}
                        data-testid="composer-publish-settings-button"
                        aria-label="发帖设置"
                        aria-haspopup="dialog"
                        aria-expanded={publishSettingsOpen}
                        title="发布设置（可见范围、评论与引用权限、定时发布）"
                        className={cn(
                          'inline-flex h-7 shrink-0 items-center justify-center gap-1 rounded-full border px-1.5 text-xs font-medium transition active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 sm:h-8 sm:px-2.5',
                          publishSettingsOpen || activeSettingsCount > 0
                            ? 'border-accent/50 bg-accent-soft/70 text-accent-text'
                            : 'border-line-subtle bg-surface text-ink-primary hover:bg-surface-subtle',
                        )}
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
                        <span className="sr-only sm:not-sr-only">
                          <span className="sr-only">发帖</span>设置
                        </span>
                        {activeSettingsCount > 0 && (
                          <span
                            data-testid="composer-publish-settings-count"
                            className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold tabular-nums text-accent-foreground"
                          >
                            {activeSettingsCount}
                          </span>
                        )}
                      </button>

                      {(!isThreadMode || content.length > 0) && (
                        <span className="hidden text-[11px] text-ink-muted tabular-nums sm:inline">
                          {content.length}/5000
                        </span>
                      )}
                      {onCancel && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={onCancel}
                          disabled={submitting}
                          className="h-8 px-2.5 text-xs"
                        >
                          取消
                        </Button>
                      )}
                      <Button
                        type="submit"
                        variant="gradient"
                        size={compact ? 'sm' : 'default'}
                        disabled={
                          submitting ||
                          uploadingImages ||
                          hasFailedImages ||
                          hasAnyEmptyThreadPost
                        }
                        className={cn(
                          'whitespace-nowrap',
                          compact
                            ? 'h-8 px-3 text-xs sm:px-4'
                            : 'h-8 px-3.5 text-xs sm:h-9 sm:px-5 sm:text-sm',
                        )}
                      >
                        {submitting || uploadingImages ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            {submitting
                              ? scheduleEnabled
                                ? '预约中...'
                                : '发布中...'
                              : '图片上传中...'}
                          </>
                        ) : hasFailedImages ? (
                          '请先处理失败图片'
                        ) : scheduleEnabled ? (
                          editingScheduledId ? (
                            '保存预约'
                          ) : (
                            '预约发布'
                          )
                        ) : isThreadMode ? (
                          `发布串联（${threadPosts.length} 条）`
                        ) : (
                          submitLabel
                        )}
                      </Button>
                    </div>
                  </div>

                  {publishSettingsOpen && (
                    <LazyMenuBoundary
                      resetKeys={[publishSettingsOpen]}
                      onError={(_err, chunkError) => {
                        setPublishSettingsOpen(false);
                        setError(getLazyMenuErrorMessage(chunkError));
                      }}
                    >
                      <React.Suspense
                        fallback={
                          <div
                            role="status"
                            aria-live="polite"
                            className="absolute right-0 top-full z-40 mt-2 flex w-[320px] max-w-[calc(100vw-24px)] items-center justify-center rounded-2xl border border-line-subtle bg-surface-elevated py-8 shadow-xl"
                          >
                            <Loader2 className="h-5 w-5 animate-spin text-accent" />
                          </div>
                        }
                      >
                        <LazyComposerPublishSettingsPopover
                          open={publishSettingsOpen}
                          onClose={() => setPublishSettingsOpen(false)}
                          triggerRef={publishSettingsTriggerRef}
                          compact={compact}
                          submitting={submitting}
                          userId={userId}
                          visibility={visibility}
                          onVisibilityChange={setVisibility}
                          isQuotingFollowersOnly={isQuotingFollowersOnly}
                          replyPolicy={replyPolicy}
                          onReplyPolicyChange={setReplyPolicy}
                          quotePolicy={quotePolicy}
                          onQuotePolicyChange={setQuotePolicy}
                          isThreadMode={isThreadMode}
                          scheduleEnabled={scheduleEnabled}
                          editingScheduledId={editingScheduledId}
                          scheduledAtLocal={scheduledAtLocal}
                          onScheduledAtLocalChange={setScheduledAtLocal}
                          localTimeZoneLabel={localTimeZoneLabel}
                          scheduledTotalCount={scheduledTotalCount}
                          onToggleSchedule={handleToggleSchedule}
                          onDisableSchedule={handleDisableSchedule}
                          onOpenScheduledQueue={() =>
                            setScheduledQueueOpen(true)
                          }
                          onClearError={() => setError(null)}
                        />
                      </React.Suspense>
                    </LazyMenuBoundary>
                  )}
                </div>
              );
            })()}
          </div>
        </div>
      </form>

      {scheduledQueueOpen && (
        <React.Suspense fallback={null}>
          <ScheduledPostsDialog
            open={scheduledQueueOpen}
            onClose={() => setScheduledQueueOpen(false)}
            onEditItem={handleEditScheduledItem}
            onQueueChanged={(counts) => setScheduledCounts(counts)}
            onPublishedNow={() => {
              void refreshScheduledCounts();
            }}
          />
        </React.Suspense>
      )}

      {cropTarget?.file && (
        <React.Suspense fallback={null}>
          <ImageCropDialog
            open={Boolean(cropTarget)}
            imageSrc={cropTarget.previewUrl}
            mode="post"
            fileName={cropTarget.file.name || 'post-image.png'}
            onClose={() => setCropTargetId(null)}
            onConfirm={(croppedFile) => {
              threadQueues.replaceItemFile(
                activePost.id,
                cropTarget.id,
                croppedFile,
              );
              setError(null);
              setCropTargetId(null);
            }}
          />
        </React.Suspense>
      )}

      {activeFocusTarget && (
        <React.Suspense fallback={null}>
          <ImageFocalPointDialog
            open={Boolean(activeFocusTarget)}
            imageSrc={activeFocusTarget.imageSrc}
            imageAlt={activeFocusTarget.imageAlt}
            initialFocus={activeFocusTarget.focus}
            onClose={() => setFocusTarget(null)}
            onConfirm={(nextFocus) => {
              if (activeFocusTarget.type === 'auto') {
                setAutoImageFocus(nextFocus);
              } else {
                threadQueues.updateItemFocus(
                  activePost.id,
                  activeFocusTarget.id,
                  nextFocus,
                );
              }
              setFocusTarget(null);
            }}
          />
        </React.Suspense>
      )}
    </>
  );
}
