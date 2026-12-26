import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildClientEmbedIframeCode,
  copyEmbedCodeText,
  EMBED_EXPORT_MAX_HEIGHT,
  EMBED_PREVIEW_MAX_HEIGHT,
  estimateClientEmbedInitialHeight,
  executeCopyEmbedCode,
  resolveEmbedHeightsOnResize,
} from '@/components/EmbedPostDialog';

describe('EmbedPostDialog height decoupling & iframe HTML generation', () => {
  it('omits overflow:hidden and preserves export heights up to 1200px', () => {
    const html = buildClientEmbedIframeCode({
      origin: 'https://community.example.com',
      postId: 'post-long-1',
      authorNickname: '测试作者',
      theme: 'dark',
      height: 900,
    });

    assert.equal(html.includes('overflow:hidden'), false);
    assert.match(html, /height="900"/);
    assert.match(
      html,
      /src="https:\/\/community\.example\.com\/embed\/posts\/post-long-1\?theme=dark"/,
    );

    const cappedHigh = buildClientEmbedIframeCode({
      origin: 'https://community.example.com',
      postId: 'post-long-2',
      authorNickname: '测试作者',
      theme: 'auto',
      height: 1800,
    });
    assert.match(cappedHigh, new RegExp(`height="${EMBED_EXPORT_MAX_HEIGHT}"`));
    assert.equal(cappedHigh.includes('?theme='), false);

    const cappedLow = buildClientEmbedIframeCode({
      origin: 'https://community.example.com',
      postId: 'post-short-1',
      authorNickname: '测试作者',
      theme: 'light',
      height: 90,
    });
    assert.match(cappedLow, /height="180"/);
  });

  it('decouples previewHeight (max 640px) from exportHeight (max 1200px)', () => {
    const tall = resolveEmbedHeightsOnResize({
      measuredHeight: 900,
      initialExportHeight: 360,
      hasContentWarning: false,
    });
    assert.equal(tall.previewHeight, EMBED_PREVIEW_MAX_HEIGHT);
    assert.equal(tall.exportHeight, 900);

    const extraTall = resolveEmbedHeightsOnResize({
      measuredHeight: 1500,
      initialExportHeight: 360,
      hasContentWarning: false,
    });
    assert.equal(extraTall.previewHeight, EMBED_PREVIEW_MAX_HEIGHT);
    assert.equal(extraTall.exportHeight, EMBED_EXPORT_MAX_HEIGHT);

    const compact = resolveEmbedHeightsOnResize({
      measuredHeight: 240,
      initialExportHeight: 360,
      hasContentWarning: false,
    });
    assert.equal(compact.previewHeight, 240);
    assert.equal(compact.exportHeight, 240);
  });

  it('retains content-based initial export height for collapsed content-warning posts and expands when opened', () => {
    const initialHeight = estimateClientEmbedInitialHeight({
      content: '长文'.repeat(180),
      images: [{ url: 'https://cdn.example.com/1.jpg', alt: '图1' }],
      quotedPost: {
        id: 'q-1',
        unavailable: false,
        content: '引用内容',
        imageUrl: '',
        images: [],
        tags: [],
        author: null,
        createdAt: null,
        editedAt: null,
      },
    });
    assert.ok(initialHeight >= 600);
    assert.ok(initialHeight <= EMBED_EXPORT_MAX_HEIGHT);

    const collapsed = resolveEmbedHeightsOnResize({
      measuredHeight: 210,
      initialExportHeight: initialHeight,
      hasContentWarning: true,
    });
    assert.equal(collapsed.previewHeight, 210);
    assert.equal(collapsed.exportHeight, initialHeight);

    const expanded = resolveEmbedHeightsOnResize({
      measuredHeight: 940,
      initialExportHeight: initialHeight,
      hasContentWarning: true,
    });
    assert.equal(expanded.previewHeight, EMBED_PREVIEW_MAX_HEIGHT);
    assert.equal(expanded.exportHeight, 940);
  });
});

describe('EmbedPostDialog copy fallback & non-blocking share tracking', () => {
  it('uses navigator.clipboard.writeText first when available', async () => {
    let written = '';
    const ok = await copyEmbedCodeText('<iframe />', {
      clipboard: {
        writeText: async (text) => {
          written = text;
        },
      },
      textarea: null,
      execCommand: null,
    });
    assert.equal(ok, true);
    assert.equal(written, '<iframe />');
  });

  it('falls back to textarea select + execCommand(copy) when clipboard.writeText rejects', async () => {
    let focused = false;
    let selected = false;
    let executedCmd = '';

    const ok = await copyEmbedCodeText('<iframe src="x"></iframe>', {
      clipboard: {
        writeText: async () => {
          throw new Error('NotAllowedError');
        },
      },
      textarea: {
        focus: () => {
          focused = true;
        },
        select: () => {
          selected = true;
        },
        setSelectionRange: () => {},
      },
      execCommand: (cmd) => {
        executedCmd = cmd;
        return true;
      },
    });

    assert.equal(ok, true);
    assert.equal(focused, true);
    assert.equal(selected, true);
    assert.equal(executedCmd, 'copy');
  });

  it('reports error and selects textarea when both clipboard and fallback copy fail', async () => {
    let textareaSelected = false;
    let copiedCalled = false;
    let shareCalled = false;
    const toasts: Array<{ message: string; variant?: unknown }> = [];

    const result = await executeCopyEmbedCode({
      embedCode: '<iframe />',
      postId: 'post-1',
      copyText: (text) =>
        copyEmbedCodeText(text, {
          clipboard: {
            writeText: async () => {
              throw new Error('Permission denied');
            },
          },
          textarea: {
            focus: () => {},
            select: () => {},
            setSelectionRange: () => {},
          },
          execCommand: () => false,
        }),
      selectTextarea: () => {
        textareaSelected = true;
      },
      sharePost: async () => {
        shareCalled = true;
        return { sharesCount: 1 };
      },
      onCopied: () => {
        copiedCalled = true;
      },
      onToast: (message, variant) => {
        toasts.push({ message, variant });
      },
    });

    assert.equal(result, false);
    assert.equal(textareaSelected, true);
    assert.equal(copiedCalled, false);
    assert.equal(shareCalled, false);
    assert.equal(toasts.length, 1);
    assert.equal(toasts[0].variant, 'error');
    assert.match(toasts[0].message, /手动复制/);
  });

  it('still reports copy success even when api.sharePost rejects', async () => {
    let copiedCalled = false;
    let shareSuccessCalled = false;
    let shareAttempted = false;
    const toasts: Array<{ message: string; variant?: unknown }> = [];

    const result = await executeCopyEmbedCode({
      embedCode: '<iframe />',
      postId: 'post-2',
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

    // Wait a microtask tick for the detached sharePost promise rejection to be caught
    await new Promise((resolve) => setTimeout(resolve, 10));

    assert.equal(result, true);
    assert.equal(copiedCalled, true);
    assert.equal(shareAttempted, true);
    assert.equal(shareSuccessCalled, false);
    assert.deepEqual(toasts, [
      { message: '已复制嵌入代码', variant: 'success' },
    ]);
  });

  it('invokes onShareSuccess asynchronously when sharePost succeeds', async () => {
    const shareCalls: Array<{
      postId: string;
      sharesCount: number;
      channel: string;
    }> = [];

    const result = await executeCopyEmbedCode({
      embedCode: '<iframe />',
      postId: 'post-3',
      copyText: async () => true,
      sharePost: async () => ({ sharesCount: 7 }),
      onShareSuccess: (postId, sharesCount, channel) => {
        shareCalls.push({ postId, sharesCount, channel });
      },
    });

    await new Promise((resolve) => setTimeout(resolve, 10));

    assert.equal(result, true);
    assert.deepEqual(shareCalls, [
      { postId: 'post-3', sharesCount: 7, channel: 'embed' },
    ]);
  });
});
