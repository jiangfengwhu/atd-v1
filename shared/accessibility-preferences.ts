export type ReduceMotionPreference = 'system' | 'on' | 'off';
export type FontScalePreference = 'sm' | 'md' | 'lg' | 'xl';
export type FontFamilyPreference = 'default' | 'system';
export type ContrastModePreference = 'system' | 'high' | 'normal';

export const REDUCE_MOTION_PREFERENCES = ['system', 'on', 'off'] as const;
export const FONT_SCALE_PREFERENCES = ['sm', 'md', 'lg', 'xl'] as const;
export const FONT_FAMILY_PREFERENCES = ['default', 'system'] as const;
export const CONTRAST_MODE_PREFERENCES = ['system', 'high', 'normal'] as const;

export const DEFAULT_AUTOPLAY_GIFS = true;
export const DEFAULT_REDUCE_MOTION: ReduceMotionPreference = 'system';
export const DEFAULT_FONT_SCALE: FontScalePreference = 'md';
export const DEFAULT_FONT_FAMILY: FontFamilyPreference = 'default';
export const DEFAULT_CONTRAST_MODE: ContrastModePreference = 'system';

export function isValidReduceMotionPreference(
  value: unknown,
): value is ReduceMotionPreference {
  return value === 'system' || value === 'on' || value === 'off';
}

export function normalizeReduceMotionPreference(
  value: unknown,
): ReduceMotionPreference {
  return isValidReduceMotionPreference(value) ? value : DEFAULT_REDUCE_MOTION;
}

export function isValidFontScalePreference(
  value: unknown,
): value is FontScalePreference {
  return value === 'sm' || value === 'md' || value === 'lg' || value === 'xl';
}

export function normalizeFontScalePreference(
  value: unknown,
): FontScalePreference {
  return isValidFontScalePreference(value) ? value : DEFAULT_FONT_SCALE;
}

export function isValidFontFamilyPreference(
  value: unknown,
): value is FontFamilyPreference {
  return value === 'default' || value === 'system';
}

export function normalizeFontFamilyPreference(
  value: unknown,
): FontFamilyPreference {
  return isValidFontFamilyPreference(value) ? value : DEFAULT_FONT_FAMILY;
}

export function isValidContrastModePreference(
  value: unknown,
): value is ContrastModePreference {
  return value === 'system' || value === 'high' || value === 'normal';
}

export function normalizeContrastModePreference(
  value: unknown,
): ContrastModePreference {
  return isValidContrastModePreference(value) ? value : DEFAULT_CONTRAST_MODE;
}

export function normalizeAutoplayGifs(value: unknown): boolean {
  if (value === undefined || value === null) {
    return DEFAULT_AUTOPLAY_GIFS;
  }
  return Boolean(value);
}
