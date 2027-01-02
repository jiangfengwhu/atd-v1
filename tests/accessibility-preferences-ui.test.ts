import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import {
  DEFAULT_AUTOPLAY_GIFS,
  DEFAULT_CONTRAST_MODE,
  DEFAULT_FONT_FAMILY,
  DEFAULT_FONT_SCALE,
  DEFAULT_REDUCE_MOTION,
  isValidContrastModePreference,
  isValidFontFamilyPreference,
  isValidFontScalePreference,
  isValidReduceMotionPreference,
  normalizeAutoplayGifs,
  normalizeContrastModePreference,
  normalizeFontFamilyPreference,
  normalizeFontScalePreference,
  normalizeReduceMotionPreference,
} from '@shared/accessibility-preferences';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AccessibilityPreferencesCard } from '@/components/AccessibilityPreferencesCard';
import { GifAwareImage } from '@/components/GifAwareImage';
import { PostImagesGrid } from '@/components/PostImagesGrid';
import { QuotedPostCard } from '@/components/QuotedPostCard';
import { buttonVariants } from '@/components/ui/button';
import { executeOptimisticPreferencesCommit } from '@/hooks/useOptimisticPreferences';
import {
  highContrastMediaStore,
  reducedMotionMediaStore,
} from '@/lib/accessibilityBoot';
import {
  ACCESSIBILITY_PREFERENCES_SYNC_EVENT,
  type AccessibilityPreferences,
  type AccessibilityPreferencesSyncDetail,
  applyReadingAccessibilityAttributes,
  applyReduceMotionAttribute,
  DEFAULT_ACCESSIBILITY_PREFERENCES,
  getActiveAccessibilityPreferences,
  getBootCachedAccessibilityPreferences,
  getCachedAccessibilityPreferences,
  isReduceMotionEnabled,
  resetAccessibilityPreferencesStateForTests,
  resolveAccessibilityPreferences,
  resolveEffectiveHighContrast,
  resolveEffectiveReduceMotion,
  setCachedAccessibilityPreferences,
  syncActiveAccessibilityPreferencesUser,
} from '@/lib/accessibilityPreferences';
import type { UserProfile } from '@/lib/api';
import { ApiError } from '@/lib/apiClient';
import {
  type DisplayPreferences,
  getActiveDisplayPreferences,
  resetDisplayPreferencesStateForTests,
  setCachedDisplayPreferences,
  syncActiveDisplayPreferencesUser,
} from '@/lib/displayPreferences';
import {
  detectGifUrl,
  drawGifFirstFrameToCanvas,
  getCachedGifDetection,
  isGifUrlByPattern,
  resetGifDetectionCacheForTests,
  shouldProbeGifContentType,
} from '@/lib/gifMedia';
import { shouldSyncSettingsPreferences } from '@/pages/SettingsPage';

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
let mockSystemHighContrast = false;
let mockDataset: Record<string, string | undefined>;
const originalWindow = globalThis.window;
const originalDocument = globalThis.document;

beforeEach(() => {
  storage = new MemoryStorage();
  dispatchedEvents = [];
  mockSystemReducedMotion = false;
  mockSystemHighContrast = false;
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
            : query === '(prefers-contrast: more)'
              ? mockSystemHighContrast
              : false,
        media: query,
        addEventListener() {},
        removeEventListener() {},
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
  resetDisplayPreferencesStateForTests();
  resetGifDetectionCacheForTests();
});

afterEach(() => {
  resetAccessibilityPreferencesStateForTests();
  resetDisplayPreferencesStateForTests();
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
    fontScale: 'md',
    fontFamily: 'default',
    contrastMode: 'system',
    ...overrides,
  };
}

describe('Shared accessibility preference helpers', () => {
  it('validates and normalizes reduceMotion, autoplayGifs, fontScale, fontFamily, and contrastMode', () => {
    assert.equal(DEFAULT_AUTOPLAY_GIFS, true);
    assert.equal(DEFAULT_REDUCE_MOTION, 'system');
    assert.equal(DEFAULT_FONT_SCALE, 'md');
    assert.equal(DEFAULT_FONT_FAMILY, 'default');
    assert.equal(DEFAULT_CONTRAST_MODE, 'system');

    assert.equal(isValidReduceMotionPreference('system'), true);
    assert.equal(isValidReduceMotionPreference('on'), true);
    assert.equal(isValidReduceMotionPreference('off'), true);
    assert.equal(isValidReduceMotionPreference('invalid'), false);
    assert.equal(isValidReduceMotionPreference(null), false);

    assert.equal(normalizeReduceMotionPreference('on'), 'on');
    assert.equal(normalizeReduceMotionPreference('off'), 'off');
    assert.equal(normalizeReduceMotionPreference('other'), 'system');
    assert.equal(normalizeReduceMotionPreference(undefined), 'system');

    assert.equal(isValidFontScalePreference('sm'), true);
    assert.equal(isValidFontScalePreference('md'), true);
    assert.equal(isValidFontScalePreference('lg'), true);
    assert.equal(isValidFontScalePreference('xl'), true);
    assert.equal(isValidFontScalePreference('xxl'), false);
    assert.equal(isValidFontScalePreference(null), false);
    assert.equal(normalizeFontScalePreference('xl'), 'xl');
    assert.equal(normalizeFontScalePreference('bad'), 'md');

    assert.equal(isValidFontFamilyPreference('default'), true);
    assert.equal(isValidFontFamilyPreference('system'), true);
    assert.equal(isValidFontFamilyPreference('mono'), false);
    assert.equal(normalizeFontFamilyPreference('system'), 'system');
    assert.equal(normalizeFontFamilyPreference(undefined), 'default');

    assert.equal(isValidContrastModePreference('system'), true);
    assert.equal(isValidContrastModePreference('high'), true);
    assert.equal(isValidContrastModePreference('normal'), true);
    assert.equal(isValidContrastModePreference('low'), false);
    assert.equal(normalizeContrastModePreference('high'), 'high');
    assert.equal(normalizeContrastModePreference('normal'), 'normal');
    assert.equal(normalizeContrastModePreference('unknown'), 'system');

    assert.equal(normalizeAutoplayGifs(undefined), true);
    assert.equal(normalizeAutoplayGifs(null), true);
    assert.equal(normalizeAutoplayGifs(1), true);
    assert.equal(normalizeAutoplayGifs(0), false);
    assert.equal(normalizeAutoplayGifs(false), false);
  });
});

describe('Frontend accessibility preferences sync, reduced motion & reading contrast resolution', () => {
  it('resolves effective reduced motion and effective high contrast for all modes', () => {
    assert.equal(resolveEffectiveReduceMotion('on', false), true);
    assert.equal(resolveEffectiveReduceMotion('on', true), true);
    assert.equal(resolveEffectiveReduceMotion('off', false), false);
    assert.equal(resolveEffectiveReduceMotion('off', true), false);
    assert.equal(resolveEffectiveReduceMotion('system', false), false);
    assert.equal(resolveEffectiveReduceMotion('system', true), true);

    mockSystemReducedMotion = true;
    assert.equal(resolveEffectiveReduceMotion('system'), true);
    assert.equal(resolveEffectiveReduceMotion('off'), false);

    assert.equal(resolveEffectiveHighContrast('high', false), true);
    assert.equal(resolveEffectiveHighContrast('high', true), true);
    assert.equal(resolveEffectiveHighContrast('normal', false), false);
    assert.equal(resolveEffectiveHighContrast('normal', true), false);
    assert.equal(resolveEffectiveHighContrast('system', false), false);
    assert.equal(resolveEffectiveHighContrast('system', true), true);

    mockSystemHighContrast = true;
    assert.equal(resolveEffectiveHighContrast('system'), true);
    assert.equal(resolveEffectiveHighContrast('normal'), false);
  });

  it('subscribes and unsubscribes reducedMotionMediaStore and highContrastMediaStore via addEventListener/removeEventListener', () => {
    type ChangeListener = (event: MediaQueryListEvent) => void;
    const changeListeners = new Map<string, Set<ChangeListener>>();
    const addCalls: Array<{ query: string; type: string }> = [];
    const removeCalls: Array<{ query: string; type: string }> = [];

    window.matchMedia = ((query: string) => {
      let set = changeListeners.get(query);
      if (!set) {
        set = new Set();
        changeListeners.set(query, set);
      }
      const queryListeners = set;
      return {
        matches:
          query === '(prefers-reduced-motion: reduce)'
            ? mockSystemReducedMotion
            : query === '(prefers-contrast: more)'
              ? mockSystemHighContrast
              : false,
        media: query,
        addEventListener(type: string, listener: ChangeListener) {
          addCalls.push({ query, type });
          if (type === 'change') {
            queryListeners.add(listener);
          }
        },
        removeEventListener(type: string, listener: ChangeListener) {
          removeCalls.push({ query, type });
          if (type === 'change') {
            queryListeners.delete(listener);
          }
        },
      } as unknown as MediaQueryList;
    }) as typeof window.matchMedia;

    let reducedMotionNotifications = 0;
    let highContrastNotifications = 0;

    const unsubReduced = reducedMotionMediaStore.subscribe(() => {
      reducedMotionNotifications += 1;
    });
    const unsubContrast = highContrastMediaStore.subscribe(() => {
      highContrastNotifications += 1;
    });

    assert.equal(reducedMotionMediaStore.getSnapshot(), false);
    assert.equal(highContrastMediaStore.getSnapshot(), false);
    assert.deepEqual(addCalls, [
      { query: '(prefers-reduced-motion: reduce)', type: 'change' },
      { query: '(prefers-contrast: more)', type: 'change' },
    ]);

    for (const listener of changeListeners.get(
      '(prefers-reduced-motion: reduce)',
    ) ?? []) {
      listener({ matches: true } as MediaQueryListEvent);
    }
    assert.equal(reducedMotionMediaStore.getSnapshot(), true);
    assert.equal(reducedMotionNotifications, 1);

    for (const listener of changeListeners.get('(prefers-contrast: more)') ??
      []) {
      listener({ matches: true } as MediaQueryListEvent);
    }
    assert.equal(highContrastMediaStore.getSnapshot(), true);
    assert.equal(highContrastNotifications, 1);

    unsubReduced();
    unsubContrast();

    assert.deepEqual(removeCalls, [
      { query: '(prefers-reduced-motion: reduce)', type: 'change' },
      { query: '(prefers-contrast: more)', type: 'change' },
    ]);
    assert.equal(
      changeListeners.get('(prefers-reduced-motion: reduce)')?.size,
      0,
    );
    assert.equal(changeListeners.get('(prefers-contrast: more)')?.size, 0);

    // Gracefully degrades when matchMedia result lacks addEventListener/removeEventListener
    window.matchMedia = ((query: string) =>
      ({
        matches: true,
        media: query,
      }) as unknown as MediaQueryList) as typeof window.matchMedia;

    const unsubDegraded = reducedMotionMediaStore.subscribe(() => {});
    assert.equal(reducedMotionMediaStore.getSnapshot(), true);
    assert.doesNotThrow(() => {
      unsubDegraded();
    });
  });

  it('persists preferences to localStorage, syncs active user, and updates data-* attributes', () => {
    assert.deepEqual(
      getActiveAccessibilityPreferences(),
      DEFAULT_ACCESSIBILITY_PREFERENCES,
    );

    const user = makeUser({
      requireAltText: true,
      autoplayGifs: false,
      reduceMotion: 'on',
      fontScale: 'xl',
      fontFamily: 'system',
      contrastMode: 'high',
    });
    const synced = syncActiveAccessibilityPreferencesUser(user);
    assert.deepEqual(synced, {
      requireAltText: true,
      autoplayGifs: false,
      reduceMotion: 'on',
      fontScale: 'xl',
      fontFamily: 'system',
      contrastMode: 'high',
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

    applyReadingAccessibilityAttributes({
      fontScale: 'xl',
      fontFamily: 'system',
      highContrast: true,
    });
    assert.equal(mockDataset.fontScale, 'xl');
    assert.equal(mockDataset.fontFamily, 'system');
    assert.equal(mockDataset.contrast, 'high');

    applyReadingAccessibilityAttributes({
      fontScale: 'sm',
      fontFamily: 'default',
      highContrast: false,
    });
    assert.equal(mockDataset.fontScale, 'sm');
    assert.equal(mockDataset.fontFamily, 'default');
    assert.equal(mockDataset.contrast, undefined);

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
        fontScale: 'lg',
        fontFamily: 'system',
        contrastMode: 'high',
      },
      null,
    );
    assert.deepEqual(resolveAccessibilityPreferences(null), {
      requireAltText: false,
      autoplayGifs: false,
      reduceMotion: 'on',
      fontScale: 'lg',
      fontFamily: 'system',
      contrastMode: 'high',
    });
  });

  it('renders all accessibility, typography, contrast controls, and live preview in AccessibilityPreferencesCard', () => {
    const html = renderToStaticMarkup(
      React.createElement(AccessibilityPreferencesCard, {
        user: makeUser({
          requireAltText: true,
          autoplayGifs: false,
          reduceMotion: 'on',
          fontScale: 'lg',
          fontFamily: 'system',
          contrastMode: 'high',
        }),
      }),
    );

    assert.match(html, /data-testid="font-scale-group"/);
    assert.match(html, /data-testid="font-scale-sm"/);
    assert.match(html, /data-testid="font-scale-md"/);
    assert.match(html, /data-testid="font-scale-lg"/);
    assert.match(html, /data-testid="font-scale-xl"/);
    assert.match(html, /data-testid="font-family-group"/);
    assert.match(html, /data-testid="font-family-default"/);
    assert.match(html, /data-testid="font-family-system"/);
    assert.match(html, /data-testid="contrast-mode-group"/);
    assert.match(html, /data-testid="contrast-mode-system"/);
    assert.match(html, /data-testid="contrast-mode-high"/);
    assert.match(html, /data-testid="contrast-mode-normal"/);
    assert.match(html, /data-testid="accessibility-live-preview"/);
    assert.match(html, /WCAG AAA 高对比度生效中/);
    assert.match(html, /data-testid="require-alt-text-switch"/);
    assert.match(html, /data-testid="autoplay-gifs-switch"/);
    assert.match(html, /data-testid="reduce-motion-group"/);
    assert.match(html, /data-testid="reduce-motion-system"/);
    assert.match(html, /data-testid="reduce-motion-on"/);
    assert.match(html, /data-testid="reduce-motion-off"/);
    assert.match(html, /全局字号缩放/);
    assert.match(html, /阅读字体/);
    assert.match(html, /高对比度模式/);
    assert.match(html, /自动播放 GIF 动图/);
    assert.match(html, /全站图片与缩略图中的 GIF/);
    assert.match(html, /减弱界面动画/);
  });

  it('meets WCAG AAA contrast ratios in both light and dark high-contrast CSS token sets', () => {
    const themeCss = fs.readFileSync(
      path.resolve(process.cwd(), 'client/src/styles/theme.css'),
      'utf8',
    );

    const parseBlockTokens = (
      selector: string,
    ): Record<string, [number, number, number]> => {
      const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const match = themeCss.match(
        new RegExp(`${escaped}\\s*\\{([\\s\\S]*?)\\}`),
      );
      assert.ok(match, `Missing CSS block for ${selector}`);
      const tokens: Record<string, [number, number, number]> = {};
      for (const line of match[1].split('\n')) {
        const tokenMatch = line.match(
          /(--[a-z-]+):\s*(\d+)\s+(\d+)\s+(\d+)\s*;/,
        );
        if (tokenMatch) {
          tokens[tokenMatch[1]] = [
            Number(tokenMatch[2]),
            Number(tokenMatch[3]),
            Number(tokenMatch[4]),
          ];
        }
      }
      return tokens;
    };

    const relativeLuminance = ([r, g, b]: [number, number, number]): number => {
      const toLinear = (c: number) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
    };

    const contrastRatio = (
      a: [number, number, number],
      b: [number, number, number],
    ): number => {
      const l1 = relativeLuminance(a);
      const l2 = relativeLuminance(b);
      const lighter = Math.max(l1, l2);
      const darker = Math.min(l1, l2);
      return (lighter + 0.05) / (darker + 0.05);
    };

    for (const selector of [
      'html[data-contrast="high"]',
      'html.dark[data-contrast="high"]',
    ]) {
      const t = parseBlockTokens(selector);
      for (const bgKey of [
        '--bg-canvas',
        '--bg-surface',
        '--bg-surface-subtle',
      ]) {
        for (const textKey of [
          '--text-primary',
          '--text-secondary',
          '--text-muted',
          '--accent-text',
        ]) {
          const ratio = contrastRatio(t[textKey], t[bgKey]);
          assert.ok(
            ratio >= 7.0,
            `${selector} ${textKey} on ${bgKey} ratio ${ratio.toFixed(2)} < 7.0`,
          );
        }
      }
      assert.ok(
        contrastRatio(t['--accent-foreground'], t['--accent-primary']) >= 7.0,
        `${selector} --accent-foreground on --accent-primary < 7.0`,
      );
      assert.ok(
        contrastRatio(t['--border-subtle'], t['--bg-surface']) >= 4.5,
        `${selector} --border-subtle on --bg-surface < 4.5`,
      );
      assert.ok(
        contrastRatio(t['--border-strong'], t['--bg-surface']) >= 4.5,
        `${selector} --border-strong on --bg-surface < 4.5`,
      );
      for (const status of [
        'info',
        'success',
        'warning',
        'danger',
        'mention',
      ]) {
        const ratio = contrastRatio(
          t[`--status-${status}-fg`],
          t[`--status-${status}-bg`],
        );
        assert.ok(
          ratio >= 7.0,
          `${selector} --status-${status}-fg on --status-${status}-bg ratio ${ratio.toFixed(2)} < 7.0`,
        );
      }
    }
  });

  it('defines solid status foreground tokens across all four themes and meets WCAG AAA on high-contrast solid statuses & accent hover', () => {
    const themeCss = fs.readFileSync(
      path.resolve(process.cwd(), 'client/src/styles/theme.css'),
      'utf8',
    );

    const parseBlockTokens = (
      selector: string,
    ): Record<string, [number, number, number]> => {
      const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const match = themeCss.match(
        new RegExp(`(?:^|\\n)${escaped}\\s*\\{([\\s\\S]*?)\\}`),
      );
      assert.ok(match, `Missing CSS block for ${selector}`);
      const tokens: Record<string, [number, number, number]> = {};
      for (const line of match[1].split('\n')) {
        const tokenMatch = line.match(
          /(--[a-z-]+):\s*(\d+)\s+(\d+)\s+(\d+)\s*;/,
        );
        if (tokenMatch) {
          tokens[tokenMatch[1]] = [
            Number(tokenMatch[2]),
            Number(tokenMatch[3]),
            Number(tokenMatch[4]),
          ];
        }
      }
      return tokens;
    };

    const relativeLuminance = ([r, g, b]: [number, number, number]): number => {
      const toLinear = (c: number) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
    };

    const contrastRatio = (
      a: [number, number, number],
      b: [number, number, number],
    ): number => {
      const l1 = relativeLuminance(a);
      const l2 = relativeLuminance(b);
      const lighter = Math.max(l1, l2);
      const darker = Math.min(l1, l2);
      return (lighter + 0.05) / (darker + 0.05);
    };

    const statuses = ['info', 'success', 'warning', 'danger', 'mention'];
    const allThemes: Array<{
      selector: string;
      expectedForeground: [number, number, number];
      requireAaa: boolean;
    }> = [
      {
        selector: ':root',
        expectedForeground: [255, 255, 255],
        requireAaa: false,
      },
      {
        selector: 'html.dark',
        expectedForeground: [255, 255, 255],
        requireAaa: false,
      },
      {
        selector: 'html[data-contrast="high"]',
        expectedForeground: [255, 255, 255],
        requireAaa: true,
      },
      {
        selector: 'html.dark[data-contrast="high"]',
        expectedForeground: [0, 0, 0],
        requireAaa: true,
      },
    ];

    for (const { selector, expectedForeground, requireAaa } of allThemes) {
      const t = parseBlockTokens(selector);
      assert.ok(t['--accent-primary'], `${selector} missing --accent-primary`);
      assert.ok(
        t['--accent-primary-hover'],
        `${selector} missing --accent-primary-hover`,
      );
      assert.ok(
        t['--accent-foreground'],
        `${selector} missing --accent-foreground`,
      );
      assert.notDeepEqual(
        t['--accent-primary-hover'],
        t['--accent-primary'],
        `${selector} --accent-primary-hover should differ from --accent-primary`,
      );

      for (const status of statuses) {
        const bgToken = `--status-${status}`;
        const fgToken = `--status-${status}-foreground`;
        assert.ok(t[bgToken], `${selector} missing ${bgToken}`);
        assert.deepEqual(
          t[fgToken],
          expectedForeground,
          `${selector} ${fgToken} mismatch`,
        );

        if (requireAaa) {
          const statusRatio = contrastRatio(t[fgToken], t[bgToken]);
          assert.ok(
            statusRatio >= 7.0,
            `${selector} ${fgToken} on ${bgToken} ratio ${statusRatio.toFixed(2)} < 7.0`,
          );
        }
      }

      if (requireAaa) {
        const hoverRatio = contrastRatio(
          t['--accent-foreground'],
          t['--accent-primary-hover'],
        );
        assert.ok(
          hoverRatio >= 7.0,
          `${selector} --accent-foreground on --accent-primary-hover ratio ${hoverRatio.toFixed(2)} < 7.0`,
        );
      }
    }

    const destructiveClasses = buttonVariants({ variant: 'destructive' });
    assert.match(destructiveClasses, /\bbg-danger\b/);
    assert.match(destructiveClasses, /\btext-danger-foreground\b/);
    assert.doesNotMatch(destructiveClasses, /\btext-white\b/);

    // Ensure no client component combines solid bg-danger or bg-warning with hardcoded text-white
    const clientSrcDir = path.resolve(process.cwd(), 'client/src');
    const offendingLines: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(fullPath);
        } else if (/\.(ts|tsx)$/.test(entry.name)) {
          const lines = fs.readFileSync(fullPath, 'utf8').split('\n');
          lines.forEach((line, idx) => {
            if (
              /\bbg-(danger|warning)(?:\/\d+)?(?![a-zA-Z0-9_-])/.test(line) &&
              /\btext-white\b/.test(line)
            ) {
              offendingLines.push(
                `${path.relative(process.cwd(), fullPath)}:${idx + 1}: ${line.trim()}`,
              );
            }
          });
        }
      }
    };
    walk(clientSrcDir);
    assert.deepEqual(
      offendingLines,
      [],
      `Found hardcoded text-white paired with solid status background:\n${offendingLines.join('\n')}`,
    );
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

  it('keeps snapshot reference stable on repeated reads and default-preference auth hydration', () => {
    const firstBoot = getActiveAccessibilityPreferences();
    const secondBoot = getActiveAccessibilityPreferences();
    assert.equal(firstBoot, secondBoot);
    assert.equal(firstBoot, DEFAULT_ACCESSIBILITY_PREFERENCES);
    dispatchedEvents.length = 0;

    // Hydrating a logged-in user whose preferences match defaults must not replace snapshot or dispatch event
    const hydrated = syncActiveAccessibilityPreferencesUser(makeUser());
    assert.equal(hydrated, firstBoot);
    assert.equal(getActiveAccessibilityPreferences(), firstBoot);
    assert.equal(dispatchedEvents.length, 0);

    // Changing only fontScale replaces snapshot and dispatches once
    const updated = syncActiveAccessibilityPreferencesUser(
      makeUser({ fontScale: 'xl' }),
    );
    assert.notEqual(updated, firstBoot);
    assert.equal(getActiveAccessibilityPreferences(), updated);
    assert.equal(dispatchedEvents.length, 1);

    // Re-syncing identical preferences keeps the same snapshot reference
    const repeated = syncActiveAccessibilityPreferencesUser(
      makeUser({ fontScale: 'xl' }),
    );
    assert.equal(repeated, updated);
    assert.equal(dispatchedEvents.length, 1);
  });

  it('syncs active user and legacy atd_require_alt_text keys via storage and CustomEvent and cleans up on reset', () => {
    const user = makeUser({ id: 'user-sync-a11y' });
    syncActiveAccessibilityPreferencesUser(user);
    assert.equal(getActiveAccessibilityPreferences().fontScale, 'md');
    assert.equal(getActiveAccessibilityPreferences().requireAltText, false);

    // 1. Cross-tab storage event on primary user key updates active snapshot & DOM
    const storageEvent = Object.assign(new Event('storage'), {
      key: 'atd_accessibility_preferences:user-sync-a11y',
      newValue: JSON.stringify({
        requireAltText: false,
        autoplayGifs: false,
        reduceMotion: 'on',
        fontScale: 'xl',
        fontFamily: 'system',
        contrastMode: 'high',
      }),
    });
    window.dispatchEvent(storageEvent);
    assert.equal(getActiveAccessibilityPreferences().fontScale, 'xl');
    assert.equal(getActiveAccessibilityPreferences().contrastMode, 'high');
    assert.equal(mockDataset.fontScale, 'xl');
    assert.equal(mockDataset.contrast, 'high');

    // 2. Cross-tab storage event on legacy atd_require_alt_text:<userId> key updates requireAltText
    const legacyEvent = Object.assign(new Event('storage'), {
      key: 'atd_require_alt_text:user-sync-a11y',
      newValue: '1',
    });
    window.dispatchEvent(legacyEvent);
    assert.equal(getActiveAccessibilityPreferences().requireAltText, true);

    // 3. Same-tab CustomEvent with activeUserChanged switches active user and updates snapshot
    window.dispatchEvent(
      new CustomEvent<AccessibilityPreferencesSyncDetail>(
        ACCESSIBILITY_PREFERENCES_SYNC_EVENT,
        {
          detail: {
            userId: 'user-sync-a11y-2',
            activeUserChanged: true,
            requireAltText: false,
            autoplayGifs: true,
            reduceMotion: 'off',
            fontScale: 'sm',
            fontFamily: 'default',
            contrastMode: 'normal',
          },
        },
      ),
    );
    assert.equal(getActiveAccessibilityPreferences().fontScale, 'sm');
    assert.equal(getActiveAccessibilityPreferences().requireAltText, false);
    assert.equal(mockDataset.fontScale, 'sm');

    // 4. emitEvent: false writes cache without dispatching a sync event
    dispatchedEvents.length = 0;
    setCachedAccessibilityPreferences(
      {
        ...DEFAULT_ACCESSIBILITY_PREFERENCES,
        fontScale: 'lg',
      },
      'user-silent-a11y',
      { emitEvent: false },
    );
    assert.equal(dispatchedEvents.length, 0);
    assert.equal(
      getCachedAccessibilityPreferences('user-silent-a11y')?.fontScale,
      'lg',
    );

    // 5. resetAccessibilityPreferencesStateForTests clears state and detaches listeners
    resetAccessibilityPreferencesStateForTests();
    assert.equal(
      getActiveAccessibilityPreferences(),
      DEFAULT_ACCESSIBILITY_PREFERENCES,
    );
  });

  it('degrades safely in SSR environments without window or document', () => {
    const savedWindow = globalThis.window;
    const savedDocument = globalThis.document;
    Object.defineProperty(globalThis, 'window', {
      value: undefined,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'document', {
      value: undefined,
      configurable: true,
      writable: true,
    });
    try {
      resetAccessibilityPreferencesStateForTests();
      assert.equal(
        getActiveAccessibilityPreferences(),
        DEFAULT_ACCESSIBILITY_PREFERENCES,
      );
      const html = renderToStaticMarkup(
        React.createElement(GifAwareImage, {
          src: 'https://example.com/ssr.gif',
          alt: 'SSR动图',
          showGifBadge: true,
        }),
      );
      assert.ok(html.includes('https://example.com/ssr.gif'));
    } finally {
      Object.defineProperty(globalThis, 'window', {
        value: savedWindow,
        configurable: true,
        writable: true,
      });
      Object.defineProperty(globalThis, 'document', {
        value: savedDocument,
        configurable: true,
        writable: true,
      });
    }
  });
});

describe('SettingsPage hydration gating & slow-network optimistic preference sync', () => {
  it('gates SettingsPage preference sync during authLoading and network errors while preserving boot cache', () => {
    const bootPrefs: AccessibilityPreferences = {
      requireAltText: true,
      autoplayGifs: false,
      reduceMotion: 'on',
      fontScale: 'xl',
      fontFamily: 'system',
      contrastMode: 'high',
    };
    storage.setItem(
      'atd_accessibility_preferences_boot',
      JSON.stringify(bootPrefs),
    );

    // Boot preferences remain active before session hydration completes
    assert.deepEqual(getActiveAccessibilityPreferences(), bootPrefs);
    assert.deepEqual(getBootCachedAccessibilityPreferences(), bootPrefs);

    // 1. Initial mount: authLoading=true, user=null -> must NOT sync null
    assert.equal(
      shouldSyncSettingsPreferences({
        authLoading: true,
        sessionSyncError: false,
        user: null,
      }),
      false,
    );

    // 2. Network error in loadSession(): authLoading=false, sessionSyncError=true, user=null -> must NOT reset boot cache
    assert.equal(
      shouldSyncSettingsPreferences({
        authLoading: false,
        sessionSyncError: true,
        user: null,
      }),
      false,
    );
    assert.deepEqual(getActiveAccessibilityPreferences(), bootPrefs);
    assert.deepEqual(getBootCachedAccessibilityPreferences(), bootPrefs);

    // 3. Confirmed authenticated user -> allowed to sync
    const authedUser = makeUser({
      id: 'user-settings-1',
      fontScale: 'xl',
      fontFamily: 'system',
      contrastMode: 'high',
      reduceMotion: 'on',
      autoplayGifs: false,
      requireAltText: true,
    });
    assert.equal(
      shouldSyncSettingsPreferences({
        authLoading: false,
        sessionSyncError: false,
        user: authedUser,
      }),
      true,
    );

    // 4. Subsequent login after a network error -> allowed to sync
    assert.equal(
      shouldSyncSettingsPreferences({
        authLoading: false,
        sessionSyncError: true,
        user: authedUser,
      }),
      true,
    );

    // 5. Confirmed unauthenticated (authenticated === false) or explicit logout -> allowed to sync null and reset
    assert.equal(
      shouldSyncSettingsPreferences({
        authLoading: false,
        sessionSyncError: false,
        user: null,
      }),
      true,
    );
    syncActiveAccessibilityPreferencesUser(null);
    assert.deepEqual(
      getActiveAccessibilityPreferences(),
      DEFAULT_ACCESSIBILITY_PREFERENCES,
    );
    assert.deepEqual(
      getBootCachedAccessibilityPreferences(),
      DEFAULT_ACCESSIBILITY_PREFERENCES,
    );

    // Structural guard: SettingsPage.tsx checks authLoading before syncing and includes authLoading in useEffect deps
    const settingsPageSource = fs.readFileSync(
      path.resolve(process.cwd(), 'client/src/pages/SettingsPage.tsx'),
      'utf8',
    );
    assert.match(settingsPageSource, /if\s*\(\s*authLoading\s*\)\s*return;/);
    assert.match(
      settingsPageSource,
      /\[authLoading,\s*sessionSyncError,\s*user\]/,
    );
  });

  it('syncs accessibility cache and live preview immediately on slow network and rolls back on failure', async () => {
    const user = makeUser({
      id: 'user-slow-net',
      fontScale: 'md',
      fontFamily: 'default',
      contrastMode: 'system',
    });
    const initialPrefs = syncActiveAccessibilityPreferencesUser(user);
    assert.equal(initialPrefs.contrastMode, 'system');
    assert.equal(initialPrefs.fontScale, 'md');

    let resolveSave!: (value: AccessibilityPreferences) => void;
    let rejectSave!: (reason?: unknown) => void;
    const pendingSave = new Promise<AccessibilityPreferences>((res, rej) => {
      resolveSave = res;
      rejectSave = rej;
    });

    const savingRef = { current: false };
    const prefsRef = { current: initialPrefs };
    let currentPrefs = initialPrefs;
    let currentSaving = false;
    let currentError: string | null = null;
    const syncedHistory: AccessibilityPreferences[] = [];
    const notifications: Array<{ message: string; tone?: string }> = [];

    const commitPromise =
      executeOptimisticPreferencesCommit<AccessibilityPreferences>({
        savingRef,
        prefsRef,
        patch: { contrastMode: 'high', fontScale: 'xl' },
        successMessage: () => '高对比度模式已切换为「开启高对比度」',
        save: () => pendingSave,
        syncCache: (next) => {
          syncedHistory.push(next);
          setCachedAccessibilityPreferences(next, user.id);
        },
        onNotify: (message, tone) => {
          notifications.push({ message, tone });
        },
        fallbackErrorMessage: '更新无障碍偏好失败，请稍后重试',
        setPrefs: (next) => {
          currentPrefs = next;
        },
        setSaving: (next) => {
          currentSaving = next;
        },
        setError: (next) => {
          currentError = next;
        },
      });

    // Immediately before save settles: optimistic state, external store, boot cache, and preview badge are already synced
    assert.equal(currentSaving, true);
    assert.equal(currentPrefs.contrastMode, 'high');
    assert.equal(currentPrefs.fontScale, 'xl');
    assert.equal(syncedHistory.length, 1);
    assert.equal(getActiveAccessibilityPreferences().contrastMode, 'high');
    assert.equal(getActiveAccessibilityPreferences().fontScale, 'xl');
    assert.equal(getBootCachedAccessibilityPreferences().contrastMode, 'high');
    assert.equal(getBootCachedAccessibilityPreferences().fontScale, 'xl');
    assert.equal(
      resolveEffectiveHighContrast(
        getActiveAccessibilityPreferences().contrastMode,
      ),
      true,
    );
    assert.equal(notifications.length, 0);

    const optimisticCardHtml = renderToStaticMarkup(
      React.createElement(AccessibilityPreferencesCard, {
        user: { ...user, ...getActiveAccessibilityPreferences() },
      }),
    );
    assert.match(optimisticCardHtml, /WCAG AAA 高对比度生效中/);

    // Simulate API failure -> full rollback of local state, external store, boot cache, and live preview
    rejectSave(new ApiError(503, '网络连接超时'));
    await commitPromise;

    assert.equal(currentSaving, false);
    assert.equal(currentError, '网络连接超时');
    assert.equal(currentPrefs.contrastMode, 'system');
    assert.equal(currentPrefs.fontScale, 'md');
    assert.equal(syncedHistory.length, 2);
    assert.equal(getActiveAccessibilityPreferences().contrastMode, 'system');
    assert.equal(getActiveAccessibilityPreferences().fontScale, 'md');
    assert.equal(
      getBootCachedAccessibilityPreferences().contrastMode,
      'system',
    );
    assert.equal(getBootCachedAccessibilityPreferences().fontScale, 'md');
    assert.equal(
      resolveEffectiveHighContrast(
        getActiveAccessibilityPreferences().contrastMode,
      ),
      false,
    );
    assert.equal(notifications.length, 0);

    const rolledBackCardHtml = renderToStaticMarkup(
      React.createElement(AccessibilityPreferencesCard, {
        user: { ...user, ...getActiveAccessibilityPreferences() },
      }),
    );
    assert.match(rolledBackCardHtml, /标准对比度/);
    assert.doesNotMatch(rolledBackCardHtml, /WCAG AAA 高对比度生效中/);

    // Now verify successful slow-network commit
    let resolveSecondSave!: (value: AccessibilityPreferences) => void;
    const secondSave = new Promise<AccessibilityPreferences>((res) => {
      resolveSecondSave = res;
    });
    const updatedCalls: AccessibilityPreferences[] = [];
    const secondCommit =
      executeOptimisticPreferencesCommit<AccessibilityPreferences>({
        savingRef,
        prefsRef,
        patch: { fontFamily: 'system' },
        successMessage: () => '阅读字体已切换为「系统无障碍字体」',
        save: () => secondSave,
        syncCache: (next) => {
          setCachedAccessibilityPreferences(next, user.id);
        },
        onUpdated: (next) => {
          updatedCalls.push(next);
        },
        onNotify: (message, tone) => {
          notifications.push({ message, tone });
        },
        fallbackErrorMessage: '更新无障碍偏好失败，请稍后重试',
        setPrefs: (next) => {
          currentPrefs = next;
        },
        setSaving: (next) => {
          currentSaving = next;
        },
        setError: (next) => {
          currentError = next;
        },
      });

    assert.equal(getActiveAccessibilityPreferences().fontFamily, 'system');
    const serverConfirmed: AccessibilityPreferences = {
      ...initialPrefs,
      fontFamily: 'system',
    };
    resolveSecondSave(serverConfirmed);
    await secondCommit;

    assert.equal(currentSaving, false);
    assert.equal(currentError, null);
    assert.equal(getActiveAccessibilityPreferences().fontFamily, 'system');
    assert.equal(updatedCalls.length, 1);
    assert.equal(notifications.length, 1);
    assert.equal(notifications[0]?.tone, 'success');
    void resolveSave;
  });

  it('rolls back display preferences cache cleanly without duplicate notifications on failure', async () => {
    const user = makeUser({
      id: 'user-display-rollback',
      alwaysExpandCw: false,
      mediaDisplayMode: 'hide_sensitive',
    });
    const initialDisplay = syncActiveDisplayPreferencesUser(user);
    assert.equal(initialDisplay.mediaDisplayMode, 'hide_sensitive');

    const savingRef = { current: false };
    const prefsRef = { current: initialDisplay };
    let currentPrefs = initialDisplay;
    let currentError: string | null = null;
    const notifications: string[] = [];

    let rejectSave!: (reason?: unknown) => void;
    const pendingSave = new Promise<DisplayPreferences>((_, rej) => {
      rejectSave = rej;
    });

    const commitPromise =
      executeOptimisticPreferencesCommit<DisplayPreferences>({
        savingRef,
        prefsRef,
        patch: { mediaDisplayMode: 'show_all' },
        successMessage: () => '已切换',
        save: () => pendingSave,
        syncCache: (next) => {
          setCachedDisplayPreferences(next, user.id);
        },
        onNotify: (message) => {
          notifications.push(message);
        },
        fallbackErrorMessage: '更新内容展示偏好失败，请稍后重试',
        setPrefs: (next) => {
          currentPrefs = next;
        },
        setSaving: () => {},
        setError: (next) => {
          currentError = next;
        },
      });

    assert.equal(getActiveDisplayPreferences().mediaDisplayMode, 'show_all');

    rejectSave(new Error('network down'));
    await commitPromise;

    assert.equal(currentPrefs.mediaDisplayMode, 'hide_sensitive');
    assert.equal(
      getActiveDisplayPreferences().mediaDisplayMode,
      'hide_sensitive',
    );
    assert.equal(currentError, '更新内容展示偏好失败，请稍后重试');
    assert.equal(notifications.length, 0);
  });
});
