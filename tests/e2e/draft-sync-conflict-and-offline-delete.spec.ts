import { type APIRequestContext, expect, test } from '@playwright/test';
import { openInlineComposer } from './helpers/composer';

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

test.describe('Cloud draft 409 conflict isolation, sync error retry, and offline delete queue', () => {
  test('isolates background 409 conflict per draftId, renders full banner details, and saves conflicted draft B without touching active draft A', async ({
    page,
  }) => {
    const user = await loginUser(
      page.request,
      makeEmail('draft-conflict'),
      '冲突测试作者',
    );

    const draftAId = 'draft-a-active';
    const draftBId = 'draft-b-background';
    const draftAContent = '草稿 A：当前正在专注编辑的内容';
    const draftBLocalContent = '草稿 B：本机尚未同步的宝贵修改';
    const draftBCloudContent = '草稿 B：在手机端 Safari 更新的云端版本';
    const cloudUpdatedAt = new Date(Date.now() - 5 * 60_000).toISOString();

    const cloudDraftA = {
      id: draftAId,
      revision: 3,
      deviceLabel: 'Chrome · macOS',
      createdAt: cloudUpdatedAt,
      updatedAt: cloudUpdatedAt,
      payload: {
        content: draftAContent,
        dismissedImageUrls: [],
        posts: [{ content: draftAContent, dismissedImageUrls: [] }],
        activeIndex: 0,
        updatedAt: Date.now() - 60_000,
      },
    };
    const cloudDraftB = {
      id: draftBId,
      revision: 2,
      deviceLabel: 'Safari · iOS',
      createdAt: cloudUpdatedAt,
      updatedAt: cloudUpdatedAt,
      payload: {
        content: draftBCloudContent,
        dismissedImageUrls: [],
        posts: [{ content: draftBCloudContent, dismissedImageUrls: [] }],
        activeIndex: 0,
        updatedAt: Date.parse(cloudUpdatedAt),
      },
    };

    await page.route('**/api/drafts', async (route) => {
      const method = route.request().method();
      if (method === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            drafts: [cloudDraftA, cloudDraftB],
            total: 2,
            maxLimit: 20,
          }),
        });
        return;
      }
      if (method === 'POST') {
        const body = route.request().postDataJSON() as {
          id?: string;
          payload: { content?: string };
        };
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({
            ok: true,
            maxLimit: 20,
            draft: {
              id: body.id ?? `created-${Date.now()}`,
              revision: 1,
              deviceLabel: 'Chrome · macOS',
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
              payload: {
                content: body.payload.content ?? '',
                dismissedImageUrls: [],
                posts: [
                  {
                    content: body.payload.content ?? '',
                    dismissedImageUrls: [],
                  },
                ],
                activeIndex: 0,
                updatedAt: Date.now(),
              },
            },
          }),
        });
        return;
      }
      await route.continue();
    });

    await page.route(`**/api/drafts/${draftBId}`, async (route) => {
      if (route.request().method() === 'PUT') {
        await route.fulfill({
          status: 409,
          contentType: 'application/json',
          body: JSON.stringify({
            error: '草稿版本冲突',
            conflict: true,
            draft: cloudDraftB,
          }),
        });
        return;
      }
      await route.continue();
    });

    // Seed localStorage with Draft A active (synced) and Draft B unsynced local edit
    await page.addInitScript(
      ({ uid, aId, bId, aText, bText }) => {
        window.localStorage.setItem(
          `dev-community:post-drafts-cloud-migrated:v1:${uid}`,
          '1',
        );
        window.localStorage.setItem(
          `dev-community:post-drafts:v2:${uid}`,
          JSON.stringify({
            version: 2,
            activeDraftId: aId,
            drafts: [
              {
                id: aId,
                content: aText,
                dismissedImageUrls: [],
                posts: [{ content: aText, dismissedImageUrls: [] }],
                activeIndex: 0,
                updatedAt: Date.now() - 10_000,
                revision: 3,
                deviceLabel: 'Chrome · macOS',
                cloudSynced: true,
              },
              {
                id: bId,
                content: bText,
                dismissedImageUrls: [],
                posts: [{ content: bText, dismissedImageUrls: [] }],
                activeIndex: 0,
                updatedAt: Date.now() - 5_000,
                revision: 1,
                deviceLabel: 'Chrome · macOS',
                cloudSynced: false,
              },
            ],
          }),
        );
      },
      {
        uid: user.id,
        aId: draftAId,
        bId: draftBId,
        aText: draftAContent,
        bText: draftBLocalContent,
      },
    );

    await page.goto('/');
    const textarea = await openInlineComposer(page);
    await expect(textarea).toHaveValue(draftAContent);

    // Background conflict on draft B must NOT show top conflict banner while draft A is active
    await expect(
      page.getByTestId('composer-drafts-conflict-count'),
    ).toContainText('冲突 1');
    await expect(
      page.getByTestId('composer-draft-conflict-banner'),
    ).toBeHidden();

    // Open drafts box and inspect conflict badge & locate button on draft B
    await page.getByTestId('composer-drafts-toggle-btn').click();
    const draftBItem = page.locator(
      `[data-testid="composer-draft-item"][data-draft-id="${draftBId}"]`,
    );
    await expect(draftBItem).toHaveAttribute('data-draft-conflict', 'true');
    await expect(
      draftBItem.getByTestId('composer-draft-item-conflict-badge'),
    ).toContainText('云端冲突');
    await expect(
      draftBItem.getByTestId('composer-draft-item-conflict-locate'),
    ).toBeVisible();

    if (process.env.CAPTURE_SCREENSHOTS) {
      await page.screenshot({
        path: '/tmp/draft-conflict-list.png',
        fullPage: false,
      });
    }

    // Locate draft B -> switches to draft B and shows full conflict banner details
    await draftBItem.getByTestId('composer-draft-item-conflict-locate').click();
    await expect(textarea).toHaveValue(draftBLocalContent);

    const banner = page.getByTestId('composer-draft-conflict-banner');
    await expect(banner).toBeVisible();
    await expect(
      banner.getByTestId('composer-draft-conflict-draft-title'),
    ).toContainText('草稿 B：本机尚未同步的宝贵修改');
    await expect(
      banner.getByTestId('composer-draft-conflict-device'),
    ).toContainText('Safari · iOS');
    await expect(
      banner.getByTestId('composer-draft-conflict-updated-at'),
    ).toBeVisible();
    await expect(
      banner.getByTestId('composer-draft-conflict-cloud-preview'),
    ).toContainText(draftBCloudContent);

    if (process.env.CAPTURE_SCREENSHOTS) {
      await page.screenshot({
        path: '/tmp/draft-conflict-banner.png',
        fullPage: false,
      });
    }

    // Click "另存为新草稿" -> draft B local edits saved as new draft, draft B slot updated to cloud, draft A untouched
    await banner.getByTestId('composer-draft-conflict-save-as-new').click();
    await expect(banner).toBeHidden();

    const storedDrafts = await page.evaluate((uid) => {
      const raw = window.localStorage.getItem(
        `dev-community:post-drafts:v2:${uid}`,
      );
      return raw ? JSON.parse(raw).drafts : [];
    }, user.id);

    expect(storedDrafts).toHaveLength(3);
    expect(
      storedDrafts.some(
        (d: { id: string; content: string }) =>
          d.id === draftAId && d.content === draftAContent,
      ),
    ).toBe(true);
    expect(
      storedDrafts.some(
        (d: { id: string; content: string }) =>
          d.id === draftBId && d.content === draftBCloudContent,
      ),
    ).toBe(true);
    expect(
      storedDrafts.some(
        (d: { id: string; content: string }) =>
          d.id !== draftAId &&
          d.id !== draftBId &&
          d.content === draftBLocalContent,
      ),
    ).toBe(true);
  });

  test('shows categorized sync errors for HTTP 413, HTTP 500, and offline, and recovers via one-click retry', async ({
    page,
    context,
  }) => {
    await loginUser(page.request, makeEmail('draft-errors'), '错误重试作者');

    let mode: '413' | '500' | 'ok' = '413';

    await page.route('**/api/drafts', async (route) => {
      if (route.request().method() === 'POST') {
        if (mode === '413') {
          await route.fulfill({
            status: 413,
            contentType: 'application/json',
            body: JSON.stringify({ error: '草稿内容超过 64 KiB 限制' }),
          });
          return;
        }
        if (mode === '500') {
          await route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ error: 'Internal Server Error' }),
          });
          return;
        }
      }
      await route.continue();
    });

    await page.goto('/');
    const textarea = await openInlineComposer(page);
    await textarea.fill('触发 413 超限与 500 重试测试的草稿内容');

    const syncStatus = page.getByTestId('composer-draft-sync-status');
    await expect(syncStatus).toHaveAttribute('data-sync-status', 'local_only');
    await expect(syncStatus).toHaveAttribute(
      'data-sync-error-code',
      'payload_too_large',
    );
    await expect(
      page.getByTestId('composer-draft-sync-error-reason'),
    ).toContainText('64 KiB');
    await expect(
      page.getByTestId('composer-draft-sync-retry-btn'),
    ).toBeVisible();

    if (process.env.CAPTURE_SCREENSHOTS) {
      await page.screenshot({
        path: '/tmp/draft-sync-error-413.png',
        fullPage: false,
      });
    }

    // Switch to HTTP 500 and click retry
    mode = '500';
    await page.getByTestId('composer-draft-sync-retry-btn').click();
    await expect(syncStatus).toHaveAttribute(
      'data-sync-error-code',
      'server_error',
    );
    await expect(
      page.getByTestId('composer-draft-sync-error-reason'),
    ).toContainText('云端服务暂时不可用');

    // Switch to OK and click retry -> recovers to synced
    mode = 'ok';
    await page.getByTestId('composer-draft-sync-retry-btn').click();
    await expect(syncStatus).toHaveAttribute('data-sync-status', 'synced');
    await expect(syncStatus).toContainText('已同步云端');

    // Simulate offline -> shows offline reason -> come back online and retry -> synced
    await context.setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));
    await expect(syncStatus).toHaveAttribute('data-sync-status', 'local_only');
    await expect(syncStatus).toHaveAttribute('data-sync-error-code', 'offline');
    await expect(
      page.getByTestId('composer-draft-sync-error-reason'),
    ).toContainText('当前离线');

    await context.setOffline(false);
    await page.getByTestId('composer-draft-sync-retry-btn').click();
    await expect(syncStatus).toHaveAttribute('data-sync-status', 'synced');
  });

  test('persists offline delete queue across reload to prevent resurrection and flushes on reconnect', async ({
    page,
  }) => {
    const user = await loginUser(
      page.request,
      makeEmail('draft-offline-del'),
      '离线删稿作者',
    );

    const draftText = `离线删除防复活测试草稿 ${Date.now()}`;
    const createRes = await page.request.post('/api/drafts', {
      data: {
        payload: {
          content: draftText,
          dismissedImageUrls: [],
          posts: [{ content: draftText, dismissedImageUrls: [] }],
          activeIndex: 0,
          updatedAt: Date.now(),
        },
      },
    });
    expect(createRes.status()).toBe(201);
    const createdDraft = (await createRes.json()).draft as { id: string };

    let failDelete = true;
    let deleteSucceededCalls = 0;

    await page.route(`**/api/drafts/${createdDraft.id}`, async (route) => {
      if (route.request().method() === 'DELETE') {
        if (failDelete) {
          await route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ error: 'Offline simulated error' }),
          });
          return;
        }
        deleteSucceededCalls += 1;
      }
      await route.continue();
    });

    await page.goto('/');
    await openInlineComposer(page);

    // Wait for cloud draft to appear in drafts box
    await expect(page.getByTestId('composer-drafts-toggle-btn')).toContainText(
      '草稿箱 (1)',
    );
    await page.getByTestId('composer-drafts-toggle-btn').click();
    const targetItem = page.locator(
      `[data-testid="composer-draft-item"][data-draft-id="${createdDraft.id}"]`,
    );
    await expect(targetItem).toBeVisible();

    // Delete while DELETE fails -> removed locally and persisted in pending-deletes queue
    await targetItem.getByTestId('composer-draft-delete-btn').click();
    await expect(targetItem).toBeHidden();

    const pendingKey = `dev-community:post-drafts-pending-deletes:v1:${user.id}`;
    await expect
      .poll(async () =>
        page.evaluate((k) => window.localStorage.getItem(k), pendingKey),
      )
      .toContain(createdDraft.id);

    // Reload page while DELETE still fails and server still returns the draft -> must NOT resurrect
    await page.reload();
    await openInlineComposer(page);
    await expect(page.getByTestId('composer-drafts-toggle-btn')).toBeHidden();

    // Restore network / allow DELETE to succeed and trigger online event -> flushes queue & deletes on server
    failDelete = false;
    await page.evaluate(() => window.dispatchEvent(new Event('online')));

    await expect.poll(() => deleteSucceededCalls).toBeGreaterThanOrEqual(1);
    await expect
      .poll(async () =>
        page.evaluate((k) => window.localStorage.getItem(k), pendingKey),
      )
      .toBeNull();

    // Verify cloud draft is actually deleted on server
    const listAfter = await page.request.get('/api/drafts');
    expect(listAfter.status()).toBe(200);
    const listJson = (await listAfter.json()) as {
      drafts: Array<{ id: string }>;
    };
    expect(listJson.drafts.some((d) => d.id === createdDraft.id)).toBe(false);
  });
});
