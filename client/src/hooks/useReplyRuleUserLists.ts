import * as React from 'react';
import type { ReplyRuleUserListOption } from '@/components/PostPolicySelectPill';
import { ApiError } from '@/lib/apiClient';
import type { UserListItem } from '@/lib/apiTypes';
import { listUserLists } from '@/lib/feedApi';

export const DEFAULT_REPLY_RULE_USER_LISTS_ERROR_MESSAGE = '加载用户列表失败';

export type ReplyRuleUserListSourceItem = Pick<
  UserListItem,
  'id' | 'name' | 'visibility' | 'membersCount'
>;

export interface UseReplyRuleUserListsOptions {
  enabled?: boolean;
  fallbackErrorMessage?: string;
}

export interface UseReplyRuleUserListsReturn {
  userLists: ReplyRuleUserListOption[];
  userListsLoaded: boolean;
  userListsLoading: boolean;
  userListsError: string | null;
  loadUserLists: () => void;
}

export function mapReplyRuleUserLists(
  lists: ReadonlyArray<ReplyRuleUserListSourceItem> | null | undefined,
): ReplyRuleUserListOption[] {
  return (lists ?? []).map((item) => ({
    id: item.id,
    name: item.name,
    visibility: item.visibility,
    membersCount: item.membersCount,
  }));
}

export function resolveReplyRuleUserListsError(
  err: unknown,
  fallbackErrorMessage: string = DEFAULT_REPLY_RULE_USER_LISTS_ERROR_MESSAGE,
): string {
  return err instanceof ApiError ? err.message : fallbackErrorMessage;
}

export function useReplyRuleUserLists(
  options: UseReplyRuleUserListsOptions = {},
): UseReplyRuleUserListsReturn {
  const {
    enabled = true,
    fallbackErrorMessage = DEFAULT_REPLY_RULE_USER_LISTS_ERROR_MESSAGE,
  } = options;

  const [userLists, setUserLists] = React.useState<ReplyRuleUserListOption[]>(
    [],
  );
  const [userListsLoaded, setUserListsLoaded] = React.useState(false);
  const [userListsLoading, setUserListsLoading] = React.useState(false);
  const [userListsError, setUserListsError] = React.useState<string | null>(
    null,
  );

  const inFlightRef = React.useRef(false);
  const requestIdRef = React.useRef(0);

  const loadUserLists = React.useCallback(() => {
    if (
      !enabled ||
      userListsLoaded ||
      userListsLoading ||
      inFlightRef.current
    ) {
      return;
    }

    inFlightRef.current = true;
    const requestId = ++requestIdRef.current;
    setUserListsLoading(true);
    setUserListsError(null);

    void listUserLists()
      .then((res) => {
        if (requestIdRef.current !== requestId) return;
        setUserLists(mapReplyRuleUserLists(res.lists));
        setUserListsLoaded(true);
      })
      .catch((err) => {
        if (requestIdRef.current !== requestId) return;
        setUserListsError(
          resolveReplyRuleUserListsError(err, fallbackErrorMessage),
        );
      })
      .finally(() => {
        if (requestIdRef.current !== requestId) return;
        inFlightRef.current = false;
        setUserListsLoading(false);
      });
  }, [enabled, fallbackErrorMessage, userListsLoaded, userListsLoading]);

  React.useEffect(() => {
    if (!enabled) {
      requestIdRef.current += 1;
      inFlightRef.current = false;
      setUserLists([]);
      setUserListsLoaded(false);
      setUserListsLoading(false);
      setUserListsError(null);
    }
  }, [enabled]);

  React.useEffect(() => {
    return () => {
      requestIdRef.current += 1;
      inFlightRef.current = false;
    };
  }, []);

  return {
    userLists,
    userListsLoaded,
    userListsLoading,
    userListsError,
    loadUserLists,
  };
}
