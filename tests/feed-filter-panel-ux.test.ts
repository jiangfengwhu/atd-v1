import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  FeedFilterPanel,
  parseHasList,
  SEARCH_SYNTAX_HINT_ITEMS,
  toggleContentType,
  validateStructuredFilterDates,
} from '@/components/FeedFilterPanel';
import { FeedSearchBox } from '@/components/FeedSearchBox';
import {
  getSearchCriteriaBadges,
  getSearchSuggestionOptionId,
  SearchSuggestionsDropdown,
} from '@/components/SearchSuggestionsDropdown';
import { createSearchDraftStore } from '@/lib/searchDraftStore';

describe('FeedFilterPanel alias normalization & content type toggle', () => {
  it('normalizes has=media to canonical image and deduplicates tokens', () => {
    assert.deepEqual(parseHasList('media'), ['image']);
    assert.deepEqual(parseHasList('MEDIA, image, link'), ['image', 'link']);
    assert.deepEqual(parseHasList('  poll , link , poll '), ['poll', 'link']);
    assert.deepEqual(parseHasList(''), []);
  });

  it('removes both media and image in a single click when toggling image off', () => {
    assert.deepEqual(toggleContentType(['media'], 'image'), []);
    assert.deepEqual(toggleContentType(['media', 'link'], 'image'), ['link']);
    assert.deepEqual(toggleContentType(['image', 'media', 'poll'], 'image'), [
      'poll',
    ]);
    assert.deepEqual(toggleContentType(['image'], 'image'), []);
  });

  it('writes canonical image when toggling image on and toggles other types independently', () => {
    assert.deepEqual(toggleContentType([], 'image'), ['image']);
    assert.deepEqual(toggleContentType(['link'], 'image'), ['link', 'image']);
    assert.deepEqual(toggleContentType(['link'], 'media'), ['link', 'image']);
    assert.deepEqual(toggleContentType(['image', 'link'], 'link'), ['image']);
  });
});

describe('validateStructuredFilterDates', () => {
  it('accepts empty or valid chronological date ranges', () => {
    assert.equal(validateStructuredFilterDates('', ''), null);
    assert.equal(validateStructuredFilterDates('2026-05-01', ''), null);
    assert.equal(validateStructuredFilterDates('', '2026-05-31'), null);
    assert.equal(
      validateStructuredFilterDates('2026-05-01', '2026-05-01'),
      null,
    );
    assert.equal(
      validateStructuredFilterDates('2026-05-01', '2026-05-31'),
      null,
    );
  });

  it('rejects malformed dates and inverted date ranges', () => {
    assert.match(
      validateStructuredFilterDates('2026-02-30', '') ?? '',
      /起始日期格式不正确/,
    );
    assert.match(
      validateStructuredFilterDates('', '2026-13-01') ?? '',
      /截止日期格式不正确/,
    );
    assert.match(
      validateStructuredFilterDates('2026-06-10', '2026-06-01') ?? '',
      /起始日期不能晚于截止日期/,
    );
  });
});

describe('FeedFilterPanel rendering structure, Chinese states, and collapsible syntax hints', () => {
  const noopApply = () => {};

  it('renders mobile panel with viewport height cap, internal scroll container, and sticky footer', () => {
    const html = renderToStaticMarkup(
      React.createElement(FeedFilterPanel, {
        variant: 'mobile',
        open: true,
        isAuthenticated: true,
        authorFilter: '',
        sinceFilter: '',
        untilFilter: '',
        langFilter: '',
        hasFilter: 'media',
        onApply: noopApply,
      }),
    );

    assert.match(html, /data-testid="mobile-filter-panel"/);
    assert.match(html, /max-h-\[calc\(100dvh-14\.5rem\)\]/);
    assert.match(html, /overflow-hidden/);
    assert.match(
      html,
      /data-testid="mobile-filter-scroll-body"[^>]*overflow-y-auto[^>]*overscroll-contain/,
    );
    assert.match(html, /data-testid="mobile-filter-footer"[^>]*border-t/);
    assert.match(html, /data-testid="mobile-filter-apply"/);
    assert.match(html, /重置/);
    assert.match(html, /应用筛选/);
    // has=media should activate the 含图 button
    assert.match(
      html,
      /data-testid="mobile-filter-has-image"[^>]*aria-pressed="true"/,
    );
  });

  it('collapses syntax hints by default and defines 11 interactive syntax items', () => {
    assert.equal(SEARCH_SYNTAX_HINT_ITEMS.length, 11);

    const html = renderToStaticMarkup(
      React.createElement(FeedFilterPanel, {
        variant: 'desktop',
        open: true,
        isAuthenticated: true,
        authorFilter: '',
        sinceFilter: '',
        untilFilter: '',
        langFilter: '',
        onApply: noopApply,
      }),
    );

    assert.match(html, /data-testid="desktop-search-syntax-toggle"/);
    assert.match(html, /aria-expanded="false"/);
    assert.match(html, /高级搜索语法/);
    // Collapsed by default: raw syntax items should not be rendered in default view
    assert.doesNotMatch(html, /from:作者/);
    assert.doesNotMatch(html, /lang:en/);
    assert.doesNotMatch(html, /since:2026-05-01/);
  });

  it('renders Chinese active states for only-me and mentions-me without exposing raw me', () => {
    const activeHtml = renderToStaticMarkup(
      React.createElement(FeedFilterPanel, {
        variant: 'mobile',
        open: true,
        isAuthenticated: true,
        authorFilter: 'me',
        mentionsFilter: 'me',
        sinceFilter: '',
        untilFilter: '',
        langFilter: '',
        onApply: noopApply,
      }),
    );

    assert.match(
      activeHtml,
      /data-testid="mobile-filter-only-me"[^>]*aria-pressed="true"/,
    );
    assert.match(
      activeHtml,
      /data-testid="mobile-filter-mentions-me"[^>]*aria-pressed="true"/,
    );
    assert.match(activeHtml, /已限定：仅看我自己/);
    assert.match(activeHtml, /已限定：提及我自己/);
    // Inputs must not expose literal value="me"
    assert.doesNotMatch(
      activeHtml,
      /data-testid="mobile-filter-author"[^>]*value="me"/,
    );
    assert.doesNotMatch(
      activeHtml,
      /data-testid="mobile-filter-mentions"[^>]*value="me"/,
    );

    const inactiveHtml = renderToStaticMarkup(
      React.createElement(FeedFilterPanel, {
        variant: 'desktop',
        open: true,
        isAuthenticated: true,
        authorFilter: '',
        mentionsFilter: '',
        sinceFilter: '',
        untilFilter: '',
        langFilter: '',
        onApply: noopApply,
      }),
    );

    assert.match(inactiveHtml, /placeholder="输入用户昵称或 ID"/);
    assert.doesNotMatch(inactiveHtml, /昵称、ID 或 me/);
  });
});

describe('FeedSearchBox and SearchSuggestionsDropdown natural language copy', () => {
  it('uses natural language multi-entity placeholders without raw operators', () => {
    const draftStore = createSearchDraftStore('');
    const baseProps = {
      draftStore,
      activeQuery: '',
      authorFilter: '',
      sinceFilter: '',
      untilFilter: '',
      langFilter: '',
      isAuthenticated: true,
      onSearchSubmit: () => {},
      onClearSearch: () => {},
      onClearActiveQueryOnEmpty: () => {},
      onApplyStructuredFilters: () => {},
    };

    const desktopHtml = renderToStaticMarkup(
      React.createElement(FeedSearchBox, { ...baseProps, variant: 'desktop' }),
    );
    const mobileHtml = renderToStaticMarkup(
      React.createElement(FeedSearchBox, { ...baseProps, variant: 'mobile' }),
    );

    assert.match(desktopHtml, /动态、用户、话题、公开列表或关注包/);
    assert.match(mobileHtml, /动态、用户、话题、列表或关注包/);
    assert.doesNotMatch(desktopHtml, /from:作者|lang:en/);
    assert.doesNotMatch(mobileHtml, /from:作者|lang:en/);
  });

  it('uses natural language empty history hint for authenticated users', () => {
    const html = renderToStaticMarkup(
      React.createElement(SearchSuggestionsDropdown, {
        open: true,
        searchInput: '',
        savedSearches: [],
        recentSearches: [],
        activeIndex: -1,
        onSelectSavedSearch: () => {},
        onDeleteSavedSearch: () => {},
        onSelectRecentSearch: () => {},
        onRemoveRecentSearch: () => {},
        onClearRecentSearches: () => {},
        isAuthenticated: true,
      }),
    );

    assert.match(html, /动态、用户、话题、公开列表与关注包/);
    assert.doesNotMatch(html, /from:作者|lang:en|#话题/);
  });

  it('renders WAI-ARIA combobox attributes and updated global aria-label on FeedSearchBox', () => {
    const draftStore = createSearchDraftStore('');
    const html = renderToStaticMarkup(
      React.createElement(FeedSearchBox, {
        variant: 'desktop',
        draftStore,
        activeQuery: '',
        authorFilter: '',
        sinceFilter: '',
        untilFilter: '',
        langFilter: '',
        isAuthenticated: true,
        onSearchSubmit: () => {},
        onClearSearch: () => {},
        onClearActiveQueryOnEmpty: () => {},
        onApplyStructuredFilters: () => {},
      }),
    );

    assert.match(html, /role="combobox"/);
    assert.match(html, /aria-autocomplete="list"/);
    assert.match(html, /aria-haspopup="listbox"/);
    assert.match(html, /aria-expanded="false"/);
    assert.match(html, /aria-label="全局搜索动态、用户、话题与列表"/);
    assert.doesNotMatch(html, /aria-label="搜索动态"/);
  });
});

describe('SearchSuggestionsDropdown ARIA structure and full criteria badges', () => {
  it('computes all 8 criteria badges including has multi-value/media alias, exclude, mentions, and domain', () => {
    const badges = getSearchCriteriaBadges({
      query: 'Cloudflare',
      author: 'me',
      since: '2026-05-01',
      until: '2026-05-31',
      lang: 'all',
      has: 'media, image, link, poll',
      exclude: '广告',
      mentions: 'me',
      domain: 'github.com',
    });

    assert.deepEqual(badges, [
      '含图',
      '含链接',
      '含投票',
      '作者:我自己',
      '排除:广告',
      '提及:我自己',
      '域名:github.com',
      '起始:2026-05-01',
      '截止:2026-05-31',
      '语言:全部语言',
    ]);

    const namedMentionsBadges = getSearchCriteriaBadges({
      query: '',
      author: 'alice',
      since: '',
      until: '',
      lang: '',
      has: 'video',
      exclude: '',
      mentions: 'bob',
      domain: '',
    });
    assert.deepEqual(namedMentionsBadges, [
      '类型:video',
      '作者:alice',
      '提及:bob',
    ]);
  });

  it('keeps non-option action buttons outside role="listbox" and assigns deterministic option IDs across all 4 groups', () => {
    const listboxId = 'test-search-listbox';
    const html = renderToStaticMarkup(
      React.createElement(SearchSuggestionsDropdown, {
        open: true,
        listboxId,
        searchInput: '',
        savedSearches: [
          {
            id: 'saved-1',
            query: 'Workers',
            author: 'me',
            since: '2026-05-01',
            until: '',
            lang: 'en',
            has: 'media,link',
            exclude: 'spam',
            mentions: 'me',
            domain: 'github.com',
            label: 'Workers 精选',
            normalizedKey: 'k1',
            createdAt: '2026-05-01T00:00:00Z',
            updatedAt: '2026-05-01T00:00:00Z',
          },
        ],
        recentSearches: [
          {
            query: 'Hono',
            author: '',
            since: '',
            until: '',
            lang: '',
            has: 'poll',
            exclude: '推广',
            mentions: 'alice',
            domain: 'hono.dev',
            normalizedKey: 'k2',
            updatedAt: 1,
          },
        ],
        suggestedUsers: [
          {
            id: 'u1',
            nickname: 'CloudflareDev',
            avatarSeed: 'seed',
            avatarUrl: '',
            bio: 'Workers fan',
            isPrivate: false,
            isOfficial: false,
            isSelf: false,
            isFollowing: false,
            hasRequestedFollow: false,
            followsYou: false,
            followersCount: 12,
          },
        ],
        suggestedTopics: [
          { tag: 'workers', postsCount: 5, heatScore: 10, isFollowing: false },
        ],
        activeIndex: 2,
        canSaveCurrentSearch: true,
        isCurrentSearchSaved: false,
        onToggleSaveCurrentSearch: () => {},
        onSelectSavedSearch: () => {},
        onDeleteSavedSearch: () => {},
        onSelectRecentSearch: () => {},
        onRemoveRecentSearch: () => {},
        onClearRecentSearches: () => {},
        isAuthenticated: true,
      }),
    );

    // Deterministic unique IDs for all 4 groups (flatIndex 0..3)
    for (let i = 0; i < 4; i++) {
      const expectedId = getSearchSuggestionOptionId(listboxId, i);
      const selected = i === 2 ? 'true' : 'false';
      assert.match(
        html,
        new RegExp(
          `id="${expectedId}"[^>]*role="option"[^>]*aria-selected="${selected}"`,
        ),
      );
    }

    // Full criteria badges rendered in markup
    assert.match(html, />含图</);
    assert.match(html, />含链接</);
    assert.match(html, />含投票</);
    assert.match(html, />排除:spam</);
    assert.match(html, />排除:推广</);
    assert.match(html, />提及:我自己</);
    assert.match(html, />提及:alice</);
    assert.match(html, />域名:github\.com</);
    assert.match(html, />域名:hono\.dev</);

    // Non-option actions ("保存当前搜索" and "清空最近搜索") must be OUTSIDE role="listbox"
    const listboxStart = html.indexOf(`id="${listboxId}" role="listbox"`);
    assert.ok(listboxStart > 0, 'listbox container should be rendered');
    const saveIdx = html.indexOf('保存当前搜索');
    assert.ok(
      saveIdx >= 0 && saveIdx < listboxStart,
      '保存当前搜索 should appear before role="listbox"',
    );
    const clearRecentIdx = html.indexOf('aria-label="清空最近搜索"');
    const lastOptionIdx = html.indexOf(
      `id="${getSearchSuggestionOptionId(listboxId, 3)}"`,
    );
    assert.ok(
      clearRecentIdx > lastOptionIdx,
      '清空最近搜索 should appear in footer outside role="listbox"',
    );
  });
});
