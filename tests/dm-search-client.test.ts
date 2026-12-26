import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { api } from '../client/src/lib/api';
import {
  buildSearchSnippet,
  mergeUniqueById,
  splitTextByKeywords,
} from '../client/src/lib/dm-state';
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
        await api.searchMessages({
          q: '火星 计划',
          box: 'inbox',
          limit: 20,
          cursor: '2026-06-01T10:00:00.000Z|m1',
        });
        await api.searchMessages({
          q: '会议',
          peerId: 'peer-1',
        });
        await api.getMessagesWith('peer-1', 50, 0);
        await api.getMessagesWith('peer-1', 50, 0, {
          aroundMessageId: 'msg-42',
        });
        await api.getMessagesWith('peer-1', 50, 0, {
          beforeMessageId: 'msg-10',
        });
        await api.getMessagesWith('peer-1', 50, 0, {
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
