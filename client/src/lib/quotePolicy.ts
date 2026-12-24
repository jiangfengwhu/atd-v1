import type { QuotePolicy } from '@/lib/api';

export interface QuotePolicyOption {
  value: QuotePolicy;
  label: string;
  badgeLabel: string;
  disabledReason: string | null;
}

export const QUOTE_POLICY_OPTIONS: readonly QuotePolicyOption[] = [
  {
    value: 'everyone',
    label: '所有人可引用',
    badgeLabel: '所有人可引用',
    disabledReason: null,
  },
  {
    value: 'followers',
    label: '仅关注者可引用',
    badgeLabel: '仅关注者可引用',
    disabledReason: '作者仅允许关注者引用该动态',
  },
  {
    value: 'nobody',
    label: '禁止引用',
    badgeLabel: '禁止引用',
    disabledReason: '作者已禁止他人引用该动态',
  },
] as const;

const QUOTE_POLICY_MAP = new Map<QuotePolicy, QuotePolicyOption>(
  QUOTE_POLICY_OPTIONS.map((opt) => [opt.value, opt]),
);

export function getQuotePolicyOption(
  policy?: QuotePolicy | null,
): QuotePolicyOption {
  return (
    (policy ? QUOTE_POLICY_MAP.get(policy) : undefined) ??
    QUOTE_POLICY_OPTIONS[0]
  );
}
