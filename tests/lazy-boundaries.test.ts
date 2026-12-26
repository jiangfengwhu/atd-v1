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
  LazyRepostMenu,
  LazySafetyActionMenu,
  LazySharePostMenu,
} from '@/components/LazyActionMenu';
import {
  getLazyMenuErrorMessage,
  LazyDialogBoundary,
  LazyMenuBoundary,
  LazySectionBoundary,
} from '@/components/LazyBoundaries';
import type { PostItem } from '@/lib/api';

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

describe('LazyActionMenu shared lazy boundary & three-view coverage invariants', () => {
  const lazyActionMenuSource = fs.readFileSync(
    path.join(repoRoot, 'client/src/components/LazyActionMenu.tsx'),
    'utf8',
  );
  const postDetailSource = fs.readFileSync(
    path.join(repoRoot, 'client/src/components/PostDetailView.tsx'),
    'utf8',
  );
  const profileViewSource = fs.readFileSync(
    path.join(repoRoot, 'client/src/components/ProfileView.tsx'),
    'utf8',
  );
  const postCardSource = fs.readFileSync(
    path.join(repoRoot, 'client/src/components/PostCard.tsx'),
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

  it('wraps all 8 dialogs and 3 inline modules in PostDetailView with LazyDialogBoundary / LazySectionBoundary and delegates lazy menus to LazyActionMenu', () => {
    const dialogBoundaryCount = (
      postDetailSource.match(/<LazyDialogBoundary\b/g) ?? []
    ).length;
    const sectionBoundaryCount = (
      postDetailSource.match(/<LazySectionBoundary\b/g) ?? []
    ).length;
    const rawSuspenseCount = (
      postDetailSource.match(/<React\.Suspense\b/g) ?? []
    ).length;

    assert.ok(
      dialogBoundaryCount >= 8,
      `Expected at least 8 LazyDialogBoundary wrappers in PostDetailView, got ${dialogBoundaryCount}`,
    );
    assert.ok(
      sectionBoundaryCount >= 3,
      `Expected at least 3 LazySectionBoundary wrappers in PostDetailView, got ${sectionBoundaryCount}`,
    );
    assert.equal(rawSuspenseCount, 0);
    assert.match(postDetailSource, /from '@\/components\/LazyActionMenu'/);
    assert.match(postDetailSource, /<LazyRepostMenu\b/);
    assert.match(postDetailSource, /<LazySharePostMenu\b/);
    assert.match(postDetailSource, /<LazySafetyActionMenu\b/);
  });

  it('wraps all 7 dialogs and 2 inline modules in ProfileView and delegates its lazy safety menu to LazyActionMenu', () => {
    const dialogBoundaryCount = (
      profileViewSource.match(/<LazyDialogBoundary\b/g) ?? []
    ).length;
    const sectionBoundaryCount = (
      profileViewSource.match(/<LazySectionBoundary\b/g) ?? []
    ).length;
    const rawSuspenseCount = (
      profileViewSource.match(/<React\.Suspense\b/g) ?? []
    ).length;

    assert.equal(dialogBoundaryCount, 7);
    assert.equal(sectionBoundaryCount, 2);
    assert.equal(rawSuspenseCount, 0);
    assert.match(profileViewSource, /from '@\/components\/LazyActionMenu'/);
    assert.match(profileViewSource, /<LazySafetyActionMenu\b/);
    // Preserves ImageCropDialog object URL cleanup in onClose
    assert.match(profileViewSource, /URL\.revokeObjectURL\(cropSrc\)/);
  });

  it('delegates all 3 PostCard menus to LazyActionMenu with onToast forwarding and removes all 7 legacy inline wrappers', () => {
    assert.match(postCardSource, /from '@\/components\/LazyActionMenu'/);
    assert.match(postCardSource, /<LazyRepostMenu[\s\S]*?onToast=\{onToast\}/);
    assert.match(
      postCardSource,
      /<LazySharePostMenu[\s\S]*?onToast=\{onToast\}/,
    );
    assert.match(
      postCardSource,
      /<LazySafetyActionMenu[\s\S]*?onToast=\{onToast\}/,
    );

    const legacyWrappers = [
      'LazyDetailRepostMenu',
      'LazyDetailSharePostMenu',
      'LazyDetailSafetyActionMenu',
      'LazyProfileSafetyActionMenu',
      'LazyCardRepostMenu',
      'LazyCardSharePostMenu',
      'LazyCardSafetyActionMenu',
    ];
    for (const name of legacyWrappers) {
      assert.ok(
        !postDetailSource.includes(name) &&
          !profileViewSource.includes(name) &&
          !postCardSource.includes(name),
        `Legacy inline wrapper ${name} must be removed`,
      );
    }
  });

  it('centralizes LazyMenuBoundary, aria-busy="true", spinning Loader2, safe preload .catch, and dynamic imports in LazyActionMenu.tsx', () => {
    assert.match(lazyActionMenuSource, /<LazyMenuBoundary\b/);
    assert.match(lazyActionMenuSource, /<React\.Suspense\b/);
    assert.match(lazyActionMenuSource, /aria-busy="true"/);
    assert.match(lazyActionMenuSource, /Loader2/);
    assert.match(lazyActionMenuSource, /\.catch\(\(\) => \{\}\)/);
    assert.match(
      lazyActionMenuSource,
      /import\(['"]@\/components\/RepostMenu['"]\)/,
    );
    assert.match(
      lazyActionMenuSource,
      /import\(['"]@\/components\/SharePostMenu['"]\)/,
    );
    assert.match(
      lazyActionMenuSource,
      /import\(['"]@\/components\/SafetyActionMenu['"]\)/,
    );
    assert.doesNotMatch(
      lazyActionMenuSource,
      /^import\s+\{[^}]*(RepostMenu|SharePostMenu|SafetyActionMenu)[^}]*\}\s+from/m,
      'LazyActionMenu.tsx must not statically import menu implementations',
    );
    const resetKeysMatches =
      lazyActionMenuSource.match(/resetKeys=\{\[post\.id\]\}/g) ?? [];
    assert.equal(
      resetKeysMatches.length,
      2,
      'LazyRepostMenu and LazySharePostMenu must both preserve resetKeys={[post.id]}',
    );
  });

  it('renders idle trigger buttons for LazyRepostMenu, LazySharePostMenu, and LazySafetyActionMenu with expected a11y and test IDs', () => {
    const samplePost = {
      id: 'post-42',
      repostsCount: 3,
      quotesCount: 2,
      sharesCount: 7,
      repostedByMe: false,
      visibility: 'public',
    } as PostItem;

    const repostCardHtml = renderToStaticMarkup(
      React.createElement(LazyRepostMenu, {
        post: samplePost,
        triggerVariant: 'card',
      }),
    );
    assert.match(repostCardHtml, /data-testid="repost-trigger-post-42"/);
    assert.match(repostCardHtml, /aria-label="转发"/);
    assert.match(repostCardHtml, /aria-haspopup="menu"/);
    assert.match(repostCardHtml, /aria-expanded="false"/);
    assert.match(repostCardHtml, />5</);

    const repostDetailHtml = renderToStaticMarkup(
      React.createElement(LazyRepostMenu, {
        post: { ...samplePost, repostedByMe: true },
        triggerVariant: 'detail',
      }),
    );
    assert.match(repostDetailHtml, /aria-label="已转发，打开转发菜单"/);
    assert.match(repostDetailHtml, /border-success-border/);

    const shareHtml = renderToStaticMarkup(
      React.createElement(LazySharePostMenu, {
        post: samplePost,
        triggerVariant: 'detail',
        onShareViaDm: () => {},
      }),
    );
    assert.match(shareHtml, /aria-label="分享"/);
    assert.match(shareHtml, /aria-haspopup="menu"/);
    assert.match(shareHtml, /aria-expanded="false"/);
    assert.match(shareHtml, />7</);

    const safetyHtml = renderToStaticMarkup(
      React.createElement(LazySafetyActionMenu, {
        ariaLabel: '用户安全操作',
        triggerTestId: 'profile-safety-menu',
        triggerClassName: 'h-9 w-9',
        copyRssTestId: 'profile-rss-copy-btn',
        openRssTestId: 'profile-rss-link',
        rssHref: '/u/alice/rss.xml',
        onCopyRss: () => {},
      }),
    );
    assert.match(safetyHtml, /data-testid="profile-safety-menu"/);
    assert.match(safetyHtml, /aria-label="用户安全操作"/);
    assert.match(safetyHtml, /aria-haspopup="menu"/);
    assert.match(safetyHtml, /aria-expanded="false"/);
    assert.match(safetyHtml, /h-9 w-9/);
  });
});
