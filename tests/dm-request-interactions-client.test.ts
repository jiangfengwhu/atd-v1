import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  canReactToDmMessage,
  getDmMuteFeedbackToast,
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
});
