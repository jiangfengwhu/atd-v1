import { expect, test } from '@playwright/test';

const RUN_ID = `auth-ux-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
const shouldCapture = process.env.CAPTURE_SCREENSHOTS === '1';

function makeEmail(label: string): string {
  return `${label}-${RUN_ID}@example.com`;
}

test.describe('AuthDialog copy, per-email cooldown, validation, and OTP UX', () => {
  test('validates email format on client, sends code on Enter, focuses OTP with one-time-code autocomplete, and scopes cooldown per email', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const sendCodeRequests: string[] = [];
    page.on('request', (req) => {
      if (
        req.method() === 'POST' &&
        new URL(req.url()).pathname === '/api/auth/send-code'
      ) {
        sendCodeRequests.push(req.postData() ?? '');
      }
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    await page.getByRole('button', { name: '登录 / 注册' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    const emailInput = dialog.locator('#auth-email');
    const codeInput = dialog.locator('#auth-code');

    // OTP input exposes autoComplete="one-time-code"
    await expect(codeInput).toHaveAttribute('autocomplete', 'one-time-code');

    // 1) Invalid email format is blocked client-side without issuing network request
    await emailInput.fill('not-a-valid-email');
    await dialog.getByRole('button', { name: '获取验证码' }).click();
    await expect(dialog.getByText('请输入有效的邮箱地址')).toBeVisible();
    expect(sendCodeRequests).toHaveLength(0);

    // 2) Pressing Enter in #auth-email sends code instead of triggering handleVerify error
    const firstEmail = makeEmail('typo-first');
    await emailInput.fill(firstEmail);
    await expect(dialog.getByText('请输入有效的邮箱地址')).toBeHidden();

    await emailInput.press('Enter');
    await expect(dialog.getByText('本地调试验证码：')).toBeVisible({
      timeout: 10000,
    });
    expect(sendCodeRequests).toHaveLength(1);
    await expect(
      dialog.getByText('请输入有效邮箱和 6 位数字验证码'),
    ).toBeHidden();

    // 3) After sending code, #auth-code is auto-focused and countdown is active
    await expect(codeInput).toBeFocused();
    const countdownBtn = dialog.getByRole('button', { name: /^\d+s$/ });
    await expect(countdownBtn).toBeDisabled();

    // 4) Adjusting only case/whitespace of the same email preserves cooldown and devCode
    await emailInput.fill(`  ${firstEmail.toUpperCase()}  `);
    await expect(countdownBtn).toBeDisabled();
    await expect(dialog.getByText('本地调试验证码：')).toBeVisible();

    // 5) Changing to a different email immediately clears old hint/devCode and unlocks send button
    const secondEmail = makeEmail('fixed-second');
    await emailInput.fill(secondEmail);
    await expect(dialog.getByText('本地调试验证码：')).toBeHidden();
    const sendBtn = dialog.getByRole('button', { name: '获取验证码' });
    await expect(sendBtn).toBeEnabled();

    if (shouldCapture) {
      await page.screenshot({ path: '/tmp/auth-dialog-email-changed.png' });
    }

    // 6) Switching back to the original email restores its remaining cooldown
    await emailInput.fill(firstEmail);
    await expect(dialog.getByRole('button', { name: /^\d+s$/ })).toBeDisabled();

    expect(pageErrors).toEqual([]);
  });

  test('displays user-facing send-code success hint without Resend jargon when deliveryMode is resend', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.route('**/api/auth/send-code', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ok: true,
          expiresInSeconds: 600,
          deliveryMode: 'resend',
        }),
      });
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    await page.getByRole('button', { name: '登录 / 注册' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    const emailInput = dialog.locator('#auth-email');
    const codeInput = dialog.locator('#auth-code');
    const firstEmail = makeEmail('resend-hint');

    await emailInput.fill(firstEmail);
    await emailInput.press('Enter');

    await expect(
      dialog.getByText('验证码已发送至你的邮箱，10 分钟内有效。'),
    ).toBeVisible();
    await expect(dialog).not.toContainText(/Resend/i);
    await expect(codeInput).toBeFocused();

    if (shouldCapture) {
      await page.screenshot({ path: '/tmp/auth-dialog-send-success.png' });
    }

    // Editing to a different email clears the success hint and unlocks the button
    await emailInput.fill(makeEmail('resend-other'));
    await expect(
      dialog.getByText('验证码已发送至你的邮箱，10 分钟内有效。'),
    ).toBeHidden();
    await expect(
      dialog.getByRole('button', { name: '获取验证码' }),
    ).toBeEnabled();

    expect(pageErrors).toEqual([]);
  });

  test('shows live 2FA countdown, urgent state under 60s, disables submit on expiry, and preserves email on return', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.route('**/api/auth/send-code', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ok: true,
          expiresInSeconds: 600,
          deliveryMode: 'dev_fallback',
          devCode: '123456',
        }),
      });
    });

    await page.route('**/api/auth/verify-code', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          requiresTwoFactor: true,
          challengeToken: 'mock-2fa-token',
          expiresInSeconds: 3,
        }),
      });
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    await page.getByRole('button', { name: '登录 / 注册' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    const targetEmail = makeEmail('mfa-countdown');
    await dialog.locator('#auth-email').fill(targetEmail);
    await dialog.getByRole('button', { name: '获取验证码' }).click();
    await dialog.getByRole('button', { name: '一键填入' }).click();
    await dialog.getByRole('button', { name: '验证并登录' }).click();

    await expect(dialog.getByTestId('auth-2fa-form')).toBeVisible();
    const countdown = dialog.getByTestId('auth-2fa-countdown');
    await expect(countdown).toBeVisible();
    // Under 60s -> urgent warning styling
    await expect(countdown).toHaveAttribute('data-urgent', 'true');
    await expect(countdown).toContainText(/00:0[1-3]/);
    await expect(dialog.getByTestId('auth-2fa-submit-btn')).toBeEnabled();

    // Wait for challenge to expire (3s + buffer)
    await expect(dialog.getByTestId('auth-2fa-expired-banner')).toBeVisible({
      timeout: 7000,
    });
    await expect(countdown).toHaveAttribute('data-expired', 'true');
    await expect(countdown).toContainText('00:00');
    await expect(dialog.getByTestId('auth-2fa-submit-btn')).toBeDisabled();

    if (shouldCapture) {
      await page.screenshot({ path: '/tmp/auth-2fa-expired.png' });
    }

    // One-click return preserves the entered email address
    await dialog.getByTestId('auth-2fa-expired-retry-btn').click();
    await expect(dialog.getByTestId('auth-2fa-form')).toBeHidden();
    await expect(dialog.locator('#auth-email')).toHaveValue(targetEmail);

    expect(pageErrors).toEqual([]);
  });
});
