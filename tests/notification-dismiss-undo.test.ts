import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { UnreadByType } from '../client/src/lib/apiTypes';
import {
  applyUnreadDelta,
  computeDismissUnreadDelta,
  DISMISS_UNDO_DELAY_MS,
  formatDismissUndoBannerMessage,
  getClearNotificationsCopy,
  getNotificationGroupedCount,
  insertNotificationAtIndex,
  shouldUseGroupDismiss,
} from '../client/src/lib/notificationDismissUndo';
import type { NotificationItemLike } from '../client/src/lib/notificationGrouping';

const EMPTY_UNREAD: UnreadByType = {
  comment: 0,
  like: 0,
  follow: 0,
  follow_request: 0,
  mention: 0,
  repost: 0,
  quote: 0,
  new_post: 0,
  poll: 0,
  post_edit: 0,
  report_resolved: 0,
  security_new_device_login: 0,
};

function makeNotification(
  overrides: Partial<NotificationItemLike> & { id: string },
): NotificationItemLike {
  const {
    id,
    groupKey,
    type,
    isRead,
    contentPreview,
    createdAt,
    actor,
    post,
    ...rest
  } = overrides;
  return {
    id,
    groupKey: groupKey ?? `single:${id}`,
    type: type ?? 'comment',
    isRead: isRead ?? false,
    contentPreview: contentPreview ?? '测试通知',
    createdAt: createdAt ?? '2026-12-29T00:00:00.000Z',
    actor: actor ?? {
      id: 'actor-1',
      nickname: '测试用户',
      avatarSeed: 'seed-1',
      avatarUrl: '',
    },
    post: post === undefined ? { id: 'post-1' } : post,
    ...rest,
  };
}

describe('notificationDismissUndo helpers', () => {
  it('generates distinct copy for unreadOnly=true vs unreadOnly=false across all and category scopes', () => {
    const allUnread = getClearNotificationsCopy({
      filter: 'all',
      tabLabel: '全部',
      unreadOnly: true,
    });
    assert.equal(allUnread.buttonLabel, '清空未读通知');
    assert.equal(allUnread.dialogTitle, '确认清空未读通知？');
    assert.match(allUnread.dialogDescription, /已读历史通知将完整保留/);
    assert.equal(allUnread.confirmLabel, '确认清空未读');
    assert.match(allUnread.successToast, /已读历史已保留/);

    const likeUnread = getClearNotificationsCopy({
      filter: 'like',
      tabLabel: '点赞',
      unreadOnly: true,
    });
    assert.equal(likeUnread.buttonLabel, '清空未读通知');
    assert.equal(likeUnread.dialogTitle, '确认清空「点赞」未读通知？');
    assert.match(likeUnread.dialogDescription, /「点赞」/);
    assert.match(
      likeUnread.dialogDescription,
      /已读历史通知与其他分类将完整保留/,
    );

    const allFull = getClearNotificationsCopy({
      filter: 'all',
      tabLabel: '全部',
      unreadOnly: false,
    });
    assert.equal(allFull.buttonLabel, '清空通知');
    assert.equal(allFull.dialogTitle, '确认清空全部通知？');
    assert.match(allFull.dialogDescription, /含已读历史在内的全部通知/);
    assert.match(allFull.dialogDescription, /清空后无法恢复/);
    assert.equal(allFull.confirmLabel, '确认清空');

    const likeFull = getClearNotificationsCopy({
      filter: 'like',
      tabLabel: '点赞',
      unreadOnly: false,
    });
    assert.equal(likeFull.dialogTitle, '确认清空全部「点赞」通知？');
    assert.match(
      likeFull.dialogDescription,
      /含已读历史在内的全部「点赞」通知/,
    );
  });

  it('computes unread delta accurately for read, single unread, and grouped notifications', () => {
    const unreadByType: UnreadByType = {
      ...EMPTY_UNREAD,
      comment: 2,
      like: 2,
    };

    const readItem = makeNotification({ id: 'n-read', isRead: true });
    assert.equal(computeDismissUnreadDelta(readItem, unreadByType), 0);

    const singleUnread = makeNotification({
      id: 'n-single',
      type: 'comment',
      isRead: false,
    });
    assert.equal(computeDismissUnreadDelta(singleUnread, unreadByType), 1);

    // Grouped card with 5 likes total, but only 2 are unread on server -> clamp to 2
    const groupedUnread = makeNotification({
      id: 'n-group',
      groupKey: 'like:post-1',
      type: 'like',
      isRead: false,
      actorCount: 5,
      notificationCount: 5,
    });
    assert.equal(shouldUseGroupDismiss(groupedUnread), true);
    assert.equal(getNotificationGroupedCount(groupedUnread), 5);
    assert.equal(computeDismissUnreadDelta(groupedUnread, unreadByType), 2);
  });

  it('applies unread delta with zero floor and restores cleanly on undo', () => {
    const startByType: UnreadByType = { ...EMPTY_UNREAD, like: 3, comment: 1 };
    const afterHide = applyUnreadDelta(4, startByType, 'like', -2);
    assert.equal(afterHide.unreadCount, 2);
    assert.equal(afterHide.unreadByType.like, 1);
    assert.equal(afterHide.unreadByType.comment, 1);

    const afterUndo = applyUnreadDelta(
      afterHide.unreadCount,
      afterHide.unreadByType,
      'like',
      2,
    );
    assert.equal(afterUndo.unreadCount, 4);
    assert.equal(afterUndo.unreadByType.like, 3);

    const clamped = applyUnreadDelta(
      1,
      { ...EMPTY_UNREAD, like: 1 },
      'like',
      -5,
    );
    assert.equal(clamped.unreadCount, 0);
    assert.equal(clamped.unreadByType.like, 0);
  });

  it('restores undone notification at original index, clamps bounds, and deduplicates by groupKey', () => {
    const n1 = makeNotification({ id: 'n1' });
    const n2 = makeNotification({
      id: 'n2',
      groupKey: 'like:post-1',
      type: 'like',
      actorCount: 3,
      notificationCount: 3,
    });
    const n3 = makeNotification({ id: 'n3' });

    const restoredMid = insertNotificationAtIndex([n1, n3], n2, 1);
    assert.equal(restoredMid.inserted, true);
    assert.deepEqual(
      restoredMid.items.map((item) => item.id),
      ['n1', 'n2', 'n3'],
    );

    const clampedHigh = insertNotificationAtIndex([n1], n3, 10);
    assert.equal(clampedHigh.inserted, true);
    assert.deepEqual(
      clampedHigh.items.map((item) => item.id),
      ['n1', 'n3'],
    );

    const deduped = insertNotificationAtIndex([n1, n2, n3], n2, 0);
    assert.equal(deduped.inserted, false);
    assert.equal(deduped.items.length, 3);
  });

  it('formats 5-second countdown undo banner text for single and grouped cards', () => {
    assert.equal(DISMISS_UNDO_DELAY_MS, 5000);
    assert.equal(
      formatDismissUndoBannerMessage({
        isGrouped: false,
        groupedCount: 1,
        remainingSeconds: 5,
      }),
      '已移除该通知（5 秒后永久删除）',
    );
    assert.equal(
      formatDismissUndoBannerMessage({
        isGrouped: true,
        groupedCount: 4,
        remainingSeconds: 3,
      }),
      '已移除这组 4 条通知（3 秒后永久删除）',
    );
    assert.equal(
      formatDismissUndoBannerMessage({
        isGrouped: false,
        groupedCount: 1,
        remainingSeconds: 0,
      }),
      '已移除该通知（1 秒后永久删除）',
    );
  });
});
