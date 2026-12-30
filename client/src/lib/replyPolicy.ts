import type { ReplyPolicy, ReplyRule, ReplyRuleItem } from '@/lib/apiTypes';

export const MAX_REPLY_LIST_RULES = 5;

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

export type ReplyPolicySelectValue = ReplyPolicy | 'custom';

export type ReplyRulesMode = 'everyone' | 'none' | 'custom';

export function legacyPolicyToReplyRules(
  policy?: ReplyPolicy | null,
): ReplyRule[] | null {
  if (!policy || policy === 'everyone') return null;
  if (policy === 'none') return [];
  if (policy === 'following') return [{ type: 'following' }];
  if (policy === 'mentioned') return [{ type: 'mentioned' }];
  return null;
}

export function normalizeClientReplyRules(
  rules?: readonly ReplyRule[] | null,
  fallbackPolicy?: ReplyPolicy | null,
): ReplyRule[] | null {
  if (rules === undefined) {
    return legacyPolicyToReplyRules(fallbackPolicy);
  }
  if (rules === null) {
    return null;
  }
  const out: ReplyRule[] = [];
  const seenSimple = new Set<string>();
  const seenListIds = new Set<string>();
  for (const item of rules) {
    if (!item || typeof item !== 'object') continue;
    if (
      item.type === 'followers' ||
      item.type === 'following' ||
      item.type === 'mentioned'
    ) {
      if (!seenSimple.has(item.type)) {
        seenSimple.add(item.type);
        out.push({ type: item.type });
      }
    } else if (item.type === 'list' && typeof item.listId === 'string') {
      const listId = item.listId.trim();
      if (listId && !seenListIds.has(listId)) {
        if (seenListIds.size >= MAX_REPLY_LIST_RULES) continue;
        seenListIds.add(listId);
        out.push({ type: 'list', listId });
      }
    }
  }
  return out;
}

export function deriveReplyPolicyFromRules(
  rules?: readonly ReplyRule[] | null,
): ReplyPolicy {
  if (rules === null || rules === undefined) return 'everyone';
  if (rules.length === 0) return 'none';
  if (rules.length === 1) {
    if (rules[0].type === 'following') return 'following';
    if (rules[0].type === 'mentioned') return 'mentioned';
  }
  return 'following';
}

export function getReplyPolicySelectValue(
  replyPolicy?: ReplyPolicy | null,
  replyRules?: readonly ReplyRule[] | null,
): ReplyPolicySelectValue {
  const effective =
    replyRules !== undefined
      ? replyRules
      : legacyPolicyToReplyRules(replyPolicy);
  if (effective === null) return 'everyone';
  if (effective.length === 0) return 'none';
  if (effective.length === 1) {
    if (effective[0].type === 'following') return 'following';
    if (effective[0].type === 'mentioned') return 'mentioned';
  }
  return 'custom';
}

export function getReplyRulesMode(
  replyPolicy?: ReplyPolicy | null,
  replyRules?: readonly ReplyRule[] | null,
): ReplyRulesMode {
  const effective =
    replyRules !== undefined
      ? replyRules
      : legacyPolicyToReplyRules(replyPolicy);
  if (effective === null) return 'everyone';
  if (effective.length === 0) return 'none';
  return 'custom';
}

export function areReplyRulesEqual(
  a?: readonly ReplyRule[] | null,
  b?: readonly ReplyRule[] | null,
): boolean {
  if (a === b) return true;
  if (!a || !b) return (a ?? null) === (b ?? null);
  if (a.length !== b.length) return false;
  const keyOf = (r: ReplyRule) =>
    r.type === 'list' ? `list:${r.listId}` : r.type;
  const setA = new Set(a.map(keyOf));
  if (setA.size !== b.length) return false;
  return b.every((r) => setA.has(keyOf(r)));
}

export function isReplyPolicyRestricted(
  replyPolicy?: ReplyPolicy | null,
  replyRules?: readonly ReplyRuleItem[] | null,
): boolean {
  if (replyRules !== undefined) {
    return replyRules !== null;
  }
  return Boolean(replyPolicy && replyPolicy !== 'everyone');
}

export interface ReplyRulesSummary {
  isRestricted: boolean;
  mode: ReplyRulesMode;
  badgeLabel: string;
  composerLabel: string;
  disabledReason: string | null;
}

/**
 * Computes human-readable labels and disabled reason for composable reply rules.
 * Privacy guarantee: for non-authors (`isAuthor !== true`), private lists (or lists
 * without a public `listName`) are ALWAYS generalized as "指定列表成员" so private
 * list names are never exposed.
 */
export function getReplyRulesSummary(params: {
  replyPolicy?: ReplyPolicy | null;
  replyRules?: readonly ReplyRuleItem[] | null;
  isAuthor?: boolean;
}): ReplyRulesSummary {
  const { replyPolicy, replyRules, isAuthor = false } = params;
  const effective: readonly ReplyRuleItem[] | null =
    replyRules !== undefined
      ? replyRules
      : legacyPolicyToReplyRules(replyPolicy);

  if (effective === null) {
    const opt = getReplyPolicyOption('everyone');
    return {
      isRestricted: false,
      mode: 'everyone',
      badgeLabel: opt.badgeLabel,
      composerLabel: opt.label,
      disabledReason: null,
    };
  }

  if (effective.length === 0) {
    const opt = getReplyPolicyOption('none');
    return {
      isRestricted: true,
      mode: 'none',
      badgeLabel: opt.badgeLabel,
      composerLabel: opt.label,
      disabledReason: opt.disabledReason,
    };
  }

  const hasFollowers = effective.some((r) => r.type === 'followers');
  const hasFollowing = effective.some((r) => r.type === 'following');
  const hasMentioned = effective.some((r) => r.type === 'mentioned');
  const listRules = effective.filter(
    (r): r is Extract<ReplyRuleItem, { type: 'list' }> => r.type === 'list',
  );
  const hasList = listRules.length > 0;

  // Preserve exact legacy strings for single following / single mentioned
  if (
    effective.length === 1 &&
    (effective[0].type === 'following' || effective[0].type === 'mentioned')
  ) {
    const opt = getReplyPolicyOption(effective[0].type);
    return {
      isRestricted: true,
      mode: 'custom',
      badgeLabel: opt.badgeLabel,
      composerLabel: opt.label,
      disabledReason: opt.disabledReason,
    };
  }

  if (effective.length === 1 && hasFollowers) {
    return {
      isRestricted: true,
      mode: 'custom',
      badgeLabel: '仅作者粉丝可评论',
      composerLabel: '仅我的粉丝',
      disabledReason: '作者仅允许关注自己的粉丝评论',
    };
  }

  const formatListPartForBadge = (): string => {
    if (listRules.length === 1) {
      const rule = listRules[0];
      const canShowName =
        Boolean(rule.listName) && (isAuthor || !rule.listPrivate);
      if (canShowName && rule.listName) {
        return `「${rule.listName}」列表成员`;
      }
      return '指定列表成员';
    }
    const visibleNames = listRules
      .filter((r) => Boolean(r.listName) && (isAuthor || !r.listPrivate))
      .map((r) => r.listName as string);
    if (isAuthor && visibleNames.length === listRules.length) {
      return `${listRules.length} 个指定列表成员`;
    }
    return '指定列表成员';
  };

  const badgeParts: string[] = [];
  const composerParts: string[] = [];
  const disabledParts: string[] = [];

  if (hasFollowers) {
    badgeParts.push('作者粉丝');
    composerParts.push('我的粉丝');
    disabledParts.push('关注自己的粉丝');
  }
  if (hasFollowing) {
    badgeParts.push('作者关注的人');
    composerParts.push('我关注的人');
    disabledParts.push('所关注的用户');
  }
  if (hasMentioned) {
    badgeParts.push('被提及者');
    composerParts.push('被提及的人');
    disabledParts.push('被提及的用户');
  }
  if (hasList) {
    badgeParts.push(formatListPartForBadge());
    composerParts.push(
      listRules.length === 1 && listRules[0].listName
        ? `列表「${listRules[0].listName}」`
        : `${listRules.length} 个列表`,
    );
    // Always keep disabledReason generalized to avoid leaking private list names
    disabledParts.push('指定列表成员');
  }

  return {
    isRestricted: true,
    mode: 'custom',
    badgeLabel: `仅${badgeParts.join('、')}可评论`,
    composerLabel: `仅${composerParts.join(' + ')}`,
    disabledReason: `作者仅允许${disabledParts.join('、')}评论`,
  };
}
