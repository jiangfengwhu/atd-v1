import assert from 'node:assert/strict';
import test from 'node:test';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  ModerationListCopyLinkButton,
  ModerationListMemberRow,
  ModerationListMemberSearchPicker,
} from '@/components/ModerationListSharedControls';
import {
  createModerationListMembersController,
  mergePaginatedModerationListMembers,
} from '@/hooks/useModerationListMembers';
import {
  applyModerationListSubscriptionPatch,
  applyModerationListUnsubscribePatch,
  buildModerationListShareUrl,
  copyModerationListShareLink,
  executeModerationListSubscribe,
  executeModerationListUnsubscribe,
} from '@/hooks/useModerationListShareLink';
import type {
  MentionCandidateItem,
  ModerationListItem,
  ModerationListMemberItem,
} from '@/lib/api';
import { ApiError } from '@/lib/apiClient';
import { type SafetySyncEvent, subscribeSafetySync } from '@/lib/safetySync';

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function makeMember(
  id: string,
  overrides: Partial<ModerationListMemberItem> = {},
): ModerationListMemberItem {
  return {
    id,
    nickname: `成员_${id}`,
    avatarSeed: `seed-${id}`,
    avatarUrl: '',
    bio: `简介_${id}`,
    isOfficial: false,
    officialBadge: '',
    addedAt: '2026-12-26T00:00:00.000Z',
    ...overrides,
  };
}

function makeCandidate(
  id: string,
  overrides: Partial<MentionCandidateItem> = {},
): MentionCandidateItem {
  return {
    id,
    nickname: `候选_${id}`,
    avatarSeed: `seed-${id}`,
    avatarUrl: '',
    bio: '',
    isOfficial: false,
    ...overrides,
  };
}

function makeList(
  overrides: Partial<ModerationListItem> = {},
): ModerationListItem {
  return {
    id: 'list-1',
    ownerId: 'owner-1',
    name: '反广告治理名单',
    description: '测试描述',
    recommendedMode: 'mute',
    membersCount: 25,
    subscribersCount: 3,
    sharePath: '/moderation-lists/list-1',
    createdAt: '2026-12-26T00:00:00.000Z',
    updatedAt: '2026-12-26T00:00:00.000Z',
    isOwner: true,
    owner: {
      id: 'owner-1',
      nickname: '维护者',
      avatarSeed: 'owner-seed',
      avatarUrl: '',
      bio: '',
      isOfficial: false,
      officialBadge: '',
    },
    subscription: null,
    ...overrides,
  };
}

test('useModerationListShareLink helpers: builds share URL and handles clipboard success & fallback', async () => {
  assert.equal(
    buildModerationListShareUrl('list/123', 'https://example.com'),
    'https://example.com/moderation-lists/list%2F123',
  );

  const toasts: Array<{ message: string; tone?: string }> = [];
  let written = '';
  const okResult = await copyModerationListShareLink('list-1', {
    origin: 'https://community.test',
    successMessage: '已复制公开治理名单链接',
    writeText: async (text) => {
      written = text;
    },
    onToast: (message, tone) => {
      toasts.push({ message, tone });
    },
  });

  assert.equal(okResult.copied, true);
  assert.equal(written, 'https://community.test/moderation-lists/list-1');
  assert.deepEqual(toasts, [
    { message: '已复制公开治理名单链接', tone: 'success' },
  ]);

  const fallbackToasts: Array<{ message: string; tone?: string }> = [];
  const failResult = await copyModerationListShareLink('list-2', {
    origin: 'https://community.test',
    writeText: async () => {
      throw new Error('clipboard denied');
    },
    onToast: (message, tone) => {
      fallbackToasts.push({ message, tone });
    },
  });

  assert.equal(failResult.copied, false);
  assert.deepEqual(fallbackToasts, [
    {
      message: '分享链接：https://community.test/moderation-lists/list-2',
      tone: 'info',
    },
  ]);
});

test('executeModerationListSubscribe: intercepts unauthenticated users via onRequireAuth and resumes with safety sync', async () => {
  let pendingAuthAction: (() => void) | null = null;
  let apiCalls = 0;
  let listState = makeList({ subscription: null, subscribersCount: 3 });
  const safetyEvents: SafetySyncEvent[] = [];
  const unsub = subscribeSafetySync((event) => {
    safetyEvents.push(event);
  });

  try {
    const first = await executeModerationListSubscribe({
      list: listState,
      mode: 'mute',
      isAuthenticated: false,
      onRequireAuth: (onSuccess) => {
        pendingAuthAction = onSuccess ?? null;
      },
      subscribeFn: async (listId, actionMode) => {
        apiCalls += 1;
        return {
          ok: true,
          listId,
          subscribed: true,
          actionMode,
          subscribersCount: 4,
          createdAt: '2026-12-27T00:00:00.000Z',
          updatedAt: '2026-12-27T00:00:00.000Z',
        };
      },
      onSuccess: (res) => {
        listState = applyModerationListSubscriptionPatch(listState, res);
      },
    });

    assert.equal(first, null);
    assert.equal(apiCalls, 0);
    assert.ok(pendingAuthAction);

    // Resume after login succeeds
    (pendingAuthAction as () => void)();
    await new Promise((resolve) => setTimeout(resolve, 0));

    assert.equal(apiCalls, 1);
    assert.equal(listState.subscribersCount, 4);
    assert.equal(listState.subscription?.actionMode, 'mute');
    assert.equal(safetyEvents.length, 1);
    assert.equal(safetyEvents[0].action, 'moderation_list_subscribe');
    assert.equal(safetyEvents[0].moderationListId, 'list-1');
    assert.equal(safetyEvents[0].actionMode, 'mute');

    // Switching mode on an already-subscribed list emits moderation_list_update
    await executeModerationListSubscribe({
      list: listState,
      mode: 'block',
      isAuthenticated: true,
      subscribeFn: async (listId, actionMode) => ({
        ok: true,
        listId,
        subscribed: true,
        actionMode,
        subscribersCount: 4,
        createdAt: '2026-12-27T00:00:00.000Z',
        updatedAt: '2026-12-27T00:01:00.000Z',
      }),
      onSuccess: (res) => {
        listState = applyModerationListSubscriptionPatch(listState, res);
      },
    });

    assert.equal(listState.subscription?.actionMode, 'block');
    assert.equal(safetyEvents.length, 2);
    assert.equal(safetyEvents[1].action, 'moderation_list_update');
    assert.equal(safetyEvents[1].actionMode, 'block');

    // Unsubscribing emits moderation_list_unsubscribe and clears subscription patch
    await executeModerationListUnsubscribe({
      list: listState,
      isAuthenticated: true,
      unsubscribeFn: async (listId) => ({
        ok: true,
        listId,
        subscribed: false,
        subscribersCount: 3,
      }),
      onSuccess: (res) => {
        listState = applyModerationListUnsubscribePatch(listState, res);
      },
    });

    assert.equal(listState.subscribersCount, 3);
    assert.equal(listState.subscription, null);
    assert.equal(safetyEvents.length, 3);
    assert.equal(safetyEvents[2].action, 'moderation_list_unsubscribe');
  } finally {
    unsub();
  }
});

test('createModerationListMembersController: verifies server-side membership for >20 member lists via checkModerationListMembers', async () => {
  const firstPage = Array.from({ length: 20 }, (_, i) =>
    makeMember(`m-${i + 1}`),
  );
  const checkCalls: Array<{ listId: string; userIds: string[] }> = [];

  const controller = createModerationListMembersController({
    getListId: () => 'list-large',
    pageSize: 20,
    apiDeps: {
      searchCandidates: async () => ({
        users: [makeCandidate('m-25'), makeCandidate('u-99')],
      }),
      checkMembers: async (listId, userIds) => {
        checkCalls.push({ listId, userIds });
        return { listId, memberIds: ['m-25'] };
      },
    },
  });

  // Inject initial 20 members out of 25 total (simulating detail view parallel load)
  controller.hydrate({ members: firstPage, total: 25, hasMore: true });
  assert.equal(controller.getSnapshot().members.length, 20);
  assert.equal(controller.isCandidateMember('m-25'), false);

  const searchRes = await controller.fetchCandidatesWithMembership('候选', 8);
  controller.handleSearchResultsChange(searchRes.users);

  assert.deepEqual(checkCalls, [
    { listId: 'list-large', userIds: ['m-25', 'u-99'] },
  ]);
  // Candidate m-25 is beyond the loaded first 20 items, but recognized via server check
  assert.equal(controller.isCandidateMember('m-25'), true);
  assert.equal(controller.isCandidateMember('u-99'), false);

  // If checkMembers fails, degrades gracefully without throwing
  const fallbackController = createModerationListMembersController({
    getListId: () => 'list-large',
    pageSize: 20,
    apiDeps: {
      searchCandidates: async () => ({
        users: [makeCandidate('m-25')],
      }),
      checkMembers: async () => {
        throw new ApiError(500, 'check failed');
      },
    },
  });
  const fallbackRes = await fallbackController.fetchCandidatesWithMembership(
    '候选',
    8,
  );
  fallbackController.handleSearchResultsChange(fallbackRes.users);
  assert.equal(fallbackController.isCandidateMember('m-25'), false);
});

test('createModerationListMembersController: drops stale out-of-order pagination responses and deduplicates appended pages', async () => {
  type MembersPageRes = {
    listId: string;
    members: ModerationListMemberItem[];
    total: number;
    hasMore: boolean;
    limit: number;
    offset: number;
  };
  const pending: Array<ReturnType<typeof createDeferred<MembersPageRes>>> = [];
  let currentListId = 'list-a';

  const controller = createModerationListMembersController({
    getListId: () => currentListId,
    pageSize: 2,
    apiDeps: {
      listMembers: () => {
        const d = createDeferred<MembersPageRes>();
        pending.push(d);
        return d.promise;
      },
    },
  });

  // Fire request #1 for list-a, then switch to list-b and fire request #2
  const req1 = controller.loadMembers({ listId: 'list-a', append: false });
  currentListId = 'list-b';
  const req2 = controller.loadMembers({ listId: 'list-b', append: false });

  // Request #2 resolves first
  pending[1].resolve({
    listId: 'list-b',
    members: [makeMember('b-1'), makeMember('b-2')],
    total: 3,
    hasMore: true,
    limit: 2,
    offset: 0,
  });
  await req2;
  assert.deepEqual(
    controller.getSnapshot().members.map((m) => m.id),
    ['b-1', 'b-2'],
  );
  assert.equal(controller.getSnapshot().loading, false);

  // Stale request #1 resolves later -> must be ignored
  pending[0].resolve({
    listId: 'list-a',
    members: [makeMember('a-1')],
    total: 1,
    hasMore: false,
    limit: 2,
    offset: 0,
  });
  await req1;
  assert.deepEqual(
    controller.getSnapshot().members.map((m) => m.id),
    ['b-1', 'b-2'],
  );
  assert.equal(controller.getSnapshot().total, 3);
  assert.equal(controller.getSnapshot().hasMore, true);

  // Append page 2 with an overlapping member 'b-2' -> deduplicated cleanly
  const req3 = controller.loadMoreMembers();
  pending[2].resolve({
    listId: 'list-b',
    members: [makeMember('b-2'), makeMember('b-3')],
    total: 3,
    hasMore: false,
    limit: 2,
    offset: 2,
  });
  await req3;
  assert.deepEqual(
    controller.getSnapshot().members.map((m) => m.id),
    ['b-1', 'b-2', 'b-3'],
  );
  assert.equal(controller.getSnapshot().hasMore, false);
  assert.equal(controller.getSnapshot().loadingMore, false);

  assert.deepEqual(
    mergePaginatedModerationListMembers(
      [makeMember('x-1')],
      [makeMember('x-1'), makeMember('x-2')],
      true,
    ).map((m) => m.id),
    ['x-1', 'x-2'],
  );
});

test('createModerationListMembersController: guards memberBusyId re-entrancy and syncs hasMore on add/remove', async () => {
  const addDeferred = createDeferred<{
    ok: true;
    alreadyMember: boolean;
    listId: string;
    membersCount: number;
    member: ModerationListMemberItem;
  }>();
  let addCalls = 0;
  const countChanges: Array<{ listId: string; count: number }> = [];
  const toasts: Array<{ message: string; tone?: string }> = [];

  const controller = createModerationListMembersController({
    getListId: () => 'list-1',
    pageSize: 20,
    apiDeps: {
      addMember: async () => {
        addCalls += 1;
        return addDeferred.promise;
      },
      removeMember: async (listId, userId) => ({
        ok: true,
        listId,
        userId,
        membersCount: 1,
      }),
    },
    onMembersCountChange: (listId, count) => {
      countChanges.push({ listId, count });
    },
    onToast: (message, tone) => {
      toasts.push({ message, tone });
    },
  });

  // Hydrate with 1 loaded member out of 2 total (hasMore = true)
  controller.hydrate({
    members: [makeMember('m-1')],
    total: 2,
    hasMore: true,
  });

  // Concurrent add calls: second call must be blocked by memberBusyId
  const p1 = controller.addMember(makeCandidate('m-2'));
  const p2 = controller.addMember(makeCandidate('m-3'));
  assert.equal(addCalls, 1);
  assert.equal(controller.getSnapshot().memberBusyId, 'add:m-2');

  // Resolve add -> total becomes 2 and loaded becomes 2 -> hasMore immediately becomes false
  addDeferred.resolve({
    ok: true,
    alreadyMember: false,
    listId: 'list-1',
    membersCount: 2,
    member: makeMember('m-2'),
  });
  await Promise.all([p1, p2]);

  assert.equal(controller.getSnapshot().memberBusyId, null);
  assert.deepEqual(
    controller.getSnapshot().members.map((m) => m.id),
    ['m-2', 'm-1'],
  );
  assert.equal(controller.getSnapshot().total, 2);
  assert.equal(controller.getSnapshot().hasMore, false);
  assert.equal(controller.isCandidateMember('m-2'), true);

  // Remove m-2 -> loaded becomes 1, total becomes 1 -> hasMore stays false and checkedSearchMemberIds clears m-2
  await controller.removeMember(makeMember('m-2'));
  assert.deepEqual(
    controller.getSnapshot().members.map((m) => m.id),
    ['m-1'],
  );
  assert.equal(controller.getSnapshot().total, 1);
  assert.equal(controller.getSnapshot().hasMore, false);
  assert.equal(controller.isCandidateMember('m-2'), false);
  assert.deepEqual(countChanges, [
    { listId: 'list-1', count: 2 },
    { listId: 'list-1', count: 1 },
  ]);
  assert.equal(toasts.length, 2);
});

test('ModerationListSharedControls: renders copy button, search picker, and member row with preserved testIds and optional bio', () => {
  const copyHtml = renderToStaticMarkup(
    React.createElement(ModerationListCopyLinkButton, {
      copied: false,
      onClick: () => {},
      idleLabel: '复制公开链接',
      copiedLabel: '已复制链接',
      testId: 'moderation-owned-copy-btn-list-1',
    }),
  );
  assert.ok(
    copyHtml.includes('data-testid="moderation-owned-copy-btn-list-1"'),
  );
  assert.ok(copyHtml.includes('复制公开链接'));

  const copiedHtml = renderToStaticMarkup(
    React.createElement(ModerationListCopyLinkButton, {
      copied: true,
      onClick: () => {},
      idleLabel: '复制分享链接',
      copiedLabel: '已复制链接',
      testId: 'moderation-detail-copy-link-btn',
    }),
  );
  assert.ok(copiedHtml.includes('已复制链接'));

  const pickerHtml = renderToStaticMarkup(
    React.createElement(ModerationListMemberSearchPicker, {
      query: '',
      onQueryChange: () => {},
      results: [],
      searching: false,
      error: null,
      isCandidateMember: () => false,
      memberBusyId: null,
      onAddMember: () => {},
      placeholder: '搜索昵称',
      loadingText: '正在搜索...',
      emptyText: '未找到',
      inputTestId: 'moderation-detail-member-search',
    }),
  );
  assert.ok(
    pickerHtml.includes('data-testid="moderation-detail-member-search"'),
  );

  const member = makeMember('u-42', { bio: '这是个人简介' });
  const detailRowHtml = renderToStaticMarkup(
    React.createElement(ModerationListMemberRow, {
      member,
      onOpenUser: () => {},
      canRemove: true,
      onRemove: () => {},
      showBio: true,
      rowTestId: 'moderation-detail-member-u-42',
    }),
  );
  assert.ok(
    detailRowHtml.includes('data-testid="moderation-detail-member-u-42"'),
  );
  assert.ok(detailRowHtml.includes('这是个人简介'));
  assert.ok(detailRowHtml.includes('移除'));

  const panelRowHtml = renderToStaticMarkup(
    React.createElement(ModerationListMemberRow, {
      member,
      onOpenUser: () => {},
      canRemove: true,
      onRemove: () => {},
      showBio: false,
      removeButtonTestId: 'moderation-member-remove-u-42',
    }),
  );
  assert.ok(
    panelRowHtml.includes('data-testid="moderation-member-remove-u-42"'),
  );
  assert.ok(!panelRowHtml.includes('这是个人简介'));
});
