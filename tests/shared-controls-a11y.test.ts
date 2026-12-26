import assert from 'node:assert/strict';
import test from 'node:test';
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
