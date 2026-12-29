import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  areSearchTermsEqual,
  buildSearchSnippet,
  doesMessageMatchHighlightTerms,
  mergeUniqueById,
  resolveDmJumpAction,
  resolveNextThreadSearchIndex,
  resolveSidebarPanelMode,
  splitTextByKeywords,
} from '../client/src/lib/dm-state';
import { getMessagesWith, searchMessages } from '../client/src/lib/dmApi';
import { DM_SEARCH_MAX_TERMS, parseDmSearchTerms } from '../shared/dm';

describe('DM history search client helpers & API contract', () => {
  describe('parseDmSearchTerms', () => {
    it('splits whitespace, deduplicates case-insensitively, and caps at 4 terms', () => {
      assert.deepEqual(parseDmSearchTerms('   '), []);
      assert.deepEqual(
        parseDmSearchTerms('  React  react  火星 基地 计划 额外项 '),
        ['React', '火星', '基地', '计划'],
      );
      assert.equal(
        parseDmSearchTerms('a b c d e f').length,
        DM_SEARCH_MAX_TERMS,
      );
    });
  });

  describe('splitTextByKeywords', () => {
    it('splits case-insensitively with regex escaping and keeps HTML/XSS payloads as plain text', () => {
      const segments = splitTextByKeywords(
        '查看 <img src=x onerror=alert(1)> 100% React 链接',
        ['react', '100%', '<img'],
      );
      const matchedTexts = segments.filter((s) => s.matched).map((s) => s.text);
      assert.deepEqual(matchedTexts, ['<img', '100%', 'React']);
      assert.equal(
        segments.map((s) => s.text).join(''),
        '查看 <img src=x onerror=alert(1)> 100% React 链接',
      );
    });

    it('handles single and two-character CJK substrings', () => {
      const segments = splitTextByKeywords('周末一起去喝茶聊天', ['茶']);
      assert.deepEqual(segments, [
        { text: '周末一起去喝', matched: false, start: 0 },
        { text: '茶', matched: true, start: 6 },
        { text: '聊天', matched: false, start: 7 },
      ]);
    });
  });

  describe('buildSearchSnippet', () => {
    it('centers long content around the earliest match with ellipsis', () => {
      const longText = `${'前缀填充内容'.repeat(20)}关键链接目标${'后缀填充内容'.repeat(20)}`;
      const snippet = buildSearchSnippet(longText, ['关键链接目标'], 40);
      assert.ok(snippet.includes('关键链接目标'));
      assert.ok(snippet.startsWith('…'));
      assert.ok(snippet.endsWith('…'));
      assert.ok(snippet.length <= 42);
    });
  });

  describe('mergeUniqueById', () => {
    it('appends new items while preserving existing order and skipping duplicates', () => {
      const merged = mergeUniqueById(
        [{ id: 'm1' }, { id: 'm2' }],
        [{ id: 'm2' }, { id: 'm3' }],
      );
      assert.deepEqual(merged, [{ id: 'm1' }, { id: 'm2' }, { id: 'm3' }]);
    });
  });

  describe('resolveNextThreadSearchIndex', () => {
    it('returns -1 when total is 0 or negative', () => {
      assert.equal(
        resolveNextThreadSearchIndex({
          currentIndex: -1,
          total: 0,
          direction: 'next',
        }),
        -1,
      );
      assert.equal(
        resolveNextThreadSearchIndex({
          currentIndex: 0,
          total: -2,
          direction: 'prev',
        }),
        -1,
      );
    });

    it('lands on index 0 for next and last index for prev when unpositioned (-1)', () => {
      assert.equal(
        resolveNextThreadSearchIndex({
          currentIndex: -1,
          total: 3,
          direction: 'next',
        }),
        0,
      );
      assert.equal(
        resolveNextThreadSearchIndex({
          currentIndex: -1,
          total: 3,
          direction: 'prev',
        }),
        2,
      );
      assert.equal(
        resolveNextThreadSearchIndex({
          currentIndex: -1,
          total: 1,
          direction: 'prev',
        }),
        0,
      );
    });

    it('wraps cyclically for both directions and recovers from out-of-bounds indices', () => {
      assert.equal(
        resolveNextThreadSearchIndex({
          currentIndex: 0,
          total: 3,
          direction: 'next',
        }),
        1,
      );
      assert.equal(
        resolveNextThreadSearchIndex({
          currentIndex: 2,
          total: 3,
          direction: 'next',
        }),
        0,
      );
      assert.equal(
        resolveNextThreadSearchIndex({
          currentIndex: 0,
          total: 3,
          direction: 'prev',
        }),
        2,
      );
      assert.equal(
        resolveNextThreadSearchIndex({
          currentIndex: 5,
          total: 3,
          direction: 'next',
        }),
        0,
      );
      assert.equal(
        resolveNextThreadSearchIndex({
          currentIndex: 5,
          total: 3,
          direction: 'prev',
        }),
        2,
      );
    });
  });

  describe('resolveDmJumpAction', () => {
    it('returns switch-peer-and-queue when activePeerId differs from targetPeerId', () => {
      assert.equal(
        resolveDmJumpAction({
          activePeerId: null,
          activePeerLoadedId: null,
          targetPeerId: 'bob',
          targetMessageLoaded: false,
        }),
        'switch-peer-and-queue',
      );
      assert.equal(
        resolveDmJumpAction({
          activePeerId: 'carol',
          activePeerLoadedId: 'carol',
          targetPeerId: 'bob',
          targetMessageLoaded: true,
        }),
        'switch-peer-and-queue',
      );
    });

    it('returns load-around-now when target peer is active but still loading or message is not in window', () => {
      assert.equal(
        resolveDmJumpAction({
          activePeerId: 'bob',
          activePeerLoadedId: null,
          targetPeerId: 'bob',
          targetMessageLoaded: false,
        }),
        'load-around-now',
      );
      assert.equal(
        resolveDmJumpAction({
          activePeerId: 'bob',
          activePeerLoadedId: 'carol',
          targetPeerId: 'bob',
          targetMessageLoaded: true,
        }),
        'load-around-now',
      );
      assert.equal(
        resolveDmJumpAction({
          activePeerId: 'bob',
          activePeerLoadedId: 'bob',
          targetPeerId: 'bob',
          targetMessageLoaded: false,
        }),
        'load-around-now',
      );
    });

    it('returns scroll-local only when target peer is loaded and target message is already rendered', () => {
      assert.equal(
        resolveDmJumpAction({
          activePeerId: 'bob',
          activePeerLoadedId: 'bob',
          targetPeerId: 'bob',
          targetMessageLoaded: true,
        }),
        'scroll-local',
      );
    });
  });

  describe('resolveSidebarPanelMode', () => {
    it('enforces deterministic priority: loading -> error -> search -> empty -> list', () => {
      assert.equal(
        resolveSidebarPanelMode({
          loadingList: true,
          listError: 'err',
          conversationSearch: 'alpha',
          conversationCount: 0,
        }),
        'loading',
      );
      assert.equal(
        resolveSidebarPanelMode({
          loadingList: false,
          listError: 'err',
          conversationSearch: 'alpha',
          conversationCount: 0,
        }),
        'error',
      );
      assert.equal(
        resolveSidebarPanelMode({
          loadingList: false,
          listError: null,
          conversationSearch: '  alpha ',
          conversationCount: 0,
        }),
        'search',
      );
      assert.equal(
        resolveSidebarPanelMode({
          loadingList: false,
          listError: null,
          conversationSearch: '   ',
          conversationCount: 0,
        }),
        'empty',
      );
      assert.equal(
        resolveSidebarPanelMode({
          loadingList: false,
          listError: null,
          conversationSearch: '',
          conversationCount: 2,
        }),
        'list',
      );
    });

    it('keeps list mode instead of empty when conversationCount is 0 but hasMoreConversations or loadingMoreConversations is true', () => {
      assert.equal(
        resolveSidebarPanelMode({
          loadingList: false,
          listError: null,
          conversationSearch: '',
          conversationCount: 0,
          hasMoreConversations: true,
          loadingMoreConversations: false,
        }),
        'list',
      );
      assert.equal(
        resolveSidebarPanelMode({
          loadingList: false,
          listError: null,
          conversationSearch: '',
          conversationCount: 0,
          hasMoreConversations: false,
          loadingMoreConversations: true,
        }),
        'list',
      );
      assert.equal(
        resolveSidebarPanelMode({
          loadingList: false,
          listError: null,
          conversationSearch: '',
          conversationCount: 0,
          hasMoreConversations: true,
          loadingMoreConversations: true,
        }),
        'list',
      );
      assert.equal(
        resolveSidebarPanelMode({
          loadingList: false,
          listError: null,
          conversationSearch: '',
          conversationCount: 0,
          hasMoreConversations: false,
          loadingMoreConversations: false,
        }),
        'empty',
      );
    });
  });

  describe('doesMessageMatchHighlightTerms', () => {
    it('returns false for empty terms, empty content, or recalled messages', () => {
      assert.equal(doesMessageMatchHighlightTerms('会议方案', null, []), false);
      assert.equal(doesMessageMatchHighlightTerms('', null, ['会议']), false);
      assert.equal(
        doesMessageMatchHighlightTerms('会议方案', '2026-06-01T00:00:00.000Z', [
          '会议',
        ]),
        false,
      );
      assert.equal(
        doesMessageMatchHighlightTerms('会议方案', null, ['   ']),
        false,
      );
    });

    it('matches case-insensitively across multiple terms', () => {
      assert.equal(
        doesMessageMatchHighlightTerms('React 性能隔离方案', null, ['react']),
        true,
      );
      assert.equal(
        doesMessageMatchHighlightTerms('常规历史消息', null, ['火星', '方案']),
        false,
      );
      assert.equal(
        doesMessageMatchHighlightTerms('火星基地计划', null, [
          '不存在',
          '基地',
        ]),
        true,
      );
    });
  });

  describe('areSearchTermsEqual', () => {
    it('compares term arrays by length and exact element order', () => {
      const sameRef = ['a', 'b'];
      assert.equal(areSearchTermsEqual(sameRef, sameRef), true);
      assert.equal(areSearchTermsEqual([], []), true);
      assert.equal(areSearchTermsEqual(['a', 'b'], ['a', 'b']), true);
      assert.equal(areSearchTermsEqual(['a', 'b'], ['b', 'a']), false);
      assert.equal(areSearchTermsEqual(['a'], ['a', 'b']), false);
    });
  });

  describe('api.searchMessages & api.getMessagesWith URL contracts', () => {
    it('serializes search and around/before/after query parameters properly', async () => {
      const originalFetch = globalThis.fetch;
      const requestedUrls: string[] = [];

      globalThis.fetch = (async (input: RequestInfo | URL) => {
        const url = typeof input === 'string' ? input : input.toString();
        requestedUrls.push(url);
        return new Response(
          JSON.stringify({
            query: 'test',
            terms: ['test'],
            box: 'inbox',
            peerId: null,
            conversations: [],
            messages: [],
            hasMore: false,
            nextCursor: null,
            peer: {
              id: 'peer-1',
              nickname: 'Peer',
              avatarSeed: 'peer-1',
              avatarUrl: '',
              bio: '',
            },
            total: 0,
            hasOlder: false,
            hasNewer: false,
            anchorMessageId: null,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }) as typeof fetch;

      try {
        await searchMessages({
          q: '火星 计划',
          box: 'inbox',
          limit: 20,
          cursor: '2026-06-01T10:00:00.000Z|m1',
        });
        await searchMessages({
          q: '会议',
          peerId: 'peer-1',
        });
        await getMessagesWith('peer-1', 50, 0);
        await getMessagesWith('peer-1', 50, 0, {
          aroundMessageId: 'msg-42',
        });
        await getMessagesWith('peer-1', 50, 0, {
          beforeMessageId: 'msg-10',
        });
        await getMessagesWith('peer-1', 50, 0, {
          afterMessageId: 'msg-90',
        });

        assert.deepEqual(requestedUrls, [
          '/api/messages/search?q=%E7%81%AB%E6%98%9F+%E8%AE%A1%E5%88%92&box=inbox&limit=20&cursor=2026-06-01T10%3A00%3A00.000Z%7Cm1',
          '/api/messages/search?q=%E4%BC%9A%E8%AE%AE&peerId=peer-1',
          '/api/messages/with/peer-1?limit=50&offset=0',
          '/api/messages/with/peer-1?limit=50&offset=0&aroundMessageId=msg-42',
          '/api/messages/with/peer-1?limit=50&offset=0&beforeMessageId=msg-10',
          '/api/messages/with/peer-1?limit=50&offset=0&afterMessageId=msg-90',
        ]);
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  });
});
