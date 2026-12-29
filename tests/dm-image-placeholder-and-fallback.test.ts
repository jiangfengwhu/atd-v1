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
import { MessageComposer } from '@/components/MessageComposer';
import type { DirectMessageItem } from '@/lib/api';
import {
  clearPendingImagesByPeer,
  DM_IMAGE_UPLOAD_CONCURRENCY,
  type DmPendingImagesMap,
  enqueueAndUploadDmImages,
  getDmImageSubmitBlockReason,
  getPeerUploadedImageUrls,
  hasPeerFailedImages,
  isPeerUploadingImages,
  removeDmPendingImage,
  retryDmPendingImage,
} from '@/lib/dm-image-queue';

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

function makeImageFile(
  name: string,
  sizeBytes = 1024,
  type = 'image/png',
): File {
  return new File([new Uint8Array(sizeBytes)], name, { type });
}

describe('DM composer per-peer image upload queue and cross-peer isolation', () => {
  it('preserves succeeded images when #2 of 3 fails, retries #2 in place, and submits all 3 URLs', async () => {
    const queueByPeer: DmPendingImagesMap = {};
    const errors: Array<string | null> = [];
    const activePeerId = 'peer-a';
    let secondAttempt = 0;

    const updatePeerItems = (
      peerId: string,
      updater: (prev: DmPendingImagesMap[string]) => DmPendingImagesMap[string],
    ) => {
      const next = updater(queueByPeer[peerId] ?? []);
      if (next.length === 0) {
        delete queueByPeer[peerId];
      } else {
        queueByPeer[peerId] = next;
      }
    };

    const uploadCtx = {
      getPeerItems: (peerId: string) => queueByPeer[peerId] ?? [],
      updatePeerItems,
      getActivePeerId: () => activePeerId,
      isActiveSession: () => true,
      createPreviewUrl: (file: File) => `blob:preview-${file.name}`,
      uploadImage: async (file: File) => {
        if (file.name === 'img-2.png') {
          secondAttempt += 1;
          if (secondAttempt === 1) {
            throw new Error('第2张上传超时');
          }
        }
        return { url: `https://cdn.example.com/${file.name}` };
      },
      onError: (message: string | null) => errors.push(message),
    };

    const files = [
      makeImageFile('img-1.png'),
      makeImageFile('img-2.png'),
      makeImageFile('img-3.png'),
    ];

    await enqueueAndUploadDmImages('peer-a', files, uploadCtx);

    const itemsAfterFirstRun = queueByPeer['peer-a'] ?? [];
    assert.equal(itemsAfterFirstRun.length, 3);
    assert.equal(itemsAfterFirstRun[0].status, 'uploaded');
    assert.equal(
      itemsAfterFirstRun[0].remoteUrl,
      'https://cdn.example.com/img-1.png',
    );
    assert.equal(itemsAfterFirstRun[1].status, 'failed');
    assert.equal(itemsAfterFirstRun[1].remoteUrl, null);
    assert.ok(itemsAfterFirstRun[1].file, 'failed item must retain File ref');
    assert.equal(itemsAfterFirstRun[1].errorMessage, '第2张上传超时');
    assert.equal(itemsAfterFirstRun[2].status, 'uploaded');
    assert.equal(
      itemsAfterFirstRun[2].remoteUrl,
      'https://cdn.example.com/img-3.png',
    );

    // Submitting while a failed item exists must be blocked rather than silently dropping it
    assert.equal(hasPeerFailedImages(itemsAfterFirstRun), true);
    assert.ok(getDmImageSubmitBlockReason(itemsAfterFirstRun));
    assert.deepEqual(errors, [null, '第2张上传超时']);

    // Retry only the failed #2 item
    const retryOk = await retryDmPendingImage(
      'peer-a',
      itemsAfterFirstRun[1].id,
      uploadCtx,
    );
    assert.equal(retryOk, true);

    const itemsAfterRetry = queueByPeer['peer-a'] ?? [];
    assert.equal(hasPeerFailedImages(itemsAfterRetry), false);
    assert.equal(getDmImageSubmitBlockReason(itemsAfterRetry), null);
    assert.deepEqual(getPeerUploadedImageUrls(itemsAfterRetry), [
      'https://cdn.example.com/img-1.png',
      'https://cdn.example.com/img-2.png',
      'https://cdn.example.com/img-3.png',
    ]);
  });

  it('isolates uploading state and error banners across peers during peer switches', async () => {
    const queueByPeer: DmPendingImagesMap = {};
    const errors: Array<string | null> = [];
    let activePeerId = 'peer-a';

    const rejectPeerAUploadRef: { current: ((err: Error) => void) | null } = {
      current: null,
    };

    const updatePeerItems = (
      peerId: string,
      updater: (prev: DmPendingImagesMap[string]) => DmPendingImagesMap[string],
    ) => {
      const next = updater(queueByPeer[peerId] ?? []);
      if (next.length === 0) {
        delete queueByPeer[peerId];
      } else {
        queueByPeer[peerId] = next;
      }
    };

    const makeCtx = () => ({
      getPeerItems: (peerId: string) => queueByPeer[peerId] ?? [],
      updatePeerItems,
      getActivePeerId: () => activePeerId,
      isActiveSession: () => true,
      createPreviewUrl: (file: File) => `blob:preview-${file.name}`,
      uploadImage: (file: File) => {
        if (file.name === 'slow-a.png') {
          return new Promise<{ url: string }>((_resolve, reject) => {
            rejectPeerAUploadRef.current = reject;
          });
        }
        return Promise.resolve({ url: `https://cdn.example.com/${file.name}` });
      },
      onError: (message: string | null) => errors.push(message),
    });

    // Start upload in Peer A (remains in-flight)
    const peerAUploadPromise = enqueueAndUploadDmImages(
      'peer-a',
      [makeImageFile('slow-a.png')],
      makeCtx(),
    );

    assert.equal(isPeerUploadingImages(queueByPeer['peer-a'] ?? []), true);

    // Switch to Peer B while Peer A is still uploading
    activePeerId = 'peer-b';
    assert.equal(isPeerUploadingImages(queueByPeer['peer-b'] ?? []), false);
    assert.equal(
      getDmImageSubmitBlockReason(queueByPeer['peer-b'] ?? []),
      null,
    );

    // Peer B can upload and complete independently
    await enqueueAndUploadDmImages(
      'peer-b',
      [makeImageFile('fast-b.png')],
      makeCtx(),
    );
    assert.deepEqual(getPeerUploadedImageUrls(queueByPeer['peer-b'] ?? []), [
      'https://cdn.example.com/fast-b.png',
    ]);

    // Peer A upload now fails while user is viewing Peer B -> recorded in Peer A, NO error banner on Peer B
    const errorsBeforePeerAFail = errors.length;
    assert.ok(rejectPeerAUploadRef.current);
    rejectPeerAUploadRef.current(new Error('会话A上传失败'));
    await peerAUploadPromise;

    assert.equal(errors.length, errorsBeforePeerAFail);
    assert.equal(queueByPeer['peer-a']?.[0]?.status, 'failed');
    assert.equal(queueByPeer['peer-a']?.[0]?.errorMessage, '会话A上传失败');
  });

  it('revokes ObjectURLs on item removal and full queue clear', () => {
    const revoked: string[] = [];
    const originalRevoke = URL.revokeObjectURL;
    URL.revokeObjectURL = (url: string) => {
      revoked.push(url);
    };

    try {
      const queueByPeer: DmPendingImagesMap = {
        'peer-a': [
          {
            id: 'item-1',
            status: 'uploaded',
            previewUrl: 'blob:peer-a-1',
            remoteUrl: 'https://cdn.example.com/1.png',
            file: null,
            errorMessage: null,
          },
          {
            id: 'item-2',
            status: 'failed',
            previewUrl: 'blob:peer-a-2',
            remoteUrl: null,
            file: makeImageFile('2.png'),
            errorMessage: '失败',
          },
        ],
        'peer-b': [
          {
            id: 'item-3',
            status: 'uploaded',
            previewUrl: 'blob:peer-b-1',
            remoteUrl: 'https://cdn.example.com/3.png',
            file: null,
            errorMessage: null,
          },
        ],
      };

      removeDmPendingImage('peer-a', 'item-1', (peerId, updater) => {
        queueByPeer[peerId] = updater(queueByPeer[peerId] ?? []);
      });
      assert.deepEqual(revoked, ['blob:peer-a-1']);
      assert.equal(queueByPeer['peer-a'].length, 1);

      clearPendingImagesByPeer(queueByPeer);
      assert.deepEqual(revoked, [
        'blob:peer-a-1',
        'blob:peer-a-2',
        'blob:peer-b-1',
      ]);
      assert.deepEqual(Object.keys(queueByPeer), []);
    } finally {
      URL.revokeObjectURL = originalRevoke;
    }
  });

  it('renders MessageComposer thumbnails, uploading overlay, retry button, and isolates Peer B controls', () => {
    const pendingImagesByPeerRef: { current: DmPendingImagesMap } = {
      current: {
        'peer-a': [
          {
            id: 'a-1',
            status: 'uploaded',
            previewUrl: 'blob:a-1',
            remoteUrl: 'https://cdn.example.com/a1.png',
            file: null,
            errorMessage: null,
          },
          {
            id: 'a-2',
            status: 'failed',
            previewUrl: 'blob:a-2',
            remoteUrl: null,
            file: makeImageFile('a2.png'),
            errorMessage: '超时',
          },
          {
            id: 'a-3',
            status: 'uploading',
            previewUrl: 'blob:a-3',
            remoteUrl: null,
            file: makeImageFile('a3.png'),
            errorMessage: null,
          },
        ],
      },
    };
    const draftsByPeerRef = { current: { 'peer-b': '你好会话B' } };

    const htmlPeerA = renderToStaticMarkup(
      React.createElement(MessageComposer, {
        activePeerId: 'peer-a',
        currentUserId: 'user-me',
        isThreadReady: true,
        isComposerDisabled: false,
        sending: false,
        placeholder: '输入消息',
        draftsByPeerRef,
        pendingImagesByPeerRef,
        onSubmitMessage: async () => true,
        onError: () => {},
      }),
    );

    assert.match(htmlPeerA, /data-testid="dm-pending-images-preview"/);
    assert.match(htmlPeerA, /已选 3\/4 张图片/);
    assert.match(htmlPeerA, /data-testid="dm-pending-image-uploading-2"/);
    assert.match(htmlPeerA, /data-testid="dm-pending-image-failed-1"/);
    assert.match(htmlPeerA, /data-testid="dm-retry-pending-image-1"/);
    assert.match(htmlPeerA, /data-testid="dm-remove-pending-image-0"/);
    assert.match(
      htmlPeerA,
      /<button[^>]*data-testid="dm-image-upload-button"[^>]*disabled=""/,
    );

    // Peer B has no uploading/failed items -> upload button and submit button remain enabled
    const htmlPeerB = renderToStaticMarkup(
      React.createElement(MessageComposer, {
        activePeerId: 'peer-b',
        currentUserId: 'user-me',
        isThreadReady: true,
        isComposerDisabled: false,
        sending: false,
        placeholder: '输入消息',
        draftsByPeerRef,
        pendingImagesByPeerRef,
        onSubmitMessage: async () => true,
        onError: () => {},
      }),
    );

    assert.doesNotMatch(htmlPeerB, /data-testid="dm-pending-images-preview"/);
    assert.doesNotMatch(
      htmlPeerB,
      /<button[^>]*data-testid="dm-image-upload-button"[^>]*disabled=""/,
    );
    assert.doesNotMatch(htmlPeerB, /<button[^>]*type="submit"[^>]*disabled=""/);
  });

  it('bounds 4-image uploads to DM_IMAGE_UPLOAD_CONCURRENCY (2) and preserves original URL order on out-of-order completion', async () => {
    const queueByPeer: DmPendingImagesMap = {};
    const startedOrder: string[] = [];
    const deferredByName = new Map<
      string,
      {
        resolve: (value: { url: string }) => void;
        reject: (err: Error) => void;
      }
    >();
    let inFlight = 0;
    let maxInFlight = 0;

    const flushMicrotasks = async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    };

    const updatePeerItems = (
      peerId: string,
      updater: (prev: DmPendingImagesMap[string]) => DmPendingImagesMap[string],
    ) => {
      const next = updater(queueByPeer[peerId] ?? []);
      if (next.length === 0) {
        delete queueByPeer[peerId];
      } else {
        queueByPeer[peerId] = next;
      }
    };

    const files = [
      makeImageFile('img-1.png'),
      makeImageFile('img-2.png'),
      makeImageFile('img-3.png'),
      makeImageFile('img-4.png'),
    ];

    const uploadPromise = enqueueAndUploadDmImages('peer-a', files, {
      getPeerItems: (peerId) => queueByPeer[peerId] ?? [],
      updatePeerItems,
      getActivePeerId: () => 'peer-a',
      isActiveSession: () => true,
      createPreviewUrl: (file) => `blob:preview-${file.name}`,
      uploadImage: (file) => {
        startedOrder.push(file.name);
        inFlight += 1;
        maxInFlight = Math.max(maxInFlight, inFlight);
        return new Promise<{ url: string }>((resolve, reject) => {
          deferredByName.set(file.name, {
            resolve: (value) => {
              inFlight -= 1;
              resolve(value);
            },
            reject: (err) => {
              inFlight -= 1;
              reject(err);
            },
          });
        });
      },
      onError: () => {},
    });

    await flushMicrotasks();
    assert.equal(DM_IMAGE_UPLOAD_CONCURRENCY, 2);
    assert.equal(inFlight, 2);
    assert.equal(maxInFlight, 2);
    assert.deepEqual(startedOrder, ['img-1.png', 'img-2.png']);

    // Complete #2 before #1 -> #3 should immediately fill the freed slot
    deferredByName.get('img-2.png')?.resolve({
      url: 'https://cdn.example.com/img-2.png',
    });
    await flushMicrotasks();
    assert.equal(inFlight, 2);
    assert.equal(maxInFlight, 2);
    assert.deepEqual(startedOrder, ['img-1.png', 'img-2.png', 'img-3.png']);

    // Complete #3 before #1 -> #4 should immediately fill the freed slot
    deferredByName.get('img-3.png')?.resolve({
      url: 'https://cdn.example.com/img-3.png',
    });
    await flushMicrotasks();
    assert.equal(inFlight, 2);
    assert.equal(maxInFlight, 2);
    assert.deepEqual(startedOrder, [
      'img-1.png',
      'img-2.png',
      'img-3.png',
      'img-4.png',
    ]);

    // Complete #4 next, and #1 last (strictly out-of-order completion)
    deferredByName.get('img-4.png')?.resolve({
      url: 'https://cdn.example.com/img-4.png',
    });
    await flushMicrotasks();
    assert.equal(inFlight, 1);

    deferredByName.get('img-1.png')?.resolve({
      url: 'https://cdn.example.com/img-1.png',
    });

    const completed = await uploadPromise;
    assert.equal(completed, true);
    assert.equal(inFlight, 0);
    assert.equal(maxInFlight, DM_IMAGE_UPLOAD_CONCURRENCY);
    assert.deepEqual(getPeerUploadedImageUrls(queueByPeer['peer-a'] ?? []), [
      'https://cdn.example.com/img-1.png',
      'https://cdn.example.com/img-2.png',
      'https://cdn.example.com/img-3.png',
      'https://cdn.example.com/img-4.png',
    ]);
  });

  it('skips queued items removed mid-flight and continues uploading remaining items', async () => {
    const queueByPeer: DmPendingImagesMap = {};
    const startedOrder: string[] = [];
    const deferredByName = new Map<
      string,
      { resolve: (value: { url: string }) => void }
    >();

    const flushMicrotasks = async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    };

    const updatePeerItems = (
      peerId: string,
      updater: (prev: DmPendingImagesMap[string]) => DmPendingImagesMap[string],
    ) => {
      const next = updater(queueByPeer[peerId] ?? []);
      if (next.length === 0) {
        delete queueByPeer[peerId];
      } else {
        queueByPeer[peerId] = next;
      }
    };

    const files = [
      makeImageFile('img-1.png'),
      makeImageFile('img-2.png'),
      makeImageFile('img-3.png'),
      makeImageFile('img-4.png'),
    ];

    const uploadPromise = enqueueAndUploadDmImages('peer-a', files, {
      getPeerItems: (peerId) => queueByPeer[peerId] ?? [],
      updatePeerItems,
      getActivePeerId: () => 'peer-a',
      isActiveSession: () => true,
      createPreviewUrl: (file) => `blob:preview-${file.name}`,
      uploadImage: (file) => {
        startedOrder.push(file.name);
        return new Promise<{ url: string }>((resolve) => {
          deferredByName.set(file.name, { resolve });
        });
      },
      onError: () => {},
    });

    await flushMicrotasks();
    assert.deepEqual(startedOrder, ['img-1.png', 'img-2.png']);

    // Remove #3 while it is still waiting in the queue
    const thirdItemId = queueByPeer['peer-a']?.[2]?.id;
    assert.ok(thirdItemId);
    removeDmPendingImage('peer-a', thirdItemId, updatePeerItems);

    // Finish #1 -> worker should skip #3 and immediately start #4
    deferredByName.get('img-1.png')?.resolve({
      url: 'https://cdn.example.com/img-1.png',
    });
    await flushMicrotasks();
    assert.deepEqual(startedOrder, ['img-1.png', 'img-2.png', 'img-4.png']);

    deferredByName.get('img-2.png')?.resolve({
      url: 'https://cdn.example.com/img-2.png',
    });
    deferredByName.get('img-4.png')?.resolve({
      url: 'https://cdn.example.com/img-4.png',
    });

    const completed = await uploadPromise;
    assert.equal(completed, true);
    assert.deepEqual(startedOrder, ['img-1.png', 'img-2.png', 'img-4.png']);
    assert.deepEqual(getPeerUploadedImageUrls(queueByPeer['peer-a'] ?? []), [
      'https://cdn.example.com/img-1.png',
      'https://cdn.example.com/img-2.png',
      'https://cdn.example.com/img-4.png',
    ]);
  });

  it('stops scheduling remaining items and returns false when session becomes inactive mid-upload', async () => {
    const queueByPeer: DmPendingImagesMap = {};
    const startedOrder: string[] = [];
    const errors: Array<string | null> = [];
    const deferredByName = new Map<
      string,
      {
        resolve: (value: { url: string }) => void;
        reject: (err: Error) => void;
      }
    >();
    let activeSession = true;

    const flushMicrotasks = async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    };

    const updatePeerItems = (
      peerId: string,
      updater: (prev: DmPendingImagesMap[string]) => DmPendingImagesMap[string],
    ) => {
      const next = updater(queueByPeer[peerId] ?? []);
      if (next.length === 0) {
        delete queueByPeer[peerId];
      } else {
        queueByPeer[peerId] = next;
      }
    };

    const files = [
      makeImageFile('img-1.png'),
      makeImageFile('img-2.png'),
      makeImageFile('img-3.png'),
      makeImageFile('img-4.png'),
    ];

    const uploadPromise = enqueueAndUploadDmImages('peer-a', files, {
      getPeerItems: (peerId) => queueByPeer[peerId] ?? [],
      updatePeerItems,
      getActivePeerId: () => 'peer-a',
      isActiveSession: () => activeSession,
      createPreviewUrl: (file) => `blob:preview-${file.name}`,
      uploadImage: (file) => {
        startedOrder.push(file.name);
        return new Promise<{ url: string }>((resolve, reject) => {
          deferredByName.set(file.name, { resolve, reject });
        });
      },
      onError: (message) => errors.push(message),
    });

    await flushMicrotasks();
    assert.deepEqual(startedOrder, ['img-1.png', 'img-2.png']);

    // Invalidate session while #1 and #2 are in flight
    activeSession = false;
    deferredByName.get('img-1.png')?.resolve({
      url: 'https://cdn.example.com/img-1.png',
    });
    deferredByName.get('img-2.png')?.reject(new Error('网络中断'));

    const completed = await uploadPromise;
    assert.equal(completed, false);
    assert.deepEqual(startedOrder, ['img-1.png', 'img-2.png']);
    assert.deepEqual(errors, [null]);
    assert.deepEqual(
      (queueByPeer['peer-a'] ?? []).map((item) => item.status),
      ['uploading', 'uploading', 'uploading', 'uploading'],
    );
  });

  it('clamps maxConcurrency to at least 1 when given a non-positive value', async () => {
    const queueByPeer: DmPendingImagesMap = {};
    let inFlight = 0;
    let maxInFlight = 0;
    const deferredByName = new Map<
      string,
      { resolve: (value: { url: string }) => void }
    >();

    const flushMicrotasks = async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    };

    const updatePeerItems = (
      peerId: string,
      updater: (prev: DmPendingImagesMap[string]) => DmPendingImagesMap[string],
    ) => {
      const next = updater(queueByPeer[peerId] ?? []);
      if (next.length === 0) {
        delete queueByPeer[peerId];
      } else {
        queueByPeer[peerId] = next;
      }
    };

    const uploadPromise = enqueueAndUploadDmImages(
      'peer-a',
      [makeImageFile('img-1.png'), makeImageFile('img-2.png')],
      {
        getPeerItems: (peerId) => queueByPeer[peerId] ?? [],
        updatePeerItems,
        getActivePeerId: () => 'peer-a',
        isActiveSession: () => true,
        createPreviewUrl: (file) => `blob:preview-${file.name}`,
        maxConcurrency: 0,
        uploadImage: (file) => {
          inFlight += 1;
          maxInFlight = Math.max(maxInFlight, inFlight);
          return new Promise<{ url: string }>((resolve) => {
            deferredByName.set(file.name, {
              resolve: (value) => {
                inFlight -= 1;
                resolve(value);
              },
            });
          });
        },
        onError: () => {},
      },
    );

    await flushMicrotasks();
    assert.equal(inFlight, 1);
    assert.equal(maxInFlight, 1);

    deferredByName.get('img-1.png')?.resolve({
      url: 'https://cdn.example.com/img-1.png',
    });
    await flushMicrotasks();
    assert.equal(inFlight, 1);
    assert.equal(maxInFlight, 1);

    deferredByName.get('img-2.png')?.resolve({
      url: 'https://cdn.example.com/img-2.png',
    });

    const completed = await uploadPromise;
    assert.equal(completed, true);
    assert.equal(maxInFlight, 1);
    assert.deepEqual(getPeerUploadedImageUrls(queueByPeer['peer-a'] ?? []), [
      'https://cdn.example.com/img-1.png',
      'https://cdn.example.com/img-2.png',
    ]);
  });
});
