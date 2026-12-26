import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PrivacyAccountSection } from '@/components/PrivacyAccountSection';
import { isProfileCollectionsHiddenForViewer } from '@/components/ProfileView';
import type { UserProfile } from '@/lib/api';

function makeUser(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    id: 'user-privacy-ui-1',
    email: 'privacy@example.com',
    nickname: '隐私测试用户',
    avatarSeed: 'seed-privacy-1',
    isPrivate: false,
    hideCollections: false,
    noindex: false,
    postSubscriptionPolicy: 'followers',
    ...overrides,
  };
}

describe('PrivacyAccountSection hideCollections and noindex switches', () => {
  it('renders both independent switches with unchecked state by default', () => {
    const html = renderToStaticMarkup(
      React.createElement(PrivacyAccountSection, {
        active: false,
        user: makeUser(),
      }),
    );

    assert.ok(html.includes('隐藏关注与粉丝列表'));
    assert.ok(html.includes('禁止搜索引擎收录'));
    assert.ok(html.includes('data-testid="hide-collections-switch"'));
    assert.ok(html.includes('data-testid="noindex-switch"'));
    assert.ok(
      html.includes('aria-label="隐藏关注与粉丝列表开关"') &&
        html.includes('aria-checked="false"'),
    );
    assert.ok(html.includes('aria-label="禁止搜索引擎收录开关"'));
  });

  it('reflects enabled hideCollections and noindex states independently of isPrivate', () => {
    const html = renderToStaticMarkup(
      React.createElement(PrivacyAccountSection, {
        active: false,
        user: makeUser({
          isPrivate: false,
          hideCollections: true,
          noindex: true,
        }),
      }),
    );

    const hideCollectionsMatch = html.match(
      /<button[^>]*data-testid="hide-collections-switch"[^>]*>/,
    );
    const noindexMatch = html.match(
      /<button[^>]*data-testid="noindex-switch"[^>]*>/,
    );
    const privateMatch = html.match(
      /<button[^>]*data-testid="private-account-switch"[^>]*>/,
    );

    assert.ok(hideCollectionsMatch?.[0].includes('aria-checked="true"'));
    assert.ok(noindexMatch?.[0].includes('aria-checked="true"'));
    assert.ok(privateMatch?.[0].includes('aria-checked="false"'));
  });
});

describe('ProfileView isProfileCollectionsHiddenForViewer helper', () => {
  it('returns true only when hideCollections is enabled and viewer is not self', () => {
    assert.equal(
      isProfileCollectionsHiddenForViewer({
        hideCollections: true,
        isSelf: false,
      }),
      true,
    );
    assert.equal(
      isProfileCollectionsHiddenForViewer({
        hideCollections: true,
        isSelf: true,
      }),
      false,
    );
    assert.equal(
      isProfileCollectionsHiddenForViewer({
        hideCollections: false,
        isSelf: false,
      }),
      false,
    );
    assert.equal(isProfileCollectionsHiddenForViewer(null), false);
    assert.equal(isProfileCollectionsHiddenForViewer(undefined), false);
  });
});
