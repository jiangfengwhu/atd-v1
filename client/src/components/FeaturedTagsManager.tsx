import {
  MAX_FEATURED_TAGS,
  normalizeFeaturedTagInput,
} from '@shared/featured-tags';
import {
  ArrowDown,
  ArrowUp,
  Hash,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import * as React from 'react';
import { ProfileCurationManagerCard } from '@/components/ProfileCurationManagerCard';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  type ProfileCurationLoadContext,
  useProfileCurationList,
} from '@/hooks/useProfileCurationList';
import type { FeaturedTagItem, FeaturedTagSuggestionItem } from '@/lib/api';
import { ApiError } from '@/lib/apiClient';
import {
  emitFeaturedTagsUpdated,
  FEATURED_TAGS_UPDATED_EVENT,
  type FeaturedTagsUpdatedEventDetail,
} from '@/lib/featuredTagsEvents';
import {
  addFeaturedTag,
  getFeaturedTagSuggestions,
  getMyFeaturedTags,
  removeFeaturedTag,
  reorderFeaturedTags,
} from '@/lib/userApi';

export {
  emitFeaturedTagsUpdated,
  FEATURED_TAGS_UPDATED_EVENT,
  type FeaturedTagsUpdatedEventDetail,
};

export interface FeaturedTagsManagerProps {
  active: boolean;
  userId?: string;
  initialTags?: FeaturedTagItem[];
  onChanged?: (tags: FeaturedTagItem[]) => void;
  onToast?: (msg: string, variant?: 'success' | 'error' | 'info') => void;
}

export function FeaturedTagsManager({
  active,
  userId,
  initialTags,
  onChanged,
  onToast,
}: FeaturedTagsManagerProps) {
  const [suggestions, setSuggestions] = React.useState<
    FeaturedTagSuggestionItem[]
  >([]);
  const [busyTag, setBusyTag] = React.useState<string | null>(null);
  const [inputValue, setInputValue] = React.useState('');

  const loadTagsAndSuggestions = React.useCallback(
    async ({ isMountedRef: mountedRef }: ProfileCurationLoadContext) => {
      const [tagsRes, suggestionsRes] = await Promise.all([
        getMyFeaturedTags(),
        getFeaturedTagSuggestions(12),
      ]);
      if (mountedRef.current) {
        setSuggestions(suggestionsRes.suggestions);
      }
      return tagsRes.featuredTags;
    },
    [],
  );

  const reorderTags = React.useCallback(
    async (nextOrder: FeaturedTagItem[]) => {
      const res = await reorderFeaturedTags(nextOrder.map((t) => t.tag));
      return res.featuredTags;
    },
    [],
  );

  const notifyTagsSynced = React.useCallback(
    (nextTags: FeaturedTagItem[]) => {
      onChanged?.(nextTags);
      emitFeaturedTagsUpdated(nextTags, userId);
    },
    [onChanged, userId],
  );

  const {
    items: tags,
    syncItems: syncUpdatedTags,
    loading,
    reordering,
    error,
    setError,
    isMountedRef,
    loadData,
    handleMove,
  } = useProfileCurationList<FeaturedTagItem>({
    initialItems: initialTags,
    loadItems: loadTagsAndSuggestions,
    loadErrorMessage: '加载精选话题失败，请稍后重试',
    reorderItems: reorderTags,
    onItemsSynced: notifyTagsSynced,
    onToast,
    busy: Boolean(busyTag),
  });

  React.useEffect(() => {
    if (!active) return;
    void loadData();
  }, [active, loadData]);

  const refreshSuggestionsSilent = React.useCallback(async () => {
    try {
      const res = await getFeaturedTagSuggestions(12);
      if (isMountedRef.current) {
        setSuggestions(res.suggestions);
      }
    } catch {
      // Non-critical background refresh
    }
  }, [isMountedRef]);

  const handleAdd = async (rawTag: string, clearInput = false) => {
    if (busyTag || reordering) return;
    const normalized = normalizeFeaturedTagInput(rawTag);
    if (!normalized.ok) {
      setError(normalized.error ?? '话题名称无效');
      return;
    }
    if (tags.length >= MAX_FEATURED_TAGS) {
      setError(`最多只能添加 ${MAX_FEATURED_TAGS} 个精选话题`);
      return;
    }
    const lowerTarget = normalized.tag.toLowerCase();
    if (tags.some((item) => item.tag.toLowerCase() === lowerTarget)) {
      setError('该话题已在精选列表中');
      return;
    }

    setBusyTag(normalized.tag);
    setError(null);
    try {
      const res = await addFeaturedTag(normalized.tag);
      if (!isMountedRef.current) return;
      syncUpdatedTags(res.featuredTags);
      if (clearInput) {
        setInputValue('');
      }
      setSuggestions((prev) =>
        prev.filter((item) => item.tag.toLowerCase() !== lowerTarget),
      );
      onToast?.(
        `已添加精选话题 #${res.featuredTag?.tag ?? normalized.tag}`,
        'success',
      );
      void refreshSuggestionsSilent();
    } catch (err) {
      if (!isMountedRef.current) return;
      const msg =
        err instanceof ApiError ? err.message : '添加精选话题失败，请稍后重试';
      setError(msg);
      onToast?.(msg, 'error');
    } finally {
      if (isMountedRef.current) {
        setBusyTag(null);
      }
    }
  };

  const handleRemove = async (tag: string) => {
    if (busyTag || reordering) return;
    setBusyTag(tag);
    setError(null);
    try {
      const res = await removeFeaturedTag(tag);
      if (!isMountedRef.current) return;
      syncUpdatedTags(res.featuredTags);
      onToast?.(`已移除精选话题 #${tag}`, 'success');
      void refreshSuggestionsSilent();
    } catch (err) {
      if (!isMountedRef.current) return;
      const msg =
        err instanceof ApiError ? err.message : '移除精选话题失败，请稍后重试';
      setError(msg);
      onToast?.(msg, 'error');
    } finally {
      if (isMountedRef.current) {
        setBusyTag(null);
      }
    }
  };

  const atLimit = tags.length >= MAX_FEATURED_TAGS;
  const isBusy = Boolean(busyTag) || reordering;

  return (
    <ProfileCurationManagerCard
      testIdPrefix="featured-tags"
      icon={
        <Hash className="h-3.5 w-3.5 text-accent-text" aria-hidden="true" />
      }
      title="个人主页精选话题"
      count={tags.length}
      maxCount={MAX_FEATURED_TAGS}
      description="精选话题将展示在你的个人主页顶部，访客点击即可快速筛选你在该主题下的历史发帖与媒体。"
      topSlot={
        <div className="flex items-center gap-2">
          <Input
            type="text"
            data-testid="featured-tags-input"
            value={inputValue}
            onChange={(e) => {
              setInputValue(e.target.value);
              if (error) setError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void handleAdd(inputValue, true);
              }
            }}
            placeholder={
              atLimit
                ? `已达 ${MAX_FEATURED_TAGS} 个上限`
                : '输入话题名称（如 摄影、前端）'
            }
            disabled={atLimit || isBusy}
            className="h-9 flex-1 text-xs"
          />
          <Button
            type="button"
            size="sm"
            data-testid="featured-tags-add-btn"
            disabled={atLimit || isBusy || !inputValue.trim()}
            onClick={() => {
              void handleAdd(inputValue, true);
            }}
            className="h-9 shrink-0 gap-1 px-3 text-xs"
          >
            {busyTag &&
            busyTag === normalizeFeaturedTagInput(inputValue).tag ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Plus className="h-3.5 w-3.5" />
            )}
            添加
          </Button>
        </div>
      }
      error={error}
      loading={loading}
      loadingLabel="加载精选话题中..."
      emptyMessage="暂未添加精选话题，可从下方推荐话题一键加入或手动输入。"
      emptyPaddingClassName="py-3"
      footerSlot={
        !loading &&
        suggestions.length > 0 && (
          <div
            data-testid="featured-tags-suggestions"
            className="space-y-1.5 border-t border-line-subtle pt-2.5"
          >
            <div className="flex items-center gap-1 text-[11px] font-medium text-ink-secondary">
              <Sparkles
                className="h-3 w-3 text-accent-text"
                aria-hidden="true"
              />
              <span>根据你的历史发帖推荐（点击一键添加）</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {suggestions.map((item) => (
                <button
                  key={item.tag}
                  type="button"
                  data-testid={`featured-tag-suggestion-${item.tag}`}
                  disabled={atLimit || isBusy}
                  onClick={() => {
                    void handleAdd(item.tag, false);
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-line-strong bg-surface px-2.5 py-1 text-[11px] font-medium text-ink-secondary transition hover:border-accent/50 hover:bg-accent-soft/60 hover:text-accent-text disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {busyTag === item.tag ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Plus className="h-3 w-3" />
                  )}
                  <span>#{item.tag}</span>
                  <span className="text-[10px] tabular-nums opacity-70">
                    {item.postsCount}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )
      }
    >
      {tags.map((item, idx) => (
        <li
          key={item.tag}
          data-testid={`featured-tag-manage-item-${item.tag}`}
          className="flex items-center justify-between gap-2 rounded-xl border border-line-subtle bg-surface px-3 py-2 text-xs"
        >
          <div className="flex min-w-0 items-center gap-2">
            <span className="truncate font-semibold text-ink-primary">
              #{item.tag}
            </span>
            <span className="shrink-0 rounded-full bg-surface-muted px-2 py-0.5 text-[11px] tabular-nums text-ink-muted">
              {item.postsCount} 帖
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              aria-label={`上移 #${item.tag}`}
              disabled={idx === 0 || isBusy}
              onClick={() => {
                void handleMove(idx, -1);
              }}
              className="inline-flex h-6 w-6 items-center justify-center rounded-md text-ink-muted transition hover:bg-surface-muted hover:text-ink-primary disabled:opacity-35"
            >
              <ArrowUp className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label={`下移 #${item.tag}`}
              disabled={idx === tags.length - 1 || isBusy}
              onClick={() => {
                void handleMove(idx, 1);
              }}
              className="inline-flex h-6 w-6 items-center justify-center rounded-md text-ink-muted transition hover:bg-surface-muted hover:text-ink-primary disabled:opacity-35"
            >
              <ArrowDown className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              data-testid={`featured-tag-remove-${item.tag}`}
              aria-label={`移除 #${item.tag}`}
              disabled={isBusy}
              onClick={() => {
                void handleRemove(item.tag);
              }}
              className="inline-flex h-6 w-6 items-center justify-center rounded-md text-ink-muted transition hover:bg-danger-bg hover:text-danger-fg disabled:opacity-35"
            >
              {busyTag === item.tag ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Trash2 className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </li>
      ))}
    </ProfileCurationManagerCard>
  );
}
