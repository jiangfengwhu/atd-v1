import { type APIRequestContext, expect, test } from '@playwright/test';

function createSolidPng(r: number, g: number, b: number): Buffer {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  function crc32(buf: Buffer): number {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i += 1) {
      c ^= buf[i];
      for (let k = 0; k < 8; k += 1) {
        c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
      }
    }
    return (c ^ 0xffffffff) >>> 0;
  }

  function chunk(type: string, data: Buffer): Buffer {
    const typeBuf = Buffer.from(type, 'ascii');
    const lenBuf = Buffer.alloc(4);
    lenBuf.writeUInt32BE(data.length, 0);
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
    return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(1, 0);
  ihdr.writeUInt32BE(1, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const raw = Buffer.from([0x00, r, g, b]);
  let s1 = 1;
  let s2 = 0;
  for (const byte of raw) {
    s1 = (s1 + byte) % 65521;
    s2 = (s2 + s1) % 65521;
  }
  const adler = Buffer.alloc(4);
  adler.writeUInt32BE(((s2 << 16) | s1) >>> 0, 0);

  const zlibStream = Buffer.concat([
    Buffer.from([0x78, 0x01]),
    Buffer.from([0x01, 0x04, 0x00, 0xfb, 0xff]),
    raw,
    adler,
  ]);

  return Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', zlibStream),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const PNG_SAMPLE = createSolidPng(220, 38, 38);

function makeEmail(tag: string) {
  return `ucp-${tag}-${Date.now()}-${Math.floor(Math.random() * 10000)}@example.com`;
}

async function loginUser(
  request: APIRequestContext,
  email: string,
  nickname: string,
): Promise<{ user: { id: string; nickname: string } }> {
  const sendRes = await request.post('/api/auth/send-code', {
    data: { email },
  });
  expect(sendRes.status()).toBe(200);
  const sendBody = await sendRes.json();
  expect(sendBody.devCode).toMatch(/^\d{6}$/);

  const verifyRes = await request.post('/api/auth/verify-code', {
    data: { email, code: sendBody.devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
  return verifyRes.json();
}

async function uploadPng(
  request: APIRequestContext,
  name: string,
  buffer: Buffer,
): Promise<string> {
  const res = await request.post('/api/uploads', {
    multipart: {
      file: {
        name,
        mimeType: 'image/png',
        buffer,
      },
    },
  });
  expect(res.status()).toBe(201);
  const body = await res.json();
  return body.url as string;
}

test.describe
  .serial('统一内容保护投影与前端共享保护原语 E2E 验收', () => {
    test('1. 通知接口与通知列表对 CW 正文脱敏且对敏感配图缩略图模糊遮罩', async ({
      browser,
    }) => {
      const suffix = Date.now().toString(36);
      const authorNickname = `保护作者${suffix}`;
      const actorNickname = `互动用户${suffix}`;
      const secretBody = `绝密剧透正文内容-${suffix}`;
      const cwLabel = `大结局剧透预警-${suffix}`;
      const quoteSecretBody = `引用者的剧透正文-${suffix}`;
      const quoteCwLabel = `引用剧透预警-${suffix}`;

      const authorCtx = await browser.newContext({
        viewport: { width: 1280, height: 860 },
      });
      const actorCtx = await browser.newContext({
        viewport: { width: 1280, height: 860 },
      });

      try {
        await loginUser(
          authorCtx.request,
          makeEmail('notif-a'),
          authorNickname,
        );
        await loginUser(actorCtx.request, makeEmail('notif-b'), actorNickname);

        const imageUrl = await uploadPng(
          authorCtx.request,
          'sensitive-notif.png',
          PNG_SAMPLE,
        );

        // Author creates a post with CW + sensitive image
        const createRes = await authorCtx.request.post('/api/posts', {
          data: {
            content: secretBody,
            images: [{ url: imageUrl, alt: '剧透原图' }],
            imageUrl,
            contentWarning: cwLabel,
            isSensitive: true,
          },
        });
        expect(createRes.status()).toBe(201);
        const { post } = await createRes.json();

        // Actor likes, reposts, comments, quotes (with CW) and mentions author in a CW post
        expect(
          (await actorCtx.request.post(`/api/posts/${post.id}/like`)).status(),
        ).toBe(200);
        expect(
          (
            await actorCtx.request.post(`/api/posts/${post.id}/repost`)
          ).status(),
        ).toBe(200);
        expect(
          (
            await actorCtx.request.post(`/api/posts/${post.id}/comments`, {
              data: { content: `一条普通评论-${suffix}` },
            })
          ).status(),
        ).toBe(201);
        expect(
          (
            await actorCtx.request.post('/api/posts', {
              data: {
                content: `@${authorNickname} ${quoteSecretBody}`,
                quotedPostId: post.id,
                contentWarning: quoteCwLabel,
              },
            })
          ).status(),
        ).toBe(201);

        // Poll notifications API until background notifications settle
        let notifications: Array<{
          type: string;
          contentPreview: string;
          post: {
            content: string;
            contentPreview: string;
            contentWarning?: string;
            isSensitive?: boolean;
            imageUrl: string;
          } | null;
        }> = [];
        await expect
          .poll(async () => {
            const res = await authorCtx.request.get(
              '/api/notifications?type=all&limit=20',
            );
            const body = await res.json();
            notifications = body.notifications ?? [];
            return notifications.length;
          })
          .toBeGreaterThanOrEqual(5);

        // Verify API response NEVER leaks plaintext of either CW post
        const serializedJson = JSON.stringify(notifications);
        expect(serializedJson).not.toContain(secretBody);
        expect(serializedJson).not.toContain(quoteSecretBody);

        const likeNotif = notifications.find((n) => n.type === 'like');
        expect(likeNotif?.contentPreview).toContain(cwLabel);
        expect(likeNotif?.post?.contentPreview).toContain(cwLabel);
        expect(likeNotif?.post?.contentWarning).toBe(cwLabel);
        expect(likeNotif?.post?.isSensitive).toBe(true);

        const repostNotif = notifications.find((n) => n.type === 'repost');
        expect(repostNotif?.contentPreview).toContain(cwLabel);
        expect(repostNotif?.post?.contentWarning).toBe(cwLabel);

        const commentNotif = notifications.find((n) => n.type === 'comment');
        expect(commentNotif?.contentPreview).toContain(
          `一条普通评论-${suffix}`,
        );
        expect(commentNotif?.post?.contentPreview).toContain(cwLabel);

        const quoteNotif = notifications.find((n) => n.type === 'quote');
        expect(quoteNotif?.contentPreview).toContain(quoteCwLabel);
        expect(quoteNotif?.post?.contentWarning).toBe(quoteCwLabel);

        const mentionNotif = notifications.find((n) => n.type === 'mention');
        expect(mentionNotif?.contentPreview).toContain(quoteCwLabel);
        expect(mentionNotif?.post?.contentWarning).toBe(quoteCwLabel);

        // Verify NotificationsView UI
        const authorPage = await authorCtx.newPage();
        await authorPage.goto('/notifications');
        await expect(
          authorPage.getByTestId('protected-summary-cw').first(),
        ).toBeVisible();
        await expect(authorPage.getByText(secretBody)).toHaveCount(0);
        await expect(authorPage.getByText(quoteSecretBody)).toHaveCount(0);

        const blurredThumb = authorPage
          .getByTestId('protected-thumbnail-blur')
          .first();
        await expect(blurredThumb).toBeVisible();
        await expect(blurredThumb).toHaveAttribute(
          'data-sensitive-blurred',
          'true',
        );

        await authorPage.screenshot({
          path: '/tmp/cw-notifications.png',
          fullPage: false,
        });
      } finally {
        await authorCtx.close();
        await actorCtx.close();
      }
    });

    test('2. 事后补加 CW 与敏感图标记后，编辑历史弹窗默认折叠正文并模糊历史配图', async ({
      page,
    }) => {
      const suffix = Date.now().toString(36);
      await loginUser(page.request, makeEmail('history'), `历史作者${suffix}`);
      const imageUrl = await uploadPng(
        page.request,
        'history-sens.png',
        PNG_SAMPLE,
      );

      const originalBody = `修订前未保护正文-${suffix}`;
      const updatedBody = `修订后补加保护正文-${suffix}`;
      const cwLabel = `事后补加警告-${suffix}`;

      // Create normal post without CW/sensitive
      const createRes = await page.request.post('/api/posts', {
        data: {
          content: originalBody,
          images: [{ url: imageUrl, alt: '历史配图' }],
          imageUrl,
        },
      });
      expect(createRes.status()).toBe(201);
      const { post } = await createRes.json();

      // Retroactively edit post to add CW + isSensitive
      const patchRes = await page.request.patch(`/api/posts/${post.id}`, {
        data: {
          content: updatedBody,
          images: [{ url: imageUrl, alt: '历史配图' }],
          imageUrl,
          contentWarning: cwLabel,
          isSensitive: true,
        },
      });
      expect(patchRes.status()).toBe(200);

      // Verify GET /api/posts/:id/history returns current contentWarning and isSensitive
      const histRes = await page.request.get(`/api/posts/${post.id}/history`);
      expect(histRes.status()).toBe(200);
      const histBody = await histRes.json();
      expect(histBody.contentWarning).toBe(cwLabel);
      expect(histBody.isSensitive).toBe(true);
      expect(histBody.history.length).toBeGreaterThanOrEqual(1);

      // Open detail page and open edit history dialog
      await page.setViewportSize({ width: 1280, height: 860 });
      await page.goto(`/posts/${post.id}`);
      await page.getByTestId('post-edited-badge').click();

      const dialog = page.getByTestId('post-edit-history-dialog');
      await expect(dialog).toBeVisible();

      // Before expanding: CW banner is visible, original plaintext is NOT visible
      const historyBanner = dialog
        .getByTestId('content-warning-banner')
        .first();
      await expect(historyBanner).toBeVisible();
      await expect(historyBanner).toContainText(cwLabel);
      await expect(dialog.getByText(originalBody)).toHaveCount(0);

      await page.screenshot({
        path: '/tmp/cw-edit-history-collapsed.png',
        fullPage: false,
      });

      // Expand CW inside history dialog -> plaintext visible & image grid blurred
      await dialog.getByTestId('content-warning-toggle').first().click();
      await expect(dialog.getByText(originalBody)).toBeVisible();
      await expect(
        dialog.getByTestId('sensitive-media-overlay').first(),
      ).toBeVisible();

      await page.screenshot({
        path: '/tmp/cw-edit-history-expanded.png',
        fullPage: false,
      });
    });

    test('3. 详情页侧边栏相关推荐与个人主页评论回复摘要均不泄露 CW 明文', async ({
      browser,
    }) => {
      const suffix = Date.now().toString(36);
      const sharedTag = `安全测试话题${suffix}`;
      const cwSecretBody = `相关推荐与主页绝密正文-${suffix}`;
      const cwLabel = `摘要保护提示-${suffix}`;
      const normalBody = `普通关联动态正文 #${sharedTag}`;

      const ctxA = await browser.newContext({
        viewport: { width: 1280, height: 860 },
      });
      const ctxB = await browser.newContext({
        viewport: { width: 1280, height: 860 },
      });

      try {
        const authA = await loginUser(
          ctxA.request,
          makeEmail('rel-a'),
          `话题作者A${suffix}`,
        );
        const authB = await loginUser(
          ctxB.request,
          makeEmail('rel-b'),
          `评论者B${suffix}`,
        );

        // User A creates CW post with sharedTag
        const cwPostRes = await ctxA.request.post('/api/posts', {
          data: {
            content: `${cwSecretBody} #${sharedTag}`,
            contentWarning: cwLabel,
          },
        });
        expect(cwPostRes.status()).toBe(201);
        const { post: cwPost } = await cwPostRes.json();

        // User A creates normal post with same sharedTag
        const normalPostRes = await ctxA.request.post('/api/posts', {
          data: {
            content: normalBody,
          },
        });
        expect(normalPostRes.status()).toBe(201);
        const { post: normalPost } = await normalPostRes.json();

        // User B comments on CW post, User A replies to User B
        const commentRes = await ctxB.request.post(
          `/api/posts/${cwPost.id}/comments`,
          { data: { content: `测试评论内容-${suffix}` } },
        );
        expect(commentRes.status()).toBe(201);
        const { comment } = await commentRes.json();

        const replyRes = await ctxA.request.post(
          `/api/posts/${cwPost.id}/comments/${comment.id}/replies`,
          {
            data: {
              content: `测试回复内容-${suffix}`,
              replyToUserId: authB.user.id,
            },
          },
        );
        expect(replyRes.status()).toBe(201);

        // Verify user activity API for comments and replies redacts CW plaintext
        const commentsActRes = await ctxB.request.get(
          `/api/users/${authB.user.id}/activity?tab=comments`,
        );
        expect(commentsActRes.status()).toBe(200);
        const commentsAct = await commentsActRes.json();
        expect(JSON.stringify(commentsAct)).not.toContain(cwSecretBody);
        expect(commentsAct.items[0].postContentWarning).toBe(cwLabel);
        expect(commentsAct.items[0].postContentPreview).toContain(cwLabel);

        const repliesActRes = await ctxB.request.get(
          `/api/users/${authB.user.id}/activity?tab=replies`,
        );
        expect(repliesActRes.status()).toBe(200);
        const repliesAct = await repliesActRes.json();
        expect(JSON.stringify(repliesAct)).not.toContain(cwSecretBody);
        expect(repliesAct.items[0].postContentWarning).toBe(cwLabel);
        expect(repliesAct.items[0].postContentPreview).toContain(cwLabel);

        // Verify PostDetailView sidebar related posts protects CW post title
        const pageB = await ctxB.newPage();
        await pageB.goto(`/posts/${normalPost.id}`);
        await expect(pageB.getByText(cwLabel)).toBeVisible();
        await expect(pageB.getByText(cwSecretBody)).toHaveCount(0);

        await pageB.screenshot({
          path: '/tmp/cw-related-sidebar.png',
          fullPage: false,
        });

        // Verify ProfileView comments & replies tabs protect CW post summary
        await pageB.goto(`/users/${authB.user.id}`);
        await pageB.getByRole('tab', { name: /评论/ }).click();
        await expect(pageB.getByText(`测试评论内容-${suffix}`)).toBeVisible();
        await expect(
          pageB.getByTestId('protected-summary-cw').first(),
        ).toContainText(cwLabel);
        await expect(pageB.getByText(cwSecretBody)).toHaveCount(0);

        await pageB.screenshot({
          path: '/tmp/cw-profile-activity.png',
          fullPage: false,
        });

        await pageB.getByRole('tab', { name: /回复/ }).click();
        await expect(pageB.getByText(`测试回复内容-${suffix}`)).toBeVisible();
        await expect(
          pageB.getByTestId('protected-summary-cw').first(),
        ).toContainText(cwLabel);
        await expect(pageB.getByText(cwSecretBody)).toHaveCount(0);

        // Suppress unused authA warning
        expect(authA.user.id).toBeTruthy();
      } finally {
        await ctxA.close();
        await ctxB.close();
      }
    });

    test('4. 主信息流中带 CW 且含引用动态的帖子折叠时隐藏引用卡片，展开后与详情页一致', async ({
      page,
    }) => {
      const suffix = Date.now().toString(36);
      await loginUser(
        page.request,
        makeEmail('quote-fold'),
        `引用测试${suffix}`,
      );

      const targetBody = `被引用的原动态内容-${suffix}`;
      const cwBody = `带警告的引用评论正文-${suffix}`;
      const cwLabel = `包含引用剧透-${suffix}`;

      const targetRes = await page.request.post('/api/posts', {
        data: { content: targetBody },
      });
      expect(targetRes.status()).toBe(201);
      const { post: targetPost } = await targetRes.json();

      const quotingRes = await page.request.post('/api/posts', {
        data: {
          content: cwBody,
          quotedPostId: targetPost.id,
          contentWarning: cwLabel,
        },
      });
      expect(quotingRes.status()).toBe(201);

      await page.setViewportSize({ width: 1280, height: 860 });
      await page.goto('/');

      const cwBanner = page
        .getByTestId('content-warning-banner')
        .filter({ hasText: cwLabel })
        .first();
      await expect(cwBanner).toBeVisible();

      const card = cwBanner.locator('xpath=ancestor::article[1]');
      // Collapsed state: both body and QuotedPostCard are hidden inside the card
      await expect(card.getByText(cwBody)).toHaveCount(0);
      await expect(card.getByTestId('quoted-post-card')).toHaveCount(0);

      await page.screenshot({
        path: '/tmp/cw-feed-quoted-collapsed.png',
        fullPage: false,
      });

      // Expand CW: both body and QuotedPostCard appear
      await card.getByTestId('content-warning-toggle').click();
      await expect(card.getByText(cwBody)).toBeVisible();
      await expect(card.getByTestId('quoted-post-card')).toBeVisible();
      await expect(card.getByTestId('quoted-post-card')).toContainText(
        targetBody,
      );
    });
  });
