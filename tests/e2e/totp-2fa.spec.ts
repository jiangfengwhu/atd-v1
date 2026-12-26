import { type APIRequestContext, expect, test } from '@playwright/test';
import { generateTotpCode } from '../../src/lib/crypto';

function makeEmail(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}-${Date.now()}-${rand}@example.com`;
}

async function loginViaApi(
  request: APIRequestContext,
  email: string,
  nickname: string,
) {
  const sendRes = await request.post('/api/auth/send-code', {
    data: { email },
  });
  expect(sendRes.status()).toBe(200);
  const sendJson = (await sendRes.json()) as { devCode: string };

  const verifyRes = await request.post('/api/auth/verify-code', {
    data: { email, code: sendJson.devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
  return verifyRes.json();
}

test.describe
  .serial('TOTP 双因素认证与一次性恢复码端到端验收', () => {
    test('在安全中心绑定 TOTP、保存恢复码、换绑邮箱二次校验、两步登录（恢复码兜底）与关闭 2FA', async ({
      browser,
    }) => {
      const captureScreenshots = process.env.CAPTURE_SCREENSHOTS === '1';

      const context = await browser.newContext({
        viewport: { width: 1280, height: 860 },
      });

      try {
        const email = makeEmail('e2e-2fa');
        const emailNew = makeEmail('e2e-2fa-rebound');
        const nickname = '双因素体验官';
        await loginViaApi(context.request, email, nickname);

        const page = await context.newPage();
        await page.goto('/settings/security', {
          waitUntil: 'domcontentloaded',
        });
        await expect(page.getByTestId('settings-section-security')).toBeVisible(
          {
            timeout: 15_000,
          },
        );

        // 1. Switch to "双重验证" tab
        await page.getByTestId('security-tab-two-factor').click();
        await expect(page.getByTestId('two-factor-panel')).toBeVisible();
        await expect(page.getByTestId('two-factor-status-badge')).toHaveText(
          '未开启',
        );

        // 2. Start TOTP setup and verify QR code + Base32 secret
        await page.getByTestId('start-totp-setup-btn').click();
        await expect(page.getByTestId('totp-setup-form')).toBeVisible();
        await expect(page.getByTestId('totp-qr-code')).toBeVisible();
        const secretText = (
          await page.getByTestId('totp-manual-secret').innerText()
        ).trim();
        expect(secretText.length).toBeGreaterThanOrEqual(32);

        if (captureScreenshots) {
          await page.screenshot({
            path: '/tmp/2fa-setup-qr.png',
            fullPage: false,
          });
        }

        // 3. Compute valid 6-digit TOTP code and enable 2FA
        const enableCode = await generateTotpCode(secretText, Date.now());
        await page.getByTestId('totp-enable-code-input').fill(enableCode);
        await page.getByTestId('totp-enable-submit-btn').click();

        // 4. Verify 10 recovery codes are displayed once
        await expect(page.getByTestId('recovery-codes-card')).toBeVisible({
          timeout: 10_000,
        });
        await expect(page.getByTestId('two-factor-status-badge')).toHaveText(
          '已开启',
        );
        const codeLocators = page.getByTestId('recovery-code-item');
        await expect(codeLocators).toHaveCount(10);
        const recoveryCodes: string[] = [];
        for (let i = 0; i < 10; i++) {
          recoveryCodes.push((await codeLocators.nth(i).innerText()).trim());
        }

        if (captureScreenshots) {
          await page.screenshot({
            path: '/tmp/2fa-recovery-codes.png',
            fullPage: false,
          });
        }

        await page.getByTestId('dismiss-recovery-codes-btn').click();
        await expect(page.getByTestId('recovery-codes-card')).toBeHidden();
        await expect(
          page.getByTestId('recovery-codes-remaining-count'),
        ).toHaveText('10');

        // 5. Rebind email to emailNew (verifying 2FA enforcement in Email tab, using recoveryCodes[0])
        await page.getByTestId('security-tab-email').click();
        await expect(
          page.getByTestId('change-email-2fa-section'),
        ).toBeVisible();

        await page.getByTestId('send-current-email-code-btn').click();
        const currDevCode = (
          await page.getByTestId('current-email-dev-code').innerText()
        ).trim();
        await page.getByTestId('current-email-code-input').fill(currDevCode);

        await page.getByTestId('new-email-input').fill(emailNew);
        await page.getByTestId('send-new-email-code-btn').click();
        const newDevCode = (
          await page.getByTestId('new-email-dev-code').innerText()
        ).trim();
        await page.getByTestId('new-email-code-input').fill(newDevCode);

        await page
          .getByTestId('change-email-2fa-section')
          .getByRole('button', { name: '备用恢复码' })
          .click();
        await page
          .getByTestId('change-email-recovery-input')
          .fill(recoveryCodes[0]);
        await page.getByTestId('confirm-change-email-btn').click();
        await expect(page.getByTestId('change-email-success')).toBeVisible({
          timeout: 10_000,
        });

        // 6. Logout and test two-step login via AuthDialog using emailNew (zero login OTP cooldown)
        const logoutRes = await context.request.post('/api/auth/logout', {
          data: { all: true },
        });
        expect(logoutRes.status()).toBe(200);

        await page.goto('/', { waitUntil: 'domcontentloaded' });
        const loginTrigger = page
          .getByRole('button', { name: /登录|注册/ })
          .first();
        await expect(loginTrigger).toBeVisible({ timeout: 15_000 });
        await loginTrigger.click();

        await page.locator('#auth-email').fill(emailNew);
        await page.getByRole('button', { name: '获取验证码' }).click();
        const fillBtn = page.getByRole('button', { name: '一键填入' });
        await expect(fillBtn).toBeVisible({ timeout: 10_000 });
        await fillBtn.click();
        await page.getByRole('button', { name: '验证并登录' }).click();

        // Verify seamless transition to Step 2 "双重验证" view
        await expect(page.getByTestId('auth-2fa-form')).toBeVisible({
          timeout: 10_000,
        });
        await expect(page.getByTestId('auth-2fa-code-input')).toBeVisible();

        if (captureScreenshots) {
          await page.screenshot({
            path: '/tmp/2fa-login-step2.png',
            fullPage: false,
          });
        }

        // Switch to recovery code mode and complete login with recoveryCodes[1]
        await page.getByTestId('auth-2fa-mode-recovery').click();
        await page
          .getByTestId('auth-2fa-recovery-input')
          .fill(recoveryCodes[1]);
        await page.getByTestId('auth-2fa-submit-btn').click();
        await expect(page.getByTestId('auth-2fa-form')).toBeHidden({
          timeout: 10_000,
        });

        // 7. Return to Security Center -> "双重验证", verify remaining count is 8, then disable 2FA with recoveryCodes[2]
        await page.goto('/settings/security', {
          waitUntil: 'domcontentloaded',
        });
        await expect(page.getByTestId('settings-section-security')).toBeVisible(
          {
            timeout: 15_000,
          },
        );
        await page.getByTestId('security-tab-two-factor').click();
        await expect(page.getByTestId('two-factor-status-badge')).toHaveText(
          '已开启',
        );
        await expect(
          page.getByTestId('recovery-codes-remaining-count'),
        ).toHaveText('8');

        await page.getByTestId('disable-2fa-mode-recovery').click();
        await page
          .getByTestId('disable-totp-recovery-input')
          .fill(recoveryCodes[2]);
        await page.getByTestId('disable-totp-submit-btn').click();
        await expect(page.getByTestId('two-factor-status-badge')).toHaveText(
          '未开启',
          { timeout: 10_000 },
        );
      } finally {
        await context.close();
      }
    });
  });
