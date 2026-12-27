import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildFeedBrowserUrl,
  buildFeedHref,
  parseRouteLocation,
} from '../client/src/lib/routes';
import {
  matchSettingsSection,
  parseSettingsSection,
  SETTINGS_SECTIONS,
} from '../client/src/lib/settingsRoutes';

describe('settings list deep-link route compatibility', () => {
  it('parses canonical listId and falls back to legacy list query param when listId is absent or blank', () => {
    const canonical = parseRouteLocation('/', '?listId=list-canonical-1');
    assert.equal(canonical.view, 'feed');
    assert.equal(canonical.listId, 'list-canonical-1');

    const legacy = parseRouteLocation('/', '?list=list-legacy-42');
    assert.equal(legacy.view, 'feed');
    assert.equal(legacy.listId, 'list-legacy-42');

    const prefersCanonical = parseRouteLocation(
      '/',
      '?listId=list-canonical&list=list-legacy-42',
    );
    assert.equal(prefersCanonical.listId, 'list-canonical');

    const blankCanonicalFallsBack = parseRouteLocation(
      '/',
      '?listId=%20%20&list=%20list-trimmed%20',
    );
    assert.equal(blankCanonicalFallsBack.listId, 'list-trimmed');

    const topicWithLegacyList = parseRouteLocation(
      '/topics/Rust',
      '?list=list-topic-1',
    );
    assert.equal(topicWithLegacyList.activeTag, 'Rust');
    assert.equal(topicWithLegacyList.listId, 'list-topic-1');

    const nonFeedLegacy = parseRouteLocation(
      '/profile',
      '?list=list-legacy-42',
    );
    assert.equal(nonFeedLegacy.listId, '');
  });

  it('serializes feed list links exclusively with listId', () => {
    assert.equal(
      buildFeedHref({ listId: 'list-legacy-42' }),
      '/?listId=list-legacy-42',
    );
    assert.equal(
      buildFeedBrowserUrl({ listId: 'list-legacy-42' }),
      '/?listId=list-legacy-42',
    );
  });

  it('matches /settings and all 8 valid settings sections while returning null for unknown or extra-segment subpaths', () => {
    assert.equal(matchSettingsSection('/settings'), 'profile');
    assert.equal(matchSettingsSection('/settings/'), 'profile');
    assert.equal(SETTINGS_SECTIONS.length, 8);

    for (const section of SETTINGS_SECTIONS) {
      assert.equal(
        matchSettingsSection(`/settings/${section.id}`),
        section.id,
        `expected ${section.id} for /settings/${section.id}`,
      );
      assert.equal(
        matchSettingsSection(`/settings/${section.id}/`),
        section.id,
        `expected ${section.id} for /settings/${section.id}/`,
      );
    }

    for (const invalidPath of [
      '/settings/unknown',
      '/settings/unknown-tab',
      '/settings/profile/extra',
      '/settings/security/extra/',
      '/settings//',
      '/other',
      '/',
    ]) {
      assert.equal(
        matchSettingsSection(invalidPath),
        null,
        `expected null for ${invalidPath}`,
      );
    }

    // Legacy parseSettingsSection continues to default to profile
    assert.equal(parseSettingsSection('/settings/unknown'), 'profile');
  });
});
