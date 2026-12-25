import { type APIRequestContext, expect, test } from '@playwright/test';

function makeEmail(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}-${Date.now()}-${rand}@example.com`;
}

async function loginUser(
  request: APIRequestContext,
  email: string,
  nickname: string,
): Promise<{ id: string; email: string; nickname: string }> {
  const sendRes = await request.post('/api/auth/send-code', {
    data: { email },
  });
  expect(sendRes.status()).toBe(200);
  const sendJson = await sendRes.json();
  expect(sendJson.devCode).toMatch(/^\d{6}$/);

  const verifyRes = await request.post('/api/auth/verify-code', {
    data: { email, code: sendJson.devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
  const verifyJson = await verifyRes.json();
  expect(verifyJson.ok).toBe(true);
  return verifyJson.user;
}

// 1x1 PNG buffer for real upload testing
const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

async function uploadTestImage(request: APIRequestContext): Promise<string> {
  const res = await request.post('/api/uploads', {
    multipart: {
      file: {
        name: 'test-sensitive.png',
        mimeType: 'image/png',
        buffer: Buffer.from(TINY_PNG_BASE64, 'base64'),
      },
    },
  });
  expect(res.status()).toBe(201);
  const json = await res.json();
  return json.url as string;
}

const shouldCapture = process.env.CAPTURE_SCREENSHOTS === '1';

test.describe('DM shared post visibility, block, and content protection', () => {
  test('enforces write-time visibility, dynamic unavailable placeholder, and masked CW/sensitive cards in MessagesView', async ({
    page,
    browser,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 860 });

    const ctxAuthor = await browser.newContext();
    const ctxSender = await browser.newContext();
    const ctxOutsider = await browser.newContext();

    try {
      const author = await loginUser(
        ctxAuthor.request,
        makeEmail('dmsp-author'),
        '原作者小岚',
      );
      const sender = await loginUser(
        ctxSender.request,
        makeEmail('dmsp-sender'),
        '分享好友阿明',
      );
      const receiver = await loginUser(
        page.request,
        makeEmail('dmsp-recv'),
        '接收者小雨',
      );
      const outsider = await loginUser(
        ctxOutsider.request,
        makeEmail('dmsp-out'),
        '未关注路人',
      );

      // Sender and Receiver follow Author; Receiver also follows Sender so shared DMs enter the primary inbox
      expect(
        (
          await ctxSender.request.post(`/api/users/${author.id}/follow`)
        ).status(),
      ).toBe(200);
      expect(
        (await page.request.post(`/api/users/${author.id}/follow`)).status(),
      ).toBe(200);
      expect(
        (await page.request.post(`/api/users/${sender.id}/follow`)).status(),
      ).toBe(200);

      const imageUrl = await uploadTestImage(ctxAuthor.request);

      // 1. Author publishes a followers-only post
      const followersPostRes = await ctxAuthor.request.post('/api/posts', {
        data: {
          content: '仅关注者可见的私密讨论正文，非关注者绝不能看到',
          visibility: 'followers',
        },
      });
      expect(followersPostRes.status()).toBe(201);
      const followersPostId = (await followersPostRes.json()).post.id as string;

      // 2. Author publishes a CW post with image
      const cwPostRes = await ctxAuthor.request.post('/api/posts', {
        data: {
          content: '这里是隐藏在内容警告背后的剧透正文细节',
          contentWarning: '剧透警告',
          imageUrl,
        },
      });
      expect(cwPostRes.status()).toBe(201);
      const cwPostId = (await cwPostRes.json()).post.id as string;

      // 3. Author publishes a sensitive post with image
      const sensPostRes = await ctxAuthor.request.post('/api/posts', {
        data: {
          content: '包含敏感配图的动态说明',
          isSensitive: true,
          imageUrl,
        },
      });
      expect(sensPostRes.status()).toBe(201);
      const sensPostId = (await sensPostRes.json()).post.id as string;

      // Write-time check: sharing followers-only post to outsider is rejected with 403
      const rejectedShare = await ctxSender.request.post(
        `/api/posts/${followersPostId}/share-dm`,
        {
          data: { recipientIds: [outsider.id] },
        },
      );
      expect(rejectedShare.status()).toBe(403);
      const rejectedJson = await rejectedShare.json();
      expect(rejectedJson.blockedRecipientIds).toEqual([outsider.id]);
      expect(rejectedJson.error).toContain('隐私或权限限制');

      // Share all 3 posts to receiver while receiver still follows author
      const shareFollowersRes = await ctxSender.request.post(
        `/api/posts/${followersPostId}/share-dm`,
        {
          data: { recipientIds: [receiver.id], note: '这条仅关注者可见哦' },
        },
      );
      expect(shareFollowersRes.status()).toBe(201);
      const followersMsgId = (await shareFollowersRes.json()).messages[0]
        .id as string;

      const shareCwRes = await ctxSender.request.post(
        `/api/posts/${cwPostId}/share-dm`,
        {
          data: { recipientIds: [receiver.id] },
        },
      );
      expect(shareCwRes.status()).toBe(201);
      const cwMsgId = (await shareCwRes.json()).messages[0].id as string;

      const shareSensRes = await ctxSender.request.post(
        `/api/posts/${sensPostId}/share-dm`,
        {
          data: { recipientIds: [receiver.id] },
        },
      );
      expect(shareSensRes.status()).toBe(201);
      const sensMsgId = (await shareSensRes.json()).messages[0].id as string;

      // Receiver unfollows Author -> followers-only shared card must dynamically degrade
      expect(
        (await page.request.post(`/api/users/${author.id}/follow`)).status(),
      ).toBe(200);

      await page.goto('/messages');
      const listPane = page.getByTestId('messages-conversation-list');
      await expect(listPane).toBeVisible();
      await listPane.getByRole('button', { name: /分享好友阿明/ }).click();

      const chatPane = page.getByTestId('messages-chat-pane');
      await expect(chatPane).toBeVisible();

      // Unavailable card is rendered as non-clickable placeholder and does not leak content
      const unavailableCard = page.getByTestId(
        `dm-shared-post-unavailable-${followersMsgId}`,
      );
      await expect(unavailableCard).toBeVisible();
      await expect(unavailableCard).toContainText('该动态已被删除或不可查看');
      await expect(chatPane).not.toContainText(
        '仅关注者可见的私密讨论正文，非关注者绝不能看到',
      );

      // Clicking unavailable card does NOT navigate away from /messages
      await unavailableCard.click();
      await expect(page).toHaveURL(/\/messages/);

      // CW card shows ProtectedSummaryText warning box, hides spoiler text, and blurs thumbnail
      const cwCard = page.getByTestId(`dm-shared-post-card-${cwMsgId}`);
      await expect(cwCard).toBeVisible();
      await expect(cwCard.getByTestId('protected-summary-cw')).toContainText(
        '剧透警告',
      );
      await expect(cwCard).not.toContainText(
        '这里是隐藏在内容警告背后的剧透正文细节',
      );
      await expect(
        cwCard.getByTestId('protected-thumbnail-blur'),
      ).toHaveAttribute('data-sensitive-blurred', 'true');

      // Sensitive card blurs thumbnail
      const sensCard = page.getByTestId(`dm-shared-post-card-${sensMsgId}`);
      await expect(sensCard).toBeVisible();
      await expect(
        sensCard.getByTestId('protected-thumbnail-blur'),
      ).toHaveAttribute('data-sensitive-blurred', 'true');

      if (shouldCapture) {
        await page.screenshot({
          path: '/tmp/dm-share-protection-cards.png',
          fullPage: false,
        });
      }

      expect(pageErrors).toEqual([]);
    } finally {
      await ctxAuthor.close();
      await ctxSender.close();
      await ctxOutsider.close();
    }
  });
});
