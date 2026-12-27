import { type APIRequestContext, expect, test } from '@playwright/test';

const LAZY_PROFILE_CHUNKS = [
  'vendor-radix-',
  'dialog-',
  'AddToListDialog-',
  'ConfirmDialog-',
  'FeaturedTagsManager-',
  'MuteOptionsDialog-',
  'ProfileEndorsedAccountsDialog-',
  'ProfileFeaturedTagsDialog-',
  'ProfileFollowsDialog-',
  'ReportDialog-',
  'SafetyActionMenu-',
  'UserHoverCard-',
];

const DESKTOP_CHROME_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function makeEmail(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}-${Date.now()}-${rand}@example.com`;
}

function makeSuffix(): string {
  return Math.random().toString(36).slice(2, 6);
}

async function loginApiUser(
  request: APIRequestContext,
  email: string,
  nickname: string,
): Promise<{ id: string; email: string; nickname: string }> {
  const sendRes = await request.post('/api/auth/send-code', {
    data: { email },
  });
  expect(sendRes.status()).toBe(200);
  const sendJson = await sendRes.json();
  expect(sendJson.devCode).toMatch(/^\d{6}$/);

  const verifyRes = await request.post('/api/auth/verify-code', {
    data: { email, code: sendJson.devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
  const verifyJson = await verifyRes.json();
  expect(verifyJson.ok).toBe(true);
  return verifyJson.user;
}

test.describe
  .serial('ProfileView 并行拉取、局部状态隔离与低频弹窗按需拆包', () => {
    test('冷启动并发发起 getUserProfile 与 getUserActivity（1-RTT），首屏不下载低频 chunk，交互按需加载且输入不触发多余列表重渲染', async ({
      browser,
      baseURL,
    }) => {
      const origin = baseURL || 'http://127.0.0.1:8787';
      const suffix = makeSuffix();

      const ctxOwner = await browser.newContext({
        baseURL: origin,
        userAgent: DESKTOP_CHROME_UA,
        viewport: { width: 1280, height: 860 },
      });
      const ctxViewer = await browser.newContext({
        baseURL: origin,
        userAgent: DESKTOP_CHROME_UA,
        viewport: { width: 1280, height: 860 },
      });

      try {
        const owner = await loginApiUser(
          ctxOwner.request,
          makeEmail('pv-perf-owner'),
          `主页作者_${suffix}`,
        );
        await loginApiUser(
          ctxViewer.request,
          makeEmail('pv-perf-viewer'),
          `主页访客_${suffix}`,
        );

        const postText = `个人主页并行拉取测试动态_${suffix}`;
        const createPostRes = await ctxOwner.request.post('/api/posts', {
          data: { content: postText },
        });
        expect(createPostRes.status()).toBe(201);

        const page = await ctxViewer.newPage();

        // Track loaded JS chunks
        const loadedAssets = new Set<string>();
        page.on('response', (res) => {
          const match = res.url().match(/\/assets\/([^/?#]+\.js)$/);
          if (match) {
            loadedAssets.add(match[1]);
          }
        });

        // Delay profile response intentionally to prove /activity starts in parallel BEFORE /profile finishes
        let profileResolved = false;
        let activityStartedWhileProfilePending = false;
        let releaseProfile!: () => void;
        const profileHold = new Promise<void>((resolve) => {
          releaseProfile = resolve;
        });

        await page.route(
          new RegExp(`/api/users/${owner.id}$`),
          async (route) => {
            const response = await route.fetch();
            await profileHold;
            profileResolved = true;
            await route.fulfill({ response });
          },
        );

        await page.route(
          new RegExp(`/api/users/${owner.id}/activity\\?`),
          async (route) => {
            if (!profileResolved) {
              activityStartedWhileProfilePending = true;
              releaseProfile();
            }
            await route.continue();
          },
        );

        // Safety timeout so test never hangs if parallel fetch regresses
        const safetyTimer = setTimeout(() => releaseProfile(), 4000);
        try {
          await page.goto(`/users/${owner.id}`);
          await expect(page.getByText(postText)).toBeVisible({
            timeout: 15000,
          });
        } finally {
          clearTimeout(safetyTimer);
          releaseProfile();
        }

        // 1) Confirm 1-RTT parallel fetch
        expect(
          activityStartedWhileProfilePending,
          'getUserActivity 必须在 getUserProfile 返回之前并发发出',
        ).toBe(true);

        // 2) Confirm ProfileView loaded without downloading UserHoverCard or 6 lazy dialog/menu chunks
        const initialAssets = Array.from(loadedAssets);
        expect(
          initialAssets.some((file) => file.startsWith('ProfileView-')),
        ).toBe(true);
        for (const prefix of LAZY_PROFILE_CHUNKS) {
          expect(
            initialAssets.some((file) => file.startsWith(prefix)),
            `个人主页首屏不应静态下载 ${prefix}*.js`,
          ).toBe(false);
        }

        // 3) Confirm only the active tab content is mounted (not all tabs) and WAI-ARIA keyboard navigation works
        await expect(page.locator('[role="tabpanel"]')).toHaveCount(1);
        const postsTab = page.getByTestId('profile-tab-posts');
        const mediaTab = page.getByTestId('profile-tab-media');
        const listsTab = page.getByTestId('profile-tab-lists');
        await postsTab.focus();
        await page.keyboard.press('ArrowRight');
        await expect(mediaTab).toBeFocused();
        await expect(mediaTab).toHaveAttribute('aria-selected', 'true');
        await page.keyboard.press('End');
        await expect(listsTab).toBeFocused();
        await expect(listsTab).toHaveAttribute('aria-selected', 'true');
        await page.keyboard.press('Home');
        await expect(postsTab).toBeFocused();
        await expect(postsTab).toHaveAttribute('aria-selected', 'true');
        await expect(page.getByText(postText)).toBeVisible({ timeout: 10000 });

        // 4) Confirm typing in private note input & profile search input does not mutate post cards DOM
        const addNoteBtn = page.getByTestId('profile-private-note-add-btn');
        await expect(addNoteBtn).toBeVisible();
        await addNoteBtn.click();

        const noteInput = page.getByTestId('profile-private-note-input');
        await expect(noteInput).toBeVisible();

        // Install MutationObserver on the post list container to ensure no list mutations occur while typing private note
        await page.evaluate(() => {
          const panel = document.querySelector('[role="tabpanel"]');
          (window as unknown as { __listMutations: number }).__listMutations =
            0;
          if (panel) {
            const observer = new MutationObserver((records) => {
              (
                window as unknown as { __listMutations: number }
              ).__listMutations += records.length;
            });
            observer.observe(panel, {
              childList: true,
              subtree: true,
              attributes: true,
              characterData: true,
            });
            (
              window as unknown as { __listObserver?: MutationObserver }
            ).__listObserver = observer;
          }
        });

        await noteInput.type('测试局部状态私密备注输入', { delay: 15 });
        await expect(
          page.getByTestId('profile-private-note-counter'),
        ).toContainText('12/500');

        const mutationsAfterNote = await page.evaluate(() => {
          const obs = (
            window as unknown as { __listObserver?: MutationObserver }
          ).__listObserver;
          obs?.disconnect();
          return (window as unknown as { __listMutations: number })
            .__listMutations;
        });
        expect(mutationsAfterNote).toBe(0);

        // Save private note and verify persistence
        await page.getByTestId('profile-private-note-save-btn').click();
        await expect(
          page.getByTestId('profile-private-note-text'),
        ).toContainText('测试局部状态私密备注输入');

        // Type in in-page search input and confirm debounce triggers search
        const searchInput = page.getByTestId('profile-search-input');
        await searchInput.fill(suffix);
        await expect(
          page.getByTestId('profile-search-active-summary'),
        ).toBeVisible({ timeout: 5000 });
        await expect(page.getByText(postText)).toBeVisible();
        await page.getByTestId('profile-search-reset-btn').click();
        await expect(searchInput).toHaveValue('');

        await page.screenshot({
          path: '/tmp/profile-view-perf-loaded.png',
          fullPage: false,
        });

        // 5) Clicking SafetyActionMenu loads SafetyActionMenu chunk on demand & opens menu on single click
        const safetyTrigger = page.getByTestId('profile-safety-menu');
        await expect(safetyTrigger).toBeVisible();
        await safetyTrigger.click();
        await expect(page.getByRole('menu')).toBeVisible({ timeout: 5000 });
        expect(
          Array.from(loadedAssets).some((file) =>
            file.startsWith('SafetyActionMenu-'),
          ),
        ).toBe(true);

        await page.screenshot({
          path: '/tmp/profile-view-safety-menu-lazy.png',
          fullPage: false,
        });

        // 6) Clicking AddToList item inside SafetyActionMenu loads AddToListDialog on demand
        await page.getByTestId('profile-add-to-list-btn').click();
        await expect(page.getByRole('dialog')).toBeVisible({ timeout: 5000 });
        expect(
          Array.from(loadedAssets).some((file) =>
            file.startsWith('AddToListDialog-'),
          ),
        ).toBe(true);
        await page.keyboard.press('Escape');

        // 7) Visit a non-existent user -> error state shown, no activity tabpanel leaked
        await page.goto('/users/non-existent-user-for-perf-check');
        await expect(page.getByText('用户不存在')).toBeVisible({
          timeout: 10000,
        });
        await expect(page.locator('[role="tablist"]')).toHaveCount(0);
      } finally {
        await ctxOwner.close();
        await ctxViewer.close();
      }
    });
  });
