import { expect, test, type Page } from '@playwright/test';

// The cookie notice sits over the lowest bread; these tests are not about it.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => window.localStorage.setItem('bread_cookie_notice_v1', 'accepted'));
});

/** The middle of a bread on screen with nothing clickable over it, once there is one. */
async function breadOnScreen(page: Page) {
  const spot = await page.waitForFunction(() => {
    for (const bread of document.querySelectorAll<HTMLElement>('[data-bread]')) {
      const box = bread.getBoundingClientRect();
      const x = box.left + box.width / 2;
      const y = box.top + box.height / 2;
      const over = document.elementFromPoint(x, y);
      if (box.width && bread.dataset.caught === undefined && over?.closest('[class*="introScene"]') && !over.closest('a, button, input')) return { x, y };
    }
    return null;
  });
  return (await spot.jsonValue())!;
}

test('three breads caught on the landing open the runner', async ({ page }) => {
  await page.goto('/');
  // Every bread fully faded in, whatever the clock says.
  await page.addStyleTag({ content: '[data-bread] > :first-child { animation: none !important; opacity: .08 !important; } nextjs-portal { display: none; }' });
  // The sky runs once the page is interactive.
  await expect(page.locator('[data-running="true"]:has([data-bread])')).toBeAttached();
  const dialog = page.getByRole('dialog', { name: 'You caught breakfast.' });
  for (const count of ['1/3', '2/3', '3/3']) {
    await expect(dialog).toHaveCount(0);
    const { x, y } = await breadOnScreen(page);
    // Started before the click: the count is gone within a second.
    const shown = page.getByText(count, { exact: true }).waitFor({ state: 'attached' });
    await page.mouse.click(x, y);
    await shown;
  }

  await expect(dialog).toBeVisible();
  const runner = dialog.locator('.activity-runner');
  await expect(runner).toBeFocused();
  await page.keyboard.press('Space');
  await expect(runner).toHaveAttribute('data-state', 'running');
  // Escape pauses a run first and only then leaves, and the page scrolls again.
  await page.keyboard.press('Escape');
  await expect(runner).toHaveAttribute('data-state', 'paused');
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  expect(await page.evaluate(() => document.body.style.overflow)).toBe('');
});

test('a click on the hero that misses the breads does nothing', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('heading', { level: 1 }).click();
  await expect(page.getByText('1/3')).toHaveCount(0);
});
