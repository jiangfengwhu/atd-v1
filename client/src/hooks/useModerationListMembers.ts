import * as React from 'react';
import type {
  ModerationListToastFn,
  ModerationListToastTone,
} from '@/hooks/useModerationListShareLink';
import { useUserCandidateSearch } from '@/hooks/useUserCandidateSearch';
import type { MentionCandidateItem, ModerationListMemberItem } from '@/lib/api';
import { ApiError } from '@/lib/apiClient';
import {
  addModerationListMember,
  checkModerationListMembers,
  listModerationListMembers,
  removeModerationListMember,
} from '@/lib/moderationListsApi';
import { searchMentionCandidates } from '@/lib/userApi';

export interface ModerationListMembersCopy {
  loadError?: string;
  loadMoreError?: string;
  addAlreadyMember?: (nickname: string) => string;
  addSuccess?: (nickname: string) => string;
  addError?: string;
  removeSuccess?: (nickname: string) => string;
  removeSuccessTone?: ModerationListToastTone;
  removeError?: string;
}

export interface ModerationListMembersApiDeps {
  listMembers: typeof listModerationListMembers;
  checkMembers: typeof checkModerationListMembers;
  searchCandidates: typeof searchMentionCandidates;
  addMember: typeof addModerationListMember;
  removeMember: typeof removeModerationListMember;
}

const DEFAULT_API_DEPS: ModerationListMembersApiDeps = {
  listMembers: listModerationListMembers,
  checkMembers: checkModerationListMembers,
  searchCandidates: searchMentionCandidates,
  addMember: addModerationListMember,
  removeMember: removeModerationListMember,
};

export interface ModerationListMembersSnapshot {
  members: ModerationListMemberItem[];
  total: number;
  hasMore: boolean;
  loading: boolean;
  loadingMore: boolean;
  memberBusyId: string | null;
  checkedSearchMemberIds: Set<string>;
}

export interface ModerationListMembersControllerOptions {
  getListId: () => string | null;
  getCanManage?: () => boolean;
  pageSize?: number;
  apiDeps?: Partial<ModerationListMembersApiDeps>;
  copy?: ModerationListMembersCopy;
  onStateChange?: (snapshot: ModerationListMembersSnapshot) => void;
  onMembersCountChange?: (listId: string, membersCount: number) => void;
  onError?: (message: string | null) => void;
  onToast?: ModerationListToastFn;
}

export interface ModerationListMembersController {
  getSnapshot: () => ModerationListMembersSnapshot;
  isCandidateMember: (candidateId: string) => boolean;
  hydrate: (data: {
    members: ModerationListMemberItem[];
    total: number;
    hasMore: boolean;
  }) => void;
  reset: () => void;
  invalidate: () => void;
  loadMembers: (options?: {
    listId?: string;
    append?: boolean;
    offset?: number;
  }) => Promise<void>;
  loadMoreMembers: () => Promise<void>;
  fetchCandidatesWithMembership: (
    query: string,
    limit: number,
  ) => Promise<{ users: MentionCandidateItem[] }>;
  handleSearchResultsChange: (users: MentionCandidateItem[]) => void;
  addMember: (candidate: MentionCandidateItem) => Promise<void>;
  removeMember: (member: ModerationListMemberItem) => Promise<void>;
}

export function mergePaginatedModerationListMembers(
  prev: ModerationListMemberItem[],
  incoming: ModerationListMemberItem[],
  append: boolean,
): ModerationListMemberItem[] {
  if (!append) {
    return incoming;
  }
  const seen = new Set(prev.map((m) => m.id));
  return [...prev, ...incoming.filter((m) => !seen.has(m.id))];
}

export function createModerationListMembersController(
  options: ModerationListMembersControllerOptions,
): ModerationListMembersController {
  const pageSize = options.pageSize ?? 50;
  const deps: ModerationListMembersApiDeps = {
    ...DEFAULT_API_DEPS,
    ...options.apiDeps,
  };
  const checkedIdsByResults = new WeakMap<
    MentionCandidateItem[],
    Set<string>
  >();

  let seq = 0;
  let state: ModerationListMembersSnapshot = {
    members: [],
    total: 0,
    hasMore: false,
    loading: false,
    loadingMore: false,
    memberBusyId: null,
    checkedSearchMemberIds: new Set<string>(),
  };

  const emit = (patch: Partial<ModerationListMembersSnapshot>) => {
    state = { ...state, ...patch };
    options.onStateChange?.(state);
  };

  const getCopy = () => options.copy ?? {};

  const invalidate = () => {
    seq += 1;
  };

  const reset = () => {
    seq += 1;
    emit({
      members: [],
      total: 0,
      hasMore: false,
      loading: false,
      loadingMore: false,
      checkedSearchMemberIds: new Set<string>(),
    });
  };

  const hydrate = (data: {
    members: ModerationListMemberItem[];
    total: number;
    hasMore: boolean;
  }) => {
    seq += 1;
    emit({
      members: data.members,
      total: data.total,
      hasMore: data.hasMore,
      loading: false,
      loadingMore: false,
      checkedSearchMemberIds: new Set<string>(),
    });
  };

  const loadMembers = async (loadOptions?: {
    listId?: string;
    append?: boolean;
    offset?: number;
  }) => {
    const targetListId = loadOptions?.listId ?? options.getListId();
    if (!targetListId) return;

    const append = Boolean(loadOptions?.append);
    const offset = loadOptions?.offset ?? (append ? state.members.length : 0);
    const requestSeq = ++seq;
    if (append) {
      emit({ loadingMore: true });
    } else {
      emit({ loading: true });
    }

    try {
      const res = await deps.listMembers(targetListId, {
        limit: pageSize,
        offset,
      });
      if (seq !== requestSeq) return;
      emit({
        members: mergePaginatedModerationListMembers(
          state.members,
          res.members,
          append,
        ),
        total: res.total,
        hasMore: res.hasMore,
      });
    } catch (err) {
      if (seq !== requestSeq) return;
      const copy = getCopy();
      const fallback = append
        ? (copy.loadMoreError ?? copy.loadError ?? '加载名单成员失败')
        : (copy.loadError ?? '加载名单成员失败');
      options.onError?.(err instanceof ApiError ? err.message : fallback);
    } finally {
      if (seq === requestSeq) {
        emit({ loading: false, loadingMore: false });
      }
    }
  };

  const loadMoreMembers = async () => {
    if (state.loadingMore || !state.hasMore) return;
    await loadMembers({ append: true, offset: state.members.length });
  };

  const fetchCandidatesWithMembership = async (
    query: string,
    limit: number,
  ): Promise<{ users: MentionCandidateItem[] }> => {
    const activeListId = options.getListId();
    const res = await deps.searchCandidates(query, limit);
    if (!activeListId || res.users.length === 0) {
      return res;
    }
    try {
      const checkRes = await deps.checkMembers(
        activeListId,
        res.users.map((u) => u.id),
      );
      checkedIdsByResults.set(res.users, new Set(checkRes.memberIds));
    } catch {
      checkedIdsByResults.set(res.users, new Set());
    }
    return res;
  };

  const handleSearchResultsChange = (users: MentionCandidateItem[]) => {
    emit({
      checkedSearchMemberIds: checkedIdsByResults.get(users) ?? new Set(),
    });
  };

  const isCandidateMember = (candidateId: string) =>
    state.checkedSearchMemberIds.has(candidateId) ||
    state.members.some((m) => m.id === candidateId);

  const addMember = async (candidate: MentionCandidateItem) => {
    const targetListId = options.getListId();
    const canManage = options.getCanManage ? options.getCanManage() : true;
    if (!targetListId || !canManage || state.memberBusyId) return;

    emit({ memberBusyId: `add:${candidate.id}` });
    options.onError?.(null);
    const copy = getCopy();

    try {
      const res = await deps.addMember(targetListId, candidate.id);
      if (options.getListId() === targetListId) {
        const nextChecked = new Set(state.checkedSearchMemberIds);
        nextChecked.add(candidate.id);
        if (!res.alreadyMember) {
          const nextMembers = [
            res.member,
            ...state.members.filter((m) => m.id !== res.member.id),
          ];
          emit({
            members: nextMembers,
            total: res.membersCount,
            hasMore: nextMembers.length < res.membersCount,
            checkedSearchMemberIds: nextChecked,
          });
        } else {
          emit({
            total: res.membersCount,
            hasMore: state.members.length < res.membersCount,
            checkedSearchMemberIds: nextChecked,
          });
        }
      }
      options.onMembersCountChange?.(targetListId, res.membersCount);
      const message = res.alreadyMember
        ? (copy.addAlreadyMember?.(candidate.nickname) ??
          `${candidate.nickname} 已在该治理名单中`)
        : (copy.addSuccess?.(candidate.nickname) ??
          `已将 ${candidate.nickname} 加入治理名单`);
      options.onToast?.(message, 'success');
    } catch (err) {
      options.onError?.(
        err instanceof ApiError
          ? err.message
          : (copy.addError ?? '添加成员失败'),
      );
    } finally {
      emit({ memberBusyId: null });
    }
  };

  const removeMember = async (member: ModerationListMemberItem) => {
    const targetListId = options.getListId();
    const canManage = options.getCanManage ? options.getCanManage() : true;
    if (!targetListId || !canManage || state.memberBusyId) return;

    emit({ memberBusyId: `rem:${member.id}` });
    options.onError?.(null);
    const copy = getCopy();

    try {
      const res = await deps.removeMember(targetListId, member.id);
      if (options.getListId() === targetListId) {
        const nextMembers = state.members.filter((m) => m.id !== member.id);
        let nextChecked = state.checkedSearchMemberIds;
        if (nextChecked.has(member.id)) {
          nextChecked = new Set(nextChecked);
          nextChecked.delete(member.id);
        }
        emit({
          members: nextMembers,
          total: res.membersCount,
          hasMore: nextMembers.length < res.membersCount,
          checkedSearchMemberIds: nextChecked,
        });
      }
      options.onMembersCountChange?.(targetListId, res.membersCount);
      const message =
        copy.removeSuccess?.(member.nickname) ??
        `已将 ${member.nickname} 移出治理名单`;
      if (copy.removeSuccessTone !== undefined) {
        options.onToast?.(message, copy.removeSuccessTone);
      } else {
        options.onToast?.(message);
      }
    } catch (err) {
      options.onError?.(
        err instanceof ApiError
          ? err.message
          : (copy.removeError ?? '移除成员失败'),
      );
    } finally {
      emit({ memberBusyId: null });
    }
  };

  return {
    getSnapshot: () => state,
    isCandidateMember,
    hydrate,
    reset,
    invalidate,
    loadMembers,
    loadMoreMembers,
    fetchCandidatesWithMembership,
    handleSearchResultsChange,
    addMember,
    removeMember,
  };
}

export interface UseModerationListMembersOptions {
  listId: string | null;
  pageSize?: number;
  autoLoad?: boolean;
  searchEnabled?: boolean;
  canManage?: boolean;
  copy?: ModerationListMembersCopy;
  onMembersCountChange?: (listId: string, membersCount: number) => void;
  onError?: (message: string | null) => void;
  onToast?: ModerationListToastFn;
}

export interface UseModerationListMembersReturn {
  members: ModerationListMemberItem[];
  membersTotal: number;
  membersHasMore: boolean;
  membersLoading: boolean;
  membersLoadingMore: boolean;
  memberBusyId: string | null;
  memberIds: Set<string>;
  checkedSearchMemberIds: Set<string>;
  isCandidateMember: (candidateId: string) => boolean;
  searchQuery: string;
  setSearchQuery: React.Dispatch<React.SetStateAction<string>>;
  searchResults: MentionCandidateItem[];
  searching: boolean;
  searchError: string | null;
  resetMemberSearch: () => void;
  hydrateMembers: (data: {
    members: ModerationListMemberItem[];
    total: number;
    hasMore: boolean;
  }) => void;
  loadMembers: (options?: {
    listId?: string;
    append?: boolean;
    offset?: number;
  }) => Promise<void>;
  loadMoreMembers: () => Promise<void>;
  handleAddMember: (candidate: MentionCandidateItem) => Promise<void>;
  handleRemoveMember: (member: ModerationListMemberItem) => Promise<void>;
}

export function useModerationListMembers({
  listId,
  pageSize = 50,
  autoLoad = true,
  searchEnabled = Boolean(listId),
  canManage = Boolean(listId),
  copy,
  onMembersCountChange,
  onError,
  onToast,
}: UseModerationListMembersOptions): UseModerationListMembersReturn {
  const [snapshot, setSnapshot] = React.useState<ModerationListMembersSnapshot>(
    () => ({
      members: [],
      total: 0,
      hasMore: false,
      loading: false,
      loadingMore: false,
      memberBusyId: null,
      checkedSearchMemberIds: new Set<string>(),
    }),
  );

  const listIdRef = React.useRef(listId);
  listIdRef.current = listId;
  const canManageRef = React.useRef(canManage);
  canManageRef.current = canManage;
  const copyRef = React.useRef(copy);
  copyRef.current = copy;
  const onMembersCountChangeRef = React.useRef(onMembersCountChange);
  onMembersCountChangeRef.current = onMembersCountChange;
  const onErrorRef = React.useRef(onError);
  onErrorRef.current = onError;
  const onToastRef = React.useRef(onToast);
  onToastRef.current = onToast;

  const controllerRef = React.useRef<ModerationListMembersController | null>(
    null,
  );
  if (controllerRef.current === null) {
    controllerRef.current = createModerationListMembersController({
      getListId: () => listIdRef.current,
      getCanManage: () => canManageRef.current,
      pageSize,
      copy: copyRef.current,
      onStateChange: setSnapshot,
      onMembersCountChange: (id, count) =>
        onMembersCountChangeRef.current?.(id, count),
      onError: (msg) => onErrorRef.current?.(msg),
      onToast: (msg, tone) => onToastRef.current?.(msg, tone),
    });
  }

  React.useEffect(() => {
    const controller = createModerationListMembersController({
      getListId: () => listIdRef.current,
      getCanManage: () => canManageRef.current,
      pageSize,
      get copy() {
        return copyRef.current;
      },
      onStateChange: setSnapshot,
      onMembersCountChange: (id, count) =>
        onMembersCountChangeRef.current?.(id, count),
      onError: (msg) => onErrorRef.current?.(msg),
      onToast: (msg, tone) => onToastRef.current?.(msg, tone),
    });
    controllerRef.current = controller;
    return () => {
      controller.invalidate();
    };
  }, [pageSize]);

  const fetchCandidates = React.useCallback(
    (query: string, limit: number) =>
      controllerRef.current
        ? controllerRef.current.fetchCandidatesWithMembership(query, limit)
        : searchMentionCandidates(query, limit),
    [],
  );

  const handleSearchResultsChange = React.useCallback(
    (users: MentionCandidateItem[]) => {
      controllerRef.current?.handleSearchResultsChange(users);
    },
    [],
  );

  const {
    query: searchQuery,
    setQuery: setSearchQuery,
    results: searchResults,
    searching,
    error: searchError,
    reset: resetMemberSearch,
  } = useUserCandidateSearch({
    enabled: searchEnabled,
    fetcher: fetchCandidates,
    onResultsChange: handleSearchResultsChange,
  });

  React.useEffect(() => {
    if (!listId) {
      controllerRef.current?.reset();
      resetMemberSearch();
      return;
    }
    controllerRef.current?.invalidate();
    resetMemberSearch();
    if (autoLoad) {
      void controllerRef.current?.loadMembers({
        listId,
        append: false,
        offset: 0,
      });
    }
  }, [listId, autoLoad, resetMemberSearch]);

  const memberIds = React.useMemo(
    () => new Set(snapshot.members.map((m) => m.id)),
    [snapshot.members],
  );

  const isCandidateMember = React.useCallback(
    (candidateId: string) =>
      memberIds.has(candidateId) ||
      snapshot.checkedSearchMemberIds.has(candidateId),
    [memberIds, snapshot.checkedSearchMemberIds],
  );

  const hydrateMembers = React.useCallback(
    (data: {
      members: ModerationListMemberItem[];
      total: number;
      hasMore: boolean;
    }) => {
      controllerRef.current?.hydrate(data);
    },
    [],
  );

  const loadMembers = React.useCallback(
    (loadOptions?: { listId?: string; append?: boolean; offset?: number }) =>
      controllerRef.current?.loadMembers(loadOptions) ?? Promise.resolve(),
    [],
  );

  const loadMoreMembers = React.useCallback(
    () => controllerRef.current?.loadMoreMembers() ?? Promise.resolve(),
    [],
  );

  const handleAddMember = React.useCallback(
    (candidate: MentionCandidateItem) =>
      controllerRef.current?.addMember(candidate) ?? Promise.resolve(),
    [],
  );

  const handleRemoveMember = React.useCallback(
    (member: ModerationListMemberItem) =>
      controllerRef.current?.removeMember(member) ?? Promise.resolve(),
    [],
  );

  return {
    members: snapshot.members,
    membersTotal: snapshot.total,
    membersHasMore: snapshot.hasMore,
    membersLoading: snapshot.loading,
    membersLoadingMore: snapshot.loadingMore,
    memberBusyId: snapshot.memberBusyId,
    memberIds,
    checkedSearchMemberIds: snapshot.checkedSearchMemberIds,
    isCandidateMember,
    searchQuery,
    setSearchQuery,
    searchResults,
    searching,
    searchError,
    resetMemberSearch,
    hydrateMembers,
    loadMembers,
    loadMoreMembers,
    handleAddMember,
    handleRemoveMember,
  };
}
