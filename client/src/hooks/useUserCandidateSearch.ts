import * as React from 'react';
import type { MentionCandidateItem } from '@/lib/api';
import { ApiError } from '@/lib/apiClient';
import { searchMentionCandidates } from '@/lib/userApi';

export const USER_CANDIDATE_SEARCH_DEBOUNCE_MS = 220;
export const USER_CANDIDATE_SEARCH_LIMIT = 8;
export const DEFAULT_USER_CANDIDATE_SEARCH_ERROR = '搜索用户失败';

export function resolveUserCandidateSearchError(
  err: unknown,
  fallbackMessage = DEFAULT_USER_CANDIDATE_SEARCH_ERROR,
): string {
  return err instanceof ApiError ? err.message : fallbackMessage;
}

export type UserCandidateFetcher = (
  query: string,
  limit: number,
) => Promise<{ users: MentionCandidateItem[] }>;

export interface UserCandidateSearchController {
  run: (query: string) => Promise<void>;
  invalidate: () => void;
}

export function createUserCandidateSearchController(options: {
  fetcher: UserCandidateFetcher;
  limit?: number;
  defaultErrorMessage?: string;
  onLoadingChange: (loading: boolean) => void;
  onResultsChange: (users: MentionCandidateItem[]) => void;
  onErrorChange: (error: string | null) => void;
}): UserCandidateSearchController {
  const limit = options.limit ?? USER_CANDIDATE_SEARCH_LIMIT;
  const fallbackError =
    options.defaultErrorMessage ?? DEFAULT_USER_CANDIDATE_SEARCH_ERROR;
  let requestSeq = 0;

  const invalidate = () => {
    requestSeq += 1;
  };

  const run = async (query: string) => {
    const trimmed = query.trim();
    if (!trimmed) {
      requestSeq += 1;
      options.onResultsChange([]);
      options.onErrorChange(null);
      options.onLoadingChange(false);
      return;
    }

    const seq = ++requestSeq;
    options.onLoadingChange(true);
    options.onErrorChange(null);
    try {
      const res = await options.fetcher(trimmed, limit);
      if (seq !== requestSeq) return;
      options.onResultsChange(res.users);
    } catch (err) {
      if (seq !== requestSeq) return;
      options.onResultsChange([]);
      options.onErrorChange(
        resolveUserCandidateSearchError(err, fallbackError),
      );
    } finally {
      if (seq === requestSeq) {
        options.onLoadingChange(false);
      }
    }
  };

  return { run, invalidate };
}

export interface UseUserCandidateSearchOptions {
  enabled: boolean;
  debounceMs?: number;
  limit?: number;
  defaultErrorMessage?: string;
  fetcher?: UserCandidateFetcher;
  onResultsChange?: (users: MentionCandidateItem[]) => void;
}

export interface UseUserCandidateSearchReturn {
  query: string;
  setQuery: React.Dispatch<React.SetStateAction<string>>;
  results: MentionCandidateItem[];
  searching: boolean;
  error: string | null;
  reset: () => void;
}

export function useUserCandidateSearch({
  enabled,
  debounceMs = USER_CANDIDATE_SEARCH_DEBOUNCE_MS,
  limit = USER_CANDIDATE_SEARCH_LIMIT,
  defaultErrorMessage = DEFAULT_USER_CANDIDATE_SEARCH_ERROR,
  fetcher = searchMentionCandidates,
  onResultsChange,
}: UseUserCandidateSearchOptions): UseUserCandidateSearchReturn {
  const [query, setQuery] = React.useState('');
  const [results, setResults] = React.useState<MentionCandidateItem[]>([]);
  const [searching, setSearching] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const fetcherRef = React.useRef(fetcher);
  fetcherRef.current = fetcher;

  const onResultsChangeRef = React.useRef(onResultsChange);
  onResultsChangeRef.current = onResultsChange;

  const commitResults = React.useCallback((next: MentionCandidateItem[]) => {
    setResults(next);
    onResultsChangeRef.current?.(next);
  }, []);

  const controllerRef = React.useRef<UserCandidateSearchController | null>(
    null,
  );
  if (controllerRef.current === null) {
    controllerRef.current = createUserCandidateSearchController({
      fetcher: (q, lim) => fetcherRef.current(q, lim),
      limit,
      defaultErrorMessage,
      onLoadingChange: setSearching,
      onResultsChange: commitResults,
      onErrorChange: setError,
    });
  }

  React.useEffect(() => {
    controllerRef.current = createUserCandidateSearchController({
      fetcher: (q, lim) => fetcherRef.current(q, lim),
      limit,
      defaultErrorMessage,
      onLoadingChange: setSearching,
      onResultsChange: commitResults,
      onErrorChange: setError,
    });
    return () => {
      controllerRef.current?.invalidate();
    };
  }, [limit, defaultErrorMessage, commitResults]);

  const reset = React.useCallback(() => {
    controllerRef.current?.invalidate();
    setQuery('');
    commitResults([]);
    setSearching(false);
    setError(null);
  }, [commitResults]);

  React.useEffect(() => {
    if (!enabled) {
      reset();
    }
  }, [enabled, reset]);

  React.useEffect(() => {
    if (!enabled) return;
    const trimmed = query.trim();
    if (!trimmed) {
      void controllerRef.current?.run('');
      return;
    }

    setSearching(true);
    setError(null);
    const timer = window.setTimeout(() => {
      void controllerRef.current?.run(trimmed);
    }, debounceMs);

    return () => {
      window.clearTimeout(timer);
    };
  }, [enabled, query, debounceMs]);

  return {
    query,
    setQuery,
    results,
    searching,
    error,
    reset,
  };
}
