import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildPostShareUrl,
  buildShareCopyText,
  executeSharePostChannel,
} from '@/components/SharePostMenu';
import type { PostItem } from '@/lib/api';
import {
  type CopyTextDocumentLike,
  type CopyTextTextareaLike,
  copyTextToClipboard,
} from '@/lib/clipboard';

function createMockPost(overrides: Partial<PostItem> = {}): PostItem {
  return {
    id: 'post/123 test',
    content: '今天分享一个前端剪贴板权限修复实践。',
    imageUrl: '',
    images: [],
    tags: [],
    createdAt: '2026-12-26T00:00:00.000Z',
    author: {
      id: 'user-1',
      nickname: '爱丽丝',
      avatarSeed: 'alice',
      avatarUrl: '',
    },
    likesCount: 0,
    commentsCount: 0,
    viewsCount: 0,
    bookmarksCount: 0,
    sharesCount: 3,
    repostsCount: 0,
    likedByMe: false,
    bookmarkedByMe: false,
    repostedByMe: false,
    ...overrides,
  };
}

function createFakeDocument(execResult: boolean | (() => boolean)) {
  const appended: CopyTextTextareaLike[] = [];
  const removed: CopyTextTextareaLike[] = [];
  const attributes = new Map<string, string>();
  let focused = false;
  let focusOptions: FocusOptions | undefined;
  let selected = false;
  let selectionRange: [number, number] | null = null;
  let executedCmd = '';

  const textarea: CopyTextTextareaLike = {
    value: '',
    style: {},
    setAttribute(name, value) {
      attributes.set(name, value);
    },
    focus(opts) {
      focused = true;
      focusOptions = opts;
    },
    select() {
      selected = true;
    },
    setSelectionRange(start, end) {
      selectionRange = [start, end];
    },
    parentNode: null,
  };

  const doc: CopyTextDocumentLike = {
    createElement() {
      return textarea;
    },
    body: {
      appendChild(node) {
        appended.push(node);
        node.parentNode = {
          removeChild(child) {
            removed.push(child);
            child.parentNode = null;
            return child;
          },
        };
        return node;
      },
      removeChild(node) {
        removed.push(node);
        node.parentNode = null;
        return node;
      },
    },
    execCommand(cmd) {
      executedCmd = cmd;
      return typeof execResult === 'function' ? execResult() : execResult;
    },
  };

  return {
    doc,
    textarea,
    attributes,
    appended,
    removed,
    getState: () => ({
      focused,
      focusOptions,
      selected,
      selectionRange,
      executedCmd,
    }),
  };
}

describe('copyTextToClipboard', () => {
  it('prefers navigator.clipboard.writeText when available', async () => {
    let written = '';
    const ok = await copyTextToClipboard('https://example.com/posts/1', {
      clipboard: {
        writeText: async (text) => {
          written = text;
        },
      },
      document: null,
      execCommand: null,
    });

    assert.equal(ok, true);
    assert.equal(written, 'https://example.com/posts/1');
  });

  it('falls back to a temporary readonly hidden textarea + execCommand(copy) and cleans up DOM', async () => {
    const fake = createFakeDocument(true);

    const ok = await copyTextToClipboard('https://example.com/posts/2', {
      clipboard: {
        writeText: async () => {
          throw new Error('NotAllowedError');
        },
      },
      document: fake.doc,
    });

    const state = fake.getState();
    assert.equal(ok, true);
    assert.equal(fake.textarea.value, 'https://example.com/posts/2');
    assert.equal(fake.textarea.readOnly, true);
    assert.equal(fake.attributes.get('readonly'), '');
    assert.equal(fake.attributes.get('aria-hidden'), 'true');
    assert.equal(fake.textarea.style.position, 'fixed');
    assert.equal(fake.textarea.style.opacity, '0');
    assert.equal(state.focused, true);
    assert.deepEqual(state.focusOptions, { preventScroll: true });
    assert.equal(state.selected, true);
    assert.deepEqual(state.selectionRange, [
      0,
      'https://example.com/posts/2'.length,
    ]);
    assert.equal(state.executedCmd, 'copy');
    assert.equal(fake.appended.length, 1);
    assert.equal(fake.removed.length, 1);
    assert.equal(fake.textarea.parentNode, null);
  });

  it('returns false and cleans up temporary textarea when both clipboard and execCommand fail', async () => {
    const fake = createFakeDocument(false);

    const ok = await copyTextToClipboard('https://example.com/posts/3', {
      clipboard: {
        writeText: async () => {
          throw new Error('Permission denied');
        },
      },
      document: fake.doc,
    });

    assert.equal(ok, false);
    assert.equal(fake.appended.length, 1);
    assert.equal(fake.removed.length, 1);
    assert.equal(fake.textarea.parentNode, null);
  });

  it('returns false and cleans up temporary textarea when execCommand throws', async () => {
    const fake = createFakeDocument(() => {
      throw new Error('execCommand crashed');
    });

    const ok = await copyTextToClipboard('https://example.com/posts/4', {
      clipboard: null,
      document: fake.doc,
    });

    assert.equal(ok, false);
    assert.equal(fake.appended.length, 1);
    assert.equal(fake.removed.length, 1);
  });
});

describe('SharePostMenu executeSharePostChannel', () => {
  it('writes share URL to clipboard before calling api.sharePost for copy_link', async () => {
    const post = createMockPost();
    const events: string[] = [];
    const toasts: Array<{ message: string; variant?: unknown }> = [];
    const shareSuccessCalls: Array<{
      postId: string;
      sharesCount: number;
      channel: string;
    }> = [];
    let copiedText = '';

    const ok = await executeSharePostChannel({
      post,
      channel: 'copy_link',
      origin: 'https://community.example.com',
      copyText: async (text) => {
        events.push('copyText');
        copiedText = text;
        return true;
      },
      sharePost: async (postId, channel) => {
        events.push(`sharePost:${postId}:${channel}`);
        return { sharesCount: 4 };
      },
      onCopied: () => {
        events.push('onCopied');
      },
      onShareSuccess: (postId, sharesCount, channel) => {
        shareSuccessCalls.push({ postId, sharesCount, channel });
      },
      onToast: (message, variant) => {
        toasts.push({ message, variant });
      },
    });

    await new Promise((resolve) => setTimeout(resolve, 10));

    assert.equal(ok, true);
    assert.equal(
      copiedText,
      buildPostShareUrl('https://community.example.com', post.id),
    );
    assert.equal(
      copiedText,
      'https://community.example.com/posts/post%2F123%20test',
    );
    assert.equal(events[0], 'copyText');
    assert.equal(events[1], 'onCopied');
    assert.equal(events[2], `sharePost:${post.id}:copy_link`);
    assert.deepEqual(toasts, [
      { message: '已复制分享链接', variant: 'success' },
    ]);
    assert.deepEqual(shareSuccessCalls, [
      { postId: post.id, sharesCount: 4, channel: 'copy_link' },
    ]);
  });

  it('writes formatted share copy text before calling api.sharePost for copy_text', async () => {
    const post = createMockPost({ id: 'post-42' });
    const events: string[] = [];
    const toasts: Array<{ message: string; variant?: unknown }> = [];
    let copiedText = '';

    const ok = await executeSharePostChannel({
      post,
      channel: 'copy_text',
      origin: 'https://community.example.com',
      copyText: async (text) => {
        events.push('copyText');
        copiedText = text;
        return true;
      },
      sharePost: async () => {
        events.push('sharePost');
        return { sharesCount: 8 };
      },
      onCopied: () => {
        events.push('onCopied');
      },
      onToast: (message, variant) => {
        toasts.push({ message, variant });
      },
    });

    await new Promise((resolve) => setTimeout(resolve, 10));

    assert.equal(ok, true);
    assert.equal(
      copiedText,
      buildShareCopyText(post, 'https://community.example.com/posts/post-42'),
    );
    assert.deepEqual(events, ['copyText', 'onCopied', 'sharePost']);
    assert.deepEqual(toasts, [
      { message: '已复制分享文案', variant: 'success' },
    ]);
  });

  it('shows error toast and skips markCopied/sharePost when both clipboard and fallback fail', async () => {
    const post = createMockPost({ id: 'post-fail' });
    let copiedCalled = false;
    let shareCalled = false;
    const toasts: Array<{ message: string; variant?: unknown }> = [];

    const fakeDoc = createFakeDocument(false);
    const ok = await executeSharePostChannel({
      post,
      channel: 'copy_link',
      origin: 'https://community.example.com',
      copyText: (text) =>
        copyTextToClipboard(text, {
          clipboard: {
            writeText: async () => {
              throw new Error('NotAllowedError');
            },
          },
          document: fakeDoc.doc,
        }),
      sharePost: async () => {
        shareCalled = true;
        return { sharesCount: 9 };
      },
      onCopied: () => {
        copiedCalled = true;
      },
      onToast: (message, variant) => {
        toasts.push({ message, variant });
      },
    });

    await new Promise((resolve) => setTimeout(resolve, 10));

    assert.equal(ok, false);
    assert.equal(copiedCalled, false);
    assert.equal(shareCalled, false);
    assert.equal(toasts.length, 1);
    assert.equal(toasts[0].variant, 'error');
    assert.match(toasts[0].message, /复制链接失败/);
  });

  it('calls navigator.share before api.sharePost and reports stats on success', async () => {
    const post = createMockPost({ id: 'post-native' });
    const events: string[] = [];
    const toasts: Array<{ message: string; variant?: unknown }> = [];
    let copyCalled = false;

    const ok = await executeSharePostChannel({
      post,
      channel: 'external',
      origin: 'https://community.example.com',
      copyText: async () => {
        copyCalled = true;
        return true;
      },
      nativeShare: async (data) => {
        events.push(`nativeShare:${data.url}`);
      },
      sharePost: async (_postId, channel) => {
        events.push(`sharePost:${channel}`);
        return { sharesCount: 10 };
      },
      onToast: (message, variant) => {
        toasts.push({ message, variant });
      },
    });

    await new Promise((resolve) => setTimeout(resolve, 10));

    assert.equal(ok, true);
    assert.equal(copyCalled, false);
    assert.deepEqual(events, [
      'nativeShare:https://community.example.com/posts/post-native',
      'sharePost:external',
    ]);
    assert.deepEqual(toasts, [{ message: '已完成分享', variant: 'success' }]);
  });

  it('returns silently without fallback copy or reporting when navigator.share throws AbortError', async () => {
    const post = createMockPost({ id: 'post-abort' });
    let copyCalled = false;
    let copiedCalled = false;
    let shareCalled = false;
    const toasts: Array<{ message: string; variant?: unknown }> = [];

    const abortErr = new Error('User cancelled');
    abortErr.name = 'AbortError';

    const ok = await executeSharePostChannel({
      post,
      channel: 'external',
      origin: 'https://community.example.com',
      copyText: async () => {
        copyCalled = true;
        return true;
      },
      nativeShare: async () => {
        throw abortErr;
      },
      sharePost: async () => {
        shareCalled = true;
        return { sharesCount: 11 };
      },
      onCopied: () => {
        copiedCalled = true;
      },
      onToast: (message, variant) => {
        toasts.push({ message, variant });
      },
    });

    await new Promise((resolve) => setTimeout(resolve, 10));

    assert.equal(ok, false);
    assert.equal(copyCalled, false);
    assert.equal(copiedCalled, false);
    assert.equal(shareCalled, false);
    assert.deepEqual(toasts, []);
  });

  it('falls back to clipboard copy when navigator.share fails with non-AbortError', async () => {
    const post = createMockPost({ id: 'post-ext-fallback' });
    let copiedCalled = false;
    let shareCalled = false;
    const toasts: Array<{ message: string; variant?: unknown }> = [];

    const ok = await executeSharePostChannel({
      post,
      channel: 'external',
      origin: 'https://community.example.com',
      copyText: async () => true,
      nativeShare: async () => {
        const err = new Error('Not allowed');
        err.name = 'NotAllowedError';
        throw err;
      },
      sharePost: async () => {
        shareCalled = true;
        return { sharesCount: 12 };
      },
      onCopied: () => {
        copiedCalled = true;
      },
      onToast: (message, variant) => {
        toasts.push({ message, variant });
      },
    });

    await new Promise((resolve) => setTimeout(resolve, 10));

    assert.equal(ok, true);
    assert.equal(copiedCalled, true);
    assert.equal(shareCalled, true);
    assert.deepEqual(toasts, [
      {
        message: '已复制带摘要的分享链接，可粘贴分享给其他应用',
        variant: 'success',
      },
    ]);
  });

  it('preserves copy success feedback even when api.sharePost rejects', async () => {
    const post = createMockPost({ id: 'post-offline' });
    let copiedCalled = false;
    let shareAttempted = false;
    let shareSuccessCalled = false;
    const toasts: Array<{ message: string; variant?: unknown }> = [];

    const ok = await executeSharePostChannel({
      post,
      channel: 'copy_link',
      origin: 'https://community.example.com',
      copyText: async () => true,
      sharePost: async () => {
        shareAttempted = true;
        throw new Error('Network offline');
      },
      onCopied: () => {
        copiedCalled = true;
      },
      onShareSuccess: () => {
        shareSuccessCalled = true;
      },
      onToast: (message, variant) => {
        toasts.push({ message, variant });
      },
    });

    await new Promise((resolve) => setTimeout(resolve, 10));

    assert.equal(ok, true);
    assert.equal(copiedCalled, true);
    assert.equal(shareAttempted, true);
    assert.equal(shareSuccessCalled, false);
    assert.deepEqual(toasts, [
      { message: '已复制分享链接', variant: 'success' },
    ]);
  });
});
