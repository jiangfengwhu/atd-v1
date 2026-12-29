import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { LoadMoreFooter } from '../client/src/components/LoadMoreFooter';
import {
  resolveNotificationsListViewMode,
  shouldAutoLoadMoreNotifications,
} from '../client/src/components/NotificationsView';

describe('NotificationsView unread empty-state gating and auto-load-more', () => {
  it('only resolves empty mode when notificationCount === 0 && !hasMore && !loadingMore', () => {
    assert.equal(
      resolveNotificationsListViewMode({
        loading: true,
        error: 'err',
        notificationCount: 0,
        hasMore: false,
        loadingMore: false,
      }),
      'loading',
    );
    assert.equal(
      resolveNotificationsListViewMode({
        loading: false,
        error: '加载失败',
        notificationCount: 0,
        hasMore: true,
        loadingMore: false,
      }),
      'error',
    );
    assert.equal(
      resolveNotificationsListViewMode({
        loading: false,
        error: null,
        notificationCount: 0,
        hasMore: true,
        loadingMore: true,
      }),
      'loading-more-empty',
    );
    assert.equal(
      resolveNotificationsListViewMode({
        loading: false,
        error: null,
        notificationCount: 0,
        hasMore: false,
        loadingMore: true,
      }),
      'loading-more-empty',
    );
    // When empty with hasMore=true and not loading (e.g. loadMoreError retry state),
    // stay in list mode so LoadMoreFooter remains mounted
    assert.equal(
      resolveNotificationsListViewMode({
        loading: false,
        error: null,
        notificationCount: 0,
        hasMore: true,
        loadingMore: false,
      }),
      'list',
    );
    // Converge to real empty state only when hasMore=false and loadingMore=false
    assert.equal(
      resolveNotificationsListViewMode({
        loading: false,
        error: null,
        notificationCount: 0,
        hasMore: false,
        loadingMore: false,
      }),
      'empty',
    );
    assert.equal(
      resolveNotificationsListViewMode({
        loading: false,
        error: null,
        notificationCount: 3,
        hasMore: false,
        loadingMore: false,
      }),
      'list',
    );
  });

  it('guards notification auto-load-more on unreadOnly empty page against re-entrancy, context changes, and hasMore=false', () => {
    assert.equal(
      shouldAutoLoadMoreNotifications({
        filter: 'all',
        unreadOnly: true,
        notificationCount: 0,
        hasMore: true,
        loading: false,
        loadingMore: false,
        expectedFilter: 'all',
        expectedUnreadOnly: true,
      }),
      true,
    );
    assert.equal(
      shouldAutoLoadMoreNotifications({
        filter: 'like',
        unreadOnly: true,
        notificationCount: 0,
        hasMore: true,
        loading: false,
        loadingMore: false,
        expectedFilter: 'like',
        expectedUnreadOnly: true,
      }),
      true,
    );
    // Filtered tab does not use unreadOnly auto-load
    assert.equal(
      shouldAutoLoadMoreNotifications({
        filter: 'filtered',
        unreadOnly: true,
        notificationCount: 0,
        hasMore: true,
        loading: false,
        loadingMore: false,
      }),
      false,
    );
    // Context mismatch: filter tab changed while request was in flight
    assert.equal(
      shouldAutoLoadMoreNotifications({
        filter: 'comment',
        unreadOnly: true,
        notificationCount: 0,
        hasMore: true,
        loading: false,
        loadingMore: false,
        expectedFilter: 'like',
        expectedUnreadOnly: true,
      }),
      false,
    );
    // Context mismatch: unreadOnly toggled off while request was in flight
    assert.equal(
      shouldAutoLoadMoreNotifications({
        filter: 'all',
        unreadOnly: false,
        notificationCount: 0,
        hasMore: true,
        loading: false,
        loadingMore: false,
        expectedFilter: 'all',
        expectedUnreadOnly: true,
      }),
      false,
    );
    // Re-entrancy guard while initial loading or loadingMore is active
    assert.equal(
      shouldAutoLoadMoreNotifications({
        filter: 'all',
        unreadOnly: true,
        notificationCount: 0,
        hasMore: true,
        loading: true,
        loadingMore: false,
      }),
      false,
    );
    assert.equal(
      shouldAutoLoadMoreNotifications({
        filter: 'all',
        unreadOnly: true,
        notificationCount: 0,
        hasMore: true,
        loading: false,
        loadingMore: true,
      }),
      false,
    );
    // Terminates when hasMore is false or items still remain
    assert.equal(
      shouldAutoLoadMoreNotifications({
        filter: 'all',
        unreadOnly: true,
        notificationCount: 0,
        hasMore: false,
        loading: false,
        loadingMore: false,
      }),
      false,
    );
    assert.equal(
      shouldAutoLoadMoreNotifications({
        filter: 'all',
        unreadOnly: true,
        notificationCount: 1,
        hasMore: true,
        loading: false,
        loadingMore: false,
      }),
      false,
    );
  });

  it('renders LoadMoreFooter retry banner and manual load-more button when empty with showWhenEmpty=true', () => {
    // Default behavior (showWhenEmpty omitted) still returns empty when loadedCount === 0
    const defaultEmptyHtml = renderToStaticMarkup(
      React.createElement(LoadMoreFooter, {
        loadedCount: 0,
        total: 10,
        hasMore: true,
        loadingMore: false,
        error: null,
        onLoadMore: () => {},
      }),
    );
    assert.equal(defaultEmptyHtml, '');

    // With showWhenEmpty=true and error: renders danger banner with retry button
    const retryHtml = renderToStaticMarkup(
      React.createElement(LoadMoreFooter, {
        loadedCount: 0,
        total: 10,
        hasMore: true,
        loadingMore: false,
        error: '补拉下一页失败，请重试',
        showWhenEmpty: true,
        onLoadMore: () => {},
      }),
    );
    assert.match(retryHtml, /补拉下一页失败，请重试/);
    assert.match(retryHtml, /重新加载/);

    // With showWhenEmpty=true and hasMore=true: renders manual load-more button
    const loadMoreHtml = renderToStaticMarkup(
      React.createElement(LoadMoreFooter, {
        loadedCount: 0,
        total: 10,
        hasMore: true,
        loadingMore: false,
        error: null,
        showWhenEmpty: true,
        onLoadMore: () => {},
      }),
    );
    assert.match(loadMoreHtml, /加载更多/);
    assert.match(loadMoreHtml, /还有更多内容可加载/);

    // With showWhenEmpty=true but neither hasMore nor error: renders nothing
    const doneHtml = renderToStaticMarkup(
      React.createElement(LoadMoreFooter, {
        loadedCount: 0,
        total: 0,
        hasMore: false,
        loadingMore: false,
        error: null,
        showWhenEmpty: true,
        onLoadMore: () => {},
      }),
    );
    assert.equal(doneHtml, '');
  });

  it('wires auto-load-more and context guards into NotificationsView and MessagesView', () => {
    const notificationsSource = readFileSync(
      resolve(process.cwd(), 'client/src/components/NotificationsView.tsx'),
      'utf8',
    );
    assert.match(
      notificationsSource,
      /resolveNotificationsListViewMode\(\{/,
      'NotificationsView should derive empty state from resolveNotificationsListViewMode',
    );
    assert.match(
      notificationsSource,
      /maybeAutoLoadMoreNotifications\(/,
      'NotificationsView should invoke maybeAutoLoadMoreNotifications when unread page empties',
    );
    assert.match(
      notificationsSource,
      /showWhenEmpty=\{hasMore \|\| Boolean\(loadMoreError\)\}/,
      'NotificationsView should preserve LoadMoreFooter when empty with hasMore or loadMoreError',
    );

    const messagesSource = readFileSync(
      resolve(process.cwd(), 'client/src/components/MessagesView.tsx'),
      'utf8',
    );
    assert.match(
      messagesSource,
      /shouldAutoLoadMoreConversations\(\{/,
      'MessagesView should guard DM auto-load-more via shouldAutoLoadMoreConversations',
    );
    assert.match(
      messagesSource,
      /maybeAutoLoadMoreConversations\(startContext\)/,
      'MessagesView should validate context before auto-loading next unread conversations page',
    );
  });
});
