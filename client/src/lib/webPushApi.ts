import { requestJson } from '@/lib/apiClient';
import type {
  PushAlerts,
  PushSubscriptionItem,
  PushSubscriptionStatusResponse,
} from '@/lib/apiTypes';

export const getPushSubscription = (endpoint?: string) => {
  const qs = endpoint ? `?endpoint=${encodeURIComponent(endpoint)}` : '';
  return requestJson<PushSubscriptionStatusResponse>(
    `/api/notifications/push-subscription${qs}`,
  );
};

export const savePushSubscription = (payload: {
  endpoint: string;
  keys: { p256dh: string; auth: string };
  alerts?: Partial<PushAlerts>;
}) =>
  requestJson<{ ok: true; subscription: PushSubscriptionItem }>(
    '/api/notifications/push-subscription',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );

export const updatePushSubscriptionAlerts = (payload: {
  endpoint: string;
  alerts: Partial<PushAlerts>;
}) =>
  requestJson<{ ok: true; subscription: PushSubscriptionItem }>(
    '/api/notifications/push-subscription',
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    },
  );

export const deletePushSubscription = (endpoint: string) =>
  requestJson<{ ok: true; deleted: boolean }>(
    '/api/notifications/push-subscription',
    {
      method: 'DELETE',
      body: JSON.stringify({ endpoint }),
    },
  );
