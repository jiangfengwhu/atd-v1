import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { ApiError } from '@/lib/apiClient';
import { AUTH_PROMPT_CONTEXTS } from '@/lib/authPrompt';
import {
  getLoggedOutRestrictedMessage,
  isLoggedOutRestrictedError,
} from '@/lib/restrictedAuth';
import { NOINDEX_ROBOTS, resolveRobotsDirective } from '@/lib/routes';

describe('Hide from logged-out visitors frontend contracts & UI wiring', () => {
  it('defines dedicated auth prompt contexts for all restricted entry views', () => {
    for (const key of [
      'restrictedProfile',
      'restrictedPost',
      'restrictedStarterPack',
      'restrictedList',
      'restrictedQuotedPost',
    ] as const) {
      assert.ok(AUTH_PROMPT_CONTEXTS[key].title.length > 0);
      assert.ok(AUTH_PROMPT_CONTEXTS[key].description.length > 0);
    }
  });

  it('detects 403 requiresAuth and restrictedForLoggedOut ApiErrors uniformly', () => {
    assert.equal(
      isLoggedOutRestrictedError(
        new ApiError(403, '请登录后查看', 'server', { requiresAuth: true }),
      ),
      true,
    );
    assert.equal(
      isLoggedOutRestrictedError(
        new ApiError(403, '请登录后查看', 'server', {
          restrictedForLoggedOut: true,
        }),
      ),
      true,
    );
    assert.equal(
      isLoggedOutRestrictedError(new ApiError(403, '无权访问该私密列表')),
      false,
    );
    assert.equal(
      isLoggedOutRestrictedError(
        new ApiError(401, '未登录', 'unauthorized', { requiresAuth: true }),
      ),
      false,
    );
    assert.equal(isLoggedOutRestrictedError(new Error('network')), false);

    assert.equal(
      getLoggedOutRestrictedMessage(
        new ApiError(403, '  自定义受限提示  ', 'server', {
          requiresAuth: true,
        }),
        '默认提示',
      ),
      '自定义受限提示',
    );
    assert.equal(
      getLoggedOutRestrictedMessage(
        new ApiError(403, '   ', 'server', { requiresAuth: true }),
        '默认提示',
      ),
      '默认提示',
    );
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

  it('reuses LoggedOutRestrictedCard with SPA home navigation across ProfileView, PostDetailView, StarterPackDetailView, and CuratedListDetailView', () => {
    const restrictedCard = fs.readFileSync(
      path.resolve(
        process.cwd(),
        'client/src/components/LoggedOutRestrictedCard.tsx',
      ),
      'utf8',
    );
    assert.ok(restrictedCard.includes('handleClientNavigation'));
    assert.ok(restrictedCard.includes('立即登录'));
    assert.ok(restrictedCard.includes('返回社区首页'));

    const profileView = fs.readFileSync(
      path.resolve(process.cwd(), 'client/src/components/ProfileView.tsx'),
      'utf8',
    );
    assert.ok(profileView.includes('profile.restrictedForLoggedOut'));
    assert.ok(profileView.includes('<LoggedOutRestrictedCard'));
    assert.ok(profileView.includes('testId="profile-logged-out-restricted"'));
    assert.ok(profileView.includes('AUTH_PROMPT_CONTEXTS.restrictedProfile'));
    assert.ok(profileView.includes('onGoHome={onGoHome}'));

    const postDetailView = fs.readFileSync(
      path.resolve(process.cwd(), 'client/src/components/PostDetailView.tsx'),
      'utf8',
    );
    assert.ok(postDetailView.includes("'auth_required'"));
    assert.ok(postDetailView.includes('isLoggedOutRestrictedError(err)'));
    assert.ok(postDetailView.includes('<LoggedOutRestrictedCard'));
    assert.ok(postDetailView.includes('testId="post-logged-out-restricted"'));
    assert.ok(postDetailView.includes('AUTH_PROMPT_CONTEXTS.restrictedPost'));

    const starterPackView = fs.readFileSync(
      path.resolve(
        process.cwd(),
        'client/src/components/StarterPackDetailView.tsx',
      ),
      'utf8',
    );
    assert.ok(starterPackView.includes("loadStatus === 'auth_required'"));
    assert.ok(starterPackView.includes('<LoggedOutRestrictedCard'));
    assert.ok(
      starterPackView.includes('testId="starter-pack-logged-out-restricted"'),
    );
    assert.ok(
      starterPackView.includes('AUTH_PROMPT_CONTEXTS.restrictedStarterPack'),
    );
    assert.ok(starterPackView.includes('onGoHome={onGoBack}'));

    const curatedListView = fs.readFileSync(
      path.resolve(
        process.cwd(),
        'client/src/components/CuratedListDetailView.tsx',
      ),
      'utf8',
    );
    assert.ok(curatedListView.includes('isLoggedOutRestrictedError(err)'));
    assert.ok(curatedListView.includes('<LoggedOutRestrictedCard'));
    assert.ok(
      curatedListView.includes('testId="curated-list-logged-out-restricted"'),
    );
    assert.ok(curatedListView.includes('AUTH_PROMPT_CONTEXTS.restrictedList'));
    assert.ok(curatedListView.includes('onGoHome={onGoBack}'));

    const communityPage = fs.readFileSync(
      path.resolve(process.cwd(), 'client/src/pages/CommunityPage.tsx'),
      'utf8',
    );
    assert.ok(communityPage.includes('loadedProfile?.hideFromLoggedOut'));
    assert.ok(communityPage.includes('loadedProfile?.restrictedForLoggedOut'));
    assert.ok(communityPage.includes('onGoHome={handleGoFeed}'));
  });

  it('wires clickable login triggers for QuotedPostCard and 403 requiresAuth handling in UserHoverCard', () => {
    const quotedPostCard = fs.readFileSync(
      path.resolve(process.cwd(), 'client/src/components/QuotedPostCard.tsx'),
      'utf8',
    );
    assert.ok(quotedPostCard.includes('quotedPost.requiresAuth'));
    assert.ok(quotedPostCard.includes('登录后查看引用动态'));
    assert.ok(quotedPostCard.includes('data-requires-auth'));
    assert.ok(quotedPostCard.includes('onRequireAuth'));
    assert.ok(
      quotedPostCard.includes('AUTH_PROMPT_CONTEXTS.restrictedQuotedPost'),
    );
    assert.ok(quotedPostCard.includes('e.stopPropagation()'));

    const postCard = fs.readFileSync(
      path.resolve(process.cwd(), 'client/src/components/PostCard.tsx'),
      'utf8',
    );
    assert.ok(postCard.includes('onRequireAuth={onRequireAuth}'));

    const userHoverCard = fs.readFileSync(
      path.resolve(process.cwd(), 'client/src/components/UserHoverCard.tsx'),
      'utf8',
    );
    assert.ok(userHoverCard.includes('isLoggedOutRestrictedError(err)'));
    assert.ok(userHoverCard.includes('data-testid="hover-card-auth-required"'));
    assert.ok(userHoverCard.includes('登录后查看资料'));
    assert.ok(userHoverCard.includes('data-testid="hover-card-login-btn"'));
  });
});
