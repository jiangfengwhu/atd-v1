export interface PostImageFocus {
  x: number;
  y: number;
}

export type SanitizeImageFocusResult =
  | { ok: true; focus: PostImageFocus | undefined }
  | { ok: false; error: string };

const FOCUS_PRECISION = 10000;
const FOCUS_EPSILON = 0.0005;

function normalizeZero(value: number): number {
  return Object.is(value, -0) || Math.abs(value) < 1e-9 ? 0 : value;
}

export function roundImageFocusValue(value: number): number {
  return normalizeZero(Math.round(value * FOCUS_PRECISION) / FOCUS_PRECISION);
}

export function clampImageFocusValue(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const clamped = Math.max(-1, Math.min(1, value));
  return roundImageFocusValue(clamped);
}

export function sanitizeImageFocus(raw: unknown): SanitizeImageFocusResult {
  if (raw === undefined || raw === null) {
    return { ok: true, focus: undefined };
  }
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: '图片焦点坐标格式无效' };
  }
  const rec = raw as { x?: unknown; y?: unknown };
  if (typeof rec.x !== 'number' || typeof rec.y !== 'number') {
    return { ok: false, error: '图片焦点坐标 x、y 必须为有效数值' };
  }
  if (!Number.isFinite(rec.x) || !Number.isFinite(rec.y)) {
    return { ok: false, error: '图片焦点坐标 x、y 必须为有限数值' };
  }
  if (rec.x < -1 || rec.x > 1 || rec.y < -1 || rec.y > 1) {
    return { ok: false, error: '图片焦点坐标 x、y 必须在 [-1, 1] 范围内' };
  }
  return {
    ok: true,
    focus: {
      x: roundImageFocusValue(rec.x),
      y: roundImageFocusValue(rec.y),
    },
  };
}

export function normalizeImageFocus(raw: unknown): PostImageFocus | undefined {
  const res = sanitizeImageFocus(raw);
  return res.ok ? res.focus : undefined;
}

export function isDefaultImageFocus(
  focus: PostImageFocus | null | undefined,
): boolean {
  if (!focus) return true;
  if (!Number.isFinite(focus.x) || !Number.isFinite(focus.y)) return true;
  return Math.abs(focus.x) < FOCUS_EPSILON && Math.abs(focus.y) < FOCUS_EPSILON;
}

export function hasCustomImageFocus(
  focus: PostImageFocus | null | undefined,
): boolean {
  return !isDefaultImageFocus(focus);
}

export function imageFocusToPercent(focus: PostImageFocus | null | undefined): {
  xPercent: number;
  yPercent: number;
} {
  if (!focus || !Number.isFinite(focus.x) || !Number.isFinite(focus.y)) {
    return { xPercent: 50, yPercent: 50 };
  }
  const x = clampImageFocusValue(focus.x);
  const y = clampImageFocusValue(focus.y);
  const xPercent = normalizeZero(Math.round(((x + 1) / 2) * 10000) / 100);
  const yPercent = normalizeZero(Math.round(((1 - y) / 2) * 10000) / 100);
  return { xPercent, yPercent };
}

export function imageFocusToObjectPosition(
  focus: PostImageFocus | null | undefined,
): string {
  const { xPercent, yPercent } = imageFocusToPercent(focus);
  return `${xPercent}% ${yPercent}%`;
}

export function pointerRatioToImageFocus(
  ratioX: number,
  ratioY: number,
): PostImageFocus {
  const x = clampImageFocusValue(ratioX * 2 - 1);
  const y = clampImageFocusValue(1 - ratioY * 2);
  return { x, y };
}

export function areImageFocusEqual(
  a: PostImageFocus | null | undefined,
  b: PostImageFocus | null | undefined,
): boolean {
  const normA = isDefaultImageFocus(a) ? null : normalizeImageFocus(a);
  const normB = isDefaultImageFocus(b) ? null : normalizeImageFocus(b);
  if (!normA && !normB) return true;
  if (!normA || !normB) return false;
  return (
    Math.abs(normA.x - normB.x) < FOCUS_EPSILON &&
    Math.abs(normA.y - normB.y) < FOCUS_EPSILON
  );
}
