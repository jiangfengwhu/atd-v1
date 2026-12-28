import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Writable } from 'node:stream';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as React from 'react';
import { renderToPipeableStream } from 'react-dom/server';
import {
  resolveOnboardingInitialStep,
  submitOnboardingTopicsBatch,
  uploadAndPersistOnboardingAvatar,
} from '@/components/OnboardingWizardDialog';
import { DialogLoadingFallback } from '@/components/ResilienceFallbacks';
import type { UserProfile } from '@/lib/api';
import { ApiError } from '@/lib/apiClient';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

function makeUser(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    id: 'user-ob-1',
    email: 'newuser@example.com',
    nickname: '自定义昵称',
    bio: '待提交简介草稿',
    avatarSeed: 'seed-ob-1',
    avatarUrl: '',
    bannerUrl: '',
    isPrivate: false,
    hideCollections: false,
    noindex: false,
    hideFromLoggedOut: false,
    createdAt: '2026-12-28T00:00:00.000Z',
    ...overrides,
  };
}

function renderShellToHtml(element: React.ReactElement): Promise<string> {
  return new Promise((resolve, reject) => {
    let html = '';
    const writable = new Writable({
      write(chunk, _encoding, callback) {
        html += chunk.toString();
        callback();
      },
    });
    const stream = renderToPipeableStream(element, {
      onShellReady() {
        stream.pipe(writable);
        setTimeout(() => {
          stream.abort();
          resolve(html);
        }, 10);
      },
      onShellError(err) {
        reject(err);
      },
      onError() {
        // Expected abort errors after shell capture
      },
    });
  });
}

describe('OnboardingWizardDialog avatar immediate persistence', () => {
  it('immediately persists avatarUrl via updateProfile without overwriting bio/nickname drafts', async () => {
    const file = new File(['png-bytes'], 'avatar.png', { type: 'image/png' });
    const updatePayloads: Array<Record<string, unknown>> = [];
    const updatedUser = makeUser({
      avatarUrl: '/api/uploads/avatar-persisted.png',
    });

    const outcome = await uploadAndPersistOnboardingAvatar(file, {
      uploadImage: async () => ({ url: '/api/uploads/avatar-persisted.png' }),
      updateProfile: async (payload) => {
        updatePayloads.push(payload);
        return { ok: true, user: updatedUser };
      },
    });

    assert.equal(outcome.ok, true);
    if (outcome.ok) {
      assert.equal(outcome.avatarUrl, '/api/uploads/avatar-persisted.png');
      assert.deepEqual(outcome.user, updatedUser);
    }
    assert.deepEqual(updatePayloads, [
      { avatarUrl: '/api/uploads/avatar-persisted.png' },
    ]);
  });

  it('returns save-stage error with uploadedUrl when updateProfile fails so UI does not mislead user and can retry', async () => {
    const file = new File(['png-bytes'], 'avatar.png', { type: 'image/png' });

    const outcome = await uploadAndPersistOnboardingAvatar(file, {
      uploadImage: async () => ({ url: '/api/uploads/avatar-pending.png' }),
      updateProfile: async () => {
        throw new ApiError(503, '服务暂时不可用');
      },
    });

    assert.equal(outcome.ok, false);
    if (!outcome.ok) {
      assert.equal(outcome.stage, 'save');
      assert.equal(outcome.uploadedUrl, '/api/uploads/avatar-pending.png');
      assert.match(outcome.error, /头像已上传，但保存失败：服务暂时不可用/);
    }
  });

  it('returns upload-stage error when uploadImage fails without calling updateProfile', async () => {
    const file = new File(['png-bytes'], 'avatar.png', { type: 'image/png' });
    let updateCalled = false;

    const outcome = await uploadAndPersistOnboardingAvatar(file, {
      uploadImage: async () => {
        throw new ApiError(500, '模拟上传服务暂不可用');
      },
      updateProfile: async () => {
        updateCalled = true;
        return { ok: true, user: makeUser() };
      },
    });

    assert.equal(updateCalled, false);
    assert.equal(outcome.ok, false);
    if (!outcome.ok) {
      assert.equal(outcome.stage, 'upload');
      assert.equal(outcome.error, '模拟上传服务暂不可用');
      assert.equal(outcome.uploadedUrl, undefined);
    }
  });
});

describe('OnboardingWizardDialog signup Step 1 unified entry', () => {
  it('opens Step 1 in CommunityDialogsHost for all new signups regardless of custom nickname', () => {
    const hostSource = fs.readFileSync(
      path.join(repoRoot, 'client/src/components/CommunityDialogsHost.tsx'),
      'utf8',
    );
    assert.match(
      hostSource,
      /else if \(meta\?\.isNewUser && authMode === 'login'\)\s*\{\s*onOpenOnboardingFromSignup\(1\);\s*\}/,
    );
    assert.doesNotMatch(
      hostSource,
      /onOpenOnboardingFromSignup\(meta\.hasCustomNickname/,
    );
    assert.equal(resolveOnboardingInitialStep('signup', 1), 1);
  });

  it('prefills signup nickname and exposes avatar upload & no-avatar filter guidance on Step 1', () => {
    const wizardSource = fs.readFileSync(
      path.join(repoRoot, 'client/src/components/OnboardingWizardDialog.tsx'),
      'utf8',
    );
    assert.equal(resolveOnboardingInitialStep('signup', 1), 1);
    assert.equal(resolveOnboardingInitialStep('discover', 1), 3);
    assert.match(wizardSource, /setNickname\(user\.nickname\)/);
    assert.match(wizardSource, /data-testid="onboarding-avatar-upload-btn"/);
    assert.match(wizardSource, /data-testid="onboarding-avatar-saved-notice"/);
    assert.match(wizardSource, /无头像通知过滤/);
    assert.match(wizardSource, /data-testid="onboarding-topics-error"/);
    assert.match(wizardSource, /data-testid="onboarding-topics-retry-btn"/);
  });
});

describe('OnboardingWizardDialog Step 2 topic follow resilience & deduplication', () => {
  it('stays on Step 2 and preserves failed selections for inline retry when all topic follows fail', async () => {
    const requested: string[] = [];
    const outcome = await submitOnboardingTopicsBatch({
      selectedTopics: ['网络安全', 'AI安全'],
      alreadyFollowedTopics: [],
      followTopicFn: async (tag) => {
        requested.push(tag);
        throw new ApiError(503, '网络波动');
      },
    });

    assert.deepEqual(requested, ['网络安全', 'AI安全']);
    assert.equal(outcome.shouldAdvance, false);
    assert.deepEqual(outcome.followedTags, []);
    assert.deepEqual(outcome.nextFollowedTopics, []);
    assert.deepEqual(outcome.nextSelectedTopics, ['网络安全', 'AI安全']);
    assert.deepEqual(outcome.failedTopics, ['网络安全', 'AI安全']);
  });

  it('strips succeeded topics on partial success and avoids duplicate requests on subsequent retry', async () => {
    const firstPassRequested: string[] = [];
    const firstOutcome = await submitOnboardingTopicsBatch({
      selectedTopics: ['网络安全', 'AI安全'],
      alreadyFollowedTopics: [],
      followTopicFn: async (tag) => {
        firstPassRequested.push(tag);
        if (tag === '网络安全') {
          return { tag: '网络安全' };
        }
        throw new ApiError(500, '临时失败');
      },
    });

    assert.deepEqual(firstPassRequested, ['网络安全', 'AI安全']);
    assert.equal(firstOutcome.shouldAdvance, true);
    assert.deepEqual(firstOutcome.followedTags, ['网络安全']);
    assert.deepEqual(firstOutcome.nextFollowedTopics, ['网络安全']);
    assert.deepEqual(firstOutcome.nextSelectedTopics, ['AI安全']);
    assert.deepEqual(firstOutcome.failedTopics, ['AI安全']);

    // Returning to Step 2 and retrying must NOT re-request already-followed '网络安全'
    const secondPassRequested: string[] = [];
    const secondOutcome = await submitOnboardingTopicsBatch({
      selectedTopics: ['网络安全', ...firstOutcome.nextSelectedTopics],
      alreadyFollowedTopics: firstOutcome.nextFollowedTopics,
      followTopicFn: async (tag) => {
        secondPassRequested.push(tag);
        return { tag };
      },
    });

    assert.deepEqual(secondPassRequested, ['AI安全']);
    assert.equal(secondOutcome.shouldAdvance, true);
    assert.deepEqual(secondOutcome.followedTags, ['AI安全']);
    assert.deepEqual(secondOutcome.nextFollowedTopics, ['网络安全', 'AI安全']);
    assert.deepEqual(secondOutcome.nextSelectedTopics, []);
    assert.deepEqual(secondOutcome.failedTopics, []);
  });
});

describe('OnboardingWizardDialog lazy ImageCropDialog Suspense fallback', () => {
  it('uses DialogLoadingFallback instead of fallback={null} for ImageCropDialog', () => {
    const wizardSource = fs.readFileSync(
      path.join(repoRoot, 'client/src/components/OnboardingWizardDialog.tsx'),
      'utf8',
    );
    assert.doesNotMatch(
      wizardSource,
      /<React\.Suspense\s+fallback=\{null\}/,
      'OnboardingWizardDialog.tsx must not use <React.Suspense fallback={null}>',
    );
    assert.match(
      wizardSource,
      /<React\.Suspense\s+fallback=\{<DialogLoadingFallback\s*\/>\}>\s*<ImageCropDialog\b/,
    );
  });

  it('renders DialogLoadingFallback while a lazy crop dialog promise is pending', async () => {
    const NeverResolvingCropDialog = React.lazy(
      () => new Promise<{ default: React.ComponentType }>(() => {}),
    );

    const html = await renderShellToHtml(
      React.createElement(
        React.Suspense,
        { fallback: React.createElement(DialogLoadingFallback) },
        React.createElement(NeverResolvingCropDialog),
      ),
    );

    assert.match(html, /data-testid="dialog-loading-fallback"/);
    assert.match(html, /aria-busy="true"/);
    assert.match(html, /正在加载内容\.\.\./);
  });
});
