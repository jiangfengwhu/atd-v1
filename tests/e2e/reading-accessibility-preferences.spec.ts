import { expect, test } from '@playwright/test';

const shouldCapture = process.env.CAPTURE_SCREENSHOTS === '1';

async function registerAndSignIn(
  page: import('@playwright/test').Page,
  email: string,
  nickname: string,
) {
  const sendRes = await page.request.post('/api/auth/send-code', {
    data: { email },
  });
  expect(sendRes.status()).toBe(200);
  const { devCode } = (await sendRes.json()) as { devCode?: string };
  expect(devCode).toBeTruthy();

  const verifyRes = await page.request.post('/api/auth/verify-code', {
    data: { email, code: devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
}

test.describe('Cloud-synced reading accessibility preferences (font scale, font family, WCAG AAA high contrast)', () => {
  test('switches font scale, font family, and high contrast in light & dark themes, persists without FOUC on reload, syncs across sessions, and avoids horizontal overflow at xl', async ({
    page,
    browser,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const suffix = `${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const email = `a11y-reading-${suffix}@example.com`;
    await registerAndSignIn(page, email, `阅读无障碍_${suffix.slice(-4)}`);

    // Seed a post so the feed has real content to inspect at xl font scale
    const postRes = await page.request.post('/api/posts', {
      data: {
        content: `全局字号缩放、系统无障碍字体与 WCAG AAA 高对比度主题测试 #无障碍 ${suffix}`,
      },
    });
    expect(postRes.status()).toBe(201);

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.emulateMedia({
      colorScheme: 'light',
      contrast: 'no-preference',
    });
    await page.goto('/settings/appearance', { waitUntil: 'networkidle' });

    const card = page.getByTestId('accessibility-preferences-card');
    await expect(card).toBeVisible();
    await expect(page.getByTestId('accessibility-live-preview')).toBeVisible();

    // 1. Default attributes
    const html = page.locator('html');
    await expect(html).toHaveAttribute('data-font-scale', 'md');
    await expect(html).toHaveAttribute('data-font-family', 'default');
    await expect(html).not.toHaveAttribute('data-contrast', 'high');

    // 2. System prefers-contrast: more triggers high contrast when mode is 'system'
    await page.emulateMedia({ colorScheme: 'light', contrast: 'more' });
    await expect(html).toHaveAttribute('data-contrast', 'high');
    await expect(page.getByTestId('accessibility-live-preview')).toContainText(
      'WCAG AAA 高对比度生效中',
    );
    await page.emulateMedia({
      colorScheme: 'light',
      contrast: 'no-preference',
    });
    await expect(html).not.toHaveAttribute('data-contrast', 'high');

    // 3. Switch to xl font scale (125% -> 20px root), system font, and high contrast
    await page.getByTestId('font-scale-xl').click();
    await expect(html).toHaveAttribute('data-font-scale', 'xl');
    const xlRootFontSize = await page.evaluate(() =>
      Number.parseFloat(getComputedStyle(document.documentElement).fontSize),
    );
    expect(xlRootFontSize).toBeGreaterThanOrEqual(19.5);

    await page.getByTestId('font-family-system').click();
    await expect(html).toHaveAttribute('data-font-family', 'system');
    const bodyFontFamily = await page.evaluate(
      () => getComputedStyle(document.body).fontFamily,
    );
    expect(bodyFontFamily).not.toContain('Plus Jakarta Sans');

    await page.getByTestId('contrast-mode-high').click();
    await expect(html).toHaveAttribute('data-contrast', 'high');

    // Verify light high-contrast CSS tokens & semantic body color/bg
    const lightTokens = await page.evaluate(() => {
      const style = getComputedStyle(document.documentElement);
      const bodyStyle = getComputedStyle(document.body);
      return {
        textPrimary: style.getPropertyValue('--text-primary').trim(),
        bgCanvas: style.getPropertyValue('--bg-canvas').trim(),
        borderStrong: style.getPropertyValue('--border-strong').trim(),
        accentText: style.getPropertyValue('--accent-text').trim(),
        bodyBg: bodyStyle.backgroundColor,
        bodyColor: bodyStyle.color,
      };
    });
    expect(lightTokens.textPrimary).toBe('0 0 0');
    expect(lightTokens.bgCanvas).toBe('255 255 255');
    expect(lightTokens.borderStrong).toBe('15 23 42');
    expect(lightTokens.accentText).toBe('0 51 153');
    expect(lightTokens.bodyBg).toBe('rgb(255, 255, 255)');
    expect(lightTokens.bodyColor).toBe('rgb(0, 0, 0)');

    // Check no horizontal overflow on settings page at xl
    const settingsOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(settingsOverflow).toBeLessThanOrEqual(1);

    if (shouldCapture) {
      await card.scrollIntoViewIfNeeded();
      await page.screenshot({
        path: '/tmp/a11y-settings-light-high-contrast-xl.png',
      });
    }

    // 4. Reload page to verify zero-FOUC boot cache via theme-init.js
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(html).toHaveAttribute('data-font-scale', 'xl');
    await expect(html).toHaveAttribute('data-font-family', 'system');
    await expect(html).toHaveAttribute('data-contrast', 'high');
    await page.waitForLoadState('networkidle');

    // 5. Verify dark high-contrast tokens on feed & no overflow
    await page.goto('/', { waitUntil: 'networkidle' });
    await expect(html).toHaveAttribute('data-font-scale', 'xl');
    await expect(html).toHaveAttribute('data-contrast', 'high');

    await page.getByTestId('theme-toggle-dark').click();
    await expect(html).toHaveClass(/\bdark\b/);
    const darkTokens = await page.evaluate(() => {
      const style = getComputedStyle(document.documentElement);
      const bodyStyle = getComputedStyle(document.body);
      return {
        textPrimary: style.getPropertyValue('--text-primary').trim(),
        bgCanvas: style.getPropertyValue('--bg-canvas').trim(),
        borderStrong: style.getPropertyValue('--border-strong').trim(),
        accentText: style.getPropertyValue('--accent-text').trim(),
        bodyBg: bodyStyle.backgroundColor,
        bodyColor: bodyStyle.color,
      };
    });
    expect(darkTokens.textPrimary).toBe('255 255 255');
    expect(darkTokens.bgCanvas).toBe('0 0 0');
    expect(darkTokens.borderStrong).toBe('241 245 249');
    expect(darkTokens.accentText).toBe('147 197 253');
    expect(darkTokens.bodyBg).toBe('rgb(0, 0, 0)');
    expect(darkTokens.bodyColor).toBe('rgb(255, 255, 255)');

    const desktopFeedOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(desktopFeedOverflow).toBeLessThanOrEqual(1);

    if (shouldCapture) {
      await page.screenshot({
        path: '/tmp/a11y-feed-dark-high-contrast-xl.png',
      });
    }

    // 6. Check 375px mobile viewport at xl font scale has no horizontal overflow
    await page.setViewportSize({ width: 375, height: 812 });
    await page.waitForTimeout(150);
    const mobileFeedOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(mobileFeedOverflow).toBeLessThanOrEqual(1);

    if (shouldCapture) {
      await page.screenshot({
        path: '/tmp/a11y-mobile-dark-high-contrast-xl.png',
      });
    }

    // 7. Cross-session cloud sync: fresh browser context with empty localStorage
    //    sharing only the session cookie must hydrate preferences from /api/auth/me
    const sessionCookies = await page.context().cookies();
    const freshContext = await browser.newContext({
      viewport: { width: 1280, height: 800 },
    });
    await freshContext.addCookies(sessionCookies);
    const freshPage = await freshContext.newPage();
    try {
      await freshPage.goto('/', { waitUntil: 'networkidle' });
      const freshHtml = freshPage.locator('html');
      await expect(freshHtml).toHaveAttribute('data-font-scale', 'xl');
      await expect(freshHtml).toHaveAttribute('data-font-family', 'system');
      await expect(freshHtml).toHaveAttribute('data-contrast', 'high');
    } finally {
      await freshContext.close();
    }

    expect(pageErrors).toEqual([]);
  });

  test('avoids SettingsPage hydration flicker on delayed/failed /api/auth/me and syncs/rolls back optimistic preview under slow network', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const suffix = `${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const email = `a11y-sync-${suffix}@example.com`;
    await registerAndSignIn(page, email, `同步测试_${suffix.slice(-4)}`);

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.emulateMedia({
      colorScheme: 'light',
      contrast: 'no-preference',
    });
    await page.goto('/settings/appearance', { waitUntil: 'networkidle' });

    const html = page.locator('html');
    const card = page.getByTestId('accessibility-preferences-card');
    const preview = page.getByTestId('accessibility-live-preview');
    await expect(card).toBeVisible();

    // 1. Slow-network optimistic preview sync + rollback on failure
    let releaseSlowPatch!: () => void;
    const slowPatchGate = new Promise<void>((resolve) => {
      releaseSlowPatch = resolve;
    });
    let patchStarted = false;
    await page.route('**/api/users/me/accessibility', async (route) => {
      if (route.request().method() === 'PUT') {
        patchStarted = true;
        await slowPatchGate;
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: '模拟保存失败' }),
        });
        return;
      }
      await route.continue();
    });

    await page.getByTestId('contrast-mode-high').click();

    // While PATCH is still in-flight, card pressed state, html attribute, and live preview badge are already in sync
    await expect(page.getByTestId('contrast-mode-high')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(html).toHaveAttribute('data-contrast', 'high');
    await expect(preview).toContainText('WCAG AAA 高对比度生效中');
    expect(patchStarted).toBe(true);

    if (shouldCapture) {
      await card.scrollIntoViewIfNeeded();
      await page.screenshot({
        path: '/tmp/a11y-slow-network-optimistic-preview.png',
      });
    }

    // Release PATCH with 500 -> card, html, and preview roll back together, and error alert remains visible
    releaseSlowPatch();
    await expect(page.getByTestId('contrast-mode-system')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(html).not.toHaveAttribute('data-contrast', 'high');
    await expect(preview).toContainText('标准对比度');
    await expect(card).toContainText('模拟保存失败');

    if (shouldCapture) {
      await card.scrollIntoViewIfNeeded();
      await page.screenshot({
        path: '/tmp/a11y-slow-network-rollback-error.png',
      });
    }

    await page.unroute('**/api/users/me/accessibility');

    // 2. Persist xl + system font + high contrast normally
    await page.getByTestId('font-scale-xl').click();
    await expect(html).toHaveAttribute('data-font-scale', 'xl');
    await page.getByTestId('font-family-system').click();
    await expect(html).toHaveAttribute('data-font-family', 'system');
    await page.getByTestId('contrast-mode-high').click();
    await expect(html).toHaveAttribute('data-contrast', 'high');

    // 3. Reload /settings/feed with delayed /api/auth/me -> zero transient reverts on <html>
    await page.addInitScript(() => {
      const transitions: Array<{ attr: string; value: string | null }> = [];
      (
        window as unknown as {
          __a11yTransitions?: Array<{ attr: string; value: string | null }>;
        }
      ).__a11yTransitions = transitions;
      const observer = new MutationObserver((records) => {
        for (const rec of records) {
          if (
            rec.type === 'attributes' &&
            rec.target === document.documentElement &&
            rec.attributeName
          ) {
            transitions.push({
              attr: rec.attributeName,
              value: document.documentElement.getAttribute(rec.attributeName),
            });
          }
        }
      });
      observer.observe(document, {
        attributes: true,
        subtree: true,
        attributeFilter: [
          'data-font-scale',
          'data-font-family',
          'data-contrast',
        ],
      });
    });

    await page.route('**/api/auth/me', async (route) => {
      await new Promise((r) => setTimeout(r, 400));
      await route.continue();
    });

    await page.reload({ waitUntil: 'networkidle' });
    await expect(card).toBeVisible();
    await expect(html).toHaveAttribute('data-font-scale', 'xl');
    await expect(html).toHaveAttribute('data-font-family', 'system');
    await expect(html).toHaveAttribute('data-contrast', 'high');

    const transitions = await page.evaluate(
      () =>
        (
          window as unknown as {
            __a11yTransitions?: Array<{ attr: string; value: string | null }>;
          }
        ).__a11yTransitions ?? [],
    );
    const revertedFontScale = transitions.some(
      (t) => t.attr === 'data-font-scale' && t.value !== 'xl',
    );
    const revertedFontFamily = transitions.some(
      (t) => t.attr === 'data-font-family' && t.value !== 'system',
    );
    const revertedContrast = transitions.some(
      (t) => t.attr === 'data-contrast' && t.value !== 'high',
    );
    expect(revertedFontScale).toBe(false);
    expect(revertedFontFamily).toBe(false);
    expect(revertedContrast).toBe(false);

    // 4. Reload /settings/feed when /api/auth/me fails with network error -> boot cache & root styles preserved
    await page.unroute('**/api/auth/me');
    await page.route('**/api/auth/me', async (route) => {
      await route.abort('failed');
    });

    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(300);
    await expect(html).toHaveAttribute('data-font-scale', 'xl');
    await expect(html).toHaveAttribute('data-font-family', 'system');
    await expect(html).toHaveAttribute('data-contrast', 'high');
    const bootCacheAfterNetworkError = await page.evaluate(() =>
      window.localStorage.getItem('atd_accessibility_preferences_boot'),
    );
    expect(bootCacheAfterNetworkError).toContain('"fontScale":"xl"');
    expect(bootCacheAfterNetworkError).toContain('"fontFamily":"system"');
    expect(bootCacheAfterNetworkError).toContain('"contrastMode":"high"');

    expect(pageErrors).toEqual([]);
  });
});
