import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AppearancePreferencesPanel } from '@/components/AppearancePreferencesPanel';
import { DmPrivacyCard } from '@/components/DmPrivacyCard';
import { FollowingFeedPreferencesPanel } from '@/components/FollowingFeedPreferencesPanel';
import { LanguagePreferencesCard } from '@/components/LanguagePreferencesCard';
import { PostingDefaultsCard } from '@/components/PostingDefaultsCard';
import { PrivacyAccountSection } from '@/components/PrivacyAccountSection';
import {
  createOptimisticAutoSaveController,
  type OptimisticSaveStatus,
} from '@/hooks/useOptimisticPreferences';
import type { UserProfile } from '@/lib/api';
import { ApiError } from '@/lib/apiClient';
import {
  broadcastDmPrivacyUpdated,
  DM_PRIVACY_OPTIONS,
  DM_PRIVACY_UPDATED_EVENT,
  type DmPrivacyUpdatedDetail,
  subscribeDmPrivacyUpdated,
} from '@/lib/dmPrivacy';
import {
  resolveSettingsNavigationGuard,
  type SettingsDirtyRegistry,
  shouldPromptBeforeUnload,
} from '@/lib/settingsDirtyGuard';
import {
  getSettingsSectionMeta,
  getSettingsSectionPath,
  matchSettingsSection,
  SETTINGS_SECTIONS,
} from '@/lib/settingsRoutes';

function makeUser(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    id: 'user-settings-1',
    email: 'settings@example.com',
    nickname: '测试用户',
    avatarSeed: 'seed-settings-1',
    defaultPostVisibility: 'public',
    defaultReplyPolicy: 'everyone',
    defaultQuotePolicy: 'everyone',
    defaultSensitiveMedia: false,
    preferredLanguages: ['zh'],
    defaultPostLanguage: 'zh',
    alwaysExpandCw: false,
    mediaDisplayMode: 'hide_sensitive',
    confirmBeforeUnfollow: false,
    confirmBeforeRepost: false,
    requireAltText: false,
    autoplayGifs: true,
    reduceMotion: 'system',
    fontScale: 'md',
    fontFamily: 'default',
    contrastMode: 'system',
    ...overrides,
  };
}

let dispatchedEvents: Event[];
const originalWindow = globalThis.window;

beforeEach(() => {
  dispatchedEvents = [];
  const listeners = new Map<string, Set<EventListener>>();

  const mockWindow = {
    addEventListener(type: string, listener: EventListener) {
      let set = listeners.get(type);
      if (!set) {
        set = new Set();
        listeners.set(type, set);
      }
      set.add(listener);
    },
    removeEventListener(type: string, listener: EventListener) {
      listeners.get(type)?.delete(listener);
    },
    dispatchEvent(event: Event) {
      dispatchedEvents.push(event);
      const set = listeners.get(event.type);
      if (set) {
        for (const fn of set) {
          fn(event);
        }
      }
      return true;
    },
  };

  Object.defineProperty(globalThis, 'window', {
    value: mockWindow,
    configurable: true,
    writable: true,
  });
});

afterEach(() => {
  Object.defineProperty(globalThis, 'window', {
    value: originalWindow,
    configurable: true,
    writable: true,
  });
});

describe('Settings IA routes and section metadata', () => {
  it('matches /settings/appearance and registers accurate metadata for security, privacy, feed, and appearance', () => {
    assert.equal(SETTINGS_SECTIONS.length, 9);
    assert.equal(matchSettingsSection('/settings/appearance'), 'appearance');
    assert.equal(matchSettingsSection('/settings/appearance/'), 'appearance');
    assert.equal(getSettingsSectionPath('appearance'), '/settings/appearance');

    const appearance = getSettingsSectionMeta('appearance');
    assert.equal(appearance.label, '外观与无障碍');
    assert.equal(appearance.shortLabel, '外观');
    assert.match(appearance.description, /主题/);
    assert.match(appearance.description, /敏感媒体/);
    assert.match(appearance.description, /字号/);
    assert.match(appearance.description, /Alt/);

    const security = getSettingsSectionMeta('security');
    assert.match(security.description, /2FA|双重验证/);
    assert.match(security.description, /登录历史/);

    const privacy = getSettingsSectionMeta('privacy');
    assert.match(privacy.description, /私信/);
    assert.match(privacy.description, /已读回执/);

    const feed = getSettingsSectionMeta('feed');
    assert.equal(feed.label, '内容与发帖偏好');
    assert.match(feed.description, /默认发帖策略/);
    assert.match(feed.description, /阅读语言/);
    assert.doesNotMatch(feed.description, /Alt/);
  });

  it('splits DisplayPreferencesCard and AccessibilityPreferencesCard into AppearancePreferencesPanel and removes them from FollowingFeedPreferencesPanel', () => {
    const user = makeUser();

    const feedHtml = renderToStaticMarkup(
      React.createElement(FollowingFeedPreferencesPanel, {
        active: true,
        user,
        onPreferencesUpdated: () => {},
        onOpenUser: () => {},
      }),
    );
    assert.ok(feedHtml.includes('data-testid="posting-defaults-card"'));
    assert.ok(feedHtml.includes('data-testid="language-preferences-card"'));
    assert.equal(
      feedHtml.includes('data-testid="display-preferences-card"'),
      false,
    );
    assert.equal(
      feedHtml.includes('data-testid="accessibility-preferences-card"'),
      false,
    );

    const appearanceHtml = renderToStaticMarkup(
      React.createElement(AppearancePreferencesPanel, {
        user,
        theme: 'dark',
        resolvedTheme: 'dark',
        setTheme: () => {},
      }),
    );
    assert.ok(appearanceHtml.includes('data-testid="appearance-theme-card"'));
    assert.ok(
      appearanceHtml.includes('data-testid="appearance-theme-mode-dark"'),
    );
    assert.ok(
      appearanceHtml.includes('data-testid="display-preferences-card"'),
    );
    assert.ok(
      appearanceHtml.includes('data-testid="accessibility-preferences-card"'),
    );
  });

  it('renders auto-save status indicators without manual save buttons in PostingDefaultsCard and LanguagePreferencesCard', () => {
    const user = makeUser();

    const postingHtml = renderToStaticMarkup(
      React.createElement(PostingDefaultsCard, { user }),
    );
    assert.ok(
      postingHtml.includes('data-testid="posting-defaults-save-status"'),
    );
    assert.equal(
      postingHtml.includes('data-testid="save-posting-defaults-btn"'),
      false,
    );

    const langHtml = renderToStaticMarkup(
      React.createElement(LanguagePreferencesCard, { user }),
    );
    assert.ok(
      langHtml.includes('data-testid="language-preferences-save-status"'),
    );
    assert.equal(
      langHtml.includes('data-testid="save-language-preferences-btn"'),
      false,
    );
  });
});

describe('Optimistic auto-save controller debounce, coalescing, and rollback', () => {
  it('coalesces rapid debounced updates into a single save request and reports pending state', async () => {
    type LangState = {
      preferredLanguages: string[];
      defaultPostLanguage: string | null;
    };
    let currentState: LangState = {
      preferredLanguages: [],
      defaultPostLanguage: null,
    };
    const pendingHistory: boolean[] = [];
    const statusHistory: OptimisticSaveStatus[] = [];
    const savedPayloads: LangState[] = [];
    const notifications: Array<{ msg: string; tone?: string }> = [];

    const controller = createOptimisticAutoSaveController<LangState>({
      initialPrefs: currentState,
      debounceMs: 25,
      save: async (_patch, next) => {
        savedPayloads.push(next);
        return next;
      },
      onNotify: (msg, tone) => notifications.push({ msg, tone }),
      onPendingChange: (pending) => pendingHistory.push(pending),
      fallbackErrorMessage: '保存失败',
      setPrefs: (next) => {
        currentState = next;
      },
      setSaving: () => {},
      setHasPendingChanges: () => {},
      setSaveStatus: (status) => statusHistory.push(status),
      setError: () => {},
    });

    // Two rapid language toggles within debounce window
    const p1 = controller.schedule(
      { preferredLanguages: ['en'] },
      () => '已保存',
    );
    assert.deepEqual(currentState.preferredLanguages, ['en']);
    assert.equal(controller.isPending(), true);

    const p2 = controller.schedule(
      { preferredLanguages: ['en', 'ja'], defaultPostLanguage: 'ja' },
      () => '语言偏好设置已保存',
    );
    assert.deepEqual(currentState, {
      preferredLanguages: ['en', 'ja'],
      defaultPostLanguage: 'ja',
    });

    await Promise.all([p1, p2]);
    // Wait a tick for debounce completion
    await new Promise((r) => setTimeout(r, 40));

    assert.equal(savedPayloads.length, 1);
    assert.deepEqual(savedPayloads[0], {
      preferredLanguages: ['en', 'ja'],
      defaultPostLanguage: 'ja',
    });
    assert.equal(controller.isPending(), false);
    assert.deepEqual(pendingHistory, [true, false]);
    assert.equal(statusHistory.at(-1), 'saved');
    assert.deepEqual(notifications, [
      { msg: '语言偏好设置已保存', tone: 'success' },
    ]);

    controller.dispose();
  });

  it('rolls back to the last server-confirmed state and reports error on save failure', async () => {
    type PostingState = {
      defaultPostVisibility: string;
      defaultSensitiveMedia: boolean;
    };
    const initial: PostingState = {
      defaultPostVisibility: 'public',
      defaultSensitiveMedia: false,
    };
    let currentState: PostingState = initial;
    let lastError: string | null = null;
    let lastStatus: OptimisticSaveStatus = 'idle';
    const notifications: Array<{ msg: string; tone?: string }> = [];

    const controller = createOptimisticAutoSaveController<PostingState>({
      initialPrefs: initial,
      debounceMs: 0,
      notifyOnError: true,
      save: async () => {
        throw new ApiError(500, '服务器开小差了');
      },
      onNotify: (msg, tone) => notifications.push({ msg, tone }),
      fallbackErrorMessage: '保存默认发帖策略失败',
      setPrefs: (next) => {
        currentState = next;
      },
      setSaving: () => {},
      setHasPendingChanges: () => {},
      setSaveStatus: (status) => {
        lastStatus = status;
      },
      setError: (err) => {
        lastError = err;
      },
    });

    await controller.schedule(
      { defaultPostVisibility: 'followers', defaultSensitiveMedia: true },
      () => '已保存',
    );

    assert.deepEqual(currentState, initial);
    assert.equal(lastError, '服务器开小差了');
    assert.equal(lastStatus, 'error');
    assert.equal(controller.isPending(), false);
    assert.deepEqual(notifications, [{ msg: '服务器开小差了', tone: 'error' }]);

    controller.dispose();
  });

  it('skips API request when toggled back to confirmed state before debounce fires', async () => {
    let saveCalls = 0;
    let currentState = { preferredLanguages: ['zh'] };
    const controller = createOptimisticAutoSaveController({
      initialPrefs: currentState,
      debounceMs: 30,
      save: async (_patch, next) => {
        saveCalls += 1;
        return next;
      },
      fallbackErrorMessage: '失败',
      setPrefs: (next) => {
        currentState = next;
      },
      setSaving: () => {},
      setHasPendingChanges: () => {},
      setSaveStatus: () => {},
      setError: () => {},
    });

    void controller.schedule({ preferredLanguages: ['zh', 'en'] }, () => 'ok');
    assert.equal(controller.isPending(), true);
    await controller.schedule({ preferredLanguages: ['zh'] }, () => 'ok');
    assert.equal(controller.isPending(), false);
    await new Promise((r) => setTimeout(r, 45));
    assert.equal(saveCalls, 0);
    assert.deepEqual(currentState, { preferredLanguages: ['zh'] });

    controller.dispose();
  });
});

describe('Generic section-level dirty navigation guard & beforeunload', () => {
  it('allows navigation when active section is clean and blocks when busy', () => {
    const cleanRegistry: SettingsDirtyRegistry = {};
    assert.deepEqual(resolveSettingsNavigationGuard('feed', cleanRegistry), {
      action: 'allow',
    });
    assert.equal(shouldPromptBeforeUnload('feed', cleanRegistry), false);

    const busyRegistry: SettingsDirtyRegistry = {
      profile: { dirty: true, busy: true, kind: 'profile' },
    };
    assert.deepEqual(resolveSettingsNavigationGuard('profile', busyRegistry), {
      action: 'block_busy',
    });
    assert.equal(shouldPromptBeforeUnload('profile', busyRegistry), true);
  });

  it('intercepts navigation for profile dirty, security recovery codes, and feed pending autosave', () => {
    const profileDecision = resolveSettingsNavigationGuard('profile', {
      profile: { dirty: true, kind: 'profile' },
    });
    assert.equal(profileDecision.action, 'confirm_discard');
    if (profileDecision.action === 'confirm_discard') {
      assert.equal(
        profileDecision.dialog.testId,
        'settings-profile-discard-dialog',
      );
    }

    const securityDecision = resolveSettingsNavigationGuard('security', {
      security: { dirty: true, kind: 'security_recovery' },
    });
    assert.equal(securityDecision.action, 'confirm_discard');
    if (securityDecision.action === 'confirm_discard') {
      assert.equal(
        securityDecision.dialog.testId,
        'settings-security-recovery-discard-dialog',
      );
    }

    const feedRegistry: SettingsDirtyRegistry = {
      feed: { dirty: true, kind: 'pending_autosave' },
    };
    const feedDecision = resolveSettingsNavigationGuard('feed', feedRegistry);
    assert.equal(feedDecision.action, 'confirm_discard');
    if (feedDecision.action === 'confirm_discard') {
      assert.equal(
        feedDecision.dialog.testId,
        'settings-unsaved-discard-dialog',
      );
      assert.match(feedDecision.dialog.title, /保存中/);
    }
    assert.equal(shouldPromptBeforeUnload('feed', feedRegistry), true);
    // Dirty state in another section does not block unrelated active section
    assert.equal(shouldPromptBeforeUnload('appearance', feedRegistry), false);
  });
});

describe('DmPrivacyCard and bidirectional DM privacy synchronization', () => {
  it('renders DmPrivacyCard inside PrivacyAccountSection with policy options and read receipts switch', () => {
    const user = makeUser();
    const html = renderToStaticMarkup(
      React.createElement(PrivacyAccountSection, {
        active: true,
        user,
      }),
    );
    assert.ok(html.includes('data-testid="dm-privacy-card"'));
    assert.ok(html.includes('data-testid="settings-dm-privacy-group"'));
    for (const option of DM_PRIVACY_OPTIONS) {
      assert.ok(
        html.includes(
          `data-testid="settings-dm-privacy-option-${option.value}"`,
        ),
      );
    }
    assert.ok(html.includes('data-testid="settings-dm-read-receipts-switch"'));
    assert.ok(html.includes('谁可以向我发私信'));
    assert.ok(html.includes('发送已读回执'));

    const standaloneHtml = renderToStaticMarkup(
      React.createElement(DmPrivacyCard, {
        active: true,
        user,
      }),
    );
    assert.ok(standaloneHtml.includes('data-testid="dm-privacy-card"'));
  });

  it('broadcasts and subscribes to DM privacy updates scoped by userId', () => {
    const receivedA: DmPrivacyUpdatedDetail[] = [];
    const receivedB: DmPrivacyUpdatedDetail[] = [];

    const unsubA = subscribeDmPrivacyUpdated('user-a', (detail) => {
      receivedA.push(detail);
    });
    const unsubB = subscribeDmPrivacyUpdated('user-b', (detail) => {
      receivedB.push(detail);
    });

    broadcastDmPrivacyUpdated({
      userId: 'user-a',
      dmPolicy: 'following',
      dmReadReceipts: false,
    });

    assert.equal(dispatchedEvents.length, 1);
    assert.equal(dispatchedEvents[0]?.type, DM_PRIVACY_UPDATED_EVENT);
    assert.deepEqual(receivedA, [
      { userId: 'user-a', dmPolicy: 'following', dmReadReceipts: false },
    ]);
    assert.deepEqual(receivedB, []);

    unsubA();
    unsubB();
  });
});
