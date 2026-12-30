import {
  Check,
  Hash,
  Loader2,
  PenSquare,
  Pin,
  PinOff,
  Plus,
  Rss,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import type { RelatedTopicItem } from '@/lib/api';
import { getRelatedTopics } from '@/lib/feedApi';
import { buildFeedHref, buildTopicRssHref } from '@/lib/routes';

export interface TopicContextBannerProps {
  tag: string;
  total: number;
  loading: boolean;
  error: string | null;
  isAuthenticated: boolean;
  isFollowing?: boolean;
  followPending?: boolean;
  isPinnedToHome?: boolean;
  pinToHomePending?: boolean;
  relatedTopics?: RelatedTopicItem[];
  onToggleFollow?: () => void;
  onTogglePinToHome?: () => void;
  onSelectTopic?: (tag: string) => void;
  onComposeInTopic: () => void;
  onClearTopic: () => void;
}

export function TopicContextBanner({
  tag,
  total,
  loading,
  error,
  isAuthenticated,
  isFollowing = false,
  followPending = false,
  isPinnedToHome = false,
  pinToHomePending = false,
  relatedTopics: controlledRelatedTopics,
  onToggleFollow,
  onTogglePinToHome,
  onSelectTopic,
  onComposeInTopic,
  onClearTopic,
}: TopicContextBannerProps) {
  const [fetchedRelatedTopics, setFetchedRelatedTopics] = useState<
    RelatedTopicItem[]
  >([]);

  useEffect(() => {
    if (controlledRelatedTopics !== undefined) return;
    const trimmedTag = tag.trim();
    if (!trimmedTag) {
      setFetchedRelatedTopics([]);
      return;
    }

    let cancelled = false;
    setFetchedRelatedTopics([]);
    getRelatedTopics(trimmedTag, 8)
      .then((res) => {
        if (cancelled) return;
        setFetchedRelatedTopics(Array.isArray(res.topics) ? res.topics : []);
      })
      .catch(() => {
        if (!cancelled) {
          setFetchedRelatedTopics([]);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [controlledRelatedTopics, tag]);

  const relatedTopics = controlledRelatedTopics ?? fetchedRelatedTopics;
  const rssHref = buildTopicRssHref(tag);

  return (
    <section
      aria-label={`话题 #${tag}`}
      data-testid="topic-context-banner"
      className="mb-3 flex flex-col gap-2.5 rounded-2xl border border-accent/30 bg-accent-soft/30 px-4 py-3 shadow-card"
    >
      <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="min-w-0 sm:flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-accent/15 px-2 py-0.5 text-[11px] font-semibold text-accent-text">
              <Hash className="h-3 w-3" />
              话题
            </span>
            <h2 className="min-w-0 break-words text-sm font-bold text-ink-primary sm:truncate">
              #{tag}
            </h2>
            {!loading && !error && (
              <span
                data-testid="topic-post-count"
                className="shrink-0 text-xs text-ink-secondary tabular-nums"
              >
                {total > 0 ? `· 共 ${total} 条动态` : '· 暂无动态'}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {onToggleFollow && (
            <Button
              type="button"
              variant={isFollowing ? 'default' : 'gradient'}
              size="sm"
              data-testid="topic-follow-btn"
              aria-pressed={isFollowing}
              disabled={followPending}
              onClick={onToggleFollow}
              className="h-8 shrink-0 px-3 text-xs font-semibold"
            >
              {followPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : isFollowing ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <Plus className="h-3.5 w-3.5" />
              )}
              <span>{isFollowing ? '已关注' : '关注话题'}</span>
            </Button>
          )}
          {isAuthenticated && onTogglePinToHome && (
            <Button
              type="button"
              variant={isPinnedToHome ? 'default' : 'outline'}
              size="sm"
              data-testid="topic-pin-home-btn"
              aria-pressed={isPinnedToHome}
              disabled={pinToHomePending || followPending}
              onClick={onTogglePinToHome}
              className="h-8 shrink-0 px-2.5 text-xs font-semibold"
            >
              {pinToHomePending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : isPinnedToHome ? (
                <PinOff className="h-3.5 w-3.5" />
              ) : (
                <Pin className="h-3.5 w-3.5" />
              )}
              <span>{isPinnedToHome ? '已固定首页' : '固定到首页'}</span>
            </Button>
          )}
          <a
            href={rssHref}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="topic-rss-link"
            title={`订阅 #${tag} 话题 RSS`}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl border border-line-subtle bg-surface px-2.5 text-xs font-semibold text-ink-secondary transition-colors hover:border-accent/40 hover:bg-surface-subtle hover:text-accent-text"
          >
            <Rss className="h-3.5 w-3.5" />
            <span>订阅话题 RSS</span>
          </a>
          {isAuthenticated && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-testid="topic-compose-btn"
              onClick={onComposeInTopic}
              className="h-8 shrink-0 px-2.5 text-xs"
            >
              <PenSquare className="h-3.5 w-3.5" />
              在此话题发帖
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-testid="topic-back-btn"
            onClick={onClearTopic}
            className="h-8 shrink-0 px-2.5 text-xs"
          >
            返回全部
          </Button>
        </div>
      </div>

      {relatedTopics.length > 0 && (
        <nav
          aria-label="相关话题"
          data-testid="topic-related-tags"
          className="flex flex-wrap items-center gap-1.5 border-t border-accent/15 pt-2"
        >
          <span className="shrink-0 text-[11px] font-medium text-ink-muted">
            相关话题
          </span>
          {relatedTopics.map((item) => (
            <a
              key={item.tag}
              href={buildFeedHref({ tag: item.tag })}
              data-testid="topic-related-tag-chip"
              onClick={(e) => {
                if (
                  onSelectTopic &&
                  !e.metaKey &&
                  !e.ctrlKey &&
                  !e.shiftKey &&
                  !e.altKey &&
                  e.button === 0
                ) {
                  e.preventDefault();
                  onSelectTopic(item.tag);
                }
              }}
              className="inline-flex items-center gap-1 rounded-full border border-line-subtle bg-surface/90 px-2.5 py-0.5 text-xs font-medium text-ink-secondary transition-colors hover:border-accent/50 hover:bg-surface hover:text-accent-text"
            >
              <span>#{item.tag}</span>
              <span className="text-[10px] text-ink-muted tabular-nums">
                {item.postsCount}
              </span>
            </a>
          ))}
        </nav>
      )}
    </section>
  );
}
