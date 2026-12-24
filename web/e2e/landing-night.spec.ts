import { expect, test } from '@playwright/test';

const canvasOf = (page: import('@playwright/test').Page) => page.locator('main > canvas').first();
const look = (page: import('@playwright/test').Page) => canvasOf(page).evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL('image/jpeg', 0.3));
const into = (page: import('@playwright/test').Page, scene: string, share = 0) => page.evaluate(([id, at]) => {
  const section = document.querySelector<HTMLElement>(`[data-scene="${id}"]`)!;
  window.scrollTo({ top: section.getBoundingClientRect().top + scrollY + Number(at) * (section.offsetHeight - innerHeight), behavior: 'instant' });
}, [scene, share] as const);

test('the night runs out of pixels on the way down and gets them back on the way up', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Bread' })).toBeVisible();
  const readout = page.locator('[data-resolution]');
  await into(page, 'sweep', 0.95);
  await expect(page.locator('main')).toHaveAttribute('data-run', 'on');
  expect(parseInt(await readout.innerText(), 10)).toBeLessThan(300);

  await page.getByRole('button', { name: 'Play a round' }).click();
  await expect(page.getByRole('dialog', { name: 'One round.' })).toBeVisible();
  await page.getByRole('button', { name: 'Close game' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await into(page, 'sweep', 0);
  await expect(page.locator('main')).toHaveAttribute('data-run', 'off');
  await into(page, 'dawn');
  await expect(page.getByRole('heading', { name: 'Bring Bread home.' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test('motion can be paused for good and resumed', async ({ page }) => {
  await page.goto('/');
  await page.waitForTimeout(1200);
  const first = await look(page);
  await expect.poll(() => look(page)).not.toBe(first);
  await page.getByRole('button', { name: 'Pause motion' }).first().click();
  // On a phone the cookie notice covers the button, so the click glides the page first and the sky follows it.
  let before = -1;
  await expect.poll(async () => { const [was, now] = [before, await page.evaluate(() => scrollY)]; before = now; return was === now; }, { intervals: [200] }).toBe(true);
  const held = await look(page);
  await page.waitForTimeout(500);
  expect(await look(page)).toBe(held);

  await page.reload();
  const resume = page.getByRole('button', { name: 'Resume motion' }).first();
  await expect(resume).toHaveAttribute('aria-pressed', 'true');
  // Still a page that can be read to the end, with every word of the verse lit.
  await into(page, 'lyrics');
  await expect(page.locator('[data-word=""]')).toHaveCount(0);
  await into(page, 'hero');
  await resume.click();
  const again = await look(page);
  await expect.poll(() => look(page)).not.toBe(again);
});
