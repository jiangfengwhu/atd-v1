import { type APIRequestContext, expect, test } from '@playwright/test';
import { openInlineComposer } from './helpers/composer';

const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

const shouldCapture = process.env.CAPTURE_SCREENSHOTS === '1';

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
  const sendJson = (await sendRes.json()) as { devCode?: string };
  expect(sendJson.devCode).toMatch(/^\d{6}$/);

  const verifyRes = await request.post('/api/auth/verify-code', {
    data: { email, code: sendJson.devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
  const verifyJson = (await verifyRes.json()) as {
    ok: boolean;
    user: { id: string; email: string; nickname: string };
  };
  expect(verifyJson.ok).toBe(true);
  return verifyJson.user;
}

async function createPendingScheduledPost(
  request: APIRequestContext,
  content: string,
): Promise<string> {
  const futureIso = new Date(Date.now() + 90 * 60 * 1000).toISOString();
  const res = await request.post('/api/scheduled-posts', {
    data: {
      content,
      scheduledAt: futureIso,
    },
  });
  expect(res.status()).toBe(201);
  const json = (await res.json()) as { scheduledPost: { id: string } };
  return json.scheduledPost.id;
}

interface StoredDraftV2 {
  version: number;
  activeDraftId: string | null;
  drafts: Array<{
    id: string;
    content: string;
    visibility?: string;
    replyPolicy?: string;
    quotePolicy?: string;
  }>;
}

async function readLocalDraftStore(
  page: import('@playwright/test').Page,
  userId: string,
): Promise<StoredDraftV2 | null> {
  return page.evaluate((uid) => {
    const raw = window.localStorage.getItem(
      `dev-community:post-drafts:v2:${uid}`,
    );
    if (!raw) return null;
    try {
      return JSON.parse(raw) as StoredDraftV2;
    } catch {
      return null;
    }
  }, userId);
}

test.describe('Scheduled edit session isolation & draft preservation', () => {
  test('flushes unsaved draft before scheduled edit, blocks draft writes/deletes during edit, and restores original draft on submit and exit', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    await page.setViewportSize({ width: 1280, height: 900 });

    const tag = `Iso${Date.now().toString().slice(-5)}`;
    const user = await loginUser(
      page.request,
      makeEmail('sched-iso'),
      `${tag}_User`,
    );
    const scheduledInitial = `原定时动态内容 ${tag}`;
    const scheduledId = await createPendingScheduledPost(
      page.request,
      scheduledInitial,
    );

    await page.goto('/');
    const textarea = await openInlineComposer(page);
    const composerForm = page.locator('form').filter({ has: textarea }).first();

    // Type draft text and immediately click scheduled queue -> edit WITHOUT waiting for debounce
    const originalDraftText = `正在编写的重要普通草稿 ${tag}`;
    await textarea.fill(originalDraftText);

    const queueBtn = composerForm.getByTestId(
      'composer-scheduled-queue-button',
    );
    await expect(queueBtn).toBeVisible();
    await queueBtn.click();

    const dialog = page.getByTestId('scheduled-posts-dialog');
    await expect(dialog).toBeVisible();
    const card = dialog.locator(
      `[data-testid="scheduled-post-card"][data-scheduled-id="${scheduledId}"]`,
    );
    await expect(card).toBeVisible();

    // Track cloud draft writes/deletes during scheduled edit session
    let trackingDraftMutations = false;
    const draftMutationsDuringEdit: Array<{ method: string; url: string }> = [];
    page.on('request', (req) => {
      if (!trackingDraftMutations) return;
      if (
        req.url().includes('/api/drafts') &&
        ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method())
      ) {
        draftMutationsDuringEdit.push({
          method: req.method(),
          url: req.url(),
        });
      }
    });

    // Click 编辑 on scheduled post
    const flushSyncPromise = page
      .waitForResponse(
        (res) =>
          res.url().includes('/api/drafts') &&
          ['POST', 'PUT'].includes(res.request().method()),
        { timeout: 5000 },
      )
      .catch(() => null);

    await card.getByTestId('scheduled-edit-btn').click();
    await expect(dialog).toBeHidden();

    // Wait for initial flush sync of original draft to settle before tracking mutations
    await flushSyncPromise;

    // Verify scheduled-edit status banner & exit button
    const editBanner = composerForm.getByTestId(
      'composer-editing-scheduled-banner',
    );
    await expect(editBanner).toBeVisible();
    await expect(editBanner).toContainText('正在编辑定时动态，原草稿已暂存');
    await expect(
      composerForm.getByTestId('composer-exit-scheduled-edit-btn'),
    ).toBeVisible();
    await expect(textarea).toHaveValue(scheduledInitial);

    if (shouldCapture) {
      await composerForm.screenshot({
        path: '/tmp/scheduled-edit-isolation-banner.png',
      });
    }

    // Verify original draft was flushed immediately to localStorage
    const storeOnEnter = await readLocalDraftStore(page, user.id);
    expect(storeOnEnter).not.toBeNull();
    expect(storeOnEnter?.drafts.length).toBe(1);
    const originalDraftId = storeOnEnter?.drafts[0]?.id;
    expect(originalDraftId).toBeTruthy();
    expect(storeOnEnter?.drafts[0]?.content).toBe(originalDraftText);

    // Start tracking any draft mutations during scheduled edit
    trackingDraftMutations = true;

    // Edit scheduled post text, visibility, and blur textarea + wait beyond debounce
    const scheduledUpdated = `修改后的定时动态正文 ${tag}`;
    await textarea.fill(scheduledUpdated);
    await textarea.blur();
    await page.waitForTimeout(700);

    // Verify local draft was NOT overwritten and zero cloud draft mutations happened
    const storeDuringEdit = await readLocalDraftStore(page, user.id);
    expect(storeDuringEdit?.drafts.length).toBe(1);
    expect(storeDuringEdit?.drafts[0]?.id).toBe(originalDraftId);
    expect(storeDuringEdit?.drafts[0]?.content).toBe(originalDraftText);
    expect(draftMutationsDuringEdit).toEqual([]);

    // Submit scheduled update
    const [patchRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().includes(`/api/scheduled-posts/${scheduledId}`) &&
          res.request().method() === 'PATCH',
      ),
      composerForm.locator('button[type="submit"]').first().click(),
    ]);
    expect(patchRes.status()).toBe(200);

    // Wait briefly to confirm no delayed delete or overwrite runs
    await page.waitForTimeout(500);
    trackingDraftMutations = false;

    // Zero draft mutations (especially DELETE!) during scheduled edit & submit
    expect(draftMutationsDuringEdit).toEqual([]);

    // Banner is gone and original draft is automatically restored in textarea
    await expect(editBanner).toBeHidden();
    await expect(textarea).toHaveValue(originalDraftText);

    if (shouldCapture) {
      await composerForm.screenshot({
        path: '/tmp/scheduled-edit-restored-draft.png',
      });
    }

    // Verify original draft still exists in localStorage with activeDraftId re-bound
    const storeAfterSubmit = await readLocalDraftStore(page, user.id);
    expect(storeAfterSubmit?.activeDraftId).toBe(originalDraftId);
    expect(storeAfterSubmit?.drafts.length).toBe(1);
    expect(storeAfterSubmit?.drafts[0]?.content).toBe(originalDraftText);

    // Verify cloud draft still exists and has original content
    const cloudDraftsRes = await page.request.get('/api/drafts');
    expect(cloudDraftsRes.status()).toBe(200);
    const cloudDraftsJson = (await cloudDraftsRes.json()) as {
      drafts: Array<{ id: string; payload: { content: string } }>;
    };
    const matchingCloud = cloudDraftsJson.drafts.find(
      (d) => d.id === originalDraftId,
    );
    expect(matchingCloud?.payload.content).toBe(originalDraftText);

    // Now test exiting scheduled edit via 「退出定时编辑」 button
    await queueBtn.click();
    await expect(dialog).toBeVisible();
    await dialog
      .locator(
        `[data-testid="scheduled-post-card"][data-scheduled-id="${scheduledId}"]`,
      )
      .getByTestId('scheduled-edit-btn')
      .click();
    await expect(dialog).toBeHidden();
    await expect(editBanner).toBeVisible();
    await expect(textarea).toHaveValue(scheduledUpdated);

    trackingDraftMutations = true;
    await textarea.fill(`放弃的定时修改 ${tag}`);
    await page.waitForTimeout(500);

    await composerForm.getByTestId('composer-exit-scheduled-edit-btn').click();
    await page.waitForTimeout(500);
    trackingDraftMutations = false;

    expect(draftMutationsDuringEdit).toEqual([]);
    await expect(editBanner).toBeHidden();
    await expect(textarea).toHaveValue(originalDraftText);

    const storeAfterExit = await readLocalDraftStore(page, user.id);
    expect(storeAfterExit?.activeDraftId).toBe(originalDraftId);
    expect(storeAfterExit?.drafts[0]?.content).toBe(originalDraftText);

    expect(pageErrors).toEqual([]);
  });

  test('editing scheduled post from blank editor resets to blank without affecting other saved drafts', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    await page.setViewportSize({ width: 1280, height: 900 });

    const tag = `Blank${Date.now().toString().slice(-5)}`;
    const user = await loginUser(
      page.request,
      makeEmail('sched-blank'),
      `${tag}_User`,
    );
    const scheduledId = await createPendingScheduledPost(
      page.request,
      `空白态定时动态 ${tag}`,
    );

    await page.goto('/');
    const textarea = await openInlineComposer(page);
    const composerForm = page.locator('form').filter({ has: textarea }).first();

    // Save a background draft first, then switch to a blank draft
    const otherDraftText = `草稿箱中已保存的其他草稿 ${tag}`;
    await textarea.fill(otherDraftText);
    await page.waitForTimeout(600);

    await composerForm.getByTestId('composer-drafts-toggle-btn').click();
    await composerForm.getByTestId('composer-new-draft-btn').click();
    await expect(textarea).toHaveValue('');

    // Open scheduled queue and edit
    await composerForm.getByTestId('composer-scheduled-queue-button').click();
    const dialog = page.getByTestId('scheduled-posts-dialog');
    await expect(dialog).toBeVisible();
    await dialog
      .locator(
        `[data-testid="scheduled-post-card"][data-scheduled-id="${scheduledId}"]`,
      )
      .getByTestId('scheduled-edit-btn')
      .click();
    await expect(dialog).toBeHidden();

    const editBanner = composerForm.getByTestId(
      'composer-editing-scheduled-banner',
    );
    await expect(editBanner).toBeVisible();
    await expect(editBanner).toContainText(
      '正在编辑定时动态（不影响已保存草稿）',
    );

    await textarea.fill(`空白态定时动态已更新 ${tag}`);
    const [patchRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().includes(`/api/scheduled-posts/${scheduledId}`) &&
          res.request().method() === 'PATCH',
      ),
      composerForm.locator('button[type="submit"]').first().click(),
    ]);
    expect(patchRes.status()).toBe(200);

    // Editor resets to blank, and the other saved draft remains intact
    await expect(editBanner).toBeHidden();
    await expect(textarea).toHaveValue('');
    const store = await readLocalDraftStore(page, user.id);
    expect(store?.drafts.length).toBe(1);
    expect(store?.drafts[0]?.content).toBe(otherDraftText);
    expect(pageErrors).toEqual([]);
  });

  test('blocks entering scheduled edit while draft media upload is in progress', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    await page.setViewportSize({ width: 1280, height: 900 });

    const tag = `UpGuard${Date.now().toString().slice(-5)}`;
    await loginUser(page.request, makeEmail('sched-upload'), `${tag}_User`);
    const scheduledId = await createPendingScheduledPost(
      page.request,
      `上传拦截测试定时动态 ${tag}`,
    );

    // Hold POST /api/uploads open so the upload stays in-flight
    let releaseUpload: () => void = () => {};
    const uploadStarted = new Promise<void>((resolve) => {
      void page.route('**/api/uploads', async (route) => {
        if (route.request().method() !== 'POST') {
          await route.continue();
          return;
        }
        resolve();
        await new Promise<void>((res) => {
          releaseUpload = res;
        });
        await route.continue();
      });
    });

    await page.goto('/');
    const textarea = await openInlineComposer(page);
    const composerForm = page.locator('form').filter({ has: textarea }).first();

    const draftWithImageText = `正在上传图片的草稿 ${tag}`;
    await textarea.fill(draftWithImageText);

    // Trigger image upload
    const fileInput = composerForm.locator('input[type="file"]').first();
    await fileInput.setInputFiles({
      name: 'in-flight.png',
      mimeType: 'image/png',
      buffer: Buffer.from(TINY_PNG_BASE64, 'base64'),
    });
    await uploadStarted;

    // Attempt to edit scheduled post while upload is still in flight
    await composerForm.getByTestId('composer-scheduled-queue-button').click();
    const dialog = page.getByTestId('scheduled-posts-dialog');
    await expect(dialog).toBeVisible();
    await dialog
      .locator(
        `[data-testid="scheduled-post-card"][data-scheduled-id="${scheduledId}"]`,
      )
      .getByTestId('scheduled-edit-btn')
      .click();
    await expect(dialog).toBeHidden();

    // Must show error alert, remain in original draft, and NOT enter scheduled edit mode
    const alert = composerForm.locator('[role="alert"]').first();
    await expect(alert).toBeVisible();
    await expect(alert).toContainText('正在上传');
    await expect(
      composerForm.getByTestId('composer-editing-scheduled-banner'),
    ).toBeHidden();
    await expect(textarea).toHaveValue(draftWithImageText);

    // Release upload and verify image finishes uploading intact (preview remains visible and submit is enabled)
    releaseUpload();
    await expect(composerForm.locator('img[src^="blob:"]').first()).toBeVisible(
      { timeout: 10000 },
    );
    await expect(
      composerForm.locator('button[type="submit"]').first(),
    ).toBeEnabled({ timeout: 10000 });

    expect(pageErrors).toEqual([]);
  });

  test('creating a new scheduled post still clears the active draft as expected', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    await page.setViewportSize({ width: 1280, height: 900 });

    const tag = `NewSched${Date.now().toString().slice(-5)}`;
    const user = await loginUser(
      page.request,
      makeEmail('sched-new'),
      `${tag}_User`,
    );

    await page.goto('/');
    const textarea = await openInlineComposer(page);
    const composerForm = page.locator('form').filter({ has: textarea }).first();

    const newScheduledText = `新建定时动态测试 ${tag}`;
    await textarea.fill(newScheduledText);
    await page.waitForTimeout(600);

    const storeBefore = await readLocalDraftStore(page, user.id);
    expect(storeBefore?.drafts.length).toBe(1);

    // Open publish settings and enable schedule (creating new, not editing)
    await composerForm.getByTestId('composer-publish-settings-button').click();
    await page.getByTestId('composer-schedule-toggle-button').click();

    const [createRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().includes('/api/scheduled-posts') &&
          res.request().method() === 'POST',
      ),
      composerForm.locator('button[type="submit"]').first().click(),
    ]);
    expect(createRes.status()).toBe(201);

    await expect(textarea).toHaveValue('');
    const storeAfter = await readLocalDraftStore(page, user.id);
    expect(storeAfter?.drafts.length ?? 0).toBe(0);
    expect(pageErrors).toEqual([]);
  });
});
