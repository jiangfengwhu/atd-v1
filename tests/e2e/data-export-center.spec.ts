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

test.describe('Personal Data Export Center E2E', () => {
  test('desktop profile export center, cooldown enforcement, safety lists CSV shortcut, and mobile entry', async ({
    page,
  }) => {
    const suffix = Date.now().toString(36);
    const creatorEmail = `export-creator-${suffix}@example.com`;
    const peerEmail = `export-peer-${suffix}@example.com`;

    // Seed peer account first
    const peerId = await loginWithDevOtp(page, peerEmail, `Peer_${suffix}`);

    // Log out peer and sign in as creator
    await page.request.post('/api/auth/logout', { data: { all: true } });
    await loginWithDevOtp(page, creatorEmail, `Creator_${suffix}`);

    // Seed creator's content & social/safety data via API
    const postRes = await page.request.post('/api/posts', {
      data: {
        content: `个人数据导出测试动态 #导出测试`,
        tags: ['导出测试'],
      },
    });
    expect(postRes.status()).toBe(201);

    const followRes = await page.request.post(`/api/users/${peerId}/follow`);
    expect(followRes.status()).toBe(200);

    const mwRes = await page.request.post('/api/users/me/muted-words', {
      data: {
        keyword: '测试屏蔽词',
        target: 'both',
        actorScope: 'all',
      },
    });
    expect(mwRes.status()).toBe(200);

    // 1. Desktop: visit own profile and open Data Export Center
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/profile', { waitUntil: 'networkidle' });

    await page.getByTestId('profile-more-actions-btn').click();
    const exportBtn = page.getByTestId('profile-data-export-btn');
    await expect(exportBtn).toBeVisible();
    await exportBtn.click();

    const exportDialog = page.getByTestId('data-export-dialog');
    await expect(exportDialog).toBeVisible();

    const fullJsonBtn = page.getByTestId('export-full-json-btn');
    await expect(fullJsonBtn).toBeEnabled();

    // Capture desktop screenshot before full JSON download
    await page.screenshot({
      path: '/tmp/data-export-dialog-desktop.png',
    });

    // Trigger full JSON archive download
    const [jsonDownload] = await Promise.all([
      page.waitForEvent('download'),
      fullJsonBtn.click(),
    ]);
    expect(jsonDownload.suggestedFilename()).toMatch(
      /^atd-personal-archive-\d{8}-\d{6}\.json$/,
    );

    const jsonStream = await jsonDownload.createReadStream();
    if (!jsonStream) {
      throw new Error('Expected readable stream for JSON download');
    }
    const chunks: Buffer[] = [];
    for await (const chunk of jsonStream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    const archiveJson = JSON.parse(Buffer.concat(chunks).toString('utf-8')) as {
      schemaVersion: string;
      content: { posts: Array<{ content: string }> };
      social: { follows: Array<{ userId: string }> };
      safety: { mutedWords: Array<{ keyword: string }> };
    };
    expect(archiveJson.schemaVersion).toBe('1.0');
    expect(archiveJson.content.posts.length).toBe(1);
    expect(archiveJson.social.follows.length).toBe(1);
    expect(archiveJson.safety.mutedWords.length).toBe(1);

    // Verify completion summary and cooldown notice appear, and full JSON button is now disabled
    await expect(page.getByTestId('full-json-export-summary')).toBeVisible();
    await expect(page.getByTestId('full-json-cooldown-notice')).toBeVisible();
    await expect(fullJsonBtn).toBeDisabled();

    // Capture cooldown state screenshot
    await page.screenshot({
      path: '/tmp/data-export-dialog-cooldown.png',
    });

    // Verify per-category CSV export still works during full JSON cooldown
    const [followsDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('export-csv-follows-btn').click(),
    ]);
    expect(followsDownload.suggestedFilename()).toMatch(
      /^atd-follows-\d{8}-\d{6}\.csv$/,
    );
    const csvStream = await followsDownload.createReadStream();
    if (!csvStream) {
      throw new Error('Expected readable stream for CSV download');
    }
    const csvChunks: Buffer[] = [];
    for await (const chunk of csvStream) {
      csvChunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    const csvContent = Buffer.concat(csvChunks).toString('utf-8');
    expect(csvContent.startsWith('\uFEFF')).toBe(true);
    expect(csvContent).toContain('user_id,nickname,bio,followed_at');
    expect(csvContent).toContain(peerId);

    // Close Data Export dialog
    await page.keyboard.press('Escape');
    await expect(exportDialog).toBeHidden();

    // 2. SafetyListsDialog quick CSV export shortcut
    await page.getByTestId('profile-more-actions-btn').click();
    await page.getByTestId('profile-safety-lists-btn').click();
    const safetyDialog = page.getByTestId('safety-lists-dialog');
    await expect(safetyDialog).toBeVisible();
    await page.getByTestId('safety-tab-words').click();

    await page.screenshot({
      path: '/tmp/safety-lists-export-desktop.png',
    });

    const [mwDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('safety-export-csv-btn').click(),
    ]);
    expect(mwDownload.suggestedFilename()).toMatch(
      /^atd-muted_words-\d{8}-\d{6}\.csv$/,
    );

    await page.keyboard.press('Escape');
    await expect(safetyDialog).toBeHidden();

    // 3. Mobile viewport: open MobileAccountDialog and navigate to Data Export Center
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/', { waitUntil: 'networkidle' });

    const mobileAccountTrigger = page
      .getByRole('button', {
        name: /账号|账户|菜单/,
      })
      .first();
    if (await mobileAccountTrigger.isVisible().catch(() => false)) {
      await mobileAccountTrigger.click();
    } else {
      // Fallback: find avatar button in mobile top bar
      await page.locator('header button').last().click();
    }

    const mobileDialog = page.getByTestId('mobile-account-dialog');
    await expect(mobileDialog).toBeVisible();
    await expect(
      page.getByTestId('mobile-account-settings-center-btn'),
    ).toBeVisible();

    await page.screenshot({
      path: '/tmp/mobile-account-export-entry.png',
    });

    await page.getByTestId('mobile-account-settings-center-btn').click();
    await expect(page.getByTestId('settings-mobile-nav')).toBeVisible();
    await page.getByTestId('settings-mobile-nav-export').click();
    await expect(page.getByTestId('settings-section-export')).toBeVisible();
    await expect(page.getByTestId('export-full-json-btn')).toBeVisible();

    await page.screenshot({
      path: '/tmp/data-export-dialog-mobile.png',
    });
  });
});
