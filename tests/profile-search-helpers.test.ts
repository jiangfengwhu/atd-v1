import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildProfileActivityLoadKey,
  buildProfileActivitySearchParams,
  hasActiveProfileFilters,
  isSearchableProfileTab,
  reconcileSelectedFeaturedTag,
  toggleSelectedFeaturedTag,
} from '../client/src/lib/profile-search';
import {
  MAX_FEATURED_TAGS,
  normalizeFeaturedTagInput,
} from '../shared/featured-tags';

describe('Featured tag validation & profile in-page search helpers', () => {
  it('validates and normalizes featured tag inputs', () => {
    assert.equal(MAX_FEATURED_TAGS, 10);
    assert.deepEqual(normalizeFeaturedTagInput('  #摄影  '), {
      ok: true,
      tag: '摄影',
    });
    assert.deepEqual(normalizeFeaturedTagInput('##TypeScript_2026'), {
      ok: true,
      tag: 'TypeScript_2026',
    });
    assert.equal(normalizeFeaturedTagInput('   ').ok, false);
    assert.equal(normalizeFeaturedTagInput('#12345').ok, false);
    assert.equal(normalizeFeaturedTagInput('___').ok, false);
    assert.equal(normalizeFeaturedTagInput('tag with space').ok, false);
    assert.equal(normalizeFeaturedTagInput('a'.repeat(21)).ok, false);
  });

  it('builds activity search params only for posts and media tabs', () => {
    assert.equal(isSearchableProfileTab('posts'), true);
    assert.equal(isSearchableProfileTab('media'), true);
    assert.equal(isSearchableProfileTab('likes'), false);
    assert.equal(isSearchableProfileTab('comments'), false);
    assert.equal(isSearchableProfileTab('replies'), false);

    assert.equal(
      buildProfileActivitySearchParams('posts', { query: '  ', tag: null }),
      undefined,
    );
    assert.deepEqual(
      buildProfileActivitySearchParams('posts', {
        query: ' 胶片 ',
        tag: '摄影',
      }),
      { q: '胶片', tag: '摄影' },
    );
    assert.deepEqual(
      buildProfileActivitySearchParams('media', {
        query: '',
        tag: '旅行',
      }),
      { tag: '旅行' },
    );
    assert.equal(
      buildProfileActivitySearchParams('likes', {
        query: '胶片',
        tag: '摄影',
      }),
      undefined,
    );
  });

  it('toggles featured tag selection case-insensitively and computes reset/load keys', () => {
    assert.equal(toggleSelectedFeaturedTag(null, 'TypeScript'), 'TypeScript');
    assert.equal(toggleSelectedFeaturedTag('TypeScript', 'typescript'), null);
    assert.equal(toggleSelectedFeaturedTag('TypeScript', '摄影'), '摄影');

    assert.equal(hasActiveProfileFilters({ query: '', tag: null }), false);
    assert.equal(hasActiveProfileFilters({ query: '京都', tag: null }), true);
    assert.equal(hasActiveProfileFilters({ query: '', tag: '摄影' }), true);

    const unfilteredKey = buildProfileActivityLoadKey({
      userId: 'u1',
      tab: 'posts',
      refreshKey: 0,
      query: '',
      tag: null,
    });
    const filteredKey = buildProfileActivityLoadKey({
      userId: 'u1',
      tab: 'posts',
      refreshKey: 0,
      query: '京都',
      tag: '摄影',
    });
    const likesKey = buildProfileActivityLoadKey({
      userId: 'u1',
      tab: 'likes',
      refreshKey: 0,
      query: '京都',
      tag: '摄影',
    });

    assert.equal(unfilteredKey, 'u1:posts:0');
    assert.notEqual(filteredKey, unfilteredKey);
    assert.equal(likesKey, 'u1:likes:0');
  });

  it('reconciles selected featured tag case-insensitively when featured tags update', () => {
    assert.equal(reconcileSelectedFeaturedTag(null, [{ tag: '设计' }]), null);
    assert.equal(reconcileSelectedFeaturedTag('   ', [{ tag: '设计' }]), null);

    // Clears selection when the selected tag is removed
    assert.equal(
      reconcileSelectedFeaturedTag('设计', [{ tag: '摄影' }, { tag: '旅行' }]),
      null,
    );
    assert.equal(reconcileSelectedFeaturedTag('设计', []), null);

    // Keeps selection when other tags change but selected tag still exists (case-insensitive)
    assert.equal(
      reconcileSelectedFeaturedTag('TypeScript', [
        { tag: 'typescript' },
        { tag: '摄影' },
      ]),
      'TypeScript',
    );
    assert.equal(
      reconcileSelectedFeaturedTag('设计', [{ tag: '设计' }, { tag: '前端' }]),
      '设计',
    );
  });
});
