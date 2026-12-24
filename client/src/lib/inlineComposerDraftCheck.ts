export const POST_DRAFT_V1_STORAGE_PREFIX = 'dev-community:post-draft:v1';
export const POST_DRAFTS_V2_STORAGE_PREFIX = 'dev-community:post-drafts:v2';
export const POST_DRAFT_SYNC_EVENT = 'atd:post-draft-updated';

export interface ComposerInitialHandoff {
  files?: File[];
  fileSource?: 'drop' | 'paste';
  text?: string;
}

/**
 * Lightweight localStorage check to detect whether the current user has an
 * active or saved inline composer draft without importing `draftStorage.ts`.
 */
export function hasLocalInlineComposerDraft(userId?: string | null): boolean {
  const cleanUserId = (userId ?? '').trim();
  if (!cleanUserId || typeof window === 'undefined') {
    return false;
  }

  let storage: Storage | null = null;
  try {
    storage = window.localStorage ?? null;
  } catch {
    return false;
  }
  if (!storage) return false;

  const v2Key = `${POST_DRAFTS_V2_STORAGE_PREFIX}:${cleanUserId}`;
  try {
    const rawV2 = storage.getItem(v2Key);
    if (rawV2 !== null) {
      const trimmed = rawV2.trim();
      if (!trimmed) return false;
      const parsed: unknown = JSON.parse(trimmed);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return false;
      }
      const record = parsed as { drafts?: unknown };
      return Array.isArray(record.drafts) && record.drafts.length > 0;
    }
  } catch {
    return false;
  }

  const v1Key = `${POST_DRAFT_V1_STORAGE_PREFIX}:${cleanUserId}:default`;
  try {
    const rawV1 = storage.getItem(v1Key);
    if (rawV1 === null) return false;
    const trimmed = rawV1.trim();
    if (!trimmed) return false;
    const parsed: unknown = JSON.parse(trimmed);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return false;
    }
    return Object.keys(parsed as Record<string, unknown>).length > 0;
  } catch {
    return false;
  }
}
