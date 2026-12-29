import type {
  BlockedUserItem,
  MutedUserItem,
  MutedWordContext,
  MutedWordItem,
} from '@/lib/apiTypes';

export const MAX_MUTED_WORD_LENGTH = 64;

export type SafetyListsTab =
  | 'privacy'
  | 'blocks'
  | 'mutes'
  | 'words'
  | 'threads'
  | 'hidden_posts'
  | 'moderation_lists'
  | 'reports';

export type SafetyListsGroupId = 'account_privacy' | 'filtering' | 'governance';

export type LazySafetyListKey =
  'blocks' | 'mutes' | 'words' | 'threads' | 'hidden_posts';

export interface SafetyListsGroupConfig {
  id: SafetyListsGroupId;
  label: string;
  testId: string;
  tabs: readonly SafetyListsTab[];
  requiresUser: boolean;
}

export const SAFETY_LIST_GROUPS: readonly SafetyListsGroupConfig[] = [
  {
    id: 'account_privacy',
    label: '账号与隐私',
    testId: 'safety-group-account-privacy',
    tabs: ['privacy'],
    requiresUser: true,
  },
  {
    id: 'filtering',
    label: '屏蔽与过滤',
    testId: 'safety-group-filtering',
    tabs: ['blocks', 'mutes', 'words', 'threads', 'hidden_posts'],
    requiresUser: false,
  },
  {
    id: 'governance',
    label: '治理与举报',
    testId: 'safety-group-governance',
    tabs: ['moderation_lists', 'reports'],
    requiresUser: false,
  },
] as const;

export const DEFAULT_TAB_BY_SAFETY_GROUP: Record<
  SafetyListsGroupId,
  SafetyListsTab
> = {
  account_privacy: 'privacy',
  filtering: 'blocks',
  governance: 'moderation_lists',
};

export function getSafetyGroupForTab(tab: SafetyListsTab): SafetyListsGroupId {
  switch (tab) {
    case 'privacy':
      return 'account_privacy';
    case 'blocks':
    case 'mutes':
    case 'words':
    case 'threads':
    case 'hidden_posts':
      return 'filtering';
    case 'moderation_lists':
    case 'reports':
      return 'governance';
  }
}

export function getDefaultTabForSafetyGroup(
  group: SafetyListsGroupId,
): SafetyListsTab {
  return DEFAULT_TAB_BY_SAFETY_GROUP[group];
}

export function getVisibleSafetyGroups(
  hasUser: boolean,
): SafetyListsGroupConfig[] {
  return SAFETY_LIST_GROUPS.filter((group) => hasUser || !group.requiresUser);
}

export function resolveInitialSafetyTab(
  initialTab: SafetyListsTab,
  hasUser: boolean,
): SafetyListsTab {
  if (initialTab === 'privacy' && !hasUser) {
    return 'blocks';
  }
  return initialTab;
}

export function isLazySafetyListTab(
  tab: SafetyListsTab,
): tab is LazySafetyListKey {
  return (
    tab === 'blocks' ||
    tab === 'mutes' ||
    tab === 'words' ||
    tab === 'threads' ||
    tab === 'hidden_posts'
  );
}

export interface LazySafetyListState {
  loading: boolean;
  loaded: boolean;
  error: string | null;
}

export type LazySafetyListStateMap = Record<
  LazySafetyListKey,
  LazySafetyListState
>;

export const SAFETY_LIST_FALLBACK_ERRORS: Record<LazySafetyListKey, string> = {
  blocks: '加载拉黑名单失败，请重试',
  mutes: '加载屏蔽名单失败，请重试',
  words: '加载屏蔽词规则失败，请重试',
  threads: '加载静音对话失败，请重试',
  hidden_posts: '加载已隐藏动态失败，请重试',
};

export function createInitialLazySafetyListStates(): LazySafetyListStateMap {
  return {
    blocks: { loading: false, loaded: false, error: null },
    mutes: { loading: false, loaded: false, error: null },
    words: { loading: false, loaded: false, error: null },
    threads: { loading: false, loaded: false, error: null },
    hidden_posts: { loading: false, loaded: false, error: null },
  };
}

export function shouldFetchLazySafetyList(
  active: boolean,
  tab: SafetyListsTab,
  states: LazySafetyListStateMap,
): tab is LazySafetyListKey {
  if (!active || !isLazySafetyListTab(tab)) {
    return false;
  }
  const state = states[tab];
  return !state.loaded && !state.loading && state.error === null;
}

export function setLazySafetyListState(
  states: LazySafetyListStateMap,
  key: LazySafetyListKey,
  next: LazySafetyListState,
): LazySafetyListStateMap {
  return {
    ...states,
    [key]: next,
  };
}

export function getAffectedLazySafetyListForCsvCategory(
  category: string,
): LazySafetyListKey | null {
  switch (category) {
    case 'blocks':
      return 'blocks';
    case 'mutes':
      return 'mutes';
    case 'muted_words':
      return 'words';
    default:
      return null;
  }
}

export function getCsvImportRefreshTarget(
  category: string,
  activeTab: SafetyListsTab,
  states: LazySafetyListStateMap,
): LazySafetyListKey | null {
  const affected = getAffectedLazySafetyListForCsvCategory(category);
  if (!affected) {
    return null;
  }
  if (states[affected].loaded || activeTab === affected) {
    return affected;
  }
  return null;
}

export type PendingSafetyRemoval =
  | { type: 'unblock'; user: BlockedUserItem }
  | { type: 'unmute'; user: MutedUserItem }
  | { type: 'delete_muted_word'; rule: MutedWordItem };

export function normalizeMutedWordInput(input: string): string {
  return input.trim().replace(/^#+/, '').trim().toLowerCase();
}

const ASCII_WORD_CHAR_RE = /[a-z0-9_]/i;
const NON_ASCII_LETTER_OR_NUM_RE = /(?![a-z0-9])[\p{L}\p{N}]/iu;

/**
 * Returns true only when the normalized muted word contains at least one ASCII word character
 * ([a-z0-9_]) and contains no CJK/non-ASCII letters or digits, so pure English/alphanumeric
 * rules default to whole-word matching while pure CJK and CJK-English mixed phrases default
 * to substring matching.
 */
export function getDefaultMutedWordWholeWord(input: string): boolean {
  const normalized = normalizeMutedWordInput(input);
  return (
    ASCII_WORD_CHAR_RE.test(normalized) &&
    !NON_ASCII_LETTER_OR_NUM_RE.test(normalized)
  );
}

/**
 * Returns contextual Chinese guidance for the "仅匹配完整单词" toggle based on
 * the current target mode and normalized keyword shape (tag, pure English/digits,
 * CJK-English mixed, pure Chinese/non-ASCII, or symbols).
 */
export function getMutedWordWholeWordHint(
  input: string,
  target: MutedWordItem['target'],
): string {
  if (target === 'tag') {
    return '话题标签默认按完整标签精确匹配，整词开关仅对正文生效';
  }
  const normalized = normalizeMutedWordInput(input);
  if (!normalized) {
    return '仅对英文或数字短词生效，可避免误伤更长单词（如 cat 不误伤 concatenate）';
  }
  const hasAsciiWord = ASCII_WORD_CHAR_RE.test(normalized);
  const hasNonAsciiLetterOrNum = NON_ASCII_LETTER_OR_NUM_RE.test(normalized);

  if (hasAsciiWord && !hasNonAsciiLetterOrNum) {
    return '纯英文或数字词默认开启，可避免误伤更长单词（如 cat 不误伤 concatenate）';
  }
  if (hasAsciiWord && hasNonAsciiLetterOrNum) {
    return '中英混排词默认关闭；开启后仅约束英文或数字一侧边界（如 ai绘画 不误伤 email绘画）';
  }
  if (hasNonAsciiLetterOrNum) {
    return '纯中文词默认按连续片段匹配，整词开关仅对英文或数字边界生效';
  }
  return '纯符号词按连续片段匹配，整词开关仅对英文或数字边界生效';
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
