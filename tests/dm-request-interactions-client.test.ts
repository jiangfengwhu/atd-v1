import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  canReactToDmMessage,
  getDmMuteFeedbackToast,
  removeConversationByPeerId,
} from '../client/src/lib/dm-state';

describe('DM request reaction guard & mute feedback helpers', () => {
  it('allows reactions only when requestStatus is accepted and message/peer checks pass', () => {
    assert.equal(
      canReactToDmMessage({
        recalledAt: null,
        canMessagePeer: true,
        isBlockedByMe: false,
        hasBlockedMe: false,
        requestStatus: 'accepted',
      }),
      true,
    );

    assert.equal(
      canReactToDmMessage({
        recalledAt: null,
        canMessagePeer: true,
        isBlockedByMe: false,
        hasBlockedMe: false,
        requestStatus: 'request',
      }),
      false,
    );

    assert.equal(
      canReactToDmMessage({
        recalledAt: null,
        canMessagePeer: true,
        isBlockedByMe: false,
        hasBlockedMe: false,
        requestStatus: 'declined',
      }),
      false,
    );

    assert.equal(
      canReactToDmMessage({
        recalledAt: '2026-12-26T00:00:00.000Z',
        canMessagePeer: true,
        isBlockedByMe: false,
        hasBlockedMe: false,
        requestStatus: 'accepted',
      }),
      false,
    );

    assert.equal(
      canReactToDmMessage({
        recalledAt: null,
        canMessagePeer: false,
        isBlockedByMe: false,
        hasBlockedMe: false,
        requestStatus: 'accepted',
      }),
      false,
    );

    assert.equal(
      canReactToDmMessage({
        recalledAt: null,
        canMessagePeer: true,
        isBlockedByMe: true,
        hasBlockedMe: false,
        requestStatus: 'accepted',
      }),
      false,
    );

    assert.equal(
      canReactToDmMessage({
        recalledAt: null,
        canMessagePeer: true,
        isBlockedByMe: false,
        hasBlockedMe: true,
        requestStatus: 'accepted',
      }),
      false,
    );
  });

  it('returns clear mute/unmute toast copy explaining unread badge and push notification impact', () => {
    const mutedFeedback = getDmMuteFeedbackToast(true);
    assert.equal(mutedFeedback.variant, 'info');
    assert.match(mutedFeedback.message, /免打扰/);
    assert.match(mutedFeedback.message, /未读红点/);
    assert.match(mutedFeedback.message, /推送提醒/);

    const unmutedFeedback = getDmMuteFeedbackToast(false);
    assert.equal(unmutedFeedback.variant, 'success');
    assert.match(unmutedFeedback.message, /取消.*免打扰/);
    assert.match(unmutedFeedback.message, /未读红点/);
    assert.match(unmutedFeedback.message, /推送提醒/);
  });

  it('enforces MessagesView UI contracts: no duplicate header mute button, confirm dialog + undo toast on decline, and reaction guard', () => {
    const source = readFileSync(
      path.resolve(process.cwd(), 'client/src/components/MessagesView.tsx'),
      'utf8',
    );
    assert.equal(source.includes('dm-header-mute-button'), false);
    assert.equal(source.includes('dm-header-muted-indicator'), true);
    assert.equal(source.includes('dm-safety-menu-mute'), true);
    assert.equal(source.includes('dm-decline-request-confirm-dialog'), true);
    assert.equal(source.includes('restoreConversationRequest'), true);
    assert.equal(source.includes('canReactToDmMessage'), true);
    assert.equal(source.includes('getDmMuteFeedbackToast'), true);
  });

  it('removes a left conversation from the local list without mutating unaffected entries', () => {
    const convA = {
      peer: {
        id: 'peer-a',
        nickname: 'Alice',
        avatarSeed: 'a',
        avatarUrl: '',
        bio: '',
      },
      lastMessage: {
        id: 'm1',
        senderId: 'peer-a',
        content: 'hello',
        createdAt: '2026-12-27T00:00:00.000Z',
      },
      unreadCount: 2,
      requestStatus: 'accepted' as const,
      muted: false,
    };
    const convB = {
      ...convA,
      peer: {
        ...convA.peer,
        id: 'peer-b',
        nickname: 'Bob',
      },
      unreadCount: 0,
    };
    const list = [convA, convB];

    const afterRemoveA = removeConversationByPeerId(list, 'peer-a');
    assert.equal(afterRemoveA.length, 1);
    assert.equal(afterRemoveA[0].peer.id, 'peer-b');
    assert.equal(list.length, 2);

    const afterMissing = removeConversationByPeerId(list, 'peer-missing');
    assert.equal(afterMissing, list);
  });

  it('enforces leave conversation UI contracts across SafetyActionMenu, DmConversationList, DmSidebarPane, and MessagesView', () => {
    const safetyMenuSource = readFileSync(
      path.resolve(process.cwd(), 'client/src/components/SafetyActionMenu.tsx'),
      'utf8',
    );
    assert.equal(
      safetyMenuSource.includes("deleteTestId = 'post-card-delete-action'"),
      true,
    );
    assert.equal(safetyMenuSource.includes("deleteLabel = '删除'"), true);
    assert.equal(safetyMenuSource.includes('data-testid={deleteTestId}'), true);
    assert.equal(safetyMenuSource.includes('<span>{deleteLabel}</span>'), true);

    const listSource = readFileSync(
      path.resolve(
        process.cwd(),
        'client/src/components/DmConversationList.tsx',
      ),
      'utf8',
    );
    assert.equal(listSource.includes('onLeaveConversation'), true);
    assert.equal(listSource.includes('dm-conversation-leave-'), true);
    assert.equal(listSource.includes('e.stopPropagation()'), true);

    const sidebarSource = readFileSync(
      path.resolve(process.cwd(), 'client/src/components/DmSidebarPane.tsx'),
      'utf8',
    );
    assert.equal(sidebarSource.includes('onLeaveConversation'), true);
    assert.equal(sidebarSource.includes('removeConversationByPeerId'), true);

    const messagesViewSource = readFileSync(
      path.resolve(process.cwd(), 'client/src/components/MessagesView.tsx'),
      'utf8',
    );
    assert.equal(messagesViewSource.includes('leaveConversation'), true);
    assert.equal(messagesViewSource.includes('deleteLabel="删除会话"'), true);
    assert.equal(
      messagesViewSource.includes('deleteTestId="dm-safety-menu-leave"'),
      true,
    );
    assert.equal(
      messagesViewSource.includes(
        'testId="dm-leave-conversation-confirm-dialog"',
      ),
      true,
    );
    assert.equal(messagesViewSource.includes('if (event.left)'), true);
  });
});
