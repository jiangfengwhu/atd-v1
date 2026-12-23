import {
  ArrowLeft,
  AtSign,
  Ban,
  Bookmark,
  ChevronRight,
  CornerDownRight,
  Eye,
  Flag,
  Hash,
  Heart,
  History,
  Home,
  Image as ImageIcon,
  Loader2,
  Lock,
  MessageCircle,
  Pencil,
  Pin,
  PinOff,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  UserCheck,
  VolumeX,
  X,
} from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { HashtagText } from '@/components/HashtagText';
import { LinkPreview } from '@/components/LinkPreview';
import { MentionTextarea } from '@/components/MentionTextarea';
import {
  MuteOptionsDialog,
  type MuteTarget,
} from '@/components/MuteOptionsDialog';
import { OfficialBadge } from '@/components/OfficialBadge';
import { PostEditHistoryDialog } from '@/components/PostEditHistoryDialog';
import {
  normalizePostImages,
  PostImagesGrid,
} from '@/components/PostImagesGrid';
import { PostPollCard } from '@/components/PostPollCard';
import { QuotedPostCard } from '@/components/QuotedPostCard';
import { ReportDialog, type ReportTarget } from '@/components/ReportDialog';
import { RepostMenu } from '@/components/RepostMenu';
import { SafetyActionMenu } from '@/components/SafetyActionMenu';
import { SharePostMenu } from '@/components/SharePostMenu';
import {
  TICKET_STATUS_META,
  TicketStatusBadge,
} from '@/components/TicketStatusBadge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  type PostSyncState,
  type ShareSyncState,
  usePostActions,
} from '@/hooks/usePostActions';
import {
  ApiError,
  api,
  type CommentItem,
  type CommentPagination,
  type FeedbackTicketStatus,
  type PostItem,
  type ShareChannel,
  type TrendingTopicItem,
  type UserProfile,
} from '@/lib/api';
import { extractHashtagsFromContent } from '@/lib/hashtags';
import { getReplyPolicyOption } from '@/lib/replyPolicy';
import {
  buildPostHref,
  buildTopicHref,
  buildUserHref,
  handleClientNavigation,
} from '@/lib/routes';
import { emitSafetySync, useSafetySync } from '@/lib/safetySync';
import { getPrimaryPreviewUrl } from '@/lib/urlParser';
import { cn, formatRelativeTime, isPostEdited } from '@/lib/utils';

const COMMENT_PAGE_SIZE = 30;

const INITIAL_COMMENT_PAGINATION: CommentPagination = {
  totalTopLevel: 0,
  hasMore: false,
  nextCursor: null,
};

function mergeCommentsChronologically(
  existing: CommentItem[],
  incoming: CommentItem[],
): CommentItem[] {
  const byId = new Map<string, CommentItem>();
  for (const item of existing) {
    byId.set(item.id, item);
  }
  for (const item of incoming) {
    byId.set(item.id, { ...item, replies: item.replies ?? [] });
  }
  return Array.from(byId.values()).sort(
    (a, b) =>
      a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
  );
}

export function getPostSummaryTitle(post: PostItem): string {
  const firstNonEmptyLine = post.content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.length > 0);

  if (!firstNonEmptyLine) {
    return `${post.author.nickname} 的动态`;
  }

  const normalized = firstNonEmptyLine.replace(/\s+/g, ' ').trim();
  if (!normalized) {
    return `${post.author.nickname} 的动态`;
  }

  const maxLength = 42;
  return normalized.length > maxLength
    ? `${normalized.slice(0, maxLength)}…`
    : normalized;
}

interface PostDetailViewProps {
  postId: string;
  targetCommentId?: string | null;
  currentUser: UserProfile | null;
  initialEditMode?: boolean;
  onEditModeConsumed?: () => void;
  shareSync?: ShareSyncState | null;
  postSync?: PostSyncState | null;
  topics?: TrendingTopicItem[];
  onBack: () => void;
  onGoFeed: () => void;
  onOpenPost: (postId: string) => void;
  onRequireAuth: () => void;
  onPostUpdated: (post: PostItem) => void;
  onPostDeleted: (postId: string) => void;
  onQuotePost?: (post: PostItem) => void;
  onShareViaDm?: (post: PostItem) => void;
  onPostShared?: (
    postId: string,
    sharesCount: number,
    channel?: ShareChannel,
  ) => void;
  onToast?: (message: string) => void;
  onOpenAuthor?: (userId: string) => void;
  onSelectTag?: (tag: string) => void;
  onPostLoaded?: (
    post: PostItem | null,
    error: string | null,
    meta?: { notFound?: boolean },
  ) => void;
}

export function PostDetailView({
  postId,
  targetCommentId,
  currentUser,
  initialEditMode = false,
  onEditModeConsumed,
  shareSync,
  postSync,
  topics: sharedTopics,
  onBack,
  onGoFeed,
  onOpenPost,
  onRequireAuth,
  onPostUpdated,
  onPostDeleted,
  onQuotePost,
  onShareViaDm,
  onPostShared,
  onToast,
  onOpenAuthor,
  onSelectTag,
  onPostLoaded,
}: PostDetailViewProps) {
  const [post, setPost] = React.useState<PostItem | null>(null);
  const [comments, setComments] = React.useState<CommentItem[]>([]);
  const [commentPagination, setCommentPagination] =
    React.useState<CommentPagination>(INITIAL_COMMENT_PAGINATION);
  const [loadingMoreComments, setLoadingMoreComments] = React.useState(false);
  const [loadMoreCommentsError, setLoadMoreCommentsError] = React.useState<
    string | null
  >(null);
  const [loading, setLoading] = React.useState(true);
  const [commentText, setCommentText] = React.useState('');
  const [submittingComment, setSubmittingComment] = React.useState(false);
  const [replyTarget, setReplyTarget] = React.useState<{
    commentId: string;
    replyToUserId?: string;
    replyToNickname: string;
  } | null>(null);
  const [replyText, setReplyText] = React.useState('');
  const [submittingReply, setSubmittingReply] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);
  const [togglingPin, setTogglingPin] = React.useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = React.useState(false);
  const [deleteError, setDeleteError] = React.useState<string | null>(null);
  const [isEditingPost, setIsEditingPost] = React.useState(false);
  const [editContent, setEditContent] = React.useState('');
  const [editImageUrl, setEditImageUrl] = React.useState('');
  const [editTags, setEditTags] = React.useState<string[]>([]);
  const [addingTag, setAddingTag] = React.useState(false);
  const [newTagInput, setNewTagInput] = React.useState('');
  const [savingPost, setSavingPost] = React.useState(false);
  const [editError, setEditError] = React.useState<string | null>(null);
  const [historyDialogOpen, setHistoryDialogOpen] = React.useState(false);
  const [deleteCommentTarget, setDeleteCommentTarget] = React.useState<{
    id: string;
    repliesCount: number;
  } | null>(null);
  const [deletingComment, setDeletingComment] = React.useState(false);
  const [deleteCommentError, setDeleteCommentError] = React.useState<
    string | null
  >(null);
  const [deleteReplyTarget, setDeleteReplyTarget] = React.useState<{
    commentId: string;
    replyId: string;
  } | null>(null);
  const [deletingReply, setDeletingReply] = React.useState(false);
  const [deleteReplyError, setDeleteReplyError] = React.useState<string | null>(
    null,
  );
  const [isAdmin, setIsAdmin] = React.useState(false);
  const [selectedTicketStatus, setSelectedTicketStatus] = React.useState<
    '' | FeedbackTicketStatus
  >('');
  const [error, setError] = React.useState<string | null>(null);
  const [errorKind, setErrorKind] = React.useState<
    'not_found' | 'transient' | null
  >(null);
  const [reloadKey, setReloadKey] = React.useState(0);
  const [actionError, setActionError] = React.useState<string | null>(null);

  const [reportTarget, setReportTarget] = React.useState<ReportTarget | null>(
    null,
  );
  const [muteTarget, setMuteTarget] = React.useState<MuteTarget | null>(null);
  const [blockTarget, setBlockTarget] = React.useState<{
    userId: string;
    nickname: string;
  } | null>(null);
  const [blocking, setBlocking] = React.useState(false);
  const [blockError, setBlockError] = React.useState<string | null>(null);
  const [authorMuted, setAuthorMuted] = React.useState(false);
  const [authorBlocked, setAuthorBlocked] = React.useState(false);
  const [authorSafetyBusy, setAuthorSafetyBusy] = React.useState(false);

  const [relatedPosts, setRelatedPosts] = React.useState<PostItem[]>([]);
  const [relatedLabel, setRelatedLabel] = React.useState<string>('相关推荐');
  const [relatedTopics, setRelatedTopics] = React.useState<TrendingTopicItem[]>(
    [],
  );
  const [highlightedCommentId, setHighlightedCommentId] = React.useState<
    string | null
  >(null);

  const commentTextareaRef = React.useRef<HTMLTextAreaElement | null>(null);
  const activePostIdRef = React.useRef(postId);
  activePostIdRef.current = postId;
  const onPostUpdatedRef = React.useRef(onPostUpdated);
  onPostUpdatedRef.current = onPostUpdated;
  const onPostLoadedRef = React.useRef(onPostLoaded);
  onPostLoadedRef.current = onPostLoaded;
  const onToastRef = React.useRef(onToast);
  onToastRef.current = onToast;
  const viewedPostIdRef = React.useRef<string | null>(null);
  const handledTargetCommentKeyRef = React.useRef<string | null>(null);
  const targetCommentAutoLoadCountRef = React.useRef(0);
  const highlightTimerRef = React.useRef<number | null>(null);

  const currentUserId = currentUser?.id ?? null;

  React.useEffect(() => {
    void currentUserId;
    void reloadKey;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setErrorKind(null);
    setActionError(null);
    setLoadMoreCommentsError(null);
    setLoadingMoreComments(false);
    setCommentPagination(INITIAL_COMMENT_PAGINATION);
    setConfirmDeleteOpen(false);
    setDeleteError(null);
    setIsEditingPost(false);
    setEditError(null);
    setAddingTag(false);
    setNewTagInput('');
    setHistoryDialogOpen(false);
    setDeleteCommentTarget(null);
    setDeleteCommentError(null);
    setDeleteReplyTarget(null);
    setDeleteReplyError(null);
    setReplyTarget(null);
    setReplyText('');
    setSelectedTicketStatus('');
    setRelatedPosts([]);

    api
      .adminMe()
      .then((res) => {
        if (!cancelled) setIsAdmin(Boolean(res.authenticated));
      })
      .catch(() => {
        if (!cancelled) setIsAdmin(false);
      });

    api
      .getPost(postId)
      .then((res) => {
        if (cancelled) return;
        setPost(res.post);
        setComments(res.comments);
        setCommentPagination(
          res.commentPagination ?? {
            totalTopLevel: res.comments.length,
            hasMore: false,
            nextCursor: null,
          },
        );
        setError(null);
        setErrorKind(null);
        onPostLoadedRef.current?.(res.post, null, { notFound: false });

        if (viewedPostIdRef.current !== postId) {
          viewedPostIdRef.current = postId;
          api
            .recordPostView(postId)
            .then((viewRes) => {
              if (cancelled) return;
              const nextPost = { ...res.post, viewsCount: viewRes.viewsCount };
              setPost((prev) =>
                prev && prev.id === postId
                  ? { ...prev, viewsCount: viewRes.viewsCount }
                  : prev,
              );
              onPostUpdatedRef.current(nextPost);
            })
            .catch(() => {});
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setPost(null);
        setComments([]);
        setCommentPagination(INITIAL_COMMENT_PAGINATION);
        const isNotFound = err instanceof ApiError && err.status === 404;
        const message =
          err instanceof ApiError
            ? err.message
            : isNotFound
              ? '该动态不存在或已被删除'
              : '网络异常或服务暂时不可用，请稍后重试';
        setError(message);
        setErrorKind(isNotFound ? 'not_found' : 'transient');
        onPostLoadedRef.current?.(null, message, { notFound: isNotFound });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [postId, currentUserId, reloadKey]);

  React.useEffect(() => {
    void postId;
    void currentUserId;
    setAuthorMuted(false);
    setAuthorBlocked(false);
  }, [postId, currentUserId]);

  useSafetySync((event) => {
    if (event.action === 'block' || event.action === 'mute') {
      setComments((prev) =>
        prev
          .filter((cm) => cm.author.id !== event.userId)
          .map((cm) => ({
            ...cm,
            replies: (cm.replies ?? []).filter(
              (rp) => rp.author.id !== event.userId,
            ),
          })),
      );
      if (post && post.author.id === event.userId) {
        if (event.action === 'block') {
          setAuthorBlocked(true);
        } else {
          setAuthorMuted(true);
        }
      }
      return;
    }

    if (post && post.author.id === event.userId) {
      if (event.action === 'unblock') {
        setAuthorBlocked(false);
      } else if (event.action === 'unmute') {
        setAuthorMuted(false);
      }
      setReloadKey((k) => k + 1);
    }
  });

  const handleUnmuteAuthor = React.useCallback(async () => {
    if (!currentUser || !post || authorSafetyBusy) return;
    setAuthorSafetyBusy(true);
    try {
      await api.unmuteUser(post.author.id);
      emitSafetySync({
        userId: post.author.id,
        action: 'unmute',
        nickname: post.author.nickname,
      });
      onToastRef.current?.(`已取消屏蔽 ${post.author.nickname}`);
    } catch (err) {
      onToastRef.current?.(
        err instanceof ApiError ? err.message : '取消屏蔽失败',
      );
    } finally {
      setAuthorSafetyBusy(false);
    }
  }, [currentUser, post, authorSafetyBusy]);

  const handleUnblockAuthor = React.useCallback(async () => {
    if (!currentUser || !post || authorSafetyBusy) return;
    setAuthorSafetyBusy(true);
    try {
      await api.unblockUser(post.author.id);
      emitSafetySync({
        userId: post.author.id,
        action: 'unblock',
        nickname: post.author.nickname,
      });
      onToastRef.current?.(`已解除对 ${post.author.nickname} 的拉黑`);
    } catch (err) {
      onToastRef.current?.(
        err instanceof ApiError ? err.message : '解除拉黑失败',
      );
    } finally {
      setAuthorSafetyBusy(false);
    }
  }, [currentUser, post, authorSafetyBusy]);

  React.useEffect(() => {
    void postId;
    void targetCommentId;
    handledTargetCommentKeyRef.current = null;
    targetCommentAutoLoadCountRef.current = 0;
    setHighlightedCommentId(null);
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
      highlightTimerRef.current = null;
    }
  }, [postId, targetCommentId]);

  React.useEffect(() => {
    return () => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
        highlightTimerRef.current = null;
      }
    };
  }, []);

  React.useEffect(() => {
    if (!targetCommentId || loading || !post || post.id !== postId) {
      return;
    }

    const targetKey = `${postId}:${targetCommentId}`;
    if (handledTargetCommentKeyRef.current === targetKey) {
      return;
    }

    const existsInComments = comments.some(
      (cm) =>
        cm.id === targetCommentId ||
        (cm.replies ?? []).some((rp) => rp.id === targetCommentId),
    );

    if (existsInComments) {
      handledTargetCommentKeyRef.current = targetKey;
      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      window.requestAnimationFrame(() => {
        const el = document.getElementById(`comment-${targetCommentId}`);
        if (el) {
          el.scrollIntoView({
            behavior: prefersReducedMotion ? 'auto' : 'smooth',
            block: 'center',
          });
        }
      });

      setHighlightedCommentId(targetCommentId);
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
      highlightTimerRef.current = window.setTimeout(() => {
        setHighlightedCommentId((curr) =>
          curr === targetCommentId ? null : curr,
        );
        highlightTimerRef.current = null;
      }, 3600);
      return;
    }

    if (
      commentPagination.hasMore &&
      commentPagination.nextCursor &&
      !loadingMoreComments &&
      targetCommentAutoLoadCountRef.current < 5
    ) {
      targetCommentAutoLoadCountRef.current += 1;
      const requestPostId = post.id;
      const nextCursor = commentPagination.nextCursor;
      setLoadingMoreComments(true);
      setLoadMoreCommentsError(null);
      api
        .getPostComments(requestPostId, {
          cursor: nextCursor,
          limit: COMMENT_PAGE_SIZE,
        })
        .then((res) => {
          if (activePostIdRef.current !== requestPostId) return;
          setComments((prev) =>
            mergeCommentsChronologically(prev, res.comments),
          );
          setCommentPagination(res.commentPagination);
        })
        .catch(() => {
          if (activePostIdRef.current !== requestPostId) return;
          handledTargetCommentKeyRef.current = targetKey;
          onToastRef.current?.('目标评论可能已被删除');
        })
        .finally(() => {
          if (activePostIdRef.current === requestPostId) {
            setLoadingMoreComments(false);
          }
        });
      return;
    }

    if (!loadingMoreComments) {
      handledTargetCommentKeyRef.current = targetKey;
      onToastRef.current?.('目标评论可能已被删除');
    }
  }, [
    targetCommentId,
    loading,
    post,
    postId,
    comments,
    commentPagination.hasMore,
    commentPagination.nextCursor,
    loadingMoreComments,
  ]);

  const loadedPostId = post?.id ?? null;
  const loadedAuthorId = post?.author.id ?? null;
  const loadedAuthorNickname = post?.author.nickname ?? '';
  const loadedPrimaryTag = post?.tags[0] ?? null;

  const hasSharedTopics = sharedTopics !== undefined;

  // Load lightweight related posts (same tag or same author) and hot topics
  React.useEffect(() => {
    if (!loadedPostId || !loadedAuthorId) return;
    let cancelled = false;

    const loadRelated = async () => {
      try {
        let collected: PostItem[] = [];
        let heading = `${loadedAuthorNickname} 的更多动态`;

        if (loadedPrimaryTag) {
          heading = `#${loadedPrimaryTag} 相关动态`;
          const tagRes = await api
            .listPosts({ tag: loadedPrimaryTag, limit: 5 })
            .catch(() => null);
          if (tagRes) {
            collected = tagRes.posts.filter((item) => item.id !== loadedPostId);
          }
        }

        if (collected.length < 3) {
          const authorRes = await api
            .getUserActivity<PostItem>(loadedAuthorId, 'posts', 5, 0)
            .catch(() => null);
          if (authorRes) {
            const seen = new Set(collected.map((item) => item.id));
            seen.add(loadedPostId);
            for (const item of authorRes.items) {
              if (!seen.has(item.id)) {
                seen.add(item.id);
                collected.push(item);
              }
            }
            if (!loadedPrimaryTag || collected.length > 0) {
              heading =
                loadedPrimaryTag &&
                collected.some((item) => item.tags.includes(loadedPrimaryTag))
                  ? `#${loadedPrimaryTag} 与作者相关动态`
                  : `${loadedAuthorNickname} 的更多动态`;
            }
          }
        }

        if (!cancelled) {
          setRelatedPosts(collected.slice(0, 4));
          setRelatedLabel(heading);
        }
      } catch {
        // Ignore non-critical recommendation failures
      }
    };

    const loadTopics = async () => {
      if (hasSharedTopics) return;
      try {
        const res = await api.getDiscoverTopics(6);
        if (!cancelled) {
          setRelatedTopics(res.topics);
        }
      } catch {
        // Ignore non-critical topic failures
      }
    };

    void loadRelated();
    void loadTopics();

    return () => {
      cancelled = true;
    };
  }, [
    loadedPostId,
    loadedAuthorId,
    loadedAuthorNickname,
    loadedPrimaryTag,
    hasSharedTopics,
  ]);

  const {
    handleToggleLike,
    handleToggleBookmark,
    handleToggleRepost,
    handlePostShared,
  } = usePostActions({
    currentUser,
    shareSync,
    postSync,
    onRequireAuth,
    onActionError: onToast,
    onLikeOptimistic: (targetPostId) => {
      if (!post || post.id !== targetPostId) return undefined;
      const prevLiked = post.likedByMe;
      const prevCount = post.likesCount;
      const nextLiked = !prevLiked;
      const nextCount = Math.max(0, prevCount + (nextLiked ? 1 : -1));
      setPost((prev) =>
        prev && prev.id === targetPostId
          ? { ...prev, likedByMe: nextLiked, likesCount: nextCount }
          : prev,
      );
      return () => {
        setPost((prev) =>
          prev && prev.id === targetPostId
            ? { ...prev, likedByMe: prevLiked, likesCount: prevCount }
            : prev,
        );
      };
    },
    onBookmarkOptimistic: (targetPostId) => {
      if (!post || post.id !== targetPostId) return undefined;
      const prevBookmarked = post.bookmarkedByMe;
      const prevCount = post.bookmarksCount;
      const nextBookmarked = !prevBookmarked;
      const nextCount = Math.max(0, prevCount + (nextBookmarked ? 1 : -1));
      setPost((prev) =>
        prev && prev.id === targetPostId
          ? {
              ...prev,
              bookmarkedByMe: nextBookmarked,
              bookmarksCount: nextCount,
            }
          : prev,
      );
      return () => {
        setPost((prev) =>
          prev && prev.id === targetPostId
            ? {
                ...prev,
                bookmarkedByMe: prevBookmarked,
                bookmarksCount: prevCount,
              }
            : prev,
        );
      };
    },
    onRepostOptimistic: (targetPostId, currentlyReposted) => {
      if (!post || post.id !== targetPostId) return undefined;
      const prevReposted = Boolean(post.repostedByMe);
      const prevCount = post.repostsCount ?? 0;
      const nextReposted = !currentlyReposted;
      const nextCount = Math.max(0, prevCount + (nextReposted ? 1 : -1));
      setPost((prev) =>
        prev && prev.id === targetPostId
          ? {
              ...prev,
              repostedByMe: nextReposted,
              repostsCount: nextCount,
            }
          : prev,
      );
      return () => {
        setPost((prev) =>
          prev && prev.id === targetPostId
            ? {
                ...prev,
                repostedByMe: prevReposted,
                repostsCount: prevCount,
              }
            : prev,
        );
      };
    },
    onLikeToggled: (targetPostId, res) => {
      if (!post || post.id !== targetPostId) return;
      const updated = {
        ...post,
        likedByMe: res.liked,
        likesCount: res.likesCount,
      };
      setPost(updated);
      onPostUpdated(updated);
    },
    onBookmarkToggled: (targetPostId, res) => {
      if (!post || post.id !== targetPostId) return;
      const updated = {
        ...post,
        bookmarkedByMe: res.bookmarked,
        bookmarksCount: res.bookmarksCount,
      };
      setPost(updated);
      onPostUpdated(updated);
    },
    onRepostToggled: (targetPostId, res) => {
      if (!post || post.id !== targetPostId) return;
      const updated = {
        ...post,
        repostedByMe: res.reposted,
        repostsCount: res.repostsCount,
        quotesCount: res.quotesCount,
      };
      setPost(updated);
      onPostUpdated(updated);
      onToast?.(res.reposted ? '已转发到主页' : '已取消转发');
    },
    onShareSynced: (sharedPostId, sharesCount) => {
      setPost((prev) =>
        prev && prev.id === sharedPostId ? { ...prev, sharesCount } : prev,
      );
    },
    onPostSynced: (syncedPostId, patch) => {
      setPost((prev) =>
        prev && prev.id === syncedPostId ? { ...prev, ...patch } : prev,
      );
    },
    onPostShared: (sharedPostId, sharesCount, channel) => {
      if (post && post.id === sharedPostId) {
        onPostUpdated({ ...post, sharesCount });
      }
      onPostShared?.(sharedPostId, sharesCount, channel);
    },
  });

  const fallbackTags = React.useMemo(() => {
    if (!post?.tags || post.tags.length === 0) return [];
    const inlineSet = new Set(extractHashtagsFromContent(post.content));
    return post.tags.filter((t) => !inlineSet.has(t));
  }, [post]);

  const postImages = React.useMemo(
    () => (post ? normalizePostImages(post) : []),
    [post],
  );

  const [failedImagesKey, setFailedImagesKey] = React.useState<string | null>(
    null,
  );
  const imagesKey = React.useMemo(
    () =>
      post && postImages.length > 0
        ? `${post.id}:${postImages.map((img) => img.url).join('|')}`
        : '',
    [post, postImages],
  );
  const allImagesFailed = Boolean(imagesKey && failedImagesKey === imagesKey);

  const primaryPreviewUrl = React.useMemo(() => {
    if (!post) return null;
    return getPrimaryPreviewUrl(post.content);
  }, [post]);

  const shouldFallbackToLinkPreview = Boolean(
    allImagesFailed && primaryPreviewUrl,
  );

  const headingTitle = React.useMemo(
    () => (post ? getPostSummaryTitle(post) : ''),
    [post],
  );

  const primaryTag = post?.tags[0] ?? null;

  const effectiveTopics = sharedTopics ?? relatedTopics;

  const displayTopics = React.useMemo(() => {
    const merged: string[] = [];
    const seen = new Set<string>();
    for (const tag of post?.tags ?? []) {
      if (!seen.has(tag)) {
        seen.add(tag);
        merged.push(tag);
      }
    }
    for (const item of effectiveTopics) {
      if (!seen.has(item.tag)) {
        seen.add(item.tag);
        merged.push(item.tag);
      }
    }
    return merged.slice(0, 8);
  }, [post?.tags, effectiveTopics]);

  const handleTagLinkClick = (tag: string, e?: React.MouseEvent) => {
    if (!onSelectTag) return;
    if (e) {
      handleClientNavigation(e, () => onSelectTag(tag));
      return;
    }
    onSelectTag(tag);
  };

  const handleAuthorLinkClick = (userId: string, e?: React.MouseEvent) => {
    if (!onOpenAuthor) return;
    if (e) {
      handleClientNavigation(e, () => onOpenAuthor(userId));
      return;
    }
    onOpenAuthor(userId);
  };

  const handleHomeLinkClick = (e: React.MouseEvent) => {
    handleClientNavigation(e, onGoFeed);
  };

  const handleRelatedPostClick = (
    targetPostId: string,
    e: React.MouseEvent,
  ) => {
    handleClientNavigation(e, () => onOpenPost(targetPostId));
  };

  const submitComment = async () => {
    if (!post || submittingComment) return;
    const canAdminUpdate = Boolean(
      isAdmin && post.feedbackTicket && selectedTicketStatus,
    );
    if (post.canReply === false && !canAdminUpdate) {
      return;
    }
    if (!currentUser && !canAdminUpdate) {
      onRequireAuth();
      return;
    }
    const text = commentText.trim();
    if (!text) return;

    setSubmittingComment(true);
    setActionError(null);
    try {
      const res = await api.addComment(
        post.id,
        text,
        canAdminUpdate && selectedTicketStatus
          ? {
              ticketStatus: selectedTicketStatus,
              ...(post.canReply === false ? { asOfficial: true } : {}),
            }
          : undefined,
      );
      setComments((prev) =>
        mergeCommentsChronologically(prev, [
          { ...res.comment, replies: res.comment.replies ?? [] },
        ]),
      );
      setCommentPagination((prev) => ({
        ...prev,
        totalTopLevel: prev.totalTopLevel + 1,
      }));
      const updated = {
        ...post,
        commentsCount: post.commentsCount + 1,
        ...(res.feedbackTicket ? { feedbackTicket: res.feedbackTicket } : {}),
      };
      setPost(updated);
      onPostUpdated(updated);
      setCommentText('');
      setSelectedTicketStatus('');
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : '发表评论失败');
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitComment();
  };

  const handleInsertAtSymbol = () => {
    const el = commentTextareaRef.current;
    if (!el) return;
    const start = el.selectionStart ?? commentText.length;
    const end = el.selectionEnd ?? commentText.length;
    const needsLeadingSpace = start > 0 && !/\s/.test(commentText[start - 1]);
    const insertText = needsLeadingSpace ? ' @' : '@';
    const nextValue =
      `${commentText.slice(0, start)}${insertText}${commentText.slice(end)}`.slice(
        0,
        1000,
      );
    const nextCaret = Math.min(start + insertText.length, 1000);
    setCommentText(nextValue);
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(nextCaret, nextCaret);
      el.dispatchEvent(new Event('click', { bubbles: true }));
    });
  };

  const handleLoadMoreComments = async () => {
    if (
      !post ||
      loadingMoreComments ||
      !commentPagination.hasMore ||
      !commentPagination.nextCursor
    ) {
      return;
    }

    const requestPostId = post.id;
    setLoadingMoreComments(true);
    setLoadMoreCommentsError(null);
    try {
      const res = await api.getPostComments(requestPostId, {
        cursor: commentPagination.nextCursor,
        limit: COMMENT_PAGE_SIZE,
      });
      if (activePostIdRef.current !== requestPostId) return;
      setComments((prev) => mergeCommentsChronologically(prev, res.comments));
      setCommentPagination(res.commentPagination);
    } catch (err) {
      if (activePostIdRef.current !== requestPostId) return;
      setLoadMoreCommentsError(
        err instanceof ApiError ? err.message : '加载更多评论失败，请重试',
      );
    } finally {
      if (activePostIdRef.current === requestPostId) {
        setLoadingMoreComments(false);
      }
    }
  };

  const handleOpenReply = (
    commentId: string,
    replyToNickname: string,
    replyToUserId?: string,
  ) => {
    if (post?.canReply === false) {
      return;
    }
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setReplyTarget({ commentId, replyToNickname, replyToUserId });
    setReplyText('');
  };

  const submitReply = async () => {
    if (!post || !replyTarget || submittingReply) return;
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const text = replyText.trim();
    if (!text) return;

    setSubmittingReply(true);
    setActionError(null);
    try {
      const res = await api.addReply(
        post.id,
        replyTarget.commentId,
        text,
        replyTarget.replyToUserId,
      );
      setComments((prev) =>
        prev.map((cm) =>
          cm.id === replyTarget.commentId
            ? { ...cm, replies: [...(cm.replies ?? []), res.reply] }
            : cm,
        ),
      );
      const updated = { ...post, commentsCount: post.commentsCount + 1 };
      setPost(updated);
      onPostUpdated(updated);
      setReplyTarget(null);
      setReplyText('');
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : '发表回复失败');
    } finally {
      setSubmittingReply(false);
    }
  };

  const handleSubmitReply = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitReply();
  };

  const openEditMode = React.useCallback((targetPost: PostItem) => {
    setEditContent(targetPost.content);
    setEditImageUrl(targetPost.imageUrl ?? '');
    setEditTags(targetPost.tags ?? []);
    setEditError(null);
    setAddingTag(false);
    setNewTagInput('');
    setIsEditingPost(true);
  }, []);

  const onEditModeConsumedRef = React.useRef(onEditModeConsumed);
  onEditModeConsumedRef.current = onEditModeConsumed;

  React.useEffect(() => {
    if (
      initialEditMode &&
      post &&
      post.id === postId &&
      currentUser?.id === post.author.id &&
      !isEditingPost
    ) {
      openEditMode(post);
      onEditModeConsumedRef.current?.();
    }
  }, [
    initialEditMode,
    post,
    postId,
    currentUser?.id,
    isEditingPost,
    openEditMode,
  ]);

  const handleAddEditTag = () => {
    const clean = newTagInput.trim().replace(/^#+/, '').slice(0, 24);
    if (!clean) {
      setAddingTag(false);
      setNewTagInput('');
      return;
    }
    if (!editTags.includes(clean) && editTags.length < 8) {
      setEditTags((prev) => [...prev, clean]);
    }
    setAddingTag(false);
    setNewTagInput('');
  };

  const handleRemoveEditTag = (tagToRemove: string) => {
    setEditTags((prev) => prev.filter((t) => t !== tagToRemove));
    const escaped = tagToRemove.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const inlineTagPattern = new RegExp(
      `(^|\\s)#${escaped}(?=\\s|$|[.,!?;:，。！？；：])`,
      'g',
    );
    setEditContent((prev) =>
      prev.replace(inlineTagPattern, '$1').replace(/[ \t]{2,}/g, ' '),
    );
  };

  const handleSavePostEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !post ||
      !currentUser ||
      currentUser.id !== post.author.id ||
      savingPost
    )
      return;
    const trimmedContent = editContent.trim();
    if (trimmedContent.length < 1 || trimmedContent.length > 5000) {
      setEditError('正文长度需在 1 到 5000 个字符之间');
      return;
    }

    setSavingPost(true);
    setEditError(null);
    try {
      const res = await api.updatePost(post.id, {
        content: trimmedContent,
        imageUrl: editImageUrl.trim(),
        tags: editTags,
      });
      setPost(res.post);
      onPostUpdated(res.post);
      setIsEditingPost(false);
      onToast?.('动态已更新');
    } catch (err) {
      setEditError(
        err instanceof ApiError ? err.message : '保存修改失败，请稍后重试',
      );
    } finally {
      setSavingPost(false);
    }
  };

  const handleDelete = async () => {
    if (
      !post ||
      !currentUser ||
      currentUser.id !== post.author.id ||
      deleting
    ) {
      return;
    }
    setDeleting(true);
    setDeleteError(null);
    try {
      await api.deletePost(post.id);
      setConfirmDeleteOpen(false);
      onPostDeleted(post.id);
      onBack();
    } catch (err) {
      setDeleteError(
        err instanceof ApiError ? err.message : '删除动态失败，请稍后重试',
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleConfirmDeleteComment = async () => {
    if (!post || !deleteCommentTarget || deletingComment) return;
    setDeletingComment(true);
    setDeleteCommentError(null);
    try {
      const res = await api.deleteComment(post.id, deleteCommentTarget.id);
      setComments((prev) =>
        prev.filter((cm) => cm.id !== deleteCommentTarget.id),
      );
      setCommentPagination((prev) => ({
        ...prev,
        totalTopLevel: Math.max(0, prev.totalTopLevel - 1),
      }));
      if (replyTarget?.commentId === deleteCommentTarget.id) {
        setReplyTarget(null);
        setReplyText('');
      }
      const updated = { ...post, commentsCount: res.commentsCount };
      setPost(updated);
      onPostUpdated(updated);
      setDeleteCommentTarget(null);
      onToast?.('评论已删除');
    } catch (err) {
      setDeleteCommentError(
        err instanceof ApiError ? err.message : '删除评论失败，请稍后重试',
      );
    } finally {
      setDeletingComment(false);
    }
  };

  const handleConfirmDeleteReply = async () => {
    if (!post || !deleteReplyTarget || deletingReply) return;
    setDeletingReply(true);
    setDeleteReplyError(null);
    try {
      const res = await api.deleteReply(
        post.id,
        deleteReplyTarget.commentId,
        deleteReplyTarget.replyId,
      );
      setComments((prev) =>
        prev.map((cm) =>
          cm.id === deleteReplyTarget.commentId
            ? {
                ...cm,
                replies: (cm.replies ?? []).filter(
                  (rp) => rp.id !== deleteReplyTarget.replyId,
                ),
              }
            : cm,
        ),
      );
      const updated = { ...post, commentsCount: res.commentsCount };
      setPost(updated);
      onPostUpdated(updated);
      setDeleteReplyTarget(null);
      onToast?.('回复已删除');
    } catch (err) {
      setDeleteReplyError(
        err instanceof ApiError ? err.message : '删除回复失败，请稍后重试',
      );
    } finally {
      setDeletingReply(false);
    }
  };

  return (
    <div data-testid="post-detail-view" className="pt-3 pb-6 md:pt-5 space-y-4">
      {/* Top Back Button + Semantic Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line-subtle bg-surface px-3.5 py-2.5 shadow-card">
        <div className="flex min-w-0 items-center gap-2.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onBack}
            aria-label="返回"
            className="h-8 shrink-0 gap-1 rounded-full px-2.5 text-xs font-semibold text-ink-secondary hover:bg-surface-muted hover:text-ink-primary"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>返回</span>
          </Button>

          <span
            aria-hidden="true"
            className="h-4 w-px shrink-0 bg-line-strong"
          />

          <nav
            aria-label="面包屑"
            className="flex min-w-0 items-center gap-1 text-xs text-ink-secondary"
          >
            <ol className="flex min-w-0 items-center gap-1">
              <li className="shrink-0">
                <a
                  href="/"
                  onClick={handleHomeLinkClick}
                  className="inline-flex items-center gap-1 font-medium text-ink-secondary transition-colors hover:text-accent-text"
                >
                  <Home className="h-3.5 w-3.5" />
                  <span>首页</span>
                </a>
              </li>
              {primaryTag && (
                <>
                  <li aria-hidden="true" className="shrink-0 text-ink-muted">
                    <ChevronRight className="h-3.5 w-3.5" />
                  </li>
                  <li className="min-w-0 truncate max-w-[140px] sm:max-w-[200px]">
                    <a
                      href={buildTopicHref(primaryTag)}
                      onClick={(e) => handleTagLinkClick(primaryTag, e)}
                      className="font-medium text-accent-text transition-colors hover:underline"
                    >
                      #{primaryTag}
                    </a>
                  </li>
                </>
              )}
              <li aria-hidden="true" className="shrink-0 text-ink-muted">
                <ChevronRight className="h-3.5 w-3.5" />
              </li>
              <li
                aria-current="page"
                className="truncate font-semibold text-ink-primary"
              >
                动态详情
              </li>
            </ol>
          </nav>
        </div>
      </div>

      {loading ? (
        <div className="flex min-h-[320px] flex-col items-center justify-center gap-3 rounded-2xl border border-line-subtle bg-surface p-10 shadow-card">
          <Loader2 className="h-6 w-6 animate-spin text-accent" />
          <p className="text-xs text-ink-secondary">正在加载动态详情...</p>
        </div>
      ) : post ? (
        <>
          {/* Main Semantic Article */}
          <article className="overflow-hidden rounded-2xl border border-line-subtle bg-surface shadow-card">
            {/* Author Header */}
            <header className="flex items-center justify-between gap-3 border-b border-line-subtle px-5 py-4">
              <div className="flex min-w-0 items-center gap-3">
                <a
                  href={buildUserHref(post.author.id)}
                  onClick={(e) => handleAuthorLinkClick(post.author.id, e)}
                  aria-label={`查看 ${post.author.nickname} 的主页`}
                  className="shrink-0 transition-opacity hover:opacity-80"
                >
                  <AvatarBadge
                    nickname={post.author.nickname}
                    seed={post.author.avatarSeed}
                    avatarUrl={post.author.avatarUrl}
                    size="md"
                  />
                </a>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <a
                      href={buildUserHref(post.author.id)}
                      onClick={(e) => handleAuthorLinkClick(post.author.id, e)}
                      className="truncate text-sm font-bold text-ink-primary transition-colors hover:text-accent-text"
                    >
                      {post.author.nickname}
                    </a>
                    {post.author.isOfficial && (
                      <OfficialBadge label={post.author.officialBadge} />
                    )}
                    {post.isPinned && (
                      <span
                        data-testid="post-detail-pinned-badge"
                        className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent-text"
                      >
                        <Pin className="h-2.5 w-2.5" />
                        已置顶
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-ink-muted">
                    <time dateTime={post.createdAt}>
                      {formatRelativeTime(post.createdAt)}
                    </time>
                    {(Boolean(post.editedAt) || isPostEdited(post)) && (
                      <>
                        <span aria-hidden="true">·</span>
                        <button
                          type="button"
                          data-testid="post-edited-badge"
                          onClick={() => setHistoryDialogOpen(true)}
                          title={
                            post.editedAt || post.updatedAt
                              ? `最近编辑于 ${formatRelativeTime(post.editedAt || post.updatedAt || post.createdAt)}，点击查看编辑历史`
                              : '已编辑，点击查看编辑历史'
                          }
                          className="inline-flex items-center gap-1 rounded-full bg-surface-subtle px-2 py-0.5 text-[11px] font-medium text-ink-secondary transition-colors hover:bg-surface-muted hover:text-accent-text"
                        >
                          <History className="h-3 w-3" />
                          <span>已编辑</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {currentUser?.id === post.author.id ? (
                <div className="flex shrink-0 items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    data-testid="pin-post-button"
                    onClick={async () => {
                      if (togglingPin) return;
                      const nextPinned = !post.isPinned;
                      setTogglingPin(true);
                      try {
                        if (nextPinned) {
                          await api.pinMyPost(post.id);
                        } else {
                          await api.unpinMyPost();
                        }
                        const updatedPost: PostItem = {
                          ...post,
                          isPinned: nextPinned,
                        };
                        setPost(updatedPost);
                        onPostUpdated(updatedPost);
                        onToast?.(
                          nextPinned ? '已置顶到个人主页' : '已取消置顶',
                        );
                      } catch (err) {
                        onToast?.(
                          err instanceof ApiError
                            ? err.message
                            : '置顶操作失败，请稍后重试',
                        );
                      } finally {
                        setTogglingPin(false);
                      }
                    }}
                    disabled={deleting || savingPost || togglingPin}
                    className={cn(
                      'shrink-0',
                      post.isPinned
                        ? 'bg-accent-soft text-accent-text hover:bg-accent-soft/80'
                        : 'text-ink-secondary hover:bg-accent-soft hover:text-accent-text',
                    )}
                  >
                    {togglingPin ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : post.isPinned ? (
                      <PinOff className="h-3.5 w-3.5" />
                    ) : (
                      <Pin className="h-3.5 w-3.5" />
                    )}
                    {post.isPinned ? '取消置顶' : '置顶到主页'}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    data-testid="edit-post-button"
                    onClick={() => {
                      if (isEditingPost) {
                        setIsEditingPost(false);
                        setEditError(null);
                      } else {
                        openEditMode(post);
                      }
                    }}
                    disabled={deleting || savingPost || togglingPin}
                    className={cn(
                      'shrink-0',
                      isEditingPost
                        ? 'bg-accent-soft text-accent-text hover:bg-accent-soft/80'
                        : 'text-ink-secondary hover:bg-accent-soft hover:text-accent-text',
                    )}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    编辑
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setDeleteError(null);
                      setConfirmDeleteOpen(true);
                    }}
                    disabled={deleting || savingPost}
                    className="shrink-0 text-danger-fg hover:bg-danger-bg hover:text-danger-fg"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    删除
                  </Button>
                </div>
              ) : (
                <SafetyActionMenu
                  ariaLabel="更多动态操作"
                  triggerTestId="post-detail-more-menu"
                  isMuted={authorMuted}
                  isBlocked={authorBlocked}
                  hideBlock={Boolean(post.author.isOfficial)}
                  reportLabel="举报动态"
                  onMute={() => {
                    if (!currentUser) {
                      onRequireAuth();
                      return;
                    }
                    setMuteTarget({
                      userId: post.author.id,
                      nickname: post.author.nickname,
                    });
                  }}
                  onUnmute={() => {
                    void handleUnmuteAuthor();
                  }}
                  onBlock={() => {
                    if (!currentUser) {
                      onRequireAuth();
                      return;
                    }
                    setBlockError(null);
                    setBlockTarget({
                      userId: post.author.id,
                      nickname: post.author.nickname,
                    });
                  }}
                  onUnblock={() => {
                    void handleUnblockAuthor();
                  }}
                  onReport={() => {
                    if (!currentUser) {
                      onRequireAuth();
                      return;
                    }
                    setReportTarget({
                      targetType: 'post',
                      targetId: post.id,
                      targetAuthorId: post.author.id,
                      targetAuthorNickname: post.author.nickname,
                      targetAuthorIsOfficial: post.author.isOfficial,
                      previewText: post.content,
                    });
                  }}
                />
              )}
            </header>

            {/* Article Body or Inline Edit Panel */}
            <div className="px-5 py-5 space-y-4">
              {post.feedbackTicket && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line-subtle bg-surface-subtle px-3.5 py-2.5">
                  <TicketStatusBadge status={post.feedbackTicket.status} />
                  <span className="text-[11px] text-ink-muted">
                    工单编号 {post.feedbackTicket.id.slice(0, 12)}
                  </span>
                </div>
              )}

              {isEditingPost ? (
                <form
                  onSubmit={handleSavePostEdit}
                  data-testid="inline-post-edit-form"
                  className="rounded-xl border border-line-strong bg-surface-subtle p-4 sm:p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-ink-primary">
                      编辑帖子内容
                    </span>
                    <span className="text-xs text-ink-muted">
                      支持 #话题标签 与 @提及 · {editContent.trim().length}/5000
                    </span>
                  </div>

                  <textarea
                    data-testid="edit-post-content-input"
                    value={editContent}
                    onChange={(e) => setEditContent(e.target.value)}
                    rows={6}
                    maxLength={5000}
                    placeholder="输入动态正文，支持 #话题标签..."
                    className="w-full resize-y rounded-lg border border-line-strong bg-surface p-3.5 text-sm leading-relaxed text-ink-primary placeholder:text-ink-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent-soft transition-colors"
                  />

                  {/* Editable Topic Tag Chips */}
                  <div className="space-y-2">
                    <span className="block text-xs font-medium text-ink-secondary">
                      话题标签
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      {editTags.map((tag) => (
                        <span
                          key={tag}
                          data-testid={`edit-tag-chip-${tag}`}
                          className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-xs font-medium text-accent-text"
                        >
                          <span>{tag}</span>
                          <button
                            type="button"
                            aria-label={`移除标签 ${tag}`}
                            onClick={() => handleRemoveEditTag(tag)}
                            className="rounded-full p-0.5 transition-colors hover:bg-accent/20"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                      {addingTag ? (
                        <div className="inline-flex items-center gap-1.5">
                          <Input
                            data-testid="edit-add-tag-input"
                            value={newTagInput}
                            onChange={(e) => setNewTagInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleAddEditTag();
                              } else if (e.key === 'Escape') {
                                setAddingTag(false);
                                setNewTagInput('');
                              }
                            }}
                            placeholder="输入标签名"
                            maxLength={24}
                            autoFocus
                            className="h-7 w-28 rounded-full px-2.5 text-xs"
                          />
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={handleAddEditTag}
                            className="h-7 rounded-full px-2.5 text-xs"
                          >
                            确定
                          </Button>
                        </div>
                      ) : (
                        editTags.length < 8 && (
                          <button
                            type="button"
                            data-testid="edit-add-tag-btn"
                            onClick={() => setAddingTag(true)}
                            className="inline-flex items-center gap-1 rounded-full border border-line-subtle bg-surface px-3 py-1 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink-primary"
                          >
                            <Plus className="h-3 w-3" />
                            <span>添加标签</span>
                          </button>
                        )
                      )}
                    </div>
                  </div>

                  {/* Optional Image URL Input */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="edit-post-image-url"
                      className="block text-xs font-medium text-ink-secondary"
                    >
                      配图链接（可选）
                    </label>
                    <div className="relative">
                      <ImageIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
                      <Input
                        id="edit-post-image-url"
                        data-testid="edit-post-image-input"
                        type="text"
                        value={editImageUrl}
                        onChange={(e) => setEditImageUrl(e.target.value)}
                        placeholder="输入图片 URL 或站内上传路径..."
                        className="h-9 pl-9 text-xs"
                      />
                    </div>
                  </div>

                  {editError && (
                    <div
                      role="alert"
                      className="rounded-xl border border-danger-border bg-danger-bg px-3 py-2 text-xs text-danger-fg"
                    >
                      {editError}
                    </div>
                  )}

                  <div className="flex items-center justify-end gap-2.5 pt-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={savingPost}
                      onClick={() => {
                        setIsEditingPost(false);
                        setEditError(null);
                      }}
                    >
                      取消
                    </Button>
                    <Button
                      type="submit"
                      size="sm"
                      data-testid="save-post-edit-btn"
                      disabled={savingPost || !editContent.trim()}
                    >
                      {savingPost && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      )}
                      保存修改
                    </Button>
                  </div>
                </form>
              ) : authorBlocked || authorMuted ? (
                <>
                  <h1 className="sr-only">{headingTitle}</h1>
                  <div
                    data-testid="post-detail-hidden-card"
                    className="rounded-xl border border-line-strong bg-surface-subtle p-5 text-center space-y-3"
                  >
                    <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-surface text-ink-secondary shadow-sm ring-1 ring-line-subtle">
                      {authorBlocked ? (
                        <Ban className="h-5 w-5 text-danger-fg" />
                      ) : (
                        <VolumeX className="h-5 w-5 text-warning-fg" />
                      )}
                    </div>
                    <div className="space-y-1">
                      <p className="text-sm font-bold text-ink-primary">
                        {authorBlocked ? '已拉黑该作者' : '已屏蔽该作者'}
                      </p>
                      <p className="text-xs leading-relaxed text-ink-secondary">
                        {authorBlocked
                          ? `你已拉黑 ${post.author.nickname}，该动态正文与对方评论已折叠隐藏，主信息流与收藏夹也已同步隐藏其内容。`
                          : `你已屏蔽 ${post.author.nickname}，该动态正文与对方评论已折叠隐藏，主信息流与收藏夹也已同步隐藏其内容。`}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                      {authorBlocked && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          data-testid="post-detail-unblock-btn"
                          disabled={authorSafetyBusy}
                          onClick={() => void handleUnblockAuthor()}
                        >
                          {authorSafetyBusy && (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          )}
                          解除拉黑
                        </Button>
                      )}
                      {authorMuted && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          data-testid="post-detail-unmute-btn"
                          disabled={authorSafetyBusy}
                          onClick={() => void handleUnmuteAuthor()}
                        >
                          {authorSafetyBusy && (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          )}
                          取消屏蔽
                        </Button>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        data-testid="post-detail-back-feed-btn"
                        onClick={onGoFeed}
                      >
                        返回信息流
                      </Button>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <h1 className="sr-only">{headingTitle}</h1>

                  {post.content.trim().length > 0 && (
                    <p className="whitespace-pre-wrap text-[15px] sm:text-base leading-relaxed text-ink-primary break-words">
                      <HashtagText
                        content={post.content}
                        mentions={post.mentions}
                        onSelectTag={(tag) => handleTagLinkClick(tag)}
                        onSelectMention={(mention) =>
                          handleAuthorLinkClick(mention.userId)
                        }
                      />
                    </p>
                  )}

                  {post.poll ? (
                    <PostPollCard
                      postId={post.id}
                      poll={post.poll}
                      isAuthenticated={Boolean(currentUser)}
                      onRequireAuth={onRequireAuth}
                      onPollUpdated={(_postId, updatedPoll) => {
                        setPost((prev) => {
                          if (!prev) return prev;
                          const nextPost = { ...prev, poll: updatedPoll };
                          onPostUpdated(nextPost);
                          return nextPost;
                        });
                      }}
                      onToast={onToast}
                    />
                  ) : postImages.length > 0 && !shouldFallbackToLinkPreview ? (
                    <PostImagesGrid
                      key={imagesKey || post.id}
                      images={postImages}
                      fallbackAlt={headingTitle || '动态配图'}
                      variant="detail"
                      onAllImagesError={() => setFailedImagesKey(imagesKey)}
                    />
                  ) : primaryPreviewUrl ? (
                    <LinkPreview url={primaryPreviewUrl} />
                  ) : null}

                  {post.quotedPost && (
                    <QuotedPostCard
                      quotedPost={post.quotedPost}
                      onOpenPost={onOpenPost}
                    />
                  )}

                  {(post.tags.length > 0 || fallbackTags.length > 0) && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {post.tags.map((tag) => (
                        <a
                          key={tag}
                          href={buildTopicHref(tag)}
                          onClick={(e) => handleTagLinkClick(tag, e)}
                          className="inline-flex items-center gap-0.5 rounded-full border border-line-subtle bg-surface-subtle px-2.5 py-1 text-xs font-medium text-accent-text transition-colors hover:bg-accent-soft"
                        >
                          <Hash className="h-3 w-3" />
                          {tag}
                        </a>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Action Bar: Like, Bookmark, Share, Views */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle px-5 py-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => handleToggleLike(post.id)}
                  aria-pressed={post.likedByMe}
                  aria-label={post.likedByMe ? '取消点赞' : '点赞'}
                  className={cn(
                    'h-8 rounded-full gap-1.5 px-3 text-xs',
                    post.likedByMe &&
                      'border-danger-border bg-danger-bg text-danger-fg hover:bg-danger-bg/80',
                  )}
                >
                  <Heart
                    className={cn(
                      'h-3.5 w-3.5',
                      post.likedByMe && 'fill-current',
                    )}
                  />
                  <span className="tabular-nums">{post.likesCount}</span>
                </Button>
                <RepostMenu
                  post={post}
                  placement="down"
                  align="left"
                  triggerVariant="detail"
                  onToggleRepost={handleToggleRepost}
                  onQuotePost={onQuotePost}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => handleToggleBookmark(post.id)}
                  aria-label={post.bookmarkedByMe ? '取消收藏' : '收藏'}
                  className={cn(
                    'h-8 rounded-full gap-1.5 px-3 text-xs',
                    post.bookmarkedByMe &&
                      'border-warning-border bg-warning-bg text-warning-fg hover:bg-warning-bg/80',
                  )}
                >
                  <Bookmark
                    className={cn(
                      'h-3.5 w-3.5',
                      post.bookmarkedByMe && 'fill-current',
                    )}
                  />
                  <span className="tabular-nums">
                    {post.bookmarksCount ?? 0}
                  </span>
                </Button>
                <SharePostMenu
                  post={post}
                  placement="down"
                  align="left"
                  triggerVariant="detail"
                  onShareViaDm={(targetPost) => onShareViaDm?.(targetPost)}
                  onShareSuccess={handlePostShared}
                  onToast={onToast}
                />
              </div>

              <span className="inline-flex items-center gap-1 text-xs text-ink-muted">
                <Eye className="h-3.5 w-3.5" />
                <span className="tabular-nums">{post.viewsCount ?? 0}</span>
              </span>
            </div>
          </article>

          {/* Comments Section */}
          <section
            aria-label="评论区"
            className="rounded-2xl border border-line-subtle bg-surface p-5 shadow-card space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-sm font-bold text-ink-primary">
                <MessageCircle className="h-4 w-4 text-ink-secondary" />
                <h2>评论 ({post.commentsCount})</h2>
              </div>
              {post.replyPolicy && post.replyPolicy !== 'everyone' && (
                <span
                  data-testid="detail-reply-policy-badge"
                  className="inline-flex items-center gap-1 rounded-full bg-surface-muted px-2.5 py-0.5 text-[11px] font-medium text-ink-secondary"
                >
                  {post.replyPolicy === 'following' ? (
                    <UserCheck className="h-3 w-3 shrink-0" />
                  ) : post.replyPolicy === 'mentioned' ? (
                    <AtSign className="h-3 w-3 shrink-0" />
                  ) : (
                    <Lock className="h-3 w-3 shrink-0" />
                  )}
                  <span>
                    {getReplyPolicyOption(post.replyPolicy).badgeLabel}
                  </span>
                </span>
              )}
            </div>

            {actionError && (
              <div className="rounded-xl border border-danger-border bg-danger-bg px-3 py-2 text-xs text-danger-fg">
                {actionError}
              </div>
            )}

            {isAdmin && post.feedbackTicket && (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-info-border bg-info-bg px-3 py-2">
                <span className="text-xs font-semibold text-info-fg">
                  管理员工单联动：
                </span>
                <select
                  aria-label="变更工单状态"
                  data-testid="admin-ticket-status-select"
                  value={selectedTicketStatus}
                  onChange={(e) =>
                    setSelectedTicketStatus(
                      e.target.value as '' | FeedbackTicketStatus,
                    )
                  }
                  className="rounded-lg border border-line-subtle bg-surface px-2.5 py-1 text-xs font-medium text-ink-primary focus:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <option value="">仅回复（不变更状态）</option>
                  {(
                    ['confirmed', 'in_progress', 'launched', 'closed'] as const
                  ).map((st) => (
                    <option key={st} value={st}>
                      更新为：{TICKET_STATUS_META[st].label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {post.canReply === false &&
            !(isAdmin && post.feedbackTicket && selectedTicketStatus) ? (
              <div
                role="status"
                data-testid="reply-disabled-notice"
                className="flex items-center gap-2.5 rounded-2xl border border-line-subtle bg-surface-subtle px-4 py-3 text-xs font-medium text-ink-secondary"
              >
                <Lock className="h-4 w-4 shrink-0 text-ink-muted" />
                <span>
                  {post.replyDisabledReason ||
                    getReplyPolicyOption(post.replyPolicy).disabledReason ||
                    '当前无法发表评论'}
                </span>
              </div>
            ) : (
              <form onSubmit={handleAddComment}>
                <div className="rounded-2xl border border-line-strong bg-surface-subtle p-3 transition-colors focus-within:border-accent focus-within:bg-surface focus-within:ring-2 focus-within:ring-accent/20">
                  <MentionTextarea
                    textareaRef={commentTextareaRef}
                    testId="comment-mention-textarea"
                    ariaLabel="发表评论"
                    value={commentText}
                    onChange={setCommentText}
                    onSubmitShortcut={() => {
                      void submitComment();
                    }}
                    placeholder={
                      currentUser ||
                      (isAdmin && post.feedbackTicket && selectedTicketStatus)
                        ? '写下你的评论或补充建议，支持换行与 @提及...'
                        : '登录后即可发表评论'
                    }
                    maxLength={1000}
                    rows={2}
                    minHeight={56}
                    maxHeight={200}
                    disabled={submittingComment}
                    popoverClassName="mt-14"
                  />
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-2.5">
                    <div className="flex items-center gap-2 text-xs text-ink-muted">
                      <button
                        type="button"
                        onClick={handleInsertAtSymbol}
                        aria-label="插入 @提及"
                        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-muted hover:text-accent-text"
                      >
                        <AtSign className="h-3.5 w-3.5" />
                        <span>提及</span>
                      </button>
                      <span className="hidden sm:inline text-[11px] text-ink-muted">
                        Cmd+Enter 发送
                      </span>
                      {commentText.length > 0 && (
                        <span className="text-[11px] tabular-nums text-ink-muted">
                          {commentText.length}/1000
                        </span>
                      )}
                    </div>
                    <Button
                      type="submit"
                      disabled={submittingComment || !commentText.trim()}
                      className="h-8 shrink-0 rounded-full px-4 text-xs"
                    >
                      {submittingComment ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Send className="h-3.5 w-3.5" />
                      )}
                      发送
                    </Button>
                  </div>
                </div>
              </form>
            )}

            {comments.length === 0 ? (
              <p className="py-8 text-center text-xs text-ink-muted">
                {post.canReply === false
                  ? '暂无评论'
                  : '还没有评论，来做第一个留言的人吧'}
              </p>
            ) : (
              <ul className="space-y-3">
                {comments.map((cm) => {
                  const replies = cm.replies ?? [];
                  const isReplyingHere = replyTarget?.commentId === cm.id;
                  const canDeleteComment =
                    isAdmin ||
                    (Boolean(currentUser) &&
                      !cm.ticketEvent &&
                      (currentUser?.id === cm.author.id ||
                        currentUser?.id === post.author.id));
                  return (
                    <li
                      key={cm.id}
                      id={`comment-${cm.id}`}
                      data-highlighted={
                        highlightedCommentId === cm.id ? 'true' : undefined
                      }
                      className={cn(
                        'rounded-2xl bg-surface-subtle p-3.5 text-sm space-y-2 motion-safe:transition-colors duration-300',
                        highlightedCommentId === cm.id &&
                          'ring-2 ring-accent bg-accent-soft/50',
                      )}
                    >
                      <div className="flex gap-2.5">
                        <a
                          href={buildUserHref(cm.author.id)}
                          onClick={(e) =>
                            handleAuthorLinkClick(cm.author.id, e)
                          }
                          aria-label={`查看 ${cm.author.nickname} 的主页`}
                          className="shrink-0 mt-0.5"
                        >
                          <AvatarBadge
                            nickname={cm.author.nickname}
                            seed={cm.author.avatarSeed}
                            avatarUrl={cm.author.avatarUrl}
                            size="sm"
                          />
                        </a>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-1.5">
                              <a
                                href={buildUserHref(cm.author.id)}
                                onClick={(e) =>
                                  handleAuthorLinkClick(cm.author.id, e)
                                }
                                className="truncate font-semibold text-ink-primary transition-colors hover:text-accent-text"
                              >
                                {cm.author.nickname}
                              </a>
                              {cm.author.isOfficial && (
                                <OfficialBadge
                                  label={cm.author.officialBadge}
                                />
                              )}
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <time
                                dateTime={cm.createdAt}
                                className="text-[11px] text-ink-muted"
                              >
                                {formatRelativeTime(cm.createdAt)}
                              </time>
                              <button
                                type="button"
                                disabled={post.canReply === false}
                                title={
                                  post.canReply === false
                                    ? post.replyDisabledReason ||
                                      getReplyPolicyOption(post.replyPolicy)
                                        .disabledReason ||
                                      '当前无法回复'
                                    : undefined
                                }
                                onClick={() =>
                                  handleOpenReply(
                                    cm.id,
                                    cm.author.nickname,
                                    cm.author.id,
                                  )
                                }
                                className={cn(
                                  'text-xs font-medium transition-colors',
                                  post.canReply === false
                                    ? 'cursor-not-allowed text-ink-muted opacity-50'
                                    : 'text-ink-secondary hover:text-accent-text',
                                )}
                              >
                                回复
                              </button>
                              {currentUser?.id !== cm.author.id && (
                                <button
                                  type="button"
                                  data-testid={`report-comment-btn-${cm.id}`}
                                  onClick={() => {
                                    if (!currentUser) {
                                      onRequireAuth();
                                      return;
                                    }
                                    setReportTarget({
                                      targetType: 'comment',
                                      targetId: cm.id,
                                      targetAuthorId: cm.author.id,
                                      targetAuthorNickname: cm.author.nickname,
                                      targetAuthorIsOfficial:
                                        cm.author.isOfficial,
                                      previewText: cm.content,
                                    });
                                  }}
                                  className="inline-flex items-center gap-0.5 text-xs font-medium text-ink-muted transition-colors hover:text-danger-fg"
                                  aria-label="举报评论"
                                >
                                  <Flag className="h-3 w-3" />
                                  <span>举报</span>
                                </button>
                              )}
                              {canDeleteComment && (
                                <button
                                  type="button"
                                  data-testid={`delete-comment-btn-${cm.id}`}
                                  onClick={() => {
                                    setDeleteCommentError(null);
                                    setDeleteCommentTarget({
                                      id: cm.id,
                                      repliesCount: replies.length,
                                    });
                                  }}
                                  className="text-xs font-medium text-ink-muted transition-colors hover:text-danger-fg"
                                >
                                  删除
                                </button>
                              )}
                            </div>
                          </div>
                          {cm.ticketEvent && (
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                              <TicketStatusBadge
                                status={cm.ticketEvent.toStatus}
                                prefix="工单状态："
                                testId="comment-ticket-status"
                              />
                              <span className="text-[11px] text-ink-muted">
                                ({cm.ticketEvent.fromStatusLabel} →{' '}
                                {cm.ticketEvent.toStatusLabel})
                              </span>
                            </div>
                          )}
                          <p className="mt-1 whitespace-pre-wrap text-ink-secondary break-words">
                            <HashtagText
                              content={cm.content}
                              mentions={cm.mentions}
                              onSelectTag={(tag) => handleTagLinkClick(tag)}
                              onSelectMention={(mention) =>
                                handleAuthorLinkClick(mention.userId)
                              }
                            />
                          </p>
                        </div>
                      </div>

                      {replies.length > 0 && (
                        <ul className="ml-6 sm:ml-8 space-y-2 border-l-2 border-line-subtle pl-3">
                          {replies.map((rp) => (
                            <li
                              key={rp.id}
                              id={`comment-${rp.id}`}
                              data-highlighted={
                                highlightedCommentId === rp.id
                                  ? 'true'
                                  : undefined
                              }
                              className={cn(
                                'flex gap-2 rounded-xl px-2 py-1.5 -mx-2 text-xs motion-safe:transition-colors duration-300',
                                highlightedCommentId === rp.id &&
                                  'ring-2 ring-accent bg-accent-soft/50',
                              )}
                            >
                              <a
                                href={buildUserHref(rp.author.id)}
                                onClick={(e) =>
                                  handleAuthorLinkClick(rp.author.id, e)
                                }
                                aria-label={`查看 ${rp.author.nickname} 的主页`}
                                className="shrink-0 mt-0.5"
                              >
                                <AvatarBadge
                                  nickname={rp.author.nickname}
                                  seed={rp.author.avatarSeed}
                                  avatarUrl={rp.author.avatarUrl}
                                  size="sm"
                                />
                              </a>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex flex-wrap items-center gap-1">
                                    <a
                                      href={buildUserHref(rp.author.id)}
                                      onClick={(e) =>
                                        handleAuthorLinkClick(rp.author.id, e)
                                      }
                                      className="font-semibold text-ink-primary hover:text-accent-text"
                                    >
                                      {rp.author.nickname}
                                    </a>
                                    {rp.replyToUser && (
                                      <span className="text-ink-muted">
                                        回复 @{rp.replyToUser.nickname}
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-2 shrink-0">
                                    <time
                                      dateTime={rp.createdAt}
                                      className="text-[11px] text-ink-muted"
                                    >
                                      {formatRelativeTime(rp.createdAt)}
                                    </time>
                                    <button
                                      type="button"
                                      disabled={post.canReply === false}
                                      title={
                                        post.canReply === false
                                          ? post.replyDisabledReason ||
                                            getReplyPolicyOption(
                                              post.replyPolicy,
                                            ).disabledReason ||
                                            '当前无法回复'
                                          : undefined
                                      }
                                      onClick={() =>
                                        handleOpenReply(
                                          cm.id,
                                          rp.author.nickname,
                                          rp.author.id,
                                        )
                                      }
                                      className={cn(
                                        'text-[11px] font-medium',
                                        post.canReply === false
                                          ? 'cursor-not-allowed text-ink-muted opacity-50'
                                          : 'text-ink-secondary hover:text-accent-text',
                                      )}
                                    >
                                      回复
                                    </button>
                                    {currentUser?.id !== rp.author.id && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (!currentUser) {
                                            onRequireAuth();
                                            return;
                                          }
                                          setReportTarget({
                                            targetType: 'comment',
                                            targetId: rp.id,
                                            targetAuthorId: rp.author.id,
                                            targetAuthorNickname:
                                              rp.author.nickname,
                                            targetAuthorIsOfficial:
                                              rp.author.isOfficial,
                                            previewText: rp.content,
                                          });
                                        }}
                                        className="text-[11px] font-medium text-ink-muted hover:text-danger-fg"
                                      >
                                        举报
                                      </button>
                                    )}
                                    {(isAdmin ||
                                      (Boolean(currentUser) &&
                                        (currentUser?.id === rp.author.id ||
                                          currentUser?.id ===
                                            post.author.id))) && (
                                      <button
                                        type="button"
                                        data-testid={`delete-reply-btn-${rp.id}`}
                                        onClick={() => {
                                          setDeleteReplyError(null);
                                          setDeleteReplyTarget({
                                            commentId: cm.id,
                                            replyId: rp.id,
                                          });
                                        }}
                                        className="text-[11px] font-medium text-ink-muted transition-colors hover:text-danger-fg"
                                      >
                                        删除
                                      </button>
                                    )}
                                  </div>
                                </div>
                                <p className="mt-0.5 whitespace-pre-wrap text-ink-secondary break-words">
                                  <HashtagText
                                    content={rp.content}
                                    mentions={rp.mentions}
                                    onSelectTag={(tag) =>
                                      handleTagLinkClick(tag)
                                    }
                                    onSelectMention={(mention) =>
                                      handleAuthorLinkClick(mention.userId)
                                    }
                                  />
                                </p>
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}

                      {isReplyingHere && (
                        <form
                          onSubmit={handleSubmitReply}
                          className="ml-6 sm:ml-8 flex items-start gap-2 pt-1.5"
                        >
                          <CornerDownRight className="mt-2.5 h-3.5 w-3.5 shrink-0 text-ink-muted" />
                          <div className="min-w-0 flex-1 rounded-xl border border-line-strong bg-surface p-2.5 transition-colors focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/20">
                            <MentionTextarea
                              testId="reply-mention-textarea"
                              ariaLabel={`回复 @${replyTarget.replyToNickname}`}
                              value={replyText}
                              onChange={setReplyText}
                              onSubmitShortcut={() => {
                                void submitReply();
                              }}
                              placeholder={`回复 @${replyTarget.replyToNickname}...`}
                              maxLength={1000}
                              rows={2}
                              minHeight={44}
                              maxHeight={160}
                              disabled={submittingReply}
                              autoFocus
                              textareaClassName="text-xs leading-relaxed"
                              popoverClassName="mt-12"
                            />
                            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-2">
                              <span className="text-[11px] text-ink-muted">
                                支持 @提及 · Cmd+Enter 发送
                              </span>
                              <div className="flex items-center gap-1.5">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => setReplyTarget(null)}
                                  className="h-7 rounded-full px-2.5 text-xs"
                                >
                                  取消
                                </Button>
                                <Button
                                  type="submit"
                                  size="sm"
                                  disabled={
                                    submittingReply || !replyText.trim()
                                  }
                                  className="h-7 rounded-full px-3 text-xs"
                                >
                                  {submittingReply ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    '发送'
                                  )}
                                </Button>
                              </div>
                            </div>
                          </div>
                        </form>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}

            {(commentPagination.hasMore ||
              loadMoreCommentsError ||
              comments.length > 0) && (
              <div
                data-testid="comments-pagination-footer"
                className="flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-3.5"
              >
                <span className="text-xs text-ink-muted tabular-nums">
                  已加载 {comments.length} /{' '}
                  {Math.max(commentPagination.totalTopLevel, comments.length)}{' '}
                  条评论
                </span>

                <div className="flex items-center gap-2">
                  {loadMoreCommentsError && (
                    <span className="text-xs text-danger-fg">
                      {loadMoreCommentsError}
                    </span>
                  )}
                  {commentPagination.hasMore && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      data-testid="load-more-comments-button"
                      disabled={loadingMoreComments}
                      onClick={() => {
                        void handleLoadMoreComments();
                      }}
                      className="h-8 rounded-full px-4 text-xs font-medium"
                    >
                      {loadingMoreComments ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          <span>加载中...</span>
                        </>
                      ) : (
                        <span>加载更多评论</span>
                      )}
                    </Button>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* Related Topics & Recommended Posts for Internal Linking */}
          {(relatedPosts.length > 0 || displayTopics.length > 0) && (
            <aside
              aria-label="相关推荐"
              className="rounded-2xl border border-line-subtle bg-surface p-5 shadow-card space-y-5"
            >
              {displayTopics.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-ink-primary">
                    <Hash className="h-3.5 w-3.5 text-accent-text" />
                    <h2>相关话题</h2>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {displayTopics.map((tag) => (
                      <a
                        key={tag}
                        href={buildTopicHref(tag)}
                        onClick={(e) => handleTagLinkClick(tag, e)}
                        className="inline-flex items-center gap-0.5 rounded-full border border-line-subtle bg-surface-subtle px-3 py-1 text-xs font-medium text-accent-text transition-colors hover:border-info-border hover:bg-accent-soft"
                      >
                        <Hash className="h-3 w-3" />
                        <span>{tag}</span>
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {relatedPosts.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-ink-primary">
                    <Sparkles className="h-3.5 w-3.5 text-warning" />
                    <h2>{relatedLabel}</h2>
                  </div>
                  <ul className="divide-y divide-line-subtle">
                    {relatedPosts.map((item) => {
                      const itemTitle = getPostSummaryTitle(item);
                      return (
                        <li
                          key={item.id}
                          className="py-2.5 first:pt-0 last:pb-0"
                        >
                          <a
                            href={buildPostHref(item.id)}
                            onClick={(e) => handleRelatedPostClick(item.id, e)}
                            className="group block rounded-xl px-2 py-1.5 -mx-2 transition-colors hover:bg-surface-subtle"
                          >
                            <p className="line-clamp-2 text-sm font-semibold text-ink-primary transition-colors group-hover:text-accent-text">
                              {itemTitle}
                            </p>
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-ink-muted">
                              <span>{item.author.nickname}</span>
                              <span>·</span>
                              <time dateTime={item.createdAt}>
                                {formatRelativeTime(item.createdAt)}
                              </time>
                              <span>·</span>
                              <span>{item.likesCount} 赞</span>
                              <span>·</span>
                              <span>{item.commentsCount} 评论</span>
                            </div>
                          </a>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </aside>
          )}
        </>
      ) : (
        /* Standalone 404 / Transient Error State */
        <div
          data-testid="post-detail-error"
          data-error-kind={errorKind ?? 'transient'}
          className="flex flex-col items-center justify-center rounded-2xl border border-line-subtle bg-surface px-6 py-16 text-center shadow-card space-y-4"
        >
          <h1 className="text-lg font-bold text-ink-primary">
            {errorKind === 'not_found' ? '无法访问该动态' : '动态加载失败'}
          </h1>
          <p className="max-w-sm text-sm text-ink-secondary">
            {error ||
              (errorKind === 'not_found'
                ? '该动态不存在或已被删除'
                : '网络异常或服务暂时不可用，请稍后重试')}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {errorKind !== 'not_found' && (
              <Button
                type="button"
                size="sm"
                onClick={() => setReloadKey((k) => k + 1)}
                className="h-9 rounded-full px-5 text-xs font-semibold"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                重新加载
              </Button>
            )}
            <a
              href="/"
              onClick={handleHomeLinkClick}
              className={cn(
                'inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-5 text-xs font-semibold transition-colors',
                errorKind === 'not_found'
                  ? 'bg-accent text-accent-foreground hover:bg-accent-hover'
                  : 'border border-line-subtle bg-surface text-ink-secondary hover:bg-surface-subtle hover:text-ink-primary',
              )}
            >
              <Home className="h-3.5 w-3.5" />
              返回社区首页
            </a>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmDeleteOpen}
        onOpenChange={(open) => {
          if (!deleting) {
            setConfirmDeleteOpen(open);
            if (!open) setDeleteError(null);
          }
        }}
        title="确认删除这条动态？"
        description="删除后将永久移除该动态及其全部评论与互动记录，此操作无法撤销。"
        confirmLabel="确认删除"
        cancelLabel="取消"
        variant="destructive"
        loading={deleting}
        error={deleteError}
        onConfirm={handleDelete}
        testId="delete-post-confirm-dialog"
      />

      <ConfirmDialog
        open={Boolean(blockTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setBlockTarget(null);
            setBlockError(null);
          }
        }}
        title={`确认拉黑 ${blockTarget?.nickname || '该用户'}？`}
        description="拉黑后将解除双方关注关系，阻断私信、评论与通知，并在动态流中隐藏对方内容。"
        confirmLabel="确认拉黑"
        loading={blocking}
        error={blockError}
        testId="block-user-confirm-dialog"
        onConfirm={async () => {
          if (!blockTarget || blocking) return;
          setBlocking(true);
          setBlockError(null);
          try {
            await api.blockUser(blockTarget.userId);
            const blockedId = blockTarget.userId;
            const nickname = blockTarget.nickname;
            emitSafetySync({
              userId: blockedId,
              action: 'block',
              nickname,
            });
            setBlockTarget(null);
            onToast?.(`已拉黑 ${nickname}`);
          } catch (err) {
            setBlockError(err instanceof ApiError ? err.message : '拉黑失败');
          } finally {
            setBlocking(false);
          }
        }}
      />

      <MuteOptionsDialog
        open={Boolean(muteTarget)}
        target={muteTarget}
        onOpenChange={(open) => {
          if (!open) setMuteTarget(null);
        }}
        onMuted={({ nickname }) => {
          onToast?.(`已屏蔽 ${nickname}`);
        }}
      />

      <ReportDialog
        open={Boolean(reportTarget)}
        target={reportTarget}
        onOpenChange={(open) => {
          if (!open) setReportTarget(null);
        }}
        onSubmitted={(msg) => onToast?.(msg)}
        onQuickMuted={(_mutedId, nickname) => {
          onToast?.(`已屏蔽 ${nickname || '该用户'}`);
        }}
        onQuickBlocked={(_blockedId, nickname) => {
          onToast?.(`已拉黑 ${nickname || '该用户'}`);
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteCommentTarget)}
        onOpenChange={(open) => {
          if (!deletingComment && !open) {
            setDeleteCommentTarget(null);
            setDeleteCommentError(null);
          }
        }}
        title="确认删除这条评论？"
        description={
          deleteCommentTarget && deleteCommentTarget.repliesCount > 0
            ? `确定删除该评论吗？该评论包含 ${deleteCommentTarget.repliesCount} 条回复，删除后将一并移除。`
            : '确定删除该评论吗？删除后将无法恢复。'
        }
        confirmLabel="确认删除"
        cancelLabel="取消"
        variant="destructive"
        loading={deletingComment}
        error={deleteCommentError}
        onConfirm={handleConfirmDeleteComment}
        testId="delete-comment-confirm-dialog"
      />

      <ConfirmDialog
        open={Boolean(deleteReplyTarget)}
        onOpenChange={(open) => {
          if (!deletingReply && !open) {
            setDeleteReplyTarget(null);
            setDeleteReplyError(null);
          }
        }}
        title="确认删除这条回复？"
        description="确定删除该条回复吗？删除后将无法恢复。"
        confirmLabel="确认删除"
        cancelLabel="取消"
        variant="destructive"
        loading={deletingReply}
        error={deleteReplyError}
        onConfirm={handleConfirmDeleteReply}
        testId="delete-reply-confirm-dialog"
      />

      <PostEditHistoryDialog
        open={historyDialogOpen}
        postId={post?.id ?? null}
        onOpenChange={setHistoryDialogOpen}
      />
    </div>
  );
}
