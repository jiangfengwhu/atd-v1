import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  type EndorsedAccountItem,
  formatEndorsementQuotaFullMessage,
  isEndorsementQuotaFull,
  MAX_ENDORSED_ACCOUNTS,
} from '@shared/endorsed-accounts';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { EndorsedAccountsManager } from '@/components/EndorsedAccountsManager';
import { FeaturedTagsManager } from '@/components/FeaturedTagsManager';
import { SafetyActionMenu } from '@/components/SafetyActionMenu';
import { moveCurationItem } from '@/hooks/useProfileCurationList';
import type { FollowUserItem } from '@/lib/api';
import {
  dismissEndorsedGuide,
  ENDORSED_ACCOUNTS_UPDATED_EVENT,
  type EndorsedAccountsUpdatedEventDetail,
  emitEndorsedAccountsUpdated,
  filterEndorseCandidates,
  formatUnfollowEndorsedRemovalMessage,
  getEndorsedGuideDismissedStorageKey,
  isEndorsedGuideDismissed,
} from '@/lib/endorsedAccountsEvents';

function makeEndorsedAccount(
  id: string,
  nickname: string,
  position: number,
  overrides: Partial<EndorsedAccountItem> = {},
): EndorsedAccountItem {
  return {
    id,
    nickname,
    avatarSeed: id,
    avatarUrl: '',
    bio: `${nickname}的创作简介`,
    isOfficial: false,
    isPrivate: false,
    isFollowing: true,
    position,
    createdAt: '2026-12-26T10:00:00.000Z',
    ...overrides,
  };
}

function makeFollowUser(
  id: string,
  nickname: string,
  overrides: Partial<FollowUserItem> = {},
): FollowUserItem {
  return {
    id,
    nickname,
    avatarSeed: id,
    avatarUrl: '',
    bio: `${nickname}的个人简介`,
    isOfficial: false,
    isPrivate: false,
    isFollowing: true,
    followedAt: '2026-12-26T09:00:00.000Z',
    ...overrides,
  };
}

describe('Endorsed accounts shared helpers, events, SafetyActionMenu, and EndorsedAccountsManager UI', () => {
  it('validates shared quota helpers', () => {
    assert.equal(MAX_ENDORSED_ACCOUNTS, 10);
    assert.equal(isEndorsementQuotaFull(undefined), false);
    assert.equal(isEndorsementQuotaFull(9), false);
    assert.equal(isEndorsementQuotaFull(10), true);
    assert.equal(isEndorsementQuotaFull(12), true);
    assert.match(formatEndorsementQuotaFullMessage(), /10/);
  });

  it('dispatches ENDORSED_ACCOUNTS_UPDATED_EVENT with payload when window is defined', () => {
    const prevWindow = (globalThis as Record<string, unknown>).window;
    const dispatched: CustomEvent<EndorsedAccountsUpdatedEventDetail>[] = [];
    const mockWindow = {
      dispatchEvent(event: Event) {
        dispatched.push(
          event as CustomEvent<EndorsedAccountsUpdatedEventDetail>,
        );
        return true;
      },
    };
    (globalThis as Record<string, unknown>).window = mockWindow;
    try {
      const sample = [makeEndorsedAccount('u-1', '创作者甲', 0)];
      emitEndorsedAccountsUpdated(sample, 'owner-1');
      assert.equal(dispatched.length, 1);
      assert.equal(dispatched[0]?.type, ENDORSED_ACCOUNTS_UPDATED_EVENT);
      assert.equal(dispatched[0]?.detail.userId, 'owner-1');
      assert.deepEqual(dispatched[0]?.detail.endorsedAccounts, sample);
    } finally {
      if (prevWindow === undefined) {
        delete (globalThis as Record<string, unknown>).window;
      } else {
        (globalThis as Record<string, unknown>).window = prevWindow;
      }
    }
  });

  it('persists empty guide dismissal per user in localStorage and degrades gracefully on storage errors', () => {
    const prevWindow = (globalThis as Record<string, unknown>).window;
    const store = new Map<string, string>();
    (globalThis as Record<string, unknown>).window = {
      localStorage: {
        getItem(key: string) {
          return store.get(key) ?? null;
        },
        setItem(key: string, value: string) {
          store.set(key, value);
        },
      },
    };
    try {
      assert.equal(
        getEndorsedGuideDismissedStorageKey('u-self'),
        'atd:dismissed-endorsed-guide:u-self',
      );
      assert.equal(isEndorsedGuideDismissed('u-self'), false);
      assert.equal(isEndorsedGuideDismissed('u-other'), false);

      dismissEndorsedGuide('u-self');
      assert.equal(isEndorsedGuideDismissed('u-self'), true);
      assert.equal(isEndorsedGuideDismissed('u-other'), false);
      assert.equal(store.get('atd:dismissed-endorsed-guide:u-self'), '1');

      // Storage failure should not throw and should fall back cleanly
      (globalThis as Record<string, unknown>).window = {
        localStorage: {
          getItem() {
            throw new Error('SecurityError');
          },
          setItem() {
            throw new Error('QuotaExceededError');
          },
        },
      };
      assert.equal(isEndorsedGuideDismissed('u-self'), false);
      assert.doesNotThrow(() => dismissEndorsedGuide('u-self'));
    } finally {
      if (prevWindow === undefined) {
        delete (globalThis as Record<string, unknown>).window;
      } else {
        (globalThis as Record<string, unknown>).window = prevWindow;
      }
    }
  });

  it('filters already endorsed users and self out of follow candidates', () => {
    const candidates = [
      makeFollowUser('u-owner', '我自己'),
      makeFollowUser('u-alpha', '创作者Alpha'),
      makeFollowUser('u-beta', '创作者Beta'),
      makeFollowUser('u-gamma', '创作者Gamma'),
    ];
    const endorsed = [makeEndorsedAccount('u-alpha', '创作者Alpha', 0)];
    const filtered = filterEndorseCandidates(candidates, endorsed, 'u-owner');
    assert.deepEqual(
      filtered.map((item) => item.id),
      ['u-beta', 'u-gamma'],
    );
  });

  it('formats explicit toast message when unfollowing removes an endorsed account', () => {
    const msg = formatUnfollowEndorsedRemovalMessage('创作者Alpha');
    assert.equal(msg, '已取消关注 创作者Alpha，并已同步移出主页精选推荐');
  });

  it('renders endorse and unendorse menu items in SafetyActionMenu with proper data-testid', () => {
    const endorseHtml = renderToStaticMarkup(
      React.createElement(SafetyActionMenu, {
        defaultOpen: true,
        isEndorsed: false,
        endorseTestId: 'profile-endorse-btn',
        onEndorse: () => {},
        onUnendorse: () => {},
      }),
    );
    assert.match(endorseHtml, /data-testid="profile-endorse-btn"/);
    assert.match(endorseHtml, /推荐到我的主页/);

    const unendorseHtml = renderToStaticMarkup(
      React.createElement(SafetyActionMenu, {
        defaultOpen: true,
        isEndorsed: true,
        endorseTestId: 'profile-unendorse-btn',
        onEndorse: () => {},
        onUnendorse: () => {},
      }),
    );
    assert.match(unendorseHtml, /data-testid="profile-unendorse-btn"/);
    assert.match(unendorseHtml, /取消主页推荐/);

    const withoutEndorseHtml = renderToStaticMarkup(
      React.createElement(SafetyActionMenu, {
        defaultOpen: true,
        onReport: () => {},
      }),
    );
    assert.doesNotMatch(withoutEndorseHtml, /推荐到我的主页/);
    assert.doesNotMatch(withoutEndorseHtml, /取消主页推荐/);
  });

  it('renders EndorsedAccountsManager empty state and ordered management list with quota badge', () => {
    const emptyHtml = renderToStaticMarkup(
      React.createElement(EndorsedAccountsManager, {
        active: false,
        initialAccounts: [],
      }),
    );
    assert.match(emptyHtml, /data-testid="endorsed-accounts-manager"/);
    assert.match(emptyHtml, /data-testid="endorsed-accounts-count-badge"/);
    assert.match(emptyHtml, /0\/10/);
    assert.match(emptyHtml, /data-testid="endorsed-accounts-empty"/);
    // Gracefully hides candidate search section when userId is omitted
    assert.doesNotMatch(
      emptyHtml,
      /data-testid="endorsed-accounts-add-section"/,
    );

    const accounts = [
      makeEndorsedAccount('u-alpha', '创作者Alpha', 0, {
        isOfficial: true,
        officialBadge: '官方',
      }),
      makeEndorsedAccount('u-beta', '创作者Beta', 1),
    ];
    const listHtml = renderToStaticMarkup(
      React.createElement(EndorsedAccountsManager, {
        active: false,
        initialAccounts: accounts,
      }),
    );
    assert.match(listHtml, /2\/10/);
    assert.match(listHtml, /data-testid="endorsed-accounts-manage-list"/);
    assert.match(
      listHtml,
      /data-testid="endorsed-account-manage-item-u-alpha"/,
    );
    assert.match(listHtml, /data-testid="endorsed-account-manage-item-u-beta"/);
    assert.match(listHtml, /data-testid="endorsed-account-move-up-u-alpha"/);
    assert.match(listHtml, /data-testid="endorsed-account-move-down-u-beta"/);
    assert.match(listHtml, /data-testid="endorsed-account-remove-u-alpha"/);
    assert.match(listHtml, /创作者Alpha/);
    assert.match(listHtml, /创作者Beta/);
  });

  it('renders in-dialog candidate search section when userId is provided and filters endorsed accounts', () => {
    const accounts = [makeEndorsedAccount('u-alpha', '创作者Alpha', 0)];
    const candidates = [
      makeFollowUser('u-alpha', '创作者Alpha'),
      makeFollowUser('u-gamma', '创作者Gamma', {
        isOfficial: true,
        officialBadge: '认证',
      }),
    ];
    const html = renderToStaticMarkup(
      React.createElement(EndorsedAccountsManager, {
        active: false,
        userId: 'u-owner',
        initialAccounts: accounts,
        initialCandidates: candidates,
      }),
    );
    assert.match(html, /data-testid="endorsed-accounts-add-section"/);
    assert.match(html, /data-testid="endorsed-accounts-candidate-search"/);
    assert.match(html, /data-testid="endorsed-accounts-candidate-list"/);
    assert.doesNotMatch(
      html,
      /data-testid="endorsed-account-candidate-item-u-alpha"/,
    );
    assert.match(html, /data-testid="endorsed-account-candidate-item-u-gamma"/);
    assert.match(html, /data-testid="endorsed-account-add-u-gamma"/);
    assert.doesNotMatch(
      html,
      /data-testid="endorsed-accounts-quota-full-notice"/,
    );
  });

  it('disables candidate add button and shows quota full notice at MAX_ENDORSED_ACCOUNTS', () => {
    const fullAccounts = Array.from({ length: MAX_ENDORSED_ACCOUNTS }, (_, i) =>
      makeEndorsedAccount(`u-${i}`, `推荐账号${i}`, i),
    );
    const candidates = [makeFollowUser('u-extra', '候选创作者')];
    const html = renderToStaticMarkup(
      React.createElement(EndorsedAccountsManager, {
        active: false,
        userId: 'u-owner',
        initialAccounts: fullAccounts,
        initialCandidates: candidates,
      }),
    );
    assert.match(html, /10\/10/);
    assert.match(html, /data-testid="endorsed-accounts-quota-full-notice"/);
    assert.match(
      html,
      /data-testid="endorsed-account-add-u-extra"[^>]*disabled=""/,
    );
  });

  it('reorders items immutably and rejects out-of-bounds moves in moveCurationItem', () => {
    const original = ['a', 'b', 'c'] as const;

    const movedUp = moveCurationItem(original, 1, -1);
    assert.deepEqual(movedUp, ['b', 'a', 'c']);
    assert.deepEqual(original, ['a', 'b', 'c']);

    const movedDown = moveCurationItem(original, 1, 1);
    assert.deepEqual(movedDown, ['a', 'c', 'b']);
    assert.deepEqual(original, ['a', 'b', 'c']);

    // Boundary and invalid index checks
    assert.equal(moveCurationItem(original, 0, -1), null);
    assert.equal(moveCurationItem(original, 2, 1), null);
    assert.equal(moveCurationItem(original, -1, 1), null);
    assert.equal(moveCurationItem(original, 3, -1), null);
    assert.equal(moveCurationItem([], 0, 1), null);
    assert.equal(moveCurationItem(['only'], 0, -1), null);
    assert.equal(moveCurationItem(['only'], 0, 1), null);
  });

  it('renders FeaturedTagsManager via shared card shell with input topSlot and expected data-testids', () => {
    const emptyHtml = renderToStaticMarkup(
      React.createElement(FeaturedTagsManager, {
        active: false,
        initialTags: [],
      }),
    );
    assert.match(emptyHtml, /data-testid="featured-tags-manager"/);
    assert.match(emptyHtml, /data-testid="featured-tags-count-badge"/);
    assert.match(emptyHtml, /0\/10/);
    assert.match(emptyHtml, /data-testid="featured-tags-input"/);
    assert.match(emptyHtml, /data-testid="featured-tags-add-btn"/);
    assert.match(emptyHtml, /data-testid="featured-tags-empty"/);
    assert.ok(
      emptyHtml.indexOf('data-testid="featured-tags-input"') <
        emptyHtml.indexOf('data-testid="featured-tags-empty"'),
    );

    const listHtml = renderToStaticMarkup(
      React.createElement(FeaturedTagsManager, {
        active: false,
        initialTags: [
          {
            tag: '摄影',
            postsCount: 5,
            position: 0,
            createdAt: '2026-12-26T10:00:00.000Z',
          },
          {
            tag: 'TypeScript',
            postsCount: 2,
            position: 1,
            createdAt: '2026-12-26T10:05:00.000Z',
          },
        ],
      }),
    );
    assert.match(listHtml, /2\/10/);
    assert.match(listHtml, /data-testid="featured-tags-manage-list"/);
    assert.match(listHtml, /data-testid="featured-tag-manage-item-摄影"/);
    assert.match(listHtml, /data-testid="featured-tag-remove-TypeScript"/);
  });
});
