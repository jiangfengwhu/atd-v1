export type MediaDisplayMode = 'hide_sensitive' | 'show_all' | 'hide_all';

export type PostSelfLabel = 'spoiler' | 'nudity' | 'sexual' | 'graphic_media';
export type LabelPreferenceAction = 'show' | 'warn' | 'hide';
export type LabelPreferences = Record<PostSelfLabel, LabelPreferenceAction>;

export interface PostSelfLabelDefinition {
  key: PostSelfLabel;
  label: string;
  shortLabel: string;
  description: string;
  defaultAction: LabelPreferenceAction;
  isMediaSensitive: boolean;
}

export const POST_SELF_LABEL_DEFINITIONS: ReadonlyArray<PostSelfLabelDefinition> =
  [
    {
      key: 'spoiler',
      label: '剧透内容',
      shortLabel: '剧透',
      description: '影视、游戏、赛事等可能影响他人体验的剧情透露。',
      defaultAction: 'warn',
      isMediaSensitive: false,
    },
    {
      key: 'nudity',
      label: '非色情裸露',
      shortLabel: '裸露',
      description: '艺术、科普或日常场景中的轻微裸露画面。',
      defaultAction: 'warn',
      isMediaSensitive: true,
    },
    {
      key: 'sexual',
      label: '成人性内容',
      shortLabel: '成人内容',
      description: '具有明显性暗示或仅限成年人浏览的图文内容。',
      defaultAction: 'warn',
      isMediaSensitive: true,
    },
    {
      key: 'graphic_media',
      label: '血腥 / 暴力画面',
      shortLabel: '血腥暴力',
      description: '可能引起强烈不适的伤口、事故、暴力或惊悚画面。',
      defaultAction: 'warn',
      isMediaSensitive: true,
    },
  ];

export const POST_SELF_LABEL_KEYS: ReadonlyArray<PostSelfLabel> =
  POST_SELF_LABEL_DEFINITIONS.map((item) => item.key);

export const MAX_POST_SELF_LABELS = POST_SELF_LABEL_KEYS.length;

const POST_SELF_LABEL_MAP: Readonly<
  Record<PostSelfLabel, PostSelfLabelDefinition>
> = Object.fromEntries(
  POST_SELF_LABEL_DEFINITIONS.map((item) => [item.key, item]),
) as Readonly<Record<PostSelfLabel, PostSelfLabelDefinition>>;

const LABEL_ACTION_SEVERITY: Readonly<Record<LabelPreferenceAction, number>> = {
  show: 0,
  warn: 1,
  hide: 2,
};

export const DEFAULT_MEDIA_DISPLAY_MODE: MediaDisplayMode = 'hide_sensitive';
export const DEFAULT_ALWAYS_EXPAND_CW = false;
export const DEFAULT_CONFIRM_BEFORE_UNFOLLOW = false;
export const DEFAULT_CONFIRM_BEFORE_REPOST = false;
export const DEFAULT_LABEL_PREFERENCES: LabelPreferences = {
  spoiler: 'warn',
  nudity: 'warn',
  sexual: 'warn',
  graphic_media: 'warn',
};

export function isValidMediaDisplayMode(
  value: unknown,
): value is MediaDisplayMode {
  return (
    value === 'hide_sensitive' || value === 'show_all' || value === 'hide_all'
  );
}

export function normalizeMediaDisplayMode(value: unknown): MediaDisplayMode {
  return isValidMediaDisplayMode(value) ? value : DEFAULT_MEDIA_DISPLAY_MODE;
}

export function isValidPostSelfLabel(value: unknown): value is PostSelfLabel {
  return typeof value === 'string' && Object.hasOwn(POST_SELF_LABEL_MAP, value);
}

export function isValidLabelPreferenceAction(
  value: unknown,
): value is LabelPreferenceAction {
  return value === 'show' || value === 'warn' || value === 'hide';
}

export function getPostSelfLabelDefinition(
  label: PostSelfLabel,
): PostSelfLabelDefinition {
  return POST_SELF_LABEL_MAP[label];
}

export function isMediaSensitiveSelfLabel(label: PostSelfLabel): boolean {
  return POST_SELF_LABEL_MAP[label].isMediaSensitive;
}

export function hasMediaSensitiveSelfLabel(
  labels: readonly PostSelfLabel[] | null | undefined,
): boolean {
  if (!Array.isArray(labels) || labels.length === 0) return false;
  return labels.some(
    (label) => isValidPostSelfLabel(label) && isMediaSensitiveSelfLabel(label),
  );
}

export function normalizePostSelfLabels(raw: unknown): PostSelfLabel[] {
  if (!Array.isArray(raw) || raw.length === 0) return [];
  const seen = new Set<PostSelfLabel>();
  const out: PostSelfLabel[] = [];
  for (const item of raw) {
    if (!isValidPostSelfLabel(item) || seen.has(item)) continue;
    seen.add(item);
    out.push(item);
    if (out.length >= MAX_POST_SELF_LABELS) break;
  }
  return out;
}

export function parsePostSelfLabelsJson(
  raw: string | null | undefined,
): PostSelfLabel[] {
  if (typeof raw !== 'string' || !raw.trim()) return [];
  try {
    return normalizePostSelfLabels(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function areLabelPreferencesEqual(
  a: LabelPreferences,
  b: LabelPreferences,
): boolean {
  for (const key of POST_SELF_LABEL_KEYS) {
    if (a[key] !== b[key]) return false;
  }
  return true;
}

export function normalizeLabelPreferences(raw: unknown): LabelPreferences {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return DEFAULT_LABEL_PREFERENCES;
  }
  const record = raw as Record<string, unknown>;
  const normalized: LabelPreferences = {
    spoiler: isValidLabelPreferenceAction(record.spoiler)
      ? record.spoiler
      : DEFAULT_LABEL_PREFERENCES.spoiler,
    nudity: isValidLabelPreferenceAction(record.nudity)
      ? record.nudity
      : DEFAULT_LABEL_PREFERENCES.nudity,
    sexual: isValidLabelPreferenceAction(record.sexual)
      ? record.sexual
      : DEFAULT_LABEL_PREFERENCES.sexual,
    graphic_media: isValidLabelPreferenceAction(record.graphic_media)
      ? record.graphic_media
      : DEFAULT_LABEL_PREFERENCES.graphic_media,
  };
  return areLabelPreferencesEqual(normalized, DEFAULT_LABEL_PREFERENCES)
    ? DEFAULT_LABEL_PREFERENCES
    : normalized;
}

export function parseLabelPreferencesJson(
  raw: string | null | undefined,
): LabelPreferences {
  if (typeof raw !== 'string' || !raw.trim()) {
    return DEFAULT_LABEL_PREFERENCES;
  }
  try {
    return normalizeLabelPreferences(JSON.parse(raw));
  } catch {
    return DEFAULT_LABEL_PREFERENCES;
  }
}

export function resolvePostLabelAction(
  selfLabels: readonly PostSelfLabel[] | null | undefined,
  labelPreferences?: Partial<
    Record<PostSelfLabel, LabelPreferenceAction>
  > | null,
): LabelPreferenceAction | null {
  const validLabels = normalizePostSelfLabels(selfLabels);
  if (validLabels.length === 0) return null;
  const prefs = normalizeLabelPreferences(labelPreferences);
  let strictest: LabelPreferenceAction = 'show';
  for (const label of validLabels) {
    const action = prefs[label];
    if (LABEL_ACTION_SEVERITY[action] > LABEL_ACTION_SEVERITY[strictest]) {
      strictest = action;
    }
  }
  return strictest;
}

export interface ResolvedPostLabelDisplay {
  action: LabelPreferenceAction | null;
  labels: PostSelfLabel[];
  triggeringLabels: PostSelfLabel[];
  warnedLabels: PostSelfLabel[];
  hiddenLabels: PostSelfLabel[];
  mediaSensitiveLabels: PostSelfLabel[];
  mediaWarnedLabels: PostSelfLabel[];
  mediaHiddenLabels: PostSelfLabel[];
  mediaAction: LabelPreferenceAction | null;
}

export type PostLabelDisplayResolution = ResolvedPostLabelDisplay;

export function resolvePostLabelDisplay(
  selfLabels: readonly PostSelfLabel[] | null | undefined,
  labelPreferences?: Partial<
    Record<PostSelfLabel, LabelPreferenceAction>
  > | null,
): ResolvedPostLabelDisplay {
  const labels = normalizePostSelfLabels(selfLabels);
  if (labels.length === 0) {
    return {
      action: null,
      labels: [],
      triggeringLabels: [],
      warnedLabels: [],
      hiddenLabels: [],
      mediaSensitiveLabels: [],
      mediaWarnedLabels: [],
      mediaHiddenLabels: [],
      mediaAction: null,
    };
  }
  const prefs = normalizeLabelPreferences(labelPreferences);
  const action = resolvePostLabelAction(labels, prefs);
  const triggeringLabels =
    action !== null ? labels.filter((label) => prefs[label] === action) : [];
  const warnedLabels = labels.filter((label) => prefs[label] === 'warn');
  const hiddenLabels = labels.filter((label) => prefs[label] === 'hide');
  const mediaSensitiveLabels = labels.filter((label) =>
    isMediaSensitiveSelfLabel(label),
  );
  const mediaWarnedLabels = mediaSensitiveLabels.filter(
    (label) => prefs[label] === 'warn',
  );
  const mediaHiddenLabels = mediaSensitiveLabels.filter(
    (label) => prefs[label] === 'hide',
  );
  const mediaAction =
    mediaSensitiveLabels.length > 0
      ? resolvePostLabelAction(mediaSensitiveLabels, prefs)
      : null;

  return {
    action,
    labels,
    triggeringLabels,
    warnedLabels,
    hiddenLabels,
    mediaSensitiveLabels,
    mediaWarnedLabels,
    mediaHiddenLabels,
    mediaAction,
  };
}

export function formatPostSelfLabelsText(
  labels: readonly PostSelfLabel[],
): string {
  return labels
    .filter((label) => isValidPostSelfLabel(label))
    .map((label) => POST_SELF_LABEL_MAP[label].shortLabel)
    .join('、');
}

export function shouldBlurMediaByDisplayMode(
  isSensitive: boolean,
  mode: MediaDisplayMode,
): boolean {
  if (mode === 'hide_all') return true;
  if (mode === 'show_all') return false;
  return Boolean(isSensitive);
}

export function shouldBlurMediaWithSelfLabels(params: {
  isSensitive: boolean;
  selfLabels?: readonly PostSelfLabel[] | null;
  mediaDisplayMode: MediaDisplayMode;
  labelPreferences?: Partial<
    Record<PostSelfLabel, LabelPreferenceAction>
  > | null;
}): boolean {
  const mode = normalizeMediaDisplayMode(params.mediaDisplayMode);
  if (mode === 'hide_all') return true;
  const resolved = resolvePostLabelDisplay(
    params.selfLabels,
    params.labelPreferences,
  );
  if (resolved.mediaAction !== null) {
    return resolved.mediaAction === 'warn' || resolved.mediaAction === 'hide';
  }
  return shouldBlurMediaByDisplayMode(Boolean(params.isSensitive), mode);
}
