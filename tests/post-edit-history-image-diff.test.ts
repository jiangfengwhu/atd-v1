import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  formatImageDiffSummary,
  getNoTextChangeNotice,
  PostEditHistoryImageDiff,
} from '@/components/PostEditHistoryDialog';
import {
  buildPostHref,
  parseRouteLocation,
  resolveCanonicalPath,
} from '@/lib/routes';
import { computeImageDiff } from '@/lib/textDiff';

describe('Post edit history route deep-link (history=1)', () => {
  it('builds and parses /posts/:id?history=1 alone and alongside commentId', () => {
    assert.equal(
      buildPostHref('post-123', { history: true }),
      '/posts/post-123?history=1',
    );
    assert.equal(
      buildPostHref('post-123', { commentId: 'cmt-9', history: true }),
      '/posts/post-123?commentId=cmt-9&history=1',
    );
    assert.equal(
      buildPostHref('post-123', { history: false }),
      '/posts/post-123',
    );

    const parsedHistoryOnly = parseRouteLocation(
      '/posts/post-123',
      '?history=1',
    );
    assert.equal(parsedHistoryOnly.view, 'post');
    assert.equal(parsedHistoryOnly.detailPostId, 'post-123');
    assert.equal(parsedHistoryOnly.detailCommentId, null);
    assert.equal(parsedHistoryOnly.detailOpenHistory, true);

    const parsedCombined = parseRouteLocation(
      '/posts/post-123',
      '?commentId=cmt-9&history=1',
    );
    assert.equal(parsedCombined.detailPostId, 'post-123');
    assert.equal(parsedCombined.detailCommentId, 'cmt-9');
    assert.equal(parsedCombined.detailOpenHistory, true);

    const parsedTrue = parseRouteLocation('/posts/post-123', '?history=true');
    assert.equal(parsedTrue.detailOpenHistory, true);

    const parsedInvalid = parseRouteLocation('/posts/post-123', '?history=0');
    assert.equal(parsedInvalid.detailOpenHistory, false);

    const parsedMissing = parseRouteLocation('/posts/post-123', '');
    assert.equal(parsedMissing.detailOpenHistory, false);

    // Canonical path stays clean without history=1
    assert.equal(
      resolveCanonicalPath({
        activeNav: 'post',
        detailPostId: 'post-123',
        viewingUserId: null,
      }),
      '/posts/post-123',
    );
  });
});

describe('PostEditHistoryDialog image diff rendering & notices', () => {
  it('formats accurate no-text-change notices for image-only, tag-only, combined, and empty edits', () => {
    assert.equal(
      getNoTextChangeNotice({ hasImageChanges: true, hasTagChanges: false }),
      '本次修订正文内容无变化，已修改配图',
    );
    assert.equal(
      getNoTextChangeNotice({ hasImageChanges: false, hasTagChanges: true }),
      '本次修订正文内容无变化，已修改话题标签',
    );
    assert.equal(
      getNoTextChangeNotice({ hasImageChanges: true, hasTagChanges: true }),
      '本次修订正文内容无变化，已修改配图和话题标签',
    );
    assert.equal(
      getNoTextChangeNotice({ hasImageChanges: false, hasTagChanges: false }),
      '本次修订正文内容无变化',
    );
  });

  it('renders added, removed, metadata-changed (ALT & focus), and reordered image diff cards', () => {
    const diff = computeImageDiff(
      [
        { url: 'https://cdn.example/old.png', alt: '将被移除的旧图' },
        {
          url: 'https://cdn.example/meta.png',
          alt: '旧图片说明',
          focus: { x: 0, y: 0 },
        },
        { url: 'https://cdn.example/keep.png', alt: '保留图' },
      ],
      [
        { url: 'https://cdn.example/keep.png', alt: '保留图' },
        {
          url: 'https://cdn.example/meta.png',
          alt: '新图片说明',
          focus: { x: -0.5, y: 0.5 },
        },
        { url: 'https://cdn.example/new.png', alt: '新增配图说明' },
      ],
    );

    const summary = formatImageDiffSummary(diff);
    assert.ok(summary.includes('新增 1 张'));
    assert.ok(summary.includes('移除 1 张'));
    assert.ok(summary.includes('更新 1 张图片说明/焦点'));
    assert.ok(summary.includes('调整配图顺序'));

    const html = renderToStaticMarkup(
      React.createElement(PostEditHistoryImageDiff, { imageDiff: diff }),
    );
    assert.ok(html.includes('data-testid="post-edit-history-image-diff"'));
    assert.ok(html.includes('data-diff-status="added"'));
    assert.ok(html.includes('data-diff-status="removed"'));
    assert.ok(html.includes('data-diff-status="metadataChanged"'));
    assert.ok(html.includes('data-diff-status="reordered"'));
    assert.ok(html.includes('新增'));
    assert.ok(html.includes('移除'));
    assert.ok(html.includes('说明与焦点已改'));
    assert.ok(html.includes('顺位调整'));
    assert.ok(html.includes('旧图片说明'));
    assert.ok(html.includes('新图片说明'));
    assert.ok(html.includes('裁剪焦点：'));
    assert.ok(html.includes('50%, 50%'));
    assert.ok(html.includes('25%, 25%'));
  });

  it('enforces sensitive blur overlay and hides metadata details until revealed', () => {
    const diff = computeImageDiff(
      [],
      [{ url: 'https://cdn.example/sensitive.png', alt: '敏感图说明' }],
    );

    const blurredHtml = renderToStaticMarkup(
      React.createElement(PostEditHistoryImageDiff, {
        imageDiff: diff,
        isSensitive: true,
        sensitiveRevealed: false,
      }),
    );
    assert.ok(blurredHtml.includes('data-testid="sensitive-media-overlay"'));
    assert.ok(blurredHtml.includes('敏感内容，点击查看'));
    assert.ok(blurredHtml.includes('blur-2xl'));
    // Metadata text block should not leak while blurred
    assert.ok(!blurredHtml.includes('说明：敏感图说明'));

    const revealedHtml = renderToStaticMarkup(
      React.createElement(PostEditHistoryImageDiff, {
        imageDiff: diff,
        isSensitive: true,
        sensitiveRevealed: true,
        onHideSensitive: () => {},
      }),
    );
    assert.ok(!revealedHtml.includes('data-testid="sensitive-media-overlay"'));
    assert.ok(revealedHtml.includes('重新隐藏'));
    assert.ok(revealedHtml.includes('说明：敏感图说明'));
  });
});
