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
import { FollowingFeedFilterStatusBar } from '@/components/FollowingFeedFilterStatusBar';
import {
  DEFAULT_LIST_FORM_VALUES,
  normalizeUserListForm,
  UserListForm,
  type UserListFormValues,
} from '@/components/UserListsManagerDialog';
import { Dialog } from '@/components/ui/dialog';
import type { UserListItem } from '@/lib/api';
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
    assert.match(html, /加载个人列表失败，请稍后重试/);
    assert.match(html, /data-testid="add-to-list-retry-btn"/);
    assert.match(html, /重新加载/);
    assert.doesNotMatch(html, /data-testid="add-to-list-empty-state"/);
    assert.doesNotMatch(html, /还没有任何私密列表/);
    assert.match(html, /暂未获取到列表数量/);
    assert.doesNotMatch(html, /已创建 0 \/ 20 个私密列表/);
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
    assert.match(html, /已创建 0 \/ 20 个私密列表/);
    assert.doesNotMatch(html, /data-testid="add-to-list-error-state"/);
    assert.doesNotMatch(html, /data-testid="add-to-list-retry-btn"/);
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
