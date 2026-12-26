import { ApiError } from '@/lib/apiClient';
import type { CloudPostDraftDto } from '@/lib/apiTypes';
import {
  applyCloudDraftSnapshotToLocalStore,
  hasMigratedPostDraftsToCloud,
  markPostDraftsMigratedToCloud,
  mergeCloudDraftsIntoLocalStore,
  type PostDraftInput,
  type PostDraftStoreV2,
  readPendingCloudDeleteIds,
  readPostDraftList,
  removePendingCloudDeleteId,
  type SavedPostDraft,
  savePostDraftToList,
} from '@/lib/draftStorage';
import {
  createDraft,
  deleteDraft,
  listDrafts,
  migrateDrafts,
  updateDraft,
} from '@/lib/draftsApi';

export const CLOUD_DRAFT_SYNC_DEBOUNCE_MS = 1800;

export type DraftCloudSyncStatus =
  'idle' | 'syncing' | 'synced' | 'local_only' | 'conflict';

export type DraftSyncErrorCode =
  | 'offline'
  | 'payload_too_large'
  | 'unauthorized'
  | 'timeout'
  | 'server_error'
  | 'network_error';

export interface DraftSyncError {
  code: DraftSyncErrorCode;
  status?: number;
  message: string;
  retryable: boolean;
}

export interface DraftConflictInfo {
  draftId: string;
  serverDraft: CloudPostDraftDto;
}

export interface DraftsApiClient {
  listDrafts: typeof listDrafts;
  createDraft: typeof createDraft;
  updateDraft: typeof updateDraft;
  migrateDrafts: typeof migrateDrafts;
  deleteDraft: typeof deleteDraft;
}

const defaultDraftsApiClient: DraftsApiClient = {
  listDrafts,
  createDraft,
  updateDraft,
  migrateDrafts,
  deleteDraft,
};

function isBrowserOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

export function createOfflineDraftSyncError(): DraftSyncError {
  return {
    code: 'offline',
    message: '当前离线，已暂存本地',
    retryable: true,
  };
}

export function classifyDraftSyncError(err: unknown): DraftSyncError {
  if (isBrowserOffline()) {
    return createOfflineDraftSyncError();
  }

  if (err instanceof ApiError) {
    if (err.kind === 'offline') {
      return createOfflineDraftSyncError();
    }
    if (err.status === 413) {
      return {
        code: 'payload_too_large',
        status: 413,
        message: '草稿超过 64 KiB 限制，请精简内容后再同步',
        retryable: false,
      };
    }
    if (
      err.status === 401 ||
      err.status === 403 ||
      err.kind === 'unauthorized'
    ) {
      return {
        code: 'unauthorized',
        status: err.status,
        message: '登录状态已失效，请重新登录后同步',
        retryable: false,
      };
    }
    if (err.kind === 'timeout' || err.status === 408 || err.status === 504) {
      return {
        code: 'timeout',
        status: err.status,
        message: '云端同步超时，请稍后重试',
        retryable: true,
      };
    }
    if (err.status >= 500) {
      return {
        code: 'server_error',
        status: err.status,
        message: '云端服务暂时不可用，请重试同步',
        retryable: true,
      };
    }
    if (err.kind === 'network') {
      return {
        code: 'network_error',
        status: err.status,
        message: '网络连接异常，请重试同步',
        retryable: true,
      };
    }
    return {
      code: 'server_error',
      status: err.status,
      message: err.message || '云端同步失败，请重试同步',
      retryable: true,
    };
  }

  if (
    err instanceof Error &&
    (err.name === 'AbortError' || /timeout/i.test(err.message))
  ) {
    return {
      code: 'timeout',
      message: '云端同步超时，请稍后重试',
      retryable: true,
    };
  }

  return {
    code: 'network_error',
    message: '网络连接异常，请重试同步',
    retryable: true,
  };
}

export interface FlushPendingCloudDeletesResult {
  deletedIds: string[];
  failedIds: string[];
  lastError: DraftSyncError | null;
}

/**
 * Flush persisted pending cloud-delete IDs to the server.
 * Clears each ID on 200 or 404, and retains IDs on network/5xx errors for future retries.
 */
export async function flushPendingCloudDeletes(
  userId: string,
  options: {
    apiClient?: DraftsApiClient;
  } = {},
): Promise<FlushPendingCloudDeletesResult> {
  const pendingIds = readPendingCloudDeleteIds(userId);
  if (pendingIds.length === 0) {
    return { deletedIds: [], failedIds: [], lastError: null };
  }

  if (isBrowserOffline()) {
    return {
      deletedIds: [],
      failedIds: pendingIds,
      lastError: createOfflineDraftSyncError(),
    };
  }

  const client = options.apiClient ?? defaultDraftsApiClient;
  const deletedIds: string[] = [];
  const failedIds: string[] = [];
  let lastError: DraftSyncError | null = null;

  for (const id of pendingIds) {
    try {
      await client.deleteDraft(id);
      removePendingCloudDeleteId(userId, id);
      deletedIds.push(id);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        removePendingCloudDeleteId(userId, id);
        deletedIds.push(id);
      } else {
        failedIds.push(id);
        lastError = classifyDraftSyncError(err);
      }
    }
  }

  return { deletedIds, failedIds, lastError };
}

function extractDraftPayload(draft: SavedPostDraft): PostDraftInput {
  const {
    id: _id,
    revision: _rev,
    deviceLabel: _dev,
    cloudSynced: _synced,
    ...payload
  } = draft;
  return payload;
}

export function extractConflictServerDraft(
  err: unknown,
): CloudPostDraftDto | null {
  if (!(err instanceof ApiError) || err.status !== 409) {
    return null;
  }
  const maybeDraft = err.data?.draft;
  if (!maybeDraft || typeof maybeDraft !== 'object') {
    return null;
  }
  const rec = maybeDraft as Partial<CloudPostDraftDto>;
  if (
    typeof rec.id !== 'string' ||
    typeof rec.revision !== 'number' ||
    !rec.payload ||
    typeof rec.payload !== 'object'
  ) {
    return null;
  }
  return rec as CloudPostDraftDto;
}

export interface BootstrapCloudDraftsResult {
  ok: boolean;
  migrated: boolean;
  store: PostDraftStoreV2;
  status: DraftCloudSyncStatus;
  error?: DraftSyncError;
}

/**
 * Load cloud drafts for a user, performing one-time silent migration if
 * unmigrated local v2 drafts exist.
 */
export async function bootstrapCloudDrafts(
  userId: string,
  options: {
    sourceId?: string;
    apiClient?: DraftsApiClient;
    deletedIds?: ReadonlySet<string>;
  } = {},
): Promise<BootstrapCloudDraftsResult> {
  const localStore = readPostDraftList(userId);
  if (isBrowserOffline()) {
    return {
      ok: false,
      migrated: false,
      store: localStore,
      status: 'local_only',
      error: createOfflineDraftSyncError(),
    };
  }

  const client = options.apiClient ?? defaultDraftsApiClient;
  const alreadyMigrated = hasMigratedPostDraftsToCloud(userId);

  try {
    // Flush persisted offline deletes first so deleted drafts do not resurrect on bootstrap
    await flushPendingCloudDeletes(userId, { apiClient: client });

    if (!alreadyMigrated && localStore.drafts.length > 0) {
      const migratedUpdatedAtById = new Map<string, number>();
      for (const d of localStore.drafts) {
        migratedUpdatedAtById.set(d.id, d.updatedAt);
      }
      const migrateRes = await client.migrateDrafts({
        drafts: localStore.drafts.map((d) => ({
          id: d.id,
          payload: extractDraftPayload(d),
          updatedAt: d.updatedAt,
          ...(d.deviceLabel ? { deviceLabel: d.deviceLabel } : {}),
        })),
      });
      markPostDraftsMigratedToCloud(userId);
      const merged = mergeCloudDraftsIntoLocalStore(userId, migrateRes.drafts, {
        sourceId: options.sourceId,
        deletedIds: options.deletedIds,
        migratedUpdatedAtById,
      });
      return {
        ok: true,
        migrated: true,
        store: merged,
        status: 'synced',
      };
    }

    const listRes = await client.listDrafts();
    if (!alreadyMigrated) {
      markPostDraftsMigratedToCloud(userId);
    }
    const merged = mergeCloudDraftsIntoLocalStore(userId, listRes.drafts, {
      sourceId: options.sourceId,
      deletedIds: options.deletedIds,
    });
    return {
      ok: true,
      migrated: false,
      store: merged,
      status: 'synced',
    };
  } catch (err) {
    return {
      ok: false,
      migrated: false,
      store: readPostDraftList(userId),
      status: 'local_only',
      error: classifyDraftSyncError(err),
    };
  }
}

export type PushLocalDraftResult =
  | {
      outcome: 'skipped';
      store: PostDraftStoreV2;
    }
  | {
      outcome: 'synced';
      draft: SavedPostDraft | null;
      store: PostDraftStoreV2;
      needsFollowupSync: boolean;
    }
  | {
      outcome: 'conflict';
      conflict: DraftConflictInfo;
      store: PostDraftStoreV2;
    }
  | {
      outcome: 'local_only';
      store: PostDraftStoreV2;
      error: DraftSyncError;
    };

/**
 * Push a single local draft to the cloud (POST if new, PUT with expectedRevision if existing).
 * Handles 409 conflicts and 404 (deleted remotely -> re-create) gracefully without losing local edits.
 */
export async function pushLocalDraftToCloud(
  userId: string,
  draftId: string,
  options: {
    sourceId?: string;
    apiClient?: DraftsApiClient;
  } = {},
): Promise<PushLocalDraftResult> {
  const currentStore = readPostDraftList(userId);
  const localDraft =
    currentStore.drafts.find((item) => item.id === draftId) ?? null;

  if (!localDraft) {
    return { outcome: 'skipped', store: currentStore };
  }

  if (isBrowserOffline()) {
    return {
      outcome: 'local_only',
      store: currentStore,
      error: createOfflineDraftSyncError(),
    };
  }

  const client = options.apiClient ?? defaultDraftsApiClient;
  const payload = extractDraftPayload(localDraft);
  const pushedUpdatedAt = localDraft.updatedAt;

  try {
    let serverDraft: CloudPostDraftDto;
    if (localDraft.revision !== undefined) {
      try {
        const res = await client.updateDraft(localDraft.id, {
          payload,
          expectedRevision: localDraft.revision,
        });
        serverDraft = res.draft;
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) {
          // Draft was deleted on another device; recreate it so local edits are never lost
          const recreated = await client.createDraft({
            id: localDraft.id,
            payload,
          });
          serverDraft = recreated.draft;
        } else {
          throw err;
        }
      }
    } else {
      const res = await client.createDraft({
        id: localDraft.id,
        payload,
      });
      serverDraft = res.draft;
    }

    const applied = applyCloudDraftSnapshotToLocalStore(userId, serverDraft, {
      pushedUpdatedAt,
      sourceId: options.sourceId,
    });
    return {
      outcome: 'synced',
      draft: applied.draft,
      store: applied.store,
      needsFollowupSync: applied.hasNewerLocalEdits,
    };
  } catch (err) {
    const serverDraft = extractConflictServerDraft(err);
    if (serverDraft) {
      return {
        outcome: 'conflict',
        conflict: {
          draftId: localDraft.id,
          serverDraft,
        },
        store: readPostDraftList(userId),
      };
    }
    return {
      outcome: 'local_only',
      store: readPostDraftList(userId),
      error: classifyDraftSyncError(err),
    };
  }
}

export interface FlushPendingDraftsResult {
  syncedCount: number;
  failedCount: number;
  conflict: DraftConflictInfo | null;
  conflicts: DraftConflictInfo[];
  lastError: DraftSyncError | null;
  store: PostDraftStoreV2;
}

/**
 * Push all local drafts marked unsynced (`cloudSynced === false` or missing `revision`) to cloud.
 */
export async function flushPendingLocalDraftsToCloud(
  userId: string,
  options: {
    sourceId?: string;
    apiClient?: DraftsApiClient;
    excludeDraftId?: string | null;
  } = {},
): Promise<FlushPendingDraftsResult> {
  const initialStore = readPostDraftList(userId);
  if (isBrowserOffline()) {
    const failedCount = initialStore.drafts.filter(
      (d) =>
        d.id !== options.excludeDraftId &&
        (d.cloudSynced === false || d.revision === undefined),
    ).length;
    return {
      syncedCount: 0,
      failedCount,
      conflict: null,
      conflicts: [],
      lastError: failedCount > 0 ? createOfflineDraftSyncError() : null,
      store: initialStore,
    };
  }

  const pendingIds = initialStore.drafts
    .filter(
      (d) =>
        d.id !== options.excludeDraftId &&
        (d.cloudSynced === false || d.revision === undefined),
    )
    .map((d) => d.id);

  let syncedCount = 0;
  let failedCount = 0;
  const conflicts: DraftConflictInfo[] = [];
  let lastError: DraftSyncError | null = null;

  for (const id of pendingIds) {
    const res = await pushLocalDraftToCloud(userId, id, {
      sourceId: options.sourceId,
      apiClient: options.apiClient,
    });
    if (res.outcome === 'synced') {
      syncedCount += 1;
    } else if (res.outcome === 'conflict') {
      conflicts.push(res.conflict);
    } else if (res.outcome === 'local_only') {
      failedCount += 1;
      lastError = res.error;
    }
  }

  return {
    syncedCount,
    failedCount,
    conflict: conflicts[0] ?? null,
    conflicts,
    lastError,
    store: readPostDraftList(userId),
  };
}

/**
 * Conflict resolution option 1: adopt the latest cloud draft snapshot.
 */
export function resolveDraftConflictWithCloud(
  userId: string,
  serverDraft: CloudPostDraftDto,
  options: {
    sourceId?: string;
    setActive?: boolean;
  } = {},
): {
  draft: SavedPostDraft | null;
  store: PostDraftStoreV2;
} {
  const applied = applyCloudDraftSnapshotToLocalStore(userId, serverDraft, {
    setActive: options.setActive ?? true,
    sourceId: options.sourceId,
  });
  return {
    draft: applied.draft,
    store: applied.store,
  };
}

/**
 * Conflict resolution option 2: preserve the cloud draft in place and save
 * the conflicted draft's local edits as a brand new draft (synced to cloud immediately).
 * Reads the conflicted draft's stored local payload BEFORE overwriting its slot with `serverDraft`
 * when `localPayload` is omitted, preventing accidental backup of a different active draft.
 */
export async function resolveDraftConflictSaveAsNew(
  userId: string,
  serverDraft: CloudPostDraftDto,
  localPayload?: PostDraftInput | null,
  options: {
    sourceId?: string;
    apiClient?: DraftsApiClient;
    setNewDraftActive?: boolean;
  } = {},
): Promise<{
  newDraft: SavedPostDraft | null;
  pushResult: PushLocalDraftResult | null;
  store: PostDraftStoreV2;
}> {
  // 0. Capture the conflicted draft's local payload before overwriting its slot with serverDraft
  const beforeStore = readPostDraftList(userId);
  const existingLocalDraft =
    beforeStore.drafts.find((item) => item.id === serverDraft.id) ?? null;
  const resolvedLocalPayload: PostDraftInput | null =
    localPayload ??
    (existingLocalDraft ? extractDraftPayload(existingLocalDraft) : null);

  // 1. Restore server snapshot into the conflicted draft slot so cloud edits are preserved
  const restored = applyCloudDraftSnapshotToLocalStore(userId, serverDraft, {
    setActive: false,
    sourceId: options.sourceId,
  });

  if (!resolvedLocalPayload) {
    return {
      newDraft: null,
      pushResult: null,
      store: restored.store,
    };
  }

  // 2. Save local content as a new draft locally
  const savedNew = savePostDraftToList(userId, resolvedLocalPayload, {
    createNew: true,
    setActive: options.setNewDraftActive ?? true,
    sourceId: options.sourceId,
  });

  if (!savedNew.draft) {
    return {
      newDraft: null,
      pushResult: null,
      store: savedNew.store,
    };
  }

  // 3. Push the newly created draft to cloud immediately
  const pushResult = await pushLocalDraftToCloud(userId, savedNew.draft.id, {
    sourceId: options.sourceId,
    apiClient: options.apiClient,
  });

  const latestStore = readPostDraftList(userId);
  const finalNewDraft =
    latestStore.drafts.find((d) => d.id === savedNew.draft?.id) ??
    savedNew.draft;

  return {
    newDraft: finalNewDraft,
    pushResult,
    store: latestStore,
  };
}
