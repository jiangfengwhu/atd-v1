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

    // 2. Publish a Japanese post (with a hashtag for topic testing) via API and an untagged legacy post via API
    const topicTag = `topic${runTag}`;
    const jaRes = await page.request.post('/api/posts', {
      data: {
        content: `日本語アップデート #${topicTag} ${runTag}`,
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
        .filter({ hasText: `日本語アップデート #${topicTag} ${runTag}` }),
    ).toBeVisible();

    // 3. Open desktop filter panel, check new labels, and filter by language = en
    const filterTrigger = page.getByTestId('desktop-filter-toggle');
    await filterTrigger.click();
    const filterPanel = page.getByTestId('desktop-filter-panel');
    await expect(filterPanel).toBeVisible();
    const filterLangSelect = filterPanel.getByTestId('desktop-filter-lang');
    await expect(filterLangSelect.locator('option[value=""]')).toHaveText(
      '默认（首页按语言偏好）',
    );
    await expect(filterLangSelect.locator('option[value="all"]')).toHaveText(
      '全部语言（忽略偏好）',
    );
    await filterLangSelect.selectOption('en');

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
        .filter({ hasText: `日本語アップデート #${topicTag} ${runTag}` }),
    ).toHaveCount(0);

    // 4. Clear language filter chip
    await page.getByTestId('active-filter-lang-chip').click();
    await expect(page).not.toHaveURL(/[?&]lang=en/);
    await expect(
      page
        .locator('article')
        .filter({ hasText: `日本語アップデート #${topicTag} ${runTag}` }),
    ).toBeVisible();

    // 5. Configure preferred reading language (en) and default post language (ja) in /settings/feed
    await page.goto('/settings/feed');
    const langCard = page.getByTestId('language-preferences-card');
    await expect(langCard).toBeVisible();

    const langSaveResPromise = page.waitForResponse(
      (res) =>
        res.url().endsWith('/api/users/me/language-preferences') &&
        res.request().method() === 'PUT',
    );
    await langCard.getByTestId('preferred-language-toggle-en').click();
    await langCard
      .getByTestId('default-post-language-select')
      .selectOption('ja');
    const langSaveRes = await langSaveResPromise;
    expect(langSaveRes.status()).toBe(200);
    await expect(
      langCard.getByTestId('language-preferences-save-status'),
    ).toContainText('已自动保存');

    if (shouldCapture) {
      await langCard.scrollIntoViewIfNeeded();
      await page.screenshot({
        path: '/tmp/post-language-settings.png',
        fullPage: false,
      });
    }

    // Reload settings page and confirm persisted values
    await page.reload();
    await expect(
      page.getByTestId('preferred-language-toggle-en'),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('default-post-language-select')).toHaveValue(
      'ja',
    );

    // 6. Return to feed: preferredLanguages=['en'] keeps 'en' + untagged legacy post, hides 'ja', and shows home banner
    await page.goto('/');
    const homePrefBanner = page.getByTestId('home-preferred-languages-banner');
    await expect(homePrefBanner).toBeVisible();
    await expect(homePrefBanner).toContainText('英语');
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
        .filter({ hasText: `日本語アップデート #${topicTag} ${runTag}` }),
    ).toHaveCount(0);

    if (shouldCapture) {
      await page.screenshot({
        path: '/tmp/post-language-home-banner.png',
        fullPage: false,
      });
    }

    // 7. Click one-click "临时查看全部语言" -> URL syncs to lang=all, chip shows 语言:全部语言, ja post appears, stable across reload
    await page.getByTestId('home-view-all-languages-btn').click();
    await expect(page).toHaveURL(/[?&]lang=all/);
    await expect(page.getByTestId('active-filter-lang-chip')).toContainText(
      '语言:全部语言',
    );
    await expect(homePrefBanner).toHaveCount(0);
    await expect(
      page
        .locator('article')
        .filter({ hasText: `日本語アップデート #${topicTag} ${runTag}` }),
    ).toBeVisible();

    if (shouldCapture) {
      await page.screenshot({
        path: '/tmp/post-language-all-override.png',
        fullPage: false,
      });
    }

    await page.reload();
    await expect(page).toHaveURL(/[?&]lang=all/);
    await expect(page.getByTestId('active-filter-lang-chip')).toContainText(
      '语言:全部语言',
    );
    await expect(
      page
        .locator('article')
        .filter({ hasText: `日本語アップデート #${topicTag} ${runTag}` }),
    ).toBeVisible();

    // Clear lang=all chip -> restores home preferred languages filtering
    await page.getByTestId('active-filter-lang-chip').click();
    await expect(page).not.toHaveURL(/[?&]lang=all/);
    await expect(homePrefBanner).toBeVisible();
    await expect(
      page
        .locator('article')
        .filter({ hasText: `日本語アップデート #${topicTag} ${runTag}` }),
    ).toHaveCount(0);

    // 8. Select "全部语言（忽略偏好）" from FeedFilterPanel -> shows 语言:全部语言
    await filterTrigger.click();
    await expect(filterPanel).toBeVisible();
    await filterPanel.getByTestId('desktop-filter-lang').selectOption('all');
    await filterPanel.getByTestId('desktop-filter-apply').click();
    await expect(page).toHaveURL(/[?&]lang=all/);
    await expect(page.getByTestId('active-filter-lang-chip')).toContainText(
      '语言:全部语言',
    );
    await page.getByTestId('active-filter-lang-chip').click();
    await expect(homePrefBanner).toBeVisible();

    // 9. Keyword search recalls non-preferred Japanese post by default (no need to change account settings)
    const desktopInput = page.locator(
      'aside[aria-label="发现导航"] input[aria-label="全局搜索动态、用户、话题与列表"]',
    );
    await desktopInput.fill(runTag);
    await desktopInput.press('Enter');
    await expect(
      page
        .locator('article')
        .filter({ hasText: `日本語アップデート #${topicTag} ${runTag}` }),
    ).toBeVisible();

    // Save this search so we can test applying a saved search from a topic page
    await page.getByTestId('save-current-search-button').click();
    await expect(page.getByTestId('save-current-search-button')).toContainText(
      '已保存',
    );

    // 10. Topic page recalls non-preferred Japanese post by default, and clicking saved search clears activeTag & /topics/...
    await page.goto(`/topics/${encodeURIComponent(topicTag)}`);
    await expect(
      page
        .locator('article')
        .filter({ hasText: `日本語アップデート #${topicTag} ${runTag}` }),
    ).toBeVisible();

    await desktopInput.fill('');
    await desktopInput.click();
    const dropdown = page.getByTestId('desktop-search-suggestions');
    await expect(dropdown).toBeVisible();
    await dropdown.getByText(runTag).first().click();

    await expect(page).not.toHaveURL(/\/topics\//);
    await expect(page).toHaveURL(new RegExp(`[?&]q=${runTag}`));
    await expect(
      page.locator('article').filter({ hasText: `English update ${runTag}` }),
    ).toBeVisible();

    // Verify composer pre-selects account defaultPostLanguage ('ja')
    await page.goto('/');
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
