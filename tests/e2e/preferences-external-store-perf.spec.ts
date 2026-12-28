import { expect, test } from '@playwright/test';

const TINY_GIF_BASE64 =
  'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2dIAAAAASUVORK5CYII=';

interface ListenerMetrics {
  windowStorage: number;
  windowDisplaySync: number;
  windowA11ySync: number;
  mediaReducedMotion: number;
  mediaHighContrast: number;
}

interface RenderMetrics {
  postCardRenders: number;
  postImagesGridRenders: number;
}

declare global {
  interface Window {
    __PREF_LISTENER_METRICS__?: ListenerMetrics;
    __PREF_RENDER_METRICS__?: RenderMetrics;
    __RESET_PREF_RENDER_METRICS__?: () => void;
  }
}

function buildImagePosts(count: number) {
  return Array.from({ length: count }, (_, idx) => {
    const isGif = idx % 5 === 0;
    const imageUrl = isGif
      ? `https://cdn.example.test/post-${idx + 1}.gif`
      : `https://cdn.example.test/post-${idx + 1}.png`;
    return {
      id: `post-ext-store-${idx + 1}`,
      content: `第 ${idx + 1} 条带图动态：验证单例外部存储与字段级选择器性能`,
      tags: ['性能优化'],
      imageUrl,
      images: [
        {
          url: imageUrl,
          alt: isGif ? `动图 ${idx + 1}` : `配图 ${idx + 1}`,
        },
      ],
      createdAt: new Date(Date.now() - idx * 60_000).toISOString(),
      updatedAt: new Date(Date.now() - idx * 60_000).toISOString(),
      editedAt: null,
      replyPolicy: 'everyone',
      canReply: true,
      viewsCount: 10 + idx,
      likesCount: idx,
      commentsCount: 0,
      bookmarksCount: 0,
      sharesCount: 0,
      repostsCount: 0,
      quotesCount: 0,
      likedByMe: false,
      bookmarkedByMe: false,
      repostedByMe: false,
      isPinned: false,
      isSensitive: false,
      contentWarning: '',
      poll: null,
      quotedPost:
        idx % 10 === 0
          ? {
              id: `quoted-ext-${idx + 1}`,
              unavailable: false,
              content: `被引用动态 ${idx + 1}`,
              imageUrl: `https://cdn.example.test/quoted-${idx + 1}.gif`,
              images: [
                {
                  url: `https://cdn.example.test/quoted-${idx + 1}.gif`,
                  alt: `引用动图 ${idx + 1}`,
                },
              ],
              tags: [],
              contentWarning: '',
              isSensitive: false,
              visibility: 'public',
              author: {
                id: 'author-quoted',
                nickname: '引用作者',
                avatarSeed: 'seed-quoted',
                avatarUrl: null,
                isOfficial: false,
              },
              createdAt: new Date(Date.now() - idx * 120_000).toISOString(),
              editedAt: null,
            }
          : null,
      mentions: [],
      author: {
        id: `author-${(idx % 5) + 1}`,
        nickname: `作者${(idx % 5) + 1}`,
        avatarSeed: `seed-${idx + 1}`,
        avatarUrl: null,
        isOfficial: false,
        officialBadge: null,
      },
      feedbackTicket: null,
    };
  });
}

test.describe('Preferences singleton useSyncExternalStore performance & isolation', () => {
  test('maintains O(1) global listeners across 50 image posts, zero media re-renders on default hydration and unrelated fontScale changes, and live cross-tab/system sync', async ({
    page,
  }) => {
    const mockPosts = buildImagePosts(50);

    // Instrument global window + matchMedia listener counts and component render counts
    await page.addInitScript(() => {
      const listenerMetrics: ListenerMetrics = {
        windowStorage: 0,
        windowDisplaySync: 0,
        windowA11ySync: 0,
        mediaReducedMotion: 0,
        mediaHighContrast: 0,
      };
      window.__PREF_LISTENER_METRICS__ = listenerMetrics;

      const origAdd = window.addEventListener.bind(window);
      const origRemove = window.removeEventListener.bind(window);
      const trackedWindow = new Map<
        string,
        Set<EventListenerOrEventListenerObject>
      >();

      const updateWindowMetric = (type: string) => {
        const size = trackedWindow.get(type)?.size ?? 0;
        if (type === 'storage') listenerMetrics.windowStorage = size;
        if (type === 'atd:display-preferences-sync') {
          listenerMetrics.windowDisplaySync = size;
        }
        if (type === 'atd:accessibility-preferences-sync') {
          listenerMetrics.windowA11ySync = size;
        }
      };

      window.addEventListener = (
        type: string,
        listener: EventListenerOrEventListenerObject | null,
        options?: boolean | AddEventListenerOptions,
      ) => {
        if (
          listener &&
          (type === 'storage' ||
            type === 'atd:display-preferences-sync' ||
            type === 'atd:accessibility-preferences-sync')
        ) {
          let set = trackedWindow.get(type);
          if (!set) {
            set = new Set();
            trackedWindow.set(type, set);
          }
          set.add(listener);
          updateWindowMetric(type);
        }
        return origAdd(type, listener as EventListener, options);
      };

      window.removeEventListener = (
        type: string,
        listener: EventListenerOrEventListenerObject | null,
        options?: boolean | EventListenerOptions,
      ) => {
        if (listener && trackedWindow.has(type)) {
          trackedWindow.get(type)?.delete(listener);
          updateWindowMetric(type);
        }
        return origRemove(type, listener as EventListener, options);
      };

      const origMatchMedia = window.matchMedia.bind(window);
      const trackedMedia = new Map<
        string,
        Set<EventListenerOrEventListenerObject>
      >();

      const updateMediaMetric = (query: string) => {
        const size = trackedMedia.get(query)?.size ?? 0;
        if (query === '(prefers-reduced-motion: reduce)') {
          listenerMetrics.mediaReducedMotion = size;
        }
        if (query === '(prefers-contrast: more)') {
          listenerMetrics.mediaHighContrast = size;
        }
      };

      window.matchMedia = (query: string): MediaQueryList => {
        const mql = origMatchMedia(query);
        if (
          query === '(prefers-reduced-motion: reduce)' ||
          query === '(prefers-contrast: more)'
        ) {
          const origMqlAdd = mql.addEventListener.bind(mql);
          const origMqlRemove = mql.removeEventListener.bind(mql);
          mql.addEventListener = (
            type: string,
            listener: EventListenerOrEventListenerObject | null,
            options?: boolean | AddEventListenerOptions,
          ) => {
            if (type === 'change' && listener) {
              let set = trackedMedia.get(query);
              if (!set) {
                set = new Set();
                trackedMedia.set(query, set);
              }
              set.add(listener);
              updateMediaMetric(query);
            }
            return origMqlAdd(type, listener as EventListener, options);
          };
          mql.removeEventListener = (
            type: string,
            listener: EventListenerOrEventListenerObject | null,
            options?: boolean | EventListenerOptions,
          ) => {
            if (type === 'change' && listener) {
              trackedMedia.get(query)?.delete(listener);
              updateMediaMetric(query);
            }
            return origMqlRemove(type, listener as EventListener, options);
          };
        }
        return mql;
      };

      const renderMetrics: RenderMetrics = {
        postCardRenders: 0,
        postImagesGridRenders: 0,
      };
      window.__PREF_RENDER_METRICS__ = renderMetrics;
      window.__RESET_PREF_RENDER_METRICS__ = () => {
        renderMetrics.postCardRenders = 0;
        renderMetrics.postImagesGridRenders = 0;
      };
      window.__ATD_PERF_HOOK__ = {
        onPostCardRender: () => {
          renderMetrics.postCardRenders += 1;
        },
        onPostImagesGridRender: () => {
          renderMetrics.postImagesGridRenders += 1;
        },
      };
    });

    // Serve tiny mock images so 50 posts load instantly without external network calls
    await page.route('https://cdn.example.test/**', async (route) => {
      const url = route.request().url();
      const isGif = url.endsWith('.gif');
      await route.fulfill({
        status: 200,
        contentType: isGif ? 'image/gif' : 'image/png',
        body: Buffer.from(isGif ? TINY_GIF_BASE64 : TINY_PNG_BASE64, 'base64'),
      });
    });

    // Defer /api/auth/me so the 50 image posts mount first, then hydrate default user preferences
    let resolveAuthMe!: () => void;
    const authMeGate = new Promise<void>((resolve) => {
      resolveAuthMe = resolve;
    });

    await page.route('**/api/auth/me', async (route) => {
      await authMeGate;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          authenticated: true,
          user: {
            id: 'user-perf-default',
            email: 'perf@example.com',
            nickname: 'PerfTester',
            avatarSeed: 'perf-seed',
            avatarUrl: null,
            alwaysExpandCw: false,
            mediaDisplayMode: 'hide_sensitive',
            requireAltText: false,
            autoplayGifs: true,
            reduceMotion: 'system',
            fontScale: 'md',
            fontFamily: 'default',
            contrastMode: 'system',
          },
        }),
      });
    });

    await page.route('**/api/auth/accounts', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          activeUserId: 'user-perf-default',
          accounts: [],
        }),
      });
    });

    let postsRequestCount = 0;
    let releasePostRefetch!: () => void;
    const postRefetchGate = new Promise<void>((resolve) => {
      releasePostRefetch = resolve;
    });

    await page.route('**/api/posts?*', async (route) => {
      postsRequestCount += 1;
      if (postsRequestCount > 1) {
        await postRefetchGate;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          posts: mockPosts,
          total: mockPosts.length,
          hasMore: false,
          nextCursor: null,
        }),
      });
    });

    await page.route('**/api/notifications/unread-count', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ unreadCount: 0 }),
      });
    });

    await page.route('**/api/messages/unread-count', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ unreadCount: 0 }),
      });
    });

    await page.route('**/api/lists', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ lists: [], subscribedLists: [] }),
      });
    });

    await page.route('**/api/saved-searches', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ savedSearches: [] }),
      });
    });

    await page.route('**/api/topics/following*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ topics: [] }),
      });
    });

    await page.routeWebSocket('**/api/ws*', (ws) => {
      ws.onMessage(() => {});
    });

    await page.goto('/', { waitUntil: 'domcontentloaded' });

    // Wait for all 50 image posts to be rendered and initial image loads to settle
    await expect(page.getByTestId('post-images-grid')).toHaveCount(50, {
      timeout: 15000,
    });
    await page.waitForTimeout(500);

    // 1. Assert O(1) constant global listener counts across 50 image posts + quoted posts
    // (window.storage: 1 from displayPreferences + 1 from accessibilityPreferences + 1 from CommunityPage = 3)
    const listeners = await page.evaluate(
      () => window.__PREF_LISTENER_METRICS__,
    );
    expect(listeners).toBeDefined();
    expect(listeners?.windowStorage).toBeLessThanOrEqual(3);
    expect(listeners?.windowDisplaySync).toBeLessThanOrEqual(1);
    expect(listeners?.windowA11ySync).toBeLessThanOrEqual(1);
    expect(listeners?.mediaReducedMotion).toBeLessThanOrEqual(1);
    expect(listeners?.mediaHighContrast).toBeLessThanOrEqual(1);

    // 2. Reset render counters, then complete auth hydration with default preferences
    await page.evaluate(() => window.__RESET_PREF_RENDER_METRICS__?.());
    resolveAuthMe();
    await expect(page.getByText('PerfTester').first()).toBeVisible({
      timeout: 5000,
    });
    await page.waitForTimeout(200);

    const rendersAfterHydration = await page.evaluate(
      () => window.__PREF_RENDER_METRICS__,
    );
    expect(rendersAfterHydration?.postImagesGridRenders).toBe(0);
    releasePostRefetch();
    await page.waitForTimeout(200);

    // 3. Cross-tab storage event changing unrelated fontScale & fontFamily must NOT re-render PostCard or PostImagesGrid
    await page.evaluate(() => window.__RESET_PREF_RENDER_METRICS__?.());
    await page.evaluate(() => {
      const nextValue = JSON.stringify({
        requireAltText: false,
        autoplayGifs: true,
        reduceMotion: 'system',
        fontScale: 'xl',
        fontFamily: 'system',
        contrastMode: 'system',
      });
      window.localStorage.setItem(
        'atd_accessibility_preferences:user-perf-default',
        nextValue,
      );
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: 'atd_accessibility_preferences:user-perf-default',
          newValue: nextValue,
        }),
      );
    });

    await expect
      .poll(() =>
        page.evaluate(() => ({
          fontScale: document.documentElement.dataset.fontScale,
          fontFamily: document.documentElement.dataset.fontFamily,
        })),
      )
      .toEqual({ fontScale: 'xl', fontFamily: 'system' });

    const rendersAfterFontChange = await page.evaluate(
      () => window.__PREF_RENDER_METRICS__,
    );
    expect(rendersAfterFontChange?.postCardRenders).toBe(0);
    expect(rendersAfterFontChange?.postImagesGridRenders).toBe(0);

    // 4. Cross-tab storage event changing mediaDisplayMode to 'hide_all' updates media grids in real time
    await page.evaluate(() => {
      const nextDisplay = JSON.stringify({
        alwaysExpandCw: false,
        mediaDisplayMode: 'hide_all',
      });
      window.localStorage.setItem(
        'atd_display_preferences:user-perf-default',
        nextDisplay,
      );
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: 'atd_display_preferences:user-perf-default',
          newValue: nextDisplay,
        }),
      );
    });

    await expect(
      page.getByTestId('sensitive-media-overlay').first(),
    ).toBeVisible();

    // 5. System prefers-reduced-motion change updates document dataset in real time via shared matchMedia listener
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.dataset.reduceMotion),
      )
      .toBe('true');

    await page.screenshot({
      path: '/tmp/preferences-external-store-feed.png',
      fullPage: false,
    });
  });
});
