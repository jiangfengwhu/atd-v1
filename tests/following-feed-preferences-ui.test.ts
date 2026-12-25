import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  getAccountMenuItemTestId,
  SHARED_ACCOUNT_MENU_ITEMS,
} from '@/lib/accountMenu';
import { getActiveFollowingFeedFilters } from '@/lib/followingFeedFilters';
import {
  getSettingsSectionMeta,
  getSettingsSectionPath,
  isSettingsPath,
  parseSettingsSection,
  SETTINGS_SECTIONS,
} from '@/lib/settingsRoutes';

describe('Following feed preferences settings route registration', () => {
  it('registers feed section in SETTINGS_SECTIONS with expected metadata', () => {
    assert.equal(SETTINGS_SECTIONS.length, 8);
    const feedSection = SETTINGS_SECTIONS.find((s) => s.id === 'feed');
    assert.ok(feedSection, 'feed section should exist in SETTINGS_SECTIONS');
    assert.equal(feedSection.path, '/settings/feed');
    assert.equal(feedSection.label, '内容与发帖偏好');
    assert.equal(feedSection.shortLabel, '内容偏好');
  });

  it('parses /settings/feed and trailing slash variants correctly', () => {
    assert.equal(isSettingsPath('/settings/feed'), true);
    assert.equal(parseSettingsSection('/settings/feed'), 'feed');
    assert.equal(parseSettingsSection('/settings/feed/'), 'feed');
    assert.equal(getSettingsSectionPath('feed'), '/settings/feed');
    assert.equal(getSettingsSectionMeta('feed').id, 'feed');
  });
});

describe('Shared account menu simplification', () => {
  it('exposes only add-account, view-profile, and settings-center items', () => {
    assert.deepEqual(
      SHARED_ACCOUNT_MENU_ITEMS.map((item) => item.id),
      ['add-account', 'view-profile', 'settings-center'],
    );
    const settingsItem = SHARED_ACCOUNT_MENU_ITEMS.find(
      (item) => item.id === 'settings-center',
    );
    assert.ok(settingsItem);
    assert.equal(
      getAccountMenuItemTestId('desktop', settingsItem),
      'desktop-account-settings-center-btn',
    );
    assert.equal(
      getAccountMenuItemTestId('mobile', settingsItem),
      'mobile-account-settings-center-btn',
    );
  });
});

describe('Following feed active filter badges', () => {
  it('returns empty list when no global filters are active', () => {
    assert.deepEqual(getActiveFollowingFeedFilters(null), []);
    assert.deepEqual(
      getActiveFollowingFeedFilters({
        followingHideReposts: false,
        followingHideReplies: false,
        followingHideQuotes: false,
      }),
      [],
    );
  });

  it('returns matching labels in deterministic order when filters are enabled', () => {
    const badges = getActiveFollowingFeedFilters({
      followingHideReposts: true,
      followingHideReplies: true,
      followingHideQuotes: false,
    });
    assert.deepEqual(
      badges.map((b) => ({ key: b.key, label: b.label })),
      [
        { key: 'reposts', label: '已隐藏转发' },
        { key: 'replies', label: '已隐藏回复' },
      ],
    );

    const allBadges = getActiveFollowingFeedFilters({
      followingHideReposts: true,
      followingHideReplies: true,
      followingHideQuotes: true,
    });
    assert.deepEqual(
      allBadges.map((b) => b.label),
      ['已隐藏转发', '已隐藏回复', '已隐藏引用'],
    );

    const withExclusive = getActiveFollowingFeedFilters({
      followingHideReposts: false,
      followingHideReplies: false,
      followingHideQuotes: false,
      exclusiveListsCount: 2,
    });
    assert.deepEqual(
      withExclusive.map((b) => ({
        key: b.key,
        label: b.label,
        testId: b.testId,
      })),
      [
        {
          key: 'exclusiveLists',
          label: '独占列表隐藏中',
          testId: 'following-filter-badge-exclusive-lists',
        },
      ],
    );
  });
});
