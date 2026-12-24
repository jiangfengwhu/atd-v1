export type AccountMenuActionId =
  | 'add-account'
  | 'view-profile'
  | 'settings-center'
  | 'edit-profile'
  | 'user-lists'
  | 'notifications'
  | 'privacy-safety'
  | 'account-security'
  | 'data-export';

export interface AccountMenuItemConfig {
  id: AccountMenuActionId;
  label: string;
  testIdSuffix?: string;
}

/**
 * Shared account menu items for both Desktop (CommunityPage popover)
 * and Mobile (MobileAccountDialog) to guarantee cross-platform parity.
 */
export const SHARED_ACCOUNT_MENU_ITEMS: readonly AccountMenuItemConfig[] = [
  {
    id: 'add-account',
    label: '添加其他账号',
  },
  {
    id: 'view-profile',
    label: '查看主页',
  },
  {
    id: 'settings-center',
    label: '设置中心',
    testIdSuffix: 'settings-center-btn',
  },
  {
    id: 'edit-profile',
    label: '编辑资料',
  },
  {
    id: 'user-lists',
    label: '管理自定义列表',
    testIdSuffix: 'user-lists-btn',
  },
  {
    id: 'notifications',
    label: '通知设置',
    testIdSuffix: 'notification-settings-btn',
  },
  {
    id: 'privacy-safety',
    label: '隐私与屏蔽',
    testIdSuffix: 'safety-lists-btn',
  },
  {
    id: 'account-security',
    label: '账号与安全',
    testIdSuffix: 'security-btn',
  },
  {
    id: 'data-export',
    label: '数据导出与备份',
    testIdSuffix: 'data-export-btn',
  },
] as const;

export function getAccountMenuItemTestId(
  platform: 'desktop' | 'mobile',
  item: AccountMenuItemConfig,
): string | undefined {
  if (!item.testIdSuffix) return undefined;
  return `${platform}-account-${item.testIdSuffix}`;
}
