import { expect, test, type Page } from '@playwright/test';
import { timeAtBeat } from '../components/activity/runner/engine';
import { GOOD_RUN, playRun } from './runnerPlay';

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

/** Catches three breads, which is what it takes for the game to open. */
async function catchBreakfast(page: Page) {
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
  return dialog;
}

test('three breads caught on the landing open the runner', async ({ page }) => {
  const dialog = await catchBreakfast(page);
  const runner = dialog.locator('.activity-runner');
  await expect(runner).toBeFocused();
  await page.keyboard.press('Space');
  await expect(runner).toHaveAttribute('data-state', 'running');
  // Nobody is signed in here, so there is no leaderboard to show.
  await expect(runner.locator('.activity-runner-rank')).toHaveCount(0);
  // Escape pauses a run and picks it up again, however often, and never closes the game on it.
  for (const state of ['paused', 'resuming', 'paused', 'resuming']) {
    await page.keyboard.press('Escape');
    await expect(runner).toHaveAttribute('data-state', state);
    await expect(dialog).toBeVisible();
  }
  // The page scrolls again once it is closed.
  await dialog.getByRole('button', { name: 'Close game' }).click();
  await expect(dialog).toHaveCount(0);
  expect(await page.evaluate(() => document.body.style.overflow)).toBe('');
});

test('a run on the landing wins nothing and leaves what was won in the Activity alone', async ({ page }) => {
  test.slow();
  // Someone with a few things won already, running as one of them.
  const won = {
    'bread-activity-runner-record': JSON.stringify({ combo: 3, bosses: 1, flawless: 0, far: 90 }),
    'bread-activity-runner-bread': 'bagel',
    'bread-activity-runner-gifts': JSON.stringify(['beta']),
  };
  await page.addInitScript((kept) => {
    window.localStorage.setItem('bread-activity-runner-muted', '1');
    for (const [key, value] of Object.entries(kept)) window.localStorage.setItem(key, value);
  }, won);
  const dialog = await catchBreakfast(page);
  const runner = dialog.locator('.activity-runner');
  const line = runner.locator('.activity-runner-trial');
  await expect(runner).toBeFocused();
  await expect(runner.getByRole('button', { name: /Choose your bread/ })).toHaveCount(0);
  await expect(line).toBeHidden();
  const game = runner.locator('.activity-runner-board');
  // The dialog drops into place first.
  await dialog.evaluate((element) => Promise.all(element.getAnimations().map((animation) => animation.finished)));
  const before = await game.boundingBox();

  await page.clock.install();
  await playRun(page, GOOD_RUN);
  await page.clock.runFor((timeAtBeat(GOOD_RUN) + 12) * 1000);
  await expect(runner).toHaveAttribute('data-state', 'over');
  // Twenty in a row wins the buttered bread in the Activity.
  const result = await runner.locator('.activity-runner-result').textContent();
  expect(Number(/best combo (\d+)/.exec(result ?? '')?.[1])).toBeGreaterThanOrEqual(20);
  expect(result).not.toContain('New bread to run as');
  await expect(line).toBeVisible();
  await expect(line).toHaveText('New breads, BREAD and leaderboard spots are earned in the Bread Activity on Discord.');
  await expect(runner.getByRole('button', { name: /Choose your bread|Leaderboard/ })).toHaveCount(0);
  expect(await game.boundingBox()).toEqual(before);
  await page.screenshot({ path: test.info().outputPath('trial.png') });

  const stored = await page.evaluate(() => ({ ...window.localStorage }));
  expect(stored).toMatchObject(won);
  // The best score is still kept, the one thing that is.
  expect(Number(stored['bread-activity-runner-best'])).toBeGreaterThan(0);
});

test('the game in the Activity demo has nothing to win either', async ({ page }) => {
  await page.addInitScript(() => window.localStorage.setItem('bread-activity-runner-gifts', '["beta"]'));
  await page.goto('/activity/demo');
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await page.getByRole('button', { name: 'Play a round' }).click();
  const runner = page.locator('.activity-runner');
  await expect(runner).toBeFocused();
  await expect(runner.getByRole('button', { name: 'Mute game sound' })).toBeVisible();
  await expect(runner.getByRole('button', { name: /Choose your bread|Leaderboard/ })).toHaveCount(0);
  await page.keyboard.press('Space');
  await expect(runner).toHaveAttribute('data-state', 'over', { timeout: 30_000 });
  await expect(runner.locator('.activity-runner-trial')).toBeVisible();
  // The demo hands out no breads, and takes none away.
  expect(await page.evaluate(() => [window.localStorage.getItem('bread-activity-runner-gifts'), window.localStorage.getItem('bread-activity-runner-record')])).toEqual(['["beta"]', null]);
});

test('a click on the hero that misses the breads does nothing', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('heading', { level: 1 }).click();
  await expect(page.getByText('1/3')).toHaveCount(0);
});
