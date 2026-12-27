import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createDmRecipientRequestController,
  DEFAULT_DM_RECIPIENT_LOAD_ERROR,
  DM_RECIPIENT_SEARCH_DEBOUNCE_MS,
  getDmRecipientSearchDelay,
  getRelationshipTag,
  resolveDmRecipientLoadError,
} from '@/hooks/useDmRecipientSearch';
import type { ShareRecipientItem } from '@/lib/api';
import { ApiError } from '@/lib/apiClient';

function makeRecipient(
  overrides: Partial<ShareRecipientItem> = {},
): ShareRecipientItem {
  return {
    id: 'user-1',
    nickname: '测试用户',
    avatarSeed: 'seed-1',
    avatarUrl: '',
    bio: '',
    isOfficial: false,
    isFollowing: false,
    isFollower: false,
    isMutualFollow: false,
    hasConversation: false,
    canMessage: true,
    dmBlockedReason: null,
    ...overrides,
  };
}

test('getRelationshipTag: follows precedence 最近私信 > 互相关注 > 已关注 > 关注了我 > null', () => {
  assert.equal(
    getRelationshipTag(
      makeRecipient({
        hasConversation: true,
        isMutualFollow: true,
        isFollowing: true,
        isFollower: true,
      }),
    ),
    '最近私信',
  );
  assert.equal(
    getRelationshipTag(
      makeRecipient({
        hasConversation: false,
        isMutualFollow: true,
        isFollowing: true,
        isFollower: true,
      }),
    ),
    '互相关注',
  );
  assert.equal(
    getRelationshipTag(
      makeRecipient({
        isFollowing: true,
        isFollower: true,
      }),
    ),
    '已关注',
  );
  assert.equal(
    getRelationshipTag(
      makeRecipient({
        isFollower: true,
      }),
    ),
    '关注了我',
  );
  assert.equal(getRelationshipTag(makeRecipient()), null);
});

test('getDmRecipientSearchDelay: uses 0ms for empty/whitespace and 160ms for non-empty query', () => {
  assert.equal(getDmRecipientSearchDelay(''), 0);
  assert.equal(getDmRecipientSearchDelay('   '), 0);
  assert.equal(
    getDmRecipientSearchDelay('alice'),
    DM_RECIPIENT_SEARCH_DEBOUNCE_MS,
  );
  assert.equal(getDmRecipientSearchDelay('  bob  ', 200), 200);
});

test('resolveDmRecipientLoadError: preserves ApiError message and falls back for unknown errors', () => {
  assert.equal(
    resolveDmRecipientLoadError(new ApiError(429, '请求过于频繁')),
    '请求过于频繁',
  );
  assert.equal(
    resolveDmRecipientLoadError(new Error('network error')),
    DEFAULT_DM_RECIPIENT_LOAD_ERROR,
  );
  assert.equal(
    resolveDmRecipientLoadError('unexpected', '自定义兜底错误'),
    '自定义兜底错误',
  );
});

test('createDmRecipientRequestController: ignores stale out-of-order responses and invalidation', async () => {
  const pending: Array<{
    query: string;
    resolve: (val: { recipients: ShareRecipientItem[] }) => void;
    reject: (err: unknown) => void;
  }> = [];

  let recipients: ShareRecipientItem[] = [];
  let loading = false;
  let loadError: string | null = null;
  const receivedCalls: Array<{ query: string; limit: number }> = [];

  const controller = createDmRecipientRequestController({
    fetcher: (query, limit) => {
      receivedCalls.push({ query, limit });
      return new Promise((resolve, reject) => {
        pending.push({ query, resolve, reject });
      });
    },
    onLoadingChange: (next) => {
      loading = next;
    },
    onRecipientsChange: (next) => {
      recipients = next;
    },
    onErrorChange: (next) => {
      loadError = next;
    },
  });

  // Start request #1 ("a") and request #2 ("ab") before #1 settles
  const req1 = controller.run('a');
  const req2 = controller.run('ab');
  assert.equal(loading, true);
  assert.deepEqual(receivedCalls, [
    { query: 'a', limit: 15 },
    { query: 'ab', limit: 15 },
  ]);

  // Request #2 resolves first
  const userAb = makeRecipient({ id: 'u-ab', nickname: 'AB' });
  pending[1].resolve({ recipients: [userAb] });
  await req2;
  assert.equal(loading, false);
  assert.equal(loadError, null);
  assert.deepEqual(recipients, [userAb]);

  // Stale request #1 resolves later -> must be ignored
  const userA = makeRecipient({ id: 'u-a', nickname: 'A' });
  pending[0].resolve({ recipients: [userA] });
  await req1;
  assert.equal(loading, false);
  assert.deepEqual(recipients, [userAb]);

  // Request #3 fails after invalidate() -> error must be ignored
  const req3 = controller.run('err');
  assert.equal(loading, true);
  controller.invalidate();
  pending[2].reject(new ApiError(500, '服务端异常'));
  await req3;
  assert.equal(loadError, null);
  assert.deepEqual(recipients, [userAb]);

  // Request #4 fails without invalidation -> sets ApiError message
  const req4 = controller.run('fail');
  pending[3].reject(new ApiError(403, '暂无权限'));
  await req4;
  assert.equal(loading, false);
  assert.equal(loadError, '暂无权限');
});
