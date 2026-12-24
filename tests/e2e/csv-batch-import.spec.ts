import { expect, type Page, test } from '@playwright/test';

async function loginWithDevOtp(
  page: Page,
  email: string,
  nickname: string,
): Promise<string> {
  const sendRes = await page.request.post('/api/auth/send-code', {
    data: { email },
  });
  expect(sendRes.status()).toBe(200);
  const sendBody = (await sendRes.json()) as { devCode?: string };
  expect(sendBody.devCode).toBeTruthy();

  const verifyRes = await page.request.post('/api/auth/verify-code', {
    data: { email, code: sendBody.devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
  const verifyBody = (await verifyRes.json()) as { user: { id: string } };
  return verifyBody.user.id;
}

test.describe('CSV Batch Import E2E', () => {
  test('DataExportDialog & SafetyListsDialog CSV preview, merge/overwrite import, and UI refresh', async ({
    page,
  }) => {
    const suffix = Date.now().toString(36);
    const mainEmail = `csv-imp-main-${suffix}@example.com`;
    const peer1Email = `csv-imp-peer1-${suffix}@example.com`;
    const peer2Email = `csv-imp-peer2-${suffix}@example.com`;

    const peer1Id = await loginWithDevOtp(page, peer1Email, `Peer1_${suffix}`);
    await page.request.post('/api/auth/logout', { data: { all: true } });
    const peer2Id = await loginWithDevOtp(page, peer2Email, `Peer2_${suffix}`);
    await page.request.post('/api/auth/logout', { data: { all: true } });
    await loginWithDevOtp(page, mainEmail, `Importer_${suffix}`);

    // Seed an initial muted word so overwrite mode has an existing item to remove
    const seedMw = await page.request.post('/api/users/me/muted-words', {
      data: { keyword: '旧屏蔽词', target: 'both', actorScope: 'all' },
    });
    expect(seedMw.status()).toBe(200);

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/profile', { waitUntil: 'networkidle' });

    // 1. Open DataExportDialog and verify symmetric Export + Import buttons
    await page.getByTestId('profile-data-export-btn').click();
    const exportDialog = page.getByTestId('data-export-dialog');
    await expect(exportDialog).toBeVisible();
    await expect(page.getByTestId('import-csv-follows-btn')).toBeVisible();
    await expect(page.getByTestId('import-csv-blocks-btn')).toBeVisible();
    await expect(page.getByTestId('import-csv-mutes-btn')).toBeVisible();
    await expect(page.getByTestId('import-csv-muted_words-btn')).toBeVisible();
    await expect(page.getByTestId('import-csv-lists-btn')).toBeVisible();

    await page.screenshot({
      path: '/tmp/csv-import-data-export-dialog.png',
    });

    // 2. Import follows CSV with valid + invalid rows in merge mode
    await page.getByTestId('import-csv-follows-btn').click();
    const importDialog = page.getByTestId('csv-import-dialog');
    await expect(importDialog).toBeVisible();

    const followsCsv = [
      '\uFEFFuser_id,nickname,bio,followed_at',
      `${peer1Id},Peer1,,`,
      `${peer2Id},Peer2,,`,
      `ghost_user_${suffix},Ghost,,`,
    ].join('\r\n');

    await page.getByTestId('csv-import-file-input').setInputFiles({
      name: 'atd-follows.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(followsCsv, 'utf-8'),
    });

    await expect(page.getByTestId('csv-import-preview-panel')).toBeVisible();
    await expect(page.getByTestId('csv-preview-to-add')).toHaveText('2');
    await expect(page.getByTestId('csv-preview-to-fail')).toHaveText('1');
    await expect(page.getByTestId('csv-import-issues-panel')).toBeVisible();

    await page.screenshot({
      path: '/tmp/csv-import-preview-desktop.png',
    });

    await page.getByTestId('csv-import-confirm-btn').click();
    await expect(page.getByTestId('csv-import-result-panel')).toBeVisible();
    await expect(page.getByTestId('csv-import-result-panel')).toContainText(
      '新增 2 条',
    );
    await expect(page.getByTestId('csv-import-result-panel')).toContainText(
      '失败 1 条',
    );

    // Close import dialog and data export dialog
    await importDialog.getByRole('button', { name: '完成并关闭' }).click();
    await expect(importDialog).toBeHidden();
    await exportDialog.getByRole('button', { name: '关闭' }).click();
    await expect(exportDialog).toBeHidden();

    // 3. Open SafetyListsDialog -> Muted Words tab -> Quick CSV Import in Overwrite mode
    await page.getByTestId('profile-safety-lists-btn').click();
    const safetyDialog = page.getByTestId('safety-lists-dialog');
    await expect(safetyDialog).toBeVisible();
    await page.getByTestId('safety-tab-words').click();
    await expect(safetyDialog).toContainText('旧屏蔽词');
    await expect(page.getByTestId('safety-import-csv-btn')).toBeVisible();

    await page.getByTestId('safety-import-csv-btn').click();
    await expect(importDialog).toBeVisible();

    // Switch to overwrite mode
    await page.getByTestId('csv-import-mode-overwrite').click();

    const wordsCsv = [
      '\uFEFFkeyword,target,actor_scope,mute_notifications,expires_at',
      '剧透警告,both,all,false,',
      '广告推广,content,exclude_following,true,',
    ].join('\r\n');

    await page.getByTestId('csv-import-file-input').setInputFiles({
      name: 'atd-muted_words.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(wordsCsv, 'utf-8'),
    });

    await expect(page.getByTestId('csv-import-preview-panel')).toBeVisible();
    await expect(page.getByTestId('csv-preview-to-add')).toHaveText('2');
    await expect(page.getByTestId('csv-preview-to-remove')).toHaveText('1');

    // Confirm button must stay disabled until secondary overwrite checkbox is checked
    const confirmBtn = page.getByTestId('csv-import-confirm-btn');
    await expect(confirmBtn).toBeDisabled();
    await page.getByTestId('csv-overwrite-confirm-checkbox').check();
    await expect(confirmBtn).toBeEnabled();

    await page.screenshot({
      path: '/tmp/csv-import-overwrite-confirm.png',
    });

    await confirmBtn.click();
    await expect(page.getByTestId('csv-import-result-panel')).toBeVisible();
    await expect(page.getByTestId('csv-import-result-panel')).toContainText(
      '覆盖移除 1 条',
    );

    // Close import dialog and verify SafetyListsDialog refreshed immediately
    await page.keyboard.press('Escape');
    await expect(importDialog).toBeHidden();
    await expect(safetyDialog).toContainText('剧透警告');
    await expect(safetyDialog).toContainText('广告推广');
    await expect(safetyDialog).not.toContainText('旧屏蔽词');

    await page.screenshot({
      path: '/tmp/csv-import-safety-refreshed.png',
    });
  });
});
