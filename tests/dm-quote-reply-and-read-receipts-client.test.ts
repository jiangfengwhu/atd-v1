import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DmMessageList } from '../client/src/components/DmMessageList';
import { MessageComposer } from '../client/src/components/MessageComposer';
import type { DirectMessageItem } from '../client/src/lib/apiTypes';
import {
  buildPendingDmReplySummary,
  canReplyToDmMessage,
  degradeDmReplyTargetsForMessage,
  formatDmReplySnippet,
} from '../client/src/lib/dm-state';
import { truncateDmReplyPreview } from '../shared/dm';

function makeMessage(
  overrides: Partial<DirectMessageItem> = {},
): DirectMessageItem {
  return {
    id: 'msg-1',
    senderId: 'user-a',
    receiverId: 'user-b',
    content: '你好，周末去爬山吗？',
    images: [],
    sharedPost: null,
    replyToMessageId: null,
    replyTo: null,
    recalledAt: null,
    reactions: [],
    isRead: true,
    createdAt: '2026-06-01T10:00:00.000Z',
    ...overrides,
  };
}

describe('DM quote reply and reciprocal read receipts (client helpers & UI)', () => {
  it('truncates long quote previews and normalizes whitespace', () => {
    const raw = `第一行\n\n   第二行   ${'字'.repeat(150)}`;
    const truncated = truncateDmReplyPreview(raw, 20);
    assert.equal(Array.from(truncated).length, 21); // 20 chars + ellipsis
    assert.ok(truncated.endsWith('…'));
    assert.ok(!truncated.includes('\n'));
  });

  it('builds pending reply summaries and formats text/image/shared/degraded snippets', () => {
    const summary = buildPendingDmReplySummary({
      message: makeMessage({
        id: 'orig-1',
        senderId: 'user-b',
        content: '我们周六早上八点集合',
      }),
      currentUserId: 'user-a',
      currentUserNickname: 'Alice',
      peerNickname: 'Bob',
    });
    assert.equal(summary.senderNickname, 'Bob');
    assert.equal(summary.status, 'available');
    assert.equal(formatDmReplySnippet(summary), '我们周六早上八点集合');

    assert.equal(
      formatDmReplySnippet({
        id: 'img-1',
        senderId: 'user-b',
        senderNickname: 'Bob',
        contentPreview: '',
        imagesCount: 2,
        hasSharedPost: false,
        status: 'available',
      }),
      '[图片 ×2]',
    );

    assert.equal(
      formatDmReplySnippet({
        id: 'post-1',
        senderId: 'user-b',
        senderNickname: 'Bob',
        contentPreview: '',
        imagesCount: 0,
        hasSharedPost: true,
        status: 'available',
      }),
      '[分享动态]',
    );

    assert.equal(
      formatDmReplySnippet({
        id: 'rec-1',
        senderId: null,
        senderNickname: null,
        contentPreview: '泄露文本',
        imagesCount: 1,
        hasSharedPost: false,
        status: 'recalled',
      }),
      '该消息已撤回',
    );

    assert.equal(
      formatDmReplySnippet({
        id: 'del-1',
        senderId: null,
        senderNickname: null,
        contentPreview: '泄露文本',
        imagesCount: 0,
        hasSharedPost: true,
        status: 'unavailable',
      }),
      '该消息不可用',
    );
  });

  it('degrades loaded replyTo references when original message is recalled or deleted', () => {
    const messages: DirectMessageItem[] = [
      makeMessage({ id: 'orig-1', content: '原话内容' }),
      makeMessage({
        id: 'reply-1',
        content: '同意',
        replyToMessageId: 'orig-1',
        replyTo: {
          id: 'orig-1',
          senderId: 'user-a',
          senderNickname: 'Alice',
          contentPreview: '原话内容',
          imagesCount: 0,
          hasSharedPost: false,
          status: 'available',
        },
      }),
    ];

    const recalled = degradeDmReplyTargetsForMessage(
      messages,
      'orig-1',
      'recalled',
    );
    assert.equal(recalled.changed, true);
    assert.equal(recalled.messages[1].replyTo?.status, 'recalled');
    assert.equal(recalled.messages[1].replyTo?.contentPreview, '');
    assert.equal(recalled.messages[1].replyTo?.senderId, null);

    // Idempotent second pass
    const secondPass = degradeDmReplyTargetsForMessage(
      recalled.messages,
      'orig-1',
      'recalled',
    );
    assert.equal(secondPass.changed, false);

    const unavailable = degradeDmReplyTargetsForMessage(
      messages,
      'orig-1',
      'unavailable',
    );
    assert.equal(unavailable.changed, true);
    assert.equal(unavailable.messages[1].replyTo?.status, 'unavailable');
  });

  it('disallows replying to recalled, blocked, or unaccepted request messages', () => {
    assert.equal(
      canReplyToDmMessage({
        recalledAt: null,
        canMessagePeer: true,
        isBlockedByMe: false,
        hasBlockedMe: false,
        requestStatus: 'accepted',
      }),
      true,
    );
    assert.equal(
      canReplyToDmMessage({
        recalledAt: '2026-06-01T10:01:00.000Z',
        canMessagePeer: true,
        isBlockedByMe: false,
        hasBlockedMe: false,
        requestStatus: 'accepted',
      }),
      false,
    );
    assert.equal(
      canReplyToDmMessage({
        recalledAt: null,
        canMessagePeer: true,
        isBlockedByMe: false,
        hasBlockedMe: false,
        requestStatus: 'request',
      }),
      false,
    );
  });

  it('DmMessageList renders quote cards, reply button (hidden on recalled), and respects readReceiptsEnabled', () => {
    const baseProps = {
      currentUserId: 'user-a',
      hasActivePeer: true,
      canMessagePeer: true,
      isBlockedByMe: false,
      hasBlockedMe: false,
      activeRequestStatus: 'accepted' as const,
      recallClockNowMs: Date.parse('2026-06-01T10:00:30.000Z'),
      openReactionPickerMsgId: null,
      busyActionMsgId: null,
      highlightedMessageId: null,
      activeHighlightTerms: [],
      reactionPickerRef: { current: null },
      onOpenPost: () => {},
      onOpenLightbox: () => {},
      onReplyMessage: () => {},
      onJumpToReplyTarget: () => {},
      onToggleReaction: () => {},
      onToggleReactionPicker: () => {},
      onRecallMessage: () => {},
      onRequestDeleteMessage: () => {},
      onReportMessage: () => {},
    };

    const messages: DirectMessageItem[] = [
      makeMessage({
        id: 'm-normal',
        senderId: 'user-a',
        isRead: true,
        content: '这是引用回复',
        replyToMessageId: 'm-orig',
        replyTo: {
          id: 'm-orig',
          senderId: 'user-b',
          senderNickname: 'Bob',
          contentPreview: '原消息摘要',
          imagesCount: 0,
          hasSharedPost: false,
          status: 'available',
        },
      }),
      makeMessage({
        id: 'm-degraded',
        senderId: 'user-b',
        receiverId: 'user-a',
        content: '引用已撤回消息',
        replyToMessageId: 'm-gone',
        replyTo: {
          id: 'm-gone',
          senderId: null,
          senderNickname: null,
          contentPreview: '',
          imagesCount: 0,
          hasSharedPost: false,
          status: 'recalled',
        },
      }),
      makeMessage({
        id: 'm-recalled',
        senderId: 'user-a',
        content: '',
        recalledAt: '2026-06-01T10:00:20.000Z',
      }),
    ];

    const htmlReceiptsOn = renderToStaticMarkup(
      React.createElement(DmMessageList, {
        ...baseProps,
        messages,
        readReceiptsEnabled: true,
      }),
    );
    assert.ok(htmlReceiptsOn.includes('dm-read-status-m-normal'));
    assert.ok(htmlReceiptsOn.includes('已读'));
    assert.ok(htmlReceiptsOn.includes('dm-reply-trigger-m-normal'));
    assert.ok(!htmlReceiptsOn.includes('dm-reply-trigger-m-recalled'));
    assert.ok(htmlReceiptsOn.includes('dm-reply-quote-m-normal'));
    assert.ok(htmlReceiptsOn.includes('原消息摘要'));
    assert.ok(htmlReceiptsOn.includes('dm-reply-quote-m-degraded'));
    assert.ok(htmlReceiptsOn.includes('该消息已撤回'));
    assert.ok(htmlReceiptsOn.includes('aria-disabled="true"'));

    const htmlReceiptsOff = renderToStaticMarkup(
      React.createElement(DmMessageList, {
        ...baseProps,
        messages,
        readReceiptsEnabled: false,
      }),
    );
    assert.ok(!htmlReceiptsOff.includes('dm-read-status-m-normal'));
  });

  it('MessageComposer renders pending quote preview bar with cancel button', () => {
    const html = renderToStaticMarkup(
      React.createElement(MessageComposer, {
        activePeerId: 'user-b',
        currentUserId: 'user-a',
        isThreadReady: true,
        isComposerDisabled: false,
        sending: false,
        placeholder: '输入消息...',
        replyTarget: {
          id: 'orig-1',
          senderId: 'user-b',
          senderNickname: 'Bob',
          contentPreview: '待引用的历史消息',
          imagesCount: 0,
          hasSharedPost: false,
          status: 'available',
        },
        onCancelReply: () => {},
        draftsByPeerRef: { current: {} },
        pendingImagesByPeerRef: { current: {} },
        onSubmitMessage: async () => true,
        onError: () => {},
      }),
    );
    assert.ok(html.includes('dm-reply-preview-bar'));
    assert.ok(html.includes('回复 Bob'));
    assert.ok(html.includes('待引用的历史消息'));
    assert.ok(html.includes('dm-reply-preview-cancel'));
  });
});
