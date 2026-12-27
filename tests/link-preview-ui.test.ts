import assert from 'node:assert/strict';
import test from 'node:test';
import { hasPostDraftContent, sanitizePostDraft } from '@shared/post-drafts';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  COMPOSER_LINK_PREVIEW_DEBOUNCE_MS,
  ComposerLinkPreviewControl,
  createLinkPreviewDebouncer,
  shouldSkipLinkPreviewDebounce,
} from '@/components/ComposerLinkPreviewControl';
import {
  CLIENT_PREVIEW_CACHE_MAX,
  CLIENT_PREVIEW_CACHE_TTL_MS,
  CLIENT_PREVIEW_FALLBACK_CACHE_TTL_MS,
  clearClientLinkPreviewCache,
  enqueueLinkPreviewMeta,
  getCachedLinkPreview,
  getClientLinkPreviewCacheSize,
  LinkPreview,
  type LinkPreviewMeta,
  setCachedLinkPreview,
} from '@/components/LinkPreview';
import { validateAndBuildComposerPayloads } from '@/lib/composerSubmit';

test('LinkPreview renders without dismiss button by default and with accessible dismiss button when onDismiss is provided', () => {
  const plainHtml = renderToStaticMarkup(
    React.createElement(LinkPreview, {
      url: 'https://example.com/guide',
      compact: true,
    }),
  );
  assert.match(plainHtml, /data-testid="link-preview-card"/);
  assert.doesNotMatch(plainHtml, /data-testid="link-preview-dismiss-button"/);
  assert.doesNotMatch(plainHtml, /data-testid="link-preview-wrapper"/);

  let dismissed = false;
  const dismissableHtml = renderToStaticMarkup(
    React.createElement(LinkPreview, {
      url: 'https://example.com/guide',
      compact: true,
      onDismiss: () => {
        dismissed = true;
      },
      dismissLabel: '关闭链接预览卡片',
    }),
  );
  assert.equal(dismissed, false);
  assert.match(dismissableHtml, /data-testid="link-preview-wrapper"/);
  assert.match(dismissableHtml, /data-testid="link-preview-card"/);
  assert.match(dismissableHtml, /data-testid="link-preview-dismiss-button"/);
  assert.match(dismissableHtml, /type="button"/);
  assert.match(dismissableHtml, /aria-label="关闭链接预览卡片"/);
  // Button must be rendered outside the <a> element to prevent nested interactive elements
  const anchorCloseIdx = dismissableHtml.indexOf('</a>');
  const buttonOpenIdx = dismissableHtml.indexOf(
    'data-testid="link-preview-dismiss-button"',
  );
  assert.ok(
    anchorCloseIdx > 0 && buttonOpenIdx > anchorCloseIdx,
    'dismiss button must be a sibling after </a>, not nested inside <a>',
  );
});

test('shared post drafts preserve hideLinkPreview alongside poll.hideTotals', () => {
  const sanitized = sanitizePostDraft({
    content: '分享文章 https://example.com/post',
    hideLinkPreview: true,
    posts: [
      {
        content: '分享文章 https://example.com/post',
        dismissedImageUrls: [],
        hideLinkPreview: true,
      },
      {
        content: '第二条带投票',
        dismissedImageUrls: [],
        poll: {
          enabled: true,
          options: ['选项 A', '选项 B'],
          multiple: false,
          hideTotals: true,
          durationSeconds: 86400,
        },
      },
    ],
  });

  assert.ok(sanitized);
  assert.equal(sanitized.hideLinkPreview, true);
  assert.equal(sanitized.posts?.[0].hideLinkPreview, true);
  assert.equal(sanitized.posts?.[1].hideLinkPreview, undefined);
  assert.equal(sanitized.posts?.[1].poll?.hideTotals, true);
  assert.equal(
    hasPostDraftContent({ content: '', hideLinkPreview: true }),
    true,
  );
});

test('validateAndBuildComposerPayloads forwards hideLinkPreview for single and thread posts', () => {
  const res = validateAndBuildComposerPayloads({
    posts: [
      {
        id: 'p1',
        content: '首帖 https://example.com/one',
        pollEnabled: false,
        pollOptions: [],
        pollMultiple: false,
        pollDurationSeconds: 86400,
        autoImageAlt: '',
        dismissedImageUrls: [],
        failedImageUrls: [],
        cwEnabled: false,
        contentWarning: '',
        isSensitive: false,
        hideLinkPreview: true,
      },
      {
        id: 'p2',
        content: '次帖 https://example.com/two',
        pollEnabled: false,
        pollOptions: [],
        pollMultiple: false,
        pollDurationSeconds: 86400,
        autoImageAlt: '',
        dismissedImageUrls: [],
        failedImageUrls: [],
        cwEnabled: false,
        contentWarning: '',
        isSensitive: false,
        hideLinkPreview: false,
      },
    ],
    getPostImages: () => [],
    requireAltText: false,
    activeQuotedPostId: null,
  });

  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.equal(res.payloads[0].hideLinkPreview, true);
  assert.equal(res.payloads[1].hideLinkPreview, undefined);
});

test('createLinkPreviewDebouncer coalesces rapid edits within 400ms and skips wait for cached or image URLs', (t) => {
  clearClientLinkPreviewCache();
  t.mock.timers.enable(['setTimeout']);

  const committed: Array<string | null> = [];
  const debouncer = createLinkPreviewDebouncer((url) => {
    committed.push(url);
  });

  // Rapid intermediate prefixes should not commit before 400ms
  debouncer.schedule('https://example.com/a');
  t.mock.timers.tick(150);
  debouncer.schedule('https://example.com/ar');
  t.mock.timers.tick(150);
  debouncer.schedule('https://example.com/article');
  t.mock.timers.tick(COMPOSER_LINK_PREVIEW_DEBOUNCE_MS - 1);
  assert.deepEqual(committed, []);

  // Once 400ms elapses after the final edit, only the final URL commits
  t.mock.timers.tick(1);
  assert.deepEqual(committed, ['https://example.com/article']);

  // Direct image URLs skip debounce immediately
  assert.equal(
    shouldSkipLinkPreviewDebounce('https://example.com/cover.png'),
    true,
  );
  debouncer.schedule('https://example.com/cover.png');
  assert.deepEqual(committed, [
    'https://example.com/article',
    'https://example.com/cover.png',
  ]);

  // Cached non-expired URLs skip debounce immediately
  setCachedLinkPreview('https://example.com/cached-page', {
    resolved: true,
    title: '已缓存页面',
    description: '缓存摘要',
    imageUrl: '',
    siteName: 'Example',
    host: 'example.com',
  });
  assert.equal(
    shouldSkipLinkPreviewDebounce('https://example.com/cached-page'),
    true,
  );
  debouncer.schedule('https://example.com/cached-page');
  assert.deepEqual(committed, [
    'https://example.com/article',
    'https://example.com/cover.png',
    'https://example.com/cached-page',
  ]);

  // Clearing URL cancels pending timer and commits null immediately
  debouncer.schedule('https://example.com/pending-clear');
  t.mock.timers.tick(100);
  debouncer.schedule(null);
  t.mock.timers.tick(COMPOSER_LINK_PREVIEW_DEBOUNCE_MS);
  assert.deepEqual(committed, [
    'https://example.com/article',
    'https://example.com/cover.png',
    'https://example.com/cached-page',
    null,
  ]);

  debouncer.cancel();
  clearClientLinkPreviewCache();
});

test('client preview cache uses 60s TTL for fallback responses, 10m TTL for resolved responses, and evicts oldest entries past 200', async () => {
  clearClientLinkPreviewCache();

  const originalFetch = globalThis.fetch;
  const originalNow = Date.now;
  let fakeNow = 1_700_000_000_000;
  Date.now = () => fakeNow;

  let fetchCalls = 0;
  const responses: Array<Partial<LinkPreviewMeta> & { ok: boolean }> = [
    {
      ok: true,
      resolved: false,
      host: 'flaky.example.com',
      title: '',
      description: '',
      imageUrl: '',
      siteName: '',
    },
    {
      ok: true,
      resolved: true,
      host: 'flaky.example.com',
      title: '恢复后的完整标题',
      description: '完整预览摘要',
      imageUrl: 'https://flaky.example.com/og.png',
      siteName: 'Flaky',
    },
    {
      ok: true,
      resolved: true,
      host: 'flaky.example.com',
      title: '十分钟后刷新标题',
      description: '最新摘要',
      imageUrl: '',
      siteName: 'Flaky',
    },
  ];

  globalThis.fetch = (async () => {
    const payload = responses[Math.min(fetchCalls, responses.length - 1)];
    fetchCalls += 1;
    return new Response(JSON.stringify(payload), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  }) as typeof fetch;

  const fetchMeta = (url: string) =>
    new Promise<LinkPreviewMeta | null>((resolve) => {
      enqueueLinkPreviewMeta(url, resolve);
    });

  try {
    const targetUrl = 'https://flaky.example.com/post/1';

    // 1. Initial fetch returns resolved: false fallback
    const first = await fetchMeta(targetUrl);
    assert.equal(fetchCalls, 1);
    assert.equal(first?.resolved, false);

    // 2. Within 60s TTL, fallback is served from cache without refetching
    fakeNow += CLIENT_PREVIEW_FALLBACK_CACHE_TTL_MS - 1000;
    const second = await fetchMeta(targetUrl);
    assert.equal(fetchCalls, 1);
    assert.equal(second?.resolved, false);

    // 3. Past 60s TTL, expired fallback is evicted and fresh request succeeds
    fakeNow += 1000;
    const third = await fetchMeta(targetUrl);
    assert.equal(fetchCalls, 2);
    assert.equal(third?.resolved, true);
    assert.equal(third?.title, '恢复后的完整标题');

    // 4. Within 10m TTL, resolved metadata is served from cache
    fakeNow += CLIENT_PREVIEW_CACHE_TTL_MS - 1000;
    const fourth = await fetchMeta(targetUrl);
    assert.equal(fetchCalls, 2);
    assert.equal(fourth?.title, '恢复后的完整标题');

    // 5. Past 10m TTL, resolved metadata expires and refetches
    fakeNow += 1000;
    const fifth = await fetchMeta(targetUrl);
    assert.equal(fetchCalls, 3);
    assert.equal(fifth?.title, '十分钟后刷新标题');

    // 6. Cache capacity cap (200 entries) evicts oldest entries
    clearClientLinkPreviewCache();
    for (let i = 0; i < CLIENT_PREVIEW_CACHE_MAX + 5; i += 1) {
      setCachedLinkPreview(
        `https://cache.example.com/item-${i}`,
        {
          resolved: true,
          title: `Item ${i}`,
          description: '',
          imageUrl: '',
          siteName: 'Cache',
          host: 'cache.example.com',
        },
        fakeNow,
      );
    }
    assert.equal(getClientLinkPreviewCacheSize(), CLIENT_PREVIEW_CACHE_MAX);
    assert.equal(
      getCachedLinkPreview('https://cache.example.com/item-0', fakeNow),
      null,
    );
    assert.equal(
      getCachedLinkPreview('https://cache.example.com/item-4', fakeNow),
      null,
    );
    assert.equal(
      getCachedLinkPreview(
        `https://cache.example.com/item-${CLIENT_PREVIEW_CACHE_MAX + 4}`,
        fakeNow,
      )?.title,
      `Item ${CLIENT_PREVIEW_CACHE_MAX + 4}`,
    );
  } finally {
    globalThis.fetch = originalFetch;
    Date.now = originalNow;
    clearClientLinkPreviewCache();
  }
});

test('LinkPreview and ComposerLinkPreviewControl forward disabled state and render loading hint during debounce', () => {
  clearClientLinkPreviewCache();

  // LinkPreview with dismissDisabled and deferFetch
  const disabledLoadingHtml = renderToStaticMarkup(
    React.createElement(LinkPreview, {
      url: 'https://example.com/submitting',
      compact: true,
      deferFetch: true,
      onDismiss: () => {},
      dismissDisabled: true,
      dismissLabel: '关闭链接预览卡片',
    }),
  );
  assert.match(disabledLoadingHtml, /data-testid="link-preview-loading"/);
  assert.match(disabledLoadingHtml, /aria-busy="true"/);
  assert.match(
    disabledLoadingHtml,
    /data-testid="link-preview-dismiss-button"[^>]*disabled=""/,
  );

  // ComposerLinkPreviewControl expanded + disabled forwards dismissDisabled and shows real-time link chip + loading state
  const composerExpandedDisabledHtml = renderToStaticMarkup(
    React.createElement(ComposerLinkPreviewControl, {
      detectedUrls: ['https://example.com/draft-link'],
      url: 'https://example.com/draft-link',
      hidden: false,
      disabled: true,
      onDismiss: () => {},
    }),
  );
  assert.match(
    composerExpandedDisabledHtml,
    /data-testid="composer-detected-links"/,
  );
  assert.match(
    composerExpandedDisabledHtml,
    /data-testid="link-preview-loading"/,
  );
  assert.match(
    composerExpandedDisabledHtml,
    /data-testid="link-preview-dismiss-button"[^>]*disabled=""/,
  );

  // ComposerLinkPreviewControl collapsed + disabled disables restore button
  const composerCollapsedDisabledHtml = renderToStaticMarkup(
    React.createElement(ComposerLinkPreviewControl, {
      url: 'https://example.com/draft-link',
      hidden: true,
      disabled: true,
      onRestore: () => {},
    }),
  );
  assert.match(
    composerCollapsedDisabledHtml,
    /data-testid="composer-restore-link-preview"[^>]*disabled=""/,
  );

  // Direct image URL skips debounce (no loading indicator)
  const imagePreviewHtml = renderToStaticMarkup(
    React.createElement(ComposerLinkPreviewControl, {
      url: 'https://example.com/photo.webp',
      hidden: false,
      disabled: false,
      onDismiss: () => {},
    }),
  );
  assert.doesNotMatch(imagePreviewHtml, /data-testid="link-preview-loading"/);

  // Cached URL skips debounce (no loading indicator)
  setCachedLinkPreview('https://example.com/cached-article', {
    resolved: true,
    title: '缓存文章标题',
    description: '缓存文章摘要',
    imageUrl: '',
    siteName: 'Example',
    host: 'example.com',
  });
  const cachedPreviewHtml = renderToStaticMarkup(
    React.createElement(ComposerLinkPreviewControl, {
      url: 'https://example.com/cached-article',
      hidden: false,
      disabled: false,
      onDismiss: () => {},
    }),
  );
  assert.doesNotMatch(cachedPreviewHtml, /data-testid="link-preview-loading"/);
  assert.match(cachedPreviewHtml, /缓存文章标题/);

  clearClientLinkPreviewCache();
});
