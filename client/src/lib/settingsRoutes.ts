export type SettingsSectionId =
  | 'profile'
  | 'security'
  | 'privacy'
  | 'feed'
  | 'notifications'
  | 'export'
  | 'lists'
  | 'scheduled';

export interface SettingsSectionMeta {
  id: SettingsSectionId;
  path: `/settings/${SettingsSectionId}`;
  label: string;
  shortLabel: string;
  description: string;
}

export const SETTINGS_SECTIONS: readonly SettingsSectionMeta[] = [
  {
    id: 'profile',
    path: '/settings/profile',
    label: '个人资料',
    shortLabel: '资料',
    description: '修改头像、主页封面、昵称、简介与个人链接。',
  },
  {
    id: 'security',
    path: '/settings/security',
    label: '账号与安全',
    shortLabel: '安全',
    description: '管理活跃登录设备、绑定邮箱，以及临时停用或永久注销账号。',
  },
  {
    id: 'privacy',
    path: '/settings/privacy',
    label: '隐私与屏蔽',
    shortLabel: '隐私',
    description:
      '管理私密账号与关注审批，以及拉黑名单、屏蔽用户、屏蔽词规则与静音对话。',
  },
  {
    id: 'feed',
    path: '/settings/feed',
    label: '内容与发帖偏好',
    shortLabel: '内容偏好',
    description:
      '管理关注时间线过滤与已隐藏转发账号，以及默认发帖策略、内容阅读语言、默认发帖语言与图片 Alt 文本偏好。',
  },
  {
    id: 'notifications',
    path: '/settings/notifications',
    label: '通知偏好',
    shortLabel: '通知',
    description:
      '按互动类型与关注关系管理提醒，关闭后仅拦截新通知，不影响已有记录。',
  },
  {
    id: 'export',
    path: '/settings/export',
    label: '数据与备份',
    shortLabel: '数据',
    description:
      '随时下载完整个人数据存档（JSON）或分项社交与安全名单（CSV）。',
  },
  {
    id: 'lists',
    path: '/settings/lists',
    label: '自定义列表',
    shortLabel: '列表',
    description: '创建和管理仅自己可见的关注分组列表，按列表浏览专属时间线。',
  },
  {
    id: 'scheduled',
    path: '/settings/scheduled',
    label: '定时发布',
    shortLabel: '定时',
    description:
      '查看和管理待发布与发布失败的定时动态，支持改期、取消或立即发布。',
  },
] as const;

export const DEFAULT_SETTINGS_SECTION: SettingsSectionId = 'profile';

const VALID_SECTIONS = new Set<string>(SETTINGS_SECTIONS.map((s) => s.id));

export function isSettingsPath(pathname: string): boolean {
  return pathname === '/settings' || pathname.startsWith('/settings/');
}

export function matchSettingsSection(
  pathname: string,
): SettingsSectionId | null {
  const normalized =
    pathname.length > 1 && pathname.endsWith('/')
      ? pathname.slice(0, -1)
      : pathname;
  if (normalized === '/settings') {
    return DEFAULT_SETTINGS_SECTION;
  }
  if (normalized.startsWith('/settings/')) {
    const rest = normalized.slice('/settings/'.length);
    if (!rest || rest.includes('/')) {
      return null;
    }
    if (VALID_SECTIONS.has(rest)) {
      return rest as SettingsSectionId;
    }
  }
  return null;
}

export function parseSettingsSection(pathname: string): SettingsSectionId {
  return matchSettingsSection(pathname) ?? DEFAULT_SETTINGS_SECTION;
}

export function getSettingsSectionPath(
  section: SettingsSectionId,
): `/settings/${SettingsSectionId}` {
  return `/settings/${section}`;
}

export function getSettingsSectionMeta(
  section: SettingsSectionId,
): SettingsSectionMeta {
  return (
    SETTINGS_SECTIONS.find((item) => item.id === section) ??
    SETTINGS_SECTIONS[0]
  );
}
