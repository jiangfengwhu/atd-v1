import type { EndorsedAccountItem } from '@/lib/api';

export const ENDORSED_ACCOUNTS_UPDATED_EVENT = 'atd:endorsed-accounts-updated';

export interface EndorsedAccountsUpdatedEventDetail {
  userId?: string;
  endorsedAccounts: EndorsedAccountItem[];
}

export function emitEndorsedAccountsUpdated(
  endorsedAccounts: EndorsedAccountItem[],
  userId?: string,
): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<EndorsedAccountsUpdatedEventDetail>(
      ENDORSED_ACCOUNTS_UPDATED_EVENT,
      {
        detail: { userId, endorsedAccounts },
      },
    ),
  );
}
