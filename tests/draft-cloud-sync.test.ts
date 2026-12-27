import assert from 'node:assert/strict';
import test from 'node:test';
import type { CloudPostDraftDto } from '@/lib/api';
import { ApiError } from '@/lib/apiClient';
import {
  bootstrapCloudDrafts,
  classifyDraftSyncError,
  type DraftsApiClient,
  flushPendingCloudDeletes,
  flushPendingLocalDraftsToCloud,
  pushLocalDraftToCloud,
  resolveDraftConflictSaveAsNew,
  resolveDraftConflictWithCloud,
} from '@/lib/draftCloudSync';
import {
  addPendingCloudDeleteId,
  hasMigratedPostDraftsToCloud,
  readPendingCloudDeleteIds,
  readPostDraftList,
  savePostDraftToList,
} from '@/lib/draftStorage';

class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length(): number {
    return this.map.size;
  }
  clear(): void {
    this.map.clear();
  }
  getItem(key: string): string | null {
    return this.map.has(key) ? (this.map.get(key) ?? null) : null;
  }
  key(index: number): string | null {
    return Array.from(this.map.keys())[index] ?? null;
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
}

async function withMockBrowser(
  storage: Storage,
  online: boolean,
  fn: () => Promise<void>,
): Promise<void> {
  const originalWindow = (globalThis as Record<string, unknown>).window;
  const originalNavigator = Object.getOwnPropertyDescriptor(
    globalThis,
    'navigator',
  );

  (globalThis as Record<string, unknown>).window = {
    localStorage: storage,
    dispatchEvent: () => true,
  };
  Object.defineProperty(globalThis, 'navigator', {
    value: { onLine: online },
    configurable: true,
    writable: true,
  });

  try {
    await fn();
  } finally {
    if (originalWindow === undefined) {
      delete (globalThis as Record<string, unknown>).window;
    } else {
      (globalThis as Record<string, unknown>).window = originalWindow;
    }
    if (originalNavigator) {
      Object.defineProperty(globalThis, 'navigator', originalNavigator);
    } else {
      delete (globalThis as Record<string, unknown>).navigator;
    }
  }
}

function makeCloudDraft(
  id: string,
  content: string,
  revision = 1,
  deviceLabel = 'Safari · iOS',
  updatedAtIso = '2026-06-02T10:00:00.000Z',
): CloudPostDraftDto {
  return {
    id,
    revision,
    deviceLabel,
    createdAt: '2026-06-01T10:00:00.000Z',
    updatedAt: updatedAtIso,
    payload: {
      content,
      dismissedImageUrls: [],
      posts: [{ content, dismissedImageUrls: [] }],
      activeIndex: 0,
      updatedAt: Date.parse(updatedAtIso),
    },
  };
}

function createStubApi(
  overrides: Partial<DraftsApiClient> = {},
): DraftsApiClient {
  return {
    listDrafts: async () => ({ drafts: [], total: 0, maxLimit: 20 }),
    createDraft: async ({ id, payload, deviceLabel }) => ({
      ok: true,
      maxLimit: 20,
      draft: makeCloudDraft(
        id ?? 'server-new-id',
        payload.content ?? '',
        1,
        deviceLabel ?? 'Chrome · macOS',
      ),
    }),
    updateDraft: async (id, { payload, expectedRevision, deviceLabel }) => ({
      ok: true,
      draft: makeCloudDraft(
        id,
        payload.content ?? '',
        expectedRevision + 1,
        deviceLabel ?? 'Chrome · macOS',
      ),
    }),
    migrateDrafts: async () => ({
      ok: true,
      importedCount: 0,
      skippedCount: 0,
      drafts: [],
      total: 0,
      maxLimit: 20,
    }),
    deleteDraft: async (id) => ({ ok: true, id }),
    ...overrides,
  };
}

test('bootstrapCloudDrafts: restores cloud drafts after clearing localStorage', async () => {
  const storage = new MemoryStorage();
  await withMockBrowser(storage, true, async () => {
    const cloudItem = makeCloudDraft(
      'cloud-1',
      '在电脑端写的串推草稿',
      3,
      'Chrome · macOS',
    );
    let listCalls = 0;
    const apiClient = createStubApi({
      listDrafts: async () => {
        listCalls += 1;
        return { drafts: [cloudItem], total: 1, maxLimit: 20 };
      },
    });

    const boot = await bootstrapCloudDrafts('user-1', { apiClient });
    assert.equal(boot.ok, true);
    assert.equal(boot.migrated, false);
    assert.equal(boot.status, 'synced');
    assert.equal(listCalls, 1);
    assert.equal(boot.store.drafts.length, 1);
    assert.equal(boot.store.drafts[0].id, 'cloud-1');
    assert.equal(boot.store.drafts[0].revision, 3);
    assert.equal(boot.store.drafts[0].deviceLabel, 'Chrome · macOS');
    assert.equal(boot.store.drafts[0].cloudSynced, true);

    const persisted = readPostDraftList('user-1');
    assert.equal(persisted.drafts.length, 1);
    assert.equal(persisted.drafts[0].content, '在电脑端写的串推草稿');
  });
});

test('bootstrapCloudDrafts: silently migrates existing local v2 drafts once without duplicates', async () => {
  const storage = new MemoryStorage();
  await withMockBrowser(storage, true, async () => {
    const saved = savePostDraftToList('user-mig', {
      content: '历史本地草稿',
      updatedAt: 1700000000000,
    });
    assert.ok(saved.draft);
    const localId = saved.draft.id;

    let migrateCalls = 0;
    let listCalls = 0;
    const apiClient = createStubApi({
      migrateDrafts: async ({ drafts }) => {
        migrateCalls += 1;
        const migratedCloud = makeCloudDraft(
          drafts[0].id ?? localId,
          drafts[0].payload.content ?? '',
          1,
          'Chrome · macOS',
        );
        return {
          ok: true,
          importedCount: 1,
          skippedCount: 0,
          drafts: [migratedCloud],
          total: 1,
          maxLimit: 20,
        };
      },
      listDrafts: async () => {
        listCalls += 1;
        return {
          drafts: [makeCloudDraft(localId, '历史本地草稿', 1)],
          total: 1,
          maxLimit: 20,
        };
      },
    });

    const firstBoot = await bootstrapCloudDrafts('user-mig', { apiClient });
    assert.equal(firstBoot.ok, true);
    assert.equal(firstBoot.migrated, true);
    assert.equal(migrateCalls, 1);
    assert.equal(listCalls, 0);
    assert.equal(hasMigratedPostDraftsToCloud('user-mig'), true);
    assert.equal(firstBoot.store.drafts.length, 1);
    assert.equal(firstBoot.store.drafts[0].id, localId);
    assert.equal(firstBoot.store.drafts[0].revision, 1);

    // Second boot uses GET /api/drafts and does not call /migrate again
    const secondBoot = await bootstrapCloudDrafts('user-mig', { apiClient });
    assert.equal(secondBoot.ok, true);
    assert.equal(secondBoot.migrated, false);
    assert.equal(migrateCalls, 1);
    assert.equal(listCalls, 1);
    assert.equal(secondBoot.store.drafts.length, 1);
  });
});

test('pushLocalDraftToCloud: creates then updates draft, and preserves newer in-flight local edits', async () => {
  const storage = new MemoryStorage();
  await withMockBrowser(storage, true, async () => {
    const created = savePostDraftToList('user-sync', {
      content: '第一版内容',
      updatedAt: 1000,
    });
    assert.ok(created.draft);
    const draftId = created.draft.id;

    let createCalls = 0;
    let updateCalls = 0;
    const apiClient = createStubApi({
      createDraft: async ({ id, payload }) => {
        createCalls += 1;
        // Simulate user typing newer text while POST is in flight
        savePostDraftToList(
          'user-sync',
          { content: '用户正在继续输入的新内容', updatedAt: 2000 },
          { draftId },
        );
        return {
          ok: true,
          maxLimit: 20,
          draft: makeCloudDraft(id ?? draftId, payload.content ?? '', 1),
        };
      },
      updateDraft: async (id, { payload, expectedRevision }) => {
        updateCalls += 1;
        assert.equal(expectedRevision, 1);
        return {
          ok: true,
          draft: makeCloudDraft(id, payload.content ?? '', 2),
        };
      },
    });

    const firstPush = await pushLocalDraftToCloud('user-sync', draftId, {
      apiClient,
    });
    assert.equal(firstPush.outcome, 'synced');
    if (firstPush.outcome === 'synced') {
      assert.equal(firstPush.needsFollowupSync, true);
      assert.equal(firstPush.draft?.content, '用户正在继续输入的新内容');
      assert.equal(firstPush.draft?.revision, 1);
      assert.equal(firstPush.draft?.cloudSynced, false);
    }
    assert.equal(createCalls, 1);

    // Follow-up sync pushes the newer edits with expectedRevision = 1 -> revision = 2
    const secondPush = await pushLocalDraftToCloud('user-sync', draftId, {
      apiClient,
    });
    assert.equal(secondPush.outcome, 'synced');
    if (secondPush.outcome === 'synced') {
      assert.equal(secondPush.needsFollowupSync, false);
      assert.equal(secondPush.draft?.revision, 2);
      assert.equal(secondPush.draft?.cloudSynced, true);
    }
    assert.equal(updateCalls, 1);
  });
});

test('conflict handling: 409 returns conflict info and both resolution paths preserve data without loss', async () => {
  const storage = new MemoryStorage();
  await withMockBrowser(storage, true, async () => {
    const saved = savePostDraftToList(
      'user-conflict',
      { content: '本地设备修改内容', updatedAt: 5000 },
      { revision: 1, cloudSynced: false },
    );
    assert.ok(saved.draft);
    const draftId = saved.draft.id;

    const serverLatest = makeCloudDraft(
      draftId,
      '另一台设备的云端最新内容',
      2,
      'Safari · iOS',
    );

    const apiClient = createStubApi({
      updateDraft: async () => {
        throw new ApiError(409, '版本冲突', 'server', {
          conflict: true,
          draft: serverLatest,
        });
      },
      createDraft: async ({ id, payload }) => ({
        ok: true,
        maxLimit: 20,
        draft: makeCloudDraft(
          id ?? 'new-copy-id',
          payload.content ?? '',
          1,
          'Chrome · macOS',
        ),
      }),
    });

    const pushRes = await pushLocalDraftToCloud('user-conflict', draftId, {
      apiClient,
    });
    assert.equal(pushRes.outcome, 'conflict');
    if (pushRes.outcome !== 'conflict') return;
    assert.equal(pushRes.conflict.draftId, draftId);
    assert.equal(
      pushRes.conflict.serverDraft.payload.content,
      '另一台设备的云端最新内容',
    );

    // Resolution option A: save local content as new draft while preserving cloud draft
    const saveAsNew = await resolveDraftConflictSaveAsNew(
      'user-conflict',
      pushRes.conflict.serverDraft,
      { content: '本地设备修改内容', updatedAt: 6000 },
      { apiClient },
    );
    assert.ok(saveAsNew.newDraft);
    assert.notEqual(saveAsNew.newDraft.id, draftId);
    assert.equal(saveAsNew.pushResult?.outcome, 'synced');
    assert.equal(saveAsNew.store.drafts.length, 2);
    assert.ok(
      saveAsNew.store.drafts.some(
        (d) => d.id === draftId && d.content === '另一台设备的云端最新内容',
      ),
    );
    assert.ok(
      saveAsNew.store.drafts.some(
        (d) =>
          d.id === saveAsNew.newDraft?.id && d.content === '本地设备修改内容',
      ),
    );

    // Resolution option B: load cloud version directly
    const adopted = resolveDraftConflictWithCloud(
      'user-conflict',
      serverLatest,
    );
    assert.equal(adopted.draft?.id, draftId);
    assert.equal(adopted.draft?.content, '另一台设备的云端最新内容');
    assert.equal(adopted.draft?.revision, 2);
    assert.equal(adopted.draft?.cloudSynced, true);
    assert.equal(adopted.store.activeDraftId, draftId);
  });
});

test('offline degradation and reconnect flush: keeps local edits offline and syncs on reconnect', async () => {
  const storage = new MemoryStorage();

  // Offline phase
  await withMockBrowser(storage, false, async () => {
    const saved = savePostDraftToList('user-offline', {
      content: '断网期间撰写的草稿',
      updatedAt: 1000,
    });
    assert.ok(saved.draft);

    const pushOffline = await pushLocalDraftToCloud(
      'user-offline',
      saved.draft.id,
      { apiClient: createStubApi() },
    );
    assert.equal(pushOffline.outcome, 'local_only');
    assert.equal(readPostDraftList('user-offline').drafts.length, 1);
  });

  // Back online phase
  await withMockBrowser(storage, true, async () => {
    let createdCount = 0;
    const apiClient = createStubApi({
      createDraft: async ({ id, payload }) => {
        createdCount += 1;
        return {
          ok: true,
          maxLimit: 20,
          draft: makeCloudDraft(
            id ?? 'synced-offline-id',
            payload.content ?? '',
            1,
          ),
        };
      },
    });

    const flushed = await flushPendingLocalDraftsToCloud('user-offline', {
      apiClient,
    });
    assert.equal(flushed.syncedCount, 1);
    assert.equal(flushed.failedCount, 0);
    assert.equal(flushed.conflict, null);
    assert.equal(createdCount, 1);
    assert.equal(flushed.store.drafts[0].cloudSynced, true);
    assert.equal(flushed.store.drafts[0].revision, 1);
  });
});

test('multi-draft 409 conflict: background conflict save-as-new preserves conflicted draft B without disturbing active draft A', async () => {
  const storage = new MemoryStorage();
  await withMockBrowser(storage, true, async () => {
    const draftB = savePostDraftToList(
      'user-multi',
      { content: '草稿 B 的本地未同步修改', updatedAt: 4000 },
      { draftId: 'draft-b', revision: 1, cloudSynced: false },
    );
    assert.ok(draftB.draft);

    const draftA = savePostDraftToList(
      'user-multi',
      { content: '草稿 A 正在编辑中的正文', updatedAt: 5000 },
      { draftId: 'draft-a', revision: 3, cloudSynced: true },
    );
    assert.ok(draftA.draft);
    assert.equal(readPostDraftList('user-multi').activeDraftId, 'draft-a');

    const serverLatestB = makeCloudDraft(
      'draft-b',
      '草稿 B 在手机端的云端更新',
      2,
      'Safari · iOS',
    );

    const apiClient = createStubApi({
      updateDraft: async (id) => {
        if (id === 'draft-b') {
          throw new ApiError(409, '版本冲突', 'server', {
            conflict: true,
            draft: serverLatestB,
          });
        }
        return { ok: true, draft: makeCloudDraft(id, 'ok', 4) };
      },
      createDraft: async ({ id, payload }) => ({
        ok: true,
        maxLimit: 20,
        draft: makeCloudDraft(
          id ?? 'draft-b-copy',
          payload.content ?? '',
          1,
          'Chrome · macOS',
        ),
      }),
    });

    const flushed = await flushPendingLocalDraftsToCloud('user-multi', {
      apiClient,
    });
    assert.equal(flushed.conflicts.length, 1);
    assert.equal(flushed.conflicts[0].draftId, 'draft-b');
    assert.equal(flushed.conflict?.draftId, 'draft-b');

    // Resolve background conflict B by saving B's real local payload (omitting localPayload) without changing activeDraftId A
    const resolved = await resolveDraftConflictSaveAsNew(
      'user-multi',
      flushed.conflicts[0].serverDraft,
      null,
      { apiClient, setNewDraftActive: false },
    );

    assert.ok(resolved.newDraft);
    assert.notEqual(resolved.newDraft.id, 'draft-b');
    assert.notEqual(resolved.newDraft.id, 'draft-a');
    assert.equal(resolved.newDraft.content, '草稿 B 的本地未同步修改');
    assert.equal(resolved.pushResult?.outcome, 'synced');

    // Verify all 3 drafts exist with exact contents and draft A remains active
    const finalStore = readPostDraftList('user-multi');
    assert.equal(finalStore.activeDraftId, 'draft-a');
    assert.equal(finalStore.drafts.length, 3);
    assert.equal(
      finalStore.drafts.find((d) => d.id === 'draft-a')?.content,
      '草稿 A 正在编辑中的正文',
    );
    assert.equal(
      finalStore.drafts.find((d) => d.id === 'draft-b')?.content,
      '草稿 B 在手机端的云端更新',
    );
    assert.equal(
      finalStore.drafts.find((d) => d.id === resolved.newDraft?.id)?.content,
      '草稿 B 的本地未同步修改',
    );
  });
});

test('error classification: distinguishes offline, HTTP 413, 401/403, timeout, 5xx, and network errors', async () => {
  const storage = new MemoryStorage();
  await withMockBrowser(storage, true, async () => {
    const saved = savePostDraftToList('user-err', {
      content: '测试同步错误分类',
      updatedAt: 1000,
    });
    assert.ok(saved.draft);
    const draftId = saved.draft.id;

    // HTTP 413 payload too large
    const res413 = await pushLocalDraftToCloud('user-err', draftId, {
      apiClient: createStubApi({
        createDraft: async () => {
          throw new ApiError(413, '草稿体积超限', 'server');
        },
      }),
    });
    assert.equal(res413.outcome, 'local_only');
    if (res413.outcome === 'local_only') {
      assert.equal(res413.error.code, 'payload_too_large');
      assert.equal(res413.error.status, 413);
      assert.match(res413.error.message, /64 KiB/);
    }

    // HTTP 500 server error
    const res500 = await pushLocalDraftToCloud('user-err', draftId, {
      apiClient: createStubApi({
        createDraft: async () => {
          throw new ApiError(500, 'Internal Server Error', 'server');
        },
      }),
    });
    assert.equal(res500.outcome, 'local_only');
    if (res500.outcome === 'local_only') {
      assert.equal(res500.error.code, 'server_error');
      assert.equal(res500.error.retryable, true);
    }

    // HTTP 401 unauthorized
    const boot401 = await bootstrapCloudDrafts('user-err', {
      apiClient: createStubApi({
        migrateDrafts: async () => {
          throw new ApiError(401, 'Unauthorized', 'unauthorized');
        },
      }),
    });
    assert.equal(boot401.ok, false);
    assert.equal(boot401.error?.code, 'unauthorized');
    assert.equal(boot401.error?.retryable, false);

    // Timeout & network
    const timeoutErr = classifyDraftSyncError(
      new ApiError(408, 'Request Timeout', 'timeout'),
    );
    assert.equal(timeoutErr.code, 'timeout');
    assert.equal(timeoutErr.retryable, true);

    const networkErr = classifyDraftSyncError(
      new ApiError(0, 'Failed to fetch', 'network'),
    );
    assert.equal(networkErr.code, 'network_error');
    assert.equal(networkErr.retryable, true);
  });

  // Offline
  await withMockBrowser(storage, false, async () => {
    const bootOffline = await bootstrapCloudDrafts('user-err', {
      apiClient: createStubApi(),
    });
    assert.equal(bootOffline.ok, false);
    assert.equal(bootOffline.error?.code, 'offline');
    assert.equal(bootOffline.error?.retryable, true);
  });
});

test('flushPendingCloudDeletes & bootstrapCloudDrafts: clears on 200/404, retains on 500, and prevents resurrection', async () => {
  const storage = new MemoryStorage();
  await withMockBrowser(storage, true, async () => {
    addPendingCloudDeleteId('user-del', 'd-200');
    addPendingCloudDeleteId('user-del', 'd-404');
    addPendingCloudDeleteId('user-del', 'd-500');

    const deletedCalls: string[] = [];
    const apiClient = createStubApi({
      deleteDraft: async (id) => {
        deletedCalls.push(id);
        if (id === 'd-404') {
          throw new ApiError(404, 'Not Found', 'server');
        }
        if (id === 'd-500') {
          throw new ApiError(500, 'Server Error', 'server');
        }
        return { ok: true, id };
      },
      listDrafts: async () => ({
        drafts: [
          makeCloudDraft('d-500', '删除失败暂留云端的草稿', 1),
          makeCloudDraft('d-live', '正常保留的云端草稿', 1),
        ],
        total: 2,
        maxLimit: 20,
      }),
    });

    const flushed = await flushPendingCloudDeletes('user-del', { apiClient });
    assert.deepEqual(deletedCalls, ['d-200', 'd-404', 'd-500']);
    assert.deepEqual(flushed.deletedIds, ['d-200', 'd-404']);
    assert.deepEqual(flushed.failedIds, ['d-500']);
    assert.equal(flushed.lastError?.code, 'server_error');
    // Only d-500 remains in persisted queue
    assert.deepEqual(readPendingCloudDeleteIds('user-del'), ['d-500']);

    // Bootstrap still filters d-500 out of local store so it does not resurrect
    const boot = await bootstrapCloudDrafts('user-del', { apiClient });
    assert.equal(boot.ok, true);
    assert.deepEqual(
      boot.store.drafts.map((d) => d.id),
      ['d-live'],
    );
  });
});
