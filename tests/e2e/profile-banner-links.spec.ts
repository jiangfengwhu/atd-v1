import { type APIRequestContext, expect, test } from '@playwright/test';

function makeEmail(tag: string) {
  return `banner-links-${tag}-${Date.now()}-${Math.floor(Math.random() * 10000)}@example.com`;
}

async function loginUser(
  request: APIRequestContext,
  email: string,
  nickname: string,
) {
  const sendRes = await request.post('/api/auth/send-code', {
    data: { email },
  });
  expect(sendRes.status()).toBe(200);
  const sendBody = await sendRes.json();
  expect(sendBody.devCode).toMatch(/^\d{6}$/);

  const verifyRes = await request.post('/api/auth/verify-code', {
    data: { email, code: sendBody.devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
  return verifyRes.json() as Promise<{
    ok: boolean;
    user: { id: string; nickname: string };
  }>;
}

test.describe('自定义 3:1 主页封面裁剪、结构化外链与 SEO 卡片 E2E 验收', () => {
  test('支持封面裁剪上传、外链增删排序、桌面/移动端渲染与爬虫 SEO 大图卡片', async ({
    page,
    request,
  }) => {
    const email = makeEmail('creator');
    const auth = await loginUser(page.request, email, '创意开发者');
    const userId = auth.user.id;

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`/users/${userId}`);

    // Wait for profile header and default gradient banner
    const bannerContainer = page.getByTestId('profile-banner');
    await expect(bannerContainer).toBeVisible();
    await expect(
      page.getByTestId('profile-banner-upload-trigger'),
    ).toBeVisible();

    // Generate a 900x300 (3:1) colorful gradient PNG buffer via browser canvas
    const bannerBase64 = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = 900;
      canvas.height = 300;
      const ctx = canvas.getContext('2d');
      if (!ctx) return '';
      const grad = ctx.createLinearGradient(0, 0, 900, 300);
      grad.addColorStop(0, '#0f172a');
      grad.addColorStop(0.5, '#2563eb');
      grad.addColorStop(1, '#7c3aed');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 900, 300);
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.beginPath();
      ctx.arc(720, 80, 120, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(180, 240, 95, 0, Math.PI * 2);
      ctx.fill();
      return canvas.toDataURL('image/png').split(',')[1] ?? '';
    });
    const bannerPngBuffer = Buffer.from(bannerBase64, 'base64');

    // Open ProfileDialog
    await page.getByRole('button', { name: '编辑资料' }).click();
    await expect(page.getByText('个人资料设置')).toBeVisible();

    // Fill bio
    await page
      .locator('#profile-bio')
      .fill('专注于前端架构、开源工具与设计系统建设，欢迎交流技术与产品想法。');

    // Upload banner inside ProfileDialog -> opens 3:1 ImageCropDialog
    await page
      .getByTestId('profile-dialog-banner-upload')
      .locator('input[type="file"]')
      .setInputFiles({
        name: 'creator-banner.png',
        mimeType: 'image/png',
        buffer: bannerPngBuffer,
      });

    await expect(page.getByText('裁剪主页封面')).toBeVisible();
    await expect(
      page.getByText(
        '拖拽与缩放调整 3:1 横幅封面构图，保存后自动压缩至 2MB 以内。',
      ),
    ).toBeVisible();
    // Aspect switcher should not be shown in banner mode
    await expect(page.getByRole('button', { name: '16:9' })).toHaveCount(0);

    await page.getByRole('button', { name: '确认裁剪' }).click();
    await expect(
      page.getByTestId('profile-dialog-banner-remove'),
    ).toBeVisible();

    // Add 3 external links and reorder
    const addLinkBtn = page.getByTestId('profile-dialog-add-link');
    await addLinkBtn.click();
    await addLinkBtn.click();
    await addLinkBtn.click();

    await page.getByLabel('外部链接 1 名称').fill('个人博客');
    await page
      .getByLabel('外部链接 1 地址')
      .fill('https://blog.example.com/creator');

    await page.getByLabel('外部链接 2 名称').fill('GitHub');
    await page.getByLabel('外部链接 2 地址').fill('github.com/creator-dev');

    await page.getByLabel('外部链接 3 名称').fill('作品集');
    await page
      .getByLabel('外部链接 3 地址')
      .fill('https://portfolio.example.com');

    // Move GitHub (row 2) up to position 1
    await page.getByLabel('上移链接 2').click();
    await expect(page.getByLabel('外部链接 1 名称')).toHaveValue('GitHub');

    // Capture screenshot of ProfileDialog with banner preview & links
    if (process.env.CAPTURE_SCREENSHOTS) {
      await page.screenshot({
        path: '/tmp/profile-banner-dialog.png',
      });
    }

    // Save profile — since the 3 newly added example links cannot pass rel="me" verification,
    // the dialog stays open to show diagnostics and provides an explicit close button.
    await page.getByRole('button', { name: '保存资料' }).click();
    await expect(
      page.getByTestId('profile-dialog-verify-notice'),
    ).toBeVisible();
    await expect(
      page.getByTestId('profile-dialog-link-diagnostic-0'),
    ).toBeVisible();
    await page.getByTestId('profile-dialog-close-after-save').click();
    await expect(page.getByText('个人资料设置')).toHaveCount(0);

    // Verify ProfileView renders custom banner and ordered external links
    const bannerImg = bannerContainer.locator('img');
    await expect(bannerImg).toBeVisible();
    await expect(bannerImg).toHaveAttribute('src', /^\/api\/uploads\//);

    const linksList = page.getByTestId('profile-links-list');
    await expect(linksList).toBeVisible();
    const linkAnchors = linksList.locator('a');
    await expect(linkAnchors).toHaveCount(3);
    await expect(linkAnchors.nth(0)).toHaveText('GitHub');
    await expect(linkAnchors.nth(0)).toHaveAttribute(
      'href',
      'https://github.com/creator-dev',
    );
    await expect(linkAnchors.nth(0)).toHaveAttribute('target', '_blank');
    await expect(linkAnchors.nth(0)).toHaveAttribute(
      'rel',
      'noopener noreferrer nofollow',
    );
    await expect(linkAnchors.nth(1)).toHaveText('个人博客');
    await expect(linkAnchors.nth(2)).toHaveText('作品集');

    // Capture desktop screenshot
    if (process.env.CAPTURE_SCREENSHOTS) {
      await page.screenshot({
        path: '/tmp/profile-banner-desktop.png',
      });
    }

    // Verify mobile viewport layout (390x844) without horizontal overflow
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(bannerImg).toBeVisible();
    await expect(linksList).toBeVisible();
    const hasOverflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth + 1,
    );
    expect(hasOverflow).toBe(false);

    // Capture mobile screenshot
    if (process.env.CAPTURE_SCREENSHOTS) {
      await page.screenshot({
        path: '/tmp/profile-banner-mobile.png',
      });
    }

    // Verify live edge SEO HTML for crawler User-Agent
    const seoRes = await request.get(`/users/${userId}`, {
      headers: {
        'User-Agent': 'Googlebot/2.1 (+http://www.google.com/bot.html)',
      },
    });
    expect(seoRes.status()).toBe(200);
    const seoHtml = await seoRes.text();
    expect(seoHtml).toContain(
      '<meta name="twitter:card" content="summary_large_image"',
    );
    expect(seoHtml).toContain('property="og:image"');
    expect(seoHtml).toContain('https://github.com/creator-dev');
    expect(seoHtml).toContain('aria-label="外部链接"');

    // Remove banner via ProfileDialog and confirm fallback to default gradient
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.getByRole('button', { name: '编辑资料' }).click();
    await page.getByTestId('profile-dialog-banner-remove').click();
    await page.getByRole('button', { name: '保存资料' }).click();
    await expect(page.getByText('个人资料设置')).toHaveCount(0);
    await expect(bannerContainer.locator('img')).toHaveCount(0);
  });

  test('草稿编辑期间重新验证不丢稿、设置页不误弹已保存提示、展示结构化外链诊断并在全量通过或未改外链时自动关闭', async ({
    page,
  }) => {
    const email = makeEmail('diagnostics');
    const auth = await loginUser(page.request, email, '诊断测试员');
    const userId = auth.user.id;

    // Pre-save one unverified link via API
    const seedRes = await page.request.patch('/api/auth/profile', {
      data: {
        links: [{ label: '个人博客', url: 'https://blog.example.com/' }],
      },
    });
    expect(seedRes.status()).toBe(200);

    await page.setViewportSize({ width: 1280, height: 800 });

    // Intercept verify endpoint with deterministic structured diagnostics
    let verifyMode: 'http_403' | 'verified' = 'http_403';
    await page.route('**/api/auth/profile/links/verify', async (route) => {
      const meRes = await page.request.get('/api/auth/me');
      const meBody = (await meRes.json()) as {
        user: {
          id: string;
          links: Array<{ label: string; url: string; verifiedAt?: string }>;
        };
      };
      const verifiedAt = '2026-07-01T12:00:00.000Z';
      const updatedLinks = meBody.user.links.map((item) =>
        verifyMode === 'verified' ? { ...item, verifiedAt } : item,
      );
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ok: true,
          user: { ...meBody.user, links: updatedLinks },
          verificationResults: updatedLinks.map((item) =>
            verifyMode === 'verified'
              ? {
                  url: item.url,
                  verified: true,
                  verifiedAt,
                  checked: true,
                }
              : {
                  url: item.url,
                  verified: false,
                  checked: true,
                  failureCode: 'http_error',
                  httpStatus: 403,
                },
          ),
          summary: {
            total: updatedLinks.length,
            verified: verifyMode === 'verified' ? updatedLinks.length : 0,
            unverified: verifyMode === 'verified' ? 0 : updatedLinks.length,
          },
        }),
      });
    });

    // 1. SettingsPage: edit nickname, bio, and add an unsaved draft link, then click 重新验证
    await page.goto('/settings/profile');
    await expect(page.locator('#profile-nickname')).toHaveValue('诊断测试员');

    await page.locator('#profile-nickname').fill('草稿中的新昵称');
    await page.locator('#profile-bio').fill('这是一段尚未保存的个人简介草稿');
    await page.getByTestId('profile-dialog-add-link').click();
    await page.getByLabel('外部链接 2 名称').fill('草稿作品集');
    await page
      .getByLabel('外部链接 2 地址')
      .fill('https://draft-portfolio.example.com');

    await page.getByTestId('profile-dialog-verify-links').click();

    // Verify structured HTTP 403 diagnostic is rendered and summary does not hardcode rel="me"
    await expect(
      page.getByTestId('profile-dialog-link-status-0'),
    ).toContainText('目标站点拒绝访问（HTTP 403）');
    await expect(
      page.getByTestId('profile-dialog-link-diagnostic-0'),
    ).toContainText('拦截了验证请求');
    await expect(
      page.getByTestId('profile-dialog-verify-notice'),
    ).toContainText('0/1 条通过');

    // Verify all unsaved drafts are 100% preserved
    await expect(page.locator('#profile-nickname')).toHaveValue(
      '草稿中的新昵称',
    );
    await expect(page.locator('#profile-bio')).toHaveValue(
      '这是一段尚未保存的个人简介草稿',
    );
    await expect(page.getByLabel('外部链接 2 名称')).toHaveValue('草稿作品集');
    await expect(page.getByLabel('外部链接 2 地址')).toHaveValue(
      'https://draft-portfolio.example.com',
    );
    await expect(
      page.getByTestId('profile-dialog-link-status-1'),
    ).toContainText('保存后自动校验');

    // SettingsPage must NOT falsely show '个人资料已保存' toast on re-verify
    await expect(page.getByText('个人资料已保存')).toHaveCount(0);

    if (process.env.CAPTURE_SCREENSHOTS) {
      await page.screenshot({
        path: '/tmp/profile-draft-preserved-reverify.png',
      });
    }

    // Re-verify again with verified=true -> badge turns green while draft still stays intact
    verifyMode = 'verified';
    await page.getByTestId('profile-dialog-verify-links').click();
    await expect(
      page.getByTestId('profile-dialog-link-status-0'),
    ).toContainText('已验证');
    await expect(page.locator('#profile-nickname')).toHaveValue(
      '草稿中的新昵称',
    );
    await expect(page.getByLabel('外部链接 2 名称')).toHaveValue('草稿作品集');

    // 2. ProfileDialog: save with newly added failing link -> dialog stays open with diagnostics
    await page.route('**/api/auth/profile', async (route) => {
      if (route.request().method() !== 'PATCH') {
        await route.continue();
        return;
      }
      const payload = route.request().postDataJSON() as {
        nickname?: string;
        bio?: string;
        links?: Array<{ label: string; url: string }>;
      };
      const response = await route.fetch();
      const body = (await response.json()) as {
        ok: true;
        user: {
          links: Array<{ label: string; url: string; verifiedAt?: string }>;
        };
      };
      const links = body.user.links ?? [];
      const hasFailingNew = links.some((l) =>
        l.url.includes('forbidden-site.example.com'),
      );
      const hasPassingNew = links.some((l) =>
        l.url.includes('verified-site.example.com'),
      );

      if (hasPassingNew) {
        const verifiedAt = '2026-07-01T12:30:00.000Z';
        const verifiedLinks = links.map((l) =>
          l.url.includes('verified-site.example.com')
            ? { ...l, verifiedAt }
            : l,
        );
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            ok: true,
            user: { ...body.user, links: verifiedLinks },
            verificationResults: verifiedLinks.map((l) => ({
              url: l.url,
              verified: Boolean(l.verifiedAt),
              ...(l.verifiedAt ? { verifiedAt: l.verifiedAt } : {}),
              checked: l.url.includes('verified-site.example.com'),
            })),
            summary: {
              total: verifiedLinks.length,
              verified: verifiedLinks.filter((l) => Boolean(l.verifiedAt))
                .length,
              unverified: verifiedLinks.filter((l) => !l.verifiedAt).length,
            },
          }),
        });
        return;
      }

      if (hasFailingNew) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            ok: true,
            user: body.user,
            verificationResults: links.map((l) =>
              l.url.includes('forbidden-site.example.com')
                ? {
                    url: l.url,
                    verified: false,
                    checked: true,
                    failureCode: 'http_error',
                    httpStatus: 403,
                  }
                : {
                    url: l.url,
                    verified: Boolean(l.verifiedAt),
                    checked: false,
                  },
            ),
            summary: {
              total: links.length,
              verified: links.filter((l) => Boolean(l.verifiedAt)).length,
              unverified: links.filter((l) => !l.verifiedAt).length,
            },
          }),
        });
        return;
      }

      // Default passthrough (e.g. nickname/bio only update)
      await route.fulfill({
        status: response.status(),
        contentType: 'application/json',
        body: JSON.stringify({
          ...body,
          ...(payload.links
            ? {
                verificationResults: links.map((l) => ({
                  url: l.url,
                  verified: Boolean(l.verifiedAt),
                  checked: false,
                })),
                summary: {
                  total: links.length,
                  verified: links.filter((l) => Boolean(l.verifiedAt)).length,
                  unverified: links.filter((l) => !l.verifiedAt).length,
                },
              }
            : {}),
        }),
      });
    });

    await page.goto(`/users/${userId}`);
    await page.getByRole('button', { name: '编辑资料' }).click();
    await expect(page.getByText('个人资料设置')).toBeVisible();

    await page.getByTestId('profile-dialog-add-link').click();
    await page.getByLabel('外部链接 2 名称').fill('防爬站点');
    await page
      .getByLabel('外部链接 2 地址')
      .fill('https://forbidden-site.example.com');
    await page.getByRole('button', { name: '保存资料' }).click();

    // Dialog stays open, shows HTTP 403 diagnostic and explicit close button
    await expect(page.getByText('个人资料设置')).toBeVisible();
    await expect(
      page.getByTestId('profile-dialog-verify-notice'),
    ).toContainText('个人资料已保存');
    await expect(
      page.getByTestId('profile-dialog-link-status-1'),
    ).toContainText('目标站点拒绝访问（HTTP 403）');
    await expect(
      page.getByTestId('profile-dialog-close-after-save'),
    ).toBeVisible();

    if (process.env.CAPTURE_SCREENSHOTS) {
      await page.screenshot({
        path: '/tmp/profile-link-diagnostics-dialog.png',
      });
    }

    await page.getByTestId('profile-dialog-close-after-save').click();
    await expect(page.getByText('个人资料设置')).toHaveCount(0);

    // 3. Editing only bio (without adding/modifying links) auto-closes the dialog
    await page.getByRole('button', { name: '编辑资料' }).click();
    await page.locator('#profile-bio').fill('仅修改简介时应自动关闭弹窗');
    await page.getByRole('button', { name: '保存资料' }).click();
    await expect(page.getByText('个人资料设置')).toHaveCount(0);

    // 4. Adding a verified link auto-closes the dialog
    await page.getByRole('button', { name: '编辑资料' }).click();
    await page.getByTestId('profile-dialog-add-link').click();
    await page.getByLabel('外部链接 3 名称').fill('已认证主页');
    await page
      .getByLabel('外部链接 3 地址')
      .fill('https://verified-site.example.com');
    await page.getByRole('button', { name: '保存资料' }).click();
    await expect(page.getByText('个人资料设置')).toHaveCount(0);
  });
});
