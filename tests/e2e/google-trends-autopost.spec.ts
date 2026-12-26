import { expect, test } from '@playwright/test';

const OLD_LIFESTYLE_TAGS = [
  '日常碎碎念',
  '摄影美学',
  '好物分享',
  '咖啡时光',
  '数码桌搭',
  '城市漫步',
  '胶片日记',
  '周末探店',
  '读书笔记',
  '极简生活',
  '旅行攻略',
  '美食记录',
];

test.describe
  .serial('Google Trends admin panel & developer discover topics E2E', () => {
    test('1. GET /api/discover/topics returns developer topics and excludes legacy lifestyle tags', async ({
      request,
    }) => {
      const res = await request.get('/api/discover/topics?limit=12');
      expect(res.status()).toBe(200);
      const data = (await res.json()) as {
        topics: Array<{ tag: string; postsCount: number; heatScore: number }>;
      };
      expect(data.topics.length).toBe(12);
      const tags = data.topics.map((t) => t.tag);
      for (const legacyTag of OLD_LIFESTYLE_TAGS) {
        expect(tags).not.toContain(legacyTag);
      }
      expect(
        tags.some((t) =>
          [
            '人工智能',
            '云计算',
            '软件工程',
            '开源生态',
            '网络安全',
            '半导体',
            '行业观察',
          ].includes(t),
        ),
      ).toBe(true);
    });

    test('2. Admin can configure Google Trends auto-post settings and view status panel', async ({
      page,
    }) => {
      await page.goto('/admin?tab=trends');
      await page.fill('#admin-password', 'admin');
      await page.getByRole('button', { name: '进入后台' }).click();

      const trendsSection = page.getByTestId('admin-trends-section');
      await expect(trendsSection).toBeVisible();

      // Toggle auto-sync off, change region to SG, max posts to 5, filter mode to balanced
      const toggleBtn = page.getByTestId('trends-enabled-toggle');
      const initialToggleText = (await toggleBtn.textContent()) ?? '';
      const wasEnabled = initialToggleText.includes('已开启');

      await toggleBtn.click();
      await page.getByTestId('trends-geo-select').selectOption('SG');
      await page.getByTestId('trends-max-posts-input').fill('5');
      await page
        .getByTestId('trends-filter-mode-select')
        .selectOption('balanced');
      await page.getByTestId('trends-save-config-btn').click();

      await expect(page.getByRole('status')).toContainText(
        '热点采集配置已保存并即时生效',
      );

      // Reload and confirm config persisted from D1
      await page.reload();
      await expect(trendsSection).toBeVisible();
      await expect(page.getByTestId('trends-geo-select')).toHaveValue('SG');
      await expect(page.getByTestId('trends-max-posts-input')).toHaveValue('5');
      await expect(page.getByTestId('trends-filter-mode-select')).toHaveValue(
        'balanced',
      );
      if (wasEnabled) {
        await expect(page.getByTestId('trends-enabled-toggle')).toContainText(
          '已暂停',
        );
      }

      // Restore defaults so subsequent tests see clean defaults
      await page.getByTestId('trends-enabled-toggle').click();
      await page.getByTestId('trends-geo-select').selectOption('US');
      await page.getByTestId('trends-max-posts-input').fill('3');
      await page
        .getByTestId('trends-filter-mode-select')
        .selectOption('tech_only');
      await page.getByTestId('trends-save-config-btn').click();
      await expect(page.getByRole('status')).toContainText(
        '热点采集配置已保存并即时生效',
      );
    });
  });
