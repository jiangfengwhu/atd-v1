import type {
  BlockedUserItem,
  MutedUserItem,
  MutedWordContext,
  MutedWordItem,
} from '@/lib/apiTypes';

export const MAX_MUTED_WORD_LENGTH = 64;

export type PendingSafetyRemoval =
  | { type: 'unblock'; user: BlockedUserItem }
  | { type: 'unmute'; user: MutedUserItem }
  | { type: 'delete_muted_word'; rule: MutedWordItem };

export function normalizeMutedWordInput(input: string): string {
  return input.trim().replace(/^#+/, '').trim().toLowerCase();
}

export function formatMutedWordDisplayTerm(rule: {
  keyword: string;
  target: MutedWordItem['target'];
}): string {
  return rule.target === 'tag' ? `#${rule.keyword}` : rule.keyword;
}

export interface MutedWordEditState {
  normalizedWordInput: string;
  editingRule: MutedWordItem | null;
  conflictingRule: MutedWordItem | null;
  matchedExistingRule: MutedWordItem | null;
  isUpdatingExistingWord: boolean;
}

export function resolveMutedWordEditState(params: {
  mutedWords: MutedWordItem[];
  editingRuleId: string | null;
  wordInput: string;
}): MutedWordEditState {
  const { mutedWords, editingRuleId, wordInput } = params;
  const normalizedWordInput = normalizeMutedWordInput(wordInput);
  const editingRule = editingRuleId
    ? (mutedWords.find((item) => item.id === editingRuleId) ?? null)
    : null;

  if (editingRule) {
    const conflictingRule = normalizedWordInput
      ? (mutedWords.find(
          (item) =>
            item.id !== editingRule.id && item.keyword === normalizedWordInput,
        ) ?? null)
      : null;

    return {
      normalizedWordInput,
      editingRule,
      conflictingRule,
      matchedExistingRule: null,
      isUpdatingExistingWord: true,
    };
  }

  const matchedExistingRule = normalizedWordInput
    ? (mutedWords.find((item) => item.keyword === normalizedWordInput) ?? null)
    : null;

  return {
    normalizedWordInput,
    editingRule: null,
    conflictingRule: null,
    matchedExistingRule,
    isUpdatingExistingWord: Boolean(matchedExistingRule),
  };
}

export function validateMutedWordSubmission(params: {
  mutedWords: MutedWordItem[];
  editingRule: MutedWordItem | null;
  conflictingRule: MutedWordItem | null;
  normalizedWord: string;
  wordContexts: MutedWordContext[];
  maxMutedWords: number;
  loadFailed: boolean;
}): string | null {
  const {
    mutedWords,
    editingRule,
    conflictingRule,
    normalizedWord,
    wordContexts,
    maxMutedWords,
    loadFailed,
  } = params;

  if (loadFailed) {
    return '屏蔽词名单尚未加载成功，请先重新加载后再操作';
  }
  if (!normalizedWord) {
    return '请输入要屏蔽的关键词或话题';
  }
  if (normalizedWord.length > MAX_MUTED_WORD_LENGTH) {
    return `屏蔽词长度不能超过 ${MAX_MUTED_WORD_LENGTH} 个字符`;
  }
  if (wordContexts.length === 0) {
    return '请至少选择一个生效场景';
  }

  if (editingRule) {
    if (conflictingRule) {
      return '已存在相同关键词的屏蔽词规则，请先删除或直接编辑原有规则';
    }
    return null;
  }

  const alreadyExists = mutedWords.some(
    (item) => item.keyword === normalizedWord,
  );
  if (!alreadyExists && mutedWords.length >= maxMutedWords) {
    return `最多只能同时生效 ${maxMutedWords} 条屏蔽词规则，请先删除部分规则`;
  }

  return null;
}

export interface SafetyRemovalConfirmCopy {
  title: string;
  description: string;
  confirmLabel: string;
}

export function getSafetyRemovalConfirmCopy(
  pending: PendingSafetyRemoval,
): SafetyRemovalConfirmCopy {
  switch (pending.type) {
    case 'unblock':
      return {
        title: '确认解除拉黑？',
        description: `解除对「${pending.user.nickname}」的拉黑后，对方将恢复查看你的主页与互动权限，其内容也会重新出现在你的信息流中。`,
        confirmLabel: '确认解除拉黑',
      };
    case 'unmute':
      return {
        title: '确认解除屏蔽？',
        description: `解除对「${pending.user.nickname}」的屏蔽后，对方发布的内容与相关通知将重新显示。`,
        confirmLabel: '确认解除屏蔽',
      };
    case 'delete_muted_word': {
      const displayTerm = formatMutedWordDisplayTerm(pending.rule);
      return {
        title: '确认删除屏蔽词？',
        description: `删除屏蔽词「${displayTerm}」后，包含该关键词或话题的内容将不再被自动过滤。`,
        confirmLabel: '确认删除',
      };
    }
  }
}
