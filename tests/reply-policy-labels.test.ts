import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getQuotePolicyOption, QUOTE_POLICY_OPTIONS } from '@/lib/quotePolicy';
import {
  areReplyRulesEqual,
  deriveReplyPolicyFromRules,
  getReplyPolicyOption,
  getReplyPolicySelectValue,
  getReplyRulesSummary,
  isReplyPolicyRestricted,
  MAX_REPLY_LIST_RULES,
  normalizeClientReplyRules,
  REPLY_POLICY_OPTIONS,
} from '@/lib/replyPolicy';

describe('client replyPolicy and quotePolicy label semantics', () => {
  it('replyPolicy following badgeLabel reflects authorFollowsViewer direction', () => {
    const followingOpt = getReplyPolicyOption('following');
    assert.equal(followingOpt.value, 'following');
    assert.equal(followingOpt.label, '仅我关注的人');
    assert.equal(followingOpt.badgeLabel, '仅作者关注的人可评论');
    assert.equal(followingOpt.disabledReason, '作者仅允许所关注的用户评论');
  });

  it('replyPolicy following badgeLabel is distinct from quotePolicy followers badgeLabel', () => {
    const replyFollowing = getReplyPolicyOption('following');
    const quoteFollowers = getQuotePolicyOption('followers');

    assert.equal(quoteFollowers.badgeLabel, '仅关注者可引用');
    assert.notEqual(
      replyFollowing.badgeLabel.replace('可评论', ''),
      quoteFollowers.badgeLabel.replace('可引用', ''),
    );
  });

  it('falls back to default option when policy is null or undefined', () => {
    assert.equal(
      getReplyPolicyOption(null).value,
      REPLY_POLICY_OPTIONS[0].value,
    );
    assert.equal(
      getReplyPolicyOption(undefined).value,
      REPLY_POLICY_OPTIONS[0].value,
    );
    assert.equal(
      getQuotePolicyOption(null).value,
      QUOTE_POLICY_OPTIONS[0].value,
    );
    assert.equal(
      getQuotePolicyOption(undefined).value,
      QUOTE_POLICY_OPTIONS[0].value,
    );
  });

  it('computes summary labels for single and composable replyRules', () => {
    const everyone = getReplyRulesSummary({
      replyPolicy: 'everyone',
      replyRules: null,
    });
    assert.equal(everyone.isRestricted, false);
    assert.equal(everyone.mode, 'everyone');

    const closed = getReplyRulesSummary({
      replyPolicy: 'none',
      replyRules: [],
    });
    assert.equal(closed.isRestricted, true);
    assert.equal(closed.mode, 'none');

    const followersOnly = getReplyRulesSummary({
      replyPolicy: 'following',
      replyRules: [{ type: 'followers' }],
    });
    assert.equal(followersOnly.isRestricted, true);
    assert.equal(followersOnly.mode, 'custom');
    assert.equal(followersOnly.badgeLabel, '仅作者粉丝可评论');

    const combo = getReplyRulesSummary({
      replyPolicy: 'following',
      replyRules: [{ type: 'followers' }, { type: 'mentioned' }],
    });
    assert.equal(combo.isRestricted, true);
    assert.equal(combo.mode, 'custom');
    assert.match(combo.badgeLabel, /粉丝/);
    assert.match(combo.badgeLabel, /被提及者/);
    assert.ok(combo.disabledReason);
  });

  it('hides private list names from non-authors while showing them to the author', () => {
    const rules = [
      {
        type: 'list' as const,
        listId: 'list_secret_1',
        listName: '核心私密小圈子',
        listPrivate: true,
      },
    ];

    const authorSummary = getReplyRulesSummary({
      replyPolicy: 'following',
      replyRules: rules,
      isAuthor: true,
    });
    assert.match(authorSummary.badgeLabel, /核心私密小圈子/);

    const nonAuthorSummary = getReplyRulesSummary({
      replyPolicy: 'following',
      replyRules: rules,
      isAuthor: false,
    });
    assert.doesNotMatch(nonAuthorSummary.badgeLabel, /核心私密小圈子/);
    assert.match(nonAuthorSummary.badgeLabel, /指定列表成员/);
    assert.doesNotMatch(
      nonAuthorSummary.disabledReason ?? '',
      /核心私密小圈子/,
    );
  });

  it('normalizes, deduplicates, caps list rules at MAX_REPLY_LIST_RULES, and derives legacy policy', () => {
    const tooManyLists = Array.from(
      { length: MAX_REPLY_LIST_RULES + 3 },
      (_, idx) => ({ type: 'list' as const, listId: `list_${idx}` }),
    );
    const normalized = normalizeClientReplyRules([
      { type: 'followers' },
      { type: 'followers' },
      ...tooManyLists,
    ]);
    assert.ok(Array.isArray(normalized));
    const listCount = normalized.filter((r) => r.type === 'list').length;
    assert.equal(listCount, MAX_REPLY_LIST_RULES);
    assert.equal(normalized.filter((r) => r.type === 'followers').length, 1);

    assert.equal(deriveReplyPolicyFromRules(null), 'everyone');
    assert.equal(deriveReplyPolicyFromRules([]), 'none');
    assert.equal(
      deriveReplyPolicyFromRules([{ type: 'following' }]),
      'following',
    );
    assert.equal(
      deriveReplyPolicyFromRules([{ type: 'mentioned' }]),
      'mentioned',
    );
    assert.equal(
      deriveReplyPolicyFromRules([{ type: 'followers' }]),
      'following',
    );

    assert.equal(getReplyPolicySelectValue('everyone', null), 'everyone');
    assert.equal(getReplyPolicySelectValue('none', []), 'none');
    assert.equal(
      getReplyPolicySelectValue('following', [{ type: 'following' }]),
      'following',
    );
    assert.equal(
      getReplyPolicySelectValue('following', [
        { type: 'followers' },
        { type: 'mentioned' },
      ]),
      'custom',
    );

    assert.equal(
      areReplyRulesEqual(
        [{ type: 'followers' }, { type: 'mentioned' }],
        [{ type: 'mentioned' }, { type: 'followers' }],
      ),
      true,
    );
    assert.equal(isReplyPolicyRestricted('everyone', null), false);
    assert.equal(
      isReplyPolicyRestricted('everyone', [{ type: 'followers' }]),
      true,
    );
  });
});
