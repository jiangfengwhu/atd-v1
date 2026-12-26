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
import { SafetyActionMenu } from '@/components/SafetyActionMenu';
import {
  ENDORSED_ACCOUNTS_UPDATED_EVENT,
  type EndorsedAccountsUpdatedEventDetail,
  emitEndorsedAccountsUpdated,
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
});
