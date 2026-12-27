import {
  extractHashtagsFromContent,
  MAX_HASHTAG_LENGTH,
} from '@shared/hashtags';
import {
  type AppliedThreadAutoNumber,
  applyThreadAutoNumber,
  type CloudPostDraftDto,
  computeThreadPostEffectiveLength,
  DEFAULT_DRAFT_POLL_DURATION_SECONDS,
  formatThreadNumberSuffix,
  hasExplicitThreadNumberSuffix,
  hasPostDraftContent,
  MAX_DRAFT_CONTENT_LENGTH,
  MAX_DRAFT_CONTENT_WARNING_LENGTH,
  MAX_DRAFT_DEVICE_LABEL_LENGTH,
  MAX_DRAFT_PAYLOAD_BYTES,
  MAX_DRAFT_POLL_OPTION_LENGTH,
  MAX_DRAFT_POLL_OPTIONS,
  MAX_SAVED_DRAFTS,
  MAX_THREAD_POSTS,
  MAX_TOTAL_THREAD_POSTS,
  MIN_DRAFT_POLL_OPTIONS,
  type PostDraft,
  type PostDraftInput,
  type PostDraftPoll,
  sanitizeDraftDeviceLabel,
  sanitizePostDraft,
  type ThreadPostDraftItem,
  type ThreadPostDraftItemInput,
  type ThreadPostEffectiveLengthInfo,
} from '@shared/post-drafts';

export {
  type AppliedThreadAutoNumber,
  applyThreadAutoNumber,
  type CloudPostDraftDto,
  computeThreadPostEffectiveLength,
  DEFAULT_DRAFT_POLL_DURATION_SECONDS,
  formatThreadNumberSuffix,
  hasExplicitThreadNumberSuffix,
  hasPostDraftContent,
  MAX_DRAFT_CONTENT_LENGTH,
  MAX_DRAFT_CONTENT_WARNING_LENGTH,
  MAX_DRAFT_DEVICE_LABEL_LENGTH,
  MAX_DRAFT_PAYLOAD_BYTES,
  MAX_DRAFT_POLL_OPTION_LENGTH,
  MAX_DRAFT_POLL_OPTIONS,
  MAX_SAVED_DRAFTS,
  MAX_THREAD_POSTS,
  MAX_TOTAL_THREAD_POSTS,
  MIN_DRAFT_POLL_OPTIONS,
  type PostDraft,
  type PostDraftInput,
  type PostDraftPoll,
  sanitizePostDraft,
  type ThreadPostDraftItem,
  type ThreadPostDraftItemInput,
  type ThreadPostEffectiveLengthInfo,
};

export const POST_DRAFT_STORAGE_PREFIX = 'dev-community:post-draft:v1';
export const POST_DRAFTS_V2_STORAGE_PREFIX = 'dev-community:post-drafts:v2';
export const POST_DRAFTS_CLOUD_MIGRATED_PREFIX =
  'dev-community:post-drafts-cloud-migrated:v1';
export const POST_DRAFTS_PENDING_DELETE_PREFIX =
  'dev-community:post-drafts-pending-deletes:v1';
export const POST_DRAFT_SYNC_EVENT = 'atd:post-draft-updated';

export interface SavedPostDraft extends PostDraft {
  id: string;
  revision?: number;
  deviceLabel?: string;
  cloudSynced?: boolean;
}

export interface PostDraftStoreV2 {
  version: 2;
  activeDraftId: string | null;
  drafts: SavedPostDraft[];
}

export interface PostDraftSyncDetail {
  key: string;
  draft: PostDraft | null;
  draftId?: string | null;
  drafts?: SavedPostDraft[];
  sourceId?: string;
}

function getSafeLocalStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

function emitDraftSyncEvent(detail: PostDraftSyncDetail): void {
  if (typeof window === 'undefined' || typeof CustomEvent === 'undefined') {
    return;
  }
  try {
    window.dispatchEvent(
      new CustomEvent<PostDraftSyncDetail>(POST_DRAFT_SYNC_EVENT, { detail }),
    );
  } catch {
    // Ignore event dispatch errors in restricted environments
  }
}

function generateDraftId(): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID();
  }
  return `draft_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * Build a localStorage key scoped by user ID and composer context (default, quote, or thread-append).
 * Returns null when userId is missing so unauthenticated sessions never leak drafts.
 */
export function getPostDraftStorageKey(
  userId?: string | null,
  quotedPostId?: string | null,
  appendThreadRootId?: string | null,
): string | null {
  const cleanUserId = (userId ?? '').trim();
  if (!cleanUserId) return null;
  const cleanAppendRootId = (appendThreadRootId ?? '').trim();
  if (cleanAppendRootId) {
    return `${POST_DRAFT_STORAGE_PREFIX}:${cleanUserId}:thread-append:${cleanAppendRootId}`;
  }
  const cleanQuotedId = (quotedPostId ?? '').trim();
  const scope = cleanQuotedId ? `quote:${cleanQuotedId}` : 'default';
  return `${POST_DRAFT_STORAGE_PREFIX}:${cleanUserId}:${scope}`;
}

/**
 * Build the v2 multi-draft list localStorage key scoped by user ID.
 */
export function getPostDraftsV2StorageKey(
  userId?: string | null,
): string | null {
  const cleanUserId = (userId ?? '').trim();
  if (!cleanUserId) return null;
  return `${POST_DRAFTS_V2_STORAGE_PREFIX}:${cleanUserId}`;
}

/**
 * Build the per-user cloud migration marker localStorage key.
 */
export function getPostDraftsCloudMigratedKey(
  userId?: string | null,
): string | null {
  const cleanUserId = (userId ?? '').trim();
  if (!cleanUserId) return null;
  return `${POST_DRAFTS_CLOUD_MIGRATED_PREFIX}:${cleanUserId}`;
}

export function hasMigratedPostDraftsToCloud(userId?: string | null): boolean {
  const key = getPostDraftsCloudMigratedKey(userId);
  if (!key) return false;
  const storage = getSafeLocalStorage();
  if (!storage) return false;
  try {
    return storage.getItem(key) === '1';
  } catch {
    return false;
  }
}

export function markPostDraftsMigratedToCloud(userId?: string | null): boolean {
  const key = getPostDraftsCloudMigratedKey(userId);
  if (!key) return false;
  const storage = getSafeLocalStorage();
  if (!storage) return false;
  try {
    storage.setItem(key, '1');
    return true;
  } catch {
    return false;
  }
}

/**
 * Build the per-user persisted pending cloud-delete queue localStorage key.
 */
export function getPostDraftsPendingDeleteKey(
  userId?: string | null,
): string | null {
  const cleanUserId = (userId ?? '').trim();
  if (!cleanUserId) return null;
  return `${POST_DRAFTS_PENDING_DELETE_PREFIX}:${cleanUserId}`;
}

function sanitizePendingDeleteIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const clean = item.trim();
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
  }
  return out;
}

/**
 * Read the per-user persisted list of draft IDs waiting for cloud deletion.
 */
export function readPendingCloudDeleteIds(userId?: string | null): string[] {
  const key = getPostDraftsPendingDeleteKey(userId);
  if (!key) return [];
  const storage = getSafeLocalStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return sanitizePendingDeleteIds(parsed);
  } catch {
    return [];
  }
}

function writePendingCloudDeleteIds(
  userId: string | null | undefined,
  ids: string[],
): string[] {
  const cleanIds = sanitizePendingDeleteIds(ids);
  const key = getPostDraftsPendingDeleteKey(userId);
  if (!key) return [];
  const storage = getSafeLocalStorage();
  if (!storage) return cleanIds;
  try {
    if (cleanIds.length === 0) {
      storage.removeItem(key);
    } else {
      storage.setItem(key, JSON.stringify(cleanIds));
    }
  } catch {
    // Gracefully degrade on QuotaExceededError / SecurityError / private mode
  }
  return cleanIds;
}

/**
 * Persist a draft ID into the per-user pending cloud-delete queue.
 */
export function addPendingCloudDeleteId(
  userId: string | null | undefined,
  draftId: string,
): string[] {
  const cleanDraftId = draftId.trim();
  if (!cleanDraftId) return readPendingCloudDeleteIds(userId);
  const current = readPendingCloudDeleteIds(userId);
  if (current.includes(cleanDraftId)) return current;
  return writePendingCloudDeleteIds(userId, [...current, cleanDraftId]);
}

/**
 * Remove a draft ID from the per-user pending cloud-delete queue.
 */
export function removePendingCloudDeleteId(
  userId: string | null | undefined,
  draftId: string,
): string[] {
  const cleanDraftId = draftId.trim();
  const current = readPendingCloudDeleteIds(userId);
  if (!cleanDraftId || !current.includes(cleanDraftId)) return current;
  return writePendingCloudDeleteIds(
    userId,
    current.filter((id) => id !== cleanDraftId),
  );
}

/**
 * Normalize an initial topic tag (trim, strip leading #, clamp to MAX_HASHTAG_LENGTH).
 */
export function normalizeInitialTag(tag?: string | null): string {
  const clean = (tag ?? '').trim().replace(/^#+/, '').trim();
  if (!clean) return '';
  return clean.slice(0, MAX_HASHTAG_LENGTH);
}

/**
 * Format a normalized topic tag into the editor prefill prefix `#tag `.
 */
export function formatInitialTagPrefix(tag?: string | null): string {
  const normalized = normalizeInitialTag(tag);
  return normalized ? `#${normalized} ` : '';
}

/**
 * Check whether post content already contains the target hashtag (case-insensitive).
 */
export function contentContainsTag(content: string, tag: string): boolean {
  const normalized = normalizeInitialTag(tag);
  if (!normalized || !content) return false;
  const targetLower = normalized.toLowerCase();
  const tags = extractHashtagsFromContent(content);
  return tags.some((t) => t.toLowerCase() === targetLower);
}

/**
 * Safely read and validate a saved post draft from localStorage.
 * Supports both multi-post thread drafts (`posts[]`) and legacy single-post (`content`) drafts.
 */
export function readPostDraft(key: string | null): PostDraft | null {
  if (!key) return null;
  const storage = getSafeLocalStorage();
  if (!storage) return null;

  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return sanitizePostDraft(parsed);
  } catch {
    return null;
  }
}

/**
 * Safely persist a post or thread draft to localStorage. Removes the key if draft has no content or config.
 * Returns true if persisted/cleared without storage error, false otherwise.
 */
export function writePostDraft(
  key: string | null,
  draft: PostDraftInput,
  sourceId?: string,
): boolean {
  if (!key) return false;

  const normalizedDraft = sanitizePostDraft({
    ...draft,
    content: draft.content ?? '',
    updatedAt:
      typeof draft.updatedAt === 'number' && Number.isFinite(draft.updatedAt)
        ? draft.updatedAt
        : Date.now(),
  });

  if (!normalizedDraft) {
    return clearPostDraft(key, sourceId);
  }

  const storage = getSafeLocalStorage();
  if (!storage) {
    emitDraftSyncEvent({ key, draft: normalizedDraft, sourceId });
    return false;
  }

  try {
    storage.setItem(key, JSON.stringify(normalizedDraft));
    emitDraftSyncEvent({ key, draft: normalizedDraft, sourceId });
    return true;
  } catch {
    // Gracefully degrade on QuotaExceededError / SecurityError / private mode
    return false;
  }
}

/**
 * Safely remove a post draft from localStorage.
 */
export function clearPostDraft(key: string | null, sourceId?: string): boolean {
  if (!key) return false;
  const storage = getSafeLocalStorage();
  if (!storage) {
    emitDraftSyncEvent({ key, draft: null, sourceId });
    return false;
  }

  try {
    storage.removeItem(key);
    emitDraftSyncEvent({ key, draft: null, sourceId });
    return true;
  } catch {
    return false;
  }
}

function emptyDraftStore(): PostDraftStoreV2 {
  return {
    version: 2,
    activeDraftId: null,
    drafts: [],
  };
}

function sanitizeSavedDraftMetadata(record: Record<string, unknown>): {
  revision?: number;
  deviceLabel?: string;
  cloudSynced?: boolean;
} {
  const revision =
    typeof record.revision === 'number' &&
    Number.isInteger(record.revision) &&
    record.revision >= 1
      ? record.revision
      : undefined;
  const deviceLabel = sanitizeDraftDeviceLabel(record.deviceLabel) || undefined;
  const cloudSynced =
    typeof record.cloudSynced === 'boolean' ? record.cloudSynced : undefined;
  return {
    ...(revision !== undefined ? { revision } : {}),
    ...(deviceLabel !== undefined ? { deviceLabel } : {}),
    ...(cloudSynced !== undefined ? { cloudSynced } : {}),
  };
}

function sanitizeSavedDraftList(rawList: unknown): SavedPostDraft[] {
  if (!Array.isArray(rawList)) return [];
  const seenIds = new Set<string>();
  const out: SavedPostDraft[] = [];

  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;
    const sanitized = sanitizePostDraft(record);
    if (!sanitized) continue;

    const rawId =
      typeof record.id === 'string' && record.id.trim().length > 0
        ? record.id.trim()
        : generateDraftId();
    if (seenIds.has(rawId)) continue;
    seenIds.add(rawId);

    const meta = sanitizeSavedDraftMetadata(record);
    out.push({
      ...sanitized,
      id: rawId,
      ...meta,
    });
  }

  out.sort((a, b) => b.updatedAt - a.updatedAt);
  return out.slice(0, MAX_SAVED_DRAFTS);
}

function persistV2Store(
  storage: Storage,
  v2Key: string,
  v1MirrorKey: string | null,
  store: PostDraftStoreV2,
): boolean {
  try {
    storage.setItem(v2Key, JSON.stringify(store));
    if (v1MirrorKey) {
      const active = store.activeDraftId
        ? (store.drafts.find((d) => d.id === store.activeDraftId) ?? null)
        : null;
      if (active) {
        const {
          id: _id,
          revision: _rev,
          deviceLabel: _dev,
          cloudSynced: _synced,
          ...mirrorDraft
        } = active;
        storage.setItem(v1MirrorKey, JSON.stringify(mirrorDraft));
      } else {
        storage.removeItem(v1MirrorKey);
      }
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Convert a server CloudPostDraftDto into a local SavedPostDraft entry.
 */
export function cloudDraftToSavedDraft(
  cloud: CloudPostDraftDto,
): SavedPostDraft {
  const parsedUpdatedAt = Date.parse(cloud.updatedAt);
  const updatedAt = Number.isFinite(parsedUpdatedAt)
    ? parsedUpdatedAt
    : cloud.payload.updatedAt;
  const deviceLabel = sanitizeDraftDeviceLabel(cloud.deviceLabel) || undefined;
  return {
    ...cloud.payload,
    updatedAt,
    id: cloud.id,
    revision: cloud.revision,
    ...(deviceLabel ? { deviceLabel } : {}),
    cloudSynced: true,
  };
}

/**
 * Read the per-user v2 multi-draft store.
 * Automatically detects and losslessly migrates legacy v1 default draft on first read.
 */
export function readPostDraftList(userId?: string | null): PostDraftStoreV2 {
  const v2Key = getPostDraftsV2StorageKey(userId);
  if (!v2Key) return emptyDraftStore();

  const storage = getSafeLocalStorage();
  if (!storage) return emptyDraftStore();

  try {
    const rawV2 = storage.getItem(v2Key);
    if (rawV2 !== null) {
      const parsed: unknown = JSON.parse(rawV2);
      if (!parsed || typeof parsed !== 'object') return emptyDraftStore();
      const record = parsed as Record<string, unknown>;
      const drafts = sanitizeSavedDraftList(record.drafts);
      const rawActiveId =
        typeof record.activeDraftId === 'string' &&
        record.activeDraftId.trim().length > 0
          ? record.activeDraftId.trim()
          : null;
      const activeDraftId =
        rawActiveId && drafts.some((d) => d.id === rawActiveId)
          ? rawActiveId
          : null;
      return {
        version: 2,
        activeDraftId,
        drafts,
      };
    }

    // First-time v2 read: migrate legacy v1 default draft if present
    const v1Key = getPostDraftStorageKey(userId);
    const legacyDraft = readPostDraft(v1Key);
    if (legacyDraft) {
      const migrated: SavedPostDraft = {
        ...legacyDraft,
        id: generateDraftId(),
        cloudSynced: false,
      };
      const store: PostDraftStoreV2 = {
        version: 2,
        activeDraftId: migrated.id,
        drafts: [migrated],
      };
      try {
        storage.setItem(v2Key, JSON.stringify(store));
      } catch {
        // Ignore write error during read migration; return in-memory migrated store
      }
      return store;
    }

    return emptyDraftStore();
  } catch {
    return emptyDraftStore();
  }
}

export interface SavePostDraftToListOptions {
  draftId?: string | null;
  createNew?: boolean;
  setActive?: boolean;
  sourceId?: string;
  revision?: number;
  deviceLabel?: string;
  cloudSynced?: boolean;
}

export interface SavePostDraftToListResult {
  ok: boolean;
  draft: SavedPostDraft | null;
  store: PostDraftStoreV2;
}

/**
 * Save or update a draft in the per-user v2 multi-draft list.
 * Enforces MAX_SAVED_DRAFTS (20) ordered by updatedAt descending and mirrors the active draft to v1.
 */
export function savePostDraftToList(
  userId: string | null | undefined,
  draft: PostDraftInput,
  options: SavePostDraftToListOptions = {},
): SavePostDraftToListResult {
  const v2Key = getPostDraftsV2StorageKey(userId);
  const v1Key = getPostDraftStorageKey(userId);
  if (!v2Key || !v1Key) {
    return { ok: false, draft: null, store: emptyDraftStore() };
  }

  const currentStore = readPostDraftList(userId);
  const normalized = sanitizePostDraft({
    ...draft,
    updatedAt:
      typeof draft.updatedAt === 'number' && Number.isFinite(draft.updatedAt)
        ? draft.updatedAt
        : Date.now(),
  });

  if (!normalized) {
    if (options.draftId) {
      const deleted = deletePostDraftFromList(
        userId,
        options.draftId,
        options.sourceId,
      );
      return { ok: deleted.ok, draft: null, store: deleted.store };
    }
    const nextStore: PostDraftStoreV2 = {
      version: 2,
      activeDraftId: null,
      drafts: currentStore.drafts,
    };
    const storage = getSafeLocalStorage();
    const ok = storage
      ? persistV2Store(storage, v2Key, v1Key, nextStore)
      : false;
    emitDraftSyncEvent({
      key: v1Key,
      draft: null,
      draftId: null,
      drafts: nextStore.drafts,
      sourceId: options.sourceId,
    });
    return { ok, draft: null, store: nextStore };
  }

  const targetId = options.createNew
    ? generateDraftId()
    : options.draftId && options.draftId.trim().length > 0
      ? options.draftId.trim()
      : generateDraftId();

  // If this draft ID was previously queued for offline deletion, clear it before re-saving
  removePendingCloudDeleteId(userId, targetId);

  const existing = !options.createNew
    ? (currentStore.drafts.find((item) => item.id === targetId) ?? null)
    : null;

  const nextRevision =
    options.revision !== undefined ? options.revision : existing?.revision;
  const nextDeviceLabel =
    options.deviceLabel !== undefined
      ? sanitizeDraftDeviceLabel(options.deviceLabel) || undefined
      : existing?.deviceLabel;
  const nextCloudSynced =
    options.cloudSynced !== undefined ? options.cloudSynced : false;

  const savedDraft: SavedPostDraft = {
    ...normalized,
    id: targetId,
    ...(nextRevision !== undefined ? { revision: nextRevision } : {}),
    ...(nextDeviceLabel !== undefined ? { deviceLabel: nextDeviceLabel } : {}),
    cloudSynced: nextCloudSynced,
  };

  const nextDrafts = [
    savedDraft,
    ...currentStore.drafts.filter((item) => item.id !== targetId),
  ]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_SAVED_DRAFTS);

  const shouldSetActive = options.setActive !== false;
  const nextActiveId = shouldSetActive
    ? savedDraft.id
    : currentStore.activeDraftId &&
        nextDrafts.some((d) => d.id === currentStore.activeDraftId)
      ? currentStore.activeDraftId
      : null;

  const nextStore: PostDraftStoreV2 = {
    version: 2,
    activeDraftId: nextActiveId,
    drafts: nextDrafts,
  };

  const storage = getSafeLocalStorage();
  const ok = storage ? persistV2Store(storage, v2Key, v1Key, nextStore) : false;

  const activeDraft = nextActiveId
    ? (nextDrafts.find((d) => d.id === nextActiveId) ?? null)
    : null;
  emitDraftSyncEvent({
    key: v1Key,
    draft: activeDraft,
    draftId: nextActiveId,
    drafts: nextStore.drafts,
    sourceId: options.sourceId,
  });

  return { ok, draft: savedDraft, store: nextStore };
}

/**
 * Reconcile cloud drafts into the local v2 store while preserving unsynced local edits.
 */
export function mergeCloudDraftsIntoLocalStore(
  userId: string | null | undefined,
  cloudDrafts: CloudPostDraftDto[],
  options: {
    sourceId?: string;
    deletedIds?: ReadonlySet<string>;
    migratedUpdatedAtById?: ReadonlyMap<string, number>;
  } = {},
): PostDraftStoreV2 {
  const v2Key = getPostDraftsV2StorageKey(userId);
  const v1Key = getPostDraftStorageKey(userId);
  if (!v2Key || !v1Key) {
    return emptyDraftStore();
  }

  const currentStore = readPostDraftList(userId);
  const localById = new Map<string, SavedPostDraft>();
  for (const item of currentStore.drafts) {
    localById.set(item.id, item);
  }

  const persistedDeletedIds = new Set(readPendingCloudDeleteIds(userId));
  const mergedById = new Map<string, SavedPostDraft>();

  for (const cloud of cloudDrafts) {
    if (
      options.deletedIds?.has(cloud.id) ||
      persistedDeletedIds.has(cloud.id)
    ) {
      continue;
    }
    const local = localById.get(cloud.id);
    const migratedAt = options.migratedUpdatedAtById?.get(cloud.id);
    const cloudSaved = cloudDraftToSavedDraft(cloud);
    if (migratedAt !== undefined && local) {
      if (local.updatedAt > migratedAt) {
        // User edited draft while migration was in flight: keep edits with new server revision
        mergedById.set(cloud.id, {
          ...local,
          revision: cloudSaved.revision,
          deviceLabel: cloudSaved.deviceLabel,
          cloudSynced: false,
        });
      } else {
        mergedById.set(cloud.id, cloudSaved);
      }
    } else if (local && local.cloudSynced === false) {
      // Preserve pending local edits so next push can sync or detect 409 conflict
      mergedById.set(cloud.id, local);
    } else {
      mergedById.set(cloud.id, cloudSaved);
    }
  }

  // Keep local drafts that have never been synced or have pending offline edits
  for (const local of currentStore.drafts) {
    if (
      mergedById.has(local.id) ||
      options.deletedIds?.has(local.id) ||
      persistedDeletedIds.has(local.id)
    ) {
      continue;
    }
    if (local.cloudSynced === false || local.revision === undefined) {
      mergedById.set(local.id, local);
    }
  }

  const nextDrafts = Array.from(mergedById.values())
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_SAVED_DRAFTS);

  const nextActiveId =
    currentStore.activeDraftId &&
    nextDrafts.some((d) => d.id === currentStore.activeDraftId)
      ? currentStore.activeDraftId
      : null;

  const nextStore: PostDraftStoreV2 = {
    version: 2,
    activeDraftId: nextActiveId,
    drafts: nextDrafts,
  };

  const storage = getSafeLocalStorage();
  if (storage) {
    persistV2Store(storage, v2Key, v1Key, nextStore);
  }

  const activeDraft = nextActiveId
    ? (nextDrafts.find((d) => d.id === nextActiveId) ?? null)
    : null;
  emitDraftSyncEvent({
    key: v1Key,
    draft: activeDraft,
    draftId: nextActiveId,
    drafts: nextDrafts,
    sourceId: options.sourceId,
  });

  return nextStore;
}

export interface ApplyCloudSnapshotResult {
  store: PostDraftStoreV2;
  draft: SavedPostDraft | null;
  hasNewerLocalEdits: boolean;
}

/**
 * Apply a single server draft snapshot to the local v2 store.
 * If `pushedUpdatedAt` is given and local edits are strictly newer, preserves the local
 * content while updating the server revision and flagging `hasNewerLocalEdits`.
 */
export function applyCloudDraftSnapshotToLocalStore(
  userId: string | null | undefined,
  cloudDraft: CloudPostDraftDto,
  options: {
    pushedUpdatedAt?: number;
    setActive?: boolean;
    sourceId?: string;
  } = {},
): ApplyCloudSnapshotResult {
  const v2Key = getPostDraftsV2StorageKey(userId);
  const v1Key = getPostDraftStorageKey(userId);
  if (!v2Key || !v1Key) {
    return {
      store: emptyDraftStore(),
      draft: null,
      hasNewerLocalEdits: false,
    };
  }

  const currentStore = readPostDraftList(userId);
  const existing =
    currentStore.drafts.find((item) => item.id === cloudDraft.id) ?? null;

  const hasNewerLocalEdits = Boolean(
    options.pushedUpdatedAt !== undefined &&
      existing &&
      existing.updatedAt > options.pushedUpdatedAt,
  );

  const cloudSaved = cloudDraftToSavedDraft(cloudDraft);
  const updatedEntry: SavedPostDraft =
    hasNewerLocalEdits && existing
      ? {
          ...existing,
          revision: cloudSaved.revision,
          deviceLabel: cloudSaved.deviceLabel,
          cloudSynced: false,
        }
      : cloudSaved;

  const nextDrafts = [
    updatedEntry,
    ...currentStore.drafts.filter((item) => item.id !== cloudDraft.id),
  ]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_SAVED_DRAFTS);

  const nextActiveId = options.setActive
    ? updatedEntry.id
    : currentStore.activeDraftId &&
        nextDrafts.some((d) => d.id === currentStore.activeDraftId)
      ? currentStore.activeDraftId
      : null;

  const nextStore: PostDraftStoreV2 = {
    version: 2,
    activeDraftId: nextActiveId,
    drafts: nextDrafts,
  };

  const storage = getSafeLocalStorage();
  if (storage) {
    persistV2Store(storage, v2Key, v1Key, nextStore);
  }

  const activeDraft = nextActiveId
    ? (nextDrafts.find((d) => d.id === nextActiveId) ?? null)
    : null;
  emitDraftSyncEvent({
    key: v1Key,
    draft: activeDraft,
    draftId: nextActiveId,
    drafts: nextDrafts,
    sourceId: options.sourceId,
  });

  return {
    store: nextStore,
    draft: updatedEntry,
    hasNewerLocalEdits,
  };
}

export interface SwitchActiveDraftResult {
  ok: boolean;
  draft: SavedPostDraft | null;
  store: PostDraftStoreV2;
}

/**
 * Switch the active draft slot in the v2 multi-draft store.
 * Pass draftId = null to start a fresh blank draft slot without deleting existing drafts.
 */
export function switchActivePostDraft(
  userId: string | null | undefined,
  draftId: string | null,
  sourceId?: string,
): SwitchActiveDraftResult {
  const v2Key = getPostDraftsV2StorageKey(userId);
  const v1Key = getPostDraftStorageKey(userId);
  if (!v2Key || !v1Key) {
    return { ok: false, draft: null, store: emptyDraftStore() };
  }

  const currentStore = readPostDraftList(userId);
  const target =
    draftId !== null
      ? (currentStore.drafts.find((item) => item.id === draftId) ?? null)
      : null;

  const nextStore: PostDraftStoreV2 = {
    version: 2,
    activeDraftId: target?.id ?? null,
    drafts: currentStore.drafts,
  };

  const storage = getSafeLocalStorage();
  const ok = storage ? persistV2Store(storage, v2Key, v1Key, nextStore) : false;

  emitDraftSyncEvent({
    key: v1Key,
    draft: target,
    draftId: target?.id ?? null,
    drafts: nextStore.drafts,
    sourceId,
  });

  return { ok, draft: target, store: nextStore };
}

export interface DeleteDraftFromListResult {
  ok: boolean;
  deletedActive: boolean;
  store: PostDraftStoreV2;
}

/**
 * Delete a single draft by ID from the per-user v2 multi-draft list.
 */
export function deletePostDraftFromList(
  userId: string | null | undefined,
  draftId: string,
  sourceId?: string,
): DeleteDraftFromListResult {
  const v2Key = getPostDraftsV2StorageKey(userId);
  const v1Key = getPostDraftStorageKey(userId);
  if (!v2Key || !v1Key) {
    return { ok: false, deletedActive: false, store: emptyDraftStore() };
  }

  const currentStore = readPostDraftList(userId);
  const nextDrafts = currentStore.drafts.filter((item) => item.id !== draftId);
  const deletedActive = currentStore.activeDraftId === draftId;
  const nextActiveId = deletedActive ? null : currentStore.activeDraftId;

  const nextStore: PostDraftStoreV2 = {
    version: 2,
    activeDraftId: nextActiveId,
    drafts: nextDrafts,
  };

  const storage = getSafeLocalStorage();
  const ok = storage ? persistV2Store(storage, v2Key, v1Key, nextStore) : false;

  const activeDraft = nextActiveId
    ? (nextDrafts.find((item) => item.id === nextActiveId) ?? null)
    : null;

  emitDraftSyncEvent({
    key: v1Key,
    draft: activeDraft,
    draftId: nextActiveId,
    drafts: nextDrafts,
    sourceId,
  });

  return { ok, deletedActive, store: nextStore };
}
