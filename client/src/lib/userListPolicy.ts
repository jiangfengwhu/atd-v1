import type { UserListRepliesPolicy, UserListVisibility } from '@/lib/api';

export interface UserListRepliesPolicyOption {
  value: UserListRepliesPolicy;
  label: string;
  shortLabel: string;
  description: string;
}

export const USER_LIST_REPLIES_POLICY_OPTIONS: readonly UserListRepliesPolicyOption[] =
  [
    {
      value: 'list',
      label: '仅列表成员间的回复',
      shortLabel: '回复：仅列表成员',
      description: '仅展示列表成员对本列表其他成员或自己的回复',
    },
    {
      value: 'followed',
      label: '回复给已关注用户的动态',
      shortLabel: '回复：已关注用户',
      description: '展示列表成员回复给你已关注账号（或你本人）的动态',
    },
    {
      value: 'none',
      label: '不显示回复',
      shortLabel: '不显示回复',
      description: '列表时间线仅展示主帖与转发，隐藏所有回复',
    },
  ];

export function getUserListRepliesPolicyShortLabel(
  policy: UserListRepliesPolicy | null | undefined,
): string {
  const matched = USER_LIST_REPLIES_POLICY_OPTIONS.find(
    (item) => item.value === policy,
  );
  return matched?.shortLabel ?? USER_LIST_REPLIES_POLICY_OPTIONS[0].shortLabel;
}

export interface UserListVisibilityOption {
  value: UserListVisibility;
  label: string;
  badgeLabel: string;
  description: string;
}

export const USER_LIST_VISIBILITY_OPTIONS: readonly UserListVisibilityOption[] =
  [
    {
      value: 'private',
      label: '私密（仅自己可见）',
      badgeLabel: '私密列表',
      description: '仅自己可查看与浏览时间线，不对外展示',
    },
    {
      value: 'unlisted',
      label: '仅链接可见',
      badgeLabel: '仅链接可见',
      description: '不展示在个人主页，持有分享链接的人可预览与订阅',
    },
    {
      value: 'public',
      label: '公开（展示在个人主页）',
      badgeLabel: '公开列表',
      description: '展示在个人主页「列表」标签页，所有人均可预览与订阅',
    },
  ];

export function normalizeClientUserListVisibility(
  visibility: UserListVisibility | string | null | undefined,
): UserListVisibility {
  if (visibility === 'public' || visibility === 'unlisted') {
    return visibility;
  }
  return 'private';
}

export function getUserListVisibilityBadgeLabel(
  visibility: UserListVisibility | string | null | undefined,
): string {
  const normalized = normalizeClientUserListVisibility(visibility);
  const matched = USER_LIST_VISIBILITY_OPTIONS.find(
    (item) => item.value === normalized,
  );
  return matched?.badgeLabel ?? '私密列表';
}
