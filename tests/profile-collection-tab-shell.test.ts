import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  type CopyShareLinkTimerRef,
  clearCopiedResetTimer,
  DEFAULT_COPY_FEEDBACK_MS,
  executeCopyShareLink,
  ProfileCollectionCardShell,
  ProfileCollectionTabShell,
} from '@/components/ProfileCollectionTabShell';

function createFakeTimers() {
  let nextId = 1;
  const scheduled = new Map<number, { fn: () => void; delay: number }>();
  const cleared: number[] = [];

  return {
    scheduled,
    cleared,
    setTimeoutFn: (fn: () => void, delay: number) => {
      const id = nextId++;
      scheduled.set(id, { fn, delay });
      return id;
    },
    clearTimeoutFn: (id: number) => {
      cleared.push(id);
      scheduled.delete(id);
    },
    runTimer: (id: number) => {
      const entry = scheduled.get(id);
      if (!entry) return false;
      scheduled.delete(id);
      entry.fn();
      return true;
    },
  };
}

describe('useCopyShareLink timer & unmount lifecycle helpers', () => {
  it('clears the previous timer on consecutive clicks so an earlier timer cannot reset the newer copiedId', async () => {
    const timers = createFakeTimers();
    const resetTimerRef: CopyShareLinkTimerRef = { current: null };
    const mountedRef = { current: true };
    let copiedId: string | null = null;
    const setCopiedId: React.Dispatch<React.SetStateAction<string | null>> = (
      updater,
    ) => {
      copiedId = typeof updater === 'function' ? updater(copiedId) : updater;
    };
    const toasts: Array<{ message: string; variant?: unknown }> = [];
    const copiedUrls: string[] = [];

    const ok1 = await executeCopyShareLink({
      id: 'item-1',
      url: 'https://example.com/lists/item-1',
      successMessage: '已复制列表分享链接',
      resetTimerRef,
      mountedRef,
      setCopiedId,
      onToast: (message, variant) => toasts.push({ message, variant }),
      copyText: async (text) => {
        copiedUrls.push(text);
        return true;
      },
      setTimeoutFn: timers.setTimeoutFn,
      clearTimeoutFn: timers.clearTimeoutFn,
    });

    assert.equal(ok1, true);
    assert.equal(copiedId, 'item-1');
    assert.equal(resetTimerRef.current, 1);
    assert.equal(timers.scheduled.get(1)?.delay, DEFAULT_COPY_FEEDBACK_MS);

    const ok2 = await executeCopyShareLink({
      id: 'item-2',
      url: 'https://example.com/lists/item-2',
      successMessage: '已复制列表分享链接',
      resetTimerRef,
      mountedRef,
      setCopiedId,
      onToast: (message, variant) => toasts.push({ message, variant }),
      copyText: async (text) => {
        copiedUrls.push(text);
        return true;
      },
      setTimeoutFn: timers.setTimeoutFn,
      clearTimeoutFn: timers.clearTimeoutFn,
    });

    assert.equal(ok2, true);
    assert.equal(copiedId, 'item-2');
    assert.deepEqual(timers.cleared, [1]);
    assert.equal(resetTimerRef.current, 2);
    assert.equal(timers.scheduled.has(1), false);
    assert.deepEqual(copiedUrls, [
      'https://example.com/lists/item-1',
      'https://example.com/lists/item-2',
    ]);
    assert.deepEqual(toasts, [
      { message: '已复制列表分享链接', variant: 'success' },
      { message: '已复制列表分享链接', variant: 'success' },
    ]);

    assert.equal(timers.runTimer(2), true);
    assert.equal(copiedId, null);
    assert.equal(resetTimerRef.current, null);
  });

  it('cancels pending reset timer on unmount and prevents post-unmount state updates', async () => {
    const timers = createFakeTimers();
    const resetTimerRef: CopyShareLinkTimerRef = { current: null };
    const mountedRef = { current: true };
    let setStateCalls = 0;
    let copiedId: string | null = null;
    const setCopiedId: React.Dispatch<React.SetStateAction<string | null>> = (
      updater,
    ) => {
      setStateCalls += 1;
      copiedId = typeof updater === 'function' ? updater(copiedId) : updater;
    };

    await executeCopyShareLink({
      id: 'pack-1',
      url: 'https://example.com/starter-packs/pack-1',
      successMessage: '已复制关注包分享链接',
      resetTimerRef,
      mountedRef,
      setCopiedId,
      copyText: async () => true,
      setTimeoutFn: timers.setTimeoutFn,
      clearTimeoutFn: timers.clearTimeoutFn,
    });

    assert.equal(copiedId, 'pack-1');
    assert.equal(setStateCalls, 1);
    assert.equal(resetTimerRef.current, 1);

    // Simulate component unmount cleanup
    mountedRef.current = false;
    clearCopiedResetTimer(resetTimerRef, timers.clearTimeoutFn);

    assert.deepEqual(timers.cleared, [1]);
    assert.equal(resetTimerRef.current, null);
    assert.equal(timers.scheduled.size, 0);
    assert.equal(setStateCalls, 1);
  });

  it('ignores async clipboard completion after unmount without scheduling a timer', async () => {
    const timers = createFakeTimers();
    const resetTimerRef: CopyShareLinkTimerRef = { current: null };
    const mountedRef = { current: true };
    let resolveCopy!: (value: boolean) => void;
    const copyPromise = new Promise<boolean>((resolve) => {
      resolveCopy = resolve;
    });
    let stateUpdated = false;
    let toastCalled = false;

    const pending = executeCopyShareLink({
      id: 'pack-2',
      url: 'https://example.com/starter-packs/pack-2',
      successMessage: '已复制关注包分享链接',
      resetTimerRef,
      mountedRef,
      setCopiedId: () => {
        stateUpdated = true;
      },
      onToast: () => {
        toastCalled = true;
      },
      copyText: () => copyPromise,
      setTimeoutFn: timers.setTimeoutFn,
      clearTimeoutFn: timers.clearTimeoutFn,
    });

    mountedRef.current = false;
    resolveCopy(true);
    await pending;

    assert.equal(stateUpdated, false);
    assert.equal(toastCalled, false);
    assert.equal(resetTimerRef.current, null);
    assert.equal(timers.scheduled.size, 0);
  });

  it('shows error toast and does not set copiedId or timer when clipboard copy fails', async () => {
    const timers = createFakeTimers();
    const resetTimerRef: CopyShareLinkTimerRef = { current: null };
    const mountedRef = { current: true };
    let copiedId: string | null = null;
    const toasts: Array<{ message: string; variant?: unknown }> = [];

    const ok = await executeCopyShareLink({
      id: 'pack-3',
      url: 'https://example.com/starter-packs/pack-3',
      successMessage: '已复制关注包分享链接',
      resetTimerRef,
      mountedRef,
      setCopiedId: (next) => {
        copiedId = typeof next === 'function' ? next(copiedId) : next;
      },
      onToast: (message, variant) => toasts.push({ message, variant }),
      copyText: async () => false,
      setTimeoutFn: timers.setTimeoutFn,
      clearTimeoutFn: timers.clearTimeoutFn,
    });

    assert.equal(ok, false);
    assert.equal(copiedId, null);
    assert.equal(resetTimerRef.current, null);
    assert.equal(timers.scheduled.size, 0);
    assert.deepEqual(toasts, [
      {
        message: '复制链接失败，请进入详情页复制地址栏',
        variant: 'error',
      },
    ]);
  });
});

describe('ProfileCollectionTabShell & ProfileCollectionCardShell rendering', () => {
  it('renders overview bar, empty state testId, and afterContent slot', () => {
    const html = renderToStaticMarkup(
      React.createElement(
        ProfileCollectionTabShell,
        {
          panelTestId: 'profile-lists-panel',
          showOverviewBar: true,
          overviewTitle: '我的公开列表',
          overviewSubtitle: '已公开 0 个列表',
          overviewAction: React.createElement(
            'button',
            { type: 'button', 'data-testid': 'profile-manage-lists-btn' },
            '管理列表',
          ),
          loading: false,
          error: null,
          onRetry: () => {},
          isEmpty: true,
          emptyTestId: 'profile-lists-empty',
          emptyIcon: React.createElement('span', null, 'icon'),
          emptyTitle: '还没有公开的策展列表',
          emptyDescription: '将自己整理的创作者列表设为「公开」',
          afterContent: React.createElement('div', {
            'data-testid': 'after-slot',
          }),
        },
        null,
      ),
    );

    assert.ok(html.includes('data-testid="profile-lists-panel"'));
    assert.ok(html.includes('我的公开列表'));
    assert.ok(html.includes('data-testid="profile-manage-lists-btn"'));
    assert.ok(html.includes('data-testid="profile-lists-empty"'));
    assert.ok(html.includes('还没有公开的策展列表'));
    assert.ok(html.includes('data-testid="after-slot"'));
  });

  it('renders error banner with retry button when error is present', () => {
    const html = renderToStaticMarkup(
      React.createElement(
        ProfileCollectionTabShell,
        {
          panelTestId: 'profile-starter-packs-panel',
          showOverviewBar: false,
          overviewTitle: '我的公开关注包',
          overviewSubtitle: '',
          loading: false,
          error: '加载关注包列表失败，请重试',
          onRetry: () => {},
          isEmpty: false,
          emptyTestId: 'profile-starter-packs-empty',
          emptyIcon: null,
          emptyTitle: '',
          emptyDescription: '',
        },
        null,
      ),
    );

    assert.ok(html.includes('加载关注包列表失败，请重试'));
    assert.ok(html.includes('重新加载'));
  });

  it('renders ProfileCollectionCardShell with links, body slot, copied label, and extra actions', () => {
    const html = renderToStaticMarkup(
      React.createElement(ProfileCollectionCardShell, {
        testId: 'starter-pack-card-p1',
        href: '/starter-packs/p1',
        onOpen: () => {},
        meta: React.createElement('span', null, '关注包'),
        title: '全栈精选关注包',
        description: '精选创作者清单',
        body: React.createElement(
          'div',
          { 'data-testid': 'member-preview-slot' },
          'Alice、Bob',
        ),
        isCopied: true,
        onCopyLink: () => {},
        copyButtonTestId: 'profile-starter-pack-copy-p1',
        extraActions: React.createElement(
          'button',
          { type: 'button', 'data-testid': 'profile-starter-pack-edit-p1' },
          '编辑',
        ),
      }),
    );

    assert.ok(html.includes('data-testid="starter-pack-card-p1"'));
    assert.ok(html.includes('href="/starter-packs/p1"'));
    assert.ok(html.includes('全栈精选关注包'));
    assert.ok(html.includes('精选创作者清单'));
    assert.ok(html.includes('查看'));
    assert.ok(html.includes('data-testid="member-preview-slot"'));
    assert.ok(html.includes('data-testid="profile-starter-pack-copy-p1"'));
    assert.ok(html.includes('已复制链接'));
    assert.ok(html.includes('data-testid="profile-starter-pack-edit-p1"'));
  });
});
