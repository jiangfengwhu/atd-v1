import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DmMessageList } from '../client/src/components/DmMessageList';
import { DmPrivacyCard } from '../client/src/components/DmPrivacyCard';
import { MessageComposer } from '../client/src/components/MessageComposer';
import type {
  DirectMessageItem,
  UserProfile,
} from '../client/src/lib/apiTypes';
import {
  buildPendingDmReplySummary,
  canReplyToDmMessage,
  degradeDmReplyTargetsForMessage,
  formatDmReplySnippet,
  shouldShowReciprocalReadReceiptsDisabledNotice,
} from '../client/src/lib/dm-state';
import {
  DM_READ_RECEIPTS_DESCRIPTION,
  executeDmReadReceiptsToggle,
} from '../client/src/lib/dmPrivacy';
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

  it('rolls back both dmReadReceipts and threadReadReceiptsEnabled when updateDmPrivacy fails', async () => {
    let dmReadReceipts = true;
    let threadReadReceiptsEnabled = true;
    const errors: unknown[] = [];
    let finallyCalled = false;

    const ok = await executeDmReadReceiptsToggle({
      currentDmReadReceipts: dmReadReceipts,
      currentThreadReadReceiptsEnabled: threadReadReceiptsEnabled,
      setDmReadReceipts: (v) => {
        dmReadReceipts = v;
      },
      setThreadReadReceiptsEnabled: (v) => {
        threadReadReceiptsEnabled = v;
      },
      updatePrivacy: async (nextValue) => {
        assert.equal(nextValue, false);
        // Optimistic updates should have already applied before the request settles
        assert.equal(dmReadReceipts, false);
        assert.equal(threadReadReceiptsEnabled, false);
        throw new Error('network error');
      },
      onError: (err) => {
        errors.push(err);
      },
      onFinally: () => {
        finallyCalled = true;
      },
    });

    assert.equal(ok, false);
    assert.equal(dmReadReceipts, true);
    assert.equal(threadReadReceiptsEnabled, true);
    assert.equal(errors.length, 1);
    assert.equal(finallyCalled, true);

    // Preserves previous threadReadReceiptsEnabled=false (e.g. peer disabled) on rollback
    let dmReadReceiptsPeerOff = true;
    let threadReadReceiptsPeerOff = false;
    const okPeerOff = await executeDmReadReceiptsToggle({
      currentDmReadReceipts: dmReadReceiptsPeerOff,
      currentThreadReadReceiptsEnabled: threadReadReceiptsPeerOff,
      setDmReadReceipts: (v) => {
        dmReadReceiptsPeerOff = v;
      },
      setThreadReadReceiptsEnabled: (v) => {
        threadReadReceiptsPeerOff = v;
      },
      updatePrivacy: async () => {
        throw new Error('timeout');
      },
    });
    assert.equal(okPeerOff, false);
    assert.equal(dmReadReceiptsPeerOff, true);
    assert.equal(threadReadReceiptsPeerOff, false);
  });

  it('includes global historical and future scope in read receipts privacy description', () => {
    assert.ok(
      DM_READ_RECEIPTS_DESCRIPTION.includes('立即作用于全部历史与未来会话'),
    );
    const user: UserProfile = {
      id: 'user-a',
      nickname: 'Alice',
      bio: '',
      avatarSeed: 'seed-a',
      createdAt: '2026-06-01T00:00:00.000Z',
    };
    const cardHtml = renderToStaticMarkup(
      React.createElement(DmPrivacyCard, { active: false, user }),
    );
    assert.ok(cardHtml.includes('立即作用于全部历史与未来会话'));
  });

  it('renders reciprocal read receipts disabled notice once only when self enabled, thread disabled, and own active message exists', () => {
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

    const twoOwnMessages: DirectMessageItem[] = [
      makeMessage({ id: 'm-own-1', senderId: 'user-a', content: '第一条' }),
      makeMessage({ id: 'm-own-2', senderId: 'user-a', content: '第二条' }),
    ];

    // Self enabled + thread disabled + own non-recalled messages -> rendered once
    assert.equal(
      shouldShowReciprocalReadReceiptsDisabledNotice({
        selfReadReceiptsEnabled: true,
        threadReadReceiptsEnabled: false,
        messages: twoOwnMessages,
        currentUserId: 'user-a',
      }),
      true,
    );
    const htmlWithNotice = renderToStaticMarkup(
      React.createElement(DmMessageList, {
        ...baseProps,
        messages: twoOwnMessages,
        selfReadReceiptsEnabled: true,
        readReceiptsEnabled: false,
      }),
    );
    const matches = htmlWithNotice.match(
      /dm-read-receipts-peer-disabled-notice/g,
    );
    assert.equal(matches?.length, 1);
    assert.ok(
      htmlWithNotice.includes('对方已关闭已读回执，双方均不显示已读状态'),
    );

    // Self disabled -> do not show notice
    const htmlSelfDisabled = renderToStaticMarkup(
      React.createElement(DmMessageList, {
        ...baseProps,
        messages: twoOwnMessages,
        selfReadReceiptsEnabled: false,
        readReceiptsEnabled: false,
      }),
    );
    assert.ok(
      !htmlSelfDisabled.includes('dm-read-receipts-peer-disabled-notice'),
    );

    // Thread enabled -> do not show notice
    const htmlThreadEnabled = renderToStaticMarkup(
      React.createElement(DmMessageList, {
        ...baseProps,
        messages: twoOwnMessages,
        selfReadReceiptsEnabled: true,
        readReceiptsEnabled: true,
      }),
    );
    assert.ok(
      !htmlThreadEnabled.includes('dm-read-receipts-peer-disabled-notice'),
    );

    // Only peer messages or recalled own messages -> do not show notice
    assert.equal(
      shouldShowReciprocalReadReceiptsDisabledNotice({
        selfReadReceiptsEnabled: true,
        threadReadReceiptsEnabled: false,
        messages: [
          makeMessage({
            id: 'm-peer',
            senderId: 'user-b',
            receiverId: 'user-a',
          }),
          makeMessage({
            id: 'm-own-rec',
            senderId: 'user-a',
            recalledAt: '2026-06-01T10:01:00.000Z',
          }),
        ],
        currentUserId: 'user-a',
      }),
      false,
    );
  });

  it('DmMessageList keeps reply/react/more as direct buttons and groups recall/delete/report inside More menu with danger styling', () => {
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
        id: 'm-own',
        senderId: 'user-a',
        receiverId: 'user-b',
        content: '己方消息',
      }),
      makeMessage({
        id: 'm-peer',
        senderId: 'user-b',
        receiverId: 'user-a',
        content: '对方消息',
      }),
    ];

    // Default closed state: secondary actions are hidden behind More trigger
    const htmlClosed = renderToStaticMarkup(
      React.createElement(DmMessageList, {
        ...baseProps,
        messages,
      }),
    );
    assert.ok(htmlClosed.includes('dm-reply-trigger-m-own'));
    assert.ok(htmlClosed.includes('dm-react-trigger-m-own'));
    assert.ok(htmlClosed.includes('dm-more-trigger-m-own'));
    assert.ok(htmlClosed.includes('min-h-[32px]'));
    assert.ok(!htmlClosed.includes('dm-recall-msg-m-own'));
    assert.ok(!htmlClosed.includes('dm-delete-msg-m-own'));
    assert.ok(!htmlClosed.includes('dm-report-msg-m-peer'));

    // Open More menu on own message: right-aligned menu with recall & danger delete
    const htmlOwnOpen = renderToStaticMarkup(
      React.createElement(DmMessageList, {
        ...baseProps,
        messages,
        defaultOpenMoreMenuMsgId: 'm-own',
      }),
    );
    assert.ok(htmlOwnOpen.includes('data-testid="dm-more-menu-m-own"'));
    assert.ok(htmlOwnOpen.includes('role="menu"'));
    assert.ok(htmlOwnOpen.includes('data-align="right"'));
    assert.ok(htmlOwnOpen.includes('data-testid="dm-recall-msg-m-own"'));
    assert.ok(htmlOwnOpen.includes('data-testid="dm-delete-msg-m-own"'));
    assert.ok(!htmlOwnOpen.includes('data-testid="dm-report-msg-m-own"'));
    assert.ok(htmlOwnOpen.includes('text-danger-fg'));

    // Open More menu on peer message: left-aligned menu with danger delete & report, no recall
    const htmlPeerOpen = renderToStaticMarkup(
      React.createElement(DmMessageList, {
        ...baseProps,
        messages,
        defaultOpenMoreMenuMsgId: 'm-peer',
      }),
    );
    assert.ok(htmlPeerOpen.includes('data-testid="dm-more-menu-m-peer"'));
    assert.ok(htmlPeerOpen.includes('data-align="left"'));
    assert.ok(!htmlPeerOpen.includes('data-testid="dm-recall-msg-m-peer"'));
    assert.ok(htmlPeerOpen.includes('data-testid="dm-delete-msg-m-peer"'));
    assert.ok(htmlPeerOpen.includes('data-testid="dm-report-msg-m-peer"'));
  });
});
