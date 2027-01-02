import type { DmPolicy } from '@/lib/apiTypes';

export const DM_PRIVACY_UPDATED_EVENT = 'atd:dm-privacy-updated';

export interface DmPrivacyOptionMeta {
  value: DmPolicy;
  label: string;
  description: string;
}

export const DM_PRIVACY_OPTIONS: readonly DmPrivacyOptionMeta[] = [
  {
    value: 'everyone',
    label: '所有人',
    description: '允许所有社区成员向你发起私信或分享动态',
  },
  {
    value: 'following',
    label: '仅我关注的人',
    description: '仅允许你已关注的用户向你发送私信或分享动态',
  },
  {
    value: 'none',
    label: '不允许任何人',
    description: '暂停接收所有新的私信与动态分享，历史记录保留可读',
  },
] as const;

export const DM_READ_RECEIPTS_DESCRIPTION =
  '关闭后，对方无法看到你的已读状态，你也将无法查看对方的已读状态。开启或关闭会立即作用于全部历史与未来会话，不影响未读提醒。';

export interface DmPrivacyState {
  dmPolicy: DmPolicy;
  dmReadReceipts: boolean;
}

export interface ExecuteDmReadReceiptsToggleParams {
  currentDmReadReceipts: boolean;
  currentThreadReadReceiptsEnabled: boolean;
  setDmReadReceipts: (value: boolean) => void;
  setThreadReadReceiptsEnabled: (value: boolean) => void;
  updatePrivacy: (nextValue: boolean) => Promise<DmPrivacyState>;
  onBeforeRequest?: () => void;
  onSuccess?: (res: DmPrivacyState) => void;
  onError?: (err: unknown) => void;
  onFinally?: () => void;
}

export async function executeDmReadReceiptsToggle({
  currentDmReadReceipts,
  currentThreadReadReceiptsEnabled,
  setDmReadReceipts,
  setThreadReadReceiptsEnabled,
  updatePrivacy,
  onBeforeRequest,
  onSuccess,
  onError,
  onFinally,
}: ExecuteDmReadReceiptsToggleParams): Promise<boolean> {
  const nextValue = !currentDmReadReceipts;
  const previousValue = currentDmReadReceipts;
  const previousThreadReadReceiptsEnabled = currentThreadReadReceiptsEnabled;
  setDmReadReceipts(nextValue);
  if (!nextValue) {
    setThreadReadReceiptsEnabled(false);
  }
  onBeforeRequest?.();
  try {
    const res = await updatePrivacy(nextValue);
    setDmReadReceipts(res.dmReadReceipts);
    if (!res.dmReadReceipts) {
      setThreadReadReceiptsEnabled(false);
    }
    onSuccess?.(res);
    return true;
  } catch (err) {
    setDmReadReceipts(previousValue);
    setThreadReadReceiptsEnabled(previousThreadReadReceiptsEnabled);
    onError?.(err);
    return false;
  } finally {
    onFinally?.();
  }
}

export interface DmPrivacyUpdatedDetail extends DmPrivacyState {
  userId?: string | null;
}

export function broadcastDmPrivacyUpdated(
  detail: DmPrivacyUpdatedDetail,
): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(
      new CustomEvent<DmPrivacyUpdatedDetail>(DM_PRIVACY_UPDATED_EVENT, {
        detail,
      }),
    );
  } catch {
    // ignore event dispatch errors in restricted environments
  }
}

export function subscribeDmPrivacyUpdated(
  userId: string | null | undefined,
  listener: (detail: DmPrivacyUpdatedDetail) => void,
): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }
  const handleEvent = (ev: Event) => {
    const detail = (ev as CustomEvent<DmPrivacyUpdatedDetail>).detail;
    if (!detail) return;
    if (detail.userId && userId && detail.userId !== userId) return;
    listener(detail);
  };
  window.addEventListener(DM_PRIVACY_UPDATED_EVENT, handleEvent);
  return () => {
    window.removeEventListener(DM_PRIVACY_UPDATED_EVENT, handleEvent);
  };
}
