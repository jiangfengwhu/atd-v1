import {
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
  AlertTriangle,
  BarChart3,
  Globe,
  ImagePlus,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import type { ComposerAutocompleteBridge } from '@/components/ComposerAutocompleteController';
import type { ComposerPollOptionItem } from '@/components/ComposerPollEditor';
import {
  getLazyMenuErrorMessage,
  LazyDialogBoundary,
  LazyMenuBoundary,
} from '@/components/LazyBoundaries';
import { LazyEmojiPickerPopover } from '@/components/LazyEmojiPickerPopover';
import {
  QuotedPostCard,
  toQuotedPostSummary,
} from '@/components/QuotedPostCard';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/input';
import type { ComboboxAriaProps } from '@/hooks/useDualAutocompleteTriggers';
import { useLazyThreadMediaUploadQueues } from '@/hooks/useLazyThreadMediaUploadQueues';
import { useRequireAltTextPreference } from '@/lib/accessibilityPreferences';
import { ApiError } from '@/lib/apiClient';
import type {
  CreatePollPayload,
  MentionCandidateItem,
  PostItem,
  PostVisibility,
  QuotedPostSummary,
  QuotePolicy,
  ReplyPolicy,
  ReplyRule,
  ScheduledPostItem,
  UserProfile,
} from '@/lib/apiTypes';
import type {
  DraftCloudSyncStatus,
  DraftConflictInfo,
  DraftSyncError,
} from '@/lib/draftCloudSync';
import {
  addPendingCloudDeleteId,
  clearPostDraft,
  computeThreadPostEffectiveLength,
  contentContainsTag,
  deletePostDraftFromList,
  formatInitialTagPrefix,
  getPostDraftStorageKey,
  getPostDraftsV2StorageKey,
  hasPostDraftContent,
  MAX_DRAFT_CONTENT_LENGTH,
  MAX_THREAD_POSTS,
  MAX_TOTAL_THREAD_POSTS,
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
  summarizeThreadPostLengths,
  switchActivePostDraft,
  type ThreadPostDraftItem,
  writePostDraft,
} from '@/lib/draftStorage';
import {
  appendToThread as appendToThreadApi,
  createPost,
  createThread,
} from '@/lib/feedApi';
import type { ComposerInitialHandoff } from '@/lib/inlineComposerDraftCheck';
import {
  resolveInitialComposerLanguage,
  setLastPostLanguage,
  useDefaultPostLanguagePreference,
} from '@/lib/languagePreferences';
import type { InitialMediaImage } from '@/lib/mediaUploadQueue';
import {
  createInitialMentionLookup,
  extractMentionTokens,
  OFFICIAL_MENTION_ALIASES,
  splitEditorTextByMentions,
} from '@/lib/mentions';
import { getPerfHook } from '@/lib/perfHook';
import {
  hasExtraComposerConfig,
  resolveComposerDraftPolicies,
  resolvePostingDefaults,
  shouldAutoMarkSensitiveMedia,
  usePostingDefaultsPreference,
} from '@/lib/postingDefaults';
import type { PostRedraftPayload } from '@/lib/postRedraft';
import { getPostVisibilityOption } from '@/lib/postVisibility';
import { getQuotePolicyOption } from '@/lib/quotePolicy';
import {
  areReplyRulesEqual,
  getReplyPolicyOption,
  isReplyPolicyRestricted,
  legacyPolicyToReplyRules,
} from '@/lib/replyPolicy';
import {
  extractUrlsFromContent,
  formatPastedTextWithUrls,
  isLikelyImageUrl,
} from '@/lib/urlParser';
import { cn } from '@/lib/utils';

const LazyComposerLinkPreviewControl = React.lazy(() =>
  import('@/components/ComposerLinkPreviewControl').then((m) => ({
    default: m.ComposerLinkPreviewControl,
  })),
);

const MAX_POST_IMAGES = 4;
const MAX_UPLOAD_CONCURRENCY = 2;
const CLOUD_DRAFT_SYNC_DEBOUNCE_MS = 1800;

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

function createOfflineDraftSyncError(): DraftSyncError {
  return {
    code: 'offline',
    message: '当前离线，已暂存本地',
    retryable: true,
  };
}

const IDLE_COMBOBOX_ARIA_PROPS: ComboboxAriaProps = {
  role: 'combobox',
  'aria-expanded': false,
  'aria-controls': undefined,
  'aria-autocomplete': 'list',
  'aria-activedescendant': undefined,
};

function createCachedLoader<T>(loader: () => Promise<T>): () => Promise<T> {
  let promise: Promise<T> | null = null;
  return () => {
    if (!promise) {
      promise = loader().catch((err) => {
        promise = null;
        throw err;
      });
    }
    return promise;
  };
}

const loadScheduledPostsApi = createCachedLoader(
  () => import('@/lib/scheduledPostsApi'),
);
const loadDraftCloudSync = createCachedLoader(
  () => import('@/lib/draftCloudSync'),
);
const loadDraftsApi = createCachedLoader(() => import('@/lib/draftsApi'));

function lazyNamed<T extends Record<string, unknown>, K extends keyof T>(
  loader: () => Promise<T>,
  key: K,
): React.LazyExoticComponent<
  T[K] extends React.ComponentType<infer P> ? React.ComponentType<P> : never
> {
  return React.lazy(() =>
    loader().then((m) => ({
      default: m[key] as T[K] extends React.ComponentType<infer P>
        ? React.ComponentType<P>
        : never,
    })),
  );
}

const loadComposerPollEditor = () => import('@/components/ComposerPollEditor');
const LazyComposerPollEditor = lazyNamed(
  loadComposerPollEditor,
  'ComposerPollEditor',
);

const loadComposerDraftsPanel = () =>
  import('@/components/ComposerDraftsPanel');
const LazyComposerDraftStatusBar = lazyNamed(
  loadComposerDraftsPanel,
  'ComposerDraftStatusBar',
);
const LazyComposerDraftConflictBanner = lazyNamed(
  loadComposerDraftsPanel,
  'ComposerDraftConflictBanner',
);
const LazyComposerDraftsDrawer = lazyNamed(
  loadComposerDraftsPanel,
  'ComposerDraftsDrawer',
);

const loadComposerMediaSection = () =>
  import('@/components/ComposerMediaSection');
const LazyComposerMediaSection = lazyNamed(
  loadComposerMediaSection,
  'ComposerMediaSection',
);

const loadScheduledPostsUtils = createCachedLoader(
  () => import('@/lib/scheduledPosts'),
);

const TOOLBAR_HIT_TARGET_CLASS =
  'group/toolbtn inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50 sm:min-h-0 sm:min-w-0';
const TOOLBAR_PILL_BASE_CLASS =
  'inline-flex h-8 items-center justify-center gap-1 rounded-full border text-xs font-medium transition group-active/toolbtn:scale-[0.98] group-focus-visible/toolbtn:ring-2 group-focus-visible/toolbtn:ring-accent group-focus-visible/toolbtn:ring-offset-1 sm:w-auto sm:px-2.5';

const loadComposerAutocompleteController = () =>
  import('@/components/ComposerAutocompleteController');
const LazyComposerAutocompleteController = lazyNamed(
  loadComposerAutocompleteController,
  'ComposerAutocompleteController',
);
const LazyComposerMentionPreview = lazyNamed(
  loadComposerAutocompleteController,
  'ComposerMentionPreview',
);

const loadComposerSecondaryPanels = () =>
  import('@/components/ComposerSecondaryPanels');
const LazyComposerCollapsedThreadCard = lazyNamed(
  loadComposerSecondaryPanels,
  'ComposerCollapsedThreadCard',
);
const LazyComposerActiveThreadHeader = lazyNamed(
  loadComposerSecondaryPanels,
  'ComposerActiveThreadHeader',
);
const LazyComposerSuspendedScheduleNotice = lazyNamed(
  loadComposerSecondaryPanels,
  'ComposerSuspendedScheduleNotice',
);
const LazyComposerContentWarningPanel = lazyNamed(
  loadComposerSecondaryPanels,
  'ComposerContentWarningPanel',
);
const LazyComposerActiveSettingsSummary = lazyNamed(
  loadComposerSecondaryPanels,
  'ComposerActiveSettingsSummary',
);

function ComposerPanelFallback({
  label,
  onRetry,
}: {
  label: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role={onRetry ? 'alert' : 'status'}
      className="flex items-center justify-between gap-2 rounded-xl border border-line-subtle bg-surface-subtle/70 px-3 py-2 text-xs text-ink-muted"
    >
      <span className="inline-flex items-center gap-1.5">
        {!onRetry && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
        <span>{label}</span>
      </span>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1 rounded-full border border-line-subtle bg-surface px-2.5 py-0.5 text-[11px] font-semibold text-ink-primary transition hover:bg-surface-muted"
        >
          <RefreshCw className="h-3 w-3" />
          <span>重试</span>
        </button>
      )}
    </div>
  );
}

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

const MIN_POLL_OPTIONS = 2;
const MAX_POLL_OPTIONS = 4;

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
  pollHideTotals: boolean;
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
  hideLinkPreview: boolean;
}

interface DraftItemConfig {
  poll?: PostDraftPoll;
  cwEnabled?: boolean;
  contentWarning?: string;
  isSensitive?: boolean;
  hideLinkPreview?: boolean;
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
      hideLinkPreview: item.hideLinkPreview,
    };
  }
  const poll = item.poll ?? draft.poll;
  const cwEnabled = Boolean(item.cwEnabled ?? draft.cwEnabled);
  const contentWarning = item.cwEnabled
    ? (item.contentWarning ?? '')
    : (item.contentWarning ?? draft.contentWarning ?? '');
  const isSensitive = Boolean(item.isSensitive ?? draft.isSensitive);
  const hideLinkPreview = Boolean(
    item.hideLinkPreview ?? draft.hideLinkPreview,
  );
  return {
    poll,
    cwEnabled,
    contentWarning: cwEnabled ? contentWarning : '',
    isSensitive,
    hideLinkPreview,
  };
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
    pollHideTotals: Boolean(draftConfig?.poll?.hideTotals),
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
    hideLinkPreview: Boolean(draftConfig?.hideLinkPreview),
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

export interface AppendToThreadContext {
  targetPostId: string;
  threadRootId: string;
  existingCount: number;
  tailPost: {
    id: string;
    content: string;
    authorNickname: string;
    createdAt: string;
  };
  visibility: PostVisibility;
  replyPolicy: ReplyPolicy;
  quotePolicy: QuotePolicy;
  language?: PostLanguageCode | null;
}

export interface ThreadAppendResult {
  threadRootId: string;
  threadCount: number;
  posts: PostItem[];
}

export interface PostComposerProps {
  currentUser?: UserProfile | null;
  quotedPost?: PostItem | null;
  appendToThread?: AppendToThreadContext | null;
  initialTag?: string | null;
  compact?: boolean;
  placeholder?: string;
  submitLabel?: string;
  autoFocus?: boolean;
  initialHandoff?: ComposerInitialHandoff | null;
  onInitialHandoffConsumed?: () => void;
  redraftPayload?: PostRedraftPayload | null;
  onRedraftPayloadConsumed?: () => void;
  onCreated: (post: PostItem) => void;
  onThreadAppended?: (result: ThreadAppendResult) => void;
  onCancel?: () => void;
  onUnsavedMediaChange?: (state: ComposerUnsavedMediaState) => void;
  draftActionsRef?: React.MutableRefObject<ComposerDraftActions | null>;
}

const DRAFT_SAVE_DEBOUNCE_MS = 250;

export function PostComposer({
  currentUser,
  quotedPost = null,
  appendToThread = null,
  initialTag = null,
  compact = false,
  placeholder = '有什么技术灵感或开发日常？#话题 自动打标，点击选择、拖拽或粘贴图片，粘贴外链自动识别...',
  submitLabel = '发布',
  autoFocus = false,
  initialHandoff = null,
  onInitialHandoffConsumed,
  redraftPayload = null,
  onRedraftPayloadConsumed,
  onCreated,
  onThreadAppended,
  onCancel,
  onUnsavedMediaChange,
  draftActionsRef,
}: PostComposerProps) {
  getPerfHook()?.onPostComposerRender?.();
  const instanceId = React.useId();
  const userId = currentUser?.id ?? null;
  const isAppendThreadMode = Boolean(appendToThread);
  const isMultiDraftMode = Boolean(userId && !quotedPost && !appendToThread);
  const draftKey = React.useMemo(
    () =>
      getPostDraftStorageKey(
        currentUser?.id,
        quotedPost?.id,
        appendToThread?.threadRootId,
      ),
    [currentUser?.id, quotedPost?.id, appendToThread?.threadRootId],
  );
  const maxBatchThreadPosts = React.useMemo(() => {
    if (!appendToThread) return MAX_THREAD_POSTS;
    return Math.max(
      1,
      Math.min(
        MAX_THREAD_POSTS,
        MAX_TOTAL_THREAD_POSTS - appendToThread.existingCount,
      ),
    );
  }, [appendToThread]);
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
    const initDefaults = resolvePostingDefaults(currentUser);
    const isQuotedFollowers =
      !appendToThread && quotedPost?.visibility === 'followers';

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

    const policies = appendToThread
      ? {
          visibility: appendToThread.visibility,
          replyPolicy: appendToThread.replyPolicy,
          replyRules: null as ReplyRule[] | null,
          quotePolicy: appendToThread.quotePolicy,
        }
      : resolveComposerDraftPolicies({
          defaults: initDefaults,
          draft: saved,
          isQuotingFollowersOnly: isQuotedFollowers,
        });

    if (saved) {
      const { posts: savedPosts, activeIndex: savedActiveIdx } =
        createComposerPostsFromDraft(saved);
      const clampedPosts = appendToThread
        ? savedPosts.slice(0, maxBatchThreadPosts)
        : savedPosts;
      return {
        posts: clampedPosts,
        activeIndex: Math.min(savedActiveIdx, clampedPosts.length - 1),
        threadAutoNumber: Boolean(saved.threadAutoNumber),
        ...policies,
        restored: true,
        autoPrefilledText: null as string | null,
        activeDraftId,
        savedDrafts,
      };
    }
    if (initialTagPrefix && !appendToThread) {
      return {
        posts: [createComposerPostItem(initialTagPrefix, [])],
        activeIndex: 0,
        threadAutoNumber: false,
        ...policies,
        restored: false,
        autoPrefilledText: initialTagPrefix,
        activeDraftId: null as string | null,
        savedDrafts,
      };
    }
    return {
      posts: [createComposerPostItem('', [])],
      activeIndex: 0,
      threadAutoNumber: false,
      ...policies,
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
  const [threadAutoNumber, setThreadAutoNumber] = React.useState<boolean>(
    initialDraftBootstrap.threadAutoNumber,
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
  const showThreadControls = isThreadMode || isAppendThreadMode;
  const threadNumberOffset = appendToThread ? appendToThread.existingCount : 0;
  const displayThreadTotal = threadNumberOffset + threadPosts.length;

  const threadQueues = useLazyThreadMediaUploadQueues({
    maxImages: MAX_POST_IMAGES,
    maxConcurrency: MAX_UPLOAD_CONCURRENCY,
  });

  const [pollRetryKey, setPollRetryKey] = React.useState(0);
  const [draftsRetryKey, setDraftsRetryKey] = React.useState(0);
  const [mediaRetryKey, setMediaRetryKey] = React.useState(0);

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
  const pollHideTotals = activePost.pollHideTotals;
  const pollDurationSeconds = activePost.pollDurationSeconds;
  const autoImageAlt = activePost.autoImageAlt;
  const autoImageFocus = activePost.autoImageFocus;
  const editingAltId = activePost.editingAltId;
  const dismissedImageUrls = activePost.dismissedImageUrls;
  const failedImageUrls = activePost.failedImageUrls;
  const cwEnabled = activePost.cwEnabled;
  const contentWarning = activePost.contentWarning;
  const isSensitive = activePost.isSensitive;
  const hideLinkPreview = activePost.hideLinkPreview;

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
  const activeQuotedPost = isAppendThreadMode
    ? null
    : editingScheduledId
      ? restoredQuotedPost
      : (propQuotedPostSummary ?? restoredQuotedPost);
  const isQuotingFollowersOnly = activeQuotedPost?.visibility === 'followers';
  const postingDefaults = usePostingDefaultsPreference(currentUser);
  const defaultVisibility: PostVisibility = isQuotingFollowersOnly
    ? 'followers'
    : postingDefaults.defaultPostVisibility;
  const {
    defaultReplyPolicy,
    defaultReplyRules = null,
    defaultQuotePolicy,
    defaultSensitiveMedia,
  } = postingDefaults;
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
  const [replyRules, setReplyRules] = React.useState<ReplyRule[] | null>(
    initialDraftBootstrap.replyRules ?? null,
  );
  const [quotePolicy, setQuotePolicy] = React.useState<QuotePolicy>(
    initialDraftBootstrap.quotePolicy,
  );
  const defaultPostLanguage = useDefaultPostLanguagePreference(currentUser);
  const redraftLanguageAppliedRef = React.useRef(false);
  const [language, setLanguage] = React.useState<PostLanguageCode | ''>(() =>
    appendToThread?.language
      ? appendToThread.language
      : resolveInitialComposerLanguage(currentUser),
  );
  React.useEffect(() => {
    if (editingScheduledId || redraftLanguageAppliedRef.current) return;
    if (appendToThread?.language) {
      setLanguage(appendToThread.language);
      return;
    }
    setLanguage(
      resolveInitialComposerLanguage({
        id: userId,
        defaultPostLanguage,
      }),
    );
  }, [
    appendToThread?.language,
    defaultPostLanguage,
    editingScheduledId,
    userId,
  ]);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [publishSettingsOpen, setPublishSettingsOpen] = React.useState(false);
  const publishSettingsTriggerRef = React.useRef<HTMLButtonElement | null>(
    null,
  );
  const [scheduleEnabled, setScheduleEnabled] = React.useState(false);
  const [scheduledAtLocal, setScheduledAtLocal] = React.useState('');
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
  const [localTimeZoneLabel, setLocalTimeZoneLabel] = React.useState('');
  const scheduledTotalCount = scheduledCounts.pending + scheduledCounts.failed;

  React.useEffect(() => {
    if (
      !publishSettingsOpen &&
      !scheduleEnabled &&
      !scheduledQueueOpen &&
      !editingScheduledId
    ) {
      return;
    }
    if (localTimeZoneLabel && scheduledAtLocal) return;
    let cancelled = false;
    void loadScheduledPostsUtils()
      .then((mod) => {
        if (cancelled || !isMountedRef.current) return;
        setLocalTimeZoneLabel((prev) => prev || mod.getLocalTimeZoneLabel());
        setScheduledAtLocal(
          (prev) =>
            prev || mod.toDateTimeLocalValue(mod.getDefaultScheduledDate()),
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [
    publishSettingsOpen,
    scheduleEnabled,
    scheduledQueueOpen,
    editingScheduledId,
    localTimeZoneLabel,
    scheduledAtLocal,
  ]);

  const refreshScheduledCounts = React.useCallback(async () => {
    if (!userId) {
      setScheduledCounts({ pending: 0, failed: 0 });
      return;
    }
    try {
      const { listScheduledPosts } = await loadScheduledPostsApi();
      const res = await listScheduledPosts({ status: 'all', limit: 1 });
      if (!isMountedRef.current || latestUserIdRef.current !== userId) return;
      setScheduledCounts(res.counts);
    } catch {
      // Non-blocking background count fetch
    }
  }, [userId]);

  React.useEffect(() => {
    void refreshScheduledCounts();
  }, [refreshScheduledCounts]);

  React.useEffect(() => {
    if (scheduleEnabled || scheduledQueueOpen) {
      void refreshScheduledCounts();
    }
  }, [scheduleEnabled, scheduledQueueOpen, refreshScheduledCounts]);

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
      setScheduleEnabled(true);
      void loadScheduledPostsUtils()
        .then((mod) => {
          if (!isMountedRef.current) return;
          setScheduledAtLocal(
            mod.toDateTimeLocalValue(mod.getDefaultScheduledDate()),
          );
          setLocalTimeZoneLabel((prev) => prev || mod.getLocalTimeZoneLabel());
        })
        .catch(() => {});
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
    threadAutoNumber,
    visibility,
    defaultVisibility,
    replyPolicy,
    defaultReplyPolicy,
    replyRules,
    defaultReplyRules,
    quotePolicy,
    defaultQuotePolicy,
  });
  draftStateRef.current = {
    userId,
    isMultiDraftMode,
    draftKey,
    activeDraftId,
    editingScheduledId,
    threadPosts,
    activePostIndex: safeActiveIndex,
    threadAutoNumber,
    visibility,
    defaultVisibility,
    replyPolicy,
    defaultReplyPolicy,
    replyRules,
    defaultReplyRules,
    quotePolicy,
    defaultQuotePolicy,
  };

  const { disposeAll: disposeAllQueues } = threadQueues;

  const applyDraftFields = React.useCallback(
    (draft: PostDraft | null) => {
      disposeAllQueues();
      const policies = appendToThread
        ? {
            visibility: appendToThread.visibility,
            replyPolicy: appendToThread.replyPolicy,
            replyRules: null as ReplyRule[] | null,
            quotePolicy: appendToThread.quotePolicy,
          }
        : resolveComposerDraftPolicies({
            defaults: postingDefaults,
            draft,
            isQuotingFollowersOnly,
          });
      if (!draft) {
        setThreadPosts([createComposerPostItem('', [])]);
        setActivePostIndex(0);
        setThreadAutoNumber(false);
      } else {
        const { posts, activeIndex } = createComposerPostsFromDraft(draft);
        const clamped = appendToThread
          ? posts.slice(0, maxBatchThreadPosts)
          : posts;
        setThreadPosts(clamped);
        setActivePostIndex(Math.min(activeIndex, clamped.length - 1));
        setThreadAutoNumber(Boolean(draft.threadAutoNumber));
      }
      setVisibility(policies.visibility);
      setReplyPolicy(policies.replyPolicy);
      setReplyRules(policies.replyRules ?? null);
      setQuotePolicy(policies.quotePolicy);
    },
    [
      appendToThread,
      disposeAllQueues,
      isQuotingFollowersOnly,
      maxBatchThreadPosts,
      postingDefaults,
    ],
  );

  const buildDraftPayloadFromRef = React.useCallback((): PostDraftInput => {
    const s = draftStateRef.current;
    const primary = s.threadPosts[0] ?? createComposerPostItem();
    const toDraftPoll = (p: ComposerPostItem) =>
      p.pollEnabled
        ? {
            enabled: true,
            options: p.pollOptions.map((o) => o.label),
            multiple: p.pollMultiple,
            ...(p.pollHideTotals ? { hideTotals: true } : {}),
            durationSeconds: p.pollDurationSeconds,
          }
        : undefined;
    return {
      content: primary.content,
      dismissedImageUrls: primary.dismissedImageUrls,
      posts: s.threadPosts.map((p) => ({
        content: p.content,
        dismissedImageUrls: p.dismissedImageUrls,
        poll: toDraftPoll(p),
        cwEnabled: p.cwEnabled,
        contentWarning: p.cwEnabled ? p.contentWarning : '',
        isSensitive: p.isSensitive,
        ...(p.hideLinkPreview ? { hideLinkPreview: true } : {}),
      })),
      activeIndex: s.activePostIndex,
      ...(s.threadAutoNumber ? { threadAutoNumber: true } : {}),
      poll: toDraftPoll(primary),
      cwEnabled: primary.cwEnabled,
      contentWarning: primary.cwEnabled ? primary.contentWarning : '',
      isSensitive: primary.isSensitive,
      ...(primary.hideLinkPreview ? { hideLinkPreview: true } : {}),
      visibility: s.visibility,
      replyPolicy: s.replyPolicy,
      replyRules: s.replyRules,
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
      void loadDraftsApi()
        .then(({ deleteDraft }) => deleteDraft(targetDraftId))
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
        const { pushLocalDraftToCloud } = await loadDraftCloudSync();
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
      const hasExtraConfig = hasExtraComposerConfig({
        ...s,
        posts: s.threadPosts,
      });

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
        const hasExtraConfig = hasExtraComposerConfig({
          ...s,
          posts: s.threadPosts,
        });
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
        pollHideTotals: Boolean(item.poll?.hideTotals),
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
      setReplyRules(item.replyRules ?? null);
      setQuotePolicy(item.quotePolicy ?? 'everyone');
      setLanguage(item.language ?? '');
      setEditingScheduledId(item.id);
      setScheduleEnabled(true);
      setSuspendedSchedule(null);
      setRestoredDraft(false);
      setDraftsPanelOpen(false);
      setPublishSettingsOpen(true);
      const existingMs = Date.parse(item.scheduledAt);
      const fallbackDate =
        Number.isFinite(existingMs) && existingMs > Date.now() + 5 * 60 * 1000
          ? new Date(existingMs)
          : null;
      void loadScheduledPostsUtils().then((mod) => {
        const nextDate = fallbackDate ?? mod.getDefaultScheduledDate();
        setScheduledAtLocal(mod.toDateTimeLocalValue(nextDate));
      });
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
    redraftLanguageAppliedRef.current = false;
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
      setVisibility(defaultVisibility);
      setReplyPolicy(defaultReplyPolicy);
      setQuotePolicy(defaultQuotePolicy);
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
    initialTagPrefix,
    autoFocus,
    defaultVisibility,
    defaultReplyPolicy,
    defaultQuotePolicy,
    flushPendingDraftSave,
    applyDraftFields,
  ]);

  // Update auto-prefilled topic tag when active topic changes and user has not typed custom text
  React.useEffect(() => {
    if (prevInitialTagPrefixRef.current === initialTagPrefix) return;
    prevInitialTagPrefixRef.current = initialTagPrefix;
    if (draftStateRef.current.editingScheduledId) return;

    const currentPosts = threadPostsRef.current;
    const hasExtraConfig = hasExtraComposerConfig({
      posts: currentPosts,
      visibility,
      defaultVisibility,
      replyPolicy,
      defaultReplyPolicy,
      replyRules,
      defaultReplyRules,
      quotePolicy,
      defaultQuotePolicy,
    });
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
    defaultReplyPolicy,
    replyRules,
    defaultReplyRules,
    quotePolicy,
    defaultQuotePolicy,
    autoFocus,
    cancelPendingDraftSave,
    updatePostAtIndex,
  ]);

  const draftSignature = React.useMemo(
    () =>
      JSON.stringify({
        activeIndex: safeActiveIndex,
        threadAutoNumber,
        visibility,
        replyPolicy,
        replyRules,
        quotePolicy,
        posts: threadPosts.map((p) => ({
          content: p.content,
          dismissedImageUrls: p.dismissedImageUrls,
          pollEnabled: p.pollEnabled,
          pollOptions: p.pollOptions.map((o) => o.label),
          pollMultiple: p.pollMultiple,
          pollHideTotals: p.pollHideTotals,
          pollDurationSeconds: p.pollDurationSeconds,
          cwEnabled: p.cwEnabled,
          contentWarning: p.cwEnabled ? p.contentWarning : '',
          isSensitive: p.isSensitive,
          hideLinkPreview: p.hideLinkPreview,
        })),
      }),
    [
      threadPosts,
      safeActiveIndex,
      threadAutoNumber,
      visibility,
      replyPolicy,
      replyRules,
      quotePolicy,
    ],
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
    const hasExtraConfig = hasExtraComposerConfig({
      posts: latestPosts,
      visibility,
      defaultVisibility,
      replyPolicy,
      defaultReplyPolicy,
      replyRules,
      defaultReplyRules,
      quotePolicy,
      defaultQuotePolicy,
    });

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
    defaultReplyPolicy,
    replyRules,
    defaultReplyRules,
    quotePolicy,
    defaultQuotePolicy,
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
      let draftCloudSync: typeof import('@/lib/draftCloudSync');
      try {
        draftCloudSync = await loadDraftCloudSync();
      } catch {
        return;
      }
      if (cancelled || !isMountedRef.current) return;
      const boot = await draftCloudSync.bootstrapCloudDrafts(userId, {
        sourceId: instanceId,
        deletedIds: pendingCloudDeletesRef.current,
      });
      if (cancelled || !isMountedRef.current) return;
      setSavedDrafts(boot.store.drafts);
      setCloudSyncStatus(boot.status);
      setCloudSyncError(boot.error ?? null);

      if (boot.ok) {
        const flushed = await draftCloudSync.flushPendingLocalDraftsToCloud(
          userId,
          {
            sourceId: instanceId,
          },
        );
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
        let draftCloudSync: typeof import('@/lib/draftCloudSync');
        try {
          draftCloudSync = await loadDraftCloudSync();
        } catch {
          return;
        }
        if (!isMountedRef.current || latestUserIdRef.current !== userId) return;
        const deleted = await draftCloudSync.flushPendingCloudDeletes(userId);
        if (!isMountedRef.current || latestUserIdRef.current !== userId) return;

        const flushed = await draftCloudSync.flushPendingLocalDraftsToCloud(
          userId,
          {
            sourceId: instanceId,
          },
        );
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
                pollHideTotals: Boolean(itemConfig.poll?.hideTotals),
                pollDurationSeconds: itemConfig.poll?.durationSeconds ?? 86400,
                cwEnabled: Boolean(itemConfig.cwEnabled),
                contentWarning: itemConfig.contentWarning ?? '',
                isSensitive: Boolean(itemConfig.isSensitive),
                sensitiveManualOverride: true,
                hideLinkPreview: Boolean(itemConfig.hideLinkPreview),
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
                pollHideTotals: Boolean(draft.poll?.hideTotals),
                pollDurationSeconds: draft.poll?.durationSeconds ?? 86400,
                cwEnabled: Boolean(draft.cwEnabled),
                contentWarning: draft.contentWarning ?? '',
                isSensitive: Boolean(draft.isSensitive),
                sensitiveManualOverride: true,
                hideLinkPreview: Boolean(draft.hideLinkPreview),
              },
            ];
      setThreadPosts(syncedPosts);
      if (typeof draft.activeIndex === 'number') {
        setActivePostIndex(
          Math.max(0, Math.min(draft.activeIndex, syncedPosts.length - 1)),
        );
      }
      const policies = resolveComposerDraftPolicies({
        defaults: postingDefaults,
        draft,
        isQuotingFollowersOnly,
      });
      setVisibility(policies.visibility);
      setReplyPolicy(policies.replyPolicy);
      setReplyRules(policies.replyRules ?? null);
      setQuotePolicy(policies.quotePolicy);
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
    postingDefaults,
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
  const hasNonDefaultReplyPolicy =
    replyPolicy !== defaultReplyPolicy ||
    !areReplyRulesEqual(replyRules, defaultReplyRules);
  const hasNonDefaultQuotePolicy = quotePolicy !== defaultQuotePolicy;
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

  const [autocompleteActivated, setAutocompleteActivated] = React.useState(
    () => content.includes('@') || content.includes('#'),
  );
  const autocompleteBridgeRef = React.useRef<ComposerAutocompleteBridge | null>(
    null,
  );
  const [comboboxAriaProps, setComboboxAriaProps] =
    React.useState<ComboboxAriaProps>(IDLE_COMBOBOX_ARIA_PROPS);

  React.useEffect(() => {
    if (
      !autocompleteActivated &&
      (content.includes('@') || content.includes('#'))
    ) {
      setAutocompleteActivated(true);
    }
  }, [autocompleteActivated, content]);

  const syncComposerAutocompleteTriggers = React.useCallback(
    (nextValue: string, caretPos: number | null) => {
      if (
        !autocompleteActivated &&
        (nextValue.includes('@') || nextValue.includes('#'))
      ) {
        setAutocompleteActivated(true);
      }
      autocompleteBridgeRef.current?.syncTriggers(nextValue, caretPos);
    },
    [autocompleteActivated],
  );

  const handleComposerKeyDown = React.useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (autocompleteBridgeRef.current) {
        autocompleteBridgeRef.current.handleKeyDown(e);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        handleSubmitShortcut();
      }
    },
    [handleSubmitShortcut],
  );

  const handleComposerKeyUp = React.useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      autocompleteBridgeRef.current?.handleKeyUp(e);
    },
    [],
  );

  const handleComposerClick = React.useCallback(
    (e: React.MouseEvent<HTMLTextAreaElement>) => {
      autocompleteBridgeRef.current?.handleClick(e);
    },
    [],
  );

  const handleComposerAutocompleteBlur = React.useCallback(() => {
    autocompleteBridgeRef.current?.handleBlur();
  }, []);

  const handleComposerCompositionStart = React.useCallback(() => {
    autocompleteBridgeRef.current?.handleCompositionStart();
  }, []);

  const handleComposerCompositionEnd = React.useCallback(
    (e: React.CompositionEvent<HTMLTextAreaElement>) => {
      autocompleteBridgeRef.current?.handleCompositionEnd(e);
    },
    [],
  );

  const resetMentionState = React.useCallback(() => {
    autocompleteBridgeRef.current?.resetMentionState();
  }, []);

  const resetHashtagState = React.useCallback(() => {
    autocompleteBridgeRef.current?.resetHashtagState();
  }, []);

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

  const handleResolvedMentions = React.useCallback(
    (found: Array<{ lower: string; candidate: MentionCandidateItem }>) => {
      setResolvedMentionLookup((prev) => {
        const next = new Map(prev);
        for (const item of found) {
          next.set(item.lower, item.candidate);
          next.set(item.candidate.nickname.toLowerCase(), item.candidate);
        }
        return next;
      });
    },
    [],
  );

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

  const detectedUrls = React.useMemo(
    () => extractUrlsFromContent(content),
    [content],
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
    const shouldBeSensitive = shouldAutoMarkSensitiveMedia({
      cwEnabled,
      contentWarning,
      defaultSensitiveMedia,
    });
    if (activePost.isSensitive !== shouldBeSensitive) {
      setIsSensitive(shouldBeSensitive);
    }
  }, [
    hasComposerImages,
    cwEnabled,
    contentWarning,
    defaultSensitiveMedia,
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
        : postingDefaults.defaultPostVisibility,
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
        : postingDefaults.defaultPostVisibility,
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
    postingDefaults.defaultPostVisibility,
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
    if (res.ok && res.draft) {
      draftStateRef.current.activeDraftId = res.draft.id;
      setActiveDraftId(res.draft.id);
      setSavedDrafts(res.store.drafts);
      void syncDraftToCloudNow(userId, res.draft.id);
      setDraftSaveFailed(false);
      setRestoredDraft(false);
      setDraftActionNotice('已另存为新草稿');
      return;
    }
    setDraftSaveFailed(true);
    setDraftActionNotice('保存失败：当前浏览器存储受限');
  };

  const handleRetryLocalSave = React.useCallback(() => {
    const ok = persistDraftNow(true);
    if (ok) {
      setDraftActionNotice(null);
    }
  }, [persistDraftNow]);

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

    let draftCloudSync: typeof import('@/lib/draftCloudSync');
    try {
      draftCloudSync = await loadDraftCloudSync();
    } catch {
      if (isMountedRef.current) {
        setCloudSyncStatus('local_only');
      }
      return;
    }
    if (!isMountedRef.current || latestUserIdRef.current !== userId) return;

    const deleted = await draftCloudSync.flushPendingCloudDeletes(userId);
    if (!isMountedRef.current || latestUserIdRef.current !== userId) return;

    if (saveTimerRef.current !== null && hasDraftChanges) {
      persistDraftNow(false);
    }

    const currentActiveId = draftStateRef.current.activeDraftId;
    let activeResult: Awaited<
      ReturnType<typeof draftCloudSync.pushLocalDraftToCloud>
    > | null = null;
    if (currentActiveId) {
      activeResult = await draftCloudSync.pushLocalDraftToCloud(
        userId,
        currentActiveId,
        {
          sourceId: instanceId,
        },
      );
      if (!isMountedRef.current || latestUserIdRef.current !== userId) return;
      setSavedDrafts(activeResult.store.drafts);
      if (activeResult.outcome === 'synced') {
        clearConflictForDraftId(currentActiveId);
      } else if (activeResult.outcome === 'conflict') {
        mergeConflictsIntoMap([activeResult.conflict]);
      }
    }

    const flushed = await draftCloudSync.flushPendingLocalDraftsToCloud(
      userId,
      {
        sourceId: instanceId,
        excludeDraftId: currentActiveId,
      },
    );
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
      const boot = await draftCloudSync.bootstrapCloudDrafts(userId, {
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

  const handleLoadCloudConflictDraft = async (
    targetConflict?: DraftConflictInfo,
  ) => {
    const conflict = targetConflict ?? activeDraftConflict;
    if (!isMultiDraftMode || !userId || !conflict) return;
    const isConflictActive =
      conflict.draftId === draftStateRef.current.activeDraftId;
    if (isConflictActive) {
      cancelPendingDraftSave();
      cancelPendingCloudSync();
    }
    const { resolveDraftConflictWithCloud } = await loadDraftCloudSync();
    if (!isMountedRef.current || latestUserIdRef.current !== userId) return;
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
      const { resolveDraftConflictSaveAsNew } = await loadDraftCloudSync();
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
      threadPosts.length >= maxBatchThreadPosts ||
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

    void loadComposerMediaSection().catch(() => {});
    try {
      const result = await threadQueues.enqueueFiles(
        activePost.id,
        supportedFiles,
      );
      if (result.oversizedGifMessages.length > 0) {
        setError(result.oversizedGifMessages[0]);
      } else if (result.rejectedOversizedCount > 0) {
        setError('原始图片过大，请选择 10MB 以内的图片');
      }
    } catch {
      setError('图片上传模块加载失败，请重试');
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

  const consumedRedraftPayloadRef = React.useRef<PostRedraftPayload | null>(
    null,
  );
  const redraftActionsRef = React.useRef({
    buildDraftPayloadFromRef,
    persistDraftNow,
    cancelPendingDraftSave,
    disposeAllQueues,
    resetPostQueue,
    onRedraftPayloadConsumed,
  });
  redraftActionsRef.current = {
    buildDraftPayloadFromRef,
    persistDraftNow,
    cancelPendingDraftSave,
    disposeAllQueues,
    resetPostQueue,
    onRedraftPayloadConsumed,
  };
  React.useEffect(() => {
    if (
      !redraftPayload ||
      consumedRedraftPayloadRef.current === redraftPayload
    ) {
      return;
    }
    consumedRedraftPayloadRef.current = redraftPayload;

    const actions = redraftActionsRef.current;
    const s = draftStateRef.current;

    if (s.isMultiDraftMode && s.userId && !s.editingScheduledId) {
      const currentDraftPayload = actions.buildDraftPayloadFromRef();
      const primary = s.threadPosts[0];
      const hasExtraConfig = hasExtraComposerConfig({
        ...s,
        posts: s.threadPosts,
      });
      const isUnmodifiedPrefill =
        s.threadPosts.length === 1 &&
        autoPrefilledTextRef.current !== null &&
        primary?.content === autoPrefilledTextRef.current &&
        !hasExtraConfig;
      if (
        !isUnmodifiedPrefill &&
        hasPostDraftContent(currentDraftPayload, s.defaultVisibility)
      ) {
        actions.persistDraftNow(true);
      } else {
        actions.cancelPendingDraftSave();
      }
      draftStateRef.current.activeDraftId = null;
      setActiveDraftId(null);
    } else {
      actions.cancelPendingDraftSave();
    }

    draftStateRef.current.editingScheduledId = null;
    autoPrefilledTextRef.current = null;
    stashedDraftContextRef.current = null;
    setStashedDraftContext(null);
    setEditingScheduledId(null);
    setScheduleEnabled(false);
    setSuspendedSchedule(null);

    const pollOpts =
      redraftPayload.poll &&
      redraftPayload.poll.options.length >= MIN_POLL_OPTIONS
        ? redraftPayload.poll.options
            .slice(0, MAX_POLL_OPTIONS)
            .map((label) => createPollOption(label))
        : createInitialPollOptions();
    const hasPoll = Boolean(
      redraftPayload.poll &&
        redraftPayload.poll.options.length >= MIN_POLL_OPTIONS,
    );
    const singlePost: ComposerPostItem = {
      ...createComposerPostItem(redraftPayload.content, []),
      cwEnabled: Boolean(redraftPayload.contentWarning),
      contentWarning: redraftPayload.contentWarning,
      isSensitive: redraftPayload.isSensitive,
      sensitiveManualOverride: redraftPayload.isSensitive,
      hideLinkPreview: redraftPayload.hideLinkPreview,
      pollEnabled: hasPoll,
      pollOptions: pollOpts,
      pollMultiple: Boolean(redraftPayload.poll?.multiple),
      pollHideTotals: Boolean(redraftPayload.poll?.hideTotals),
      pollDurationSeconds: redraftPayload.poll?.durationSeconds ?? 86400,
    };

    const restoredImages = hasPoll
      ? []
      : redraftPayload.images.slice(0, MAX_POST_IMAGES);
    actions.disposeAllQueues();
    if (restoredImages.length > 0) {
      actions.resetPostQueue(singlePost.id, restoredImages);
    }

    setThreadPosts([singlePost]);
    setActivePostIndex(0);
    setRestoredQuotedPost(redraftPayload.quotedPost ?? null);
    setVisibility(
      redraftPayload.quotedPost?.visibility === 'followers'
        ? 'followers'
        : redraftPayload.visibility,
    );
    setReplyPolicy(redraftPayload.replyPolicy);
    setReplyRules(legacyPolicyToReplyRules(redraftPayload.replyPolicy));
    setQuotePolicy(redraftPayload.quotePolicy);
    redraftLanguageAppliedRef.current = true;
    setLanguage(redraftPayload.language);
    setRestoredDraft(false);
    setDraftsPanelOpen(false);
    setError(null);
    setScheduleSuccessNotice(null);
    pendingCaretRef.current = singlePost.content.length;
    actions.onRedraftPayloadConsumed?.();
  }, [redraftPayload]);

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

  const submitPost = async () => {
    if (submitting || uploadingImages) return;
    setError(null);
    setAltValidationError(null);

    setSubmitting(true);
    try {
      const { validateAndBuildComposerPayloads, submitScheduledComposerPost } =
        await import('@/lib/composerSubmit');
      const snapshotPosts = [...threadPostsRef.current];
      const autoNumberActive =
        threadAutoNumber && (isAppendThreadMode || snapshotPosts.length > 1);
      const check = validateAndBuildComposerPayloads({
        posts: snapshotPosts,
        getPostImages: (postId) => threadQueues.getItems(postId),
        requireAltText,
        activeQuotedPostId: isAppendThreadMode
          ? null
          : (activeQuotedPost?.id ?? null),
        threadAutoNumber: autoNumberActive,
        threadNumberStart: threadNumberOffset + 1,
        threadTotalCount: threadNumberOffset + snapshotPosts.length,
      });
      if (!check.ok) {
        if (check.missingAltTargetId) {
          const targetAltId = check.missingAltTargetId;
          setHighlightMissingAlt(true);
          setAltValidationError(check.error);
          setThreadPosts((prev) =>
            prev.map((item, idx) =>
              idx === check.index
                ? { ...item, editingAltId: targetAltId }
                : item,
            ),
          );
        }
        setActivePostIndex(check.index);
        setError(check.error);
        return;
      }
      setHighlightMissingAlt(false);
      const builtPayloads = check.payloads;

      const effectiveVisibility: PostVisibility = isQuotingFollowersOnly
        ? 'followers'
        : visibility;

      if (appendToThread) {
        const res = await appendToThreadApi(appendToThread.targetPostId, {
          posts: builtPayloads,
          language: language || null,
        });
        resetForm();
        setScheduleSuccessNotice(null);
        onThreadAppended?.({
          threadRootId: res.threadRootId,
          threadCount: res.threadCount,
          posts: res.posts,
        });
        onCreated(res.post);
      } else if (scheduleEnabled) {
        const scheduledResult = await submitScheduledComposerPost({
          payloads: builtPayloads,
          scheduledAtLocal,
          editingScheduledId,
          effectiveVisibility,
          replyPolicy,
          replyRules,
          quotePolicy,
          language,
        });
        if (!scheduledResult.ok) {
          setError(scheduledResult.error);
          return;
        }
        resetForm();
        setScheduleSuccessNotice(scheduledResult.notice);
        void refreshScheduledCounts();
      } else if (builtPayloads.length === 1) {
        const res = await createPost({
          ...builtPayloads[0],
          visibility: effectiveVisibility,
          replyPolicy,
          replyRules,
          quotePolicy,
          language: language || null,
        });
        resetForm();
        setScheduleSuccessNotice(null);
        onCreated(res.post);
      } else {
        const res = await createThread({
          posts: builtPayloads,
          visibility: effectiveVisibility,
          replyPolicy,
          replyRules,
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
  const threadLengthsSummary = summarizeThreadPostLengths({
    posts: threadPosts,
    activeIndex: safeActiveIndex,
    threadNumberOffset,
    displayThreadTotal,
    autoNumberEnabled: threadAutoNumber && showThreadControls,
  });
  const activeLengthInfo =
    threadLengthsSummary.items[safeActiveIndex] ??
    computeThreadPostEffectiveLength(
      content,
      threadNumberOffset + safeActiveIndex + 1,
      displayThreadTotal,
      threadAutoNumber && showThreadControls,
    );
  const {
    hasAnyOverLimitThreadPost,
    firstOverLimitIndex,
    firstCollapsedOverLimitIndex,
  } = threadLengthsSummary;

  const renderCollapsedThreadCard = (
    item: ComposerPostItem,
    index: number,
    hasNext: boolean,
  ) => {
    const displayNumber = threadNumberOffset + index + 1;
    const itemLengthInfo =
      threadLengthsSummary.items[index] ??
      computeThreadPostEffectiveLength(
        item.content,
        displayNumber,
        displayThreadTotal,
        threadAutoNumber && showThreadControls,
      );
    return (
      <LazyMenuBoundary key={item.id} fallback={null}>
        <React.Suspense fallback={null}>
          <LazyComposerCollapsedThreadCard
            item={item}
            index={index}
            totalCount={threadPosts.length}
            displayNumber={displayNumber}
            displayTotal={displayThreadTotal}
            effectiveLength={itemLengthInfo.effectiveLength}
            autoNumberSuffix={
              itemLengthInfo.applied ? itemLengthInfo.suffix : ''
            }
            exceedsLimit={itemLengthInfo.exceedsLimit}
            imageCount={threadQueues.getItems(item.id).length}
            hasNext={hasNext}
            submitting={submitting}
            onFocus={handleFocusThreadPost}
            onRemove={handleRemoveThreadPost}
          />
        </React.Suspense>
      </LazyMenuBoundary>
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
            {(() => {
              const showStatusBar =
                restoredDraft ||
                showTopicInsertHint ||
                Boolean(activeDraftConflict) ||
                backgroundConflictCount > 0 ||
                (isMultiDraftMode &&
                  (savedDrafts.length > 0 || hasDraftChanges)) ||
                (draftSaveFailed && hasDraftChanges) ||
                (Boolean(userId) &&
                  (scheduledTotalCount > 0 || Boolean(scheduleSuccessNotice)));
              if (!editingScheduledId && !showStatusBar) return null;
              return (
                <div className="space-y-1.5">
                  <LazyMenuBoundary fallback={null}>
                    <React.Suspense fallback={null}>
                      <LazyComposerDraftStatusBar
                        editingScheduledId={editingScheduledId}
                        hasStashedDraftContext={Boolean(stashedDraftContext)}
                        submitting={submitting}
                        onDisableSchedule={handleDisableSchedule}
                        showStatusBar={showStatusBar}
                        restoredDraft={restoredDraft}
                        isThreadMode={isThreadMode}
                        threadPostCount={threadPosts.length}
                        showTopicInsertHint={showTopicInsertHint}
                        normalizedInitialTag={normalizedInitialTag}
                        draftSaveFailed={draftSaveFailed}
                        hasDraftChanges={hasDraftChanges}
                        scheduleSuccessNotice={scheduleSuccessNotice}
                        draftActionNotice={draftActionNotice}
                        isMultiDraftMode={isMultiDraftMode}
                        effectiveCloudSyncStatus={effectiveCloudSyncStatus}
                        cloudSyncError={cloudSyncError}
                        savedDraftsCount={savedDrafts.length}
                        backgroundConflictCount={backgroundConflictCount}
                        draftsPanelOpen={draftsPanelOpen}
                        userId={userId}
                        scheduledCounts={scheduledCounts}
                        scheduledTotalCount={scheduledTotalCount}
                        onRetryLocalSave={handleRetryLocalSave}
                        onRetryCloudSync={() => void handleRetryCloudSync()}
                        onPrefetchScheduledApi={() => {
                          void loadScheduledPostsApi().catch(() => {});
                        }}
                        onOpenScheduledQueue={() => setScheduledQueueOpen(true)}
                        onInsertInitialTag={handleInsertInitialTag}
                        onSaveAsNewDraft={handleSaveAsNewDraft}
                        onToggleDraftsPanel={() =>
                          setDraftsPanelOpen((prev) => !prev)
                        }
                        onClearDraft={handleClearDraft}
                      />
                    </React.Suspense>
                  </LazyMenuBoundary>

                  {isMultiDraftMode && activeDraftConflict && (
                    <LazyMenuBoundary
                      resetKeys={[draftsRetryKey, activeDraftConflict.draftId]}
                      fallback={
                        <ComposerPanelFallback
                          label="云端冲突面板加载失败"
                          onRetry={() => setDraftsRetryKey((k) => k + 1)}
                        />
                      }
                    >
                      <React.Suspense
                        fallback={
                          <ComposerPanelFallback label="正在加载云端冲突详情..." />
                        }
                      >
                        <LazyComposerDraftConflictBanner
                          conflict={activeDraftConflict}
                          localConflictDraft={
                            savedDrafts.find(
                              (d) => d.id === activeDraftConflict.draftId,
                            ) ?? null
                          }
                          fallbackPosts={threadPosts.map((p) => ({
                            content: p.content,
                          }))}
                          resolvingConflict={resolvingConflict}
                          onLoadCloud={() =>
                            void handleLoadCloudConflictDraft()
                          }
                          onSaveAsNew={() =>
                            void handleSaveConflictAsNewDraft()
                          }
                        />
                      </React.Suspense>
                    </LazyMenuBoundary>
                  )}

                  {isMultiDraftMode &&
                    draftsPanelOpen &&
                    savedDrafts.length > 0 && (
                      <LazyMenuBoundary
                        resetKeys={[draftsRetryKey, draftsPanelOpen]}
                        fallback={
                          <ComposerPanelFallback
                            label="草稿箱加载失败"
                            onRetry={() => setDraftsRetryKey((k) => k + 1)}
                          />
                        }
                      >
                        <React.Suspense
                          fallback={
                            <ComposerPanelFallback label="正在加载草稿箱..." />
                          }
                        >
                          <LazyComposerDraftsDrawer
                            savedDrafts={savedDrafts}
                            activeDraftId={activeDraftId}
                            conflictsByDraftId={conflictsByDraftId}
                            onCreateBlankDraft={handleCreateBlankDraft}
                            onSelectDraft={handleSelectSavedDraft}
                            onDeleteDraft={handleDeleteSavedDraft}
                          />
                        </React.Suspense>
                      </LazyMenuBoundary>
                    )}
                </div>
              );
            })()}

            {appendToThread && (
              <div
                data-testid="composer-append-thread-context"
                className="space-y-2 rounded-xl border border-accent/25 bg-accent-soft/35 p-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-semibold text-accent-text">
                    <Layers className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      续写串联 · 当前已有 {appendToThread.existingCount}{' '}
                      条，本次追加 {threadPosts.length} 条（共{' '}
                      {displayThreadTotal}/{MAX_TOTAL_THREAD_POSTS} 条）
                    </span>
                  </div>
                </div>
                <div className="rounded-lg border border-line-subtle/80 bg-surface/80 px-2.5 py-2">
                  <div className="mb-0.5 text-[11px] font-medium text-ink-muted">
                    接续前序尾帖（第 {appendToThread.existingCount} 条）
                  </div>
                  <p className="line-clamp-2 whitespace-pre-wrap break-words text-xs leading-relaxed text-ink-secondary">
                    {appendToThread.tailPost.content.trim() || '（无正文内容）'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-ink-muted">
                  <span>继承主帖策略：</span>
                  <span className="rounded-full border border-line-subtle bg-surface px-2 py-0.5 text-ink-secondary">
                    {getPostVisibilityOption(appendToThread.visibility).label}
                  </span>
                  <span className="rounded-full border border-line-subtle bg-surface px-2 py-0.5 text-ink-secondary">
                    评论：
                    {getReplyPolicyOption(appendToThread.replyPolicy).label}
                  </span>
                  <span className="rounded-full border border-line-subtle bg-surface px-2 py-0.5 text-ink-secondary">
                    引用：
                    {getQuotePolicyOption(appendToThread.quotePolicy).label}
                  </span>
                </div>
              </div>
            )}

            {showThreadControls &&
              threadPosts
                .slice(0, safeActiveIndex)
                .map((item, idx) => renderCollapsedThreadCard(item, idx, true))}

            {showThreadControls && (
              <LazyMenuBoundary fallback={null}>
                <React.Suspense fallback={null}>
                  <LazyComposerActiveThreadHeader
                    activeIndex={safeActiveIndex}
                    totalCount={threadPosts.length}
                    displayNumber={threadNumberOffset + safeActiveIndex + 1}
                    displayTotal={displayThreadTotal}
                    canRemove={threadPosts.length > 1}
                    isAppendMode={isAppendThreadMode}
                    autoNumberEnabled={threadAutoNumber}
                    onToggleAutoNumber={() =>
                      setThreadAutoNumber((prev) => !prev)
                    }
                    autoNumberSuffix={activeLengthInfo.suffix}
                    autoNumberSkippedExisting={activeLengthInfo.skippedExisting}
                    submitting={submitting}
                    onRemove={handleRemoveThreadPost}
                  />
                </React.Suspense>
              </LazyMenuBoundary>
            )}

            {cwEnabled && (
              <LazyMenuBoundary fallback={null}>
                <React.Suspense
                  fallback={
                    <ComposerPanelFallback label="正在加载内容警告编辑器..." />
                  }
                >
                  <LazyComposerContentWarningPanel
                    inputId={`composer-cw-input-${instanceId}`}
                    contentWarning={contentWarning}
                    submitting={submitting}
                    onChange={setContentWarning}
                  />
                </React.Suspense>
              </LazyMenuBoundary>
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

              {autocompleteActivated && (
                <LazyMenuBoundary
                  fallback={null}
                  onError={() => {
                    setAutocompleteActivated(false);
                    setComboboxAriaProps(IDLE_COMBOBOX_ARIA_PROPS);
                  }}
                >
                  <React.Suspense fallback={null}>
                    <LazyComposerAutocompleteController
                      value={content}
                      onChange={setContent}
                      textareaRef={textareaRef}
                      maxLength={5000}
                      hashtagDisabled={submitting}
                      idPrefix={textareaId}
                      onMentionInserted={handleMentionInserted}
                      onSubmitShortcut={handleSubmitShortcut}
                      bridgeRef={autocompleteBridgeRef}
                      onComboboxAriaPropsChange={setComboboxAriaProps}
                      mentionTokensInContent={mentionTokensInContent}
                      resolvedMentionLookup={resolvedMentionLookup}
                      checkedMentionTokensRef={checkedMentionTokensRef}
                      onResolvedMentions={handleResolvedMentions}
                    />
                  </React.Suspense>
                </LazyMenuBoundary>
              )}
            </div>

            {resolvedMentionsInEditor.length > 0 && (
              <LazyMenuBoundary fallback={null}>
                <React.Suspense fallback={null}>
                  <LazyComposerMentionPreview
                    resolvedMentionsInEditor={resolvedMentionsInEditor}
                    hasOfficialMentionInEditor={hasOfficialMentionInEditor}
                  />
                </React.Suspense>
              </LazyMenuBoundary>
            )}

            {(detectedUrls.length > 0 || content.includes('#')) && (
              <LazyMenuBoundary fallback={null}>
                <React.Suspense fallback={null}>
                  <LazyComposerLinkPreviewControl
                    showExtractedTags
                    detectedUrls={detectedUrls}
                    content={content}
                    canShowLinkPreview={
                      !pollEnabled &&
                      images.length === 0 &&
                      !effectiveAutoImageUrl
                    }
                    hidden={hideLinkPreview}
                    disabled={submitting}
                    onHideChange={(next) =>
                      updateActivePost((p) => ({
                        ...p,
                        hideLinkPreview: next,
                      }))
                    }
                  />
                </React.Suspense>
              </LazyMenuBoundary>
            )}

            {(compressingImage ||
              Boolean(imageNotice) ||
              images.length > 0 ||
              Boolean(effectiveAutoImageUrl) ||
              hasComposerImages ||
              uploadingImages ||
              (hasFailedImages && !oversizedGifItem)) && (
              <LazyMenuBoundary
                resetKeys={[mediaRetryKey]}
                fallback={
                  <ComposerPanelFallback
                    label="图片工作区加载失败"
                    onRetry={() => setMediaRetryKey((k) => k + 1)}
                  />
                }
              >
                <React.Suspense
                  fallback={
                    <ComposerPanelFallback label="正在加载图片工作区..." />
                  }
                >
                  <LazyComposerMediaSection
                    compressingImage={compressingImage}
                    imageNotice={imageNotice}
                    onDismissImageNotice={() => setImageNotice(null)}
                    images={images}
                    editingAltId={editingAltId}
                    requireAltText={requireAltText}
                    highlightMissingAlt={highlightMissingAlt}
                    altValidationError={altValidationError}
                    onCropItem={setCropTargetId}
                    onRemoveImage={removeImageById}
                    onRetryImage={(itemId) =>
                      threadQueues.retryItem(activePost.id, itemId)
                    }
                    onEditQueueFocus={(id) =>
                      setFocusTarget({ type: 'queue', id })
                    }
                    onToggleAlt={(id) =>
                      setEditingAltId((prev) => (prev === id ? null : id))
                    }
                    onChangeImageAlt={updateImageAlt}
                    onDoneAlt={() => setEditingAltId(null)}
                    onMoveImage={moveImage}
                    effectiveAutoImageUrl={effectiveAutoImageUrl}
                    autoImageAlt={autoImageAlt}
                    autoImageFocus={autoImageFocus}
                    onAutoImageError={(url) =>
                      setFailedImageUrls((prev) =>
                        prev.includes(url) ? prev : [...prev, url],
                      )
                    }
                    onClearAutoImage={clearAutoImage}
                    onEditAutoFocus={() => setFocusTarget({ type: 'auto' })}
                    onChangeAutoImageAlt={(next) => {
                      setAutoImageAlt(next);
                      if (next.trim().length > 0 && altValidationError) {
                        setAltValidationError(null);
                      }
                    }}
                    hasComposerImages={hasComposerImages}
                    isSensitive={isSensitive}
                    submitting={submitting}
                    onToggleSensitive={(checked) => {
                      setSensitiveManualOverride(true);
                      setIsSensitive(checked);
                    }}
                    uploadingImages={uploadingImages}
                    hasFailedImages={hasFailedImages}
                    hasOversizedGif={Boolean(oversizedGifItem)}
                    activeFailedCount={activeFailedCount}
                    activeUploadedCount={activeUploadedCount}
                  />
                </React.Suspense>
              </LazyMenuBoundary>
            )}

            {pollEnabled && (
              <LazyMenuBoundary
                resetKeys={[pollRetryKey, pollEnabled]}
                fallback={
                  <ComposerPanelFallback
                    label="投票编辑器加载失败"
                    onRetry={() => setPollRetryKey((k) => k + 1)}
                  />
                }
              >
                <React.Suspense
                  fallback={
                    <ComposerPanelFallback label="正在加载投票编辑器..." />
                  }
                >
                  <LazyComposerPollEditor
                    pollOptions={pollOptions}
                    pollMultiple={pollMultiple}
                    pollHideTotals={pollHideTotals}
                    pollDurationSeconds={pollDurationSeconds}
                    autoImageUrl={autoImageUrl}
                    submitting={submitting}
                    onRemovePoll={() => {
                      updateActivePost((prev) => ({
                        ...prev,
                        pollEnabled: false,
                        pollOptions: createInitialPollOptions(),
                        pollMultiple: false,
                        pollHideTotals: false,
                        pollDurationSeconds: 86400,
                      }));
                      setError(null);
                    }}
                    onRestoreAutoImage={() => {
                      setPollEnabled(false);
                      setError(null);
                    }}
                    onChangeOption={(optionId, val) => {
                      setPollOptions((prev) =>
                        prev.map((curr) =>
                          curr.id === optionId ? { ...curr, label: val } : curr,
                        ),
                      );
                      if (error) setError(null);
                    }}
                    onRemoveOption={(optionId) =>
                      setPollOptions((prev) =>
                        prev.filter((curr) => curr.id !== optionId),
                      )
                    }
                    onAddOption={() =>
                      setPollOptions((prev) => [...prev, createPollOption('')])
                    }
                    onToggleMultiple={() =>
                      updateActivePost((prev) => ({
                        ...prev,
                        pollMultiple: !prev.pollMultiple,
                      }))
                    }
                    onToggleHideTotals={() =>
                      updateActivePost((prev) => ({
                        ...prev,
                        pollHideTotals: !prev.pollHideTotals,
                      }))
                    }
                    onChangeDuration={(duration) =>
                      updateActivePost((prev) => ({
                        ...prev,
                        pollDurationSeconds: duration,
                      }))
                    }
                  />
                </React.Suspense>
              </LazyMenuBoundary>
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
                      className="rounded-full bg-danger px-2.5 py-1 text-[11px] font-semibold text-danger-foreground transition hover:opacity-90"
                    >
                      裁剪为静态图
                    </button>
                  </div>
                )}
              </Banner>
            )}

            {showThreadControls &&
              threadPosts.slice(safeActiveIndex + 1).map((item, relIdx) => {
                const realIdx = safeActiveIndex + 1 + relIdx;
                return renderCollapsedThreadCard(
                  item,
                  realIdx,
                  realIdx < threadPosts.length - 1,
                );
              })}

            {suspendedSchedule && isThreadMode && (
              <LazyMenuBoundary fallback={null}>
                <React.Suspense fallback={null}>
                  <LazyComposerSuspendedScheduleNotice
                    scheduledAtLocal={suspendedSchedule.scheduledAtLocal}
                    submitting={submitting}
                    onRestore={handleRestoreSuspendedSchedule}
                    onDismiss={() => setSuspendedSchedule(null)}
                  />
                </React.Suspense>
              </LazyMenuBoundary>
            )}

            {(() => {
              const effectiveVisibility: PostVisibility = isQuotingFollowersOnly
                ? 'followers'
                : visibility;
              const isNonDefaultVisibility = effectiveVisibility !== 'public';
              const isNonDefaultReply = isReplyPolicyRestricted(
                replyPolicy,
                replyRules,
              );
              const isNonDefaultQuote = quotePolicy !== 'everyone';
              const isScheduleActive = Boolean(userId) && scheduleEnabled;
              const activeSettingsCount =
                Number(isNonDefaultVisibility) +
                Number(isNonDefaultReply) +
                Number(isNonDefaultQuote) +
                Number(isScheduleActive);

              return (
                <div className="relative space-y-2 pt-0.5">
                  {!isAppendThreadMode && activeSettingsCount > 0 && (
                    <LazyMenuBoundary fallback={null}>
                      <React.Suspense fallback={null}>
                        <LazyComposerActiveSettingsSummary
                          effectiveVisibility={effectiveVisibility}
                          isNonDefaultVisibility={isNonDefaultVisibility}
                          isQuotingFollowersOnly={isQuotingFollowersOnly}
                          replyPolicy={replyPolicy}
                          replyRules={replyRules}
                          isNonDefaultReply={isNonDefaultReply}
                          quotePolicy={quotePolicy}
                          isNonDefaultQuote={isNonDefaultQuote}
                          isScheduleActive={isScheduleActive}
                          editingScheduledId={editingScheduledId}
                          scheduledAtLocal={scheduledAtLocal}
                          onOpenSettings={() => setPublishSettingsOpen(true)}
                          onDisableSchedule={handleDisableSchedule}
                        />
                      </React.Suspense>
                    </LazyMenuBoundary>
                  )}

                  <div
                    data-testid="composer-primary-toolbar"
                    className="flex flex-wrap items-center justify-between gap-x-1 gap-y-1 sm:gap-2"
                  >
                    <div className="flex min-w-0 items-center gap-0 sm:gap-1.5">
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
                        onPointerEnter={() => {
                          threadQueues.preload();
                          void loadComposerMediaSection().catch(() => {});
                        }}
                        onFocus={() => {
                          threadQueues.preload();
                          void loadComposerMediaSection().catch(() => {});
                        }}
                        onClick={() => fileInputRef.current?.click()}
                        disabled={submitting || isAtImageLimit || pollEnabled}
                        title={
                          pollEnabled
                            ? '图片与投票不可同时添加'
                            : `添加图片（最多 ${MAX_POST_IMAGES} 张）`
                        }
                        data-testid="composer-image-picker-button"
                        aria-label="添加图片"
                        className={TOOLBAR_HIT_TARGET_CLASS}
                      >
                        <span
                          className={cn(
                            TOOLBAR_PILL_BASE_CLASS,
                            'min-w-[32px] border-line-subtle bg-surface text-ink-primary group-hover/toolbtn:bg-surface-subtle',
                            images.length > 0 ? 'px-2' : 'w-8',
                          )}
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
                        </span>
                      </button>

                      <button
                        type="button"
                        onPointerEnter={() => {
                          void loadComposerPollEditor().catch(() => {});
                        }}
                        onFocus={() => {
                          void loadComposerPollEditor().catch(() => {});
                        }}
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
                        className={TOOLBAR_HIT_TARGET_CLASS}
                      >
                        <span
                          className={cn(
                            TOOLBAR_PILL_BASE_CLASS,
                            'w-8',
                            pollEnabled
                              ? 'border-accent bg-accent-soft text-accent-text'
                              : 'border-line-subtle bg-surface text-ink-primary group-hover/toolbtn:bg-surface-subtle',
                          )}
                        >
                          <BarChart3 className="h-3.5 w-3.5" />
                          <span className="sr-only sm:not-sr-only">
                            {pollEnabled ? '已添投票' : '投票'}
                          </span>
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
                        className={TOOLBAR_HIT_TARGET_CLASS}
                      >
                        <span
                          className={cn(
                            TOOLBAR_PILL_BASE_CLASS,
                            'w-8',
                            cwEnabled
                              ? 'border-warning-border bg-warning-bg text-warning-fg'
                              : 'border-line-subtle bg-surface text-ink-primary group-hover/toolbtn:bg-surface-subtle',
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
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={handleAddThreadPost}
                        disabled={
                          submitting ||
                          compressingImage ||
                          Boolean(editingScheduledId) ||
                          threadPosts.length >= maxBatchThreadPosts
                        }
                        title={
                          editingScheduledId
                            ? '编辑定时动态期间暂不支持串联动态'
                            : threadPosts.length >= maxBatchThreadPosts
                              ? isAppendThreadMode
                                ? `本次最多还可续写 ${maxBatchThreadPosts} 条（单条串联上限 ${MAX_TOTAL_THREAD_POSTS} 条）`
                                : `单次串联最多支持 ${MAX_THREAD_POSTS} 条`
                              : '添加下一条串联动态'
                        }
                        data-testid="composer-add-thread-post-button"
                        aria-label="添加下一条串联"
                        className={TOOLBAR_HIT_TARGET_CLASS}
                      >
                        <span
                          className={cn(
                            TOOLBAR_PILL_BASE_CLASS,
                            'min-w-[32px]',
                            showThreadControls ? 'px-2' : 'w-8',
                            showThreadControls
                              ? 'border-accent/50 bg-accent-soft/60 text-accent-text'
                              : 'border-line-subtle bg-surface text-ink-primary group-hover/toolbtn:border-accent/50 group-hover/toolbtn:bg-accent-soft group-hover/toolbtn:text-accent-text',
                          )}
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span className="sr-only sm:not-sr-only">串联</span>
                          {showThreadControls && (
                            <span className="text-[10px] font-semibold tabular-nums">
                              {threadPosts.length}
                            </span>
                          )}
                        </span>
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

                    <div className="ml-auto flex shrink-0 items-center gap-0.5 sm:ml-0 sm:gap-2">
                      <div
                        title={
                          language
                            ? `动态语言：${formatLanguageLabel(language)}`
                            : '标记动态语言，用于语言筛选与按语言搜索'
                        }
                        className={cn(
                          'group/lang relative inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full sm:min-h-0 sm:min-w-0',
                          submitting && 'pointer-events-none opacity-50',
                        )}
                      >
                        <span
                          className={cn(
                            'inline-flex h-8 min-w-[32px] items-center justify-center gap-1 rounded-full border px-2 text-xs font-medium transition group-focus-within/lang:ring-2 group-focus-within/lang:ring-accent/40 sm:h-8 sm:px-2.5',
                            language
                              ? 'border-accent/50 bg-accent-soft/70 text-accent-text'
                              : 'border-line-subtle bg-surface text-ink-secondary group-hover/lang:bg-surface-subtle group-hover/lang:text-ink-primary',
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
                      {!isAppendThreadMode && (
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
                          onClick={() =>
                            setPublishSettingsOpen((prev) => !prev)
                          }
                          disabled={submitting}
                          data-testid="composer-publish-settings-button"
                          aria-label="发帖设置"
                          aria-haspopup="dialog"
                          aria-expanded={publishSettingsOpen}
                          title="发布设置（可见范围、评论与引用权限、定时发布）"
                          className={TOOLBAR_HIT_TARGET_CLASS}
                        >
                          <span
                            className={cn(
                              TOOLBAR_PILL_BASE_CLASS,
                              'min-w-[32px] px-2',
                              publishSettingsOpen || activeSettingsCount > 0
                                ? 'border-accent/50 bg-accent-soft/70 text-accent-text'
                                : 'border-line-subtle bg-surface text-ink-primary group-hover/toolbtn:bg-surface-subtle',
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
                          </span>
                        </button>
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
                          hasAnyEmptyThreadPost ||
                          hasAnyOverLimitThreadPost
                        }
                        title={
                          hasAnyOverLimitThreadPost
                            ? `第 ${threadNumberOffset + firstOverLimitIndex + 1} 条动态超出 ${MAX_DRAFT_CONTENT_LENGTH} 字上限`
                            : undefined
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
                        ) : hasAnyOverLimitThreadPost ? (
                          '内容超出字数上限'
                        ) : scheduleEnabled ? (
                          editingScheduledId ? (
                            '保存预约'
                          ) : (
                            '预约发布'
                          )
                        ) : isAppendThreadMode ? (
                          `追加到串联（${threadPosts.length} 条）`
                        ) : isThreadMode ? (
                          `发布串联（${threadPosts.length} 条）`
                        ) : (
                          submitLabel
                        )}
                      </Button>
                    </div>
                  </div>

                  {(!showThreadControls ||
                    content.length > 0 ||
                    (threadAutoNumber && showThreadControls) ||
                    hasAnyOverLimitThreadPost) && (
                    <div
                      data-testid="composer-length-status-bar"
                      className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[11px]"
                    >
                      {firstCollapsedOverLimitIndex !== -1 && (
                        <button
                          type="button"
                          data-testid="composer-over-limit-jump-button"
                          onClick={() =>
                            handleFocusThreadPost(firstCollapsedOverLimitIndex)
                          }
                          className="inline-flex items-center gap-1 rounded-full border border-danger-border/60 bg-danger-soft/70 px-2 py-0.5 text-[11px] font-semibold text-danger-fg transition hover:bg-danger-soft"
                        >
                          <AlertTriangle className="h-3 w-3 shrink-0" />
                          <span>
                            第{' '}
                            {threadNumberOffset +
                              firstCollapsedOverLimitIndex +
                              1}{' '}
                            条超限，去修改
                          </span>
                        </button>
                      )}
                      <span
                        data-testid="composer-char-count"
                        className={cn(
                          'ml-auto inline-flex items-center gap-1 tabular-nums',
                          activeLengthInfo.exceedsLimit
                            ? 'font-semibold text-danger-fg'
                            : 'text-ink-muted',
                        )}
                        title={
                          activeLengthInfo.applied
                            ? `含自动编号「${activeLengthInfo.suffix}」共 ${activeLengthInfo.effectiveLength} 字`
                            : undefined
                        }
                      >
                        <span>
                          {activeLengthInfo.effectiveLength}/
                          {MAX_DRAFT_CONTENT_LENGTH}
                          {activeLengthInfo.applied ? '（含编号）' : ''}
                        </span>
                        {activeLengthInfo.exceedsLimit && (
                          <span className="rounded bg-danger-soft px-1 py-0.5 text-[10px] font-semibold leading-none text-danger-fg">
                            超限
                          </span>
                        )}
                      </span>
                    </div>
                  )}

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
                          onReplyPolicyChange={(next) => {
                            setReplyPolicy(next);
                            setReplyRules(legacyPolicyToReplyRules(next));
                          }}
                          replyRules={replyRules}
                          onReplyRulesChange={(nextRules, derivedPolicy) => {
                            setReplyRules(nextRules);
                            setReplyPolicy(derivedPolicy);
                          }}
                          quotePolicy={quotePolicy}
                          onQuotePolicyChange={setQuotePolicy}
                          defaultVisibility={
                            postingDefaults.defaultPostVisibility
                          }
                          defaultReplyPolicy={defaultReplyPolicy}
                          defaultReplyRules={defaultReplyRules}
                          defaultQuotePolicy={defaultQuotePolicy}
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
        <LazyDialogBoundary
          resetKeys={[scheduledQueueOpen]}
          onClose={() => setScheduledQueueOpen(false)}
          title="定时发布列表加载失败"
          description="定时队列弹窗暂时无法加载，当前草稿内容仍已保留。"
        >
          <ScheduledPostsDialog
            open={scheduledQueueOpen}
            onClose={() => setScheduledQueueOpen(false)}
            onEditItem={handleEditScheduledItem}
            onQueueChanged={(counts) => setScheduledCounts(counts)}
            onPublishedNow={() => {
              void refreshScheduledCounts();
            }}
          />
        </LazyDialogBoundary>
      )}

      {cropTarget?.file && (
        <LazyDialogBoundary
          resetKeys={[cropTarget.id, cropTarget.previewUrl]}
          onClose={() => setCropTargetId(null)}
          title="图片裁剪弹窗加载失败"
          description="裁剪工具暂时无法加载，当前草稿与配图仍已保留。"
        >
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
        </LazyDialogBoundary>
      )}

      {activeFocusTarget && (
        <LazyDialogBoundary
          resetKeys={[
            activeFocusTarget.type,
            activeFocusTarget.type === 'auto'
              ? activeFocusTarget.imageSrc
              : activeFocusTarget.id,
          ]}
          onClose={() => setFocusTarget(null)}
          title="图片焦点设置加载失败"
          description="焦点设置弹窗暂时无法加载，当前草稿与配图仍已保留。"
        >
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
        </LazyDialogBoundary>
      )}
    </>
  );
}
