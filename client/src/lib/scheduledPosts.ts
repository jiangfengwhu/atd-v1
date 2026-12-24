export const MIN_SCHEDULE_LEAD_MS = 5 * 60 * 1000;
export const MAX_SCHEDULE_HORIZON_MS = 365 * 24 * 60 * 60 * 1000;

export interface SchedulePresetOption {
  id: string;
  label: string;
  getDate: (now?: Date) => Date;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function toDateTimeLocalValue(date: Date): string {
  const yyyy = date.getFullYear();
  const mm = pad2(date.getMonth() + 1);
  const dd = pad2(date.getDate());
  const hh = pad2(date.getHours());
  const min = pad2(date.getMinutes());
  return `${yyyy}-${mm}-${dd}T${hh}:${min}`;
}

export function isoToDateTimeLocalValue(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  return toDateTimeLocalValue(new Date(ms));
}

export function dateTimeLocalToIso(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = new Date(trimmed);
  const ms = parsed.getTime();
  if (!Number.isFinite(ms)) return null;
  return parsed.toISOString();
}

export function getDefaultScheduledDate(now = new Date()): Date {
  // Default to 1 hour later rounded up to next 5 minutes
  const targetMs = now.getTime() + 60 * 60 * 1000;
  const fiveMin = 5 * 60 * 1000;
  return new Date(Math.ceil(targetMs / fiveMin) * fiveMin);
}

export function getSchedulePresets(now = new Date()): SchedulePresetOption[] {
  const tonight = new Date(now);
  tonight.setHours(20, 0, 0, 0);
  if (tonight.getTime() < now.getTime() + MIN_SCHEDULE_LEAD_MS) {
    tonight.setDate(tonight.getDate() + 1);
  }

  const tomorrowMorning = new Date(now);
  tomorrowMorning.setDate(tomorrowMorning.getDate() + 1);
  tomorrowMorning.setHours(9, 0, 0, 0);

  return [
    {
      id: 'in-30m',
      label: '30 分钟后',
      getDate: (ref = new Date()) => new Date(ref.getTime() + 30 * 60 * 1000),
    },
    {
      id: 'in-1h',
      label: '1 小时后',
      getDate: (ref = new Date()) => new Date(ref.getTime() + 60 * 60 * 1000),
    },
    {
      id: 'tonight-20',
      label: tonight.getDate() === now.getDate() ? '今晚 20:00' : '明晚 20:00',
      getDate: () => new Date(tonight.getTime()),
    },
    {
      id: 'tomorrow-09',
      label: '明天 09:00',
      getDate: () => new Date(tomorrowMorning.getTime()),
    },
  ];
}

export function getLocalTimeZoneLabel(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const offsetMinutes = -new Date().getTimezoneOffset();
    const sign = offsetMinutes >= 0 ? '+' : '-';
    const absMin = Math.abs(offsetMinutes);
    const hh = Math.floor(absMin / 60);
    const mm = absMin % 60;
    const offsetStr =
      mm > 0 ? `UTC${sign}${hh}:${pad2(mm)}` : `UTC${sign}${hh}`;
    return tz ? `${tz} (${offsetStr})` : offsetStr;
  } catch {
    return '本地时间';
  }
}

export function validateClientScheduledAt(
  localInputValue: string,
  nowMs = Date.now(),
): { ok: true; iso: string } | { ok: false; error: string } {
  const iso = dateTimeLocalToIso(localInputValue);
  if (!iso) {
    return { ok: false, error: '请选择有效的发布日期和时间' };
  }
  const ms = Date.parse(iso);
  if (ms < nowMs + MIN_SCHEDULE_LEAD_MS) {
    return { ok: false, error: '定时发布时间必须晚于当前时间至少 5 分钟' };
  }
  if (ms > nowMs + MAX_SCHEDULE_HORIZON_MS) {
    return { ok: false, error: '定时发布时间不能超过未来 1 年' };
  }
  return { ok: true, iso };
}

export function formatScheduledLocalTime(
  iso: string,
  options?: { includeLocalSuffix?: boolean; now?: Date },
): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso;
  const date = new Date(ms);
  const now = options?.now ?? new Date();
  const suffix = options?.includeLocalSuffix === false ? '' : '（本地时间）';

  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  ).getTime();
  const startOfTarget = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
  ).getTime();
  const diffDays = Math.round((startOfTarget - startOfToday) / 86_400_000);
  const timeStr = `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;

  if (diffDays === 0) {
    return `今天 ${timeStr}${suffix}`;
  }
  if (diffDays === 1) {
    return `明天 ${timeStr}${suffix}`;
  }
  if (date.getFullYear() === now.getFullYear()) {
    return `${date.getMonth() + 1}月${date.getDate()}日 ${timeStr}${suffix}`;
  }
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日 ${timeStr}${suffix}`;
}
