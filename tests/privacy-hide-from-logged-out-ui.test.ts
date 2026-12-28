import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { AUTH_PROMPT_CONTEXTS } from '../client/src/lib/authPrompt';
import {
  NOINDEX_ROBOTS,
  resolveRobotsDirective,
} from '../client/src/lib/routes';

describe('Hide from logged-out visitors frontend contracts & UI wiring', () => {
  it('defines dedicated auth prompt contexts for restricted profile and post views', () => {
    assert.ok(AUTH_PROMPT_CONTEXTS.restrictedProfile.title.length > 0);
    assert.ok(AUTH_PROMPT_CONTEXTS.restrictedProfile.description.length > 0);
    assert.ok(AUTH_PROMPT_CONTEXTS.restrictedPost.title.length > 0);
    assert.ok(AUTH_PROMPT_CONTEXTS.restrictedPost.description.length > 0);
  });

  it('treats hideFromLoggedOut / restrictedForLoggedOut profiles as noindex in client SEO helper', () => {
    const directive = resolveRobotsDirective({
      activeNav: 'profile',
      viewingUserId: 'user-hidden',
      profileNotFound: false,
      profileIsPrivate: false,
      profileNoindex: true,
      profilePostsCount: 5,
      activeTag: undefined,
      detailPostId: null,
    });
    assert.equal(directive, NOINDEX_ROBOTS);
  });

  it('wires hideFromLoggedOut switch card across PrivacyAccountSection, SafetyListsDialog, CommunityDialogsHost, and SettingsPage', () => {
    const privacySection = fs.readFileSync(
      path.resolve(
        process.cwd(),
        'client/src/components/PrivacyAccountSection.tsx',
      ),
      'utf8',
    );
    assert.ok(
      privacySection.includes('data-testid="hide-from-logged-out-card"'),
    );
    assert.ok(
      privacySection.includes('data-testid="hide-from-logged-out-switch"'),
    );
    assert.ok(privacySection.includes('onHideFromLoggedOutUpdated'));

    const safetyDialog = fs.readFileSync(
      path.resolve(
        process.cwd(),
        'client/src/components/SafetyListsDialog.tsx',
      ),
      'utf8',
    );
    assert.ok(safetyDialog.includes('onHideFromLoggedOutUpdated'));

    const dialogsHost = fs.readFileSync(
      path.resolve(
        process.cwd(),
        'client/src/components/CommunityDialogsHost.tsx',
      ),
      'utf8',
    );
    assert.ok(dialogsHost.includes('onHideFromLoggedOutUpdated'));

    const settingsPage = fs.readFileSync(
      path.resolve(process.cwd(), 'client/src/pages/SettingsPage.tsx'),
      'utf8',
    );
    assert.ok(settingsPage.includes('onHideFromLoggedOutUpdated'));
  });

  it('renders dedicated logged-out restricted cards in ProfileView, PostDetailView, and QuotedPostCard', () => {
    const profileView = fs.readFileSync(
      path.resolve(process.cwd(), 'client/src/components/ProfileView.tsx'),
      'utf8',
    );
    assert.ok(profileView.includes('profile.restrictedForLoggedOut'));
    assert.ok(
      profileView.includes('data-testid="profile-logged-out-restricted"'),
    );
    assert.ok(profileView.includes('AUTH_PROMPT_CONTEXTS.restrictedProfile'));

    const postDetailView = fs.readFileSync(
      path.resolve(process.cwd(), 'client/src/components/PostDetailView.tsx'),
      'utf8',
    );
    assert.ok(postDetailView.includes("'auth_required'"));
    assert.ok(
      postDetailView.includes('data-testid="post-logged-out-restricted"'),
    );
    assert.ok(postDetailView.includes('AUTH_PROMPT_CONTEXTS.restrictedPost'));

    const quotedPostCard = fs.readFileSync(
      path.resolve(process.cwd(), 'client/src/components/QuotedPostCard.tsx'),
      'utf8',
    );
    assert.ok(quotedPostCard.includes('quotedPost.requiresAuth'));
    assert.ok(quotedPostCard.includes('登录后查看引用动态'));
    assert.ok(quotedPostCard.includes('data-requires-auth'));

    const communityPage = fs.readFileSync(
      path.resolve(process.cwd(), 'client/src/pages/CommunityPage.tsx'),
      'utf8',
    );
    assert.ok(communityPage.includes('loadedProfile?.hideFromLoggedOut'));
    assert.ok(communityPage.includes('loadedProfile?.restrictedForLoggedOut'));
  });
});
