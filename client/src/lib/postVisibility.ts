import type { PostVisibility } from '@/lib/api';

export interface PostVisibilityOption {
  value: PostVisibility;
  label: string;
  badgeLabel: string;
  description: string;
}

export const POST_VISIBILITY_OPTIONS: readonly PostVisibilityOption[] = [
  {
    value: 'public',
    label: '公开',
    badgeLabel: '公开',
    description: '所有人可见，进入公共广场与站内搜索',
  },
  {
    value: 'unlisted',
    label: '静默公开',
    badgeLabel: '静默公开',
    description: '主页与直链可见，不进入公共广场、搜索与订阅源',
  },
  {
    value: 'followers',
    label: '仅关注者',
    badgeLabel: '仅关注者',
    description: '仅关注你的人与被提及者可见，不支持转发或公开引用',
  },
] as const;

const POST_VISIBILITY_MAP = new Map<PostVisibility, PostVisibilityOption>(
  POST_VISIBILITY_OPTIONS.map((opt) => [opt.value, opt]),
);

export function getPostVisibilityOption(
  visibility?: PostVisibility | null,
): PostVisibilityOption {
  return (
    (visibility ? POST_VISIBILITY_MAP.get(visibility) : undefined) ??
    POST_VISIBILITY_OPTIONS[0]
  );
}

const DEFAULT_VISIBILITY_STORAGE_PREFIX = 'atd_default_post_visibility';
const DEFAULT_VISIBILITY_MIGRATED_PREFIX =
  'atd_default_post_visibility_migrated';

function getDefaultVisibilityStorageKey(userId?: string | null): string {
  return userId
    ? `${DEFAULT_VISIBILITY_STORAGE_PREFIX}:${userId}`
    : DEFAULT_VISIBILITY_STORAGE_PREFIX;
}

function getDefaultVisibilityMigratedKey(userId: string): string {
  return `${DEFAULT_VISIBILITY_MIGRATED_PREFIX}:${userId}`;
}

export function getStoredDefaultPostVisibility(
  userId?: string | null,
): PostVisibility | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(
      getDefaultVisibilityStorageKey(userId),
    );
    if (raw === 'public' || raw === 'unlisted' || raw === 'followers') {
      return raw;
    }
  } catch {
    // Ignore storage access errors
  }
  return null;
}

export function getDefaultPostVisibility(
  userId?: string | null,
): PostVisibility {
  return getStoredDefaultPostVisibility(userId) ?? 'public';
}

export function setDefaultPostVisibility(
  visibility: PostVisibility,
  userId?: string | null,
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      getDefaultVisibilityStorageKey(userId),
      visibility,
    );
  } catch {
    // Ignore storage access errors
  }
}

export function isLegacyDefaultPostVisibilityMigrated(
  userId?: string | null,
): boolean {
  const cleanId = userId?.trim();
  if (!cleanId || typeof window === 'undefined') return false;
  try {
    return (
      window.localStorage.getItem(getDefaultVisibilityMigratedKey(cleanId)) ===
      '1'
    );
  } catch {
    return false;
  }
}

export function markLegacyDefaultPostVisibilityMigrated(
  userId?: string | null,
): void {
  const cleanId = userId?.trim();
  if (!cleanId || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getDefaultVisibilityMigratedKey(cleanId), '1');
  } catch {
    // Ignore storage access errors
  }
}
