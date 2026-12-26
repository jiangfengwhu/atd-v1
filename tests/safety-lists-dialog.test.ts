import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SafetyListsPanel } from '@/components/SafetyListsDialog';
import type {
  BlockedUserItem,
  MutedUserItem,
  MutedWordItem,
} from '@/lib/apiTypes';
import { updateMutedWord } from '@/lib/safetyApi';
import {
  getSafetyRemovalConfirmCopy,
  resolveMutedWordEditState,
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
  it('renders tabs cleanly without throwing', () => {
    const html = renderToStaticMarkup(
      React.createElement(SafetyListsPanel, {
        active: false,
        initialTab: 'words',
      }),
    );
    assert.ok(html.includes('data-testid="safety-tab-blocks"'));
    assert.ok(html.includes('data-testid="safety-tab-mutes"'));
    assert.ok(html.includes('data-testid="safety-tab-words"'));
    assert.ok(html.includes('data-testid="safety-tab-threads"'));
  });
});
