import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import {
  DEFAULT_AUTOPLAY_GIFS,
  DEFAULT_REDUCE_MOTION,
  isValidReduceMotionPreference,
  normalizeAutoplayGifs,
  normalizeReduceMotionPreference,
} from '@shared/accessibility-preferences';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AccessibilityPreferencesCard } from '@/components/AccessibilityPreferencesCard';
import { GifAwareImage } from '@/components/GifAwareImage';
import { PostImagesGrid } from '@/components/PostImagesGrid';
import { QuotedPostCard } from '@/components/QuotedPostCard';
import {
  ACCESSIBILITY_PREFERENCES_SYNC_EVENT,
  type AccessibilityPreferencesSyncDetail,
  applyReduceMotionAttribute,
  DEFAULT_ACCESSIBILITY_PREFERENCES,
  getActiveAccessibilityPreferences,
  getBootCachedAccessibilityPreferences,
  getCachedAccessibilityPreferences,
  isReduceMotionEnabled,
  resetAccessibilityPreferencesStateForTests,
  resolveAccessibilityPreferences,
  resolveEffectiveReduceMotion,
  setCachedAccessibilityPreferences,
  syncActiveAccessibilityPreferencesUser,
} from '@/lib/accessibilityPreferences';
import type { UserProfile } from '@/lib/api';
import {
  detectGifUrl,
  drawGifFirstFrameToCanvas,
  getCachedGifDetection,
  isGifUrlByPattern,
  resetGifDetectionCacheForTests,
  shouldProbeGifContentType,
} from '@/lib/gifMedia';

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
let dispatchedEvents: CustomEvent<AccessibilityPreferencesSyncDetail>[];
let mockSystemReducedMotion = false;
let mockDataset: Record<string, string | undefined>;
const originalWindow = globalThis.window;
const originalDocument = globalThis.document;

beforeEach(() => {
  storage = new MemoryStorage();
  dispatchedEvents = [];
  mockSystemReducedMotion = false;
  mockDataset = {};
  const listeners = new Map<string, Set<EventListener>>();

  const mockWindow = {
    location: { origin: 'http://localhost:8787' },
    localStorage: storage,
    matchMedia(query: string) {
      return {
        matches:
          query === '(prefers-reduced-motion: reduce)'
            ? mockSystemReducedMotion
            : false,
        media: query,
        addEventListener() {},
        removeEventListener() {},
        addListener() {},
        removeListener() {},
      };
    },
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
      dispatchedEvents.push(
        event as CustomEvent<AccessibilityPreferencesSyncDetail>,
      );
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
  Object.defineProperty(globalThis, 'document', {
    value: {
      documentElement: {
        dataset: mockDataset,
      },
    },
    configurable: true,
    writable: true,
  });

  resetAccessibilityPreferencesStateForTests();
  resetGifDetectionCacheForTests();
});

afterEach(() => {
  resetAccessibilityPreferencesStateForTests();
  resetGifDetectionCacheForTests();
  Object.defineProperty(globalThis, 'window', {
    value: originalWindow,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, 'document', {
    value: originalDocument,
    configurable: true,
    writable: true,
  });
});

function makeUser(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    id: 'user-a11y-1',
    email: 'a11y@example.com',
    nickname: '无障碍测试用户',
    avatarSeed: 'seed-a11y',
    requireAltText: false,
    autoplayGifs: true,
    reduceMotion: 'system',
    ...overrides,
  };
}

describe('Shared accessibility preference helpers', () => {
  it('validates and normalizes reduceMotion and autoplayGifs', () => {
    assert.equal(DEFAULT_AUTOPLAY_GIFS, true);
    assert.equal(DEFAULT_REDUCE_MOTION, 'system');

    assert.equal(isValidReduceMotionPreference('system'), true);
    assert.equal(isValidReduceMotionPreference('on'), true);
    assert.equal(isValidReduceMotionPreference('off'), true);
    assert.equal(isValidReduceMotionPreference('invalid'), false);
    assert.equal(isValidReduceMotionPreference(null), false);

    assert.equal(normalizeReduceMotionPreference('on'), 'on');
    assert.equal(normalizeReduceMotionPreference('off'), 'off');
    assert.equal(normalizeReduceMotionPreference('other'), 'system');
    assert.equal(normalizeReduceMotionPreference(undefined), 'system');

    assert.equal(normalizeAutoplayGifs(undefined), true);
    assert.equal(normalizeAutoplayGifs(null), true);
    assert.equal(normalizeAutoplayGifs(1), true);
    assert.equal(normalizeAutoplayGifs(0), false);
    assert.equal(normalizeAutoplayGifs(false), false);
  });
});

describe('Frontend accessibility preferences sync & reduced motion resolution', () => {
  it('resolves effective reduced motion for system, on, and off', () => {
    assert.equal(resolveEffectiveReduceMotion('on', false), true);
    assert.equal(resolveEffectiveReduceMotion('on', true), true);
    assert.equal(resolveEffectiveReduceMotion('off', false), false);
    assert.equal(resolveEffectiveReduceMotion('off', true), false);
    assert.equal(resolveEffectiveReduceMotion('system', false), false);
    assert.equal(resolveEffectiveReduceMotion('system', true), true);

    mockSystemReducedMotion = true;
    assert.equal(resolveEffectiveReduceMotion('system'), true);
    assert.equal(resolveEffectiveReduceMotion('off'), false);
  });

  it('persists preferences to localStorage, syncs active user, and updates data-reduce-motion', () => {
    assert.deepEqual(
      getActiveAccessibilityPreferences(),
      DEFAULT_ACCESSIBILITY_PREFERENCES,
    );

    const user = makeUser({
      requireAltText: true,
      autoplayGifs: false,
      reduceMotion: 'on',
    });
    const synced = syncActiveAccessibilityPreferencesUser(user);
    assert.deepEqual(synced, {
      requireAltText: true,
      autoplayGifs: false,
      reduceMotion: 'on',
    });
    assert.deepEqual(getCachedAccessibilityPreferences(user.id), synced);
    assert.deepEqual(getBootCachedAccessibilityPreferences(), synced);
    assert.equal(
      dispatchedEvents.some(
        (ev) => ev.type === ACCESSIBILITY_PREFERENCES_SYNC_EVENT,
      ),
      true,
    );

    applyReduceMotionAttribute(true);
    assert.equal(mockDataset.reduceMotion, 'true');
    assert.equal(isReduceMotionEnabled(), true);

    applyReduceMotionAttribute(false);
    assert.equal(mockDataset.reduceMotion, 'false');
    assert.equal(isReduceMotionEnabled(), false);

    // Explicit argument overrides DOM attribute
    assert.equal(isReduceMotionEnabled('on'), true);
    assert.equal(isReduceMotionEnabled('off'), false);
  });

  it('supports guest localStorage persistence when no user is logged in', () => {
    setCachedAccessibilityPreferences(
      {
        requireAltText: false,
        autoplayGifs: false,
        reduceMotion: 'on',
      },
      null,
    );
    assert.deepEqual(resolveAccessibilityPreferences(null), {
      requireAltText: false,
      autoplayGifs: false,
      reduceMotion: 'on',
    });
  });

  it('renders all three preference controls in AccessibilityPreferencesCard', () => {
    const html = renderToStaticMarkup(
      React.createElement(AccessibilityPreferencesCard, {
        user: makeUser({
          requireAltText: true,
          autoplayGifs: false,
          reduceMotion: 'on',
        }),
      }),
    );

    assert.match(html, /data-testid="require-alt-text-switch"/);
    assert.match(html, /data-testid="autoplay-gifs-switch"/);
    assert.match(html, /data-testid="reduce-motion-group"/);
    assert.match(html, /data-testid="reduce-motion-system"/);
    assert.match(html, /data-testid="reduce-motion-on"/);
    assert.match(html, /data-testid="reduce-motion-off"/);
    assert.match(html, /自动播放 GIF 动图/);
    assert.match(html, /全站图片与缩略图中的 GIF/);
    assert.match(html, /减弱界面动画/);
  });
});

describe('GIF detection, Canvas first-frame drawing & PostImagesGrid controls', () => {
  it('identifies GIF URLs by pattern and probes /api/uploads/:id via HEAD with caching', async () => {
    assert.equal(isGifUrlByPattern('https://cdn.example.com/funny.gif'), true);
    assert.equal(
      isGifUrlByPattern('https://cdn.example.com/funny.GIF?w=400#top'),
      true,
    );
    assert.equal(
      isGifUrlByPattern('data:image/gif;base64,R0lGODlhAQABAIAAAP///wAA'),
      true,
    );
    assert.equal(isGifUrlByPattern('https://cdn.example.com/photo.jpg'), false);
    assert.equal(isGifUrlByPattern('/api/uploads/abc123'), false);

    assert.equal(shouldProbeGifContentType('/api/uploads/abc123'), true);
    assert.equal(
      shouldProbeGifContentType('/api/uploads/abc123?_retry=1'),
      true,
    );
    assert.equal(
      shouldProbeGifContentType('http://localhost:8787/api/uploads/abc123'),
      true,
    );
    assert.equal(shouldProbeGifContentType('/api/uploads/abc123.png'), false);
    assert.equal(shouldProbeGifContentType('/api/uploads/abc123.jpg'), false);
    assert.equal(shouldProbeGifContentType('/api/uploads/abc123.jpeg'), false);
    assert.equal(shouldProbeGifContentType('/api/uploads/abc123.webp'), false);
    assert.equal(shouldProbeGifContentType('/api/uploads/abc123.gif'), false);
    assert.equal(
      shouldProbeGifContentType('/api/uploads/abc123.png?_retry=1'),
      false,
    );
    assert.equal(
      shouldProbeGifContentType('http://localhost:8787/api/uploads/abc123.jpg'),
      false,
    );
    assert.equal(
      shouldProbeGifContentType('https://external.example.com/api/uploads/1'),
      false,
    );

    let headCalls = 0;
    const mockFetch = (async () => {
      headCalls += 1;
      return new Response(null, {
        status: 200,
        headers: { 'Content-Type': 'image/gif' },
      });
    }) as unknown as typeof fetch;

    // Extensioned upload paths must never trigger HEAD fetch
    assert.equal(
      await detectGifUrl('/api/uploads/pic001.png', mockFetch),
      false,
    );
    assert.equal(
      await detectGifUrl('/api/uploads/pic002.jpg', mockFetch),
      false,
    );
    assert.equal(
      await detectGifUrl('/api/uploads/pic003.webp', mockFetch),
      false,
    );
    assert.equal(
      await detectGifUrl('/api/uploads/anim004.gif', mockFetch),
      true,
    );
    assert.equal(headCalls, 0);

    const first = await detectGifUrl('/api/uploads/gif123', mockFetch);
    const second = await detectGifUrl(
      '/api/uploads/gif123?_retry=1',
      mockFetch,
    );
    assert.equal(first, true);
    assert.equal(second, true);
    assert.equal(headCalls, 1);
    assert.equal(getCachedGifDetection('/api/uploads/gif123'), true);
  });

  it('draws first frame to canvas and safely handles SecurityError fallback', () => {
    let drew = false;
    const mockImg = {
      naturalWidth: 120,
      naturalHeight: 80,
    } as HTMLImageElement;
    const okCanvas = {
      width: 0,
      height: 0,
      getContext() {
        return {
          clearRect() {},
          drawImage() {
            drew = true;
          },
        };
      },
    } as unknown as HTMLCanvasElement;

    const okResult = drawGifFirstFrameToCanvas(mockImg, okCanvas);
    assert.deepEqual(okResult, { ok: true });
    assert.equal(drew, true);
    assert.equal(okCanvas.width, 120);
    assert.equal(okCanvas.height, 80);

    const securityErrCanvas = {
      width: 0,
      height: 0,
      getContext() {
        return {
          clearRect() {},
          drawImage() {
            const err = new Error('Tainted canvas');
            err.name = 'SecurityError';
            throw err;
          },
        };
      },
    } as unknown as HTMLCanvasElement;

    const fallbackResult = drawGifFirstFrameToCanvas(
      mockImg,
      securityErrCanvas,
    );
    assert.deepEqual(fallbackResult, { ok: false, securityError: true });
  });

  it('renders GIF play/pause button respecting autoplayGifs and reduceMotion without affecting static or blurred images', () => {
    // 1. Default autoplayGifs=true -> GIF toggle has aria-pressed="true"
    syncActiveAccessibilityPreferencesUser(
      makeUser({ autoplayGifs: true, reduceMotion: 'off' }),
    );
    const autoplayHtml = renderToStaticMarkup(
      React.createElement(PostImagesGrid, {
        images: [{ url: 'https://example.com/wave.gif', alt: '招手动画' }],
        fallbackAlt: '动态配图',
        variant: 'card',
      }),
    );
    assert.match(autoplayHtml, /data-testid="gif-play-toggle"/);
    assert.match(autoplayHtml, /aria-pressed="true"/);
    assert.match(autoplayHtml, /data-testid="image-alt-badge"/);

    // 2. autoplayGifs=false -> GIF toggle starts paused (aria-pressed="false")
    syncActiveAccessibilityPreferencesUser(
      makeUser({ autoplayGifs: false, reduceMotion: 'off' }),
    );
    const pausedHtml = renderToStaticMarkup(
      React.createElement(PostImagesGrid, {
        images: [{ url: 'https://example.com/wave.gif', alt: '招手动画' }],
        fallbackAlt: '动态配图',
        variant: 'card',
      }),
    );
    assert.match(pausedHtml, /data-testid="gif-play-toggle"/);
    assert.match(pausedHtml, /aria-pressed="false"/);
    assert.match(pausedHtml, /播放 GIF 动图/);

    // 3. reduceMotion='on' also pauses GIFs even if autoplayGifs=true
    syncActiveAccessibilityPreferencesUser(
      makeUser({ autoplayGifs: true, reduceMotion: 'on' }),
    );
    const reducedMotionHtml = renderToStaticMarkup(
      React.createElement(PostImagesGrid, {
        images: [{ url: 'https://example.com/wave.gif', alt: '' }],
        fallbackAlt: '动态配图',
        variant: 'card',
      }),
    );
    assert.match(reducedMotionHtml, /data-testid="gif-play-toggle"/);
    assert.match(reducedMotionHtml, /aria-pressed="false"/);

    // 4. Static PNG image does NOT show GIF toggle
    const staticHtml = renderToStaticMarkup(
      React.createElement(PostImagesGrid, {
        images: [{ url: 'https://example.com/photo.png', alt: '静态图' }],
        fallbackAlt: '动态配图',
        variant: 'card',
      }),
    );
    assert.doesNotMatch(staticHtml, /data-testid="gif-play-toggle"/);
    assert.match(staticHtml, /data-testid="image-alt-badge"/);

    // 5. Sensitive blurred GIF hides GIF toggle until unblurred
    const blurredGifHtml = renderToStaticMarkup(
      React.createElement(PostImagesGrid, {
        images: [{ url: 'https://example.com/wave.gif', alt: '敏感动图' }],
        fallbackAlt: '动态配图',
        variant: 'card',
        isSensitive: true,
        mediaDisplayMode: 'hide_sensitive',
      }),
    );
    assert.doesNotMatch(blurredGifHtml, /data-testid="gif-play-toggle"/);
  });

  it('renders GifAwareImage respecting autoplay preferences, blur styling, and non-GIF zero-overhead path', () => {
    // 1. Paused GIF with showGifBadge -> renders badge, no canvas before load
    syncActiveAccessibilityPreferencesUser(
      makeUser({ autoplayGifs: false, reduceMotion: 'off' }),
    );
    const pausedGifHtml = renderToStaticMarkup(
      React.createElement(GifAwareImage, {
        src: 'https://example.com/dance.gif',
        alt: '跳舞动图',
        showGifBadge: true,
        gifBadgeTestId: 'profile-media-gif-badge',
        className: 'h-full w-full object-cover',
      }),
    );
    assert.match(pausedGifHtml, /data-testid="profile-media-gif-badge"/);
    assert.doesNotMatch(pausedGifHtml, /<canvas/);

    // 2. Blurred paused GIF -> applies blur classes and hides badge
    const blurredGifHtml = renderToStaticMarkup(
      React.createElement(GifAwareImage, {
        src: 'https://example.com/dance.gif',
        alt: '敏感动图',
        isBlurred: true,
        blurClassName: 'scale-110 blur-xl',
        showGifBadge: true,
        gifBadgeTestId: 'profile-media-gif-badge',
        className: 'h-full w-full object-cover',
      }),
    );
    assert.match(blurredGifHtml, /scale-110 blur-xl/);
    assert.doesNotMatch(
      blurredGifHtml,
      /data-testid="profile-media-gif-badge"/,
    );

    // 3. Autoplay enabled + reduceMotion off -> hides paused badge
    syncActiveAccessibilityPreferencesUser(
      makeUser({ autoplayGifs: true, reduceMotion: 'off' }),
    );
    const playingGifHtml = renderToStaticMarkup(
      React.createElement(GifAwareImage, {
        src: 'https://example.com/dance.gif',
        alt: '跳舞动图',
        showGifBadge: true,
        gifBadgeTestId: 'profile-media-gif-badge',
      }),
    );
    assert.doesNotMatch(
      playingGifHtml,
      /data-testid="profile-media-gif-badge"/,
    );

    // 4. Non-GIF image never renders badge or canvas even when autoplayGifs is false
    syncActiveAccessibilityPreferencesUser(
      makeUser({ autoplayGifs: false, reduceMotion: 'on' }),
    );
    const staticPngHtml = renderToStaticMarkup(
      React.createElement(GifAwareImage, {
        src: 'https://example.com/photo.png',
        alt: '静态照片',
        showGifBadge: true,
        gifBadgeTestId: 'profile-media-gif-badge',
      }),
    );
    assert.doesNotMatch(staticPngHtml, /data-testid="profile-media-gif-badge"/);
    assert.doesNotMatch(staticPngHtml, /<canvas/);
  });

  it('renders QuotedPostCard GIF thumbnail badge and blur styling according to accessibility preferences', () => {
    const baseQuotedPost = {
      id: 'quoted-gif-1',
      unavailable: false,
      content: '引用一条动图动态',
      imageUrl: 'https://example.com/cat.gif',
      images: [{ url: 'https://example.com/cat.gif', alt: '猫咪动图' }],
      tags: [],
      contentWarning: '',
      isSensitive: false,
      visibility: 'public' as const,
      author: {
        id: 'author-1',
        nickname: '作者甲',
        avatarSeed: 'seed-1',
        avatarUrl: '',
      },
      createdAt: new Date().toISOString(),
      editedAt: null,
    };

    // Paused normal GIF thumbnail -> shows quoted-post-gif-badge
    syncActiveAccessibilityPreferencesUser(
      makeUser({ autoplayGifs: false, reduceMotion: 'off' }),
    );
    const pausedQuoteHtml = renderToStaticMarkup(
      React.createElement(QuotedPostCard, {
        quotedPost: baseQuotedPost,
        interactive: false,
      }),
    );
    assert.match(pausedQuoteHtml, /data-testid="quoted-post-gif-badge"/);

    // Sensitive blurred GIF thumbnail -> applies blur-md and hides badge
    const blurredQuoteHtml = renderToStaticMarkup(
      React.createElement(QuotedPostCard, {
        quotedPost: { ...baseQuotedPost, isSensitive: true },
        interactive: false,
        mediaDisplayMode: 'hide_sensitive',
      }),
    );
    assert.match(blurredQuoteHtml, /scale-110 blur-md/);
    assert.doesNotMatch(
      blurredQuoteHtml,
      /data-testid="quoted-post-gif-badge"/,
    );

    // Playing GIF thumbnail -> hides badge
    syncActiveAccessibilityPreferencesUser(
      makeUser({ autoplayGifs: true, reduceMotion: 'off' }),
    );
    const playingQuoteHtml = renderToStaticMarkup(
      React.createElement(QuotedPostCard, {
        quotedPost: baseQuotedPost,
        interactive: false,
      }),
    );
    assert.doesNotMatch(
      playingQuoteHtml,
      /data-testid="quoted-post-gif-badge"/,
    );
  });
});
