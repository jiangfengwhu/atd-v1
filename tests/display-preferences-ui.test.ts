import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import {
  DEFAULT_ALWAYS_EXPAND_CW,
  DEFAULT_CONFIRM_BEFORE_REPOST,
  DEFAULT_CONFIRM_BEFORE_UNFOLLOW,
  DEFAULT_LABEL_PREFERENCES,
  DEFAULT_MEDIA_DISPLAY_MODE,
  isValidMediaDisplayMode,
  normalizeMediaDisplayMode,
  resolvePostLabelAction,
  resolvePostLabelDisplay,
  shouldBlurMediaByDisplayMode,
  shouldBlurMediaWithSelfLabels,
} from '@shared/display-preferences';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ComposerContentWarningPanel } from '@/components/ComposerSecondaryPanels';
import {
  getProtectedThumbnailViewState,
  ProtectedSummaryText,
  ProtectedThumbnail,
} from '@/components/ContentProtectionPrimitives';
import { DisplayPreferencesCard } from '@/components/DisplayPreferencesCard';
import { PostCard } from '@/components/PostCard';
import { PostImagesGrid } from '@/components/PostImagesGrid';
import { QuickReplyPostPreview } from '@/components/QuickReplyDialog';
import { QuotedPostCard } from '@/components/QuotedPostCard';
import type { PostItem, QuotedPostSummary, UserProfile } from '@/lib/api';
import {
  DEFAULT_DISPLAY_PREFERENCES,
  DISPLAY_PREFERENCES_SYNC_EVENT,
  type DisplayPreferencesSyncDetail,
  getActiveDisplayPreferences,
  getCachedDisplayPreferences,
  getDisplayPreferencesStorageKey,
  parseCachedDisplayPreferences,
  resetDisplayPreferencesStateForTests,
  resolveDisplayPreferences,
  setCachedDisplayPreferences,
  syncActiveDisplayPreferencesUser,
  useConfirmBeforeRepost,
  useConfirmBeforeUnfollow,
  useDisplayPreferences,
} from '@/lib/displayPreferences';
import { resolveProfileMediaTile } from '@/lib/profile-media';

class MemoryStorage implements Storage {
  private store = new Map<string, string>();
  get length(): number {
    return this.store.size;
  }
  clear(): void {
    this.store.clear();
  }
  getItem(key: string): string | null {
    return this.store.has(key) ? (this.store.get(key) ?? null) : null;
  }
  key(index: number): string | null {
    return Array.from(this.store.keys())[index] ?? null;
  }
  removeItem(key: string): void {
    this.store.delete(key);
  }
  setItem(key: string, value: string): void {
    this.store.set(key, String(value));
  }
}

let storage: MemoryStorage;
let dispatchedEvents: CustomEvent<DisplayPreferencesSyncDetail>[];
const originalWindow = globalThis.window;

beforeEach(() => {
  storage = new MemoryStorage();
  dispatchedEvents = [];
  const listeners = new Map<string, Set<EventListener>>();

  const mockWindow = {
    localStorage: storage,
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
      dispatchedEvents.push(event as CustomEvent<DisplayPreferencesSyncDetail>);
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
  resetDisplayPreferencesStateForTests();
  syncActiveDisplayPreferencesUser(null);
});

afterEach(() => {
  resetDisplayPreferencesStateForTests();
  syncActiveDisplayPreferencesUser(null);
  Object.defineProperty(globalThis, 'window', {
    value: originalWindow,
    configurable: true,
    writable: true,
  });
});

function makePost(overrides: Partial<PostItem> = {}): PostItem {
  return {
    id: 'post-disp-1',
    content: '这是一条带有内容警告与图片的测试动态正文',
    imageUrl: 'https://example.com/photo.jpg',
    images: [{ url: 'https://example.com/photo.jpg', alt: '测试图片' }],
    tags: [],
    mentions: [],
    createdAt: '2026-12-25T10:00:00.000Z',
    updatedAt: '2026-12-25T10:00:00.000Z',
    editedAt: null,
    replyPolicy: 'everyone',
    canReply: true,
    viewsCount: 0,
    likesCount: 0,
    bookmarksCount: 0,
    commentsCount: 0,
    sharesCount: 0,
    repostsCount: 0,
    quotesCount: 0,
    likedByMe: false,
    bookmarkedByMe: false,
    repostedByMe: false,
    quotedPost: null,
    isPinned: false,
    isSensitive: false,
    contentWarning: '剧透预警',
    poll: null,
    author: {
      id: 'author-1',
      nickname: '测试作者',
      avatarSeed: 'seed-1',
      avatarUrl: '',
      isOfficial: false,
    },
    ...overrides,
  };
}

function makeQuotedPost(
  overrides: Partial<QuotedPostSummary> = {},
): QuotedPostSummary {
  return {
    id: 'quoted-disp-1',
    unavailable: false,
    content: '这是被引用动态的正文内容',
    imageUrl: 'https://example.com/quoted.jpg',
    images: [{ url: 'https://example.com/quoted.jpg', alt: '引用配图' }],
    tags: [],
    contentWarning: '',
    isSensitive: false,
    visibility: 'public',
    author: {
      id: 'author-quoted',
      nickname: '被引用作者',
      avatarSeed: 'seed-quoted',
      avatarUrl: '',
      isOfficial: false,
    },
    createdAt: '2026-12-25T08:00:00.000Z',
    editedAt: null,
    ...overrides,
  };
}

function makeUser(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    id: 'user-1',
    email: 'user1@example.com',
    nickname: '测试用户',
    avatarSeed: 'seed-u1',
    alwaysExpandCw: false,
    mediaDisplayMode: 'hide_sensitive',
    confirmBeforeUnfollow: false,
    confirmBeforeRepost: false,
    ...overrides,
  };
}

function ConfirmationHooksProbe({
  user,
  onRead,
}: {
  user?: UserProfile | null;
  onRead: (state: { unfollow: boolean; repost: boolean }) => void;
}) {
  const unfollow = useConfirmBeforeUnfollow(user);
  const repost = useConfirmBeforeRepost(user);
  onRead({ unfollow, repost });
  return React.createElement('span', null, `${unfollow}:${repost}`);
}

function GuestDisplayPrefsProbe({
  onRead,
}: {
  onRead: (prefs: ReturnType<typeof useDisplayPreferences>) => void;
}) {
  const prefs = useDisplayPreferences(null);
  onRead(prefs);
  return React.createElement('span', null, prefs.mediaDisplayMode);
}

describe('Shared display preferences helpers', () => {
  it('validates and normalizes mediaDisplayMode values safely', () => {
    assert.equal(DEFAULT_MEDIA_DISPLAY_MODE, 'hide_sensitive');
    assert.equal(DEFAULT_ALWAYS_EXPAND_CW, false);
    assert.equal(DEFAULT_CONFIRM_BEFORE_UNFOLLOW, false);
    assert.equal(DEFAULT_CONFIRM_BEFORE_REPOST, false);
    assert.equal(isValidMediaDisplayMode('hide_sensitive'), true);
    assert.equal(isValidMediaDisplayMode('show_all'), true);
    assert.equal(isValidMediaDisplayMode('hide_all'), true);
    assert.equal(isValidMediaDisplayMode('unknown'), false);
    assert.equal(isValidMediaDisplayMode(null), false);

    assert.equal(normalizeMediaDisplayMode('show_all'), 'show_all');
    assert.equal(normalizeMediaDisplayMode('hide_all'), 'hide_all');
    assert.equal(normalizeMediaDisplayMode('bad'), 'hide_sensitive');
    assert.equal(normalizeMediaDisplayMode(undefined), 'hide_sensitive');
  });

  it('computes media blur across all three display modes', () => {
    assert.equal(shouldBlurMediaByDisplayMode(true, 'hide_sensitive'), true);
    assert.equal(shouldBlurMediaByDisplayMode(false, 'hide_sensitive'), false);
    assert.equal(shouldBlurMediaByDisplayMode(true, 'show_all'), false);
    assert.equal(shouldBlurMediaByDisplayMode(false, 'show_all'), false);
    assert.equal(shouldBlurMediaByDisplayMode(true, 'hide_all'), true);
    assert.equal(shouldBlurMediaByDisplayMode(false, 'hide_all'), true);
  });
});

describe('Frontend displayPreferences cache, isolation, and sync', () => {
  it('falls back to guest defaults when unauthenticated and isolates cache per userId', () => {
    assert.deepEqual(
      resolveDisplayPreferences(null),
      DEFAULT_DISPLAY_PREFERENCES,
    );
    assert.deepEqual(getActiveDisplayPreferences(), {
      alwaysExpandCw: false,
      mediaDisplayMode: 'hide_sensitive',
      confirmBeforeUnfollow: false,
      confirmBeforeRepost: false,
      labelPreferences: DEFAULT_LABEL_PREFERENCES,
    });

    setCachedDisplayPreferences(
      {
        alwaysExpandCw: true,
        mediaDisplayMode: 'hide_all',
        confirmBeforeUnfollow: true,
        confirmBeforeRepost: false,
        labelPreferences: DEFAULT_LABEL_PREFERENCES,
      },
      'user-a',
    );
    assert.deepEqual(getCachedDisplayPreferences('user-a'), {
      alwaysExpandCw: true,
      mediaDisplayMode: 'hide_all',
      confirmBeforeUnfollow: true,
      confirmBeforeRepost: false,
      labelPreferences: DEFAULT_LABEL_PREFERENCES,
    });
    assert.equal(getCachedDisplayPreferences('user-b'), null);
    assert.equal(dispatchedEvents.length, 1);
    assert.equal(dispatchedEvents[0]?.type, DISPLAY_PREFERENCES_SYNC_EVENT);
    assert.deepEqual(dispatchedEvents[0]?.detail, {
      userId: 'user-a',
      alwaysExpandCw: true,
      mediaDisplayMode: 'hide_all',
      confirmBeforeUnfollow: true,
      confirmBeforeRepost: false,
      labelPreferences: DEFAULT_LABEL_PREFERENCES,
    });

    // Switching active user to user-b or guest must not leak user-a cache
    syncActiveDisplayPreferencesUser({
      id: 'user-a',
      alwaysExpandCw: true,
      mediaDisplayMode: 'hide_all',
      confirmBeforeUnfollow: true,
      confirmBeforeRepost: true,
    });
    assert.deepEqual(getActiveDisplayPreferences(), {
      alwaysExpandCw: true,
      mediaDisplayMode: 'hide_all',
      confirmBeforeUnfollow: true,
      confirmBeforeRepost: true,
      labelPreferences: DEFAULT_LABEL_PREFERENCES,
    });

    syncActiveDisplayPreferencesUser({ id: 'user-b' });
    assert.deepEqual(
      getActiveDisplayPreferences(),
      DEFAULT_DISPLAY_PREFERENCES,
    );

    syncActiveDisplayPreferencesUser(null);
    assert.deepEqual(
      getActiveDisplayPreferences(),
      DEFAULT_DISPLAY_PREFERENCES,
    );
  });

  it('normalizes corrupted or legacy localStorage payloads safely', () => {
    storage.setItem(
      getDisplayPreferencesStorageKey('user-corrupt'),
      JSON.stringify({
        alwaysExpandCw: 'not-a-bool',
        mediaDisplayMode: 'legacy_invalid',
        confirmBeforeUnfollow: 'yes',
        confirmBeforeRepost: 1,
      }),
    );
    assert.deepEqual(getCachedDisplayPreferences('user-corrupt'), {
      alwaysExpandCw: false,
      mediaDisplayMode: 'hide_sensitive',
      confirmBeforeUnfollow: false,
      confirmBeforeRepost: false,
      labelPreferences: DEFAULT_LABEL_PREFERENCES,
    });

    // Legacy cache missing the new confirmation fields falls back to false
    storage.setItem(
      getDisplayPreferencesStorageKey('user-legacy'),
      JSON.stringify({
        alwaysExpandCw: true,
        mediaDisplayMode: 'show_all',
      }),
    );
    assert.deepEqual(getCachedDisplayPreferences('user-legacy'), {
      alwaysExpandCw: true,
      mediaDisplayMode: 'show_all',
      confirmBeforeUnfollow: false,
      confirmBeforeRepost: false,
      labelPreferences: DEFAULT_LABEL_PREFERENCES,
    });
    assert.equal(parseCachedDisplayPreferences('{invalid-json'), null);
  });

  it('keeps snapshot reference unchanged and skips sync dispatch when default preferences hydrate across user switch', () => {
    const initialSnapshot = getActiveDisplayPreferences();
    assert.equal(initialSnapshot, DEFAULT_DISPLAY_PREFERENCES);
    dispatchedEvents.length = 0;

    // Hydrating a logged-in user with default preferences must not replace snapshot or dispatch sync event
    const hydrated = syncActiveDisplayPreferencesUser(
      makeUser({
        id: 'user-default-hydration',
        alwaysExpandCw: false,
        mediaDisplayMode: 'hide_sensitive',
      }),
    );
    assert.equal(hydrated, initialSnapshot);
    assert.equal(getActiveDisplayPreferences(), initialSnapshot);
    assert.equal(dispatchedEvents.length, 0);

    // Changing a field replaces the snapshot and dispatches once
    const updated = syncActiveDisplayPreferencesUser(
      makeUser({
        id: 'user-default-hydration',
        alwaysExpandCw: false,
        mediaDisplayMode: 'hide_all',
      }),
    );
    assert.notEqual(updated, initialSnapshot);
    assert.equal(getActiveDisplayPreferences(), updated);
    assert.equal(dispatchedEvents.length, 1);

    // Re-syncing identical values keeps the exact same snapshot reference and dispatches nothing
    const repeated = syncActiveDisplayPreferencesUser(
      makeUser({
        id: 'user-default-hydration',
        alwaysExpandCw: false,
        mediaDisplayMode: 'hide_all',
      }),
    );
    assert.equal(repeated, updated);
    assert.equal(dispatchedEvents.length, 1);
  });

  it('ignores null userId in setCached, respects emitEvent: false, and handles storage/CustomEvent sync when subscribed', () => {
    // 1. setCachedDisplayPreferences with null/undefined userId is a strict no-op
    dispatchedEvents.length = 0;
    setCachedDisplayPreferences(
      {
        alwaysExpandCw: true,
        mediaDisplayMode: 'show_all',
        confirmBeforeUnfollow: true,
        confirmBeforeRepost: true,
        labelPreferences: DEFAULT_LABEL_PREFERENCES,
      },
      null,
    );
    assert.equal(dispatchedEvents.length, 0);
    assert.equal(storage.length, 0);
    assert.equal(getActiveDisplayPreferences(), DEFAULT_DISPLAY_PREFERENCES);

    // 2. emitEvent: false persists cache without dispatching a sync event
    setCachedDisplayPreferences(
      {
        alwaysExpandCw: true,
        mediaDisplayMode: 'hide_all',
        confirmBeforeUnfollow: true,
        confirmBeforeRepost: false,
        labelPreferences: DEFAULT_LABEL_PREFERENCES,
      },
      'user-silent-disp',
      { emitEvent: false },
    );
    assert.equal(dispatchedEvents.length, 0);
    assert.deepEqual(getCachedDisplayPreferences('user-silent-disp'), {
      alwaysExpandCw: true,
      mediaDisplayMode: 'hide_all',
      confirmBeforeUnfollow: true,
      confirmBeforeRepost: false,
      labelPreferences: DEFAULT_LABEL_PREFERENCES,
    });

    // 3. Explicit null user hook returns DEFAULT_DISPLAY_PREFERENCES without leaking active user state
    syncActiveDisplayPreferencesUser(
      makeUser({
        id: 'user-active-disp',
        alwaysExpandCw: true,
        mediaDisplayMode: 'show_all',
        confirmBeforeUnfollow: true,
        confirmBeforeRepost: true,
      }),
    );
    assert.equal(getActiveDisplayPreferences().mediaDisplayMode, 'show_all');
    assert.equal(getActiveDisplayPreferences().confirmBeforeUnfollow, true);
    assert.equal(getActiveDisplayPreferences().confirmBeforeRepost, true);

    let activeConfirmState: { unfollow: boolean; repost: boolean } | null =
      null;
    const activeConfirmHtml = renderToStaticMarkup(
      React.createElement(ConfirmationHooksProbe, {
        onRead: (state) => {
          activeConfirmState = state;
        },
      }),
    );
    assert.equal(activeConfirmHtml, '<span>true:true</span>');
    assert.deepEqual(activeConfirmState, { unfollow: true, repost: true });

    let guestConfirmState: { unfollow: boolean; repost: boolean } | null = null;
    const guestConfirmHtml = renderToStaticMarkup(
      React.createElement(ConfirmationHooksProbe, {
        user: null,
        onRead: (state) => {
          guestConfirmState = state;
        },
      }),
    );
    assert.equal(guestConfirmHtml, '<span>false:false</span>');
    assert.deepEqual(guestConfirmState, { unfollow: false, repost: false });

    let observedGuestPrefs: ReturnType<typeof useDisplayPreferences> | null =
      null;
    const guestHtml = renderToStaticMarkup(
      React.createElement(GuestDisplayPrefsProbe, {
        onRead: (prefs) => {
          observedGuestPrefs = prefs;
        },
      }),
    );
    assert.equal(guestHtml, '<span>hide_sensitive</span>');
    assert.equal(observedGuestPrefs, DEFAULT_DISPLAY_PREFERENCES);

    // 4. Reset restores default active preferences
    resetDisplayPreferencesStateForTests();
    assert.equal(getActiveDisplayPreferences(), DEFAULT_DISPLAY_PREFERENCES);
  });

  it('degrades safely in SSR environments without window', () => {
    const savedWindow = globalThis.window;
    Object.defineProperty(globalThis, 'window', {
      value: undefined,
      configurable: true,
      writable: true,
    });
    try {
      resetDisplayPreferencesStateForTests();
      assert.equal(getActiveDisplayPreferences(), DEFAULT_DISPLAY_PREFERENCES);
      assert.deepEqual(
        resolveDisplayPreferences(makeUser({ mediaDisplayMode: 'show_all' })),
        {
          alwaysExpandCw: false,
          mediaDisplayMode: 'show_all',
          confirmBeforeUnfollow: false,
          confirmBeforeRepost: false,
          labelPreferences: DEFAULT_LABEL_PREFERENCES,
        },
      );
      const html = renderToStaticMarkup(
        React.createElement(PostImagesGrid, {
          images: [{ url: 'https://example.com/ssr.jpg', alt: 'SSR图片' }],
          fallbackAlt: '配图',
          variant: 'card',
          isSensitive: true,
        }),
      );
      assert.ok(html.includes('data-testid="sensitive-media-overlay"'));
    } finally {
      Object.defineProperty(globalThis, 'window', {
        value: savedWindow,
        configurable: true,
        writable: true,
      });
    }
  });
});

describe('DisplayPreferencesCard rendering', () => {
  it('renders selected media display mode, alwaysExpandCw, and confirmation dialog switch states', () => {
    const html = renderToStaticMarkup(
      React.createElement(DisplayPreferencesCard, {
        user: makeUser({
          alwaysExpandCw: true,
          mediaDisplayMode: 'hide_all',
          confirmBeforeUnfollow: true,
          confirmBeforeRepost: false,
        }),
      }),
    );

    assert.ok(html.includes('data-testid="display-preferences-card"'));
    assert.ok(
      html.includes('aria-pressed="true"') &&
        html.includes('data-testid="media-display-mode-hide_all"'),
    );
    assert.ok(html.includes('data-testid="always-expand-cw-switch"'));
    assert.ok(html.includes('始终展开内容警告（CW）'));
    assert.ok(html.includes('data-testid="confirm-before-unfollow-switch"'));
    assert.ok(html.includes('取消关注前弹窗确认'));
    assert.ok(html.includes('data-testid="confirm-before-repost-switch"'));
    assert.ok(html.includes('转发动态前弹窗确认'));
    assert.match(
      html,
      /data-testid="confirm-before-unfollow-switch"[^>]*aria-checked="true"|aria-checked="true"[^>]*data-testid="confirm-before-unfollow-switch"/,
    );
    assert.match(
      html,
      /data-testid="confirm-before-repost-switch"[^>]*aria-checked="false"|aria-checked="false"[^>]*data-testid="confirm-before-repost-switch"/,
    );
  });
});

describe('Content rendering components respect display preferences', () => {
  it('PostCard collapses CW by default, expands CW when alwaysExpandCw is true, and keeps muted words collapsed', () => {
    // Guest / default: CW collapsed
    const defaultHtml = renderToStaticMarkup(
      React.createElement(PostCard, {
        post: makePost(),
        onOpen: () => {},
        onToggleLike: () => {},
      }),
    );
    assert.ok(defaultHtml.includes('剧透预警'));
    assert.equal(
      defaultHtml.includes('这是一条带有内容警告与图片的测试动态正文'),
      false,
    );

    // alwaysExpandCw = true: CW expanded by default
    syncActiveDisplayPreferencesUser(
      makeUser({ alwaysExpandCw: true, mediaDisplayMode: 'hide_sensitive' }),
    );
    const expandedHtml = renderToStaticMarkup(
      React.createElement(PostCard, {
        post: makePost(),
        onOpen: () => {},
        onToggleLike: () => {},
      }),
    );
    assert.ok(expandedHtml.includes('剧透预警'));
    assert.ok(
      expandedHtml.includes('这是一条带有内容警告与图片的测试动态正文'),
    );

    // Muted-word post remains collapsed even when alwaysExpandCw is true
    const mutedHtml = renderToStaticMarkup(
      React.createElement(PostCard, {
        post: makePost({
          contentWarning: '',
          filteredBy: [{ ruleId: 'rule-1', keyword: '剧透', action: 'warn' }],
        }),
        onOpen: () => {},
        onToggleLike: () => {},
      }),
    );
    assert.ok(mutedHtml.includes('data-testid="muted-word-warning-banner"'));
    assert.equal(
      mutedHtml.includes('这是一条带有内容警告与图片的测试动态正文'),
      false,
    );
  });

  it('PostImagesGrid applies hide_sensitive, show_all, and hide_all with distinct prompt text', () => {
    const images = [{ url: 'https://example.com/a.jpg', alt: '风景图' }];

    // hide_sensitive: sensitive blurred, non-sensitive clear
    const sensitiveHideHtml = renderToStaticMarkup(
      React.createElement(PostImagesGrid, {
        images,
        fallbackAlt: '配图',
        variant: 'card',
        isSensitive: true,
        mediaDisplayMode: 'hide_sensitive',
      }),
    );
    assert.ok(
      sensitiveHideHtml.includes('data-testid="sensitive-media-overlay"'),
    );
    assert.ok(sensitiveHideHtml.includes('敏感内容，点击查看'));

    const normalHideSensHtml = renderToStaticMarkup(
      React.createElement(PostImagesGrid, {
        images,
        fallbackAlt: '配图',
        variant: 'card',
        isSensitive: false,
        mediaDisplayMode: 'hide_sensitive',
      }),
    );
    assert.equal(
      normalHideSensHtml.includes('data-testid="sensitive-media-overlay"'),
      false,
    );

    // show_all: sensitive NOT blurred
    const showAllHtml = renderToStaticMarkup(
      React.createElement(PostImagesGrid, {
        images,
        fallbackAlt: '配图',
        variant: 'card',
        isSensitive: true,
        mediaDisplayMode: 'show_all',
      }),
    );
    assert.equal(
      showAllHtml.includes('data-testid="sensitive-media-overlay"'),
      false,
    );

    // hide_all: non-sensitive blurred with preference-hidden prompt
    const hideAllNormalHtml = renderToStaticMarkup(
      React.createElement(PostImagesGrid, {
        images,
        fallbackAlt: '配图',
        variant: 'card',
        isSensitive: false,
        mediaDisplayMode: 'hide_all',
      }),
    );
    assert.ok(
      hideAllNormalHtml.includes('data-testid="sensitive-media-overlay"'),
    );
    assert.ok(hideAllNormalHtml.includes('已按偏好隐藏媒体，点击查看'));
  });

  it('QuotedPostCard shows CW + body when alwaysExpandCw is true and blurs thumbnails by mediaDisplayMode', () => {
    const cwQuote = makeQuotedPost({
      contentWarning: '引用剧透',
      isSensitive: false,
    });

    const collapsedHtml = renderToStaticMarkup(
      React.createElement(QuotedPostCard, {
        quotedPost: cwQuote,
        alwaysExpandCw: false,
        mediaDisplayMode: 'hide_sensitive',
      }),
    );
    assert.ok(collapsedHtml.includes('data-testid="quoted-post-cw"'));
    assert.equal(collapsedHtml.includes('这是被引用动态的正文内容'), false);

    const expandedHideAllHtml = renderToStaticMarkup(
      React.createElement(QuotedPostCard, {
        quotedPost: cwQuote,
        alwaysExpandCw: true,
        mediaDisplayMode: 'hide_all',
      }),
    );
    assert.ok(expandedHideAllHtml.includes('data-testid="quoted-post-cw"'));
    assert.ok(expandedHideAllHtml.includes('这是被引用动态的正文内容'));
    assert.ok(expandedHideAllHtml.includes('data-sensitive-blurred="true"'));

    const sensitiveShowAllHtml = renderToStaticMarkup(
      React.createElement(QuotedPostCard, {
        quotedPost: makeQuotedPost({ isSensitive: true }),
        alwaysExpandCw: false,
        mediaDisplayMode: 'show_all',
      }),
    );
    assert.ok(sensitiveShowAllHtml.includes('data-sensitive-blurred="false"'));
  });

  it('resolveProfileMediaTile and ProtectedThumbnail honor mediaDisplayMode and alwaysExpandCw', () => {
    const sensitivePost = makePost({ isSensitive: true, contentWarning: '' });
    const cwOnlyPost = makePost({
      isSensitive: false,
      contentWarning: '剧透警告',
    });
    const normalPost = makePost({ isSensitive: false, contentWarning: '' });

    assert.equal(
      resolveProfileMediaTile(sensitivePost, { mediaDisplayMode: 'show_all' })
        .isProtected,
      false,
    );
    assert.equal(
      resolveProfileMediaTile(normalPost, { mediaDisplayMode: 'hide_all' })
        .isProtected,
      true,
    );
    assert.equal(
      resolveProfileMediaTile(normalPost, { mediaDisplayMode: 'hide_all' })
        .warningLabel,
      '已按偏好隐藏媒体',
    );
    assert.equal(
      resolveProfileMediaTile(cwOnlyPost, {
        mediaDisplayMode: 'hide_sensitive',
        alwaysExpandCw: true,
      }).isProtected,
      false,
    );
    assert.equal(
      resolveProfileMediaTile(cwOnlyPost, {
        mediaDisplayMode: 'hide_sensitive',
        alwaysExpandCw: false,
      }).isProtected,
      true,
    );

    assert.equal(
      getProtectedThumbnailViewState({
        src: 'https://example.com/t.jpg',
        alt: '缩略图',
        isSensitive: true,
        hasContentWarning: false,
        mediaDisplayMode: 'show_all',
        failedSrc: null,
      }).shouldBlur,
      false,
    );
    assert.equal(
      getProtectedThumbnailViewState({
        src: 'https://example.com/t.jpg',
        alt: '缩略图',
        isSensitive: false,
        hasContentWarning: false,
        mediaDisplayMode: 'hide_all',
        failedSrc: null,
      }).shouldBlur,
      true,
    );

    const thumbHtml = renderToStaticMarkup(
      React.createElement(ProtectedThumbnail, {
        src: 'https://example.com/t.jpg',
        alt: '缩略图',
        isSensitive: false,
        hasContentWarning: true,
        mediaDisplayMode: 'hide_sensitive',
        alwaysExpandCw: true,
      }),
    );
    assert.ok(thumbHtml.includes('data-sensitive-blurred="false"'));
  });
});

describe('Structured post self-labels & per-category label preferences', () => {
  it('resolves strictest-wins action (hide > warn > show) and media blur rules', () => {
    assert.equal(resolvePostLabelAction([], DEFAULT_LABEL_PREFERENCES), null);
    assert.equal(
      resolvePostLabelAction(['spoiler'], { spoiler: 'show' }),
      'show',
    );
    assert.equal(
      resolvePostLabelAction(['spoiler', 'nudity'], {
        spoiler: 'show',
        nudity: 'warn',
      }),
      'warn',
    );
    assert.equal(
      resolvePostLabelAction(['spoiler', 'nudity', 'graphic_media'], {
        spoiler: 'show',
        nudity: 'warn',
        graphic_media: 'hide',
      }),
      'hide',
    );

    const display = resolvePostLabelDisplay(['spoiler', 'nudity'], {
      spoiler: 'show',
      nudity: 'warn',
    });
    assert.equal(display.action, 'warn');
    assert.deepEqual(display.warnedLabels, ['nudity']);
    assert.deepEqual(display.hiddenLabels, []);
    assert.equal(display.mediaAction, 'warn');

    // Reader set nudity=show -> does not blur even if isSensitive was auto-derived
    assert.equal(
      shouldBlurMediaWithSelfLabels({
        isSensitive: true,
        selfLabels: ['nudity'],
        mediaDisplayMode: 'hide_sensitive',
        labelPreferences: { nudity: 'show' },
      }),
      false,
    );
    // hide_all still blurs everything
    assert.equal(
      shouldBlurMediaWithSelfLabels({
        isSensitive: true,
        selfLabels: ['nudity'],
        mediaDisplayMode: 'hide_all',
        labelPreferences: { nudity: 'show' },
      }),
      true,
    );
    // Legacy post without media-sensitive selfLabels falls back to mediaDisplayMode
    assert.equal(
      shouldBlurMediaWithSelfLabels({
        isSensitive: true,
        selfLabels: [],
        mediaDisplayMode: 'hide_sensitive',
        labelPreferences: { nudity: 'show' },
      }),
      true,
    );
  });

  it('renders 3-state label preference controls in DisplayPreferencesCard and chips in ComposerContentWarningPanel', () => {
    const settingsHtml = renderToStaticMarkup(
      React.createElement(DisplayPreferencesCard, {
        user: makeUser({
          labelPreferences: {
            spoiler: 'hide',
            nudity: 'show',
            sexual: 'warn',
            graphic_media: 'warn',
          },
        }),
      }),
    );
    assert.ok(settingsHtml.includes('data-testid="label-preferences-section"'));
    assert.ok(settingsHtml.includes('data-testid="label-pref-spoiler-hide"'));
    assert.ok(settingsHtml.includes('data-testid="label-pref-nudity-show"'));
    assert.match(
      settingsHtml,
      /data-testid="label-pref-spoiler-hide"[^>]*aria-pressed="true"|aria-pressed="true"[^>]*data-testid="label-pref-spoiler-hide"/,
    );

    const composerHtml = renderToStaticMarkup(
      React.createElement(ComposerContentWarningPanel, {
        inputId: 'cw-test',
        contentWarning: '',
        selfLabels: ['spoiler', 'nudity'],
        submitting: false,
        onChange: () => {},
        onToggleSelfLabel: () => {},
      }),
    );
    assert.ok(
      composerHtml.includes('data-testid="composer-self-labels-group"'),
    );
    assert.ok(
      composerHtml.includes('data-testid="composer-self-label-spoiler"'),
    );
    assert.ok(composerHtml.includes('已选 2 项'));
  });

  it('PostCard, PostImagesGrid, QuotedPostCard, and resolveProfileMediaTile honor hide / warn / show and muted-word precedence', () => {
    const spoilerPost = makePost({
      contentWarning: '',
      selfLabels: ['spoiler'],
      content: '这是一段大结局剧透正文',
    });

    // 1. hide -> renders compact placeholder without body
    syncActiveDisplayPreferencesUser(
      makeUser({
        labelPreferences: {
          ...DEFAULT_LABEL_PREFERENCES,
          spoiler: 'hide',
        },
      }),
    );
    const hiddenHtml = renderToStaticMarkup(
      React.createElement(PostCard, {
        post: spoilerPost,
        onOpen: () => {},
        onToggleLike: () => {},
      }),
    );
    assert.ok(hiddenHtml.includes('data-testid="post-label-hidden-card"'));
    assert.equal(hiddenHtml.includes('这是一段大结局剧透正文'), false);

    // Muted words take priority over self-label hide
    const mutedAndHiddenHtml = renderToStaticMarkup(
      React.createElement(PostCard, {
        post: {
          ...spoilerPost,
          filteredBy: [{ ruleId: 'r1', keyword: '结局', action: 'warn' }],
        },
        onOpen: () => {},
        onToggleLike: () => {},
      }),
    );
    assert.ok(
      mutedAndHiddenHtml.includes('data-testid="muted-word-warning-banner"'),
    );
    assert.equal(
      mutedAndHiddenHtml.includes('data-testid="post-label-hidden-card"'),
      false,
    );

    // 2. warn -> collapses behind warning banner with label text even if alwaysExpandCw is true
    syncActiveDisplayPreferencesUser(
      makeUser({
        alwaysExpandCw: true,
        labelPreferences: {
          ...DEFAULT_LABEL_PREFERENCES,
          spoiler: 'warn',
        },
      }),
    );
    const warnedHtml = renderToStaticMarkup(
      React.createElement(PostCard, {
        post: spoilerPost,
        onOpen: () => {},
        onToggleLike: () => {},
      }),
    );
    assert.ok(warnedHtml.includes('剧透'));
    assert.equal(warnedHtml.includes('这是一段大结局剧透正文'), false);

    // 3. show -> displays body directly
    syncActiveDisplayPreferencesUser(
      makeUser({
        labelPreferences: {
          ...DEFAULT_LABEL_PREFERENCES,
          spoiler: 'show',
        },
      }),
    );
    const shownHtml = renderToStaticMarkup(
      React.createElement(PostCard, {
        post: spoilerPost,
        onOpen: () => {},
        onToggleLike: () => {},
      }),
    );
    assert.ok(shownHtml.includes('这是一段大结局剧透正文'));

    // 4. PostImagesGrid: nudity=show unblurs auto-derived isSensitive; nudity=warn blurs with label text
    const images = [{ url: 'https://example.com/art.jpg', alt: '艺术图' }];
    const imgShowHtml = renderToStaticMarkup(
      React.createElement(PostImagesGrid, {
        images,
        fallbackAlt: '配图',
        variant: 'card',
        isSensitive: true,
        selfLabels: ['nudity'],
        mediaDisplayMode: 'hide_sensitive',
        labelPreferences: { ...DEFAULT_LABEL_PREFERENCES, nudity: 'show' },
      }),
    );
    assert.equal(
      imgShowHtml.includes('data-testid="sensitive-media-overlay"'),
      false,
    );

    const imgWarnHtml = renderToStaticMarkup(
      React.createElement(PostImagesGrid, {
        images,
        fallbackAlt: '配图',
        variant: 'card',
        isSensitive: true,
        selfLabels: ['nudity'],
        mediaDisplayMode: 'hide_sensitive',
        labelPreferences: { ...DEFAULT_LABEL_PREFERENCES, nudity: 'warn' },
      }),
    );
    assert.ok(imgWarnHtml.includes('data-hide-reason="self_label"'));
    assert.ok(imgWarnHtml.includes('裸露'));

    // 5. QuotedPostCard: hide renders compact placeholder; warn collapses with banner
    const quotedHiddenHtml = renderToStaticMarkup(
      React.createElement(QuotedPostCard, {
        quotedPost: makeQuotedPost({ selfLabels: ['graphic_media'] }),
        labelPreferences: {
          ...DEFAULT_LABEL_PREFERENCES,
          graphic_media: 'hide',
        },
      }),
    );
    assert.ok(
      quotedHiddenHtml.includes('data-testid="quoted-post-label-hidden"'),
    );
    assert.equal(quotedHiddenHtml.includes('这是被引用动态的正文内容'), false);

    // 6. resolveProfileMediaTile: hide sets isHiddenByLabel; show unprotects
    const hiddenTile = resolveProfileMediaTile(
      makePost({
        contentWarning: '',
        isSensitive: true,
        selfLabels: ['sexual'],
      }),
      {
        mediaDisplayMode: 'hide_sensitive',
        labelPreferences: { ...DEFAULT_LABEL_PREFERENCES, sexual: 'hide' },
      },
    );
    assert.equal(hiddenTile.isHiddenByLabel, true);
    assert.equal(hiddenTile.isProtected, true);

    const shownTile = resolveProfileMediaTile(
      makePost({
        contentWarning: '',
        isSensitive: true,
        selfLabels: ['sexual'],
      }),
      {
        mediaDisplayMode: 'hide_sensitive',
        labelPreferences: { ...DEFAULT_LABEL_PREFERENCES, sexual: 'show' },
      },
    );
    assert.equal(shownTile.isHiddenByLabel, false);
    assert.equal(shownTile.isProtected, false);
  });

  it('ProtectedSummaryText and ProtectedThumbnail honor selfLabels across warn, hide, and show preferences', () => {
    // 1. ProtectedSummaryText: spoiler with warn -> warning badge without leaking text
    const warnHtml = renderToStaticMarkup(
      React.createElement(ProtectedSummaryText, {
        text: '绝密剧透正文',
        selfLabels: ['spoiler'],
        labelPreferences: { ...DEFAULT_LABEL_PREFERENCES, spoiler: 'warn' },
        variant: 'box',
      }),
    );
    assert.ok(warnHtml.includes('data-testid="protected-summary-cw"'));
    assert.ok(warnHtml.includes('内容提示：'));
    assert.ok(warnHtml.includes('剧透内容'));
    assert.equal(warnHtml.includes('绝密剧透正文'), false);

    // 2. ProtectedSummaryText: spoiler with hide -> hidden placeholder
    const hideHtml = renderToStaticMarkup(
      React.createElement(ProtectedSummaryText, {
        text: '绝密剧透正文',
        selfLabels: ['spoiler'],
        labelPreferences: { ...DEFAULT_LABEL_PREFERENCES, spoiler: 'hide' },
        variant: 'inline',
      }),
    );
    assert.ok(
      hideHtml.includes('data-testid="protected-summary-label-hidden"'),
    );
    assert.ok(hideHtml.includes('已按偏好隐藏：剧透'));
    assert.equal(hideHtml.includes('绝密剧透正文'), false);

    // 3. ProtectedSummaryText: spoiler with show -> renders text directly
    const showHtml = renderToStaticMarkup(
      React.createElement(ProtectedSummaryText, {
        text: '可见的剧情讨论标题',
        selfLabels: ['spoiler'],
        labelPreferences: { ...DEFAULT_LABEL_PREFERENCES, spoiler: 'show' },
      }),
    );
    assert.ok(showHtml.includes('可见的剧情讨论标题'));
    assert.equal(showHtml.includes('protected-summary-cw'), false);

    // 4. ProtectedSummaryText: combined contentWarning + selfLabels keeps custom warning cleanly
    const combinedHtml = renderToStaticMarkup(
      React.createElement(ProtectedSummaryText, {
        text: '绝密剧透正文',
        contentWarning: '第 10 集大结局',
        selfLabels: ['spoiler'],
        labelPreferences: { ...DEFAULT_LABEL_PREFERENCES, spoiler: 'warn' },
      }),
    );
    assert.ok(combinedHtml.includes('内容警告：'));
    assert.ok(combinedHtml.includes('第 10 集大结局'));
    assert.equal(combinedHtml.includes('内容提示：'), false);

    // 5. getProtectedThumbnailViewState & ProtectedThumbnail with spoiler selfLabel
    assert.equal(
      getProtectedThumbnailViewState({
        src: 'https://example.com/spoiler.jpg',
        alt: '剧透截图',
        isSensitive: false,
        hasContentWarning: false,
        selfLabels: ['spoiler'],
        mediaDisplayMode: 'hide_sensitive',
        labelPreferences: { ...DEFAULT_LABEL_PREFERENCES, spoiler: 'warn' },
        failedSrc: null,
      }).shouldBlur,
      true,
    );
    assert.equal(
      getProtectedThumbnailViewState({
        src: 'https://example.com/spoiler.jpg',
        alt: '剧透截图',
        isSensitive: false,
        hasContentWarning: false,
        selfLabels: ['spoiler'],
        mediaDisplayMode: 'hide_sensitive',
        labelPreferences: { ...DEFAULT_LABEL_PREFERENCES, spoiler: 'show' },
        failedSrc: null,
      }).shouldBlur,
      false,
    );

    const spoilerThumbWarnHtml = renderToStaticMarkup(
      React.createElement(ProtectedThumbnail, {
        src: 'https://example.com/spoiler.jpg',
        alt: '剧透截图',
        isSensitive: false,
        hasContentWarning: false,
        selfLabels: ['spoiler'],
        labelPreferences: { ...DEFAULT_LABEL_PREFERENCES, spoiler: 'warn' },
      }),
    );
    assert.ok(spoilerThumbWarnHtml.includes('data-sensitive-blurred="true"'));
  });

  it('QuickReplyPostPreview enforces warn (collapse/expand), hide, and show for self-labeled posts', () => {
    const spoilerPost = makePost({
      content: '快速回复弹窗里的绝密剧透正文',
      contentWarning: '',
      isSensitive: false,
      selfLabels: ['spoiler'],
      imageUrl: 'https://example.com/quick-spoiler.jpg',
      images: [{ url: 'https://example.com/quick-spoiler.jpg', alt: '剧透图' }],
    });

    // 1. spoiler=warn, collapsed: hides raw text, shows toggle, blurs thumbnail
    const warnCollapsedHtml = renderToStaticMarkup(
      React.createElement(QuickReplyPostPreview, {
        post: spoilerPost,
        expanded: false,
        onToggleExpanded: () => {},
        labelPreferences: { ...DEFAULT_LABEL_PREFERENCES, spoiler: 'warn' },
      }),
    );
    assert.ok(
      warnCollapsedHtml.includes('data-testid="quick-reply-cw-summary"'),
    );
    assert.ok(warnCollapsedHtml.includes('内容提示：'));
    assert.ok(warnCollapsedHtml.includes('剧透内容'));
    assert.ok(
      warnCollapsedHtml.includes('data-testid="quick-reply-preview-toggle"'),
    );
    assert.ok(warnCollapsedHtml.includes('展开查看'));
    assert.equal(warnCollapsedHtml.includes('绝密剧透正文'), false);
    assert.ok(warnCollapsedHtml.includes('data-sensitive-blurred="true"'));

    // 2. spoiler=warn, expanded: reveals text and unblurs spoiler thumbnail
    const warnExpandedHtml = renderToStaticMarkup(
      React.createElement(QuickReplyPostPreview, {
        post: spoilerPost,
        expanded: true,
        onToggleExpanded: () => {},
        labelPreferences: { ...DEFAULT_LABEL_PREFERENCES, spoiler: 'warn' },
      }),
    );
    assert.ok(warnExpandedHtml.includes('绝密剧透正文'));
    assert.ok(warnExpandedHtml.includes('收起'));
    assert.ok(warnExpandedHtml.includes('data-sensitive-blurred="false"'));

    // 3. spoiler=hide: hides both text and thumbnail and displays reason
    const hideHtml = renderToStaticMarkup(
      React.createElement(QuickReplyPostPreview, {
        post: spoilerPost,
        expanded: false,
        onToggleExpanded: () => {},
        labelPreferences: { ...DEFAULT_LABEL_PREFERENCES, spoiler: 'hide' },
      }),
    );
    assert.ok(hideHtml.includes('data-testid="quick-reply-label-hidden"'));
    assert.ok(hideHtml.includes('剧透'));
    assert.equal(hideHtml.includes('绝密剧透正文'), false);
    assert.equal(hideHtml.includes('quick-reply-post-thumbnail'), false);

    // 4. spoiler=show: shows text directly and keeps thumbnail unblurred
    const showHtml = renderToStaticMarkup(
      React.createElement(QuickReplyPostPreview, {
        post: spoilerPost,
        expanded: false,
        onToggleExpanded: () => {},
        labelPreferences: { ...DEFAULT_LABEL_PREFERENCES, spoiler: 'show' },
      }),
    );
    assert.ok(showHtml.includes('绝密剧透正文'));
    assert.equal(showHtml.includes('quick-reply-cw-summary'), false);
    assert.ok(showHtml.includes('data-sensitive-blurred="false"'));

    // 5. Combined free-text contentWarning + selfLabels keeps custom CW without duplicate notice
    const combinedPost = makePost({
      content: '剧透正文内容',
      contentWarning: '最终话剧情警告',
      isSensitive: false,
      selfLabels: ['spoiler'],
    });
    const combinedHtml = renderToStaticMarkup(
      React.createElement(QuickReplyPostPreview, {
        post: combinedPost,
        expanded: false,
        onToggleExpanded: () => {},
        labelPreferences: { ...DEFAULT_LABEL_PREFERENCES, spoiler: 'warn' },
      }),
    );
    assert.ok(combinedHtml.includes('内容警告：'));
    assert.ok(combinedHtml.includes('最终话剧情警告'));
    assert.equal(combinedHtml.includes('内容提示：'), false);
    assert.equal(combinedHtml.includes('剧透正文内容'), false);
  });
});
