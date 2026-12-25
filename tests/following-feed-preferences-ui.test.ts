import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  getSettingsSectionMeta,
  getSettingsSectionPath,
  isSettingsPath,
  parseSettingsSection,
  SETTINGS_SECTIONS,
} from '@/lib/settingsRoutes';

describe('Following feed preferences settings route registration', () => {
  it('registers feed section in SETTINGS_SECTIONS with expected metadata', () => {
    const feedSection = SETTINGS_SECTIONS.find((s) => s.id === 'feed');
    assert.ok(feedSection, 'feed section should exist in SETTINGS_SECTIONS');
    assert.equal(feedSection.path, '/settings/feed');
    assert.equal(feedSection.label, '关注流偏好');
    assert.equal(feedSection.shortLabel, '关注流');
  });

  it('parses /settings/feed and trailing slash variants correctly', () => {
    assert.equal(isSettingsPath('/settings/feed'), true);
    assert.equal(parseSettingsSection('/settings/feed'), 'feed');
    assert.equal(parseSettingsSection('/settings/feed/'), 'feed');
    assert.equal(getSettingsSectionPath('feed'), '/settings/feed');
    assert.equal(getSettingsSectionMeta('feed').id, 'feed');
  });
});
