import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { isClientNoiseError as sharedIsClientNoiseError } from '@shared/clientErrorNoise';
import {
  MAX_HASHTAG_LENGTH,
  MAX_HASHTAGS_PER_POST,
  extractHashtagsFromContent as sharedExtractHashtags,
  isValidHashtag as sharedIsValidHashtag,
} from '@shared/hashtags';
import {
  MAX_MENTIONS_PER_POST,
  extractMentionTokens as sharedExtractMentionTokens,
  OFFICIAL_FEEDBACK_ALIASES as sharedOfficialAliases,
} from '@shared/mentions';
import {
  DEFAULT_POST_HEADLINE_FALLBACK,
  DEFAULT_POST_HEADLINE_MAX_LENGTH,
  DEFAULT_POST_HEADLINE_MIN_SENTENCE_BREAK_LENGTH,
  extractPostHeadline as sharedExtractPostHeadline,
} from '@shared/post-headline';
import {
  EXTERNAL_LINK_REL,
  extractUrlsFromContent as sharedExtractUrls,
  getPrimaryPreviewUrl as sharedGetPrimaryPreviewUrl,
  normalizeExternalUrl as sharedNormalizeExternalUrl,
  splitTextByUrls as sharedSplitTextByUrls,
} from '@shared/urls';
import { reportClientError } from '@/lib/errorReporter';
import {
  extractHashtagsFromContent as clientExtractHashtags,
  splitContentByHashtags,
} from '@/lib/hashtags';
import {
  buildMentionLookup,
  extractMentionTokens as clientExtractMentionTokens,
  OFFICIAL_MENTION_ALIASES,
  splitContentByMentions,
  splitEditorTextByMentions,
} from '@/lib/mentions';
import { parsePostContent } from '@/lib/postTextParser';
import {
  extractUrlsFromContent as clientExtractUrls,
  getPrimaryPreviewUrl as clientGetPrimaryPreviewUrl,
} from '@/lib/urlParser';
import { extractMentionTokens as backendExtractMentionTokens } from '../src/lib/mentions';
import { OFFICIAL_FEEDBACK_ALIASES as backendOfficialAliases } from '../src/lib/official';
import {
  MAX_HASHTAG_LENGTH as backendMaxHashtagLength,
  mergePostTags,
  sanitizeTags,
} from '../src/lib/validation';
import { isClientNoiseError as backendIsClientNoiseError } from '../src/routes/signals';

test('mentions: frontend, backend, and shared modules expose identical rules and outputs', () => {
  assert.equal(backendExtractMentionTokens, sharedExtractMentionTokens);
  assert.equal(clientExtractMentionTokens, sharedExtractMentionTokens);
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
  assert.equal(clientExtractHashtags, sharedExtractHashtags);
  assert.equal(backendMaxHashtagLength, MAX_HASHTAG_LENGTH);

  const longTag = 'a'.repeat(30);
  const sample = `#React #前端开发 #React path/not#tag #${longTag}`;
  const expected = ['React', '前端开发', 'a'.repeat(MAX_HASHTAG_LENGTH)];

  assert.deepEqual(sharedExtractHashtags(sample), expected);
  assert.deepEqual(clientExtractHashtags(sample), expected);

  const manyTags = Array.from({ length: 12 }, (_, i) => `#tag_${i}`).join(' ');
  assert.equal(sharedExtractHashtags(manyTags).length, MAX_HASHTAGS_PER_POST);
  assert.deepEqual(
    clientExtractHashtags(manyTags),
    sharedExtractHashtags(manyTags),
  );

  const segments = splitContentByHashtags(`Hello #${longTag} world`);
  const tagSegment = segments.find((s) => s.type === 'tag');
  assert.ok(tagSegment);
  assert.equal(tagSegment.value, 'a'.repeat(MAX_HASHTAG_LENGTH));

  // Reject pure numeric, symbol-only, and bracket-prefixed noise tags while preserving valid tech tags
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
  assert.equal(clientExtractUrls, sharedExtractUrls);
  assert.equal(clientGetPrimaryPreviewUrl, sharedGetPrimaryPreviewUrl);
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

test('postTextParser: single-pass parsePostContent matches legacy 3-stage split, inline tags, and primaryPreviewUrl', () => {
  const mentions = [
    {
      userId: 'u-alice',
      nickname: 'Alice',
      matchedText: 'Alice',
      isOfficial: false,
    },
    {
      userId: 'official_feedback',
      nickname: '官方反馈',
      matchedText: '官方',
      isOfficial: true,
      officialBadge: '官方',
    },
  ];
  const sample =
    '🚀 欢迎 @Alice 和 @官方 体验 #Cloudflare 与 #AI安全！忽略 #106、@unknown 与 dev@example.com，详情见 https://en.wikipedia.org/wiki/Foo_(bar))，备用链接 https://example.com/second。';

  let parseCalls = 0;
  const g = globalThis as {
    __ATD_PERF_HOOK__?: { onHashtagTextParse?: (content: string) => void };
  };
  const prevHook = g.__ATD_PERF_HOOK__;
  g.__ATD_PERF_HOOK__ = {
    onHashtagTextParse: () => {
      parseCalls += 1;
    },
  };

  try {
    const parsed = parsePostContent(sample, mentions);
    assert.equal(parseCalls, 1);

    // Compare against legacy 3-stage pipeline (coalescing adjacent plain tokens)
    const lookup = buildMentionLookup(mentions);
    const legacyTokens: Array<
      | { type: 'url'; value: string }
      | { type: 'tag'; value: string; raw: string }
      | { type: 'mention'; raw: string; userId: string }
      | { type: 'plain'; value: string }
    > = [];
    const pushPlain = (val: string) => {
      const last = legacyTokens[legacyTokens.length - 1];
      if (last && last.type === 'plain') {
        last.value += val;
      } else {
        legacyTokens.push({ type: 'plain', value: val });
      }
    };
    for (const part of sharedSplitTextByUrls(sample)) {
      if (part.type === 'url') {
        legacyTokens.push({ type: 'url', value: part.value });
        continue;
      }
      for (const seg of splitContentByHashtags(part.value)) {
        if (seg.type === 'tag') {
          legacyTokens.push({ type: 'tag', value: seg.value, raw: seg.raw });
          continue;
        }
        for (const mSeg of splitContentByMentions(seg.value, lookup)) {
          if (mSeg.type === 'mention') {
            legacyTokens.push({
              type: 'mention',
              raw: mSeg.raw,
              userId: mSeg.mention.userId,
            });
          } else {
            pushPlain(mSeg.value);
          }
        }
      }
    }

    const actualTokens = parsed.nodes.map((node) => {
      if (node.type === 'mention') {
        return {
          type: 'mention' as const,
          raw: node.raw,
          userId: node.mention.userId,
        };
      }
      if (node.type === 'tag') {
        return { type: 'tag' as const, value: node.value, raw: node.raw };
      }
      if (node.type === 'url') {
        return { type: 'url' as const, value: node.value };
      }
      return { type: 'plain' as const, value: node.value };
    });

    assert.deepEqual(actualTokens, legacyTokens);
    assert.deepEqual(
      Array.from(parsed.inlineTags),
      sharedExtractHashtags(sample),
    );
    assert.equal(parsed.primaryPreviewUrl, sharedGetPrimaryPreviewUrl(sample));
    assert.equal(
      parsed.primaryPreviewUrl,
      'https://en.wikipedia.org/wiki/Foo_(bar)',
    );
  } finally {
    if (prevHook === undefined) {
      delete g.__ATD_PERF_HOOK__;
    } else {
      g.__ATD_PERF_HOOK__ = prevHook;
    }
  }
});

test('post-headline: shared, backend, and frontend use unified smart headline extraction rules', () => {
  assert.equal(DEFAULT_POST_HEADLINE_FALLBACK, '社区动态');
  assert.equal(DEFAULT_POST_HEADLINE_MAX_LENGTH, 60);
  assert.equal(DEFAULT_POST_HEADLINE_MIN_SENTENCE_BREAK_LENGTH, 32);

  // Verify frontend and backend modules import shared post-headline and have no duplicate implementations
  const communityPageSource = readFileSync(
    new URL('../client/src/pages/CommunityPage.tsx', import.meta.url),
    'utf8',
  );
  assert.equal(
    communityPageSource.includes('@shared/post-headline'),
    true,
    'CommunityPage.tsx must import extractPostHeadline from @shared/post-headline',
  );
  assert.equal(
    communityPageSource.includes('extractClientPostHeadline'),
    false,
    'CommunityPage.tsx must not retain duplicate extractClientPostHeadline implementation',
  );

  const edgeSeoSource = readFileSync(
    new URL('../src/lib/edge-seo.ts', import.meta.url),
    'utf8',
  );
  assert.equal(
    edgeSeoSource.includes('../../shared/post-headline'),
    true,
    'edge-seo.ts must import extractPostHeadline from ../../shared/post-headline',
  );
  assert.equal(
    edgeSeoSource.includes('function extractPostHeadline('),
    false,
    'edge-seo.ts must not retain a local extractPostHeadline implementation',
  );

  const seoRoutesSource = readFileSync(
    new URL('../src/routes/seo.ts', import.meta.url),
    'utf8',
  );
  assert.equal(
    seoRoutesSource.includes('../../shared/post-headline'),
    true,
    'seo.ts must import extractPostHeadline from ../../shared/post-headline',
  );

  // 1. Typical hotspot samples keep core product/entity names across short hooks
  const casioSample =
    '把 AI 聊天塞进 98KB！开发者在 Casio fx-9750GIII 图形计算器离线跑起 USTM-1 模型，仅 15.5 万参数';
  const casioDetailHeadline = sharedExtractPostHeadline(casioSample);
  assert.equal(
    casioDetailHeadline,
    '把 AI 聊天塞进 98KB！开发者在 Casio fx-9750GIII 图形计算器离线跑起 USTM-1 模型...',
  );
  assert.equal(casioDetailHeadline.includes('Casio fx-9750GIII'), true);
  assert.equal(casioDetailHeadline.includes('USTM-1'), true);
  assert.equal(sharedExtractPostHeadline(casioSample, 80), casioSample);

  const awsSample =
    '跨区多账号运维提效！AWS Systems Manager Quick Setup 新增含台北在内的 15 个区域，强化主机基线与漂移自动修复';
  const awsDetailHeadline = sharedExtractPostHeadline(awsSample);
  assert.equal(
    awsDetailHeadline,
    '跨区多账号运维提效！AWS Systems Manager Quick Setup 新增含台北在内的 15 个区域...',
  );
  assert.equal(
    awsDetailHeadline.includes('AWS Systems Manager Quick Setup'),
    true,
  );
  assert.equal(sharedExtractPostHeadline(awsSample, 80), awsSample);

  const m365Sample =
    '圣诞前夕终于松口气！困扰企业 IT 管理员逾一周的 Microsoft 365 桌面与网页端「无限重登」故障获修复';
  assert.equal(sharedExtractPostHeadline(m365Sample), m365Sample);

  // 2. Natural sentence break once accumulated prefix reaches minSentenceBreakLength (32)
  const longFirstSentence =
    'Workers HTMLRewriter 边缘 SEO 实践分享。包含更多部署细节与缓存命中率实测数据';
  assert.equal(
    sharedExtractPostHeadline(longFirstSentence),
    'Workers HTMLRewriter 边缘 SEO 实践分享',
  );

  // English sentence break requires whitespace after [.!?] so version numbers (11.4, Node.js) are preserved
  const englishVersionSample =
    'Node.js 22.11.4 LTS improves Cloudflare Workers parity! Read the full migration benchmark now.';
  assert.equal(
    sharedExtractPostHeadline(englishVersionSample),
    'Node.js 22.11.4 LTS improves Cloudflare Workers parity',
  );

  // 3. ASCII model/version tokens are never sliced in half during character fallback truncation
  const tightModelSample =
    '开发者在图形计算器上离线部署超轻量推理引擎fx-9750GIII并完成端到端交互测试';
  const tightModelHeadline = sharedExtractPostHeadline(tightModelSample, 24);
  assert.equal(
    tightModelHeadline,
    '开发者在图形计算器上离线部署超轻量推理引擎...',
  );
  assert.equal(tightModelHeadline.includes('fx-'), false);

  const versionBoundarySample =
    '系统底层内核升级至版本11.456789并带来显著延迟下降和内存优化';
  const versionBoundaryHeadline = sharedExtractPostHeadline(
    versionBoundarySample,
    14,
  );
  assert.equal(versionBoundaryHeadline, '系统底层内核升级至版本...');

  // 4. Multiline content uses first non-empty line, collapses whitespace, and blank content falls back
  assert.equal(
    sharedExtractPostHeadline(
      '\n\n  First   line   title  \nSecond line details',
    ),
    'First line title',
  );
  assert.equal(sharedExtractPostHeadline('   \r\n\t  '), '社区动态');

  // 5. Options object supports custom maxLength, minSentenceBreakLength, and fallback
  assert.equal(
    sharedExtractPostHeadline('边缘 SEO 实战总结。后面还有很多详细内容', {
      maxLength: 60,
      minSentenceBreakLength: 8,
    }),
    '边缘 SEO 实战总结',
  );
  assert.equal(
    sharedExtractPostHeadline('   ', { fallback: '默认标题' }),
    '默认标题',
  );
});
