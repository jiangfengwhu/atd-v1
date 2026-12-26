import * as React from 'react';
import { api, type TrendingTopicItem } from '@/lib/api';
import {
  extractHashtagTriggerBeforeCaret,
  type HashtagCandidateItem,
  type HashtagTrigger,
  mergeAndRankHashtagCandidates,
} from '@/lib/hashtags';
import { insertTextAtRange } from '@/lib/textInsertion';

const TOPIC_CACHE_TTL_MS = 60_000;

interface TopicPoolCache {
  discoverTopics: TrendingTopicItem[];
  directoryTopics: TrendingTopicItem[];
  fetchedAt: number;
}

let topicPoolCache: TopicPoolCache | null = null;
let inflightTopicPoolRequest: Promise<TopicPoolCache> | null = null;

async function fetchTopicPool(): Promise<TopicPoolCache> {
  const now = Date.now();
  if (topicPoolCache && now - topicPoolCache.fetchedAt < TOPIC_CACHE_TTL_MS) {
    return topicPoolCache;
  }

  if (inflightTopicPoolRequest) {
    return inflightTopicPoolRequest;
  }

  inflightTopicPoolRequest = Promise.allSettled([
    api.getDiscoverTopics(12),
    api.getTopicsDirectory(1, 50),
  ])
    .then(([discoverRes, directoryRes]) => {
      const discoverTopics =
        discoverRes.status === 'fulfilled' &&
        Array.isArray(discoverRes.value?.topics)
          ? discoverRes.value.topics
          : [];
      const directoryTopics =
        directoryRes.status === 'fulfilled' &&
        Array.isArray(directoryRes.value?.topics)
          ? directoryRes.value.topics
          : [];

      const nextPool: TopicPoolCache = {
        discoverTopics,
        directoryTopics,
        fetchedAt: Date.now(),
      };

      // Only cache non-empty results so transient network errors can recover on next trigger
      if (discoverTopics.length > 0 || directoryTopics.length > 0) {
        topicPoolCache = nextPool;
      }
      return nextPool;
    })
    .finally(() => {
      inflightTopicPoolRequest = null;
    });

  return inflightTopicPoolRequest;
}

export function clearHashtagTopicPoolCache(): void {
  topicPoolCache = null;
  inflightTopicPoolRequest = null;
}

export interface UseHashtagAutocompleteOptions {
  value: string;
  onChange: (nextValue: string) => void;
  textareaRef: React.MutableRefObject<HTMLTextAreaElement | null>;
  maxLength?: number;
  limit?: number;
  disabled?: boolean;
  onHashtagInserted?: (candidate: HashtagCandidateItem) => void;
}

export interface UseHashtagAutocompleteResult {
  hashtagTrigger: HashtagTrigger | null;
  hashtagCandidates: HashtagCandidateItem[];
  hashtagLoading: boolean;
  activeHashtagIndex: number;
  setActiveHashtagIndex: React.Dispatch<React.SetStateAction<number>>;
  syncHashtagTrigger: (
    nextValue: string,
    caretPos: number | null,
  ) => HashtagTrigger | null;
  closeHashtagPopover: () => void;
  resetHashtagState: () => void;
  insertHashtag: (candidate: HashtagCandidateItem) => void;
  handleKeyDown: (e: React.KeyboardEvent<HTMLTextAreaElement>) => boolean;
  handleKeyUp: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  handleClick: (e: React.MouseEvent<HTMLTextAreaElement>) => void;
  handleBlur: () => void;
  handleCompositionStart: () => void;
  handleCompositionEnd: (
    e: React.CompositionEvent<HTMLTextAreaElement>,
  ) => void;
}

export function useHashtagAutocomplete({
  value,
  onChange,
  textareaRef,
  maxLength = 1000,
  limit = 8,
  disabled = false,
  onHashtagInserted,
}: UseHashtagAutocompleteOptions): UseHashtagAutocompleteResult {
  const [hashtagTrigger, setHashtagTrigger] =
    React.useState<HashtagTrigger | null>(null);
  const [topicPool, setTopicPool] = React.useState<TopicPoolCache | null>(
    () => {
      if (
        topicPoolCache &&
        Date.now() - topicPoolCache.fetchedAt < TOPIC_CACHE_TTL_MS
      ) {
        return topicPoolCache;
      }
      return null;
    },
  );
  const [hashtagLoading, setHashtagLoading] = React.useState(false);
  const [activeHashtagIndex, setActiveHashtagIndex] = React.useState(0);

  const fetchSeqRef = React.useRef(0);
  const pendingCaretRef = React.useRef<number | null>(null);
  const isComposingRef = React.useRef(false);

  React.useLayoutEffect(() => {
    void value;
    if (pendingCaretRef.current !== null && textareaRef.current) {
      const pos = pendingCaretRef.current;
      pendingCaretRef.current = null;
      textareaRef.current.focus();
      textareaRef.current.setSelectionRange(pos, pos);
    }
  }, [value, textareaRef]);

  const isTriggerActive = !disabled && hashtagTrigger !== null;
  const hashtagQuery = isTriggerActive ? hashtagTrigger.query : null;

  React.useEffect(() => {
    if (!isTriggerActive) {
      setHashtagLoading(false);
      setActiveHashtagIndex(0);
      return;
    }

    const now = Date.now();
    if (topicPoolCache && now - topicPoolCache.fetchedAt < TOPIC_CACHE_TTL_MS) {
      setTopicPool(topicPoolCache);
      setHashtagLoading(false);
      return;
    }

    const seq = ++fetchSeqRef.current;
    setHashtagLoading(true);
    fetchTopicPool()
      .then((pool) => {
        if (seq !== fetchSeqRef.current) return;
        setTopicPool(pool);
      })
      .catch(() => {
        if (seq !== fetchSeqRef.current) return;
        setTopicPool({
          discoverTopics: [],
          directoryTopics: [],
          fetchedAt: Date.now(),
        });
      })
      .finally(() => {
        if (seq === fetchSeqRef.current) {
          setHashtagLoading(false);
        }
      });
  }, [isTriggerActive]);

  const hashtagCandidates = React.useMemo(() => {
    if (hashtagQuery === null || !topicPool) return [];
    return mergeAndRankHashtagCandidates(
      topicPool.discoverTopics,
      topicPool.directoryTopics,
      hashtagQuery,
      limit,
    );
  }, [hashtagQuery, topicPool, limit]);

  React.useEffect(() => {
    void hashtagQuery;
    setActiveHashtagIndex(0);
  }, [hashtagQuery]);

  React.useEffect(() => {
    if (
      hashtagCandidates.length > 0 &&
      activeHashtagIndex >= hashtagCandidates.length
    ) {
      setActiveHashtagIndex(0);
    }
  }, [hashtagCandidates.length, activeHashtagIndex]);

  const syncHashtagTrigger = React.useCallback(
    (nextValue: string, caretPos: number | null): HashtagTrigger | null => {
      if (disabled) {
        setHashtagTrigger(null);
        return null;
      }
      const pos = caretPos ?? nextValue.length;
      const nextTrigger = extractHashtagTriggerBeforeCaret(nextValue, pos);
      setHashtagTrigger(nextTrigger);
      return nextTrigger;
    },
    [disabled],
  );

  const closeHashtagPopover = React.useCallback(() => {
    setHashtagTrigger(null);
  }, []);

  const resetHashtagState = React.useCallback(() => {
    fetchSeqRef.current += 1;
    setHashtagTrigger(null);
    setHashtagLoading(false);
    setActiveHashtagIndex(0);
  }, []);

  const insertHashtag = React.useCallback(
    (candidate: HashtagCandidateItem) => {
      if (!hashtagTrigger) return;
      const after = value.slice(hashtagTrigger.end);
      const needsTrailingSpace = after === '' || !/^\s/.test(after);
      const insertedText = `#${candidate.tag}${needsTrailingSpace ? ' ' : ''}`;
      const { nextValue, nextCaret } = insertTextAtRange(
        value,
        hashtagTrigger.start,
        hashtagTrigger.end,
        insertedText,
        maxLength,
      );

      onHashtagInserted?.(candidate);
      pendingCaretRef.current = nextCaret;
      onChange(nextValue);
      setHashtagTrigger(null);
      setActiveHashtagIndex(0);
    },
    [value, hashtagTrigger, maxLength, onChange, onHashtagInserted],
  );

  const handleKeyDown = React.useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>): boolean => {
      if (hashtagTrigger === null) return false;
      if (
        isComposingRef.current ||
        e.nativeEvent.isComposing ||
        e.keyCode === 229
      ) {
        return false;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setHashtagTrigger(null);
        return true;
      }

      if (hashtagCandidates.length > 0) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          setActiveHashtagIndex((i) => (i + 1) % hashtagCandidates.length);
          return true;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          setActiveHashtagIndex(
            (i) =>
              (i - 1 + hashtagCandidates.length) % hashtagCandidates.length,
          );
          return true;
        }
        if (
          (e.key === 'Enter' && !e.metaKey && !e.ctrlKey && !e.shiftKey) ||
          e.key === 'Tab'
        ) {
          e.preventDefault();
          const target =
            hashtagCandidates[activeHashtagIndex] ?? hashtagCandidates[0];
          if (target) insertHashtag(target);
          return true;
        }
      }

      return false;
    },
    [hashtagTrigger, hashtagCandidates, activeHashtagIndex, insertHashtag],
  );

  const handleKeyUp = React.useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (
        e.key === 'ArrowLeft' ||
        e.key === 'ArrowRight' ||
        e.key === 'Home' ||
        e.key === 'End'
      ) {
        syncHashtagTrigger(
          e.currentTarget.value,
          e.currentTarget.selectionStart,
        );
      }
    },
    [syncHashtagTrigger],
  );

  const handleClick = React.useCallback(
    (e: React.MouseEvent<HTMLTextAreaElement>) => {
      syncHashtagTrigger(e.currentTarget.value, e.currentTarget.selectionStart);
    },
    [syncHashtagTrigger],
  );

  const handleBlur = React.useCallback(() => {
    setHashtagTrigger(null);
  }, []);

  const handleCompositionStart = React.useCallback(() => {
    isComposingRef.current = true;
  }, []);

  const handleCompositionEnd = React.useCallback(
    (e: React.CompositionEvent<HTMLTextAreaElement>) => {
      isComposingRef.current = false;
      syncHashtagTrigger(e.currentTarget.value, e.currentTarget.selectionStart);
    },
    [syncHashtagTrigger],
  );

  return {
    hashtagTrigger,
    hashtagCandidates,
    hashtagLoading,
    activeHashtagIndex,
    setActiveHashtagIndex,
    syncHashtagTrigger,
    closeHashtagPopover,
    resetHashtagState,
    insertHashtag,
    handleKeyDown,
    handleKeyUp,
    handleClick,
    handleBlur,
    handleCompositionStart,
    handleCompositionEnd,
  };
}
