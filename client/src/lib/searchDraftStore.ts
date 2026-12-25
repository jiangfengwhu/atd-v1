type Listener = () => void;

export interface SearchDraftStore {
  getSnapshot: () => string;
  setDraft: (value: string) => void;
  subscribe: (listener: Listener) => () => void;
}

/**
 * Lightweight external store for feed search input drafts.
 * Keeps desktop and mobile search boxes synchronized without lifting
 * keystroke state into CommunityPage.
 */
export function createSearchDraftStore(initialValue = ''): SearchDraftStore {
  let value = initialValue;
  const listeners = new Set<Listener>();

  return {
    getSnapshot: () => value,
    setDraft: (next: string) => {
      if (Object.is(value, next)) {
        return;
      }
      value = next;
      for (const listener of listeners) {
        listener();
      }
    },
    subscribe: (listener: Listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
