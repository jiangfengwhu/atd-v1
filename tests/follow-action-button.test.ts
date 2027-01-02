import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  FollowActionButton,
  shouldConfirmUnfollow,
} from '@/components/FollowActionButton';
import {
  resetDisplayPreferencesStateForTests,
  syncActiveDisplayPreferencesUser,
} from '@/lib/displayPreferences';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

afterEach(() => {
  resetDisplayPreferencesStateForTests();
  syncActiveDisplayPreferencesUser(null);
});

describe('FollowActionButton semantics, states, and layout-stable micro-interactions', () => {
  it('renders public unfollowed and follow-back states with aria-pressed="false"', () => {
    const publicHtml = renderToStaticMarkup(
      React.createElement(FollowActionButton, {
        isFollowing: false,
        dataTestId: 'follow-btn-public',
      }),
    );
    assert.match(publicHtml, /data-testid="follow-btn-public"/);
    assert.match(publicHtml, /aria-pressed="false"/);
    assert.match(publicHtml, /aria-busy="false"/);
    assert.match(publicHtml, />关注</);
    assert.doesNotMatch(publicHtml, /follow-btn-following/);

    const followBackHtml = renderToStaticMarkup(
      React.createElement(FollowActionButton, {
        isFollowing: false,
        followsYou: true,
        dataTestId: 'follow-btn-back',
      }),
    );
    assert.match(followBackHtml, /aria-pressed="false"/);
    assert.match(followBackHtml, />回关</);
  });

  it('renders private request, private follow-back request, and requested states with title and aria-pressed', () => {
    const privateHtml = renderToStaticMarkup(
      React.createElement(FollowActionButton, {
        isFollowing: false,
        isPrivate: true,
        testIdMap: { requestFollow: 'profile-request-follow-btn' },
      }),
    );
    assert.match(privateHtml, /data-testid="profile-request-follow-btn"/);
    assert.match(privateHtml, /aria-pressed="false"/);
    assert.match(privateHtml, />申请关注</);

    const privateFollowBackHtml = renderToStaticMarkup(
      React.createElement(FollowActionButton, {
        isFollowing: false,
        isPrivate: true,
        followsYou: true,
      }),
    );
    assert.match(privateFollowBackHtml, /aria-pressed="false"/);
    assert.match(privateFollowBackHtml, />申请回关</);

    const requestedHtml = renderToStaticMarkup(
      React.createElement(FollowActionButton, {
        isFollowing: false,
        isRequested: true,
        isPrivate: true,
        testIdMap: { requested: 'profile-follow-pending-btn' },
      }),
    );
    assert.match(requestedHtml, /data-testid="profile-follow-pending-btn"/);
    assert.match(requestedHtml, /aria-pressed="true"/);
    assert.match(requestedHtml, /title="点击撤回关注申请"/);
    assert.match(requestedHtml, />已申请</);
  });

  it('renders following state with aria-pressed="true", hover unfollow slot (aria-hidden), and equal-width grid stack', () => {
    const followingHtml = renderToStaticMarkup(
      React.createElement(FollowActionButton, {
        isFollowing: true,
        testIdMap: { following: 'profile-following-btn' },
      }),
    );
    assert.match(followingHtml, /data-testid="profile-following-btn"/);
    assert.match(followingHtml, /aria-pressed="true"/);
    assert.match(followingHtml, /aria-busy="false"/);
    assert.match(followingHtml, /follow-btn-following/);
    assert.match(followingHtml, /inline-grid/);
    assert.match(followingHtml, /follow-btn-following-default[^>]*>.*已关注/);
    assert.match(
      followingHtml,
      /aria-hidden="true"[^>]*class="[^"]*follow-btn-following-hover[^"]*"[^>]*>.*取消关注/,
    );
  });

  it('preserves label width with invisible placeholder and centered spinner overlay when pending', () => {
    const pendingHtml = renderToStaticMarkup(
      React.createElement(FollowActionButton, {
        isFollowing: false,
        isPrivate: true,
        pending: true,
        showPendingSpinner: true,
        dataTestId: 'pending-btn',
      }),
    );
    assert.match(pendingHtml, /aria-busy="true"/);
    assert.match(pendingHtml, /disabled=""/);
    // Label remains mounted inside an opacity-0 wrapper so width and accessible name never collapse
    assert.match(pendingHtml, /class="[^"]*opacity-0[^"]*".*申请关注/);
    // Spinner is overlaid in an absolute centered container with aria-hidden
    assert.match(
      pendingHtml,
      /aria-hidden="true"[^>]*class="[^"]*absolute inset-0 flex items-center justify-center[^"]*".*animate-spin/,
    );
  });

  it('omits spinner overlay when showPendingSpinner is false while still setting aria-busy and disabled', () => {
    const pendingNoSpinnerHtml = renderToStaticMarkup(
      React.createElement(FollowActionButton, {
        isFollowing: true,
        pending: true,
        showPendingSpinner: false,
      }),
    );
    assert.match(pendingNoSpinnerHtml, /aria-busy="true"/);
    assert.match(pendingNoSpinnerHtml, /disabled=""/);
    assert.doesNotMatch(pendingNoSpinnerHtml, /animate-spin/);
  });

  it('only requires unfollow confirmation when isFollowing and confirmBeforeUnfollow are both true', () => {
    assert.equal(shouldConfirmUnfollow(true, true), true);
    assert.equal(shouldConfirmUnfollow(true, false), false);
    assert.equal(shouldConfirmUnfollow(false, true), false);
    assert.equal(shouldConfirmUnfollow(false, false), false);
  });

  it('preserves button semantics when confirmBeforeUnfollow is enabled and keeps ConfirmDialog lazy-loaded behind LazyDialogBoundary', () => {
    syncActiveDisplayPreferencesUser({
      id: 'user-unfollow-confirm',
      confirmBeforeUnfollow: true,
    });

    const followingHtml = renderToStaticMarkup(
      React.createElement(FollowActionButton, {
        isFollowing: true,
        dataTestId: 'confirm-follow-btn',
      }),
    );
    assert.match(followingHtml, /data-testid="confirm-follow-btn"/);
    assert.match(followingHtml, /aria-pressed="true"/);
    assert.doesNotMatch(followingHtml, /data-testid="confirm-unfollow-dialog"/);

    const requestedHtml = renderToStaticMarkup(
      React.createElement(FollowActionButton, {
        isFollowing: false,
        isRequested: true,
        dataTestId: 'confirm-requested-btn',
      }),
    );
    assert.match(requestedHtml, /data-testid="confirm-requested-btn"/);
    assert.doesNotMatch(requestedHtml, /data-testid="confirm-unfollow-dialog"/);

    const source = fs.readFileSync(
      path.join(repoRoot, 'client/src/components/FollowActionButton.tsx'),
      'utf8',
    );
    assert.match(source, /useConfirmBeforeUnfollow/);
    assert.match(source, /<LazyDialogBoundary[\s\S]*?<LazyConfirmDialog/);
    assert.doesNotMatch(
      source,
      /^import\s+\{[^}]*ConfirmDialog[^}]*\}\s+from\s+['"]@\/components\/ConfirmDialog['"]/m,
      'FollowActionButton.tsx must lazy-load ConfirmDialog to keep ProfileView static graph free of dialog/radix',
    );
    assert.doesNotMatch(
      source,
      /\bas\s+unknown\s+as\b/,
      'FollowActionButton.tsx must not use unsafe double type assertions',
    );
    assert.doesNotMatch(
      source,
      /\bcreateSyntheticButtonClickEvent\b/,
      'FollowActionButton.tsx must not construct synthetic button click events',
    );
  });
});
