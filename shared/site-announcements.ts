export type SiteAnnouncementTone = 'info' | 'warning' | 'success' | 'danger';

export type SiteAnnouncementStatus =
  'active' | 'scheduled' | 'expired' | 'draft';

export const SITE_ANNOUNCEMENT_TONES: readonly SiteAnnouncementTone[] = [
  'info',
  'warning',
  'success',
  'danger',
] as const;

export const SITE_ANNOUNCEMENT_STATUSES: readonly SiteAnnouncementStatus[] = [
  'active',
  'scheduled',
  'expired',
  'draft',
] as const;

export const SITE_ANNOUNCEMENT_TONE_LABELS: Record<
  SiteAnnouncementTone,
  string
> = {
  info: '通知',
  warning: '提醒',
  success: '更新',
  danger: '重要',
};

export const SITE_ANNOUNCEMENT_STATUS_LABELS: Record<
  SiteAnnouncementStatus,
  string
> = {
  active: '生效中',
  scheduled: '待生效',
  expired: '已过期',
  draft: '草稿',
};

export const SITE_ANNOUNCEMENT_TITLE_MAX_LENGTH = 120;
export const SITE_ANNOUNCEMENT_CONTENT_MAX_LENGTH = 2000;

export function isValidAnnouncementTone(
  value: unknown,
): value is SiteAnnouncementTone {
  return (
    typeof value === 'string' &&
    (SITE_ANNOUNCEMENT_TONES as readonly string[]).includes(value)
  );
}

export function normalizeAnnouncementTone(
  value: unknown,
): SiteAnnouncementTone {
  return isValidAnnouncementTone(value) ? value : 'info';
}

export function isValidAnnouncementStatus(
  value: unknown,
): value is SiteAnnouncementStatus {
  return (
    typeof value === 'string' &&
    (SITE_ANNOUNCEMENT_STATUSES as readonly string[]).includes(value)
  );
}

export function computeAnnouncementStatus(
  announcement: {
    isPublished: boolean;
    startsAt: string | null;
    endsAt: string | null;
  },
  nowMs: number = Date.now(),
): SiteAnnouncementStatus {
  if (!announcement.isPublished) {
    return 'draft';
  }
  if (announcement.startsAt) {
    const startMs = Date.parse(announcement.startsAt);
    if (!Number.isNaN(startMs) && startMs > nowMs) {
      return 'scheduled';
    }
  }
  if (announcement.endsAt) {
    const endMs = Date.parse(announcement.endsAt);
    if (!Number.isNaN(endMs) && endMs <= nowMs) {
      return 'expired';
    }
  }
  return 'active';
}

export interface ValidatedAnnouncementInput {
  title: string;
  content: string;
  tone: SiteAnnouncementTone;
  startsAt: string | null;
  endsAt: string | null;
  isPublished: boolean;
  resetDismissals: boolean;
}

export type AnnouncementValidationResult =
  { ok: true; data: ValidatedAnnouncementInput } | { ok: false; error: string };

function parseOptionalIsoTimestamp(
  raw: unknown,
  fieldLabel: string,
): { ok: true; value: string | null } | { ok: false; error: string } {
  if (raw === undefined || raw === null) {
    return { ok: true, value: null };
  }
  if (typeof raw !== 'string') {
    return { ok: false, error: `${fieldLabel}格式无效` };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: true, value: null };
  }
  const parsedMs = Date.parse(trimmed);
  if (Number.isNaN(parsedMs)) {
    return { ok: false, error: `${fieldLabel}格式无效` };
  }
  return { ok: true, value: new Date(parsedMs).toISOString() };
}

export function validateAnnouncementPayload(
  raw: unknown,
  options?: { defaultIsPublished?: boolean },
): AnnouncementValidationResult {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: '请求体格式错误' };
  }

  const input = raw as Record<string, unknown>;

  let title = '';
  if (input.title !== undefined && input.title !== null) {
    if (typeof input.title !== 'string') {
      return { ok: false, error: '公告标题格式无效' };
    }
    title = input.title.trim();
    if (title.length > SITE_ANNOUNCEMENT_TITLE_MAX_LENGTH) {
      return {
        ok: false,
        error: `公告标题长度不能超过 ${SITE_ANNOUNCEMENT_TITLE_MAX_LENGTH} 个字符`,
      };
    }
  }

  if (typeof input.content !== 'string') {
    return { ok: false, error: '公告正文不能为空' };
  }
  const content = input.content.trim();
  if (content.length < 1) {
    return { ok: false, error: '公告正文不能为空' };
  }
  if (content.length > SITE_ANNOUNCEMENT_CONTENT_MAX_LENGTH) {
    return {
      ok: false,
      error: `公告正文长度不能超过 ${SITE_ANNOUNCEMENT_CONTENT_MAX_LENGTH} 个字符`,
    };
  }

  let tone: SiteAnnouncementTone = 'info';
  if (input.tone !== undefined && input.tone !== null && input.tone !== '') {
    if (!isValidAnnouncementTone(input.tone)) {
      return {
        ok: false,
        error: '提醒级别无效，仅支持 info、warning、success、danger',
      };
    }
    tone = input.tone;
  }

  const startsResult = parseOptionalIsoTimestamp(
    input.startsAt,
    '生效开始时间',
  );
  if (!startsResult.ok) {
    return startsResult;
  }

  const endsResult = parseOptionalIsoTimestamp(input.endsAt, '生效结束时间');
  if (!endsResult.ok) {
    return endsResult;
  }

  if (startsResult.value && endsResult.value) {
    if (Date.parse(endsResult.value) <= Date.parse(startsResult.value)) {
      return { ok: false, error: '结束时间必须晚于开始时间' };
    }
  }

  let isPublished = options?.defaultIsPublished ?? true;
  if (input.isPublished !== undefined) {
    if (typeof input.isPublished !== 'boolean') {
      return { ok: false, error: '发布状态参数无效' };
    }
    isPublished = input.isPublished;
  }

  let resetDismissals = false;
  if (input.resetDismissals !== undefined) {
    if (typeof input.resetDismissals !== 'boolean') {
      return { ok: false, error: '重置已读状态参数无效' };
    }
    resetDismissals = input.resetDismissals;
  }

  return {
    ok: true,
    data: {
      title,
      content,
      tone,
      startsAt: startsResult.value,
      endsAt: endsResult.value,
      isPublished,
      resetDismissals,
    },
  };
}
