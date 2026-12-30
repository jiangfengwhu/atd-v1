import type { SiteAnnouncementTone } from '@shared/site-announcements';
import { requestJson } from '@/lib/apiClient';

export interface SiteAnnouncementItem {
  id: string;
  title: string;
  content: string;
  tone: SiteAnnouncementTone;
  startsAt: string | null;
  endsAt: string | null;
  createdAt: string;
  updatedAt: string;
  dismissed: boolean;
}

export const getSiteAnnouncements = () =>
  requestJson<{ announcements: SiteAnnouncementItem[] }>('/api/announcements', {
    skipUnauthorizedEvent: true,
  });

export const dismissSiteAnnouncement = (id: string) =>
  requestJson<{ ok: true; id: string; dismissed: true }>(
    `/api/announcements/${encodeURIComponent(id)}/dismiss`,
    {
      method: 'POST',
      skipUnauthorizedEvent: true,
    },
  );
