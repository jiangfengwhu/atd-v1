import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { PublicUserProfile } from '../client/src/lib/api';
import {
  DEFAULT_DM_BLOCKED_REASON,
  executeUnblockAndRefreshProfile,
  executeUnblockAndRefreshThread,
  getProfileDmActionState,
  isScrollNearBottom,
  NEAR_BOTTOM_THRESHOLD_PX,
  resolveIncomingMessagesScrollState,
  shouldInsertSyntheticConversation,
} from '../client/src/lib/dm-state';

function makeProfile(
  overrides: Partial<PublicUserProfile> = {},
): PublicUserProfile {
  return {
    id: 'user-peer',
    nickname: 'PeerUser',
    avatarSeed: 'seed',
    avatarUrl: '',
    bio: '',
    createdAt: '2026-01-01T00:00:00.000Z',
    postsCount: 0,
    followingCount: 0,
    followersCount: 0,
    likesCount: 0,
    commentsCount: 0,
    repliesCount: 0,
    isFollowing: false,
    isBlockedByMe: false,
    hasBlockedMe: false,
    canMessage: true,
    dmBlockedReason: null,
    isSelf: false,
    ...overrides,
  };
}

describe('DM permission state machine & smart scroll helpers', () => {
  describe('unblock permission refresh', () => {
    it('refreshes thread permissions and conversations after unblocking the active peer', async () => {
      const events: string[] = [];
      let state = {
        isBlockedByMe: true,
        canMessagePeer: false,
        dmBlockedReason: '你已拉黑对方' as string | null,
      };

      await executeUnblockAndRefreshThread({
        peerId: 'peer-1',
        unblockUser: async (peerId) => {
          events.push(`unblock:${peerId}`);
          // Ensure state is not prematurely mutated before loadThread finishes
          assert.equal(state.isBlockedByMe, true);
          assert.equal(state.canMessagePeer, false);
        },
        isStillViewingPeer: (peerId) => peerId === 'peer-1',
        loadThread: async (peerId, silent) => {
          events.push(`loadThread:${peerId}:${silent}`);
          state = {
            isBlockedByMe: false,
            canMessagePeer: true,
            dmBlockedReason: null,
          };
        },
        loadConversations: async (silent) => {
          events.push(`loadConversations:${silent}`);
        },
      });

      assert.equal(events[0], 'unblock:peer-1');
      assert.ok(events.includes('loadThread:peer-1:true'));
      assert.ok(events.includes('loadConversations:true'));
      assert.equal(state.isBlockedByMe, false);
      assert.equal(state.canMessagePeer, true);
      assert.equal(state.dmBlockedReason, null);
    });

    it('preserves server privacy restriction reason after unblock when peer forbids DMs', async () => {
      let state = {
        isBlockedByMe: true,
        canMessagePeer: false,
        dmBlockedReason: '你已拉黑对方' as string | null,
      };

      await executeUnblockAndRefreshThread({
        peerId: 'peer-restricted',
        unblockUser: async () => {},
        isStillViewingPeer: () => true,
        loadThread: async () => {
          state = {
            isBlockedByMe: false,
            canMessagePeer: false,
            dmBlockedReason: '对方已关闭私信接收',
          };
        },
        loadConversations: async () => {},
      });

      assert.equal(state.isBlockedByMe, false);
      assert.equal(state.canMessagePeer, false);
      assert.equal(state.dmBlockedReason, '对方已关闭私信接收');
    });

    it('skips loadThread when user switched away from the peer during unblock', async () => {
      let activePeerId = 'peer-1';
      let loadThreadCalled = false;
      let loadConversationsCalled = false;

      await executeUnblockAndRefreshThread({
        peerId: 'peer-1',
        unblockUser: async () => {
          // Simulate user switching conversations while unblock request is in flight
          activePeerId = 'peer-2';
        },
        isStillViewingPeer: (peerId) => activePeerId === peerId,
        loadThread: async () => {
          loadThreadCalled = true;
        },
        loadConversations: async () => {
          loadConversationsCalled = true;
        },
      });

      assert.equal(loadThreadCalled, false);
      assert.equal(loadConversationsCalled, true);
    });

    it('refetches profile details after unblocking on ProfileView and ignores stale user switches', async () => {
      let currentViewedUserId = 'peer-1';
      const updatedProfiles: PublicUserProfile[] = [];

      await executeUnblockAndRefreshProfile({
        userId: 'peer-1',
        unblockUser: async () => {},
        fetchUserProfile: async (id) => ({
          user: makeProfile({
            id,
            isBlockedByMe: false,
            canMessage: false,
            dmBlockedReason: '对方仅接收所关注用户的私信',
          }),
        }),
        isStillViewingUser: (id) => currentViewedUserId === id,
        onProfileRefreshed: (user) => {
          updatedProfiles.push(user);
        },
      });

      assert.equal(updatedProfiles.length, 1);
      const updatedProfile = updatedProfiles[0];
      assert.equal(updatedProfile.isBlockedByMe, false);
      assert.equal(updatedProfile.canMessage, false);
      assert.equal(
        updatedProfile.dmBlockedReason,
        '对方仅接收所关注用户的私信',
      );

      // Simulate switching to another profile while refetch is in flight
      let staleUpdateApplied = false;
      await executeUnblockAndRefreshProfile({
        userId: 'peer-1',
        unblockUser: async () => {},
        fetchUserProfile: async (id) => {
          currentViewedUserId = 'peer-other';
          return { user: makeProfile({ id, isBlockedByMe: false }) };
        },
        isStillViewingUser: (id) => currentViewedUserId === id,
        onProfileRefreshed: () => {
          staleUpdateApplied = true;
        },
      });

      assert.equal(staleUpdateApplied, false);
    });
  });

  describe('profile DM pre-check & synthetic conversation filtering', () => {
    it('disables profile DM button and shows server reason when canMessage is false', () => {
      const state = getProfileDmActionState(
        makeProfile({
          canMessage: false,
          dmBlockedReason: '对方仅接收所关注用户的私信',
        }),
      );

      assert.equal(state.disabled, true);
      assert.equal(state.showPolicyReason, true);
      assert.equal(state.policyReasonText, '对方仅接收所关注用户的私信');
    });

    it('falls back to default reason when canMessage is false and dmBlockedReason is empty', () => {
      const state = getProfileDmActionState(
        makeProfile({
          canMessage: false,
          dmBlockedReason: null,
        }),
      );

      assert.equal(state.disabled, true);
      assert.equal(state.showPolicyReason, true);
      assert.equal(state.policyReasonText, DEFAULT_DM_BLOCKED_REASON);
    });

    it('does not show policy reason banner when blocked by me or peer', () => {
      const blockedByMe = getProfileDmActionState(
        makeProfile({
          isBlockedByMe: true,
          canMessage: false,
          dmBlockedReason: '对方已关闭私信接收',
        }),
      );
      assert.equal(blockedByMe.disabled, true);
      assert.equal(blockedByMe.showPolicyReason, false);

      const hasBlockedMe = getProfileDmActionState(
        makeProfile({
          hasBlockedMe: true,
          canMessage: false,
          dmBlockedReason: '对方已关闭私信接收',
        }),
      );
      assert.equal(hasBlockedMe.disabled, true);
      assert.equal(hasBlockedMe.showPolicyReason, false);
    });

    it('enables profile DM button when canMessage is true and not blocked', () => {
      const state = getProfileDmActionState(
        makeProfile({
          canMessage: true,
          dmBlockedReason: null,
        }),
      );

      assert.equal(state.disabled, false);
      assert.equal(state.showPolicyReason, false);
    });

    it('does not insert synthetic sidebar placeholder when no history and !canMessagePeer', () => {
      assert.equal(
        shouldInsertSyntheticConversation({
          hasActivePeer: true,
          existsInConversations: false,
          messagesCount: 0,
          canMessagePeer: false,
        }),
        false,
      );

      // Still inserts synthetic draft when user can message peer
      assert.equal(
        shouldInsertSyntheticConversation({
          hasActivePeer: true,
          existsInConversations: false,
          messagesCount: 0,
          canMessagePeer: true,
        }),
        true,
      );

      // Still keeps conversation when there is message history even if peer later disabled DMs
      assert.equal(
        shouldInsertSyntheticConversation({
          hasActivePeer: true,
          existsInConversations: false,
          messagesCount: 3,
          canMessagePeer: false,
        }),
        true,
      );
    });
  });

  describe('smart scroll and unread new-message pill', () => {
    it('detects near-bottom using the 120px threshold', () => {
      assert.equal(NEAR_BOTTOM_THRESHOLD_PX, 120);
      assert.equal(isScrollNearBottom(null), true);
      assert.equal(
        isScrollNearBottom({
          scrollHeight: 1000,
          scrollTop: 500,
          clientHeight: 400,
        }),
        true, // distance = 100 < 120
      );
      assert.equal(
        isScrollNearBottom({
          scrollHeight: 1000,
          scrollTop: 480,
          clientHeight: 400,
        }),
        false, // distance = 120 (not < 120)
      );
      assert.equal(
        isScrollNearBottom({
          scrollHeight: 1000,
          scrollTop: 200,
          clientHeight: 400,
        }),
        false, // distance = 400
      );
    });

    it('keeps scroll position and increments pending count on incoming dm:new while scrolled up', () => {
      const scrolledUpMetrics = {
        scrollHeight: 1200,
        scrollTop: 200,
        clientHeight: 400,
      };

      const first = resolveIncomingMessagesScrollState({
        hasOwnNewMessage: false,
        incomingCount: 1,
        metrics: scrolledUpMetrics,
        currentPendingCount: 0,
      });
      assert.equal(first.scrollAction, 'none');
      assert.equal(first.pendingNewMessagesCount, 1);

      const second = resolveIncomingMessagesScrollState({
        hasOwnNewMessage: false,
        incomingCount: 1,
        metrics: scrolledUpMetrics,
        currentPendingCount: first.pendingNewMessagesCount,
      });
      assert.equal(second.scrollAction, 'none');
      assert.equal(second.pendingNewMessagesCount, 2);
    });

    it('smoothly scrolls to bottom and resets pending count for own message or when near bottom', () => {
      const scrolledUpMetrics = {
        scrollHeight: 1200,
        scrollTop: 200,
        clientHeight: 400,
      };
      const nearBottomMetrics = {
        scrollHeight: 1200,
        scrollTop: 750,
        clientHeight: 400,
      };

      // Own message sent while scrolled up -> scroll to bottom & clear pending
      const ownMsg = resolveIncomingMessagesScrollState({
        hasOwnNewMessage: true,
        incomingCount: 0,
        metrics: scrolledUpMetrics,
        currentPendingCount: 3,
      });
      assert.equal(ownMsg.scrollAction, 'bottom-smooth');
      assert.equal(ownMsg.pendingNewMessagesCount, 0);

      // Incoming message while near bottom -> scroll to bottom & clear pending
      const nearBottomIncoming = resolveIncomingMessagesScrollState({
        hasOwnNewMessage: false,
        incomingCount: 1,
        metrics: nearBottomMetrics,
        currentPendingCount: 1,
      });
      assert.equal(nearBottomIncoming.scrollAction, 'bottom-smooth');
      assert.equal(nearBottomIncoming.pendingNewMessagesCount, 0);
    });
  });
});
