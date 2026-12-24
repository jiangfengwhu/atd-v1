import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getQuotePolicyOption, QUOTE_POLICY_OPTIONS } from '@/lib/quotePolicy';
import { getReplyPolicyOption, REPLY_POLICY_OPTIONS } from '@/lib/replyPolicy';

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
});
