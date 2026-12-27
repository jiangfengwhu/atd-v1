import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createUserCandidateSearchController,
  DEFAULT_USER_CANDIDATE_SEARCH_ERROR,
  resolveUserCandidateSearchError,
  USER_CANDIDATE_SEARCH_LIMIT,
} from '@/hooks/useUserCandidateSearch';
import type { MentionCandidateItem } from '@/lib/api';
import { ApiError } from '@/lib/apiClient';

function makeCandidate(
  overrides: Partial<MentionCandidateItem> = {},
): MentionCandidateItem {
  return {
    id: 'user-1',
    nickname: '测试用户',
    avatarSeed: 'seed-1',
    avatarUrl: '',
    bio: '',
    isOfficial: false,
    ...overrides,
  };
}

test('resolveUserCandidateSearchError: preserves ApiError message and falls back for unknown errors', () => {
  assert.equal(
    resolveUserCandidateSearchError(
      new ApiError(429, '搜索过于频繁，请稍后再试'),
    ),
    '搜索过于频繁，请稍后再试',
  );
  assert.equal(
    resolveUserCandidateSearchError(new Error('network error')),
    DEFAULT_USER_CANDIDATE_SEARCH_ERROR,
  );
  assert.equal(
    resolveUserCandidateSearchError('unexpected', '搜索创作者失败'),
    '搜索创作者失败',
  );
});

test('createUserCandidateSearchController: skips empty/whitespace queries and invalidates in-flight requests', async () => {
  const pending: Array<{
    query: string;
    resolve: (val: { users: MentionCandidateItem[] }) => void;
    reject: (err: unknown) => void;
  }> = [];

  let results: MentionCandidateItem[] = [makeCandidate({ id: 'initial' })];
  let loading = true;
  let error: string | null = '旧错误';
  const calls: Array<{ query: string; limit: number }> = [];

  const controller = createUserCandidateSearchController({
    fetcher: (query, limit) => {
      calls.push({ query, limit });
      return new Promise((resolve, reject) => {
        pending.push({ query, resolve, reject });
      });
    },
    onLoadingChange: (next) => {
      loading = next;
    },
    onResultsChange: (next) => {
      results = next;
    },
    onErrorChange: (next) => {
      error = next;
    },
  });

  // Empty and whitespace queries skip fetcher and reset state
  await controller.run('');
  await controller.run('   ');
  assert.equal(calls.length, 0);
  assert.deepEqual(results, []);
  assert.equal(loading, false);
  assert.equal(error, null);

  // Start an in-flight request, then clear with empty query -> in-flight response must be ignored
  const req = controller.run('  alice  ');
  assert.equal(loading, true);
  assert.deepEqual(calls, [
    { query: 'alice', limit: USER_CANDIDATE_SEARCH_LIMIT },
  ]);

  await controller.run('   ');
  assert.equal(loading, false);
  assert.deepEqual(results, []);

  pending[0].resolve({ users: [makeCandidate({ id: 'u-alice' })] });
  await req;
  assert.deepEqual(results, []);
  assert.equal(loading, false);
  assert.equal(error, null);
});

test('createUserCandidateSearchController: drops stale out-of-order responses, honors invalidate(), and resolves ApiError', async () => {
  const pending: Array<{
    query: string;
    resolve: (val: { users: MentionCandidateItem[] }) => void;
    reject: (err: unknown) => void;
  }> = [];

  let results: MentionCandidateItem[] = [];
  let loading = false;
  let error: string | null = null;
  const calls: Array<{ query: string; limit: number }> = [];

  const controller = createUserCandidateSearchController({
    limit: 6,
    defaultErrorMessage: '搜索创作者失败',
    fetcher: (query, limit) => {
      calls.push({ query, limit });
      return new Promise((resolve, reject) => {
        pending.push({ query, resolve, reject });
      });
    },
    onLoadingChange: (next) => {
      loading = next;
    },
    onResultsChange: (next) => {
      results = next;
    },
    onErrorChange: (next) => {
      error = next;
    },
  });

  // Start request #1 ("a") and request #2 ("ab") before #1 settles
  const req1 = controller.run('a');
  const req2 = controller.run('ab');
  assert.equal(loading, true);
  assert.deepEqual(calls, [
    { query: 'a', limit: 6 },
    { query: 'ab', limit: 6 },
  ]);

  // Request #2 resolves first
  const userAb = makeCandidate({
    id: 'u-ab',
    nickname: 'AB',
    isOfficial: true,
  });
  pending[1].resolve({ users: [userAb] });
  await req2;
  assert.equal(loading, false);
  assert.equal(error, null);
  assert.deepEqual(results, [userAb]);

  // Stale request #1 resolves later -> must be ignored
  pending[0].resolve({ users: [makeCandidate({ id: 'u-a', nickname: 'A' })] });
  await req1;
  assert.equal(loading, false);
  assert.deepEqual(results, [userAb]);

  // Request #3 rejects after invalidate() -> error must be ignored
  const req3 = controller.run('err');
  assert.equal(loading, true);
  controller.invalidate();
  pending[2].reject(new ApiError(500, '服务端异常'));
  await req3;
  assert.equal(error, null);
  assert.deepEqual(results, [userAb]);

  // Request #4 rejects with ApiError -> clears results and surfaces ApiError message
  const req4 = controller.run('fail');
  pending[3].reject(new ApiError(403, '暂无权限搜索'));
  await req4;
  assert.equal(loading, false);
  assert.equal(error, '暂无权限搜索');
  assert.deepEqual(results, []);

  // Request #5 rejects with unknown error -> uses defaultErrorMessage
  const req5 = controller.run('boom');
  pending[4].reject(new Error('offline'));
  await req5;
  assert.equal(loading, false);
  assert.equal(error, '搜索创作者失败');
  assert.deepEqual(results, []);
});
