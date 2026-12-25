import {
  type APIRequestContext,
  expect,
  type Locator,
  test,
} from '@playwright/test';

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

function requireBox(
  box: { x: number; y: number; width: number; height: number } | null,
  label: string,
): { x: number; y: number; width: number; height: number } {
  expect(box, `${label} should have a bounding box`).not.toBeNull();
  if (!box) {
    throw new Error(`${label} bounding box was null`);
  }
  return box;
}

async function assertMobileDrawerShell(
  dialog: Locator,
  label: string,
  viewport: { width: number; height: number },
) {
  await expect(dialog, `${label} should be visible`).toBeVisible();
  await expect(dialog).toHaveAttribute('data-mobile-layout', 'drawer');

  const box = requireBox(await dialog.boundingBox(), label);
  expect(Math.round(box.width)).toBe(viewport.width);
  expect(Math.abs(box.y + box.height - viewport.height)).toBeLessThanOrEqual(2);
  expect(box.height).toBeLessThanOrEqual(Math.ceil(viewport.height * 0.85) + 2);

  // Verify single vertical scroll container, accessible description, and safe-area bottom padding
  const metrics = await dialog.evaluate((el) => {
    const style = getComputedStyle(el);
    const describedBy = el.getAttribute('aria-describedby');
    const descEl = describedBy ? document.getElementById(describedBy) : null;
    const descText = descEl?.textContent?.trim() ?? '';

    const scrollableDescendants = Array.from(el.querySelectorAll('*')).filter(
      (node) => {
        if (node.tagName === 'TEXTAREA') return false;
        const s = getComputedStyle(node);
        return (
          (s.overflowY === 'auto' || s.overflowY === 'scroll') &&
          node.getBoundingClientRect().height > 0
        );
      },
    );

    const hasBodyAttr = Boolean(
      el.querySelector('[data-settings-dialog-body]'),
    );

    return {
      outerOverflowY: style.overflowY,
      paddingBottom: Number.parseFloat(style.paddingBottom),
      describedBy,
      descText,
      scrollableCount: scrollableDescendants.length,
      hasBodyAttr,
    };
  });

  expect(metrics.outerOverflowY, `${label} outer overflowY`).toBe('hidden');
  expect(metrics.hasBodyAttr, `${label} should have SettingsDialogBody`).toBe(
    true,
  );
  expect(
    metrics.scrollableCount,
    `${label} should have strictly 1 vertical scroll container`,
  ).toBe(1);
  expect(
    metrics.descText.length,
    `${label} should have non-empty aria-describedby description`,
  ).toBeGreaterThan(0);
  // Default pb-safe-6 = 24px when --safe-area-bottom is 0px
  expect(Math.round(metrics.paddingBottom)).toBeGreaterThanOrEqual(24);
}

const shouldCapture = process.env.CAPTURE_SCREENSHOTS === '1';

test.describe('Unified settings dialog drawer shell, dvh & semantic tokens', () => {
  test('all 7 settings dialogs use bottom drawer shell on 360x740 & 375x667, fix narrow grid/scroll/a11y, and keep centered modals on desktop', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    const consoleWarnings: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'warning' || msg.type() === 'error') {
        consoleWarnings.push(msg.text());
      }
    });

    await loginUser(
      page.request,
      makeEmail('settings-shell'),
      '设置壳层测试用户',
    );

    // Seed 4 scheduled posts so ScheduledPostsDialog has scrollable content on short screens
    for (let i = 1; i <= 4; i += 1) {
      const futureIso = new Date(
        Date.now() + (i + 1) * 60 * 60 * 1000,
      ).toISOString();
      const res = await page.request.post('/api/scheduled-posts', {
        data: {
          content: `第 ${i} 条定时动态内容，用于验证矮屏抽屉自适应滚动而不被 520px 固定高度裁切。`,
          scheduledAt: futureIso,
        },
      });
      expect(res.status()).toBe(201);
    }

    // Seed a muted word so SafetyListsDialog words tab has items too
    const mwRes = await page.request.post('/api/users/me/muted-words', {
      data: {
        keyword: '剧透预警',
        target: 'both',
        actorScope: 'exclude_following',
      },
    });
    expect(mwRes.status()).toBe(200);

    // --- 1. 360x740 Narrow Mobile Viewport ---
    const narrowViewport = { width: 360, height: 740 };
    await page.setViewportSize(narrowViewport);
    await page.goto('/', { waitUntil: 'networkidle' });

    // Verify safe-area CSS variable propagates to pb-safe-6 on drawer
    await page.evaluate(() => {
      document.documentElement.style.setProperty('--safe-area-bottom', '34px');
    });

    // (1) MobileAccountDialog
    const accountTrigger = page.getByTestId('mobile-account-trigger');
    await expect(accountTrigger).toBeVisible();
    await accountTrigger.click();
    const accountDialog = page.getByTestId('mobile-account-dialog');
    await assertMobileDrawerShell(
      accountDialog,
      'MobileAccountDialog',
      narrowViewport,
    );
    const accountPb = await accountDialog.evaluate((el) =>
      Math.round(Number.parseFloat(getComputedStyle(el).paddingBottom)),
    );
    expect(accountPb).toBe(58); // 24px (1.5rem) + 34px safe-area-bottom

    // Reset safe-area override for clean screenshots
    await page.evaluate(() => {
      document.documentElement.style.removeProperty('--safe-area-bottom');
    });

    // (2) SafetyListsDialog via own ProfileView shortcut
    await accountDialog.getByRole('button', { name: '查看主页' }).click();
    await expect(accountDialog).toBeHidden();
    await page.getByTestId('profile-more-actions-btn').click();
    await page.getByTestId('profile-safety-lists-btn').click();
    const safetyDialog = page.getByTestId('safety-lists-dialog');
    await assertMobileDrawerShell(
      safetyDialog,
      'SafetyListsDialog (blocks)',
      narrowViewport,
    );

    // Switch to Muted Words tab and check 360px vertical stacking + single scroll
    await safetyDialog.getByTestId('safety-tab-words').click();
    await assertMobileDrawerShell(
      safetyDialog,
      'SafetyListsDialog (words)',
      narrowViewport,
    );

    const targetBox = requireBox(
      await safetyDialog.getByTestId('muted-word-target-select').boundingBox(),
      'muted-word-target-select',
    );
    const scopeBox = requireBox(
      await safetyDialog.getByTestId('muted-word-scope-select').boundingBox(),
      'muted-word-scope-select',
    );
    const durationBox = requireBox(
      await safetyDialog
        .getByTestId('muted-word-duration-select')
        .boundingBox(),
      'muted-word-duration-select',
    );

    // Stacked vertically at 360px (full width, no 3-column cramping)
    expect(targetBox.width).toBeGreaterThanOrEqual(260);
    expect(scopeBox.width).toBeGreaterThanOrEqual(260);
    expect(durationBox.width).toBeGreaterThanOrEqual(260);
    expect(scopeBox.y).toBeGreaterThan(targetBox.y + targetBox.height - 1);
    expect(durationBox.y).toBeGreaterThan(scopeBox.y + scopeBox.height - 1);

    if (shouldCapture) {
      await page.screenshot({
        path: '/tmp/safety-lists-words-360px.png',
      });
    }

    // Also check mutes & threads tabs have strictly 1 scroll container
    await safetyDialog.getByTestId('safety-tab-mutes').click();
    await assertMobileDrawerShell(
      safetyDialog,
      'SafetyListsDialog (mutes)',
      narrowViewport,
    );
    await safetyDialog.getByTestId('safety-tab-threads').click();
    await assertMobileDrawerShell(
      safetyDialog,
      'SafetyListsDialog (threads)',
      narrowViewport,
    );

    await page.keyboard.press('Escape');
    await expect(safetyDialog).toBeHidden();

    // (3) AccountSecurityDialog via ProfileDialog email shortcut + keyboard compression test
    await page.getByRole('button', { name: '编辑资料' }).click();
    const editProfileForSec = page.getByTestId('profile-dialog');
    await expect(editProfileForSec).toBeVisible();
    await editProfileForSec
      .getByTestId('profile-dialog-account-security-btn')
      .click();
    const securityDialog = page.getByTestId('account-security-dialog');
    await assertMobileDrawerShell(
      securityDialog,
      'AccountSecurityDialog',
      narrowViewport,
    );
    await securityDialog.getByTestId('security-tab-email').click();

    // Simulate virtual keyboard shrinking viewport to 360x420
    await page.setViewportSize({ width: 360, height: 420 });
    await page.waitForTimeout(100);
    const confirmEmailBtn = securityDialog.getByTestId(
      'confirm-change-email-btn',
    );
    await confirmEmailBtn.scrollIntoViewIfNeeded();
    await expect(confirmEmailBtn).toBeVisible();
    const confirmEmailBox = requireBox(
      await confirmEmailBtn.boundingBox(),
      'confirm-change-email-btn',
    );
    expect(confirmEmailBox.y + confirmEmailBox.height).toBeLessThanOrEqual(420);

    await page.keyboard.press('Escape');
    await expect(securityDialog).toBeHidden();

    // --- 2. 375x667 Short Mobile Viewport ---
    const shortViewport = { width: 375, height: 667 };
    await page.setViewportSize(shortViewport);

    // (4) NotificationPreferencesDialog via NotificationsView header button
    await page.goto('/notifications', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: '通知设置' }).click();
    const notifDialog = page.getByTestId('notification-preferences-dialog');
    await assertMobileDrawerShell(
      notifDialog,
      'NotificationPreferencesDialog',
      shortViewport,
    );
    const doneBtn = notifDialog.getByRole('button', { name: '完成' });
    await doneBtn.scrollIntoViewIfNeeded();
    await expect(doneBtn).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(notifDialog).toBeHidden();

    // (5) ProfileDialog via own ProfileView
    await page.goto('/profile', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: '编辑资料' }).click();
    const profileDialog = page.getByTestId('profile-dialog');
    await assertMobileDrawerShell(
      profileDialog,
      'ProfileDialog',
      shortViewport,
    );
    const saveProfileBtn = profileDialog.getByRole('button', {
      name: '保存资料',
    });
    await saveProfileBtn.scrollIntoViewIfNeeded();
    await expect(saveProfileBtn).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(profileDialog).toBeHidden();

    // (6) ScheduledPostsDialog (open via ComposeDialog -> scheduled queue button)
    await page
      .getByTestId('mobile-top-bar')
      .getByRole('button', { name: '发布动态' })
      .click();
    const composeDialog = page.getByRole('dialog');
    await expect(composeDialog).toBeVisible();
    const queueBtn = composeDialog.getByTestId(
      'composer-scheduled-queue-button',
    );
    await expect(queueBtn).toBeVisible();
    await queueBtn.click();

    const scheduledDialog = page.getByTestId('scheduled-posts-dialog');
    await assertMobileDrawerShell(
      scheduledDialog,
      'ScheduledPostsDialog',
      shortViewport,
    );
    await expect(
      scheduledDialog.getByTestId('scheduled-post-card'),
    ).toHaveCount(4);

    // Footer close button must be visible inside 667px viewport without clipping
    const schedCloseBtn = scheduledDialog.getByRole('button', {
      name: '关闭',
      exact: true,
    });
    await expect(schedCloseBtn).toBeVisible();
    const schedCloseBox = requireBox(
      await schedCloseBtn.boundingBox(),
      'scheduledDialog close button',
    );
    expect(schedCloseBox.y + schedCloseBox.height).toBeLessThanOrEqual(
      shortViewport.height,
    );

    if (shouldCapture) {
      await page.screenshot({
        path: '/tmp/scheduled-posts-drawer-375x667.png',
      });
    }

    // No Radix Missing Description warnings
    const radixDescWarnings = consoleWarnings.filter(
      (msg) =>
        msg.includes('Missing `Description`') ||
        msg.includes('aria-describedby'),
    );
    expect(radixDescWarnings).toEqual([]);

    await page.keyboard.press('Escape');
    await expect(scheduledDialog).toBeHidden();
    // Close underlying ComposeDialog if still open
    if (await composeDialog.isVisible().catch(() => false)) {
      await composeDialog.getByRole('button', { name: '关闭弹窗' }).click();
      await expect(composeDialog).toBeHidden();
    }

    // (7) DataExportDialog — test semantic success & warning tokens in Light AND Dark mode
    await page.route('**/api/exports/archive', async (route) => {
      const payload = {
        schemaVersion: '1.0',
        truncated: true,
        summary: {
          posts: 12,
          postEditHistory: 3,
          comments: 8,
          commentReplies: 4,
          bookmarks: 5,
          follows: 2,
          followers: 1,
          blocks: 0,
          mutes: 0,
          mutedWords: 1,
        },
      };
      await route.fulfill({
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition':
            'attachment; filename="atd-personal-archive-20261224-120000.json"',
          'X-Export-Truncated': 'true',
        },
        body: JSON.stringify(payload),
      });
    });

    await page.getByTestId('profile-more-actions-btn').click();
    await page.getByTestId('profile-data-export-btn').click();
    const exportDialog = page.getByTestId('data-export-dialog');
    await assertMobileDrawerShell(
      exportDialog,
      'DataExportDialog',
      shortViewport,
    );

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      exportDialog.getByTestId('export-full-json-btn').click(),
    ]);
    expect(download.suggestedFilename()).toContain('atd-personal-archive-');

    const summaryCard = exportDialog.getByTestId('full-json-export-summary');
    await expect(summaryCard).toBeVisible();

    // Verify zero hardcoded emerald/amber classes and semantic token classes are used
    const tokenAudit = await summaryCard.evaluate((el) => {
      const allClasses = [
        el.className,
        ...Array.from(el.querySelectorAll('*')).map((n) =>
          typeof n.className === 'string' ? n.className : '',
        ),
      ].join(' ');
      const titleDiv = el.querySelector('div');
      const warnP = Array.from(el.querySelectorAll('p')).find((p) =>
        p.textContent?.includes('truncated'),
      );
      return {
        hasEmerald: /\b\w*-emerald-/.test(allClasses),
        hasAmber: /\b\w*-amber-/.test(allClasses),
        cardBg: getComputedStyle(el).backgroundColor,
        titleColor: titleDiv ? getComputedStyle(titleDiv).color : '',
        warnColor: warnP ? getComputedStyle(warnP).color : '',
      };
    });
    expect(tokenAudit.hasEmerald).toBe(false);
    expect(tokenAudit.hasAmber).toBe(false);
    // Light theme tokens: --status-success-bg: 236 253 245, --status-success-fg: 4 120 87, --status-warning-fg: 146 64 14
    expect(tokenAudit.cardBg).toBe('rgb(236, 253, 245)');
    expect(tokenAudit.titleColor).toBe('rgb(4, 120, 87)');
    expect(tokenAudit.warnColor).toBe('rgb(146, 64, 14)');

    if (shouldCapture) {
      await page.screenshot({
        path: '/tmp/data-export-drawer-light-375x667.png',
      });
    }

    // Switch to dark theme and verify semantic dark tokens apply automatically
    await page.evaluate(() => {
      document.documentElement.classList.add('dark');
    });
    const darkTokenAudit = await summaryCard.evaluate((el) => {
      const titleDiv = el.querySelector('div');
      const warnP = Array.from(el.querySelectorAll('p')).find((p) =>
        p.textContent?.includes('truncated'),
      );
      return {
        cardBg: getComputedStyle(el).backgroundColor,
        titleColor: titleDiv ? getComputedStyle(titleDiv).color : '',
        warnColor: warnP ? getComputedStyle(warnP).color : '',
      };
    });
    // Dark theme tokens: --status-success-bg: 2 44 34, --status-success-fg: 110 231 183, --status-warning-fg: 252 211 77
    expect(darkTokenAudit.cardBg).toBe('rgb(2, 44, 34)');
    expect(darkTokenAudit.titleColor).toBe('rgb(110, 231, 183)');
    expect(darkTokenAudit.warnColor).toBe('rgb(252, 211, 77)');

    if (shouldCapture) {
      await page.screenshot({
        path: '/tmp/data-export-drawer-dark-375x667.png',
      });
    }

    await page.evaluate(() => {
      document.documentElement.classList.remove('dark');
    });
    await page.unroute('**/api/exports/archive');
    await page.keyboard.press('Escape');
    await expect(exportDialog).toBeHidden();

    // --- 3. Desktop 1280x800 Regression Check: Centered Modal ---
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/profile', { waitUntil: 'networkidle' });
    await page.getByTestId('profile-more-actions-btn').click();
    await page.getByTestId('profile-safety-lists-btn').click();
    await expect(safetyDialog).toBeVisible();
    const desktopSafetyBox = requireBox(
      await safetyDialog.boundingBox(),
      'desktop SafetyListsDialog',
    );
    expect(desktopSafetyBox.width).toBeLessThanOrEqual(520);
    expect(
      Math.abs(desktopSafetyBox.x + desktopSafetyBox.width / 2 - 640),
    ).toBeLessThanOrEqual(6);
    expect(
      Math.abs(desktopSafetyBox.y + desktopSafetyBox.height / 2 - 400),
    ).toBeLessThanOrEqual(6);

    await page.keyboard.press('Escape');
    await expect(safetyDialog).toBeHidden();

    expect(pageErrors).toEqual([]);
  });
});
