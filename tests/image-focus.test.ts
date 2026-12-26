import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  areImageFocusEqual,
  clampImageFocusValue,
  hasCustomImageFocus,
  imageFocusToObjectPosition,
  imageFocusToPercent,
  isDefaultImageFocus,
  normalizeImageFocus,
  pointerRatioToImageFocus,
  sanitizeImageFocus,
} from '../shared/image-focus';
import { parsePostImages } from '../src/lib/posts-query';
import { sanitizePostImages } from '../src/lib/validation';

describe('shared/image-focus coordinate utilities', () => {
  it('maps Mastodon [-1, 1] focus coordinates to CSS object-position percentages', () => {
    assert.equal(imageFocusToObjectPosition(undefined), '50% 50%');
    assert.equal(imageFocusToObjectPosition({ x: 0, y: 0 }), '50% 50%');
    assert.equal(imageFocusToObjectPosition({ x: -1, y: 1 }), '0% 0%');
    assert.equal(imageFocusToObjectPosition({ x: 1, y: -1 }), '100% 100%');
    assert.equal(imageFocusToObjectPosition({ x: -0.5, y: 0.5 }), '25% 25%');
    assert.equal(imageFocusToObjectPosition({ x: 0.5, y: -0.5 }), '75% 75%');
    assert.deepEqual(imageFocusToPercent({ x: 0.25, y: 0.75 }), {
      xPercent: 62.5,
      yPercent: 12.5,
    });
  });

  it('converts pointer ratios [0, 1] back to clamped [-1, 1] focus coordinates', () => {
    assert.deepEqual(pointerRatioToImageFocus(0, 0), { x: -1, y: 1 });
    assert.deepEqual(pointerRatioToImageFocus(0.5, 0.5), { x: 0, y: 0 });
    assert.deepEqual(pointerRatioToImageFocus(1, 1), { x: 1, y: -1 });
    assert.deepEqual(pointerRatioToImageFocus(-0.2, 1.5), { x: -1, y: -1 });
    assert.equal(clampImageFocusValue(-0), 0);
    assert.equal(Object.is(clampImageFocusValue(-0), -0), false);
  });

  it('distinguishes default centered focus from custom focus and compares equality', () => {
    assert.equal(isDefaultImageFocus(undefined), true);
    assert.equal(isDefaultImageFocus({ x: 0, y: 0 }), true);
    assert.equal(hasCustomImageFocus({ x: 0, y: 0 }), false);
    assert.equal(hasCustomImageFocus({ x: 0.2, y: -0.4 }), true);
    assert.equal(areImageFocusEqual(undefined, { x: 0, y: 0 }), true);
    assert.equal(
      areImageFocusEqual({ x: 0.25, y: 0.5 }, { x: 0.25, y: 0.5 }),
      true,
    );
    assert.equal(
      areImageFocusEqual({ x: 0.25, y: 0.5 }, { x: 0.25, y: -0.5 }),
      false,
    );
  });

  it('sanitizes and normalizes valid/invalid focus inputs strictly', () => {
    assert.deepEqual(sanitizeImageFocus(undefined), {
      ok: true,
      focus: undefined,
    });
    assert.deepEqual(sanitizeImageFocus(null), { ok: true, focus: undefined });
    assert.deepEqual(sanitizeImageFocus({ x: -0.333333, y: 0.666666 }), {
      ok: true,
      focus: { x: -0.3333, y: 0.6667 },
    });
    assert.equal(sanitizeImageFocus({ x: 2, y: 0 }).ok, false);
    assert.equal(sanitizeImageFocus({ x: 0, y: -1.01 }).ok, false);
    assert.equal(sanitizeImageFocus({ x: Number.NaN, y: 0 }).ok, false);
    assert.equal(
      sanitizeImageFocus({ x: Number.POSITIVE_INFINITY, y: 0 }).ok,
      false,
    );
    assert.equal(sanitizeImageFocus('0,0').ok, false);
    assert.equal(sanitizeImageFocus([0, 0]).ok, false);
    assert.equal(normalizeImageFocus({ x: 2, y: 0 }), undefined);
  });
});

describe('sanitizePostImages & parsePostImages focus protocol', () => {
  it('accepts valid focus coordinates and normalizes precision in sanitizePostImages', () => {
    const res = sanitizePostImages([
      {
        url: '/api/uploads/img_focal_001',
        alt: '顶部人像',
        focus: { x: -0.25, y: 0.751234 },
      },
      {
        url: 'https://example.com/photo.jpg',
        alt: '默认居中',
      },
    ]);
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.deepEqual(res.images, [
        {
          url: '/api/uploads/img_focal_001',
          alt: '顶部人像',
          focus: { x: -0.25, y: 0.7512 },
        },
        {
          url: 'https://example.com/photo.jpg',
          alt: '默认居中',
        },
      ]);
    }
  });

  it('rejects out-of-range, NaN, or non-object focus in sanitizePostImages', () => {
    const invalidCases: unknown[] = [
      [{ url: '/api/uploads/img_focal_001', alt: '', focus: { x: 2, y: 0 } }],
      [
        {
          url: '/api/uploads/img_focal_001',
          alt: '',
          focus: { x: 0, y: -1.5 },
        },
      ],
      [
        {
          url: '/api/uploads/img_focal_001',
          alt: '',
          focus: { x: Number.NaN, y: 0 },
        },
      ],
      [{ url: '/api/uploads/img_focal_001', alt: '', focus: 'center' }],
      [{ url: '/api/uploads/img_focal_001', alt: '', focus: [0, 0] }],
      [
        {
          url: '/api/uploads/img_focal_001',
          alt: '',
          focus: { x: '0.5', y: 0 },
        },
      ],
    ];
    for (const payload of invalidCases) {
      const res = sanitizePostImages(payload);
      assert.equal(res.ok, false);
    }
  });

  it('parses valid focus and gracefully ignores missing/invalid legacy focus in parsePostImages', () => {
    const parsed = parsePostImages(
      JSON.stringify([
        {
          url: '/api/uploads/img_focal_001',
          alt: '自定义焦点',
          focus: { x: 0.4, y: 0.8 },
        },
        {
          url: '/api/uploads/img_legacy_002',
          alt: '历史无焦点',
        },
        {
          url: '/api/uploads/img_corrupt_003',
          alt: '脏数据降级居中',
          focus: { x: 99, y: 'bad' },
        },
      ]),
      '',
    );

    assert.deepEqual(parsed, [
      {
        url: '/api/uploads/img_focal_001',
        alt: '自定义焦点',
        focus: { x: 0.4, y: 0.8 },
      },
      {
        url: '/api/uploads/img_legacy_002',
        alt: '历史无焦点',
      },
      {
        url: '/api/uploads/img_corrupt_003',
        alt: '脏数据降级居中',
      },
    ]);
  });
});
