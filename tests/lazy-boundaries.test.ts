import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Writable } from 'node:stream';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as React from 'react';
import { renderToPipeableStream, renderToStaticMarkup } from 'react-dom/server';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import {
  getLazyMenuErrorMessage,
  LazyDialogBoundary,
  LazyMenuBoundary,
  LazySectionBoundary,
} from '@/components/LazyBoundaries';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

function renderShellToHtml(element: React.ReactElement): Promise<string> {
  return new Promise((resolve, reject) => {
    let html = '';
    const writable = new Writable({
      write(chunk, _encoding, callback) {
        html += chunk.toString();
        callback();
      },
    });
    const stream = renderToPipeableStream(element, {
      onShellReady() {
        stream.pipe(writable);
        setTimeout(() => {
          stream.abort();
          resolve(html);
        }, 10);
      },
      onShellError(err) {
        reject(err);
      },
      onError() {
        // Ignore expected abort errors after shell capture
      },
    });
  });
}

describe('LazyDialogBoundary', () => {
  it('renders DialogLoadingFallback while a lazy dialog promise is pending', async () => {
    const NeverResolvingDialog = React.lazy(
      () => new Promise<{ default: React.ComponentType }>(() => {}),
    );

    const html = await renderShellToHtml(
      React.createElement(
        LazyDialogBoundary,
        {
          resetKeys: ['dialog-1'],
          onClose: () => {},
        },
        React.createElement(NeverResolvingDialog),
      ),
    );

    assert.match(html, /data-testid="dialog-loading-fallback"/);
    assert.match(html, /aria-busy="true"/);
    assert.match(html, /正在加载内容\.\.\./);
  });

  it('renders dialog error boundary with close & reload controls on chunk load error and resets on close', () => {
    let closedCount = 0;
    const onClose = () => {
      closedCount += 1;
    };

    const boundary = new ErrorBoundary({
      variant: 'dialog',
      resetKeys: ['target-1'],
      onClose,
      children: React.createElement('div', null, 'dialog body'),
    });

    const chunkError = new TypeError(
      'Failed to fetch dynamically imported module: https://example.com/assets/ConfirmDialog-abc.js',
    );
    const nextState = ErrorBoundary.getDerivedStateFromError(chunkError);
    assert.equal(nextState.hasError, true);
    boundary.state = nextState;

    const rendered = boundary.render();
    assert.ok(React.isValidElement(rendered));
    // Render the inline fallback element inside Suspense
    const suspenseProps = rendered.props as { fallback: React.ReactElement };
    const fallbackHtml = renderToStaticMarkup(suspenseProps.fallback);
    assert.match(fallbackHtml, /data-testid="error-boundary-dialog"/);
    assert.match(fallbackHtml, /role="alertdialog"/);
    assert.match(fallbackHtml, /检测到页面资源更新/);
    assert.match(fallbackHtml, /刷新页面/);
    assert.match(fallbackHtml, /关闭/);

    // Simulate clicking "关闭" via boundary internal handler
    let stateReset: unknown = null;
    boundary.setState = ((partial: unknown) => {
      stateReset = partial;
    }) as typeof boundary.setState;
    (
      boundary as unknown as {
        handleClose: () => void;
      }
    ).handleClose();
    assert.equal(closedCount, 1);
    assert.deepEqual(stateReset, { hasError: false, error: null });
  });

  it('resets dialog error state when resetKeys change', () => {
    const boundary = new ErrorBoundary({
      variant: 'dialog',
      resetKeys: ['target-2'],
      onClose: () => {},
      children: React.createElement('div', null, 'dialog body'),
    });
    boundary.state = { hasError: true, error: new Error('render boom') };

    let stateReset: unknown = null;
    boundary.setState = ((partial: unknown) => {
      stateReset = partial;
    }) as typeof boundary.setState;

    boundary.componentDidUpdate({
      variant: 'dialog',
      resetKeys: ['target-1'],
      onClose: () => {},
      children: React.createElement('div', null, 'dialog body'),
    });
    assert.deepEqual(stateReset, { hasError: false, error: null });
  });
});

describe('LazySectionBoundary', () => {
  it('renders custom skeleton fallback while lazy section is pending', async () => {
    const NeverResolvingSection = React.lazy(
      () => new Promise<{ default: React.ComponentType }>(() => {}),
    );

    const html = await renderShellToHtml(
      React.createElement(
        LazySectionBoundary,
        {
          resetKeys: ['post-1'],
          title: '投票卡片加载失败',
          description: '该投票模块暂时无法加载。',
          fallback: React.createElement('div', {
            'data-testid': 'poll-skeleton',
          }),
        },
        React.createElement(NeverResolvingSection),
      ),
    );

    assert.match(html, /data-testid="poll-skeleton"/);
  });

  it('renders localized section error boundary without affecting siblings', () => {
    const boundary = new ErrorBoundary({
      variant: 'section',
      title: '投票卡片加载失败',
      description: '该投票模块暂时无法加载，帖子正文与评论区仍可正常浏览。',
      children: React.createElement('div', null, 'poll content'),
    });

    boundary.state = ErrorBoundary.getDerivedStateFromError(
      new Error('poll crash'),
    );
    const rendered = boundary.render();
    assert.ok(React.isValidElement(rendered));
    const suspenseProps = rendered.props as { fallback: React.ReactElement };
    const fallbackHtml = renderToStaticMarkup(suspenseProps.fallback);
    assert.match(fallbackHtml, /data-testid="error-boundary-section"/);
    assert.match(fallbackHtml, /role="alert"/);
    assert.match(fallbackHtml, /投票卡片加载失败/);
    assert.match(fallbackHtml, /重试/);
  });
});

describe('LazyMenuBoundary', () => {
  it('renders children when healthy and falls back to idle trigger on chunk/render error', () => {
    const errors: Array<{ message: string; isChunk: boolean }> = [];
    const idleFallback = React.createElement(
      'button',
      { type: 'button', 'data-testid': 'menu-idle-btn' },
      '更多',
    );
    const childMenu = React.createElement(
      'div',
      { 'data-testid': 'menu-loaded' },
      '菜单内容',
    );

    const boundary = new LazyMenuBoundary({
      fallback: idleFallback,
      resetKeys: ['post-1'],
      onError: (err, isChunk) => {
        errors.push({ message: err.message, isChunk });
      },
      children: childMenu,
    });

    const healthyHtml = renderToStaticMarkup(
      boundary.render() as React.ReactElement,
    );
    assert.match(healthyHtml, /data-testid="menu-loaded"/);

    // Simulate chunk load failure
    const chunkErr = new TypeError(
      'Failed to fetch dynamically imported module: /assets/RepostMenu-123.js',
    );
    boundary.state = LazyMenuBoundary.getDerivedStateFromError(chunkErr);
    boundary.componentDidCatch(chunkErr, { componentStack: '' });

    assert.equal(errors.length, 1);
    assert.equal(errors[0].isChunk, true);

    const fallbackHtml = renderToStaticMarkup(
      boundary.render() as React.ReactElement,
    );
    assert.match(fallbackHtml, /data-testid="menu-idle-btn"/);

    // Non-chunk runtime error sets isChunk = false
    const runtimeErr = new Error('Unexpected menu failure');
    boundary.componentDidCatch(runtimeErr, { componentStack: '' });
    assert.equal(errors.length, 2);
    assert.equal(errors[1].isChunk, false);

    // Resets when resetKeys change
    let resetState: unknown = null;
    boundary.setState = ((partial: unknown) => {
      resetState = partial;
    }) as typeof boundary.setState;
    boundary.componentDidUpdate({
      fallback: idleFallback,
      resetKeys: ['post-0'],
      children: childMenu,
    });
    assert.deepEqual(resetState, { hasError: false, error: null });
  });

  it('returns clear Chinese error messages for chunk and generic menu failures', () => {
    assert.match(getLazyMenuErrorMessage(true), /刷新页面/);
    assert.match(getLazyMenuErrorMessage(false), /菜单加载失败/);
  });
});

describe('PostDetailView & ProfileView lazy boundary coverage invariants', () => {
  const postDetailSource = fs.readFileSync(
    path.join(repoRoot, 'client/src/components/PostDetailView.tsx'),
    'utf8',
  );
  const profileViewSource = fs.readFileSync(
    path.join(repoRoot, 'client/src/components/ProfileView.tsx'),
    'utf8',
  );

  it('removes all <React.Suspense fallback={null}> from PostDetailView and ProfileView', () => {
    assert.doesNotMatch(
      postDetailSource,
      /<React\.Suspense\s+fallback=\{null\}/,
      'PostDetailView.tsx must not contain <React.Suspense fallback={null}>',
    );
    assert.doesNotMatch(
      profileViewSource,
      /<React\.Suspense\s+fallback=\{null\}/,
      'ProfileView.tsx must not contain <React.Suspense fallback={null}>',
    );
  });

  it('wraps all 8 dialogs and 3 inline modules in PostDetailView with LazyDialogBoundary / LazySectionBoundary', () => {
    const dialogBoundaryCount = (
      postDetailSource.match(/<LazyDialogBoundary\b/g) ?? []
    ).length;
    const sectionBoundaryCount = (
      postDetailSource.match(/<LazySectionBoundary\b/g) ?? []
    ).length;
    const menuBoundaryCount = (
      postDetailSource.match(/<LazyMenuBoundary\b/g) ?? []
    ).length;
    const rawSuspenseCount = (
      postDetailSource.match(/<React\.Suspense\b/g) ?? []
    ).length;

    assert.equal(dialogBoundaryCount, 8);
    assert.equal(sectionBoundaryCount, 3);
    assert.equal(menuBoundaryCount, 3);
    // Only the 3 lazy menus use React.Suspense directly (inside LazyMenuBoundary)
    assert.equal(rawSuspenseCount, 3);
  });

  it('wraps all 7 dialogs, 2 inline modules, and 1 lazy menu in ProfileView', () => {
    const dialogBoundaryCount = (
      profileViewSource.match(/<LazyDialogBoundary\b/g) ?? []
    ).length;
    const sectionBoundaryCount = (
      profileViewSource.match(/<LazySectionBoundary\b/g) ?? []
    ).length;
    const menuBoundaryCount = (
      profileViewSource.match(/<LazyMenuBoundary\b/g) ?? []
    ).length;
    const rawSuspenseCount = (
      profileViewSource.match(/<React\.Suspense\b/g) ?? []
    ).length;

    assert.equal(dialogBoundaryCount, 7);
    assert.equal(sectionBoundaryCount, 2);
    assert.equal(menuBoundaryCount, 1);
    // Only the 1 lazy safety menu uses React.Suspense directly (inside LazyMenuBoundary)
    assert.equal(rawSuspenseCount, 1);
    // Preserves ImageCropDialog object URL cleanup in onClose
    assert.match(profileViewSource, /URL\.revokeObjectURL\(cropSrc\)/);
  });

  it('gives all 4 lazy menus aria-busy="true" and spinning Loader2 fallback while pending', () => {
    const postDetailAriaBusyCount = (
      postDetailSource.match(/aria-busy="true"/g) ?? []
    ).length;
    const profileAriaBusyCount = (
      profileViewSource.match(/aria-busy="true"/g) ?? []
    ).length;

    assert.ok(
      postDetailAriaBusyCount >= 3,
      `Expected at least 3 aria-busy="true" menu loading buttons in PostDetailView, got ${postDetailAriaBusyCount}`,
    );
    assert.ok(
      profileAriaBusyCount >= 1,
      `Expected at least 1 aria-busy="true" menu loading button in ProfileView, got ${profileAriaBusyCount}`,
    );
  });
});
