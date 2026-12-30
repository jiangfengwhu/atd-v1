export type MediaDisplayMode = 'hide_sensitive' | 'show_all' | 'hide_all';

export const DEFAULT_MEDIA_DISPLAY_MODE: MediaDisplayMode = 'hide_sensitive';
export const DEFAULT_ALWAYS_EXPAND_CW = false;
export const DEFAULT_CONFIRM_BEFORE_UNFOLLOW = false;
export const DEFAULT_CONFIRM_BEFORE_REPOST = false;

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

export function shouldBlurMediaByDisplayMode(
  isSensitive: boolean,
  mode: MediaDisplayMode,
): boolean {
  if (mode === 'hide_all') return true;
  if (mode === 'show_all') return false;
  return Boolean(isSensitive);
}
