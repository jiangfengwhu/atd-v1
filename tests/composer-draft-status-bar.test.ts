import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  ComposerDraftStatusBar,
  type ComposerDraftStatusBarProps,
} from '@/components/ComposerDraftsPanel';

function makeProps(
  overrides: Partial<ComposerDraftStatusBarProps> = {},
): ComposerDraftStatusBarProps {
  return {
    editingScheduledId: null,
    hasStashedDraftContext: false,
    submitting: false,
    onDisableSchedule: () => {},
    showStatusBar: true,
    restoredDraft: false,
    isThreadMode: false,
    threadPostCount: 1,
    showTopicInsertHint: false,
    normalizedInitialTag: '前端',
    draftSaveFailed: false,
    hasDraftChanges: true,
    scheduleSuccessNotice: null,
    draftActionNotice: null,
    isMultiDraftMode: true,
    effectiveCloudSyncStatus: 'synced',
    cloudSyncError: null,
    savedDraftsCount: 3,
    backgroundConflictCount: 0,
    draftsPanelOpen: false,
    userId: 'user-1',
    scheduledCounts: { pending: 0, failed: 0 },
    scheduledTotalCount: 0,
    onRetryLocalSave: () => {},
    onRetryCloudSync: () => {},
    onPrefetchScheduledApi: () => {},
    onOpenScheduledQueue: () => {},
    onInsertInitialTag: () => {},
    onSaveAsNewDraft: () => {},
    onToggleDraftsPanel: () => {},
    onClearDraft: () => {},
    ...overrides,
  };
}

describe('ComposerDraftStatusBar local storage failure alert and sync suppression', () => {
  it('prioritizes local save failure alert over restoredDraft, adds role="alert", includes recovery actions, and suppresses synced badge', () => {
    const html = renderToStaticMarkup(
      React.createElement(
        ComposerDraftStatusBar,
        makeProps({
          restoredDraft: true,
          draftSaveFailed: true,
          hasDraftChanges: true,
          effectiveCloudSyncStatus: 'synced',
          savedDraftsCount: 2,
        }),
      ),
    );

    assert.ok(html.includes('data-testid="composer-draft-save-failed-notice"'));
    assert.ok(html.includes('role="alert"'));
    assert.ok(html.includes('本地存储受限，草稿未自动保存'));
    assert.ok(html.includes('data-testid="composer-draft-save-retry-btn"'));
    assert.ok(html.includes('重试保存'));
    assert.ok(html.includes('data-testid="composer-draft-manage-old-btn"'));
    assert.ok(html.includes('清理旧草稿'));
    assert.ok(!html.includes('已恢复未发布草稿'));
    assert.ok(!html.includes('data-testid="composer-draft-sync-status"'));
    assert.ok(!html.includes('已同步云端'));
  });

  it('prioritizes local save failure alert over showTopicInsertHint and suppresses synced badge', () => {
    const html = renderToStaticMarkup(
      React.createElement(
        ComposerDraftStatusBar,
        makeProps({
          showTopicInsertHint: true,
          normalizedInitialTag: 'TypeScript',
          draftSaveFailed: true,
          hasDraftChanges: true,
          effectiveCloudSyncStatus: 'synced',
          savedDraftsCount: 1,
        }),
      ),
    );

    assert.ok(html.includes('data-testid="composer-draft-save-failed-notice"'));
    assert.ok(html.includes('role="alert"'));
    assert.ok(html.includes('重试保存'));
    assert.ok(html.includes('清理旧草稿'));
    assert.ok(!html.includes('当前专题 #TypeScript'));
    assert.ok(!html.includes('data-testid="composer-draft-sync-status"'));
    assert.ok(!html.includes('已同步云端'));
  });

  it('omits 清理旧草稿 button when savedDraftsCount is 0 or not in multi-draft mode', () => {
    const emptySavedHtml = renderToStaticMarkup(
      React.createElement(
        ComposerDraftStatusBar,
        makeProps({
          draftSaveFailed: true,
          hasDraftChanges: true,
          isMultiDraftMode: true,
          savedDraftsCount: 0,
        }),
      ),
    );
    assert.ok(
      emptySavedHtml.includes('data-testid="composer-draft-save-retry-btn"'),
    );
    assert.ok(
      !emptySavedHtml.includes('data-testid="composer-draft-manage-old-btn"'),
    );

    const singleDraftHtml = renderToStaticMarkup(
      React.createElement(
        ComposerDraftStatusBar,
        makeProps({
          draftSaveFailed: true,
          hasDraftChanges: true,
          isMultiDraftMode: false,
          savedDraftsCount: 2,
        }),
      ),
    );
    assert.ok(
      singleDraftHtml.includes('data-testid="composer-draft-save-retry-btn"'),
    );
    assert.ok(
      !singleDraftHtml.includes('data-testid="composer-draft-manage-old-btn"'),
    );
  });

  it('restores normal restoredDraft notice and cloud synced badge when draftSaveFailed is false', () => {
    const html = renderToStaticMarkup(
      React.createElement(
        ComposerDraftStatusBar,
        makeProps({
          restoredDraft: true,
          draftSaveFailed: false,
          hasDraftChanges: true,
          effectiveCloudSyncStatus: 'synced',
          savedDraftsCount: 2,
        }),
      ),
    );

    assert.ok(
      !html.includes('data-testid="composer-draft-save-failed-notice"'),
    );
    assert.ok(html.includes('已恢复未发布草稿'));
    assert.ok(html.includes('data-testid="composer-draft-sync-status"'));
    assert.ok(html.includes('已同步云端'));
  });
});
