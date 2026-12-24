import { expect, type Locator, type Page } from '@playwright/test';

/**
 * Ensures the inline PostComposer on the default feed is expanded and ready.
 * If the lightweight InlinePostComposerFacade is currently rendered, clicks
 * its trigger to mount the real PostComposer and waits for `#inline-post-content`.
 */
export async function openInlineComposer(page: Page): Promise<Locator> {
  const textarea = page.locator('#inline-post-content');
  const trigger = page.getByTestId('inline-post-composer-trigger');
  await expect(textarea.or(trigger)).toBeVisible({ timeout: 10000 });
  if (await trigger.isVisible()) {
    await trigger.click();
  }
  await expect(textarea).toBeVisible({ timeout: 10000 });
  return textarea;
}
