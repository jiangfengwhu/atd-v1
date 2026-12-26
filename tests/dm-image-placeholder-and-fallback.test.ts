import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  getProtectedThumbnailViewState,
  ProtectedThumbnail,
} from '@/components/ContentProtectionPrimitives';
import {
  buildDmLightboxImages,
  canOpenDmImageLightbox,
  createInitialDmImageLoadState,
  DmMessageList,
  markDmImageFailed,
  markDmImageLoaded,
  retryDmImage,
} from '@/components/DmMessageList';
import type { DirectMessageItem } from '@/lib/api';

function makeDmMessage(
  overrides: Partial<DirectMessageItem> = {},
): DirectMessageItem {
  return {
    id: overrides.id ?? 'dm-msg-1',
    senderId: overrides.senderId ?? 'user-peer',
    receiverId: overrides.receiverId ?? 'user-me',
    content: overrides.content ?? '',
    images: overrides.images ?? [],
    isRead: overrides.isRead ?? false,
    createdAt: overrides.createdAt ?? '2026-12-26T00:00:00.000Z',
    reactions: overrides.reactions ?? [],
    recalledAt: overrides.recalledAt ?? null,
    sharedPost: overrides.sharedPost ?? null,
    ...overrides,
  };
}

function renderDmList(messages: DirectMessageItem[]): string {
  const noop = () => {};
  return renderToStaticMarkup(
    React.createElement(DmMessageList, {
      messages,
      currentUserId: 'user-me',
      hasActivePeer: true,
      canMessagePeer: true,
      isBlockedByMe: false,
      hasBlockedMe: false,
      activeRequestStatus: 'accepted',
      recallClockNowMs: Date.parse('2026-12-26T00:01:00.000Z'),
      openReactionPickerMsgId: null,
      busyActionMsgId: null,
      highlightedMessageId: null,
      activeHighlightTerms: [],
      reactionPickerRef: { current: null },
      onOpenPost: noop,
      onOpenLightbox: noop,
      onToggleReaction: noop,
      onToggleReactionPicker: noop,
      onRecallMessage: noop,
      onRequestDeleteMessage: noop,
      onReportMessage: noop,
    }),
  );
}

describe('DmMessageList single-image placeholder and multi-image layout', () => {
  it('reserves stable aspect-[4/3] container and loading placeholder for single DM image', () => {
    const html = renderDmList([
      makeDmMessage({
        id: 'msg-single',
        images: ['https://cdn.example.com/single.webp'],
      }),
    ]);

    assert.match(html, /data-testid="dm-msg-images-msg-single"/);
    assert.match(html, /data-testid="dm-msg-image-msg-single-0"/);
    assert.match(html, /w-\[260px\] max-w-full aspect-\[4\/3\]/);
    assert.match(html, /data-testid="dm-msg-image-placeholder-msg-single-0"/);
    assert.match(html, /loading="lazy"/);
    assert.match(html, /decoding="async"/);
  });

  it('keeps fixed h-32 two-column grid for multi-image DM messages', () => {
    const html = renderDmList([
      makeDmMessage({
        id: 'msg-multi',
        images: [
          'https://cdn.example.com/1.webp',
          'https://cdn.example.com/2.webp',
        ],
      }),
    ]);

    assert.match(html, /max-w-\[300px\] grid-cols-2/);
    assert.match(html, /data-testid="dm-msg-image-msg-multi-0"/);
    assert.match(html, /data-testid="dm-msg-image-msg-multi-1"/);
    assert.match(html, /h-32 w-full/);
  });
});

describe('DmMessageList image error, retry, and lightbox guard state', () => {
  it('blocks lightbox on failed image, appends _retry on retry, and restores lightbox after reload', () => {
    const images = [
      'https://cdn.example.com/dm-a.png',
      'https://cdn.example.com/dm-b.png?size=large',
    ];
    let state = createInitialDmImageLoadState();

    assert.equal(canOpenDmImageLightbox(state, 0), true);
    assert.equal(canOpenDmImageLightbox(state, 1), true);

    // Image 0 fails; image 1 remains unaffected
    state = markDmImageFailed(state, 0);
    assert.equal(state.failedIndices.has(0), true);
    assert.equal(canOpenDmImageLightbox(state, 0), false);
    assert.equal(canOpenDmImageLightbox(state, 1), true);

    // Retrying image 0 clears failed state and increments its retry counter
    state = retryDmImage(state, 0);
    assert.equal(state.failedIndices.has(0), false);
    assert.equal(state.loadedIndices.has(0), false);
    assert.equal(state.retryCounts[0], 1);
    assert.equal(state.retryCounts[1], undefined);

    const lightboxAfterFirstRetry = buildDmLightboxImages(
      images,
      state.retryCounts,
    );
    assert.equal(
      lightboxAfterFirstRetry[0].url,
      'https://cdn.example.com/dm-a.png?_retry=1',
    );
    assert.equal(
      lightboxAfterFirstRetry[1].url,
      'https://cdn.example.com/dm-b.png?size=large',
    );

    // Second retry increments counter cleanly; load success marks loaded
    state = markDmImageFailed(state, 0);
    state = retryDmImage(state, 0);
    assert.equal(state.retryCounts[0], 2);
    state = markDmImageLoaded(state, 0);
    assert.equal(state.loadedIndices.has(0), true);
    assert.equal(state.failedIndices.has(0), false);
    assert.equal(canOpenDmImageLightbox(state, 0), true);
  });
});

describe('ProtectedThumbnail broken-image fallback, protection semantics, and src reset', () => {
  it('renders normal image when src is valid and not failed', () => {
    const html = renderToStaticMarkup(
      React.createElement(ProtectedThumbnail, {
        src: 'https://cdn.example.com/thumb.png',
        alt: '动态配图',
      }),
    );

    assert.match(html, /data-testid="protected-thumbnail"/);
    assert.match(html, /data-image-error="false"/);
    assert.match(
      html,
      /<img\b[^>]*src="https:\/\/cdn\.example\.com\/thumb\.png"/,
    );
    assert.doesNotMatch(html, /protected-thumbnail-fallback/);
  });

  it('renders non-interactive fallback without <img> or nested <button> when src is empty/failed', () => {
    const html = renderToStaticMarkup(
      React.createElement(ProtectedThumbnail, {
        src: '',
        alt: '分享动态配图',
      }),
    );

    assert.match(html, /data-testid="protected-thumbnail"/);
    assert.match(html, /data-image-error="true"/);
    assert.match(html, /data-testid="protected-thumbnail-fallback"/);
    assert.match(html, /role="img"/);
    assert.match(html, /aria-label="分享动态配图（图片加载失败）"/);
    assert.doesNotMatch(html, /<img\b/);
    assert.doesNotMatch(html, /<button\b/);
  });

  it('preserves sensitive/CW protection semantics and never leaks raw alt on broken image', () => {
    const cwHtml = renderToStaticMarkup(
      React.createElement(ProtectedThumbnail, {
        src: '',
        alt: '绝密剧透原图描述',
        hasContentWarning: true,
      }),
    );

    assert.match(cwHtml, /data-testid="protected-thumbnail-blur"/);
    assert.match(cwHtml, /data-sensitive-blurred="true"/);
    assert.match(cwHtml, /data-image-error="true"/);
    assert.match(cwHtml, /data-testid="protected-thumbnail-fallback"/);
    assert.match(cwHtml, /aria-label="内容警告配图（加载失败）"/);
    assert.doesNotMatch(cwHtml, /绝密剧透原图描述/);
    assert.doesNotMatch(cwHtml, /<img\b/);
    assert.doesNotMatch(cwHtml, /<button\b/);

    const sensitiveState = getProtectedThumbnailViewState({
      src: 'https://cdn.example.com/broken.png',
      alt: '敏感原图描述',
      isSensitive: true,
      hasContentWarning: true,
      failedSrc: 'https://cdn.example.com/broken.png',
    });
    assert.equal(sensitiveState.shouldBlur, true);
    assert.equal(sensitiveState.hasError, true);
    assert.equal(sensitiveState.fallbackAriaLabel, '敏感内容配图（加载失败）');
  });

  it('resets error state automatically when src changes to a new URL', () => {
    const failedSrc = 'https://cdn.example.com/broken-v1.png';

    const brokenState = getProtectedThumbnailViewState({
      src: failedSrc,
      alt: '缩略图',
      failedSrc,
    });
    assert.equal(brokenState.hasError, true);

    const recoveredState = getProtectedThumbnailViewState({
      src: 'https://cdn.example.com/healthy-v2.png',
      alt: '缩略图',
      failedSrc,
    });
    assert.equal(recoveredState.hasError, false);
    assert.equal(recoveredState.safeAlt, '缩略图');
  });
});
