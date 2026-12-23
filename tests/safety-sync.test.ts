import assert from 'node:assert/strict';
import test from 'node:test';
import {
  emitSafetySync,
  filterPostsExcludingSafetyUser,
  type SafetyFilterablePost,
  type SafetySyncEvent,
  shouldHidePostForSafetyUser,
  subscribeSafetySync,
} from '../client/src/lib/safetySync';

test('safetySync: dispatches events with monotonic seq and cleans up listeners', () => {
  const receivedA: SafetySyncEvent[] = [];
  const receivedB: SafetySyncEvent[] = [];

  const unsubA = subscribeSafetySync((event) => {
    receivedA.push(event);
  });
  const unsubB = subscribeSafetySync((event) => {
    receivedB.push(event);
  });

  try {
    const first = emitSafetySync({
      userId: 'user-1',
      action: 'block',
      nickname: 'Alice',
    });
    const second = emitSafetySync({
      userId: 'user-1',
      action: 'unblock',
      nickname: 'Alice',
    });

    assert.equal(receivedA.length, 2);
    assert.equal(receivedB.length, 2);
    assert.equal(first.action, 'block');
    assert.equal(second.action, 'unblock');
    assert.ok(second.seq > first.seq);
    assert.deepEqual(receivedA[0], first);
    assert.deepEqual(receivedA[1], second);

    unsubA();

    const third = emitSafetySync({
      userId: 'user-2',
      action: 'mute',
      nickname: 'Bob',
      muteNotifications: true,
      expiresAt: null,
    });

    assert.equal(receivedA.length, 2);
    assert.equal(receivedB.length, 3);
    assert.deepEqual(receivedB[2], third);
    assert.ok(third.seq > second.seq);
  } finally {
    unsubA();
    unsubB();
  }
});

test('safetySync: handles unsubscribe during dispatch safely', () => {
  const seen: string[] = [];
  let unsubSelf: (() => void) | null = null;

  unsubSelf = subscribeSafetySync((event) => {
    seen.push(`first:${event.action}`);
    unsubSelf?.();
  });
  const unsubOther = subscribeSafetySync((event) => {
    seen.push(`second:${event.action}`);
  });

  try {
    emitSafetySync({ userId: 'u-1', action: 'mute' });
    emitSafetySync({ userId: 'u-1', action: 'unmute' });
    assert.deepEqual(seen, ['first:mute', 'second:mute', 'second:unmute']);
  } finally {
    unsubSelf?.();
    unsubOther();
  }
});

test('filterPostsExcludingSafetyUser: filters both authored posts and repost cards', () => {
  interface MockPost extends SafetyFilterablePost {
    id: string;
  }

  const posts: MockPost[] = [
    { id: 'authored-by-target', author: { id: 'target-user' } },
    {
      id: 'reposted-by-target',
      author: { id: 'other-author' },
      repostedBy: { userId: 'target-user' },
    },
    {
      id: 'unrelated-post',
      author: { id: 'other-author' },
      repostedBy: null,
    },
    {
      id: 'reposted-by-someone-else',
      author: { id: 'third-author' },
      repostedBy: { userId: 'fourth-user' },
    },
  ];

  assert.equal(shouldHidePostForSafetyUser(posts[0], 'target-user'), true);
  assert.equal(shouldHidePostForSafetyUser(posts[1], 'target-user'), true);
  assert.equal(shouldHidePostForSafetyUser(posts[2], 'target-user'), false);
  assert.equal(shouldHidePostForSafetyUser(posts[3], 'target-user'), false);

  const filtered = filterPostsExcludingSafetyUser(posts, 'target-user');
  assert.deepEqual(
    filtered.map((p) => p.id),
    ['unrelated-post', 'reposted-by-someone-else'],
  );
});
