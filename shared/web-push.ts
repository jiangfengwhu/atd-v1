export type PushAlertKey =
  | 'dm'
  | 'mention'
  | 'comment'
  | 'new_post'
  | 'poll'
  | 'post_edit'
  | 'report_resolved'
  | 'security_new_device_login'
  | 'follow'
  | 'like'
  | 'repost'
  | 'quote';

export const PUSH_ALERT_KEYS: readonly PushAlertKey[] = [
  'dm',
  'mention',
  'comment',
  'new_post',
  'poll',
  'post_edit',
  'report_resolved',
  'security_new_device_login',
  'follow',
  'like',
  'repost',
  'quote',
] as const;

export type PushAlerts = Record<PushAlertKey, boolean>;

export const DEFAULT_PUSH_ALERTS: PushAlerts = {
  dm: true,
  mention: true,
  comment: true,
  new_post: true,
  poll: true,
  post_edit: true,
  report_resolved: true,
  security_new_device_login: true,
  follow: true,
  like: false,
  repost: false,
  quote: true,
};

export interface PushSubscriptionItem {
  id: string;
  endpoint: string;
  alerts: PushAlerts;
  createdAt: string;
  updatedAt: string;
}

export interface PushSubscriptionStatusResponse {
  supported: boolean;
  vapidPublicKey: string | null;
  subscription: PushSubscriptionItem | null;
  subscriptionCount: number;
  defaultAlerts: PushAlerts;
}

export function isPushAlertKey(value: unknown): value is PushAlertKey {
  return (
    typeof value === 'string' &&
    (PUSH_ALERT_KEYS as readonly string[]).includes(value)
  );
}

export function normalizePushAlerts(
  input: unknown,
  fallback: PushAlerts = DEFAULT_PUSH_ALERTS,
): PushAlerts {
  const base: PushAlerts = { ...fallback };
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return base;
  }
  const record = input as Record<string, unknown>;
  for (const key of PUSH_ALERT_KEYS) {
    if (typeof record[key] === 'boolean') {
      base[key] = record[key];
    }
  }
  return base;
}

export function parsePushAlertsJson(
  raw: string | null | undefined,
  fallback: PushAlerts = DEFAULT_PUSH_ALERTS,
): PushAlerts {
  if (!raw) {
    return { ...fallback };
  }
  try {
    return normalizePushAlerts(JSON.parse(raw), fallback);
  } catch {
    return { ...fallback };
  }
}

export function validatePushAlertsPatch(
  input: unknown,
): { ok: true; patch: Partial<PushAlerts> } | { ok: false; error: string } {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, error: '推送告警开关参数无效' };
  }
  const record = input as Record<string, unknown>;
  const patch: Partial<PushAlerts> = {};
  let hasValidField = false;
  for (const [key, value] of Object.entries(record)) {
    if (!isPushAlertKey(key)) {
      return { ok: false, error: `未知的推送告警类型：${key}` };
    }
    if (typeof value !== 'boolean') {
      return { ok: false, error: `推送告警开关 ${key} 必须为布尔值` };
    }
    patch[key] = value;
    hasValidField = true;
  }
  if (!hasValidField) {
    return { ok: false, error: '请至少提供一个推送告警开关字段' };
  }
  return { ok: true, patch };
}

export function notificationTypeToPushAlertKey(
  type:
    | 'like'
    | 'comment'
    | 'mention'
    | 'repost'
    | 'quote'
    | 'follow'
    | 'follow_request'
    | 'new_post'
    | 'poll'
    | 'post_edit'
    | 'report_resolved'
    | 'security_new_device_login',
): PushAlertKey {
  if (type === 'follow_request') {
    return 'follow';
  }
  return type;
}
