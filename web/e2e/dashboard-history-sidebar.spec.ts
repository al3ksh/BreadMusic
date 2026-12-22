import { expect, test, type Page } from '@playwright/test';
import { guildId, json, mockApi, track } from './mockApi';

const shots = 'test-results/history';

// The cookie notice sits over the sidebar footer and would hide it in the screenshots.
async function shoot(page: Page, name: string) {
  const dismiss = page.getByRole('button', { name: 'Got it' });
  if (await dismiss.isVisible()) await dismiss.click();
  await expect(dismiss).toBeHidden();
  await page.screenshot({ path: `${shots}/${name}.png` });
}

async function openHistory(page: Page) {
  await mockApi(page);
  await page.route('**/api/guilds/*/history*', (route) => json(route, {
    items: [
      'Midnight City (Official Video) with a rather long title',
      'Everything In Its Right Place',
      'Short one',
    ].map((title, index) => ({
      id: `h${index}`,
      track: { ...track, title },
      requester: { id: 'user-1', displayName: 'Tester' },
      autoplay: index === 1,
      playedAt: Date.UTC(2026, 11, 22, 14, index),
    })),
    total: 60,
    page: 0,
    totalPages: 2,
  }));
  await page.goto(`/dashboard/${guildId}?view=history`);
  await expect(page.getByText('Short one')).toBeVisible();
}

for (const width of [320, 390]) {
  test(`history rows stay readable at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await openHistory(page);
    const title = page.getByText('Midnight City', { exact: false });
    const row = title.locator('xpath=ancestor::div[contains(@class, "items-center")][2]');
    if (width === 390) expect((await title.boundingBox())!.width).toBeGreaterThanOrEqual(150);
    expect(await row.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    for (const name of [/^Add Short one to queue$/, /^Play Short one now$/, /^Next history page$/]) {
      const box = (await page.getByRole('button', { name }).boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(40);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
    }
    await shoot(page, `history-${width}`);
  });
}

test('history keeps the desktop layout at 1280px', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await openHistory(page);
  await shoot(page, `history-1280`);
});

for (const size of [{ width: 1280, height: 720 }, { width: 1440, height: 900 }]) {
  test(`every sidebar entry fits at ${size.width}x${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    await openHistory(page);
    const sidebar = page.locator('#dashboard-sidebar');
    for (const name of ['Home', 'Servers', 'Sound', 'Library', 'Economy', 'Control']) {
      await expect(sidebar.getByRole('button', { name, exact: false }).first()).toBeInViewport({ ratio: 1 });
    }
    const nav = sidebar.locator('nav');
    expect(await nav.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(0);
    await expect(sidebar.getByRole('link', { name: 'Source' })).toBeInViewport({ ratio: 1 });
    await shoot(page, `sidebar-${size.width}x${size.height}`);
  });
}

test('the active last entry is scrolled into view on a very short screen', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 480 });
  await mockApi(page);
  await page.goto(`/dashboard/${guildId}?view=control`);
  const active = page.locator('#dashboard-sidebar [aria-current="page"]');
  await expect(active).toHaveText('Control');
  await expect(active).toBeInViewport({ ratio: 1 });
  await shoot(page, `sidebar-1280x480`);
});

test('the mobile drawer opens on the active entry', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 480 });
  await mockApi(page);
  await page.goto(`/dashboard/${guildId}?view=control`);
  await page.getByRole('button', { name: 'Open menu' }).click();
  const active = page.locator('#dashboard-sidebar [aria-current="page"]');
  await expect(active).toBeInViewport({ ratio: 1 });
  await page.getByRole('button', { name: 'Close menu' }).click();
  await expect(active).not.toBeInViewport();
});
