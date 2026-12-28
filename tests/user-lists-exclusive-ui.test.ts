import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ActivePrivateListBanner } from '@/components/ActivePrivateListBanner';
import {
  AddToListDialogBody,
  type AddToListDialogBodyProps,
  formatAddToListMembershipToast,
  type UserListMembershipItem,
} from '@/components/AddToListDialog';
import {
  type BookmarkCollectionMembershipItem,
  BookmarkCollectionPickerDialogBody,
  type BookmarkCollectionPickerDialogBodyProps,
  executeQuickCreateBookmarkCollection,
} from '@/components/BookmarkCollectionPickerDialog';
import { FollowingFeedFilterStatusBar } from '@/components/FollowingFeedFilterStatusBar';
import {
  DEFAULT_LIST_FORM_VALUES,
  normalizeUserListForm,
  UserListForm,
  type UserListFormValues,
} from '@/components/UserListsManagerDialog';
import { Dialog } from '@/components/ui/dialog';
import type { BookmarkCollectionItem, UserListItem } from '@/lib/api';
import { ApiError } from '@/lib/apiClient';
import {
  getUserListRepliesPolicyShortLabel,
  USER_LIST_REPLIES_POLICY_OPTIONS,
} from '@/lib/userListPolicy';

const baseList: UserListItem = {
  id: 'list-1',
  ownerId: 'user-1',
  name: '核心资讯',
  description: '高频行业动态',
  isPinned: true,
  pinOrder: 1,
  isExclusive: true,
  repliesPolicy: 'none',
  membersCount: 5,
  createdAt: '2026-12-25T00:00:00.000Z',
  updatedAt: '2026-12-25T00:00:00.000Z',
};

describe('User list replies policy helpers', () => {
  it('exposes all three Mastodon-parity replies policy options with labels', () => {
    assert.deepEqual(
      USER_LIST_REPLIES_POLICY_OPTIONS.map((o) => o.value),
      ['list', 'followed', 'none'],
    );
    assert.equal(
      getUserListRepliesPolicyShortLabel('list'),
      '回复：仅列表成员',
    );
    assert.equal(
      getUserListRepliesPolicyShortLabel('followed'),
      '回复：已关注用户',
    );
    assert.equal(getUserListRepliesPolicyShortLabel('none'), '不显示回复');
    assert.equal(
      getUserListRepliesPolicyShortLabel(undefined),
      '回复：仅列表成员',
    );
  });
});

describe('ActivePrivateListBanner exclusive & replies policy badges', () => {
  it('renders exclusive badge and replies policy badge when list is exclusive', () => {
    const html = renderToStaticMarkup(
      React.createElement(ActivePrivateListBanner, {
        activeList: baseList,
        onEditList: () => {},
        onClearList: () => {},
      }),
    );
    assert.match(html, /data-testid="active-list-exclusive-badge"/);
    assert.match(html, /独占/);
    assert.match(html, /text-warning-fg/);
    assert.doesNotMatch(html, /amber-/);
    assert.match(html, /data-testid="active-list-replies-policy-badge"/);
    assert.match(html, /不显示回复/);
  });

  it('omits exclusive badge for non-exclusive list while rendering replies policy badge', () => {
    const html = renderToStaticMarkup(
      React.createElement(ActivePrivateListBanner, {
        activeList: {
          ...baseList,
          isExclusive: false,
          repliesPolicy: 'followed',
        },
        onEditList: () => {},
        onClearList: () => {},
      }),
    );
    assert.doesNotMatch(html, /data-testid="active-list-exclusive-badge"/);
    assert.match(html, /data-testid="active-list-replies-policy-badge"/);
    assert.match(html, /回复：已关注用户/);
  });
});

describe('FollowingFeedFilterStatusBar exclusive lists indicator', () => {
  it('renders null when neither global filters nor exclusive lists are active', () => {
    const html = renderToStaticMarkup(
      React.createElement(FollowingFeedFilterStatusBar, {
        preferences: {
          followingHideReposts: false,
          followingHideReplies: false,
          followingHideQuotes: false,
        },
        exclusiveListsCount: 0,
        onOpenSettings: () => {},
        onOpenListsManager: () => {},
      }),
    );
    assert.equal(html, '');
  });

  it('renders exclusive lists badge and manage lists button when exclusiveListsCount > 0', () => {
    const html = renderToStaticMarkup(
      React.createElement(FollowingFeedFilterStatusBar, {
        preferences: {
          followingHideReposts: false,
          followingHideReplies: false,
          followingHideQuotes: false,
        },
        exclusiveListsCount: 1,
        onOpenSettings: () => {},
        onOpenListsManager: () => {},
      }),
    );
    assert.match(html, /data-testid="following-feed-filter-status-bar"/);
    assert.match(html, /data-testid="following-filter-badge-exclusive-lists"/);
    assert.match(html, /独占列表隐藏中/);
    assert.match(html, /data-testid="following-filter-manage-lists-btn"/);
    assert.match(html, /管理列表/);
    assert.match(html, /text-warning-fg/);
    assert.doesNotMatch(html, /amber-/);
  });
});

function makeAddToListBodyProps(
  overrides: Partial<AddToListDialogBodyProps> = {},
): AddToListDialogBodyProps {
  return {
    targetUser: { id: 'author-42', nickname: '林清歌' },
    lists: [],
    loading: false,
    error: null,
    loadFailed: false,
    togglingId: null,
    newListName: '',
    creating: false,
    onNewListNameChange: () => {},
    onQuickCreate: () => {},
    onToggleMembership: () => {},
    onRetryLoad: () => {},
    onClose: () => {},
    ...overrides,
  };
}

function renderAddToListBody(
  overrides: Partial<AddToListDialogBodyProps> = {},
): string {
  return renderToStaticMarkup(
    React.createElement(
      Dialog,
      { open: true },
      React.createElement(
        AddToListDialogBody,
        makeAddToListBodyProps(overrides),
      ),
    ),
  );
}

describe('AddToListDialog exclusive badge, hints, toast, and error retry state', () => {
  it('formats distinct toast messages for exclusive vs normal list add/remove', () => {
    assert.equal(
      formatAddToListMembershipToast({
        action: 'add',
        targetNickname: '林清歌',
        listName: '核心资讯',
        isExclusive: true,
      }),
      '已将 林清歌 加入独占列表「核心资讯」，其动态将从主关注流隐藏',
    );
    assert.equal(
      formatAddToListMembershipToast({
        action: 'remove',
        targetNickname: '林清歌',
        listName: '核心资讯',
        isExclusive: true,
      }),
      '已将 林清歌 移出独占列表「核心资讯」，若仍关注该作者，其动态将恢复显示在主关注流',
    );
    assert.equal(
      formatAddToListMembershipToast({
        action: 'add',
        targetNickname: '林清歌',
        listName: '日常关注',
        isExclusive: false,
      }),
      '已将 林清歌 加入「日常关注」',
    );
    assert.equal(
      formatAddToListMembershipToast({
        action: 'remove',
        targetNickname: '林清歌',
        listName: '日常关注',
        isExclusive: false,
      }),
      '已将 林清歌 移出「日常关注」',
    );
  });

  it('renders exclusive badge, secondary hint, and header hint only for exclusive lists', () => {
    const exclusiveList: UserListMembershipItem = {
      ...baseList,
      id: 'list-ex',
      name: '行业快讯',
      isExclusive: true,
      isMember: false,
    };
    const normalList: UserListMembershipItem = {
      ...baseList,
      id: 'list-normal',
      name: '技术笔记',
      description: '前端文章',
      isExclusive: false,
      isMember: true,
    };

    const html = renderAddToListBody({
      lists: [exclusiveList, normalList],
    });

    assert.match(html, /data-testid="add-to-list-exclusive-hint"/);
    assert.match(html, /「我的关注」主时间线隐藏/);
    assert.match(
      html,
      /data-testid="add-to-list-item-exclusive-badge-list-ex"/,
    );
    assert.match(html, /不显示在主关注流/);
    assert.doesNotMatch(
      html,
      /data-testid="add-to-list-item-exclusive-badge-list-normal"/,
    );
  });

  it('omits header exclusive hint when user has no exclusive lists', () => {
    const normalList: UserListMembershipItem = {
      ...baseList,
      id: 'list-normal-only',
      name: '日常阅读',
      isExclusive: false,
      isMember: false,
    };

    const html = renderAddToListBody({
      lists: [normalList],
    });

    assert.doesNotMatch(html, /data-testid="add-to-list-exclusive-hint"/);
    assert.doesNotMatch(
      html,
      /data-testid="add-to-list-item-exclusive-badge-list-normal-only"/,
    );
    assert.doesNotMatch(html, /不显示在主关注流/);
  });

  it('renders error recovery view with retry button instead of empty state on load failure', () => {
    const html = renderAddToListBody({
      lists: [],
      loading: false,
      error: '加载个人列表失败，请稍后重试',
      loadFailed: true,
    });

    assert.match(html, /data-testid="add-to-list-error-state"/);
    assert.match(html, /border-danger-border/);
    assert.match(html, /bg-danger-bg/);
    assert.match(html, /text-danger-fg/);
    assert.doesNotMatch(html, /rose-/);
    assert.doesNotMatch(html, /data-testid="add-to-list-limit-hint"/);
    assert.match(html, /加载个人列表失败，请稍后重试/);
    assert.match(html, /data-testid="add-to-list-retry-btn"/);
    assert.match(html, /重新加载/);
    assert.doesNotMatch(html, /data-testid="add-to-list-empty-state"/);
    assert.doesNotMatch(html, /还没有任何私密列表/);
    assert.match(html, /暂未获取到列表数量/);
    assert.doesNotMatch(html, /已创建 0 \/ 20 个列表/);
    // Quick-create input is disabled during load error recovery state
    assert.match(
      html,
      /data-testid="add-to-list-new-name-input"[^>]*disabled=""|disabled=""[^>]*data-testid="add-to-list-new-name-input"/,
    );
  });

  it('renders empty state only when there is no load error and lists are empty', () => {
    const html = renderAddToListBody({
      lists: [],
      loading: false,
      error: null,
      loadFailed: false,
    });

    assert.match(html, /data-testid="add-to-list-empty-state"/);
    assert.match(html, /还没有任何私密列表/);
    assert.match(html, /已创建 0 \/ 20 个列表/);
    assert.doesNotMatch(html, /已创建 0 \/ 20 个私密列表/);
    assert.doesNotMatch(html, /data-testid="add-to-list-error-state"/);
    assert.doesNotMatch(html, /data-testid="add-to-list-retry-btn"/);
  });

  it('distinguishes public, unlisted, and private lists with accurate icons, badges, and privacy hints', () => {
    const publicList: UserListMembershipItem = {
      ...baseList,
      id: 'list-pub',
      name: '前端精选',
      visibility: 'public',
      isExclusive: false,
      isMember: true,
    };
    const unlistedList: UserListMembershipItem = {
      ...baseList,
      id: 'list-unlisted',
      name: '小圈子分享',
      visibility: 'unlisted',
      isExclusive: false,
      isMember: false,
    };
    const legacyPrivateList: UserListMembershipItem = {
      ...baseList,
      id: 'list-priv',
      name: '日常阅读',
      visibility: undefined,
      isExclusive: false,
      isMember: false,
    };

    const html = renderAddToListBody({
      lists: [publicList, unlistedList, legacyPrivateList],
    });

    assert.match(html, /私密列表仅自己可见，公开列表对外可见/);
    assert.match(html, /添加或移除成员均不会通知对方/);
    assert.match(html, /data-testid="add-to-list-public-hint"/);
    assert.match(html, /成员归属将对外可见/);
    assert.match(
      html,
      /data-testid="add-to-list-item-visibility-icon-public-list-pub"/,
    );
    assert.match(html, /data-testid="add-to-list-item-public-badge-list-pub"/);
    assert.match(
      html,
      /data-testid="add-to-list-item-visibility-icon-unlisted-list-unlisted"/,
    );
    assert.match(
      html,
      /data-testid="add-to-list-item-unlisted-badge-list-unlisted"/,
    );
    assert.match(
      html,
      /data-testid="add-to-list-item-visibility-icon-private-list-priv"/,
    );
    assert.doesNotMatch(
      html,
      /data-testid="add-to-list-item-public-badge-list-priv"/,
    );
    assert.match(html, /已创建 3 \/ 20 个列表/);
    assert.doesNotMatch(html, /已创建 3 \/ 20 个私密列表/);

    const privateOnlyHtml = renderAddToListBody({
      lists: [legacyPrivateList],
    });
    assert.doesNotMatch(
      privateOnlyHtml,
      /data-testid="add-to-list-public-hint"/,
    );
  });

  it('shows limit-reached hint when user reaches 20 lists', () => {
    const twentyLists: UserListMembershipItem[] = Array.from(
      { length: 20 },
      (_, idx) => ({
        ...baseList,
        id: `list-${idx + 1}`,
        name: `列表 ${idx + 1}`,
        isExclusive: false,
        isMember: idx === 0,
      }),
    );

    const html = renderAddToListBody({
      lists: twentyLists,
      newListName: '第21个',
    });

    assert.match(html, /data-testid="add-to-list-limit-hint"/);
    assert.match(html, /已达列表上限（最多 20 个）/);
    assert.match(html, /已创建 20 \/ 20 个列表/);
  });
});

describe('UserListForm shared component & normalizeUserListForm', () => {
  it('trims name and description, normalizes visibility, and rejects empty names consistently', () => {
    assert.deepEqual(
      normalizeUserListForm({
        ...DEFAULT_LIST_FORM_VALUES,
        name: '   ',
        description: '  说明  ',
      }),
      { ok: false, error: '列表名称不能为空' },
    );

    assert.deepEqual(
      normalizeUserListForm({
        name: '  前端核心圈  ',
        description: '  架构与性能  ',
        visibility: 'public',
        isExclusive: true,
        repliesPolicy: 'followed',
      }),
      {
        ok: true,
        values: {
          name: '前端核心圈',
          description: '架构与性能',
          visibility: 'public',
          isExclusive: true,
          repliesPolicy: 'followed',
        },
      },
    );
  });

  it('preserves all create/edit data-testid attributes, unified placeholders, and visibility selector', () => {
    const sampleValues: UserListFormValues = {
      name: '核心好友',
      description: '日常动态',
      visibility: 'unlisted',
      isExclusive: true,
      repliesPolicy: 'none',
    };

    const createHtml = renderToStaticMarkup(
      React.createElement(UserListForm, {
        values: sampleValues,
        onChange: () => {},
        onSubmit: () => {},
        onCancel: () => {},
        submitting: false,
        submitLabel: '创建',
        testIdPrefix: 'lists-manager-create',
        submitTestId: 'lists-manager-create-submit',
        title: '新建私密列表（1/20）',
      }),
    );

    for (const testId of [
      'lists-manager-create-form',
      'lists-manager-create-name',
      'lists-manager-create-desc',
      'lists-manager-create-visibility',
      'lists-manager-create-exclusive',
      'lists-manager-create-replies-policy',
      'lists-manager-create-submit',
    ]) {
      assert.match(createHtml, new RegExp(`data-testid="${testId}"`));
    }
    assert.match(createHtml, /新建私密列表（1\/20）/);
    assert.match(
      createHtml,
      /列表名称（1-30 个字符，例如：前端开发、核心好友）/,
    );
    assert.match(createHtml, /简介（可选，最多 120 个字符）/);
    assert.match(createHtml, /仅链接可见/);

    const editHtml = renderToStaticMarkup(
      React.createElement(UserListForm, {
        values: sampleValues,
        onChange: () => {},
        onSubmit: () => {},
        onCancel: () => {},
        submitting: false,
        submitLabel: '保存',
        testIdPrefix: 'lists-manager-edit',
        submitTestId: 'lists-manager-edit-save',
      }),
    );

    for (const testId of [
      'lists-manager-edit-form',
      'lists-manager-edit-name',
      'lists-manager-edit-desc',
      'lists-manager-edit-visibility',
      'lists-manager-edit-exclusive',
      'lists-manager-edit-replies-policy',
      'lists-manager-edit-save',
    ]) {
      assert.match(editHtml, new RegExp(`data-testid="${testId}"`));
    }
    assert.match(editHtml, /列表名称（1-30 个字符，例如：前端开发、核心好友）/);
    assert.match(editHtml, /简介（可选，最多 120 个字符）/);
    assert.match(editHtml, /保存/);
  });
});

const baseCollection: BookmarkCollectionItem = {
  id: 'col-1',
  ownerId: 'user-1',
  name: '前端架构',
  description: '工程化与性能优化',
  itemsCount: 3,
  createdAt: '2026-12-25T00:00:00.000Z',
  updatedAt: '2026-12-25T00:00:00.000Z',
};

function makeBookmarkPickerBodyProps(
  overrides: Partial<BookmarkCollectionPickerDialogBodyProps> = {},
): BookmarkCollectionPickerDialogBodyProps {
  return {
    postPreview: '一条值得收藏的技术动态',
    collections: [],
    loading: false,
    error: null,
    loadFailed: false,
    togglingId: null,
    newName: '',
    creating: false,
    onNewNameChange: () => {},
    onQuickCreate: () => {},
    onToggleCollection: () => {},
    onRetryLoad: () => {},
    ...overrides,
  };
}

function renderBookmarkPickerBody(
  overrides: Partial<BookmarkCollectionPickerDialogBodyProps> = {},
): string {
  return renderToStaticMarkup(
    React.createElement(
      Dialog,
      { open: true },
      React.createElement(
        BookmarkCollectionPickerDialogBody,
        makeBookmarkPickerBodyProps(overrides),
      ),
    ),
  );
}

describe('BookmarkCollectionPickerDialogBody shared skeleton parity & a11y', () => {
  it('renders load-failure retry card and disables quick-create controls instead of falling back to empty state', () => {
    const html = renderBookmarkPickerBody({
      collections: [],
      loading: false,
      error: '加载收藏夹失败，请重试',
      loadFailed: true,
      newName: 'AI',
    });

    assert.match(html, /data-testid="picker-error-state"/);
    assert.match(html, /border-danger-border/);
    assert.match(html, /bg-danger-bg/);
    assert.match(html, /text-danger-fg/);
    assert.doesNotMatch(html, /rose-/);
    assert.doesNotMatch(html, /data-testid="picker-limit-hint"/);
    assert.match(html, /加载收藏夹失败，请重试/);
    assert.match(html, /暂未获取到收藏夹数量/);
    assert.doesNotMatch(html, /已创建 0 \/ 20 个私密收藏夹/);
    assert.match(html, /data-testid="picker-retry-btn"/);
    assert.match(html, /重新加载/);
    assert.doesNotMatch(html, /data-testid="picker-empty-state"/);
    assert.doesNotMatch(html, /还没有创建任何收藏夹/);
    assert.match(
      html,
      /data-testid="picker-new-collection-input"[^>]*disabled=""|disabled=""[^>]*data-testid="picker-new-collection-input"/,
    );
    assert.match(
      html,
      /data-testid="picker-create-collection-btn"[^>]*disabled=""|disabled=""[^>]*data-testid="picker-create-collection-btn"/,
    );
  });

  it('renders empty state only when load succeeded with zero collections', () => {
    const html = renderBookmarkPickerBody({
      collections: [],
      loading: false,
      error: null,
      loadFailed: false,
    });

    assert.match(html, /data-testid="picker-empty-state"/);
    assert.match(html, /还没有创建任何收藏夹/);
    assert.match(html, /已创建 0 \/ 20 个私密收藏夹/);
    assert.doesNotMatch(html, /data-testid="picker-error-state"/);
    assert.doesNotMatch(html, /data-testid="picker-retry-btn"/);
  });

  it('disables quick-create input and button and displays limit feedback when collection count reaches limit 20', () => {
    const twentyCollections: BookmarkCollectionMembershipItem[] = Array.from(
      { length: 20 },
      (_, idx) => ({
        ...baseCollection,
        id: `col-${idx + 1}`,
        name: `收藏夹 ${idx + 1}`,
        hasPost: idx === 0,
      }),
    );

    const html = renderBookmarkPickerBody({
      collections: twentyCollections,
      newName: '第21个',
      onClose: () => {},
    });

    assert.match(
      html,
      /data-testid="picker-new-collection-input"[^>]*disabled=""|disabled=""[^>]*data-testid="picker-new-collection-input"/,
    );
    assert.match(
      html,
      /data-testid="picker-create-collection-btn"[^>]*disabled=""|disabled=""[^>]*data-testid="picker-create-collection-btn"/,
    );
    assert.match(html, /data-testid="picker-limit-hint"/);
    assert.match(html, /已达收藏夹上限（最多 20 个）/);
    assert.match(html, /已创建 20 \/ 20 个私密收藏夹/);
    assert.match(html, />完成</);
  });

  it('sets aria-pressed on collection rows and disables all rows while toggling any single row', () => {
    const collections: BookmarkCollectionMembershipItem[] = [
      { ...baseCollection, id: 'col-a', name: '收藏夹A', hasPost: true },
      { ...baseCollection, id: 'col-b', name: '收藏夹B', hasPost: false },
    ];

    const idleHtml = renderBookmarkPickerBody({
      collections,
      togglingId: null,
    });

    const rowAMatch = idleHtml.match(
      /<button[^>]*data-testid="picker-collection-row-col-a"[^>]*>/,
    );
    const rowBMatch = idleHtml.match(
      /<button[^>]*data-testid="picker-collection-row-col-b"[^>]*>/,
    );
    assert.ok(rowAMatch, 'expected row A button');
    assert.ok(rowBMatch, 'expected row B button');
    assert.match(rowAMatch[0], /aria-pressed="true"/);
    assert.match(rowAMatch[0], /border-accent\/40/);
    assert.doesNotMatch(rowAMatch[0], /\bdisabled=""/);
    assert.match(rowBMatch[0], /aria-pressed="false"/);
    assert.doesNotMatch(rowBMatch[0], /\bdisabled=""/);

    // When toggling col-a, BOTH col-a and col-b must be disabled
    const togglingHtml = renderBookmarkPickerBody({
      collections,
      togglingId: 'col-a',
    });
    const togglingRowA = togglingHtml.match(
      /<button[^>]*data-testid="picker-collection-row-col-a"[^>]*>/,
    );
    const togglingRowB = togglingHtml.match(
      /<button[^>]*data-testid="picker-collection-row-col-b"[^>]*>/,
    );
    assert.ok(togglingRowA);
    assert.ok(togglingRowB);
    assert.match(togglingRowA[0], /\bdisabled=""/);
    assert.match(togglingRowB[0], /\bdisabled=""/);
  });
});

describe('executeQuickCreateBookmarkCollection two-phase error recovery', () => {
  it('backfills newly created collection with hasPost=false and surfaces retry hint when addPost fails', async () => {
    const createdItems: BookmarkCollectionMembershipItem[] = [];
    const addedCalls: string[] = [];
    const errors: string[] = [];

    const newCollection: BookmarkCollectionItem = {
      ...baseCollection,
      id: 'col-new',
      name: 'AI 论文',
      itemsCount: 0,
    };

    const result = await executeQuickCreateBookmarkCollection({
      name: 'AI 论文',
      postId: 'post-99',
      deps: {
        createCollection: async () => ({ collection: newCollection }),
        addPost: async () => {
          throw new ApiError(500, '数据库连接超时');
        },
      },
      onCreated: (item) => {
        createdItems.push(item);
      },
      onAdded: (col) => {
        addedCalls.push(col.id);
      },
      onError: (msg) => {
        errors.push(msg);
      },
    });

    assert.deepEqual(result, {
      ok: false,
      stage: 'add',
      collection: newCollection,
    });
    assert.equal(createdItems.length, 1);
    assert.equal(createdItems[0].id, 'col-new');
    assert.equal(createdItems[0].hasPost, false);
    assert.deepEqual(addedCalls, []);
    assert.equal(errors.length, 1);
    assert.match(errors[0], /已创建收藏夹「AI 论文」/);
    assert.match(errors[0], /数据库连接超时/);
    assert.match(errors[0], /重试/);
  });

  it('reports create error without backfilling when createCollection itself fails', async () => {
    const createdItems: BookmarkCollectionMembershipItem[] = [];
    const errors: string[] = [];

    const result = await executeQuickCreateBookmarkCollection({
      name: '重复收藏夹',
      postId: 'post-99',
      deps: {
        createCollection: async () => {
          throw new ApiError(409, '收藏夹名称已存在');
        },
        addPost: async () => {
          throw new Error('should not be called');
        },
      },
      onCreated: (item) => {
        createdItems.push(item);
      },
      onAdded: () => {},
      onError: (msg) => {
        errors.push(msg);
      },
    });

    assert.deepEqual(result, { ok: false, stage: 'create' });
    assert.deepEqual(createdItems, []);
    assert.deepEqual(errors, ['收藏夹名称已存在']);
  });

  it('completes both phases and passes added metadata on success', async () => {
    const createdItems: BookmarkCollectionMembershipItem[] = [];
    const addedEvents: Array<{
      id: string;
      itemsCount: number;
      autoBookmarked?: boolean;
      bookmarksCount?: number;
    }> = [];
    const errors: string[] = [];

    const newCollection: BookmarkCollectionItem = {
      ...baseCollection,
      id: 'col-ok',
      name: '系统设计',
      itemsCount: 0,
    };

    const result = await executeQuickCreateBookmarkCollection({
      name: '系统设计',
      postId: 'post-99',
      deps: {
        createCollection: async () => ({ collection: newCollection }),
        addPost: async () => ({
          itemsCount: 1,
          autoBookmarked: true,
          bookmarksCount: 7,
        }),
      },
      onCreated: (item) => {
        createdItems.push(item);
      },
      onAdded: (col, added) => {
        addedEvents.push({ id: col.id, ...added });
      },
      onError: (msg) => {
        errors.push(msg);
      },
    });

    assert.deepEqual(result, { ok: true, collection: newCollection });
    assert.equal(createdItems.length, 1);
    assert.equal(createdItems[0].hasPost, false);
    assert.deepEqual(addedEvents, [
      {
        id: 'col-ok',
        itemsCount: 1,
        autoBookmarked: true,
        bookmarksCount: 7,
      },
    ]);
    assert.deepEqual(errors, []);
  });
});
