import { type APIRequestContext, expect, test } from '@playwright/test';

const LAZY_POST_DETAIL_CHUNKS = [
  'ConfirmDialog-',
  'MuteOptionsDialog-',
  'PostEditHistoryDialog-',
  'PostEditorForm-',
  'PostInteractionsDialog-',
  'PostPollCard-',
  'ReportDialog-',
  'RepostMenu-',
  'SafetyActionMenu-',
  'SharePostMenu-',
];

function makeEmail(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}-${Date.now()}-${rand}@example.com`;
}

function makeSuffix(): string {
  return Math.random().toString(36).slice(2, 6);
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

const shouldCapture = process.env.CAPTURE_SCREENSHOTS === '1';

test.describe
  .serial('PostDetailView 低频弹窗与交互菜单按需懒加载', () => {
    test('普通阅读详情页不拉取 10 个低频 chunk，交互时单次点击自动展开并按需加载', async ({
      browser,
    }) => {
      const suffix = makeSuffix();
      const ctxAuthor = await browser.newContext({
        viewport: { width: 1280, height: 860 },
        userAgent:
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      });
      const ctxReader = await browser.newContext({
        viewport: { width: 1280, height: 860 },
        userAgent:
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      });

      try {
        await loginUser(
          ctxAuthor.request,
          makeEmail('pd-lazy-author'),
          `懒加载作者_${suffix}`,
        );
        await loginUser(
          ctxReader.request,
          makeEmail('pd-lazy-reader'),
          `懒加载读者_${suffix}`,
        );

        // 1) 创建一条普通文本动态，并由读者点赞以便互动统计行可点击
        const createPostRes = await ctxAuthor.request.post('/api/posts', {
          data: {
            content: `详情页按需懒加载回归测试动态_${suffix}：普通阅读不拉取低频弹窗与菜单 chunk`,
          },
        });
        expect(createPostRes.status()).toBe(201);
        const postId = (await createPostRes.json()).post.id as string;

        const likeRes = await ctxReader.request.post(
          `/api/posts/${postId}/like`,
        );
        expect(likeRes.status()).toBe(200);

        // 2) 读者直接访问详情页，监控所有 /assets/*.js 请求
        const readerPage = await ctxReader.newPage();
        const loadedAssets = new Set<string>();
        readerPage.on('response', (res) => {
          const url = res.url();
          const match = url.match(/\/assets\/([^/?#]+\.js)$/);
          if (match) {
            loadedAssets.add(match[1]);
          }
        });

        await readerPage.goto(`/posts/${postId}`);
        const detailView = readerPage.getByTestId('post-detail-view');
        await expect(detailView).toBeVisible();
        await expect(detailView).toContainText(
          `详情页按需懒加载回归测试动态_${suffix}`,
        );

        // 首屏已加载 PostDetailView，但未加载 10 个低频 chunk
        const initialAssets = Array.from(loadedAssets);
        expect(
          initialAssets.some((file) => file.startsWith('PostDetailView-')),
        ).toBe(true);
        for (const prefix of LAZY_POST_DETAIL_CHUNKS) {
          expect(
            initialAssets.some((file) => file.startsWith(prefix)),
            `普通阅读首屏不应下载 ${prefix}*.js`,
          ).toBe(false);
        }

        if (shouldCapture) {
          await readerPage.screenshot({
            path: '/tmp/post-detail-lazy-idle.png',
          });
        }

        // 3) 首次点击转发按钮：单次点击自动展开菜单并按需加载 RepostMenu
        await detailView.getByTestId(`repost-trigger-${postId}`).click();
        await expect(
          readerPage.getByRole('menu', { name: '转发选项' }),
        ).toBeVisible();
        expect(
          Array.from(loadedAssets).some((file) =>
            file.startsWith('RepostMenu-'),
          ),
        ).toBe(true);
        await readerPage.keyboard.press('Escape');

        // 4) 首次点击分享按钮：单次点击自动展开菜单并按需加载 SharePostMenu
        await detailView.getByRole('button', { name: '分享' }).click();
        await expect(
          readerPage.getByRole('menu', { name: '分享方式' }),
        ).toBeVisible();
        expect(
          Array.from(loadedAssets).some((file) =>
            file.startsWith('SharePostMenu-'),
          ),
        ).toBe(true);
        await readerPage.keyboard.press('Escape');

        // 5) 首次点击更多安全菜单按钮：单次点击自动展开并按需加载 SafetyActionMenu
        await detailView.getByTestId('post-detail-more-menu').click();
        const reportMenuItem = readerPage.getByRole('menuitem', {
          name: '举报动态',
        });
        await expect(reportMenuItem).toBeVisible();
        expect(
          Array.from(loadedAssets).some((file) =>
            file.startsWith('SafetyActionMenu-'),
          ),
        ).toBe(true);

        // 点击举报动态：按需加载 ReportDialog
        await reportMenuItem.click();
        await expect(readerPage.getByRole('dialog')).toBeVisible();
        expect(
          Array.from(loadedAssets).some((file) =>
            file.startsWith('ReportDialog-'),
          ),
        ).toBe(true);
        await readerPage.keyboard.press('Escape');

        // 6) 点击点赞统计：按需加载 PostInteractionsDialog
        await detailView.getByTestId('post-stat-likes').click();
        await expect(
          readerPage.getByTestId('post-interactions-dialog'),
        ).toBeVisible();
        expect(
          Array.from(loadedAssets).some((file) =>
            file.startsWith('PostInteractionsDialog-'),
          ),
        ).toBe(true);

        if (shouldCapture) {
          await readerPage.screenshot({
            path: '/tmp/post-detail-lazy-interactions.png',
          });
        }
        await readerPage.keyboard.press('Escape');
        await readerPage.close();

        // 7) 作者访问详情页：按需加载 PostEditorForm、PostEditHistoryDialog 与 ConfirmDialog
        const authorPage = await ctxAuthor.newPage();
        const authorAssets = new Set<string>();
        authorPage.on('response', (res) => {
          const match = res.url().match(/\/assets\/([^/?#]+\.js)$/);
          if (match) {
            authorAssets.add(match[1]);
          }
        });

        await authorPage.goto(`/posts/${postId}`);
        const authorDetail = authorPage.getByTestId('post-detail-view');
        await expect(authorDetail).toBeVisible();
        expect(
          Array.from(authorAssets).some((file) =>
            file.startsWith('PostEditorForm-'),
          ),
        ).toBe(false);
        expect(
          Array.from(authorAssets).some((file) =>
            file.startsWith('ConfirmDialog-'),
          ),
        ).toBe(false);

        // 点击编辑：加载 PostEditorForm 并保存
        await authorDetail.getByRole('button', { name: '编辑' }).click();
        await expect(
          authorDetail.getByTestId('inline-post-edit-form'),
        ).toBeVisible();
        expect(
          Array.from(authorAssets).some((file) =>
            file.startsWith('PostEditorForm-'),
          ),
        ).toBe(true);
        const editInput = authorDetail.getByTestId('edit-post-content-input');
        await editInput.fill(`已编辑后的详情页动态_${suffix}`);
        await authorDetail.getByTestId('save-post-edit-btn').click();
        await expect(authorDetail).toContainText(
          `已编辑后的详情页动态_${suffix}`,
        );

        // 点击删除：按需加载 ConfirmDialog
        await authorDetail.getByRole('button', { name: '删除' }).click();
        await expect(
          authorPage.getByTestId('delete-post-confirm-dialog'),
        ).toBeVisible();
        expect(
          Array.from(authorAssets).some((file) =>
            file.startsWith('ConfirmDialog-'),
          ),
        ).toBe(true);
        await authorPage.keyboard.press('Escape');
        await authorPage.close();

        // 8) 含投票的帖子详情页：按需加载 PostPollCard
        const pollPostRes = await ctxAuthor.request.post('/api/posts', {
          data: {
            content: `详情页投票懒加载测试_${suffix}`,
            poll: {
              options: ['选项 A', '选项 B'],
              durationSeconds: 86400,
            },
          },
        });
        expect(pollPostRes.status()).toBe(201);
        const pollPostId = (await pollPostRes.json()).post.id as string;

        const pollPage = await ctxReader.newPage();
        const pollAssets = new Set<string>();
        pollPage.on('response', (res) => {
          const match = res.url().match(/\/assets\/([^/?#]+\.js)$/);
          if (match) {
            pollAssets.add(match[1]);
          }
        });

        await pollPage.goto(`/posts/${pollPostId}`);
        await expect(pollPage.getByTestId('post-detail-view')).toContainText(
          '选项 A',
        );
        expect(
          Array.from(pollAssets).some((file) =>
            file.startsWith('PostPollCard-'),
          ),
        ).toBe(true);
        await pollPage.close();
      } finally {
        await ctxAuthor.close();
        await ctxReader.close();
      }
    });
  });
