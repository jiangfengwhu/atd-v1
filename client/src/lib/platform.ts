export interface PlatformNavigatorLike {
  platform?: string;
  userAgent?: string;
  userAgentData?: {
    platform?: string;
  };
}

export function isApplePlatform(nav?: PlatformNavigatorLike | null): boolean {
  const target =
    nav === undefined
      ? typeof navigator !== 'undefined'
        ? (navigator as PlatformNavigatorLike)
        : null
      : nav;

  if (!target) {
    return false;
  }

  const platform =
    target.platform || target.userAgentData?.platform || target.userAgent || '';

  return /mac|iphone|ipad|ipod/i.test(platform);
}

export function getSubmitShortcutLabel(
  nav?: PlatformNavigatorLike | null,
): 'Cmd+Enter' | 'Ctrl+Enter' {
  return isApplePlatform(nav) ? 'Cmd+Enter' : 'Ctrl+Enter';
}
