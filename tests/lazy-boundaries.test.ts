import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Writable } from 'node:stream';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as React from 'react';
import { renderToPipeableStream, renderToStaticMarkup } from 'react-dom/server';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { HashtagText } from '@/components/HashtagText';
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

  it('wraps all 11 dialogs and 2 inline tab modules in ProfileView, removes static Radix/Dialog imports, and delegates its lazy safety menu to LazyActionMenu', () => {
    const dialogBoundaryCount = (
      profileViewSource.match(/<LazyDialogBoundary\b/g) ?? []
    ).length;
    const sectionBoundaryCount = (
      profileViewSource.match(/<LazySectionBoundary\b/g) ?? []
    ).length;
    const rawSuspenseCount = (
      profileViewSource.match(/<React\.Suspense\b/g) ?? []
    ).length;

    assert.equal(dialogBoundaryCount, 11);
    assert.equal(sectionBoundaryCount, 2);
    assert.equal(rawSuspenseCount, 0);
    assert.doesNotMatch(
      profileViewSource,
      /from\s+['"]@radix-ui\/react-tabs['"]/,
      'ProfileView.tsx must not statically import @radix-ui/react-tabs',
    );
    assert.doesNotMatch(
      profileViewSource,
      /from\s+['"]@\/components\/ui\/dialog['"]/,
      'ProfileView.tsx must not statically import @/components/ui/dialog',
    );
    assert.match(profileViewSource, /role="tablist"/);
    assert.match(profileViewSource, /role="tab"/);
    assert.match(profileViewSource, /role="tabpanel"/);
    assert.match(profileViewSource, /<LazyProfileFollowsDialog\b/);
    assert.match(profileViewSource, /<LazyProfileFeaturedTagsDialog\b/);
    assert.match(profileViewSource, /<LazyProfileEndorsedAccountsDialog\b/);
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

describe('Composer, editor, lightbox, feed poll & mention hover lazy boundaries', () => {
  const postComposerSource = fs.readFileSync(
    path.join(repoRoot, 'client/src/components/PostComposer.tsx'),
    'utf8',
  );
  const postEditorFormSource = fs.readFileSync(
    path.join(repoRoot, 'client/src/components/PostEditorForm.tsx'),
    'utf8',
  );
  const postImagesGridSource = fs.readFileSync(
    path.join(repoRoot, 'client/src/components/PostImagesGrid.tsx'),
    'utf8',
  );
  const postEditHistorySource = fs.readFileSync(
    path.join(repoRoot, 'client/src/components/PostEditHistoryDialog.tsx'),
    'utf8',
  );
  const postCardSource = fs.readFileSync(
    path.join(repoRoot, 'client/src/components/PostCard.tsx'),
    'utf8',
  );
  const postMetaPrimitivesSource = fs.readFileSync(
    path.join(repoRoot, 'client/src/components/PostMetaPrimitives.tsx'),
    'utf8',
  );
  const hashtagTextSource = fs.readFileSync(
    path.join(repoRoot, 'client/src/components/HashtagText.tsx'),
    'utf8',
  );

  it('wraps ScheduledPostsDialog, ImageCropDialog, and ImageFocalPointDialog in PostComposer with LazyDialogBoundary', () => {
    assert.match(
      postComposerSource,
      /<LazyDialogBoundary[\s\S]*?onClose=\{\(\) => setScheduledQueueOpen\(false\)\}[\s\S]*?<ScheduledPostsDialog/,
    );
    assert.match(
      postComposerSource,
      /<LazyDialogBoundary[\s\S]*?onClose=\{\(\) => setCropTargetId\(null\)\}[\s\S]*?<ImageCropDialog/,
    );
    assert.match(
      postComposerSource,
      /<LazyDialogBoundary[\s\S]*?onClose=\{\(\) => setFocusTarget\(null\)\}[\s\S]*?<ImageFocalPointDialog/,
    );
    assert.doesNotMatch(
      postComposerSource,
      /<React\.Suspense\s+fallback=\{null\}>\s*<(ScheduledPostsDialog|ImageCropDialog|ImageFocalPointDialog)\b/,
    );
  });

  it('wraps ImageFocalPointDialog in PostEditorForm with LazyDialogBoundary', () => {
    assert.doesNotMatch(
      postEditorFormSource,
      /<React\.Suspense\s+fallback=\{null\}/,
    );
    assert.match(
      postEditorFormSource,
      /<LazyDialogBoundary[\s\S]*?resetKeys=\{\[focusTarget\.id, focusTarget\.previewUrl\]\}[\s\S]*?onClose=\{\(\) => setFocusTargetId\(null\)\}[\s\S]*?<ImageFocalPointDialog/,
    );
  });

  it('wraps ImageLightboxDialog in PostImagesGrid and PostEditHistoryDialog with LazyDialogBoundary and preserves focus refs', () => {
    assert.doesNotMatch(
      postImagesGridSource,
      /<React\.Suspense\s+fallback=\{null\}/,
    );
    assert.match(
      postImagesGridSource,
      /<LazyDialogBoundary[\s\S]*?onClose=\{\(\) => setLightboxOpen\(false\)\}[\s\S]*?<ImageLightboxDialog[\s\S]*?returnFocusRef=\{activeTriggerRef\}/,
    );

    assert.doesNotMatch(
      postEditHistorySource,
      /<React\.Suspense\s+fallback=\{null\}/,
    );
    assert.match(
      postEditHistorySource,
      /<LazyDialogBoundary[\s\S]*?onClose=\{\(\) => setLightboxState\(null\)\}[\s\S]*?<ImageLightboxDialog[\s\S]*?returnFocusRef=\{lightboxTriggerRef\}/,
    );
  });

  it('wraps LazyPostPollCard in PostPollSection (used by PostCard) with LazySectionBoundary and preserves skeleton fallback and resetKeys', () => {
    assert.match(
      postCardSource,
      /<PostPollSection[\s\S]*?postId=\{post\.id\}[\s\S]*?poll=\{post\.poll\}/,
    );
    assert.match(
      postMetaPrimitivesSource,
      /<LazySectionBoundary[\s\S]*?resetKeys=\{\[postId, poll\.id\]\}[\s\S]*?title="投票卡片加载失败"[\s\S]*?fallback=\{[\s\S]*?animate-pulse[\s\S]*?\}[\s\S]*?<LazyPostPollCard/,
    );
    assert.equal((postCardSource.match(/<React\.Suspense\b/g) ?? []).length, 0);
  });

  it('wraps LazyUserHoverCard in HashtagText with LazyMenuBoundary and resets activation state on chunk error', () => {
    assert.match(
      hashtagTextSource,
      /<LazyMenuBoundary[\s\S]*?fallback=\{idleSpan\}[\s\S]*?resetKeys=\{\[mention\.userId\]\}[\s\S]*?onError=\{\(\) => \{[\s\S]*?pendingTriggerRef\.current = null;[\s\S]*?setActivated\(false\);[\s\S]*?\}\}[\s\S]*?<React\.Suspense fallback=\{idleSpan\}>[\s\S]*?<LazyUserHoverCard/,
    );
  });

  it('renders custom Chinese title and description in dialog error boundary and allows closing to preserve draft state', () => {
    let closed = false;
    const boundary = new ErrorBoundary({
      variant: 'dialog',
      resetKeys: ['img-1', 'blob:preview-1'],
      onClose: () => {
        closed = true;
      },
      title: '图片焦点设置加载失败',
      description: '焦点设置弹窗暂时无法加载，当前草稿与配图仍已保留。',
      children: React.createElement('div', null, 'focal point dialog'),
    });

    const chunkErr = new TypeError(
      'Failed to fetch dynamically imported module: https://example.com/assets/ImageFocalPointDialog-xyz.js',
    );
    boundary.state = ErrorBoundary.getDerivedStateFromError(chunkErr);

    const rendered = boundary.render();
    assert.ok(React.isValidElement(rendered));
    const suspenseProps = rendered.props as { fallback: React.ReactElement };
    const html = renderToStaticMarkup(suspenseProps.fallback);
    assert.match(html, /data-testid="error-boundary-dialog"/);
    assert.match(html, /图片焦点设置加载失败/);
    assert.match(html, /焦点设置弹窗暂时无法加载，当前草稿与配图仍已保留。/);
    assert.match(html, /关闭/);

    let resetState: unknown = null;
    boundary.setState = ((partial: unknown) => {
      resetState = partial;
    }) as typeof boundary.setState;
    (boundary as unknown as { handleClose: () => void }).handleClose();
    assert.equal(closed, true);
    assert.deepEqual(resetState, { hasError: false, error: null });
  });

  it('renders clickable mention link in HashtagText and gracefully degrades via LazyMenuBoundary on hover card chunk failure', () => {
    const html = renderToStaticMarkup(
      React.createElement(HashtagText, {
        content: '你好 @测试用户 欢迎使用',
        mentions: [
          {
            userId: 'user-99',
            nickname: '测试用户',
            matchedText: '@测试用户',
            isOfficial: false,
            officialBadge: '',
          },
        ],
      }),
    );
    assert.match(html, /href="\/users\/user-99"/);
    assert.match(html, /@测试用户/);

    let activated = true;
    let pendingTrigger: 'hover' | 'focus' | null = 'hover';
    const idleSpan = React.createElement(
      'span',
      { 'data-testid': 'mention-idle-span' },
      React.createElement('a', { href: '/users/user-99' }, '@测试用户'),
    );

    const boundary = new LazyMenuBoundary({
      fallback: idleSpan,
      resetKeys: ['user-99'],
      onError: () => {
        pendingTrigger = null;
        activated = false;
      },
      children: React.createElement('div', null, 'hover card'),
    });

    const chunkErr = new TypeError(
      'Failed to fetch dynamically imported module: /assets/UserHoverCard-abc.js',
    );
    boundary.state = LazyMenuBoundary.getDerivedStateFromError(chunkErr);
    boundary.componentDidCatch(chunkErr, { componentStack: '' });

    assert.equal(activated, false);
    assert.equal(pendingTrigger, null);

    const degradedHtml = renderToStaticMarkup(
      boundary.render() as React.ReactElement,
    );
    assert.match(degradedHtml, /data-testid="mention-idle-span"/);
    assert.match(degradedHtml, /href="\/users\/user-99"/);
  });
});

function findForbiddenProfileViewStaticDeps(
  assetsDir: string,
  entryChunkName: string,
  forbiddenPrefixes: ReadonlyArray<string> = ['vendor-radix-', 'dialog-'],
): Array<{ from: string; imported: string }> {
  const staticImportRe = /import\s*[^"']*from\s*["']\.\/([^"']+)["']/g;
  const visited = new Set<string>();
  const queue = [entryChunkName];
  const violations: Array<{ from: string; imported: string }> = [];

  while (queue.length > 0) {
    const current = queue.shift();
    if (!current || visited.has(current)) continue;
    visited.add(current);
    const currentPath = path.join(assetsDir, current);
    if (!fs.existsSync(currentPath)) continue;
    const content = fs.readFileSync(currentPath, 'utf8');
    for (const match of content.matchAll(staticImportRe)) {
      const importedFile = match[1];
      if (forbiddenPrefixes.some((prefix) => importedFile.startsWith(prefix))) {
        violations.push({ from: current, imported: importedFile });
      }
      if (!visited.has(importedFile)) {
        queue.push(importedFile);
      }
    }
  }
  return violations;
}

describe('ProfileView build artifact static dependency regression guard', () => {
  it('flags transitive static imports of vendor-radix or dialog chunks when regressed', () => {
    const tmpDir = fs.mkdtempSync(
      path.join(os.tmpdir(), 'profile-view-static-dep-test-'),
    );
    try {
      fs.writeFileSync(
        path.join(tmpDir, 'ProfileView-test.js'),
        'import { x } from "./helper-test.js"; console.log(x);',
      );
      fs.writeFileSync(
        path.join(tmpDir, 'helper-test.js'),
        'import { Dialog } from "./dialog-test.js"; import * as R from "./vendor-radix-test.js"; export const x = [Dialog, R];',
      );
      fs.writeFileSync(
        path.join(tmpDir, 'dialog-test.js'),
        'export const Dialog = {};',
      );
      fs.writeFileSync(
        path.join(tmpDir, 'vendor-radix-test.js'),
        'export const Root = {};',
      );

      const violations = findForbiddenProfileViewStaticDeps(
        tmpDir,
        'ProfileView-test.js',
      );
      assert.deepEqual(violations, [
        { from: 'helper-test.js', imported: 'dialog-test.js' },
        { from: 'helper-test.js', imported: 'vendor-radix-test.js' },
      ]);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('verifies built ProfileView-*.js static dependency graph excludes vendor-radix-*.js and dialog-*.js', () => {
    const assetsDir = path.join(repoRoot, 'dist', 'client', 'assets');
    if (!fs.existsSync(assetsDir)) {
      return;
    }
    const assetFiles = fs
      .readdirSync(assetsDir)
      .filter((name) => name.endsWith('.js'));
    const profileViewChunk = assetFiles.find((name) =>
      name.startsWith('ProfileView-'),
    );
    assert.ok(
      profileViewChunk,
      'Expected built ProfileView-*.js chunk in dist/client/assets',
    );

    const violations = findForbiddenProfileViewStaticDeps(
      assetsDir,
      profileViewChunk,
      [
        'vendor-radix-',
        'dialog-',
        'ProfileFollowsDialog-',
        'ProfileFeaturedTagsDialog-',
        'ProfileEndorsedAccountsDialog-',
      ],
    );
    assert.deepEqual(
      violations,
      [],
      `ProfileView static dependency graph must not include Radix/Dialog or lazy profile dialogs, found: ${JSON.stringify(violations)}`,
    );

    for (const expectedLazyPrefix of [
      'ProfileFollowsDialog-',
      'ProfileFeaturedTagsDialog-',
      'ProfileEndorsedAccountsDialog-',
    ]) {
      assert.ok(
        assetFiles.some((name) => name.startsWith(expectedLazyPrefix)),
        `Expected split lazy chunk starting with ${expectedLazyPrefix}`,
      );
    }
  });
});

describe('API domain module tree-shaking boundaries', () => {
  it('keeps client/src/lib/api.ts purely type-only without runtime api aggregate or namespace imports', () => {
    const apiEntrySource = fs.readFileSync(
      path.join(repoRoot, 'client/src/lib/api.ts'),
      'utf8',
    );
    assert.doesNotMatch(apiEntrySource, /\bexport\s+const\s+api\b/);
    assert.doesNotMatch(apiEntrySource, /\bimport\s+\*\s+as\b/);
    assert.doesNotMatch(apiEntrySource, /\bimport\s+\{/);
    assert.match(
      apiEntrySource,
      /export\s+type\s+\*\s+from\s+['"]@\/lib\/apiTypes['"]/,
    );
  });

  it('has zero runtime value imports from @/lib/api across client/src and tests', () => {
    const collectFiles = (dir: string, out: string[] = []): string[] => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          collectFiles(fullPath, out);
        } else if (/\.(ts|tsx|js|jsx|mjs)$/.test(entry.name)) {
          out.push(fullPath);
        }
      }
      return out;
    };

    const filesToCheck = [
      ...collectFiles(path.join(repoRoot, 'client/src')),
      ...collectFiles(path.join(repoRoot, 'tests')),
    ];
    const importDeclRe =
      /import\s+(type\s+)?(\{[^}]*\}|\*\s+as\s+\w+|\w+)\s+from\s+['"](@\/lib\/api|\.\.?\/[^'"]*\/lib\/api)['"]/g;
    const violations: string[] = [];

    for (const filePath of filesToCheck) {
      const content = fs.readFileSync(filePath, 'utf8');
      for (const match of content.matchAll(importDeclRe)) {
        const isTypeOnlyDecl = Boolean(match[1]);
        if (isTypeOnlyDecl) continue;
        const clause = match[2].trim();
        if (clause.startsWith('{') && clause.endsWith('}')) {
          const specifiers = clause
            .slice(1, -1)
            .split(',')
            .map((part) => part.trim())
            .filter(Boolean);
          const runtimeSpecs = specifiers.filter(
            (part) => !part.startsWith('type '),
          );
          if (runtimeSpecs.length > 0) {
            violations.push(
              `${path.relative(repoRoot, filePath)}: ${runtimeSpecs.join(', ')}`,
            );
          }
        } else {
          violations.push(`${path.relative(repoRoot, filePath)}: ${clause}`);
        }
      }
    }

    assert.deepEqual(
      violations,
      [],
      `Found runtime value imports from @/lib/api: ${violations.join('; ')}`,
    );
  });

  it('verifies built route chunks omit api-*.js and unrelated domain API chunks', () => {
    const assetsDir = path.join(repoRoot, 'dist', 'client', 'assets');
    if (!fs.existsSync(assetsDir)) {
      return;
    }
    const assetFiles = fs
      .readdirSync(assetsDir)
      .filter((name) => name.endsWith('.js'));

    const aggregateApiChunks = assetFiles.filter((name) =>
      name.startsWith('api-'),
    );
    assert.deepEqual(
      aggregateApiChunks,
      [],
      `Expected no aggregate api-*.js chunk, found: ${aggregateApiChunks.join(', ')}`,
    );

    const forbiddenApiPrefixes = [
      'api-',
      'draftsApi-',
      'scheduledPostsApi-',
      'webPushApi-',
    ];
    for (const routePrefix of [
      'PostDetailView-',
      'ProfileView-',
      'NotificationsView-',
      'MessagesView-',
    ]) {
      const routeChunk = assetFiles.find((name) =>
        name.startsWith(routePrefix),
      );
      assert.ok(routeChunk, `Expected built ${routePrefix}*.js chunk`);
      const violations = findForbiddenProfileViewStaticDeps(
        assetsDir,
        routeChunk,
        forbiddenApiPrefixes,
      );
      assert.deepEqual(
        violations,
        [],
        `${routePrefix} static dependency graph must not pull aggregate or unrelated domain APIs, found: ${JSON.stringify(violations)}`,
      );
    }
  });
});

describe('NotificationsView & MessagesView lazy dialog boundaries and icon split guards', () => {
  const notificationsViewSource = fs.readFileSync(
    path.join(repoRoot, 'client/src/components/NotificationsView.tsx'),
    'utf8',
  );
  const messagesViewSource = fs.readFileSync(
    path.join(repoRoot, 'client/src/components/MessagesView.tsx'),
    'utf8',
  );

  it('lazy-loads ConfirmDialog and NotificationPreferencesDialog in NotificationsView with LazyDialogBoundary and conditional mounting', () => {
    assert.doesNotMatch(
      notificationsViewSource,
      /^import\s+\{[^}]*\bConfirmDialog\b[^}]*\}\s+from\s+['"]@\/components\/ConfirmDialog['"]/m,
      'NotificationsView.tsx must not statically import ConfirmDialog',
    );
    assert.doesNotMatch(
      notificationsViewSource,
      /^import\s+\{[^}]*\bNotificationPreferencesDialog\b[^}]*\}\s+from\s+['"]@\/components\/NotificationPreferencesDialog['"]/m,
      'NotificationsView.tsx must not statically import NotificationPreferencesDialog',
    );
    assert.match(
      notificationsViewSource,
      /import\(['"]@\/components\/ConfirmDialog['"]\)/,
    );
    assert.match(
      notificationsViewSource,
      /import\(['"]@\/components\/NotificationPreferencesDialog['"]\)/,
    );
    assert.match(
      notificationsViewSource,
      /\{clearFilteredDialogOpen\s*&&\s*\([\s\S]*?<LazyDialogBoundary[\s\S]*?if\s*\(clearingFiltered\)\s*return;[\s\S]*?<LazyConfirmDialog/,
    );
    assert.match(
      notificationsViewSource,
      /\{settingsOpen\s*&&\s*\([\s\S]*?<LazyDialogBoundary[\s\S]*?onClose=\{\(\) => setSettingsOpen\(false\)\}[\s\S]*?<LazyNotificationPreferencesDialog/,
    );
  });

  it('lazy-loads ConfirmDialog and NewDmDialog in MessagesView with LazyDialogBoundary and conditional mounting', () => {
    assert.doesNotMatch(
      messagesViewSource,
      /^import\s+\{[^}]*\bConfirmDialog\b[^}]*\}\s+from\s+['"]@\/components\/ConfirmDialog['"]/m,
      'MessagesView.tsx must not statically import ConfirmDialog',
    );
    assert.doesNotMatch(
      messagesViewSource,
      /^import\s+\{[^}]*\bNewDmDialog\b[^}]*\}\s+from\s+['"]@\/components\/NewDmDialog['"]/m,
      'MessagesView.tsx must not statically import NewDmDialog',
    );
    assert.match(
      messagesViewSource,
      /import\(['"]@\/components\/ConfirmDialog['"]\)/,
    );
    assert.match(
      messagesViewSource,
      /import\(['"]@\/components\/NewDmDialog['"]\)/,
    );
    const dialogBoundaryCount = (
      messagesViewSource.match(/<LazyDialogBoundary\b/g) ?? []
    ).length;
    assert.ok(
      dialogBoundaryCount >= 6,
      `Expected at least 6 LazyDialogBoundary wrappers in MessagesView (NewDm + 4 Confirm + Report), got ${dialogBoundaryCount}`,
    );
    assert.match(
      messagesViewSource,
      /\{newDmOpen\s*&&\s*\([\s\S]*?<LazyDialogBoundary[\s\S]*?<LazyNewDmDialog/,
    );
    assert.match(
      messagesViewSource,
      /\{confirmDeclineOpen\s*&&\s*\([\s\S]*?<LazyDialogBoundary[\s\S]*?canChangeConfirmDialogOpen[\s\S]*?<LazyConfirmDialog/,
    );
    assert.match(
      messagesViewSource,
      /\{confirmBlockOpen\s*&&\s*\([\s\S]*?<LazyDialogBoundary[\s\S]*?canChangeConfirmDialogOpen[\s\S]*?<LazyConfirmDialog/,
    );
    assert.match(
      messagesViewSource,
      /\{Boolean\(deleteTargetMsg\)\s*&&\s*\([\s\S]*?<LazyDialogBoundary[\s\S]*?<LazyConfirmDialog/,
    );
    assert.match(
      messagesViewSource,
      /\{Boolean\(leaveTargetPeer\)\s*&&\s*\([\s\S]*?<LazyDialogBoundary[\s\S]*?canChangeConfirmDialogOpen[\s\S]*?<LazyConfirmDialog/,
    );
  });

  it('verifies built NotificationsView, MessagesView, and CommunityPage static dependency graphs exclude forbidden dialogs, Radix, and deferred icons', () => {
    const assetsDir = path.join(repoRoot, 'dist', 'client', 'assets');
    if (!fs.existsSync(assetsDir)) {
      return;
    }
    const assetFiles = fs
      .readdirSync(assetsDir)
      .filter((name) => name.endsWith('.js'));

    assert.deepEqual(
      assetFiles.filter((name) => name.startsWith('vendor-icons-')),
      [],
      'Global vendor-icons-*.js chunk must not be emitted',
    );
    assert.ok(
      assetFiles.some((name) => name.startsWith('icons-core-')),
      'Expected icons-core-*.js chunk',
    );
    assert.ok(
      assetFiles.some((name) => name.startsWith('icons-deferred-')),
      'Expected icons-deferred-*.js chunk',
    );

    const communityChunk = assetFiles.find((name) =>
      name.startsWith('CommunityPage-'),
    );
    assert.ok(communityChunk, 'Expected built CommunityPage-*.js chunk');
    assert.deepEqual(
      findForbiddenProfileViewStaticDeps(assetsDir, communityChunk, [
        'vendor-icons-',
        'icons-deferred-',
        'vendor-radix-',
      ]),
      [],
      'CommunityPage static graph must not import vendor-icons, icons-deferred, or vendor-radix',
    );

    const notificationsChunk = assetFiles.find((name) =>
      name.startsWith('NotificationsView-'),
    );
    assert.ok(
      notificationsChunk,
      'Expected built NotificationsView-*.js chunk',
    );
    assert.deepEqual(
      findForbiddenProfileViewStaticDeps(assetsDir, notificationsChunk, [
        'vendor-radix-',
        'dialog-',
        'ConfirmDialog-',
        'NotificationPreferencesDialog-',
        'webPush-',
        'webPushApi-',
      ]),
      [],
      'NotificationsView static graph must not import Radix, Dialog, ConfirmDialog, NotificationPreferencesDialog, or webPush',
    );

    const messagesChunk = assetFiles.find((name) =>
      name.startsWith('MessagesView-'),
    );
    assert.ok(messagesChunk, 'Expected built MessagesView-*.js chunk');
    assert.deepEqual(
      findForbiddenProfileViewStaticDeps(assetsDir, messagesChunk, [
        'vendor-radix-',
        'dialog-',
        'ConfirmDialog-',
        'NewDmDialog-',
        'ReportDialog-',
        'SafetyActionMenu-',
      ]),
      [],
      'MessagesView static graph must not import Radix, Dialog, ConfirmDialog, NewDmDialog, ReportDialog, or SafetyActionMenu',
    );
  });
});
