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
