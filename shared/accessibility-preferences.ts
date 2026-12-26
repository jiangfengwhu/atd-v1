export type ReduceMotionPreference = 'system' | 'on' | 'off';

export const REDUCE_MOTION_PREFERENCES = ['system', 'on', 'off'] as const;

export const DEFAULT_AUTOPLAY_GIFS = true;
export const DEFAULT_REDUCE_MOTION: ReduceMotionPreference = 'system';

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

export function normalizeAutoplayGifs(value: unknown): boolean {
  if (value === undefined || value === null) {
    return DEFAULT_AUTOPLAY_GIFS;
  }
  return Boolean(value);
}
