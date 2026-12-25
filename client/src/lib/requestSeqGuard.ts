export function resolveFeedFilterResetHandler(
  activeListId: string,
  handlers: {
    clearFeedFiltersPreserveList: () => void;
    resetAllFilters: () => void;
  },
): () => void {
  return activeListId
    ? handlers.clearFeedFiltersPreserveList
    : handlers.resetAllFilters;
}

export function isLatestActiveRequest(
  currentSeq: number,
  requestSeq: number,
  isActive: boolean,
): boolean {
  return isActive && currentSeq === requestSeq;
}
