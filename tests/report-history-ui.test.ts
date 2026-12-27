import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NotificationsView } from '@/components/NotificationsView';
import { SafetyListsPanel } from '@/components/SafetyListsDialog';
import { listMyReports } from '@/lib/safetyApi';

const UNDEFINED_SEMANTIC_TOKENS = [
  'surface-card',
  'surface-hover',
  'line-default',
  'danger-soft',
  'danger-text',
] as const;

describe('Report history & resolution notifications UI components', () => {
  it('renders the reports tab trigger and filter controls in SafetyListsPanel', () => {
    const html = renderToStaticMarkup(
      React.createElement(SafetyListsPanel, {
        active: true,
        initialTab: 'reports',
      }),
    );

    assert.ok(
      html.includes('data-testid="safety-tab-reports"'),
      'Expected safety-tab-reports trigger',
    );
    assert.ok(html.includes('举报记录'), 'Expected 举报记录 tab label');
    assert.ok(
      html.includes('data-testid="safety-reports-panel"'),
      'Expected safety-reports-panel container',
    );
    assert.ok(
      html.includes('data-testid="safety-reports-filter-all"'),
      'Expected all filter button',
    );
    assert.ok(
      html.includes('data-testid="safety-reports-filter-pending"'),
      'Expected pending filter button',
    );
    assert.ok(
      html.includes('data-testid="safety-reports-filter-resolved"'),
      'Expected resolved filter button',
    );
    assert.ok(
      html.includes('data-testid="safety-reports-filter-dismissed"'),
      'Expected dismissed filter button',
    );
    assert.match(
      html,
      /<button[^>]*aria-pressed="true"[^>]*data-testid="safety-reports-filter-all"/,
      'Expected default all filter button to have aria-pressed="true"',
    );
    for (const status of ['pending', 'resolved', 'dismissed']) {
      assert.match(
        html,
        new RegExp(
          `<button[^>]*aria-pressed="false"[^>]*data-testid="safety-reports-filter-${status}"`,
        ),
        `Expected ${status} filter button to have aria-pressed="false"`,
      );
    }
    assert.ok(
      html.includes('bg-surface') && html.includes('hover:bg-surface-muted'),
      'Expected unselected filter buttons to use defined surface tokens',
    );
  });

  it('does not use undefined semantic color tokens in SafetyListsDialog or ComposerPublishSettingsPopover', () => {
    const targetFiles = [
      'client/src/components/SafetyListsDialog.tsx',
      'client/src/components/ComposerPublishSettingsPopover.tsx',
    ];

    for (const relativePath of targetFiles) {
      const source = readFileSync(resolve(process.cwd(), relativePath), 'utf8');
      for (const token of UNDEFINED_SEMANTIC_TOKENS) {
        assert.ok(
          !source.includes(token),
          `Expected ${relativePath} not to reference undefined token "${token}"`,
        );
      }
    }
  });

  it('renders report_resolved filter tab in NotificationsView', () => {
    const html = renderToStaticMarkup(
      React.createElement(NotificationsView, {
        currentUserId: 'user-1',
        onUnreadUpdated: () => {},
        onOpenPost: () => {},
        onOpenUserProfile: () => {},
        onOpenSafetyLists: () => {},
      }),
    );

    assert.ok(html.includes('举报结果'), 'Expected 举报结果 notification tab');
  });

  it('builds expected /api/reports/mine query URL in listMyReports', async () => {
    const originalFetch = globalThis.fetch;
    const requestedUrls: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      requestedUrls.push(String(input));
      return new Response(
        JSON.stringify({
          reports: [],
          total: 0,
          hasMore: false,
          counts: { all: 0, pending: 0, resolved: 0, dismissed: 0 },
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        },
      );
    }) as typeof fetch;

    try {
      await listMyReports({ status: 'resolved', limit: 10, offset: 20 });
      assert.equal(requestedUrls.length, 1);
      assert.equal(
        requestedUrls[0],
        '/api/reports/mine?status=resolved&limit=10&offset=20',
      );
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
