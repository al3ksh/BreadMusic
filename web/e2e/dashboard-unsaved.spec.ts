import { expect, test, type Page } from '@playwright/test';
import { guildId } from './mockApi';
import { mockSettings } from './setupServer';

const settings = `/dashboard/${guildId}`;
const bar = (page: Page) => page.getByTestId('unsaved-bar');
const turns = (page: Page) => page.getByRole('switch', { name: 'Take Turns' });
const openView = async (page: Page, name: string, isMobile: boolean) => {
  if (isMobile) await page.getByRole('button', { name: 'Open menu' }).click();
  await page.getByRole('button', { name, exact: true }).click();
};

test('the bar comes with a change and goes when it is undone, discarded or saved', async ({ page }) => {
  const server = await mockSettings(page);
  await page.goto(settings);
  await expect(turns(page)).toBeVisible();
  await expect(bar(page)).toHaveAttribute('data-open', 'false');

  await turns(page).click();
  await expect(bar(page)).toHaveAttribute('data-open', 'true');
  await expect(page.getByRole('status').filter({ hasText: 'Changes are waiting to be saved' })).toHaveCount(1);
  await turns(page).click();
  await expect(bar(page)).toHaveAttribute('data-open', 'false');

  await turns(page).click();
  await page.getByRole('button', { name: 'Discard' }).click();
  await expect(turns(page)).toHaveAttribute('aria-checked', 'false');
  await expect(bar(page)).toBeHidden();
  expect(server.saves).toEqual([]);

  await turns(page).click();
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(bar(page)).toBeHidden();
  await turns(page).click();
  await page.keyboard.press('Control+s');
  await expect(bar(page)).toBeHidden();
  expect(server.saves).toEqual([{ fairQueue: true }, { fairQueue: false }]);
});

test('a failed save keeps the bar and says why', async ({ page }) => {
  const server = await mockSettings(page);
  server.refuse = 'Bread cannot post in the town channel';
  await page.goto(settings);
  await turns(page).click();
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(bar(page).getByText('Not saved. Bread cannot post in the town channel')).toBeVisible();
  await expect(turns(page)).toHaveAttribute('aria-checked', 'true');
});

test('another view waits for an answer, and leaving anyway works', async ({ page, isMobile }) => {
  const server = await mockSettings(page);
  await page.goto(settings);
  await turns(page).click();
  await openView(page, 'History', isMobile);
  await expect(bar(page).getByText('Save or discard your changes before you go')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Server Settings' })).toBeVisible();

  await page.getByRole('button', { name: 'Leave without saving' }).click();
  await expect(page.getByRole('heading', { name: 'Listening History', level: 2 })).toBeVisible();
  await expect(bar(page)).toHaveCount(0);
  expect(server.saves).toEqual([]);
  // One press of Back is enough to return, with the settings as they were.
  await page.goBack();
  await expect(turns(page)).toHaveAttribute('aria-checked', 'false');
});

test('the browser Back button waits too', async ({ page }) => {
  await mockSettings(page);
  await page.goto(`${settings}?view=history`);
  await page.goto('/dashboard');
  await page.goto(settings);
  await turns(page).click();
  await page.evaluate(() => window.history.back());
  await expect(bar(page).getByText('Save or discard your changes before you go')).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`${guildId}$`));
  await page.evaluate(() => window.history.back());
  await expect(turns(page)).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('button', { name: 'Leave without saving' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test('closing the tab asks first, but only with something unsaved', async ({ page }) => {
  await mockSettings(page);
  await page.goto(settings);
  const asks = () => page.evaluate(() => !window.dispatchEvent(new Event('beforeunload', { cancelable: true })));
  await expect(turns(page)).toBeVisible();
  expect(await asks()).toBe(false);
  await turns(page).click();
  await expect(bar(page)).toHaveAttribute('data-open', 'true');
  expect(await asks()).toBe(true);
  await page.getByRole('button', { name: 'Discard' }).click();
  await expect(bar(page)).toBeHidden();
  expect(await asks()).toBe(false);
});

test('the last row stays clear of the bar', async ({ page }) => {
  await mockSettings(page);
  await page.goto(settings);
  await turns(page).click();
  await expect(bar(page)).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const reset = page.getByRole('button', { name: 'Reset to defaults' });
  await page.waitForTimeout(350);
  const [row, floating] = [await reset.boundingBox(), await bar(page).boundingBox()];
  expect(row!.y + row!.height).toBeLessThanOrEqual(floating!.y);
});

test('resetting to defaults is asked about in the page', async ({ page }) => {
  await mockSettings(page);
  let resets = 0;
  await page.route('**/api/guilds/*/config/reset', (route) => { resets += 1; return route.fulfill({ json: { success: true } }); });
  await page.goto(settings);
  await page.getByRole('button', { name: 'Reset to defaults' }).click();
  await page.getByRole('button', { name: 'Keep settings' }).click();
  expect(resets).toBe(0);
  await page.getByRole('button', { name: 'Reset to defaults' }).click();
  await page.getByRole('button', { name: 'Reset them' }).click();
  await expect.poll(() => resets).toBe(1);
});
