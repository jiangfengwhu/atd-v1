import assert from 'node:assert/strict';
import test from 'node:test';
import { isClientNoiseError as sharedIsClientNoiseError } from '@shared/clientErrorNoise';
import {
  HASHTAG_PATTERN,
  MAX_HASHTAG_LENGTH,
  MAX_HASHTAGS_PER_POST,
  extractHashtagsFromContent as sharedExtractHashtags,
  isValidHashtag as sharedIsValidHashtag,
} from '@shared/hashtags';
import {
  MAX_MENTIONS_PER_POST,
  MENTION_PATTERN,
  extractMentionTokens as sharedExtractMentionTokens,
  OFFICIAL_FEEDBACK_ALIASES as sharedOfficialAliases,
  URL_MASK_PATTERN,
} from '@shared/mentions';
import {
  EXTERNAL_LINK_REL,
  normalizeExternalUrl as sharedNormalizeExternalUrl,
  splitTextByUrls as sharedSplitTextByUrls,
} from '@shared/urls';
import { reportClientError } from '@/lib/errorReporter';
import {
  extractHashtagsFromContent as clientExtractHashtags,
  splitContentByHashtags,
} from '@/lib/hashtags';
import {
  extractMentionTokens as clientExtractMentionTokens,
  OFFICIAL_MENTION_ALIASES,
  splitContentByMentions,
  splitEditorTextByMentions,
} from '@/lib/mentions';
import {
  normalizeExternalUrl as clientNormalizeExternalUrl,
  splitTextByUrls as clientSplitTextByUrls,
} from '@/lib/urlParser';
import {
  extractMentionTokens as backendExtractMentionTokens,
  MAX_MENTIONS_PER_POST as backendMaxMentions,
  MENTION_PATTERN as backendMentionPattern,
  URL_MASK_PATTERN as backendUrlMaskPattern,
} from '../src/lib/mentions';
import { OFFICIAL_FEEDBACK_ALIASES as backendOfficialAliases } from '../src/lib/official';
import {
  extractHashtagsFromContent as backendExtractHashtags,
  HASHTAG_PATTERN as backendHashtagPattern,
  isValidHashtag as backendIsValidHashtag,
  MAX_HASHTAG_LENGTH as backendMaxHashtagLength,
  MAX_HASHTAGS_PER_POST as backendMaxHashtags,
  mergePostTags,
  sanitizeTags,
} from '../src/lib/validation';
import { isClientNoiseError as backendIsClientNoiseError } from '../src/routes/signals';

test('mentions: frontend, backend, and shared modules expose identical rules and outputs', () => {
  assert.equal(backendExtractMentionTokens, sharedExtractMentionTokens);
  assert.equal(clientExtractMentionTokens, sharedExtractMentionTokens);
  assert.equal(backendUrlMaskPattern, URL_MASK_PATTERN);
  assert.equal(backendMentionPattern, MENTION_PATTERN);
  assert.equal(backendMaxMentions, MAX_MENTIONS_PER_POST);
  assert.equal(backendOfficialAliases, sharedOfficialAliases);
  assert.deepEqual(
    Array.from(OFFICIAL_MENTION_ALIASES),
    Array.from(sharedOfficialAliases),
  );

  const sample =
    'Hi @Alice @alice @官方反馈 see https://example.com/@not_a_mention contact dev@example.com and @a.b plus @Bob_1';
  const expected = ['Alice', '官方反馈', 'Bob_1'];

  assert.deepEqual(sharedExtractMentionTokens(sample), expected);
  assert.deepEqual(backendExtractMentionTokens(sample), expected);
  assert.deepEqual(clientExtractMentionTokens(sample), expected);

  const manyMentions = Array.from({ length: 25 }, (_, i) => `@user_${i}`).join(
    ' ',
  );
  assert.equal(
    sharedExtractMentionTokens(manyMentions).length,
    MAX_MENTIONS_PER_POST,
  );
  assert.deepEqual(
    clientExtractMentionTokens(manyMentions),
    backendExtractMentionTokens(manyMentions),
  );

  // Frontend-only helpers continue to reuse shared patterns cleanly
  const editorSegments = splitEditorTextByMentions(
    'Visit https://x.com/@skip and ping @Alice',
    new Map(),
  );
  assert.equal(editorSegments.filter((s) => s.type === 'mention').length, 1);
  const mentionSegments = splitContentByMentions('Thanks @官方!', [
    {
      userId: 'official_feedback',
      nickname: '官方反馈',
      matchedText: '官方',
      isOfficial: true,
    },
  ]);
  assert.equal(mentionSegments.filter((s) => s.type === 'mention').length, 1);
});

test('hashtags: frontend, backend, and shared modules expose identical rules and outputs', () => {
  assert.equal(backendExtractHashtags, sharedExtractHashtags);
  assert.equal(clientExtractHashtags, sharedExtractHashtags);
  assert.equal(backendHashtagPattern, HASHTAG_PATTERN);
  assert.equal(backendMaxHashtags, MAX_HASHTAGS_PER_POST);
  assert.equal(backendMaxHashtagLength, MAX_HASHTAG_LENGTH);

  const longTag = 'a'.repeat(30);
  const sample = `#React #前端开发 #React path/not#tag #${longTag}`;
  const expected = ['React', '前端开发', 'a'.repeat(MAX_HASHTAG_LENGTH)];

  assert.deepEqual(sharedExtractHashtags(sample), expected);
  assert.deepEqual(backendExtractHashtags(sample), expected);
  assert.deepEqual(clientExtractHashtags(sample), expected);

  const manyTags = Array.from({ length: 12 }, (_, i) => `#tag_${i}`).join(' ');
  assert.equal(sharedExtractHashtags(manyTags).length, MAX_HASHTAGS_PER_POST);
  assert.deepEqual(
    clientExtractHashtags(manyTags),
    backendExtractHashtags(manyTags),
  );

  const segments = splitContentByHashtags(`Hello #${longTag} world`);
  const tagSegment = segments.find((s) => s.type === 'tag');
  assert.ok(tagSegment);
  assert.equal(tagSegment.value, 'a'.repeat(MAX_HASHTAG_LENGTH));

  // Reject pure numeric, symbol-only, and bracket-prefixed noise tags while preserving valid tech tags
  assert.equal(backendIsValidHashtag, sharedIsValidHashtag);
  assert.equal(sharedIsValidHashtag('106'), false);
  assert.equal(sharedIsValidHashtag('#2026'), false);
  assert.equal(sharedIsValidHashtag('123-456'), false);
  assert.equal(sharedIsValidHashtag('___'), false);
  assert.equal(sharedIsValidHashtag('Cloudflare'), true);
  assert.equal(sharedIsValidHashtag('AI安全'), true);
  assert.equal(sharedIsValidHashtag('Web3'), true);

  const noisyContent =
    '[#106] Toyotarou Tried To Draw [#NoiseTag] #2026 #123 #123-456 #___ #Cloudflare #AI安全 #Web3 #3D渲染 [讨论 #TypeScript]';
  const expectedClean = [
    'Cloudflare',
    'AI安全',
    'Web3',
    '3D渲染',
    'TypeScript',
  ];
  assert.deepEqual(sharedExtractHashtags(noisyContent), expectedClean);
  assert.deepEqual(backendExtractHashtags(noisyContent), expectedClean);
  assert.deepEqual(clientExtractHashtags(noisyContent), expectedClean);

  // mergePostTags and sanitizeTags also strip pure numeric and symbol-only extra tags
  assert.deepEqual(
    mergePostTags('[#106] Toyotarou #2026 #123 #Cloudflare', [
      '#106',
      '2026',
      '---',
      '#AI安全',
      'Web3',
    ]),
    ['Cloudflare', 'AI安全', 'Web3'],
  );
  assert.deepEqual(
    sanitizeTags(['#106', '2026', '___', 'Cloudflare', '#Web3']),
    ['Cloudflare', 'Web3'],
  );
});

test('clientErrorNoise: frontend and backend apply identical substring matching', () => {
  assert.equal(backendIsClientNoiseError, sharedIsClientNoiseError);

  const noiseCases: Array<[string, string]> = [
    ['Script error.', ''],
    ['Script error.', 'at https://cdn.example.com/app.js:1:1'],
    ['Uncaught Script error.', ''],
    ['ResizeObserver loop completed with undelivered notifications.', ''],
    ['Boom', 'at chrome-extension://abc123/content.js:12:4'],
    ['Boom', 'at moz-extension://abc123/content.js:12:4'],
    ['Boom', 'at safari-extension://abc123/content.js:12:4'],
  ];

  for (const [message, stack] of noiseCases) {
    assert.equal(
      sharedIsClientNoiseError(message, stack),
      true,
      `Expected noise for: ${message} | ${stack}`,
    );
    assert.equal(
      backendIsClientNoiseError(message, stack),
      true,
      `Expected backend noise for: ${message} | ${stack}`,
    );
  }

  assert.equal(
    sharedIsClientNoiseError('TypeError: Cannot read properties of null', ''),
    false,
  );
  assert.equal(
    backendIsClientNoiseError('TypeError: Cannot read properties of null', ''),
    false,
  );
});

test('errorReporter: drops Script error. before calling fetch and reports real errors', () => {
  const originalFetch = globalThis.fetch;
  const originalWindow = (globalThis as Record<string, unknown>).window;
  const fetchCalls: Array<{ url: string; body: string }> = [];

  (globalThis as Record<string, unknown>).window = {
    location: { pathname: '/posts/123' },
  };
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    fetchCalls.push({
      url: String(input),
      body: typeof init?.body === 'string' ? init.body : '',
    });
    return new Response(JSON.stringify({ ok: true }), { status: 202 });
  }) as typeof fetch;

  try {
    // Previously bypassed client filter because hay === 'script error.' never matched with trailing space or stack
    reportClientError({
      errorName: 'RuntimeError',
      message: 'Script error.',
      stack: '',
    });
    reportClientError({
      errorName: 'RuntimeError',
      message: 'Script error.',
      stack: 'at https://cdn.example.com/bundle.js:1:1',
    });
    reportClientError({
      errorName: 'RuntimeError',
      message: 'Uncaught Script error.',
      stack: '',
    });
    assert.equal(fetchCalls.length, 0);

    reportClientError({
      errorName: 'TypeError',
      message: 'Cannot read properties of undefined',
      stack: 'at PostCard.tsx:42:10',
    });
    assert.equal(fetchCalls.length, 1);
    assert.equal(fetchCalls[0].url, '/api/client-errors');
  } finally {
    globalThis.fetch = originalFetch;
    if (originalWindow === undefined) {
      delete (globalThis as Record<string, unknown>).window;
    } else {
      (globalThis as Record<string, unknown>).window = originalWindow;
    }
  }
});

test('urls: shared/urls and client urlParser expose identical safe URL parsing and ugc nofollow rel', () => {
  assert.equal(clientNormalizeExternalUrl, sharedNormalizeExternalUrl);
  assert.equal(clientSplitTextByUrls, sharedSplitTextByUrls);
  assert.equal(EXTERNAL_LINK_REL, 'ugc nofollow noopener noreferrer');

  assert.equal(
    sharedNormalizeExternalUrl('https://example.com/path_(1)).'),
    'https://example.com/path_(1)',
  );
  assert.equal(sharedNormalizeExternalUrl('javascript:alert(1)'), null);
  assert.equal(
    sharedNormalizeExternalUrl('data:text/html,<script>alert(1)</script>'),
    null,
  );

  const parts = sharedSplitTextByUrls(
    '看这里 https://example.com/docs，以及 javascript:alert(1)',
  );
  assert.deepEqual(parts, [
    { type: 'text', value: '看这里 ' },
    { type: 'url', value: 'https://example.com/docs' },
    { type: 'text', value: '，以及 javascript:alert(1)' },
  ]);
});
