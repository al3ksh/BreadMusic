import { expect, test, type Page, type Route } from '@playwright/test';
import { guildId, json, mockApi, track } from './mockApi';

type Answer = { status?: number; delay?: number; body?: unknown };

/** Opens the Add music panel and records every search that reaches the server. */
async function openSearch(page: Page, answer: (query: string, attempt: number) => Answer = () => ({})) {
  const sent: string[] = [];
  await mockApi(page);
  await page.route('**/player/search', async (route: Route) => {
    const { query } = route.request().postDataJSON() as { query: string };
    sent.push(query);
    const { status = 200, delay = 0, body } = answer(query, sent.length);
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
    await json(route, body ?? { tracks: [{ ...track, title: `Result for ${query}`, uri: `https://youtu.be/${query}`, encoded: query }], playlist: null }, status).catch(() => {});
  });
  await page.addInitScript((id) => {
    window.__BREAD_TEST_ACTIVITY_SDK__ = {
      guildId: id,
      channelId: 'voice-1',
      ready: async () => undefined,
      commands: {
        authorize: async () => ({ code: 'test-code' }),
        authenticate: async () => ({ access_token: 'test-activity-token' }),
        openExternalLink: async () => ({ opened: true }),
      },
    };
  }, guildId);
  await page.setContent('<meta name="viewport" content="width=device-width, initial-scale=1"><iframe title="Bread Activity" src="http://127.0.0.1:3100/activity?frame_id=test&instance_id=test&platform=desktop" style="width:100%;height:100vh;border:0"></iframe>');
  const activity = page.frameLocator('iframe[title="Bread Activity"]');
  await expect(activity.getByText('Music Activity')).toBeVisible({ timeout: 30_000 });
  await activity.getByRole('button', { name: 'Add music' }).click();
  const panel = activity.getByRole('complementary', { name: 'search panel' });
  return { panel, box: panel.getByRole('textbox', { name: 'Search for a track' }), sent };
}

test('typing sends one search, and Enter does not send it twice', async ({ page }) => {
  const { panel, box, sent } = await openSearch(page);
  await box.pressSequentially('midnight', { delay: 40 });
  await box.press('Enter');
  await expect(panel.getByText('Result for midnight')).toBeVisible();
  await page.waitForTimeout(600);
  await box.press('Enter');
  await page.waitForTimeout(200);
  expect(sent).toEqual(['midnight']);
});

test('Enter works at once while an older search is still running', async ({ page }) => {
  const { panel, box, sent } = await openSearch(page, (query) => ({ delay: query === 'slow' ? 4000 : 0 }));
  await box.fill('slow');
  await expect.poll(() => sent).toEqual(['slow']);
  await box.fill('slow song');
  await box.press('Enter');
  await expect(panel.getByText('Result for slow song')).toBeVisible({ timeout: 2000 });
  expect(sent).toEqual(['slow', 'slow song']);
});

test('the last results stay until the next ones arrive', async ({ page }) => {
  const { panel, box } = await openSearch(page, (query) => ({ delay: query === 'second' ? 1200 : 0 }));
  await box.fill('first');
  await expect(panel.getByText('Result for first')).toBeVisible();
  await box.fill('second');
  await page.waitForTimeout(700);
  await expect(panel.getByText('Result for first')).toBeVisible();
  await expect(panel.getByText('No results found')).toHaveCount(0);
  await expect(panel.getByText('Result for second')).toBeVisible();
  await expect(panel.getByText('Result for first')).toHaveCount(0);

  await panel.getByRole('button', { name: 'Clear search' }).click();
  await expect(box).toHaveValue('');
  await expect(box).toBeFocused();
  await expect(panel.getByText(/^Result for/)).toHaveCount(0);
});

test('a failed search says why and can be tried again', async ({ page }) => {
  const { panel, box } = await openSearch(page, (_query, attempt) => (attempt === 1 ? { status: 502, body: { error: 'YouTube did not answer.' } } : {}));
  await box.fill('midnight');
  await expect(panel.getByText('YouTube did not answer.')).toBeVisible();
  await panel.getByRole('button', { name: 'Try again' }).click();
  await expect(panel.getByText('Result for midnight')).toBeVisible();
});

test('a pasted link is looked up without waiting', async ({ page }) => {
  const { box, sent } = await openSearch(page);
  const request = page.waitForRequest('**/player/search', { timeout: 300 });
  await box.fill('https://youtu.be/dQw4w9WgXcQ');
  await request;
  await page.waitForTimeout(600);
  expect(sent).toEqual(['https://youtu.be/dQw4w9WgXcQ']);
});
