import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ALLOWED_IMAGE_TYPES,
  isGifImageFile,
  isSupportedImageFile,
  MAX_IMAGE_ALT_LENGTH,
  MAX_POST_IMAGES,
  movePostImageById,
  updatePostImageAltById,
} from '../client/src/lib/post-image-utils';

test('post-image-utils exports expected constants', () => {
  assert.equal(MAX_POST_IMAGES, 4);
  assert.equal(MAX_IMAGE_ALT_LENGTH, 1000);
  assert.deepEqual(Array.from(ALLOWED_IMAGE_TYPES).sort(), [
    'image/gif',
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
  ]);
});

test('isSupportedImageFile validates MIME types and falls back to filename extension when MIME is empty', () => {
  // Supported MIME types (including whitespace and mixed case)
  assert.equal(
    isSupportedImageFile({ type: 'image/png', name: 'a.bin' }),
    true,
  );
  assert.equal(
    isSupportedImageFile({ type: ' IMAGE/JPEG ', name: 'photo' }),
    true,
  );
  assert.equal(isSupportedImageFile({ type: 'image/jpg', name: '' }), true);
  assert.equal(isSupportedImageFile({ type: 'image/webp', name: '' }), true);
  assert.equal(isSupportedImageFile({ type: 'image/gif', name: '' }), true);

  // Unsupported MIME should NOT fall back to extension
  assert.equal(
    isSupportedImageFile({ type: 'image/svg+xml', name: 'fake.png' }),
    false,
  );
  assert.equal(
    isSupportedImageFile({ type: 'application/pdf', name: 'doc.jpg' }),
    false,
  );

  // Empty MIME falls back to file extension
  assert.equal(isSupportedImageFile({ type: '', name: 'cover.png' }), true);
  assert.equal(isSupportedImageFile({ type: '', name: 'photo.JPG' }), true);
  assert.equal(isSupportedImageFile({ type: '', name: 'photo.jpeg' }), true);
  assert.equal(isSupportedImageFile({ type: '', name: 'banner.webp' }), true);
  assert.equal(isSupportedImageFile({ type: '   ', name: 'anim.GIF' }), true);

  // Empty MIME with unsupported or missing extension
  assert.equal(isSupportedImageFile({ type: '', name: 'vector.svg' }), false);
  assert.equal(isSupportedImageFile({ type: '', name: 'archive.zip' }), false);
  assert.equal(isSupportedImageFile({ type: '', name: '' }), false);
});

test('isGifImageFile detects GIF by MIME type or empty-MIME extension fallback', () => {
  assert.equal(isGifImageFile({ type: 'image/gif', name: 'anim.bin' }), true);
  assert.equal(isGifImageFile({ type: ' IMAGE/GIF ', name: '' }), true);
  assert.equal(isGifImageFile({ type: '', name: 'loop.gif' }), true);
  assert.equal(isGifImageFile({ type: '  ', name: 'LOOP.GIF' }), true);

  // Non-GIF MIME should not match even if filename ends with .gif
  assert.equal(isGifImageFile({ type: 'image/png', name: 'fake.gif' }), false);
  assert.equal(isGifImageFile({ type: '', name: 'photo.png' }), false);
  assert.equal(isGifImageFile({ type: '', name: '' }), false);
});

test('movePostImageById reorders items immutably and handles boundary/invalid cases', () => {
  const items = [
    { id: 'img-1', alt: 'first' },
    { id: 'img-2', alt: 'second' },
    { id: 'img-3', alt: 'third' },
  ];

  // Move middle item left
  const movedLeft = movePostImageById(items, 'img-2', -1);
  assert.deepEqual(
    movedLeft.map((i) => i.id),
    ['img-2', 'img-1', 'img-3'],
  );
  // Original array untouched
  assert.deepEqual(
    items.map((i) => i.id),
    ['img-1', 'img-2', 'img-3'],
  );

  // Move middle item right
  const movedRight = movePostImageById(items, 'img-2', 1);
  assert.deepEqual(
    movedRight.map((i) => i.id),
    ['img-1', 'img-3', 'img-2'],
  );

  // Boundary: first item moved left returns original reference
  assert.strictEqual(movePostImageById(items, 'img-1', -1), items);

  // Boundary: last item moved right returns original reference
  assert.strictEqual(movePostImageById(items, 'img-3', 1), items);

  // Invalid ID returns original reference
  assert.strictEqual(movePostImageById(items, 'missing-id', 1), items);
  assert.strictEqual(movePostImageById(items, 'missing-id', -1), items);

  // Empty array returns original reference
  const empty: Array<{ id: string }> = [];
  assert.strictEqual(movePostImageById(empty, 'img-1', 1), empty);
});

test('updatePostImageAltById updates matching item and clamps alt to MAX_IMAGE_ALT_LENGTH', () => {
  const items = [
    { id: 'img-1', alt: 'old-1', extra: 1 },
    { id: 'img-2', alt: 'old-2', extra: 2 },
  ];

  // Normal update
  const updated = updatePostImageAltById(items, 'img-1', 'new description');
  assert.equal(updated[0].alt, 'new description');
  assert.equal(updated[0].extra, 1);
  assert.strictEqual(updated[1], items[1]);
  assert.equal(items[0].alt, 'old-1');

  // Clear alt
  const cleared = updatePostImageAltById(updated, 'img-1', '');
  assert.equal(cleared[0].alt, '');

  // Clamp alt > 1000 chars
  const overLimit = `${'a'.repeat(MAX_IMAGE_ALT_LENGTH)}EXTRA_TAIL`;
  const clamped = updatePostImageAltById(items, 'img-2', overLimit);
  assert.equal(clamped[1].alt.length, MAX_IMAGE_ALT_LENGTH);
  assert.equal(clamped[1].alt, 'a'.repeat(MAX_IMAGE_ALT_LENGTH));

  // Unknown ID leaves all items unchanged
  const unchanged = updatePostImageAltById(items, 'unknown', 'ignored');
  assert.deepEqual(unchanged, items);
});
