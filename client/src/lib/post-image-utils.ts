export const MAX_POST_IMAGES = 4;
export const MAX_IMAGE_ALT_LENGTH = 1000;

export const ALLOWED_IMAGE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
]);

export function isSupportedImageFile(
  file: Pick<File, 'type' | 'name'>,
): boolean {
  const mime = (file.type || '').trim().toLowerCase();
  if (mime) {
    return ALLOWED_IMAGE_TYPES.has(mime);
  }
  return /\.(png|jpe?g|webp|gif)$/i.test(file.name || '');
}

export function isGifImageFile(file: Pick<File, 'type' | 'name'>): boolean {
  const mime = (file.type || '').trim().toLowerCase();
  if (mime === 'image/gif') return true;
  return !mime && /\.gif$/i.test(file.name || '');
}

export function movePostImageById<T extends { id: string }>(
  items: T[],
  id: string,
  direction: -1 | 1,
): T[] {
  const idx = items.findIndex((item) => item.id === id);
  if (idx < 0) return items;
  const targetIdx = idx + direction;
  if (targetIdx < 0 || targetIdx >= items.length) return items;
  const copy = [...items];
  const [moved] = copy.splice(idx, 1);
  copy.splice(targetIdx, 0, moved);
  return copy;
}

export function updatePostImageAltById<T extends { id: string; alt: string }>(
  items: T[],
  id: string,
  nextAlt: string,
): T[] {
  const clamped = nextAlt.slice(0, MAX_IMAGE_ALT_LENGTH);
  return items.map((item) =>
    item.id === id ? { ...item, alt: clamped } : item,
  );
}
