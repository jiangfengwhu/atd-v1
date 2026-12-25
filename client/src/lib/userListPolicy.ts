import type { UserListRepliesPolicy } from '@/lib/api';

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

export function getUserListRepliesPolicyLabel(
  policy: UserListRepliesPolicy | null | undefined,
): string {
  const matched = USER_LIST_REPLIES_POLICY_OPTIONS.find(
    (item) => item.value === policy,
  );
  return matched?.label ?? USER_LIST_REPLIES_POLICY_OPTIONS[0].label;
}

export function getUserListRepliesPolicyShortLabel(
  policy: UserListRepliesPolicy | null | undefined,
): string {
  const matched = USER_LIST_REPLIES_POLICY_OPTIONS.find(
    (item) => item.value === policy,
  );
  return matched?.shortLabel ?? USER_LIST_REPLIES_POLICY_OPTIONS[0].shortLabel;
}
