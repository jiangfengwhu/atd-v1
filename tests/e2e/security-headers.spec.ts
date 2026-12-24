import { expect, test } from '@playwright/test';

const PNG_1X1_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC';

test.describe('HTTP Security Headers & CSP Compliance', () => {
  test('returns required security headers on /, /admin, /api/health, and static assets', async ({
    request,
  }) => {
    for (const path of ['/', '/admin', '/api/health']) {
      const res = await request.get(path);
      expect(res.status(), `GET ${path} status`).toBe(200);
      const headers = res.headers();
      expect(
        headers['x-content-type-options'],
        `X-Content-Type-Options on ${path}`,
      ).toBe('nosniff');
      expect(headers['x-frame-options'], `X-Frame-Options on ${path}`).toBe(
        'DENY',
      );
      expect(headers['referrer-policy'], `Referrer-Policy on ${path}`).toBe(
        'strict-origin-when-cross-origin',
      );
      expect(
        headers['content-security-policy'],
        `Content-Security-Policy on ${path}`,
      ).toBeTruthy();
      expect(headers['content-security-policy']).not.toContain('unsafe-eval');
    }

    // API health should use strict API default CSP and omit HSTS on plain HTTP
    const apiRes = await request.get('/api/health');
    expect(apiRes.headers()['content-security-policy']).toBe(
      "default-src 'none'; frame-ancestors 'none'",
    );
    expect(apiRes.headers()['strict-transport-security']).toBeUndefined();

    // API health with X-Forwarded-Proto: https should include HSTS
    const httpsApiRes = await request.get('/api/health', {
      headers: { 'X-Forwarded-Proto': 'https' },
    });
    expect(httpsApiRes.headers()['strict-transport-security']).toBe(
      'max-age=31536000; includeSubDomains',
    );

    // Static externalized theme-init.js should be served with _headers security headers
    const themeScriptRes = await request.get('/theme-init.js');
    expect(themeScriptRes.status()).toBe(200);
    expect(themeScriptRes.headers()['x-content-type-options']).toBe('nosniff');
    expect(themeScriptRes.headers()['x-frame-options']).toBe('DENY');
    expect(themeScriptRes.headers()['referrer-policy']).toBe(
      'strict-origin-when-cross-origin',
    );
    expect(themeScriptRes.headers()['content-security-policy']).toContain(
      "script-src 'self'",
    );
  });

  test('preserves stricter sandbox CSP on GET /api/uploads/:id', async ({
    request,
  }) => {
    const email = `sec-upload-${Date.now()}@example.com`;
    const sendRes = await request.post('/api/auth/send-code', {
      data: { email },
    });
    expect(sendRes.status()).toBe(200);
    const { devCode } = (await sendRes.json()) as { devCode: string };

    const verifyRes = await request.post('/api/auth/verify-code', {
      data: { email, code: devCode, nickname: '安全头上传测试' },
    });
    expect(verifyRes.status()).toBe(200);

    const uploadRes = await request.post('/api/uploads', {
      data: {
        filename: 'pixel.png',
        mimeType: 'image/png',
        dataBase64: PNG_1X1_BASE64,
      },
    });
    expect(uploadRes.status()).toBe(201);
    const { url } = (await uploadRes.json()) as { url: string };

    const getRes = await request.get(url);
    expect(getRes.status()).toBe(200);
    expect(getRes.headers()['content-security-policy']).toBe(
      "default-src 'none'; sandbox",
    );
    expect(getRes.headers()['x-content-type-options']).toBe('nosniff');
    expect(getRes.headers()['x-frame-options']).toBe('DENY');
    expect(getRes.headers()['referrer-policy']).toBe(
      'strict-origin-when-cross-origin',
    );
  });

  test('renders /, /admin, and theme switching without CSP violations', async ({
    page,
  }) => {
    const cspViolations: string[] = [];
    const pageErrors: string[] = [];

    await page.addInitScript(() => {
      (window as unknown as { __cspViolations?: string[] }).__cspViolations =
        [];
      document.addEventListener('securitypolicyviolation', (event) => {
        (
          window as unknown as { __cspViolations: string[] }
        ).__cspViolations.push(
          `${event.violatedDirective}: ${event.blockedURI || 'inline'}`,
        );
      });
    });

    page.on('console', (msg) => {
      if (
        msg.type() === 'error' &&
        /content security policy|csp/i.test(msg.text())
      ) {
        cspViolations.push(msg.text());
      }
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/', { waitUntil: 'networkidle' });

    // Verify theme-init.js ran and theme switcher works under script-src 'self'
    await expect(page.getByTestId('theme-toggle')).toBeVisible();
    await page.getByTestId('theme-toggle-dark').click();
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);

    // Reload to verify /theme-init.js restores dark mode before hydration
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);

    const homeViolations = await page.evaluate(
      () =>
        (window as unknown as { __cspViolations?: string[] }).__cspViolations ??
        [],
    );
    expect(homeViolations, 'CSP violations on /').toEqual([]);

    // Navigate to /admin and verify zero CSP violations
    await page.goto('/admin', { waitUntil: 'networkidle' });
    const adminViolations = await page.evaluate(
      () =>
        (window as unknown as { __cspViolations?: string[] }).__cspViolations ??
        [],
    );
    expect(adminViolations, 'CSP violations on /admin').toEqual([]);

    expect(cspViolations, 'Console CSP errors').toEqual([]);
    expect(pageErrors, 'Uncaught page errors').toEqual([]);
  });
});
