import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { type APIRequestContext, expect, test } from '@playwright/test';

const require = createRequire(import.meta.url);
const { DatabaseSync } = require('node:sqlite') as {
  DatabaseSync: new (
    filename: string,
  ) => {
    prepare: (sql: string) => {
      run: (...params: unknown[]) => unknown;
      get: (...params: unknown[]) => Record<string, unknown> | undefined;
    };
    close: () => void;
  };
};
const fs = require('node:fs') as typeof import('node:fs');

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function findLocalD1SqlitePath(): string {
  const dir = path.resolve(
    __dirname,
    '../../.wrangler/state/v3/d1/miniflare-D1DatabaseObject',
  );
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.sqlite'))
    .map((f) => path.join(dir, f));
  if (files.length === 0) {
    throw new Error(`No local D1 sqlite file found under ${dir}`);
  }
  return files[0];
}

function makeEmail(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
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
  const { devCode } = (await sendRes.json()) as { devCode?: string };
  expect(devCode).toBeTruthy();

  const verifyRes = await request.post('/api/auth/verify-code', {
    data: { email, code: devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
  const data = (await verifyRes.json()) as {
    user: { id: string; email: string; nickname: string };
  };
  return data.user;
}

function createSolidPngBuffer(r: number, g: number, b: number): Buffer {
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
  const body = (await res.json()) as { url: string };
  return body.url;
}

const PNG_BUF_1 = createSolidPngBuffer(37, 99, 235);
const PNG_BUF_2 = createSolidPngBuffer(22, 163, 74);
const PNG_BUF_3 = createSolidPngBuffer(234, 88, 12);

test.describe('Admin Report Moderation Workbench & Dashboard Resilience', () => {
  test.describe.configure({ mode: 'serial' });

  test('1. 首次加载展示骨架屏、默认待处理分页、多图灯箱、长文展开、直达链接与重新打开流', async ({
    page,
    browser,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    const authorCtx = await browser.newContext();
    const reporterCtx = await browser.newContext();
    const tag = `rep_e2e_${Date.now()}`;
    const seededReportIds: string[] = [];

    try {
      const author = await loginUser(
        authorCtx.request,
        makeEmail('rep-wb-author'),
        `被举报作者_${tag.slice(-4)}`,
      );
      const reporter = await loginUser(
        reporterCtx.request,
        makeEmail('rep-wb-reporter'),
        `举报人_${tag.slice(-4)}`,
      );

      // 1) 上传 3 张测试图片并创建多图长文动态并举报
      const imgUrl1 = await uploadPng(authorCtx.request, 'rep1.png', PNG_BUF_1);
      const imgUrl2 = await uploadPng(authorCtx.request, 'rep2.png', PNG_BUF_2);
      const imgUrl3 = await uploadPng(authorCtx.request, 'rep3.png', PNG_BUF_3);

      const longBody = [
        `${tag} 多图长文举报测试第一段内容，用于验证默认折叠与一键展开全文。`,
        '第二段详细描述了社区内容审核工作台需要核验的上下文信息，确保管理员不必反复跳转。',
        '第三段补充了更多细节，长度超过 160 个字符并且包含超过 4 行文本，触发折叠展开按钮。',
        '第四段用于测试 line-clamp-4 折叠逻辑。',
        '第五段：TAIL_EXPANDED_MARKER_999 仅在展开全文后完整可见。',
      ].join('\n');

      const multiPostRes = await authorCtx.request.post('/api/posts', {
        data: {
          content: longBody,
          images: [
            { url: imgUrl1, alt: '第一张违规截图' },
            { url: imgUrl2, alt: '第二张违规截图' },
            { url: imgUrl3, alt: '第三张违规截图' },
          ],
        },
      });
      expect(multiPostRes.status()).toBe(201);
      const multiPostId = (await multiPostRes.json()).post.id as string;

      // 2) 创建一条评论用于测试评论直达链接
      const commentRes = await authorCtx.request.post(
        `/api/posts/${multiPostId}/comments`,
        {
          data: { content: `${tag} 需要定位的目标评论内容` },
        },
      );
      expect(commentRes.status()).toBe(201);
      const commentId = (await commentRes.json()).comment.id as string;

      // 通过真实 POST /api/reports 举报多图动态、评论、用户
      const repMultiRes = await reporterCtx.request.post('/api/reports', {
        data: {
          targetType: 'post',
          targetId: multiPostId,
          reasonCategory: 'spam',
          details: '多图广告引流',
        },
      });
      expect(repMultiRes.status()).toBe(201);
      const multiReportId = (await repMultiRes.json()).report.id as string;
      seededReportIds.push(multiReportId);

      const repCommentRes = await reporterCtx.request.post('/api/reports', {
        data: {
          targetType: 'comment',
          targetId: commentId,
          reasonCategory: 'harassment',
          details: '评论人身攻击',
        },
      });
      expect(repCommentRes.status()).toBe(201);
      const commentReportId = (await repCommentRes.json()).report.id as string;
      seededReportIds.push(commentReportId);

      const repUserRes = await reporterCtx.request.post('/api/reports', {
        data: {
          targetType: 'user',
          targetId: author.id,
          reasonCategory: 'impersonation',
          details: '冒充他人账号',
        },
      });
      expect(repUserRes.status()).toBe(201);
      const userReportId = (await repUserRes.json()).report.id as string;
      seededReportIds.push(userReportId);

      // 3) 通过本地 D1 直接插入 1 条旧版单图快照举报 + 19 条历史待处理举报（总计 > 20 条，触发第 2 页）
      const sqliteDb = new DatabaseSync(findLocalD1SqlitePath());
      const legacyReportId = `${tag}_legacy_img_report`;
      seededReportIds.push(legacyReportId);
      const baseMs = Date.now() - 300_000;

      try {
        sqliteDb
          .prepare(
            `INSERT INTO content_reports
               (id, reporter_id, target_type, target_id, target_author_id, reason_category, details, content_snapshot, status, resolution_note, handled_at, created_at, updated_at)
             VALUES (?, ?, 'post', ?, ?, 'inappropriate', '旧版单图快照测试', ?, 'pending', '', NULL, ?, ?)`,
          )
          .run(
            legacyReportId,
            reporter.id,
            `${tag}_legacy_post`,
            author.id,
            JSON.stringify({
              type: 'post',
              postId: `${tag}_legacy_post`,
              authorNickname: author.nickname,
              content: `${tag} 旧版仅含 imageUrl 的历史举报快照`,
              imageUrl: imgUrl2,
              createdAt: new Date(baseMs + 250_000).toISOString(),
            }),
            new Date(baseMs + 250_000).toISOString(),
            new Date(baseMs + 250_000).toISOString(),
          );

        for (let i = 1; i <= 19; i += 1) {
          const rid = `${tag}_bulk_pending_${String(i).padStart(2, '0')}`;
          seededReportIds.push(rid);
          const ts = new Date(baseMs + i * 1000).toISOString();
          sqliteDb
            .prepare(
              `INSERT INTO content_reports
                 (id, reporter_id, target_type, target_id, target_author_id, reason_category, details, content_snapshot, status, resolution_note, handled_at, created_at, updated_at)
               VALUES (?, ?, 'post', ?, ?, 'other', ?, ?, 'pending', '', NULL, ?, ?)`,
            )
            .run(
              rid,
              reporter.id,
              `${tag}_bulk_post_${i}`,
              author.id,
              `批量待处理举报 #${i}`,
              JSON.stringify({
                type: 'post',
                postId: `${tag}_bulk_post_${i}`,
                authorNickname: author.nickname,
                content: `${tag} 历史分页测试内容 #${i}`,
                createdAt: ts,
              }),
              ts,
              ts,
            );
        }
      } finally {
        sqliteDb.close();
      }

      // 登录管理员，并短暂延迟 /api/admin/reports 以验证首次加载骨架屏
      const loginRes = await page.request.post('/api/admin/login', {
        data: {
          password:
            process.env.ADMIN_INITIAL_PASSWORD ||
            'e2e-test-admin-password-2026',
        },
      });
      expect(loginRes.status()).toBe(200);

      let delayedOnce = true;
      await page.route('**/api/admin/reports*', async (route) => {
        if (delayedOnce) {
          delayedOnce = false;
          await new Promise((resolve) => setTimeout(resolve, 600));
        }
        await route.continue();
      });

      await page.goto('/admin');
      await expect(page.getByTestId('admin-dashboard-skeleton')).toBeVisible({
        timeout: 5000,
      });

      // 加载完成后骨架屏消失，举报区默认停留在「待处理」并展示分页栏
      await expect(page.getByTestId('admin-dashboard-skeleton')).toBeHidden({
        timeout: 10000,
      });
      const reportsSection = page.getByTestId('admin-reports-section');
      await expect(reportsSection).toBeVisible();
      await expect(
        page.getByTestId('report-status-filter-pending'),
      ).toHaveClass(/bg-accent/);

      const paginationInfo = page.getByTestId('admin-reports-pagination-info');
      await expect(paginationInfo).toBeVisible();
      await expect(paginationInfo).toContainText('第 1 /');

      // 验证多图缩略图、长文展开/收起、灯箱多图切换
      const multiCard = page.getByTestId(`admin-report-card-${multiReportId}`);
      await expect(multiCard).toBeVisible();
      const snapshotText = page.getByTestId(
        `report-snapshot-content-${multiReportId}`,
      );
      await expect(snapshotText).toHaveClass(/line-clamp-4/);
      const expandBtn = page.getByTestId(
        `report-snapshot-expand-${multiReportId}`,
      );
      await expect(expandBtn).toContainText('展开全文');
      await expandBtn.click();
      await expect(snapshotText).not.toHaveClass(/line-clamp-4/);
      await expect(expandBtn).toContainText('收起');

      // 验证旧版 imageUrl 回退单图预览
      const legacyCard = page.getByTestId(
        `admin-report-card-${legacyReportId}`,
      );
      await expect(
        legacyCard.getByTestId(`report-snapshot-image-${legacyReportId}-0`),
      ).toBeVisible();

      // 验证评论直达链接 (?commentId=) 与用户主页直达链接 (/users/)
      const commentLink = page.getByTestId(
        `report-target-link-${commentReportId}`,
      );
      await expect(commentLink).toHaveAttribute(
        'href',
        `/posts/${encodeURIComponent(multiPostId)}?commentId=${encodeURIComponent(commentId)}`,
      );
      await expect(commentLink).toHaveAttribute('target', '_blank');

      const userLink = page.getByTestId(`report-user-link-${userReportId}`);
      await expect(userLink).toHaveAttribute(
        'href',
        `/users/${encodeURIComponent(author.id)}`,
      );
      const authorLink = page.getByTestId(
        `report-author-link-${multiReportId}`,
      );
      await expect(authorLink).toHaveAttribute(
        'href',
        `/users/${encodeURIComponent(author.id)}`,
      );

      await multiCard.scrollIntoViewIfNeeded();
      await page.screenshot({
        path: '/tmp/admin-report-workbench-overview.png',
      });

      // 点击第 1 张缩略图打开灯箱并切换至下一张
      await multiCard
        .getByTestId(`report-snapshot-image-${multiReportId}-0`)
        .click();
      const lightbox = page.getByTestId('image-lightbox-dialog');
      await expect(lightbox).toBeVisible();
      await expect(page.getByTestId('lightbox-counter')).toHaveText('1 / 3');
      await page.getByTestId('lightbox-next-button').click();
      await expect(page.getByTestId('lightbox-counter')).toHaveText('2 / 3');
      await page.screenshot({
        path: '/tmp/admin-report-lightbox.png',
      });
      await page.getByTestId('lightbox-close-button').click();
      await expect(lightbox).toBeHidden();

      // 测试分页：点击下一页加载第 2 页
      await page.getByTestId('admin-reports-next-btn').click();
      await expect(paginationInfo).toContainText('第 2 /');
      await page.getByTestId('admin-reports-prev-btn').click();
      await expect(paginationInfo).toContainText('第 1 /');

      // 测试结案时间展示、同态禁用与「重新打开」恢复流
      await page.getByTestId(`report-resolve-btn-${multiReportId}`).click();
      await expect(multiCard).toBeHidden({ timeout: 10000 });

      await page.getByTestId('report-status-filter-resolved').click();
      const resolvedCard = page.getByTestId(
        `admin-report-card-${multiReportId}`,
      );
      await expect(resolvedCard).toBeVisible({ timeout: 10000 });
      await expect(
        resolvedCard.getByTestId(`report-handled-at-${multiReportId}`),
      ).toBeVisible();
      await expect(
        resolvedCard.getByTestId(`report-resolve-btn-${multiReportId}`),
      ).toBeDisabled();
      const reopenBtn = resolvedCard.getByTestId(
        `report-reopen-btn-${multiReportId}`,
      );
      await expect(reopenBtn).toBeVisible();
      await resolvedCard.scrollIntoViewIfNeeded();
      await page.screenshot({
        path: '/tmp/admin-report-reopen.png',
      });

      // 点击重新打开，状态恢复 pending 且 handledAt 清空
      await reopenBtn.click();
      await expect(resolvedCard).toBeHidden({ timeout: 10000 });
      await page.getByTestId('report-status-filter-pending').click();
      const reopenedCard = page.getByTestId(
        `admin-report-card-${multiReportId}`,
      );
      await expect(reopenedCard).toBeVisible({ timeout: 10000 });
      await expect(
        reopenedCard.getByTestId(`report-handled-at-${multiReportId}`),
      ).toHaveCount(0);
    } finally {
      // 清理本用例写入的举报数据，避免污染后续 E2E 用例
      if (seededReportIds.length > 0) {
        const sqliteDb = new DatabaseSync(findLocalD1SqlitePath());
        try {
          const stmt = sqliteDb.prepare(
            'DELETE FROM content_reports WHERE id = ?',
          );
          for (const id of seededReportIds) {
            stmt.run(id);
          }
        } finally {
          sqliteDb.close();
        }
      }
      await authorCtx.close();
      await reporterCtx.close();
    }
  });

  test('2. 热榜与工单接口 500 时仅故障模块报错，举报审核队列正常渲染并可删帖结案', async ({
    page,
    browser,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    const authorCtx = await browser.newContext();
    const reporterCtx = await browser.newContext();
    const tag = `rep_res_${Date.now()}`;
    let reportId = '';

    try {
      await loginUser(
        authorCtx.request,
        makeEmail('rep-res-author'),
        `容错作者_${tag.slice(-4)}`,
      );
      await loginUser(
        reporterCtx.request,
        makeEmail('rep-res-reporter'),
        `容错举报人_${tag.slice(-4)}`,
      );

      const postRes = await authorCtx.request.post('/api/posts', {
        data: { content: `${tag} 热榜故障期间需要紧急删帖的违规动态` },
      });
      expect(postRes.status()).toBe(201);
      const postId = (await postRes.json()).post.id as string;

      const repRes = await reporterCtx.request.post('/api/reports', {
        data: {
          targetType: 'post',
          targetId: postId,
          reasonCategory: 'spam',
          details: '紧急违规下架测试',
        },
      });
      expect(repRes.status()).toBe(201);
      reportId = (await repRes.json()).report.id as string;

      const loginRes = await page.request.post('/api/admin/login', {
        data: {
          password:
            process.env.ADMIN_INITIAL_PASSWORD ||
            'e2e-test-admin-password-2026',
        },
      });
      expect(loginRes.status()).toBe(200);

      // 模拟热榜接口与反馈工单接口同时返回 500
      await page.route('**/api/admin/trends/status', async (route) => {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: '热榜服务临时异常' }),
        });
      });
      await page.route('**/api/admin/feedback-tickets', async (route) => {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: '反馈工单服务临时异常' }),
        });
      });

      await page.goto('/admin');

      // 概览设置与举报队列无报错，正常渲染（默认首屏即展示审核队列）
      await expect(
        page.getByTestId('admin-dashboard-error-banner'),
      ).toHaveCount(0);
      await expect(page.getByTestId('admin-reports-error-banner')).toHaveCount(
        0,
      );

      const reportCard = page.getByTestId(`admin-report-card-${reportId}`);
      await expect(reportCard).toBeVisible({ timeout: 10000 });

      // 切换至热榜与工单分栏，验证仅对应模块展示局部错误横幅与重试按钮
      await page.getByTestId('admin-tab-trends').click();
      await expect(page.getByTestId('admin-trends-error-banner')).toContainText(
        '热榜服务临时异常',
      );
      await expect(page.getByTestId('admin-trends-retry-btn')).toBeVisible();
      await page.screenshot({
        path: '/tmp/admin-dashboard-fault-isolation.png',
      });

      await page.getByTestId('admin-tab-tickets').click();
      await expect(
        page.getByTestId('admin-tickets-error-banner'),
      ).toContainText('反馈工单服务临时异常');
      await expect(page.getByTestId('admin-tickets-retry-btn')).toBeVisible();

      // 切回审核队列，在故障期间完成删帖并结案
      await page.getByTestId('admin-tab-reports').click();
      await expect(reportCard).toBeVisible({ timeout: 10000 });
      await reportCard
        .getByTestId(`report-delete-resolve-btn-${reportId}`)
        .click();
      const confirmDialog = page.getByTestId(
        'admin-delete-report-target-confirm-dialog',
      );
      await expect(confirmDialog).toBeVisible();
      await confirmDialog
        .getByRole('button', { name: '确认删除并结案' })
        .click();
      await expect(confirmDialog).toBeHidden({ timeout: 10000 });
      await expect(reportCard).toBeHidden({ timeout: 10000 });

      // 验证帖子已被删除
      const checkPostRes = await page.request.get(`/api/posts/${postId}`);
      expect(checkPostRes.status()).toBe(404);
    } finally {
      if (reportId) {
        const sqliteDb = new DatabaseSync(findLocalD1SqlitePath());
        try {
          sqliteDb
            .prepare('DELETE FROM content_reports WHERE id = ?')
            .run(reportId);
        } finally {
          sqliteDb.close();
        }
      }
      await authorCtx.close();
      await reporterCtx.close();
    }
  });
});
