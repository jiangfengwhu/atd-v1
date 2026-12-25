export type AccountMenuActionId =
  'add-account' | 'view-profile' | 'settings-center';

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
] as const;

export function getAccountMenuItemTestId(
  platform: 'desktop' | 'mobile',
  item: AccountMenuItemConfig,
): string | undefined {
  if (!item.testIdSuffix) return undefined;
  return `${platform}-account-${item.testIdSuffix}`;
}
