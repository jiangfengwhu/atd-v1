import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { FeedSearchBox } from '@/components/FeedSearchBox';
import { KeyboardShortcutsDialog } from '@/components/KeyboardShortcutsDialog';
import { createSavedSearchesStore } from '@/lib/savedSearchesStore';
import { createSearchDraftStore } from '@/lib/searchDraftStore';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

describe('FeedSearchBox modal 模式与全局搜索浮层契约', () => {
  it('variant="modal" 渲染浮层搜索输入框、内联建议区与筛选按钮，且使用独立 modal testId', () => {
    const draftStore = createSearchDraftStore('Cloudflare');
    const savedSearchesStore = createSavedSearchesStore();

    const html = renderToStaticMarkup(
      React.createElement(FeedSearchBox, {
        variant: 'modal',
        draftStore,
        activeQuery: '',
        authorFilter: '',
        sinceFilter: '',
        untilFilter: '',
        langFilter: '',
        isAuthenticated: true,
        savedSearchesStore,
        recentSearches: [],
        onSearchSubmit: () => {},
        onClearSearch: () => {},
        onClearActiveQueryOnEmpty: () => {},
        onApplyStructuredFilters: () => {},
      }),
    );

    assert.match(html, /data-testid="global-search-modal-input"/);
    assert.match(html, /data-testid="modal-filter-toggle"/);
    assert.match(html, /value="Cloudflare"/);
    assert.match(html, /aria-expanded="true"/);
    assert.match(html, /aria-label="全局搜索动态、用户、话题与列表"/);
  });

  it('variant="modal" 在草稿为空但存在历史 activeQuery 时不渲染多余清除按钮，避免误清空原页面状态', () => {
    const draftStore = createSearchDraftStore('');
    const html = renderToStaticMarkup(
      React.createElement(FeedSearchBox, {
        variant: 'modal',
        draftStore,
        activeQuery: 'previous-query',
        authorFilter: '',
        sinceFilter: '',
        untilFilter: '',
        langFilter: '',
        isAuthenticated: false,
        onSearchSubmit: () => {},
        onClearSearch: () => {},
        onClearActiveQueryOnEmpty: () => {},
        onApplyStructuredFilters: () => {},
      }),
    );

    assert.doesNotMatch(html, /aria-label="清除搜索"/);
  });

  it('FeedSearchBox modal 模式允许 Esc 冒泡关闭外层浮层而非被建议列表拦截', () => {
    const source = fs.readFileSync(
      path.join(repoRoot, 'client/src/components/FeedSearchBox.tsx'),
      'utf8',
    );
    assert.match(source, /if \(suggestionsOpen && !isModal\)/);
    assert.match(source, /if \(!suggestionsOpen \|\| isModal\) return;/);
    assert.match(source, /static z-auto mt-0 max-h-\[48dvh\] shadow-none/);
  });
});

describe('全端导航常驻搜索入口、懒加载浮层与 / 快捷键重构', () => {
  it('CommunityPage 在桌面/平板左侧导航与移动端顶部栏提供常驻搜索入口，且保持移动端底部 5 项核心导航不变', () => {
    const source = fs.readFileSync(
      path.join(repoRoot, 'client/src/pages/CommunityPage.tsx'),
      'utf8',
    );

    // 桌面/平板左侧栏与移动端顶部栏常驻入口
    assert.match(source, /data-testid="desktop-nav-search-trigger"/);
    assert.match(source, /data-testid="mobile-top-search-trigger"/);
    assert.match(source, /aria-keyshortcuts="\/"/);

    // 移动端底部导航仍仅渲染 primaryNavItems（5 项核心导航）
    const primaryNavKeysMatch = source.match(
      /Extract<\s*ActiveNav,\s*'feed' \| 'bookmarks' \| 'notifications' \| 'messages' \| 'profile'\s*>/,
    );
    assert.ok(
      primaryNavKeysMatch,
      'primaryNavItems 应保持 feed/bookmarks/notifications/messages/profile 五项核心结构',
    );
  });

  it('onFocusSearch 不再调用 handleGoFeed() 强跳首页，找不到可见搜索框时改为打开全局搜索浮层', () => {
    const source = fs.readFileSync(
      path.join(repoRoot, 'client/src/pages/CommunityPage.tsx'),
      'utf8',
    );

    assert.doesNotMatch(source, /pendingFocusSearchRef/);
    assert.match(
      source,
      /onFocusSearch:\s*\(\)\s*=>\s*\{\s*if\s*\(!focusVisibleSearchInput\(\)\)\s*\{\s*openGlobalSearchModal\(\);\s*\}\s*\}/,
    );
  });

  it('GlobalSearchModal 通过 CommunityDialogsHost 懒加载挂载，并具备自动聚焦与关闭后恢复触发元素焦点', () => {
    const hostSource = fs.readFileSync(
      path.join(repoRoot, 'client/src/components/CommunityDialogsHost.tsx'),
      'utf8',
    );
    const modalSource = fs.readFileSync(
      path.join(repoRoot, 'client/src/components/GlobalSearchModal.tsx'),
      'utf8',
    );

    assert.match(
      hostSource,
      /const GlobalSearchModal = React\.lazy\(\(\) =>\s*import\('@\/components\/GlobalSearchModal'\)/,
    );
    assert.match(hostSource, /\{globalSearchOpen && \(/);
    assert.match(modalSource, /data-testid="global-search-modal"/);
    assert.match(modalSource, /onOpenAutoFocus=/);
    assert.match(modalSource, /onCloseAutoFocus=/);
    assert.match(
      modalSource,
      /restoreFocusTarget\.focus\(\{ preventScroll: true \}\)/,
    );
  });

  it('useGlobalKeyboardShortcuts 保持输入态与弹层态下不拦截 / 快捷键', () => {
    const hookSource = fs.readFileSync(
      path.join(repoRoot, 'client/src/hooks/useGlobalKeyboardShortcuts.ts'),
      'utf8',
    );

    assert.match(hookSource, /isEditableElement\(e\.target\)/);
    assert.match(hookSource, /isEditableElement\(document\.activeElement\)/);
    assert.match(hookSource, /if \(hasOpenOverlay\(\)\) \{\s*return;\s*\}/);
    assert.match(
      hookSource,
      /if \(e\.key === '\/'\) \{\s*e\.preventDefault\(\);\s*current\.onFocusSearch\(\);\s*return;\s*\}/,
    );
  });

  it('KeyboardShortcutsDialog 的 / 快捷键文案准确反映聚焦搜索框或打开全局搜索浮层', () => {
    const source = fs.readFileSync(
      path.join(repoRoot, 'client/src/components/KeyboardShortcutsDialog.tsx'),
      'utf8',
    );
    assert.match(source, /聚焦搜索框或打开全局搜索浮层/);
    assert.equal(typeof KeyboardShortcutsDialog, 'function');
  });
});
