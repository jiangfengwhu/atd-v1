import assert from 'node:assert/strict';
import test from 'node:test';
import {
  extractProfileMediaImages,
  resolveProfileMediaTile,
} from '../client/src/lib/profile-media';

test('extractProfileMediaImages normalizes images array and legacy imageUrl fallback', () => {
  assert.deepEqual(
    extractProfileMediaImages({
      imageUrl: ' /api/uploads/legacy.png ',
      images: [],
    }),
    [{ url: '/api/uploads/legacy.png', alt: '' }],
  );

  assert.deepEqual(
    extractProfileMediaImages({
      imageUrl: '/api/uploads/ignored.png',
      images: [
        { url: ' /api/uploads/a.png ', alt: ' 建筑 ' },
        { url: '', alt: 'empty' },
        { url: '/api/uploads/b.png', alt: '' },
        { url: '/api/uploads/c.png', alt: '3' },
        { url: '/api/uploads/d.png', alt: '4' },
        { url: '/api/uploads/e.png', alt: '5' },
      ],
    }),
    [
      { url: '/api/uploads/a.png', alt: '建筑' },
      { url: '/api/uploads/b.png', alt: '' },
      { url: '/api/uploads/c.png', alt: '3' },
      { url: '/api/uploads/d.png', alt: '4' },
    ],
  );

  assert.deepEqual(
    extractProfileMediaImages({ imageUrl: '   ', images: [] }),
    [],
  );
});

test('resolveProfileMediaTile computes multi-image badge, sensitive mask, and warning label', () => {
  const multiTile = resolveProfileMediaTile({
    id: 'post-multi',
    content: '城市建筑摄影记录',
    imageUrl: '',
    images: [
      { url: '/api/uploads/1.png', alt: '封面图' },
      { url: '/api/uploads/2.png', alt: '第二张' },
      { url: '/api/uploads/3.png', alt: '第三张' },
    ],
    isSensitive: false,
    contentWarning: '',
  });

  assert.equal(multiTile.imageCount, 3);
  assert.equal(multiTile.multiImageBadge, '1/3');
  assert.equal(multiTile.coverImage?.url, '/api/uploads/1.png');
  assert.equal(multiTile.isProtected, false);
  assert.equal(multiTile.fallbackAlt, '城市建筑摄影记录');

  const singleTile = resolveProfileMediaTile({
    id: 'post-single',
    content: '',
    imageUrl: '/api/uploads/single.png',
    isSensitive: true,
    contentWarning: '',
  });
  assert.equal(singleTile.imageCount, 1);
  assert.equal(singleTile.multiImageBadge, null);
  assert.equal(singleTile.isProtected, true);
  assert.equal(singleTile.warningLabel, '敏感内容');
  assert.equal(singleTile.fallbackAlt, '动态配图');

  const cwTile = resolveProfileMediaTile({
    id: 'post-cw',
    content: '电影结局讨论',
    imageUrl: '/api/uploads/cw.png',
    isSensitive: false,
    contentWarning: ' 剧透警告 ',
  });
  assert.equal(cwTile.isProtected, true);
  assert.equal(cwTile.warningLabel, '剧透警告');
});
