import assert from 'node:assert/strict';
import test from 'node:test';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ComposerPollEditor } from '@/components/ComposerPollEditor';
import { Switch } from '@/components/ui/Switch';
import { getSubmitShortcutLabel, isApplePlatform } from '@/lib/platform';

test('isApplePlatform & getSubmitShortcutLabel detect macOS and iOS platforms', () => {
  assert.equal(isApplePlatform({ platform: 'MacIntel' }), true);
  assert.equal(getSubmitShortcutLabel({ platform: 'MacIntel' }), 'Cmd+Enter');

  assert.equal(isApplePlatform({ platform: 'iPhone' }), true);
  assert.equal(getSubmitShortcutLabel({ platform: 'iPhone' }), 'Cmd+Enter');

  assert.equal(isApplePlatform({ platform: 'iPad' }), true);
  assert.equal(
    isApplePlatform({
      platform: '',
      userAgentData: { platform: 'macOS' },
    }),
    true,
  );
  assert.equal(
    isApplePlatform({
      platform: '',
      userAgent:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
    }),
    true,
  );
});

test('isApplePlatform & getSubmitShortcutLabel fall back to Ctrl+Enter on Windows, Linux, and SSR', () => {
  assert.equal(isApplePlatform({ platform: 'Win32' }), false);
  assert.equal(getSubmitShortcutLabel({ platform: 'Win32' }), 'Ctrl+Enter');

  assert.equal(isApplePlatform({ platform: 'Linux x86_64' }), false);
  assert.equal(
    getSubmitShortcutLabel({ platform: 'Linux x86_64' }),
    'Ctrl+Enter',
  );

  assert.equal(isApplePlatform(null), false);
  assert.equal(getSubmitShortcutLabel(null), 'Ctrl+Enter');

  assert.equal(isApplePlatform({}), false);
  assert.equal(getSubmitShortcutLabel({}), 'Ctrl+Enter');
});

test('isApplePlatform prioritizes navigator.platform over userAgentData.platform for deterministic mocking', () => {
  assert.equal(
    isApplePlatform({
      platform: 'MacIntel',
      userAgentData: { platform: 'Linux' },
    }),
    true,
  );
  assert.equal(
    isApplePlatform({
      platform: 'Win32',
      userAgentData: { platform: 'macOS' },
    }),
    false,
  );
});

test('Switch renders role="switch", aria-checked, aria-label, data-testid, and default md sizing', () => {
  const checkedHtml = renderToStaticMarkup(
    React.createElement(Switch, {
      checked: true,
      'aria-label': '点赞通知',
      'data-testid': 'pref-switch-like',
    }),
  );
  assert.match(checkedHtml, /role="switch"/);
  assert.match(checkedHtml, /aria-checked="true"/);
  assert.match(checkedHtml, /aria-label="点赞通知"/);
  assert.match(checkedHtml, /data-testid="pref-switch-like"/);
  assert.match(checkedHtml, /h-6 w-11/);
  assert.match(checkedHtml, /h-\[18px\] w-\[18px\]/);
  assert.match(checkedHtml, /translate-x-\[22px\]/);
  assert.doesNotMatch(checkedHtml, /aria-busy=/);
  assert.doesNotMatch(checkedHtml, /data-saving=/);

  const uncheckedHtml = renderToStaticMarkup(
    React.createElement(Switch, {
      checked: false,
      size: 'sm',
      'aria-label': '紧凑开关',
    }),
  );
  assert.match(uncheckedHtml, /aria-checked="false"/);
  assert.match(uncheckedHtml, /h-5 w-9/);
  assert.match(uncheckedHtml, /h-3\.5 w-3\.5/);
  assert.match(uncheckedHtml, /translate-x-\[2px\]/);
});

test('Switch exposes saving indicator, aria-busy, data-saving, and disabled state while saving', () => {
  const savingHtml = renderToStaticMarkup(
    React.createElement(Switch, {
      checked: true,
      saving: true,
      'aria-label': '私密账号开关',
      'data-testid': 'private-account-switch',
    }),
  );
  assert.match(savingHtml, /aria-busy="true"/);
  assert.match(savingHtml, /data-saving="true"/);
  assert.match(savingHtml, /disabled=""/);
  assert.match(savingHtml, /<svg[^>]*animate-spin[^>]*aria-hidden="true"/);
});

test('ComposerPollEditor uses shared Switch (size=sm) for multiple-choice and hide-totals toggles', () => {
  const html = renderToStaticMarkup(
    React.createElement(ComposerPollEditor, {
      pollOptions: [
        { id: 'opt-1', label: '选项一' },
        { id: 'opt-2', label: '选项二' },
      ],
      pollMultiple: true,
      pollHideTotals: true,
      pollDurationSeconds: 86400,
      autoImageUrl: '',
      submitting: false,
      onRemovePoll: () => {},
      onRestoreAutoImage: () => {},
      onChangeOption: () => {},
      onRemoveOption: () => {},
      onAddOption: () => {},
      onToggleMultiple: () => {},
      onToggleHideTotals: () => {},
      onChangeDuration: () => {},
    }),
  );
  assert.match(html, /role="switch"/);
  assert.match(html, /aria-checked="true"/);
  assert.match(html, /data-testid="composer-poll-multiple-toggle"/);
  assert.match(html, /aria-label="允许多选"/);
  assert.match(html, /data-testid="composer-poll-hide-totals-toggle"/);
  assert.match(html, /aria-label="截止前隐藏票数"/);
  assert.match(html, /h-5 w-9/);
  assert.match(html, /translate-x-\[18px\]/);
  assert.match(html, /多选模式/);
  assert.match(html, /截止前隐藏票数/);
});
