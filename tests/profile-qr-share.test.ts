import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { PublicUserProfile } from '@/lib/apiTypes';
import {
  buildProfileCardFilename,
  buildProfileShareUrl,
  buildQrSvgPath,
  executeProfileNativeShare,
  exportProfileQrCardBlob,
  formatProfileHandleLabel,
  generateQrMatrix,
  type ProfileQrCardCanvasLike,
  truncateProfileCardBio,
} from '@/lib/profileQrCard';

function createMockProfile(
  overrides: Partial<PublicUserProfile> = {},
): PublicUserProfile {
  return {
    id: 'user_abc123',
    nickname: '星辰开发者',
    avatarSeed: 'star-dev',
    avatarUrl: '',
    bio: '专注前端性能优化与开发者工具体验。',
    createdAt: '2026-01-01T00:00:00.000Z',
    postsCount: 12,
    likesCount: 24,
    commentsCount: 5,
    repliesCount: 3,
    followingCount: 8,
    followersCount: 42,
    isFollowing: false,
    isSelf: true,
    handle: 'stardev',
    ...overrides,
  };
}

function createFake2dContext() {
  const calls: string[] = [];
  const gradient = {
    addColorStop: () => {},
  };
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    scale: () => calls.push('scale'),
    save: () => calls.push('save'),
    restore: () => calls.push('restore'),
    beginPath: () => calls.push('beginPath'),
    closePath: () => calls.push('closePath'),
    moveTo: () => {},
    arcTo: () => {},
    arc: () => {},
    clip: () => calls.push('clip'),
    fill: () => calls.push('fill'),
    stroke: () => calls.push('stroke'),
    fillRect: () => {},
    fillText: (text: string) => calls.push(`fillText:${text}`),
    drawImage: () => calls.push('drawImage'),
    measureText: (text: string) => ({ width: text.length * 10 }),
    createLinearGradient: () => gradient,
  };
  return {
    ctx: ctx as unknown as CanvasRenderingContext2D,
    calls,
  };
}

describe('profileQrCard URL & text helpers', () => {
  it('builds canonical profile share URLs with origin trimming and encoding', () => {
    assert.equal(
      buildProfileShareUrl('user/123 test', 'https://community.example.com/'),
      'https://community.example.com/users/user%2F123%20test',
    );
    assert.equal(
      buildProfileShareUrl('usr_42', 'https://example.org'),
      'https://example.org/users/usr_42',
    );
    assert.equal(buildProfileShareUrl('usr_42', ''), '/users/usr_42');
  });

  it('formats handle label with @ prefix and falls back to user ID', () => {
    assert.equal(
      formatProfileHandleLabel({ id: 'u1', handle: 'alice' }),
      '@alice',
    );
    assert.equal(
      formatProfileHandleLabel({ id: 'u1', handle: '@alice' }),
      '@alice',
    );
    assert.equal(formatProfileHandleLabel({ id: 'u1', handle: '' }), 'ID: u1');
    assert.equal(formatProfileHandleLabel({ id: 'u1' }), 'ID: u1');
  });

  it('truncates long bio text cleanly and normalizes whitespace', () => {
    assert.equal(truncateProfileCardBio('   '), '');
    assert.equal(
      truncateProfileCardBio('第一行\n  第二行\t内容', 20),
      '第一行 第二行 内容',
    );
    const longBio = '前端工程师'.repeat(20);
    const truncated = truncateProfileCardBio(longBio, 12);
    assert.equal(Array.from(truncated).length, 12);
    assert.ok(truncated.endsWith('…'));
  });

  it('builds sanitized PNG filenames', () => {
    assert.equal(
      buildProfileCardFilename({
        id: 'u1',
        handle: '@dev_user',
        nickname: '测试',
      }),
      'profile-qr-dev_user.png',
    );
    assert.equal(
      buildProfileCardFilename({
        id: 'u1',
        nickname: '  ',
      }),
      'profile-qr-u1.png',
    );
    assert.equal(
      buildProfileCardFilename({
        id: 'u2',
        nickname: '纯中文昵称',
      }),
      'profile-qr-u2.png',
    );
  });
});

describe('generateQrMatrix & buildQrSvgPath', () => {
  it('generates valid ISO/IEC 18004 matrices with finder/timing patterns and 4-module quiet zone', () => {
    const url = 'https://community.example.com/users/user_abc123';
    const matrix = generateQrMatrix(url);

    assert.equal(matrix.quietZone, 4);
    assert.equal(matrix.size, matrix.version * 4 + 17);
    assert.equal(matrix.modules.length, matrix.size);
    for (const row of matrix.modules) {
      assert.equal(row.length, matrix.size);
    }

    // Verify top-left 7x7 finder pattern border & center
    assert.equal(matrix.modules[0][0], true);
    assert.equal(matrix.modules[0][6], true);
    assert.equal(matrix.modules[6][0], true);
    assert.equal(matrix.modules[3][3], true);
    assert.equal(matrix.modules[1][1], false);
    assert.equal(matrix.modules[7][0], false);

    // Verify top-right & bottom-left finder centers
    assert.equal(matrix.modules[3][matrix.size - 4], true);
    assert.equal(matrix.modules[matrix.size - 4][3], true);

    // Verify fixed dark module at (4*version + 9, 8)
    assert.equal(matrix.modules[matrix.size - 8][8], true);

    // Verify timing patterns on row 6 and col 6 between finders
    for (let i = 8; i < matrix.size - 8; i++) {
      assert.equal(matrix.modules[6][i], i % 2 === 0);
      assert.equal(matrix.modules[i][6], i % 2 === 0);
    }

    // Deterministic output for identical URL
    const second = generateQrMatrix(url);
    assert.deepEqual(second.modules, matrix.modules);

    // SVG path matches exact number of dark modules
    const darkModules = matrix.modules.flat().filter((isDark) => isDark).length;
    const svgPath = buildQrSvgPath(matrix);
    const rectCommands = svgPath.match(/h1v1h-1z/g) ?? [];
    assert.equal(rectCommands.length, darkModules);
  });

  it('supports short URLs (version 1) and longer multi-block URLs (version >= 7)', () => {
    const v1 = generateQrMatrix('https://a.co');
    assert.equal(v1.version, 1);
    assert.equal(v1.size, 21);

    const longUrl = `https://community.example.com/users/${'a'.repeat(110)}`;
    const higher = generateQrMatrix(longUrl);
    assert.ok(higher.version >= 7);
    assert.equal(higher.size, higher.version * 4 + 17);
  });

  it('rejects empty or oversized payloads', () => {
    assert.throws(() => generateQrMatrix(''), /不能为空/);
    assert.throws(() => generateQrMatrix('x'.repeat(300)), /过长/);
  });
});

describe('exportProfileQrCardBlob fallback handling', () => {
  it('falls back to gradient initial avatar when tainted canvas throws SecurityError', async () => {
    const profile = createMockProfile({
      avatarUrl: 'https://cdn.thirdparty.example/avatar.png',
      isPrivate: true,
      isOfficial: true,
      officialBadge: '官方团队',
    });

    let canvasAttempts = 0;
    const attemptCalls: string[][] = [];

    const blob = await exportProfileQrCardBlob(profile, {
      origin: 'https://community.example.com',
      theme: 'gradient',
      loadImage: async () => ({}) as CanvasImageSource,
      createCanvas: (): ProfileQrCardCanvasLike => {
        canvasAttempts += 1;
        const currentAttempt = canvasAttempts;
        const { ctx, calls } = createFake2dContext();
        attemptCalls.push(calls);
        return {
          width: 0,
          height: 0,
          getContext: () => ctx,
          toBlob: (cb) => {
            if (currentAttempt === 1) {
              const secErr = new Error('Tainted canvases may not be exported.');
              secErr.name = 'SecurityError';
              throw secErr;
            }
            cb(new Blob(['png-bytes'], { type: 'image/png' }));
          },
        };
      },
    });

    assert.equal(blob.type, 'image/png');
    assert.equal(canvasAttempts, 2);
    // First attempt tried drawing external image
    assert.ok(attemptCalls[0].includes('drawImage'));
    // Second attempt fell back to gradient initial without drawImage
    assert.ok(!attemptCalls[1].includes('drawImage'));
    assert.ok(attemptCalls[1].includes('fillText:私密账号，扫码后需申请关注'));
    assert.ok(attemptCalls[1].includes('fillText:官方团队'));
  });
});

describe('executeProfileNativeShare', () => {
  it('prefers file share when navigator.canShare supports PNG file', async () => {
    const profile = createMockProfile();
    let sharedPayload: ShareData | null = null;
    const result = await executeProfileNativeShare({
      profile,
      shareUrl: 'https://community.example.com/users/user_abc123',
      createCardBlob: async () => new Blob(['png'], { type: 'image/png' }),
      canShare: (data) => Boolean(data.files && data.files.length === 1),
      nativeShare: async (data) => {
        sharedPayload = data;
      },
      copyText: async () => true,
    });

    assert.deepEqual(result, { status: 'shared', mode: 'file' });
    assert.ok(sharedPayload !== null);
    assert.equal((sharedPayload as ShareData).files?.length, 1);
  });

  it('ignores AbortError without falling back to clipboard', async () => {
    const profile = createMockProfile();
    let copyCalled = false;
    const result = await executeProfileNativeShare({
      profile,
      shareUrl: 'https://community.example.com/users/user_abc123',
      nativeShare: async () => {
        const err = new Error('Share cancelled');
        err.name = 'AbortError';
        throw err;
      },
      copyText: async () => {
        copyCalled = true;
        return true;
      },
    });

    assert.deepEqual(result, { status: 'cancelled' });
    assert.equal(copyCalled, false);
  });

  it('falls back to clipboard copy when Web Share API is unavailable', async () => {
    const profile = createMockProfile();
    let copiedText = '';
    const result = await executeProfileNativeShare({
      profile,
      shareUrl: 'https://community.example.com/users/user_abc123',
      nativeShare: null,
      copyText: async (text) => {
        copiedText = text;
        return true;
      },
    });

    assert.deepEqual(result, { status: 'fallback_copied' });
    assert.equal(copiedText, 'https://community.example.com/users/user_abc123');
  });
});
