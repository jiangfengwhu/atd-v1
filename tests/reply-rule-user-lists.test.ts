import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DEFAULT_REPLY_RULE_USER_LISTS_ERROR_MESSAGE,
  mapReplyRuleUserLists,
  resolveReplyRuleUserListsError,
} from '@/hooks/useReplyRuleUserLists';
import { ApiError } from '@/lib/apiClient';

describe('useReplyRuleUserLists pure helpers', () => {
  it('maps user list items into ReplyRuleUserListOption entries', () => {
    const mapped = mapReplyRuleUserLists([
      {
        id: 'list_1',
        name: '核心好友',
        visibility: 'private',
        membersCount: 12,
      },
      {
        id: 'list_2',
        name: '技术同行',
        visibility: 'public',
        membersCount: 0,
      },
    ]);

    assert.deepEqual(mapped, [
      {
        id: 'list_1',
        name: '核心好友',
        visibility: 'private',
        membersCount: 12,
      },
      {
        id: 'list_2',
        name: '技术同行',
        visibility: 'public',
        membersCount: 0,
      },
    ]);
  });

  it('falls back to an empty array when lists is empty, null, or undefined', () => {
    assert.deepEqual(mapReplyRuleUserLists([]), []);
    assert.deepEqual(mapReplyRuleUserLists(null), []);
    assert.deepEqual(mapReplyRuleUserLists(undefined), []);
  });

  it('returns ApiError message directly and falls back for generic or unknown errors', () => {
    assert.equal(
      resolveReplyRuleUserListsError(new ApiError(500, '服务端列表查询失败')),
      '服务端列表查询失败',
    );
    assert.equal(
      resolveReplyRuleUserListsError(new Error('network error')),
      DEFAULT_REPLY_RULE_USER_LISTS_ERROR_MESSAGE,
    );
    assert.equal(
      resolveReplyRuleUserListsError('unexpected'),
      '加载用户列表失败',
    );
    assert.equal(
      resolveReplyRuleUserListsError(new Error('timeout'), '自定义兜底文案'),
      '自定义兜底文案',
    );
  });
});
