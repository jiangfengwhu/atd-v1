import type { SiteAnnouncementItem } from '@/lib/announcementsApi';

export const GUEST_DISMISSED_ANNOUNCEMENTS_STORAGE_KEY =
  'atd_dismissed_site_announcements_v1';
const MAX_STORED_GUEST_DISMISSED_IDS = 100;

export function getGuestDismissedAnnouncementIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(
      GUEST_DISMISSED_ANNOUNCEMENTS_STORAGE_KEY,
    );
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const unique = new Set<string>();
    for (const item of parsed) {
      if (typeof item === 'string' && item.trim()) {
        unique.add(item.trim());
      }
    }
    return Array.from(unique).slice(-MAX_STORED_GUEST_DISMISSED_IDS);
  } catch {
    return [];
  }
}

export function saveGuestDismissedAnnouncementIds(ids: string[]): string[] {
  const unique = Array.from(
    new Set(ids.filter((id) => typeof id === 'string' && id.trim().length > 0)),
  ).slice(-MAX_STORED_GUEST_DISMISSED_IDS);

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        GUEST_DISMISSED_ANNOUNCEMENTS_STORAGE_KEY,
        JSON.stringify(unique),
      );
    } catch {
      // Ignore storage quota or private-mode errors
    }
  }

  return unique;
}

export function addGuestDismissedAnnouncementId(id: string): string[] {
  const trimmed = id.trim();
  if (!trimmed) return getGuestDismissedAnnouncementIds();
  const current = getGuestDismissedAnnouncementIds();
  if (current.includes(trimmed)) {
    return current;
  }
  return saveGuestDismissedAnnouncementIds([...current, trimmed]);
}

export function filterVisibleAnnouncements(
  announcements: readonly SiteAnnouncementItem[],
  options: {
    isAuthenticated: boolean;
    guestDismissedIds: readonly string[];
  },
): SiteAnnouncementItem[] {
  if (announcements.length === 0) return [];
  if (options.isAuthenticated) {
    return announcements.filter((item) => !item.dismissed);
  }
  const dismissedSet = new Set(options.guestDismissedIds);
  return announcements.filter((item) => !dismissedSet.has(item.id));
}

export function normalizeAnnouncementPlainText(content: string): string {
  return content.replace(/\r\n?/g, '\n').trim();
}

export interface SiteAnnouncementsSyncOptions {
  authLoaded: boolean;
  currentUserId: string | null;
  getGuestDismissedIds: () => string[];
  onGuestDismissedIds: (ids: string[]) => void;
  fetchAnnouncements: () => Promise<{ announcements?: SiteAnnouncementItem[] }>;
  onAnnouncements: (announcements: SiteAnnouncementItem[]) => void;
}

export function startSiteAnnouncementsSync(
  options: SiteAnnouncementsSyncOptions,
): (() => void) | undefined {
  if (!options.authLoaded) return undefined;
  let cancelled = false;
  if (!options.currentUserId) {
    options.onGuestDismissedIds(options.getGuestDismissedIds());
  }
  options
    .fetchAnnouncements()
    .then((res) => {
      if (cancelled) return;
      options.onAnnouncements(
        Array.isArray(res.announcements) ? res.announcements : [],
      );
    })
    .catch(() => {
      // Non-blocking: silently ignore announcement fetch errors so feed never stalls
    });
  return () => {
    cancelled = true;
  };
}
