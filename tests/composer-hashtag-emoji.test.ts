import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  extractHashtagTriggerBeforeCaret,
  mergeAndRankHashtagCandidates,
} from '@/lib/hashtags';
import { insertTextAtRange, sliceTextSafely } from '@/lib/textInsertion';

describe('extractHashtagTriggerBeforeCaret', () => {
  it('detects empty and non-empty hashtag queries at start or after whitespace', () => {
    assert.deepEqual(extractHashtagTriggerBeforeCaret('#', 1), {
      start: 0,
      end: 1,
      query: '',
    });
    assert.deepEqual(extractHashtagTriggerBeforeCaret('#前端开发', 5), {
      start: 0,
      end: 5,
      query: '前端开发',
    });
    assert.deepEqual(
      extractHashtagTriggerBeforeCaret('今天聊聊 #AI_Agent', 14),
      {
        start: 5,
        end: 14,
        query: 'AI_Agent',
      },
    );
    assert.deepEqual(extractHashtagTriggerBeforeCaret('你好#React', 8), {
      start: 2,
      end: 8,
      query: 'React',
    });
  });

  it('detects hashtag query when caret is in the middle of text', () => {
    const text = '欢迎讨论 #前端 架构设计';
    assert.deepEqual(extractHashtagTriggerBeforeCaret(text, 8), {
      start: 5,
      end: 8,
      query: '前端',
    });
  });

  it('ignores URL fragments and identifier-middle # symbols', () => {
    assert.equal(
      extractHashtagTriggerBeforeCaret('https://example.com/#id', 23),
      null,
    );
    assert.equal(
      extractHashtagTriggerBeforeCaret(
        '查看 https://example.com/docs?tab=1#section',
        42,
      ),
      null,
    );
    assert.equal(
      extractHashtagTriggerBeforeCaret('https://example.com/#中文', 23),
      null,
    );
    assert.equal(extractHashtagTriggerBeforeCaret('foo#bar', 7), null);
    assert.equal(extractHashtagTriggerBeforeCaret('C#', 2), null);
    assert.equal(extractHashtagTriggerBeforeCaret('item/#tag', 9), null);
    assert.equal(extractHashtagTriggerBeforeCaret('arr[#0', 6), null);
    assert.equal(extractHashtagTriggerBeforeCaret('##dup', 5), null);
  });

  it('detects hashtag after a URL separated by whitespace', () => {
    const text = 'https://example.com/page #开发日记';
    assert.deepEqual(extractHashtagTriggerBeforeCaret(text, text.length), {
      start: 25,
      end: 30,
      query: '开发日记',
    });
  });

  it('enforces MAX_HASHTAG_LENGTH (20 chars) limit on trigger query', () => {
    const exact20 = `#${'a'.repeat(20)}`;
    assert.deepEqual(
      extractHashtagTriggerBeforeCaret(exact20, exact20.length),
      {
        start: 0,
        end: 21,
        query: 'a'.repeat(20),
      },
    );

    const over20 = `#${'a'.repeat(21)}`;
    assert.equal(extractHashtagTriggerBeforeCaret(over20, over20.length), null);
  });
});

describe('mergeAndRankHashtagCandidates', () => {
  it('deduplicates case-insensitively and merges following flag and max metrics', () => {
    const result = mergeAndRankHashtagCandidates(
      [
        { tag: 'AI', postsCount: 12, heatScore: 80, isFollowing: false },
        { tag: '2026', postsCount: 99, heatScore: 999 }, // pure digits -> invalid
      ],
      [
        { tag: 'ai', postsCount: 25, heatScore: 120, isFollowing: true },
        { tag: '前端', postsCount: 40, heatScore: 150, isFollowing: false },
      ],
      '',
      8,
    );

    assert.equal(result.length, 2);
    // Followed topic ranks ahead of higher-heat unfollowed topic
    assert.equal(result[0]?.tag, 'AI');
    assert.equal(result[0]?.isFollowing, true);
    assert.equal(result[0]?.postsCount, 25);
    assert.equal(result[0]?.heatScore, 120);
    assert.equal(result[1]?.tag, '前端');
  });

  it('ranks exact match > prefix match > substring match when query is provided', () => {
    const result = mergeAndRankHashtagCandidates(
      [
        {
          tag: '我的前端笔记',
          postsCount: 200,
          heatScore: 500,
          isFollowing: true,
        },
        {
          tag: '前端工程化',
          postsCount: 50,
          heatScore: 100,
          isFollowing: false,
        },
        { tag: '前端', postsCount: 10, heatScore: 20, isFollowing: false },
      ],
      [],
      '前端',
      8,
    );

    assert.deepEqual(
      result.map((item) => item.tag),
      ['前端', '前端工程化', '我的前端笔记'],
    );
  });
});

describe('sliceTextSafely and insertTextAtRange', () => {
  it('truncates without breaking UTF-16 surrogate pairs', () => {
    // 'a' (1) + '😀' (2) + 'b' (1) = length 4
    const text = 'a😀b';
    assert.equal(sliceTextSafely(text, 2), 'a');
    assert.equal(sliceTextSafely(text, 3), 'a😀');
    assert.equal(sliceTextSafely(text, 4), 'a😀b');
  });

  it('inserts emoji in the middle of text and places caret right after emoji', () => {
    const res = insertTextAtRange('你好世界', 2, 2, '😀', 100, {
      atomicInsert: true,
    });
    assert.equal(res.inserted, true);
    assert.equal(res.nextValue, '你好😀世界');
    assert.equal(res.nextCaret, 4);
  });

  it('does not insert partial emoji when remaining space is smaller than surrogate pair', () => {
    const res = insertTextAtRange('abcd', 4, 4, '😀', 5, {
      atomicInsert: true,
    });
    assert.equal(res.inserted, false);
    assert.equal(res.nextValue, 'abcd');
    assert.equal(res.nextCaret, 4);
  });

  it('truncates trailing text safely without splitting surrogate pairs when inserting mid-text near maxLength', () => {
    // 'a' + '🚀' + 'b😀' -> length 6, maxLength 5 -> 'a🚀b' (length 4, avoids dangling high surrogate of 😀)
    const res = insertTextAtRange('ab😀', 1, 1, '🚀', 5, {
      atomicInsert: true,
    });
    assert.equal(res.inserted, true);
    assert.equal(res.nextValue, 'a🚀b');
    assert.equal(res.nextCaret, 3);
  });
});
