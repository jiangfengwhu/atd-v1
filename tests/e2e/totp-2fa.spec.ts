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

        // 2. Start TOTP setup and verify QR code + manual secret + plain-language copy
        await page.getByTestId('start-totp-setup-btn').click();
        const setupForm = page.getByTestId('totp-setup-form');
        await expect(setupForm).toBeVisible();
        await expect(page.getByTestId('totp-qr-code')).toBeVisible();
        await expect(setupForm).not.toContainText(
          /RFC 6238|Base32|TOTP_ENCRYPTION_KEY/i,
        );
        const advancedParams = page.getByTestId('totp-advanced-params');
        await expect(advancedParams).toBeVisible();
        await expect(advancedParams).not.toHaveAttribute('open', '');
        await expect(advancedParams.getByText(/SHA1/)).toBeHidden();
        await advancedParams.locator('summary').click();
        await expect(advancedParams.getByText(/SHA1/)).toBeVisible();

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

        // 4. Verify 10 recovery codes are displayed once + unsaved guard before backup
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

        // 4a. Clicking "我已妥善保存" before copy/download triggers secondary confirmation
        await page.getByTestId('dismiss-recovery-codes-btn').click();
        await expect(
          page.getByTestId('recovery-codes-dismiss-confirm'),
        ).toBeVisible();
        await expect(page.getByTestId('recovery-codes-card')).toBeVisible();

        if (captureScreenshots) {
          await page.screenshot({
            path: '/tmp/2fa-recovery-codes.png',
            fullPage: false,
          });
        }

        await page.getByTestId('cancel-dismiss-recovery-codes-btn').click();
        await expect(
          page.getByTestId('recovery-codes-dismiss-confirm'),
        ).toBeHidden();
        await expect(page.getByTestId('recovery-codes-card')).toBeVisible();

        // 4b. Navigating away from SettingsPage security section is blocked when unsaved
        await page.getByTestId('settings-nav-profile').click();
        const navGuardDialog = page.getByTestId(
          'settings-security-recovery-discard-dialog',
        );
        await expect(navGuardDialog).toBeVisible();
        await expect(page).toHaveURL(/\/settings\/security/);
        await navGuardDialog.getByRole('button', { name: '返回保存' }).click();
        await expect(navGuardDialog).toBeHidden();
        await expect(page.getByTestId('recovery-codes-card')).toBeVisible();

        // 4c. After downloading recovery codes, single click on "我已妥善保存" dismisses immediately
        await page.getByTestId('download-recovery-codes-btn').click();
        await expect(
          page.getByTestId('download-recovery-codes-btn'),
        ).toContainText('已下载');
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

        // Verify seamless transition to Step 2 "双重验证" view + live countdown
        await expect(page.getByTestId('auth-2fa-form')).toBeVisible({
          timeout: 10_000,
        });
        await expect(page.getByTestId('auth-2fa-countdown')).toBeVisible();
        await expect(page.getByTestId('auth-2fa-countdown')).toContainText(
          /\d{2}:\d{2}/,
        );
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

    test('未配置密钥通俗提示与 AccountSecurityDialog 弹窗未备份恢复码防误关拦截', async ({
      browser,
    }) => {
      const captureScreenshots = process.env.CAPTURE_SCREENSHOTS === '1';
      const context = await browser.newContext({
        viewport: { width: 1280, height: 860 },
      });

      try {
        const email = makeEmail('e2e-2fa-guard');
        const nickname = '防误触守卫';
        const loginJson = (await loginViaApi(
          context.request,
          email,
          nickname,
        )) as { user: { id: string } };

        const page = await context.newPage();

        // 1. Verify plain-language unconfigured banner (no TOTP_ENCRYPTION_KEY)
        let mockUnconfigured = true;
        await page.route('**/api/auth/2fa/status', async (route) => {
          if (mockUnconfigured) {
            await route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({
                enabled: false,
                enabledAt: null,
                recoveryCodesRemaining: 0,
                isOfficial: false,
                configured: false,
              }),
            });
            return;
          }
          await route.continue();
        });

        await page.goto('/settings/security', {
          waitUntil: 'domcontentloaded',
        });
        await expect(page.getByTestId('settings-section-security')).toBeVisible(
          { timeout: 15_000 },
        );
        await page.getByTestId('security-tab-two-factor').click();
        const unconfiguredBanner = page.getByTestId(
          'two-factor-unconfigured-banner',
        );
        await expect(unconfiguredBanner).toBeVisible();
        await expect(unconfiguredBanner).not.toContainText(
          'TOTP_ENCRYPTION_KEY',
        );
        await expect(page.getByTestId('start-totp-setup-btn')).toBeDisabled();

        // 2. Open AccountSecurityDialog modal and test close guard on unsaved recovery codes
        mockUnconfigured = false;
        await page.goto(`/users/${encodeURIComponent(loginJson.user.id)}`, {
          waitUntil: 'domcontentloaded',
        });
        const editProfileBtn = page.getByRole('button', { name: '编辑资料' });
        await expect(editProfileBtn).toBeVisible({ timeout: 15_000 });
        await editProfileBtn.click();
        const profileDialog = page.getByTestId('profile-dialog');
        await expect(profileDialog).toBeVisible();
        await profileDialog
          .getByTestId('profile-dialog-account-security-btn')
          .click();

        const securityDialog = page.getByTestId('account-security-dialog');
        await expect(securityDialog).toBeVisible();
        await securityDialog.getByTestId('security-tab-two-factor').click();
        await securityDialog.getByTestId('start-totp-setup-btn').click();
        await expect(
          securityDialog.getByTestId('totp-setup-form'),
        ).toBeVisible();
        const secretText = (
          await securityDialog.getByTestId('totp-manual-secret').innerText()
        ).trim();
        const code = await generateTotpCode(secretText, Date.now());
        await securityDialog.getByTestId('totp-enable-code-input').fill(code);
        await securityDialog.getByTestId('totp-enable-submit-btn').click();

        await expect(
          securityDialog.getByTestId('recovery-codes-card'),
        ).toBeVisible({ timeout: 10_000 });

        // Pressing Escape while unsaved opens confirmation instead of closing
        await page.keyboard.press('Escape');
        const closeConfirm = page.getByTestId(
          'recovery-codes-close-confirm-dialog',
        );
        await expect(closeConfirm).toBeVisible();
        await expect(securityDialog).toBeVisible();

        if (captureScreenshots) {
          await page.screenshot({
            path: '/tmp/2fa-dialog-close-guard.png',
            fullPage: false,
          });
        }

        // Cancel returns to saving recovery codes
        await closeConfirm.getByRole('button', { name: '返回保存' }).click();
        await expect(closeConfirm).toBeHidden();
        await expect(
          securityDialog.getByTestId('recovery-codes-card'),
        ).toBeVisible();

        // Clicking top-right close button also triggers confirmation
        await securityDialog.getByRole('button', { name: '关闭弹窗' }).click();
        await expect(closeConfirm).toBeVisible();
        await closeConfirm.getByRole('button', { name: '返回保存' }).click();
        await expect(closeConfirm).toBeHidden();

        // After downloading recovery codes, Escape closes dialog directly without prompt
        await securityDialog.getByTestId('download-recovery-codes-btn').click();
        await page.keyboard.press('Escape');
        await expect(closeConfirm).toBeHidden();
        await expect(securityDialog).toBeHidden();
      } finally {
        await context.close();
      }
    });
  });
