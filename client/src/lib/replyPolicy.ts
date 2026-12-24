import type { ReplyPolicy } from '@/lib/api';

export interface ReplyPolicyOption {
  value: ReplyPolicy;
  label: string;
  badgeLabel: string;
  disabledReason: string | null;
}

export const REPLY_POLICY_OPTIONS: readonly ReplyPolicyOption[] = [
  {
    value: 'everyone',
    label: '所有人可评论',
    badgeLabel: '所有人可评论',
    disabledReason: null,
  },
  {
    value: 'following',
    label: '仅我关注的人',
    badgeLabel: '仅作者关注的人可评论',
    disabledReason: '作者仅允许所关注的用户评论',
  },
  {
    value: 'mentioned',
    label: '仅被提及的人',
    badgeLabel: '仅被提及者可评论',
    disabledReason: '作者仅允许被提及的用户评论',
  },
  {
    value: 'none',
    label: '关闭评论',
    badgeLabel: '已关闭评论',
    disabledReason: '作者已关闭评论',
  },
] as const;

const REPLY_POLICY_MAP = new Map<ReplyPolicy, ReplyPolicyOption>(
  REPLY_POLICY_OPTIONS.map((opt) => [opt.value, opt]),
);

export function getReplyPolicyOption(
  policy?: ReplyPolicy | null,
): ReplyPolicyOption {
  return (
    (policy ? REPLY_POLICY_MAP.get(policy) : undefined) ??
    REPLY_POLICY_OPTIONS[0]
  );
}
