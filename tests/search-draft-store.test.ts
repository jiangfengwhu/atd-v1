import assert from 'node:assert/strict';
import test from 'node:test';
import { createSearchDraftStore } from '../client/src/lib/searchDraftStore';

test('createSearchDraftStore returns initial value and updates subscribers', () => {
  const store = createSearchDraftStore('react');
  assert.equal(store.getSnapshot(), 'react');

  const calls: string[] = [];
  const unsubscribe = store.subscribe(() => {
    calls.push(store.getSnapshot());
  });

  store.setDraft('typescript');
  assert.equal(store.getSnapshot(), 'typescript');
  assert.deepEqual(calls, ['typescript']);

  // Setting the same value is a no-op and must not notify subscribers.
  store.setDraft('typescript');
  assert.deepEqual(calls, ['typescript']);

  unsubscribe();
  store.setDraft('cloudflare');
  assert.equal(store.getSnapshot(), 'cloudflare');
  assert.deepEqual(calls, ['typescript']);
});

test('createSearchDraftStore synchronizes multiple subscribers independently', () => {
  const store = createSearchDraftStore('');
  const desktopLog: string[] = [];
  const mobileLog: string[] = [];

  const unsubDesktop = store.subscribe(() => {
    desktopLog.push(store.getSnapshot());
  });
  const unsubMobile = store.subscribe(() => {
    mobileLog.push(store.getSnapshot());
  });

  store.setDraft('perf');
  assert.deepEqual(desktopLog, ['perf']);
  assert.deepEqual(mobileLog, ['perf']);

  unsubDesktop();
  store.setDraft('');
  assert.deepEqual(desktopLog, ['perf']);
  assert.deepEqual(mobileLog, ['perf', '']);

  unsubMobile();
});
