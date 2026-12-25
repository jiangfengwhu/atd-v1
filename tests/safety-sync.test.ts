import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildModerationListHref,
  parseRouteLocation,
} from '../client/src/lib/routes';
import {
  applyThreadMuteStateToPosts,
  emitSafetySync,
  filterPostsExcludingRepostsByUser,
  filterPostsExcludingSafetyUser,
  isBulkSafetyImportAction,
  isFollowRepostPreferenceAction,
  isModerationListSafetyAction,
  isMutedWordSafetyAction,
  isThreadMuteSafetyAction,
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

test('safetySync: dispatches muted word add/update/delete events and identifies them via isMutedWordSafetyAction', () => {
  const received: SafetySyncEvent[] = [];
  const unsub = subscribeSafetySync((event) => {
    received.push(event);
  });

  try {
    assert.equal(isMutedWordSafetyAction('block'), false);
    assert.equal(isMutedWordSafetyAction('unblock'), false);
    assert.equal(isMutedWordSafetyAction('mute'), false);
    assert.equal(isMutedWordSafetyAction('unmute'), false);
    assert.equal(isMutedWordSafetyAction('muted_word_add'), true);
    assert.equal(isMutedWordSafetyAction('muted_word_update'), true);
    assert.equal(isMutedWordSafetyAction('muted_word_delete'), true);

    const added = emitSafetySync({
      userId: '',
      action: 'muted_word_add',
      ruleId: 'rule-1',
      keyword: 'spoiler',
      muteNotifications: true,
      expiresAt: null,
    });
    const updated = emitSafetySync({
      userId: '',
      action: 'muted_word_update',
      ruleId: 'rule-1',
      keyword: 'spoiler',
      muteNotifications: false,
      expiresAt: '2099-01-01T00:00:00.000Z',
    });
    const deleted = emitSafetySync({
      userId: '',
      action: 'muted_word_delete',
      ruleId: 'rule-1',
      keyword: 'spoiler',
    });

    assert.equal(received.length, 3);
    assert.deepEqual(
      received.map((e) => e.action),
      ['muted_word_add', 'muted_word_update', 'muted_word_delete'],
    );
    assert.equal(added.keyword, 'spoiler');
    assert.equal(updated.muteNotifications, false);
    assert.equal(deleted.ruleId, 'rule-1');
    assert.ok(updated.seq > added.seq && deleted.seq > updated.seq);
  } finally {
    unsub();
  }
});

test('safetySync: handles thread_mute / thread_unmute events and applies thread mute state to posts', () => {
  assert.equal(isThreadMuteSafetyAction('thread_mute'), true);
  assert.equal(isThreadMuteSafetyAction('thread_unmute'), true);
  assert.equal(isThreadMuteSafetyAction('mute'), false);
  assert.equal(isThreadMuteSafetyAction('muted_word_add'), false);

  const posts = [
    { id: 'root-1', threadRootId: 'root-1', isThreadMuted: false },
    { id: 'child-1', threadRootId: 'root-1', isThreadMuted: false },
    { id: 'single-2', threadRootId: null, isThreadMuted: false },
  ];

  const muted = applyThreadMuteStateToPosts(posts, 'root-1', true);
  assert.equal(muted[0].isThreadMuted, true);
  assert.equal(muted[1].isThreadMuted, true);
  assert.equal(muted[2].isThreadMuted, false);

  // No-op returns same reference
  assert.equal(applyThreadMuteStateToPosts(muted, 'root-1', true), muted);

  const unmuted = applyThreadMuteStateToPosts(muted, 'root-1', false);
  assert.equal(unmuted[0].isThreadMuted, false);
  assert.equal(unmuted[1].isThreadMuted, false);
});

test('safetySync: dispatches moderation_list events and routes parse /moderation-lists/:id', () => {
  assert.equal(isModerationListSafetyAction('moderation_list_subscribe'), true);
  assert.equal(isModerationListSafetyAction('moderation_list_update'), true);
  assert.equal(
    isModerationListSafetyAction('moderation_list_unsubscribe'),
    true,
  );
  assert.equal(isModerationListSafetyAction('block'), false);

  const received: SafetySyncEvent[] = [];
  const unsub = subscribeSafetySync((e) => received.push(e));
  try {
    emitSafetySync({
      userId: '',
      action: 'moderation_list_subscribe',
      moderationListId: 'ml-1',
      actionMode: 'mute',
    });
    emitSafetySync({
      userId: '',
      action: 'moderation_list_update',
      moderationListId: 'ml-1',
      actionMode: 'block',
    });
    emitSafetySync({
      userId: '',
      action: 'moderation_list_unsubscribe',
      moderationListId: 'ml-1',
    });
    assert.deepEqual(
      received.map((e) => e.action),
      [
        'moderation_list_subscribe',
        'moderation_list_update',
        'moderation_list_unsubscribe',
      ],
    );
    assert.equal(received[1].actionMode, 'block');
  } finally {
    unsub();
  }

  const parsed = parseRouteLocation('/moderation-lists/list-abc-123');
  assert.equal(parsed.view, 'moderation_list');
  assert.equal(parsed.moderationListId, 'list-abc-123');
  assert.equal(
    buildModerationListHref('list-abc-123'),
    '/moderation-lists/list-abc-123',
  );
});

test('safetySync: dispatches follow repost preference events and filters only target user reposts', () => {
  assert.equal(isFollowRepostPreferenceAction('follow_hide_reposts'), true);
  assert.equal(isFollowRepostPreferenceAction('follow_show_reposts'), true);
  assert.equal(isFollowRepostPreferenceAction('mute'), false);
  assert.equal(isFollowRepostPreferenceAction('block'), false);

  const received: SafetySyncEvent[] = [];
  const unsub = subscribeSafetySync((e) => received.push(e));
  try {
    emitSafetySync({
      userId: 'author-1',
      action: 'follow_hide_reposts',
      nickname: 'Author 1',
    });
    emitSafetySync({
      userId: 'author-1',
      action: 'follow_show_reposts',
      nickname: 'Author 1',
    });
    assert.deepEqual(
      received.map((e) => e.action),
      ['follow_hide_reposts', 'follow_show_reposts'],
    );
    assert.equal(received[0].userId, 'author-1');
  } finally {
    unsub();
  }

  const posts: Array<SafetyFilterablePost & { id: string }> = [
    { id: 'authored-by-target', author: { id: 'author-1' }, repostedBy: null },
    {
      id: 'reposted-by-target',
      author: { id: 'outsider-1' },
      repostedBy: { userId: 'author-1' },
    },
    {
      id: 'reposted-by-other',
      author: { id: 'outsider-2' },
      repostedBy: { userId: 'author-2' },
    },
  ];

  const filtered = filterPostsExcludingRepostsByUser(posts, 'author-1');
  assert.deepEqual(
    filtered.map((p) => p.id),
    ['authored-by-target', 'reposted-by-other'],
  );
});

test('safetySync: dispatches safety_bulk_import events with category and identifies them via isBulkSafetyImportAction', () => {
  assert.equal(isBulkSafetyImportAction('safety_bulk_import'), true);
  assert.equal(isBulkSafetyImportAction('block'), false);
  assert.equal(isBulkSafetyImportAction('muted_word_update'), false);

  const received: SafetySyncEvent[] = [];
  const unsub = subscribeSafetySync((e) => received.push(e));
  try {
    const blocksEvent = emitSafetySync({
      userId: 'me-1',
      action: 'safety_bulk_import',
      category: 'blocks',
    });
    const mutesEvent = emitSafetySync({
      userId: 'me-1',
      action: 'safety_bulk_import',
      category: 'mutes',
    });
    const wordsEvent = emitSafetySync({
      userId: 'me-1',
      action: 'safety_bulk_import',
      category: 'muted_words',
    });

    assert.equal(received.length, 3);
    assert.deepEqual(
      received.map((e) => ({ action: e.action, category: e.category })),
      [
        { action: 'safety_bulk_import', category: 'blocks' },
        { action: 'safety_bulk_import', category: 'mutes' },
        { action: 'safety_bulk_import', category: 'muted_words' },
      ],
    );
    assert.ok(mutesEvent.seq > blocksEvent.seq);
    assert.ok(wordsEvent.seq > mutesEvent.seq);
  } finally {
    unsub();
  }
});
