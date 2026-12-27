import * as React from 'react';
import type { ShareRecipientItem } from '@/lib/api';
import { ApiError } from '@/lib/apiClient';
import { listShareRecipients } from '@/lib/dmApi';

export const DM_RECIPIENT_SEARCH_DEBOUNCE_MS = 160;
export const DM_RECIPIENT_SEARCH_LIMIT = 15;
export const DEFAULT_DM_RECIPIENT_LOAD_ERROR = '加载用户列表失败';

export function getRelationshipTag(user: ShareRecipientItem): string | null {
  if (user.hasConversation) return '最近私信';
  if (user.isMutualFollow) return '互相关注';
  if (user.isFollowing) return '已关注';
  if (user.isFollower) return '关注了我';
  return null;
}

export function getDmRecipientSearchDelay(
  query: string,
  debounceMs = DM_RECIPIENT_SEARCH_DEBOUNCE_MS,
): number {
  return query.trim() ? debounceMs : 0;
}

export function resolveDmRecipientLoadError(
  err: unknown,
  fallbackMessage = DEFAULT_DM_RECIPIENT_LOAD_ERROR,
): string {
  return err instanceof ApiError ? err.message : fallbackMessage;
}

export type DmRecipientFetcher = (
  query: string,
  limit: number,
) => Promise<{ recipients: ShareRecipientItem[] }>;

export interface DmRecipientRequestController {
  run: (query: string) => Promise<void>;
  invalidate: () => void;
}

export function createDmRecipientRequestController(options: {
  fetcher: DmRecipientFetcher;
  limit?: number;
  defaultErrorMessage?: string;
  onLoadingChange: (loading: boolean) => void;
  onRecipientsChange: (recipients: ShareRecipientItem[]) => void;
  onErrorChange: (error: string | null) => void;
}): DmRecipientRequestController {
  const limit = options.limit ?? DM_RECIPIENT_SEARCH_LIMIT;
  const fallbackError =
    options.defaultErrorMessage ?? DEFAULT_DM_RECIPIENT_LOAD_ERROR;
  let requestSeq = 0;

  const invalidate = () => {
    requestSeq += 1;
  };

  const run = async (query: string) => {
    const seq = ++requestSeq;
    options.onLoadingChange(true);
    options.onErrorChange(null);
    try {
      const res = await options.fetcher(query, limit);
      if (seq !== requestSeq) return;
      options.onRecipientsChange(res.recipients);
    } catch (err) {
      if (seq !== requestSeq) return;
      options.onErrorChange(resolveDmRecipientLoadError(err, fallbackError));
    } finally {
      if (seq === requestSeq) {
        options.onLoadingChange(false);
      }
    }
  };

  return { run, invalidate };
}

export interface UseDmRecipientSearchOptions {
  open: boolean;
  limit?: number;
  debounceMs?: number;
  defaultErrorMessage?: string;
  fetcher?: DmRecipientFetcher;
}

export interface UseDmRecipientSearchReturn {
  searchQuery: string;
  setSearchQuery: React.Dispatch<React.SetStateAction<string>>;
  recipients: ShareRecipientItem[];
  loading: boolean;
  loadError: string | null;
  retry: () => void;
}

export function useDmRecipientSearch({
  open,
  limit = DM_RECIPIENT_SEARCH_LIMIT,
  debounceMs = DM_RECIPIENT_SEARCH_DEBOUNCE_MS,
  defaultErrorMessage = DEFAULT_DM_RECIPIENT_LOAD_ERROR,
  fetcher = listShareRecipients,
}: UseDmRecipientSearchOptions): UseDmRecipientSearchReturn {
  const [searchQuery, setSearchQuery] = React.useState('');
  const [recipients, setRecipients] = React.useState<ShareRecipientItem[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  const searchQueryRef = React.useRef(searchQuery);
  searchQueryRef.current = searchQuery;

  const fetcherRef = React.useRef(fetcher);
  fetcherRef.current = fetcher;

  const controllerRef = React.useRef<DmRecipientRequestController | null>(null);
  if (controllerRef.current === null) {
    controllerRef.current = createDmRecipientRequestController({
      fetcher: (q, lim) => fetcherRef.current(q, lim),
      limit,
      defaultErrorMessage,
      onLoadingChange: setLoading,
      onRecipientsChange: setRecipients,
      onErrorChange: setLoadError,
    });
  }

  React.useEffect(() => {
    controllerRef.current = createDmRecipientRequestController({
      fetcher: (q, lim) => fetcherRef.current(q, lim),
      limit,
      defaultErrorMessage,
      onLoadingChange: setLoading,
      onRecipientsChange: setRecipients,
      onErrorChange: setLoadError,
    });
    return () => {
      controllerRef.current?.invalidate();
    };
  }, [limit, defaultErrorMessage]);

  React.useEffect(() => {
    if (!open) {
      controllerRef.current?.invalidate();
      setSearchQuery('');
      setLoadError(null);
      setLoading(false);
    }
  }, [open]);

  React.useEffect(() => {
    if (!open) return;
    const trimmed = searchQuery.trim();
    const delay = getDmRecipientSearchDelay(trimmed, debounceMs);
    const timer = window.setTimeout(() => {
      void controllerRef.current?.run(trimmed);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [open, searchQuery, debounceMs]);

  const retry = React.useCallback(() => {
    void controllerRef.current?.run(searchQueryRef.current.trim());
  }, []);

  return {
    searchQuery,
    setSearchQuery,
    recipients,
    loading,
    loadError,
    retry,
  };
}
