import { ApiError, api, type CloudPostDraftDto } from '@/lib/api';
import {
  applyCloudDraftSnapshotToLocalStore,
  hasMigratedPostDraftsToCloud,
  markPostDraftsMigratedToCloud,
  mergeCloudDraftsIntoLocalStore,
  type PostDraftInput,
  type PostDraftStoreV2,
  readPostDraftList,
  type SavedPostDraft,
  savePostDraftToList,
} from '@/lib/draftStorage';

export const CLOUD_DRAFT_SYNC_DEBOUNCE_MS = 1800;

export type DraftCloudSyncStatus =
  'idle' | 'syncing' | 'synced' | 'local_only' | 'conflict';

export interface DraftConflictInfo {
  draftId: string;
  serverDraft: CloudPostDraftDto;
}

export interface DraftsApiClient {
  listDrafts: typeof api.listDrafts;
  createDraft: typeof api.createDraft;
  updateDraft: typeof api.updateDraft;
  migrateDrafts: typeof api.migrateDrafts;
  deleteDraft: typeof api.deleteDraft;
}

function isBrowserOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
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
    };
  }

  const client = options.apiClient ?? api;
  const alreadyMigrated = hasMigratedPostDraftsToCloud(userId);

  try {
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
  } catch {
    return {
      ok: false,
      migrated: false,
      store: readPostDraftList(userId),
      status: 'local_only',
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
    return { outcome: 'local_only', store: currentStore };
  }

  const client = options.apiClient ?? api;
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
    };
  }
}

export interface FlushPendingDraftsResult {
  syncedCount: number;
  failedCount: number;
  conflict: DraftConflictInfo | null;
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
    return {
      syncedCount: 0,
      failedCount: initialStore.drafts.filter(
        (d) => d.cloudSynced === false || d.revision === undefined,
      ).length,
      conflict: null,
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
  let conflict: DraftConflictInfo | null = null;

  for (const id of pendingIds) {
    const res = await pushLocalDraftToCloud(userId, id, {
      sourceId: options.sourceId,
      apiClient: options.apiClient,
    });
    if (res.outcome === 'synced') {
      syncedCount += 1;
    } else if (res.outcome === 'conflict') {
      conflict = res.conflict;
    } else if (res.outcome === 'local_only') {
      failedCount += 1;
    }
  }

  return {
    syncedCount,
    failedCount,
    conflict,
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
  } = {},
): {
  draft: SavedPostDraft | null;
  store: PostDraftStoreV2;
} {
  const applied = applyCloudDraftSnapshotToLocalStore(userId, serverDraft, {
    setActive: true,
    sourceId: options.sourceId,
  });
  return {
    draft: applied.draft,
    store: applied.store,
  };
}

/**
 * Conflict resolution option 2: preserve the cloud draft in place and save
 * the current local edits as a brand new draft (synced to cloud immediately).
 */
export async function resolveDraftConflictSaveAsNew(
  userId: string,
  serverDraft: CloudPostDraftDto,
  localPayload: PostDraftInput,
  options: {
    sourceId?: string;
    apiClient?: DraftsApiClient;
  } = {},
): Promise<{
  newDraft: SavedPostDraft | null;
  pushResult: PushLocalDraftResult | null;
  store: PostDraftStoreV2;
}> {
  // 1. Restore server snapshot into the conflicted draft slot so cloud edits are preserved
  applyCloudDraftSnapshotToLocalStore(userId, serverDraft, {
    setActive: false,
    sourceId: options.sourceId,
  });

  // 2. Save local content as a new draft locally
  const savedNew = savePostDraftToList(userId, localPayload, {
    createNew: true,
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
