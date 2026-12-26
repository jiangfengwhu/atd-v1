import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import {
  broadcastPostingDefaultsUpdated,
  migrateLegacyDefaultPostVisibility,
  POSTING_DEFAULTS_EVENT,
  type PostingDefaultsEventDetail,
  resolveComposerDraftPolicies,
  resolvePostingDefaults,
  shouldAutoMarkSensitiveMedia,
} from '@/lib/postingDefaults';
import {
  getDefaultPostVisibility,
  isLegacyDefaultPostVisibilityMigrated,
  setDefaultPostVisibility,
} from '@/lib/postVisibility';
import { SETTINGS_SECTIONS } from '@/lib/settingsRoutes';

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
let dispatchedEvents: CustomEvent<PostingDefaultsEventDetail>[];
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
      dispatchedEvents.push(event as CustomEvent<PostingDefaultsEventDetail>);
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

describe('Posting defaults resolution & composer policy precedence', () => {
  it('returns safe defaults when unauthenticated and no localStorage value exists', () => {
    assert.deepEqual(resolvePostingDefaults(null), {
      defaultPostVisibility: 'public',
      defaultReplyPolicy: 'everyone',
      defaultQuotePolicy: 'everyone',
      defaultSensitiveMedia: false,
    });
  });

  it('prefers server defaults over localStorage cache when migrated', () => {
    setDefaultPostVisibility('followers', 'u_1');
    storage.setItem('atd_default_post_visibility_migrated:u_1', '1');

    const resolved = resolvePostingDefaults({
      id: 'u_1',
      defaultPostVisibility: 'public',
      defaultReplyPolicy: 'mentioned',
      defaultQuotePolicy: 'nobody',
      defaultSensitiveMedia: true,
    });

    assert.deepEqual(resolved, {
      defaultPostVisibility: 'public',
      defaultReplyPolicy: 'mentioned',
      defaultQuotePolicy: 'nobody',
      defaultSensitiveMedia: true,
    });
  });

  it('applies account defaults on new post/reset, preserves restored drafts, and locks followers when quoting followers-only posts', () => {
    const accountDefaults = resolvePostingDefaults({
      id: 'u_2',
      defaultPostVisibility: 'unlisted',
      defaultReplyPolicy: 'following',
      defaultQuotePolicy: 'followers',
      defaultSensitiveMedia: true,
    });

    // New post / reset (no draft)
    assert.deepEqual(
      resolveComposerDraftPolicies({
        defaults: accountDefaults,
        draft: null,
        isQuotingFollowersOnly: false,
      }),
      {
        visibility: 'unlisted',
        replyPolicy: 'following',
        quotePolicy: 'followers',
      },
    );

    // Restored draft overrides account defaults
    assert.deepEqual(
      resolveComposerDraftPolicies({
        defaults: accountDefaults,
        draft: {
          visibility: 'public',
          replyPolicy: 'none',
          quotePolicy: 'nobody',
        },
        isQuotingFollowersOnly: false,
      }),
      {
        visibility: 'public',
        replyPolicy: 'none',
        quotePolicy: 'nobody',
      },
    );

    // Partial draft falls back to account defaults for missing fields
    assert.deepEqual(
      resolveComposerDraftPolicies({
        defaults: accountDefaults,
        draft: { visibility: 'public' },
        isQuotingFollowersOnly: false,
      }),
      {
        visibility: 'public',
        replyPolicy: 'following',
        quotePolicy: 'followers',
      },
    );

    // Quoting a followers-only post always locks visibility to followers
    assert.deepEqual(
      resolveComposerDraftPolicies({
        defaults: accountDefaults,
        draft: {
          visibility: 'public',
          replyPolicy: 'everyone',
          quotePolicy: 'everyone',
        },
        isQuotingFollowersOnly: true,
      }),
      {
        visibility: 'followers',
        replyPolicy: 'everyone',
        quotePolicy: 'everyone',
      },
    );
  });

  it('auto-marks sensitive media when defaultSensitiveMedia or content warning is active', () => {
    assert.equal(
      shouldAutoMarkSensitiveMedia({
        cwEnabled: false,
        contentWarning: '',
        defaultSensitiveMedia: true,
      }),
      true,
    );
    assert.equal(
      shouldAutoMarkSensitiveMedia({
        cwEnabled: true,
        contentWarning: '剧透预警',
        defaultSensitiveMedia: false,
      }),
      true,
    );
    assert.equal(
      shouldAutoMarkSensitiveMedia({
        cwEnabled: true,
        contentWarning: '   ',
        defaultSensitiveMedia: false,
      }),
      false,
    );
  });
});

describe('Legacy localStorage defaultPostVisibility one-time migration', () => {
  it('migrates non-public legacy localStorage once per userId and broadcasts update', async () => {
    setDefaultPostVisibility('followers', 'u_legacy');

    const calls: Array<{ defaultPostVisibility: string }> = [];
    const migrated = await migrateLegacyDefaultPostVisibility(
      { id: 'u_legacy', defaultPostVisibility: 'public' },
      async (payload) => {
        calls.push(payload);
        return {
          defaultPostVisibility: payload.defaultPostVisibility,
          defaultReplyPolicy: 'everyone',
          defaultQuotePolicy: 'everyone',
          defaultSensitiveMedia: false,
        };
      },
    );

    assert.equal(migrated, 'followers');
    assert.deepEqual(calls, [{ defaultPostVisibility: 'followers' }]);
    assert.equal(isLegacyDefaultPostVisibilityMigrated('u_legacy'), true);
    assert.equal(isLegacyDefaultPostVisibilityMigrated('u_other'), false);
    assert.equal(dispatchedEvents.length, 1);
    assert.equal(dispatchedEvents[0]?.type, POSTING_DEFAULTS_EVENT);
    assert.equal(
      dispatchedEvents[0]?.detail.defaultPostVisibility,
      'followers',
    );

    // Subsequent login after user explicitly switches back to public on another device must NOT re-migrate
    const secondAttempt = await migrateLegacyDefaultPostVisibility(
      { id: 'u_legacy', defaultPostVisibility: 'public' },
      async (payload) => {
        calls.push(payload);
        return {
          defaultPostVisibility: payload.defaultPostVisibility,
          defaultReplyPolicy: 'everyone',
          defaultQuotePolicy: 'everyone',
          defaultSensitiveMedia: false,
        };
      },
    );
    assert.equal(secondAttempt, null);
    assert.equal(calls.length, 1);
    assert.equal(
      resolvePostingDefaults({
        id: 'u_legacy',
        defaultPostVisibility: 'public',
      }).defaultPostVisibility,
      'public',
    );
  });

  it('does not overwrite non-public server preference and marks migrated', async () => {
    setDefaultPostVisibility('followers', 'u_server_wins');
    let called = false;
    const migrated = await migrateLegacyDefaultPostVisibility(
      { id: 'u_server_wins', defaultPostVisibility: 'unlisted' },
      async () => {
        called = true;
        return {
          defaultPostVisibility: 'followers',
          defaultReplyPolicy: 'everyone',
          defaultQuotePolicy: 'everyone',
          defaultSensitiveMedia: false,
        };
      },
    );

    assert.equal(migrated, null);
    assert.equal(called, false);
    assert.equal(isLegacyDefaultPostVisibilityMigrated('u_server_wins'), true);
    assert.equal(getDefaultPostVisibility('u_server_wins'), 'unlisted');
  });

  it('falls back gracefully without marking migrated when API request fails', async () => {
    setDefaultPostVisibility('followers', 'u_offline');

    const migrated = await migrateLegacyDefaultPostVisibility(
      { id: 'u_offline', defaultPostVisibility: 'public' },
      async () => {
        throw new Error('network error');
      },
    );

    assert.equal(migrated, null);
    assert.equal(isLegacyDefaultPostVisibilityMigrated('u_offline'), false);
    // Still preserves local legacy visibility until migration succeeds
    assert.equal(
      resolvePostingDefaults({
        id: 'u_offline',
        defaultPostVisibility: 'public',
      }).defaultPostVisibility,
      'followers',
    );
  });

  it('updates local cache, marks migrated, and dispatches event on broadcastPostingDefaultsUpdated', () => {
    broadcastPostingDefaultsUpdated({
      userId: 'u_bcast',
      defaultPostVisibility: 'unlisted',
      defaultReplyPolicy: 'following',
      defaultQuotePolicy: 'nobody',
      defaultSensitiveMedia: true,
    });

    assert.equal(getDefaultPostVisibility('u_bcast'), 'unlisted');
    assert.equal(isLegacyDefaultPostVisibilityMigrated('u_bcast'), true);
    assert.equal(dispatchedEvents.length, 1);
    assert.equal(dispatchedEvents[0]?.type, POSTING_DEFAULTS_EVENT);
    assert.deepEqual(dispatchedEvents[0]?.detail, {
      userId: 'u_bcast',
      defaultPostVisibility: 'unlisted',
      defaultReplyPolicy: 'following',
      defaultQuotePolicy: 'nobody',
      defaultSensitiveMedia: true,
    });
  });

  it('mentions default posting policy in /settings/feed route metadata', () => {
    const feedSection = SETTINGS_SECTIONS.find((s) => s.id === 'feed');
    assert.ok(feedSection);
    assert.match(feedSection.description, /默认发帖策略/);
  });
});
