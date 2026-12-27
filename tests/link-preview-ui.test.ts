import assert from 'node:assert/strict';
import test from 'node:test';
import { hasPostDraftContent, sanitizePostDraft } from '@shared/post-drafts';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { LinkPreview } from '@/components/LinkPreview';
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
