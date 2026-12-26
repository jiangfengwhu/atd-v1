import type { PostDraftInput } from '@shared/post-drafts';
import { requestJson } from '@/lib/apiClient';
import type { CloudPostDraftDto } from '@/lib/apiTypes';

export const listDrafts = () =>
  requestJson<{
    drafts: CloudPostDraftDto[];
    total: number;
    maxLimit: number;
  }>('/api/drafts', { skipUnauthorizedEvent: true });

export const createDraft = (body: {
  id?: string;
  payload: PostDraftInput;
  deviceLabel?: string;
}) =>
  requestJson<{
    ok: true;
    draft: CloudPostDraftDto;
    maxLimit: number;
  }>('/api/drafts', {
    method: 'POST',
    body: JSON.stringify(body),
    skipUnauthorizedEvent: true,
  });

export const updateDraft = (
  id: string,
  body: {
    payload: PostDraftInput;
    expectedRevision: number;
    deviceLabel?: string;
  },
) =>
  requestJson<{
    ok: true;
    draft: CloudPostDraftDto;
  }>(`/api/drafts/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(body),
    skipUnauthorizedEvent: true,
  });

export const migrateDrafts = (body: {
  drafts: Array<{
    id?: string;
    payload: PostDraftInput;
    updatedAt?: number;
    deviceLabel?: string;
  }>;
  deviceLabel?: string;
}) =>
  requestJson<{
    ok: true;
    importedCount: number;
    skippedCount: number;
    drafts: CloudPostDraftDto[];
    total: number;
    maxLimit: number;
  }>('/api/drafts/migrate', {
    method: 'POST',
    body: JSON.stringify(body),
    skipUnauthorizedEvent: true,
  });

export const deleteDraft = (id: string) =>
  requestJson<{ ok: true; id: string }>(
    `/api/drafts/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      skipUnauthorizedEvent: true,
    },
  );
