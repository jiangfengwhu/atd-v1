import type { FeaturedTagItem } from '@/lib/api';

export const FEATURED_TAGS_UPDATED_EVENT = 'atd:featured-tags-updated';

export interface FeaturedTagsUpdatedEventDetail {
  userId?: string;
  featuredTags: FeaturedTagItem[];
}

export function emitFeaturedTagsUpdated(
  featuredTags: FeaturedTagItem[],
  userId?: string,
): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<FeaturedTagsUpdatedEventDetail>(
      FEATURED_TAGS_UPDATED_EVENT,
      {
        detail: { userId, featuredTags },
      },
    ),
  );
}
