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

const shouldCapture = process.env.CAPTURE_SCREENSHOTS === '1';

test.describe('Post language tagging, structured filter, and preferred reading languages', () => {
  test('publishes language-tagged posts, filters by lang dropdown & lang: operator, and persists account language preferences', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const runTag = `e2elang${Date.now().toString(36)}`;
    await loginUser(page.request, makeEmail('post-lang'), '多语言创作者');

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/');
    await openInlineComposer(page);

    const form = page.getByTestId('post-composer-form').first();
    await expect(form).toBeVisible();

    // 1. Publish an English post via composer language selector
    const langSelect = form.getByTestId('composer-language-select');
    await expect(langSelect).toBeVisible();
    await langSelect.selectOption('en');
    await form.locator('textarea').first().fill(`English update ${runTag}`);
    await form.locator('button[type="submit"]').click();

    const enCard = page
      .locator('article')
      .filter({ hasText: `English update ${runTag}` })
      .first();
    await expect(enCard).toBeVisible();
    await expect(enCard.getByTestId('post-language-badge')).toHaveText('EN');

    // 2. Publish a Japanese post via API and an untagged legacy post via API
    const jaRes = await page.request.post('/api/posts', {
      data: {
        content: `日本語アップデート ${runTag}`,
        language: 'ja',
      },
    });
    expect(jaRes.status()).toBe(201);

    const untaggedRes = await page.request.post('/api/posts', {
      data: {
        content: `Untagged legacy update ${runTag}`,
      },
    });
    expect(untaggedRes.status()).toBe(201);

    await page.reload();
    await expect(
      page
        .locator('article')
        .filter({ hasText: `日本語アップデート ${runTag}` }),
    ).toBeVisible();

    // 3. Open desktop filter panel and filter by language = en
    const filterTrigger = page.getByTestId('desktop-filter-toggle');
    await filterTrigger.click();
    const filterPanel = page.getByTestId('desktop-filter-panel');
    await expect(filterPanel).toBeVisible();
    await filterPanel.getByTestId('desktop-filter-lang').selectOption('en');

    if (shouldCapture) {
      await openInlineComposer(page);
      await page.screenshot({
        path: '/tmp/post-language-composer-and-filter.png',
        fullPage: false,
      });
    }

    await filterPanel.getByTestId('desktop-filter-apply').click();
    await expect(page).toHaveURL(/[?&]lang=en/);
    await expect(page.getByTestId('active-filter-lang-chip')).toContainText(
      '语言:英语',
    );
    await expect(
      page.locator('article').filter({ hasText: `English update ${runTag}` }),
    ).toBeVisible();
    await expect(
      page
        .locator('article')
        .filter({ hasText: `日本語アップデート ${runTag}` }),
    ).toHaveCount(0);

    // 4. Clear language filter chip
    await page.getByTestId('active-filter-lang-chip').click();
    await expect(page).not.toHaveURL(/[?&]lang=en/);
    await expect(
      page
        .locator('article')
        .filter({ hasText: `日本語アップデート ${runTag}` }),
    ).toBeVisible();

    // 5. Configure preferred reading language (en) and default post language (ja) in /settings/privacy
    await page.goto('/settings/privacy');
    const langCard = page.getByTestId('language-preferences-card');
    await expect(langCard).toBeVisible();

    await langCard.getByTestId('preferred-language-toggle-en').click();
    await langCard
      .getByTestId('default-post-language-select')
      .selectOption('ja');

    if (shouldCapture) {
      await langCard.scrollIntoViewIfNeeded();
      await page.screenshot({
        path: '/tmp/post-language-settings.png',
        fullPage: false,
      });
    }

    await langCard.getByTestId('save-language-preferences-btn').click();
    await expect(
      langCard.getByTestId('save-language-preferences-btn'),
    ).toBeDisabled();

    // Reload settings page and confirm persisted values
    await page.reload();
    await expect(
      page.getByTestId('preferred-language-toggle-en'),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('default-post-language-select')).toHaveValue(
      'ja',
    );

    // 6. Return to feed: preferredLanguages=['en'] keeps 'en' + untagged legacy post, hides 'ja'
    await page.goto('/');
    await expect(
      page.locator('article').filter({ hasText: `English update ${runTag}` }),
    ).toBeVisible();
    await expect(
      page
        .locator('article')
        .filter({ hasText: `Untagged legacy update ${runTag}` }),
    ).toBeVisible();
    await expect(
      page
        .locator('article')
        .filter({ hasText: `日本語アップデート ${runTag}` }),
    ).toHaveCount(0);

    // Verify composer pre-selects account defaultPostLanguage ('ja')
    await openInlineComposer(page);
    await expect(
      page
        .getByTestId('post-composer-form')
        .first()
        .getByTestId('composer-language-select'),
    ).toHaveValue('ja');

    expect(pageErrors).toEqual([]);
  });
});
