import type { SavedSearchItem } from '@/lib/api';

type Listener = () => void;

export interface SavedSearchesSnapshot {
  items: SavedSearchItem[];
  loading: boolean;
  error: string | null;
}

export interface SavedSearchesStore {
  getSnapshot: () => SavedSearchesSnapshot;
  setState: (
    updater:
      | Partial<SavedSearchesSnapshot>
      | ((prev: SavedSearchesSnapshot) => SavedSearchesSnapshot),
  ) => void;
  setItems: (
    updater:
      | SavedSearchItem[]
      | ((prev: SavedSearchItem[]) => SavedSearchItem[]),
  ) => void;
  reset: () => void;
  subscribe: (listener: Listener) => () => void;
}

const EMPTY_SNAPSHOT: SavedSearchesSnapshot = {
  items: [],
  loading: false,
  error: null,
};

/**
 * Lightweight external store for authenticated user's saved searches.
 * Allows FeedSearchBox to load and display saved searches on demand without
 * triggering re-renders in CommunityPage or DiscoverSidebar when no active
 * search filter is applied.
 */
export function createSavedSearchesStore(): SavedSearchesStore {
  let snapshot: SavedSearchesSnapshot = EMPTY_SNAPSHOT;
  const listeners = new Set<Listener>();

  const emit = () => {
    for (const listener of listeners) {
      listener();
    }
  };

  const setSnapshot = (next: SavedSearchesSnapshot) => {
    if (
      snapshot.items === next.items &&
      snapshot.loading === next.loading &&
      snapshot.error === next.error
    ) {
      return;
    }
    snapshot = next;
    emit();
  };

  return {
    getSnapshot: () => snapshot,
    setState: (updater) => {
      const next =
        typeof updater === 'function'
          ? updater(snapshot)
          : { ...snapshot, ...updater };
      setSnapshot(next);
    },
    setItems: (updater) => {
      const nextItems =
        typeof updater === 'function' ? updater(snapshot.items) : updater;
      if (nextItems === snapshot.items) {
        return;
      }
      setSnapshot({ ...snapshot, items: nextItems });
    },
    reset: () => {
      if (
        snapshot.items.length === 0 &&
        !snapshot.loading &&
        snapshot.error === null
      ) {
        return;
      }
      snapshot = EMPTY_SNAPSHOT;
      emit();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
