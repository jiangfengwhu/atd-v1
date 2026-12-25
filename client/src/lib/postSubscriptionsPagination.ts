import type { PostSubscribedAccountItem } from '@/lib/api';

export const POST_SUBSCRIPTIONS_PAGE_SIZE = 50;

export interface SubscribedAccountsPageResult {
  accounts: PostSubscribedAccountItem[];
  total: number;
  exhausted: boolean;
}

/**
 * Merges a newly fetched page of subscribed accounts into the existing list,
 * deduplicating by account id while preserving order, and determines whether
 * pagination has reached the end.
 */
export function mergeSubscribedAccountsPage(
  existing: PostSubscribedAccountItem[],
  incoming: PostSubscribedAccountItem[],
  total: number,
): SubscribedAccountsPageResult {
  const normalizedTotal = Math.max(0, total);
  const seen = new Set(existing.map((item) => item.id));
  const merged = [...existing];
  let addedCount = 0;

  for (const item of incoming) {
    if (!item.id || seen.has(item.id)) continue;
    seen.add(item.id);
    merged.push(item);
    addedCount += 1;
  }

  const effectiveTotal = Math.max(normalizedTotal, merged.length);
  const exhausted =
    incoming.length === 0 ||
    addedCount === 0 ||
    merged.length >= effectiveTotal;

  return {
    accounts: merged,
    total: normalizedTotal,
    exhausted,
  };
}

/**
 * Removes an unsubscribed account from the loaded list and updates the total count
 * consistently so subsequent offset-based page loads remain aligned.
 */
export function removeSubscribedAccount(
  existing: PostSubscribedAccountItem[],
  total: number,
  userId: string,
): { accounts: PostSubscribedAccountItem[]; total: number } {
  const existed = existing.some((item) => item.id === userId);
  if (!existed) {
    return { accounts: existing, total: Math.max(0, total) };
  }
  const accounts = existing.filter((item) => item.id !== userId);
  const nextTotal = Math.max(accounts.length, Math.max(0, total - 1));
  return { accounts, total: nextTotal };
}
