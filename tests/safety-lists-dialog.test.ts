import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SafetyListsPanel } from '@/components/SafetyListsDialog';
import type {
  BlockedUserItem,
  MutedUserItem,
  MutedWordItem,
  UserProfile,
} from '@/lib/apiTypes';
import { updateMutedWord } from '@/lib/safetyApi';
import {
  createInitialLazySafetyListStates,
  getCsvImportRefreshTarget,
  getDefaultMutedWordWholeWord,
  getDefaultTabForSafetyGroup,
  getMutedWordWholeWordHint,
  getSafetyGroupForTab,
  getSafetyRemovalConfirmCopy,
  getVisibleSafetyGroups,
  isLazySafetyListTab,
  resolveInitialSafetyTab,
  resolveMutedWordEditState,
  setLazySafetyListState,
  shouldFetchLazySafetyList,
  validateMutedWordSubmission,
} from '@/lib/safetyListsHelpers';

function makeRule(overrides: Partial<MutedWordItem> = {}): MutedWordItem {
  return {
    id: 'rule-1',
    keyword: 'spoiler',
    target: 'both',
    actorScope: 'all',
    action: 'hide',
    contexts: ['home', 'discover', 'profile'],
    muteNotifications: false,
    expiresAt: null,
    createdAt: '2026-12-26T00:00:00.000Z',
    ...overrides,
  };
}

describe('SafetyListsDialog muted word edit state & validation helpers', () => {
  it('keeps isUpdatingExistingWord true when editingRuleId is active even after modifying keyword spelling', () => {
    const rules = [
      makeRule({ id: 'rule-1', keyword: 'spolier' }),
      makeRule({ id: 'rule-2', keyword: 'leak' }),
    ];

    const state = resolveMutedWordEditState({
      mutedWords: rules,
      editingRuleId: 'rule-1',
      wordInput: 'spoiler',
    });

    assert.equal(state.editingRule?.id, 'rule-1');
    assert.equal(state.conflictingRule, null);
    assert.equal(state.matchedExistingRule, null);
    assert.equal(state.isUpdatingExistingWord, true);
    assert.equal(state.normalizedWordInput, 'spoiler');
  });

  it('detects conflict when editingRuleId changes keyword to match another existing rule', () => {
    const rules = [
      makeRule({ id: 'rule-1', keyword: 'spolier' }),
      makeRule({ id: 'rule-2', keyword: 'leak' }),
    ];

    const state = resolveMutedWordEditState({
      mutedWords: rules,
      editingRuleId: 'rule-1',
      wordInput: '#LEAK',
    });

    assert.equal(state.editingRule?.id, 'rule-1');
    assert.equal(state.conflictingRule?.id, 'rule-2');
    assert.equal(state.isUpdatingExistingWord, true);

    const validationError = validateMutedWordSubmission({
      mutedWords: rules,
      editingRule: state.editingRule,
      conflictingRule: state.conflictingRule,
      normalizedWord: state.normalizedWordInput,
      wordContexts: ['home'],
      maxMutedWords: 50,
      loadFailed: false,
    });
    assert.ok(validationError?.includes('已存在相同关键词'));
  });

  it('excludes editingRuleId from maxMutedWords quota check so renaming at limit succeeds', () => {
    const rules = [
      makeRule({ id: 'rule-1', keyword: 'word1' }),
      makeRule({ id: 'rule-2', keyword: 'word2' }),
    ];

    // Editing rule-1 to a new keyword at maxMutedWords=2 is allowed
    const editState = resolveMutedWordEditState({
      mutedWords: rules,
      editingRuleId: 'rule-1',
      wordInput: 'word1_fixed',
    });
    const editErr = validateMutedWordSubmission({
      mutedWords: rules,
      editingRule: editState.editingRule,
      conflictingRule: editState.conflictingRule,
      normalizedWord: editState.normalizedWordInput,
      wordContexts: ['home'],
      maxMutedWords: 2,
      loadFailed: false,
    });
    assert.equal(editErr, null);

    // Creating a brand-new keyword when NOT editing is blocked at maxMutedWords=2
    const createState = resolveMutedWordEditState({
      mutedWords: rules,
      editingRuleId: null,
      wordInput: 'word3',
    });
    assert.equal(createState.isUpdatingExistingWord, false);
    const createErr = validateMutedWordSubmission({
      mutedWords: rules,
      editingRule: createState.editingRule,
      conflictingRule: createState.conflictingRule,
      normalizedWord: createState.normalizedWordInput,
      wordContexts: ['home'],
      maxMutedWords: 2,
      loadFailed: false,
    });
    assert.ok(createErr?.includes('最多只能同时生效 2 条'));
  });

  it('blocks submission when loadFailed is true so rule count is never misjudged as 0', () => {
    const err = validateMutedWordSubmission({
      mutedWords: [],
      editingRule: null,
      conflictingRule: null,
      normalizedWord: 'spoiler',
      wordContexts: ['home'],
      maxMutedWords: 50,
      loadFailed: true,
    });
    assert.ok(err?.includes('重新加载'));
  });

  it('produces clear Chinese confirmation copy for unblock, unmute, and delete_muted_word', () => {
    const blockedUser: BlockedUserItem = {
      id: 'u1',
      nickname: '张三',
      avatarSeed: 's1',
      avatarUrl: '',
      bio: '',
      blockedAt: '2026-12-26T00:00:00.000Z',
    };
    const mutedUser: MutedUserItem = {
      id: 'u2',
      nickname: '李四',
      avatarSeed: 's2',
      avatarUrl: '',
      bio: '',
      muteNotifications: true,
      expiresAt: null,
      mutedAt: '2026-12-26T00:00:00.000Z',
    };
    const tagRule = makeRule({ id: 'r-tag', keyword: '剧透', target: 'tag' });

    const unblockCopy = getSafetyRemovalConfirmCopy({
      type: 'unblock',
      user: blockedUser,
    });
    assert.equal(unblockCopy.title, '确认解除拉黑？');
    assert.ok(unblockCopy.description.includes('张三'));
    assert.equal(unblockCopy.confirmLabel, '确认解除拉黑');

    const unmuteCopy = getSafetyRemovalConfirmCopy({
      type: 'unmute',
      user: mutedUser,
    });
    assert.equal(unmuteCopy.title, '确认解除屏蔽？');
    assert.ok(unmuteCopy.description.includes('李四'));
    assert.equal(unmuteCopy.confirmLabel, '确认解除屏蔽');

    const deleteCopy = getSafetyRemovalConfirmCopy({
      type: 'delete_muted_word',
      rule: tagRule,
    });
    assert.equal(deleteCopy.title, '确认删除屏蔽词？');
    assert.ok(deleteCopy.description.includes('#剧透'));
    assert.equal(deleteCopy.confirmLabel, '确认删除');
  });
});

describe('safetyApi.updateMutedWord', () => {
  it('sends PATCH /api/users/me/muted-words/:id with serialized payload', async () => {
    const originalFetch = globalThis.fetch;
    let capturedUrl = '';
    let capturedInit: RequestInit | undefined;
    globalThis.fetch = (async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ) => {
      capturedUrl = String(input);
      capturedInit = init;
      return new Response(
        JSON.stringify({
          ok: true,
          updated: true,
          rule: makeRule({ id: 'rule/1', keyword: 'updated' }),
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        },
      );
    }) as typeof fetch;

    try {
      const res = await updateMutedWord('rule/1', {
        keyword: 'updated',
        target: 'both',
        actorScope: 'all',
        action: 'warn',
        contexts: ['home', 'discover'],
        muteNotifications: false,
        durationHours: 24,
      });
      assert.equal(capturedUrl, '/api/users/me/muted-words/rule%2F1');
      assert.equal(capturedInit?.method, 'PATCH');
      const parsedBody = JSON.parse(String(capturedInit?.body)) as {
        keyword: string;
        action: string;
        durationHours: number;
      };
      assert.equal(parsedBody.keyword, 'updated');
      assert.equal(parsedBody.action, 'warn');
      assert.equal(parsedBody.durationHours, 24);
      assert.equal(res.ok, true);
      assert.equal(res.updated, true);
      assert.equal(res.rule.keyword, 'updated');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});

describe('SafetyListsPanel SSR smoke test', () => {
  it('renders filtering tabs cleanly without throwing and omits premature (0) count badges', () => {
    const html = renderToStaticMarkup(
      React.createElement(SafetyListsPanel, {
        active: false,
        initialTab: 'words',
      }),
    );
    assert.ok(html.includes('data-testid="safety-group-nav"'));
    assert.ok(html.includes('data-testid="safety-group-filtering"'));
    assert.ok(html.includes('data-testid="safety-group-governance"'));
    assert.ok(!html.includes('data-testid="safety-group-account-privacy"'));
    assert.ok(html.includes('data-testid="safety-tab-blocks"'));
    assert.ok(html.includes('data-testid="safety-tab-mutes"'));
    assert.ok(html.includes('data-testid="safety-tab-words"'));
    assert.ok(html.includes('data-testid="safety-tab-threads"'));
    assert.ok(html.includes('data-testid="safety-tab-hidden-posts"'));
    assert.ok(!html.includes('拉黑 (0)'));
    assert.ok(!html.includes('屏蔽名单 (0)'));
    assert.ok(!html.includes('屏蔽词 (0)'));
    assert.ok(!html.includes('已静音对话 (0)'));
    assert.ok(!html.includes('已隐藏动态 (0)'));
  });

  it('activates account_privacy group with privacy tab when user is provided and initialTab is privacy', () => {
    const mockUser = {
      id: 'user-1',
      nickname: '测试用户',
      avatarSeed: 'seed-1',
      avatarUrl: '',
      bio: '',
      isPrivate: false,
    } as UserProfile;

    const html = renderToStaticMarkup(
      React.createElement(SafetyListsPanel, {
        active: false,
        user: mockUser,
        initialTab: 'privacy',
      }),
    );
    assert.ok(html.includes('data-testid="safety-group-account-privacy"'));
    assert.match(
      html,
      /aria-selected="true"[^>]*data-testid="safety-group-account-privacy"/,
    );
    assert.ok(html.includes('data-testid="safety-tab-privacy"'));
    assert.ok(!html.includes('data-testid="safety-tab-blocks"'));
  });

  it('activates governance group when initialTab is reports or moderation_lists', () => {
    const html = renderToStaticMarkup(
      React.createElement(SafetyListsPanel, {
        active: false,
        initialTab: 'reports',
      }),
    );
    assert.match(
      html,
      /aria-selected="true"[^>]*data-testid="safety-group-governance"/,
    );
    assert.ok(html.includes('data-testid="safety-tab-moderation-lists"'));
    assert.ok(html.includes('data-testid="safety-tab-reports"'));
    assert.ok(!html.includes('data-testid="safety-tab-blocks"'));
  });

  it('includes 已隐藏动态 in SafetyListsDialog DialogDescription copy', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'client/src/components/SafetyListsDialog.tsx'),
      'utf8',
    );
    const descriptionMatch = source.match(
      /<DialogDescription>([\s\S]*?)<\/DialogDescription>/,
    );
    assert.ok(
      descriptionMatch,
      'Expected DialogDescription in SafetyListsDialog',
    );
    assert.ok(
      descriptionMatch[1].includes('已隐藏动态'),
      'Expected DialogDescription to mention 已隐藏动态',
    );
  });
});

describe('SafetyListsDialog grouped navigation & lazy-load state helpers', () => {
  it('maps all 8 SafetyListsTab entries to the 3 functional domain groups', () => {
    assert.equal(getSafetyGroupForTab('privacy'), 'account_privacy');
    assert.equal(getSafetyGroupForTab('blocks'), 'filtering');
    assert.equal(getSafetyGroupForTab('mutes'), 'filtering');
    assert.equal(getSafetyGroupForTab('words'), 'filtering');
    assert.equal(getSafetyGroupForTab('threads'), 'filtering');
    assert.equal(getSafetyGroupForTab('hidden_posts'), 'filtering');
    assert.equal(getSafetyGroupForTab('moderation_lists'), 'governance');
    assert.equal(getSafetyGroupForTab('reports'), 'governance');

    assert.equal(getDefaultTabForSafetyGroup('account_privacy'), 'privacy');
    assert.equal(getDefaultTabForSafetyGroup('filtering'), 'blocks');
    assert.equal(getDefaultTabForSafetyGroup('governance'), 'moderation_lists');

    assert.equal(getVisibleSafetyGroups(true).length, 3);
    assert.equal(getVisibleSafetyGroups(false).length, 2);
    assert.equal(resolveInitialSafetyTab('privacy', true), 'privacy');
    assert.equal(resolveInitialSafetyTab('privacy', false), 'blocks');
    assert.equal(resolveInitialSafetyTab('reports', false), 'reports');
  });

  it('only fetches on-demand for active lazy tabs, skips privacy/reports, and caches loaded tabs', () => {
    let states = createInitialLazySafetyListStates();

    // Opening on reports or privacy never triggers any of the 5 list endpoints
    assert.equal(shouldFetchLazySafetyList(true, 'reports', states), false);
    assert.equal(shouldFetchLazySafetyList(true, 'privacy', states), false);
    assert.equal(
      shouldFetchLazySafetyList(true, 'moderation_lists', states),
      false,
    );
    assert.equal(isLazySafetyListTab('reports'), false);
    assert.equal(isLazySafetyListTab('privacy'), false);

    // Inactive panel never fetches
    assert.equal(shouldFetchLazySafetyList(false, 'blocks', states), false);

    // First visit to blocks fetches blocks only
    assert.equal(shouldFetchLazySafetyList(true, 'blocks', states), true);
    states = setLazySafetyListState(states, 'blocks', {
      loading: true,
      loaded: false,
      error: null,
    });
    assert.equal(shouldFetchLazySafetyList(true, 'blocks', states), false);

    // Once loaded, revisiting blocks reuses cached memory data without refetching
    states = setLazySafetyListState(states, 'blocks', {
      loading: false,
      loaded: true,
      error: null,
    });
    assert.equal(shouldFetchLazySafetyList(true, 'blocks', states), false);

    // Switching to hidden_posts triggers load for hidden_posts
    assert.equal(shouldFetchLazySafetyList(true, 'hidden_posts', states), true);

    // Closing dialog resets all states so reopening refreshes
    const resetStates = createInitialLazySafetyListStates();
    assert.equal(shouldFetchLazySafetyList(true, 'blocks', resetStates), true);
  });

  it('isolates single-endpoint failure (e.g. hidden_posts) without affecting the other 4 lists', () => {
    let states = createInitialLazySafetyListStates();

    // blocks and mutes load successfully
    states = setLazySafetyListState(states, 'blocks', {
      loading: false,
      loaded: true,
      error: null,
    });
    states = setLazySafetyListState(states, 'mutes', {
      loading: false,
      loaded: true,
      error: null,
    });

    // hidden_posts fails
    states = setLazySafetyListState(states, 'hidden_posts', {
      loading: false,
      loaded: false,
      error: '加载已隐藏动态失败，请重试',
    });

    // Only hidden_posts has error; blocks, mutes, words, threads remain healthy
    assert.equal(states.hidden_posts.error, '加载已隐藏动态失败，请重试');
    assert.equal(states.blocks.error, null);
    assert.equal(states.blocks.loaded, true);
    assert.equal(states.mutes.error, null);
    assert.equal(states.mutes.loaded, true);
    assert.equal(states.words.error, null);
    assert.equal(states.threads.error, null);

    // Failed hidden_posts does not auto-loop refetch on tab switch (requires explicit retry)
    assert.equal(
      shouldFetchLazySafetyList(true, 'hidden_posts', states),
      false,
    );
    // Unloaded healthy tabs (words, threads) can still fetch normally
    assert.equal(shouldFetchLazySafetyList(true, 'words', states), true);
    assert.equal(shouldFetchLazySafetyList(true, 'threads', states), true);
  });

  it('targets only the affected loaded or active list on CSV import refresh', () => {
    let states = createInitialLazySafetyListStates();
    states = setLazySafetyListState(states, 'words', {
      loading: false,
      loaded: true,
      error: null,
    });

    // Importing muted_words refreshes words (loaded), not blocks/mutes
    assert.equal(
      getCsvImportRefreshTarget('muted_words', 'words', states),
      'words',
    );
    // Importing blocks when blocks is neither loaded nor active triggers no refresh
    assert.equal(getCsvImportRefreshTarget('blocks', 'words', states), null);
    // Importing blocks when blocks is the active tab refreshes blocks
    assert.equal(
      getCsvImportRefreshTarget('blocks', 'blocks', states),
      'blocks',
    );
    // Unrelated CSV categories do not refresh any safety list
    assert.equal(getCsvImportRefreshTarget('follows', 'blocks', states), null);
  });

  it('defaults wholeWord to true only for pure ASCII alphanumeric keywords and false for pure CJK, mixed CJK-English, or empty input', () => {
    assert.equal(getDefaultMutedWordWholeWord('cat'), true);
    assert.equal(getDefaultMutedWordWholeWord('AI'), true);
    assert.equal(getDefaultMutedWordWholeWord('gpt4'), true);
    assert.equal(getDefaultMutedWordWholeWord('c++'), true);
    assert.equal(getDefaultMutedWordWholeWord('#Rust'), true);
    assert.equal(getDefaultMutedWordWholeWord('ai绘画'), false);
    assert.equal(getDefaultMutedWordWholeWord('gpt4评测'), false);
    assert.equal(getDefaultMutedWordWholeWord('聊聊ai'), false);
    assert.equal(getDefaultMutedWordWholeWord('café'), false);
    assert.equal(getDefaultMutedWordWholeWord('剧透'), false);
    assert.equal(getDefaultMutedWordWholeWord('#热搜'), false);
    assert.equal(getDefaultMutedWordWholeWord('***'), false);
    assert.equal(getDefaultMutedWordWholeWord('   '), false);
    assert.equal(getDefaultMutedWordWholeWord(''), false);
  });

  it('returns accurate dynamic whole-word hint copy for tag, pure English, mixed CJK-English, pure Chinese, symbol, and empty inputs', () => {
    assert.ok(getMutedWordWholeWordHint('cat', 'tag').includes('话题标签'));
    assert.ok(getMutedWordWholeWordHint('', 'both').includes('英文或数字短词'));
    assert.ok(
      getMutedWordWholeWordHint('cat', 'both').includes('纯英文或数字词'),
    );
    assert.ok(
      getMutedWordWholeWordHint('gpt4', 'content').includes('纯英文或数字词'),
    );
    assert.ok(
      getMutedWordWholeWordHint('ai绘画', 'both').includes('中英混排词'),
    );
    assert.ok(
      getMutedWordWholeWordHint('ai绘画', 'both').includes(
        '仅约束英文或数字一侧边界',
      ),
    );
    assert.ok(
      getMutedWordWholeWordHint('gpt4评测', 'both').includes('中英混排词'),
    );
    assert.ok(getMutedWordWholeWordHint('剧透', 'both').includes('纯中文词'));
    assert.ok(
      getMutedWordWholeWordHint('剧透', 'both').includes('连续片段匹配'),
    );
    assert.ok(getMutedWordWholeWordHint('🔥', 'both').includes('纯符号词'));
  });

  it('renders whole-word matching checkbox and dynamic hint in SafetyListsPanel words tab', () => {
    const html = renderToStaticMarkup(
      React.createElement(SafetyListsPanel, {
        active: true,
        initialTab: 'words',
      }),
    );
    assert.ok(html.includes('data-testid="muted-word-whole-word-checkbox"'));
    assert.ok(html.includes('data-testid="muted-word-whole-word-hint"'));
    assert.ok(html.includes('仅匹配完整单词'));
  });
});
