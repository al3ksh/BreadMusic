import { expect, test, type Page } from '@playwright/test';
import { guildId, json, mockApi, status, track } from './mockApi';

const station = { ...track, title: 'Radio Paradise', author: 'Live radio', duration: 0, position: 65_000, seekable: false, isStream: true, nowPlaying: 'Air - La Femme d\'Argent' };

async function serveStatus(page: Page, playerStatus: Record<string, unknown>, tracks: unknown[] = []) {
  const queue = { current: playerStatus.currentTrack, tracks, total: tracks.length, page: 0, totalPages: tracks.length ? 1 : 0, revision: 'r1' };
  await page.route('**/api/guilds/*/status', (route) => json(route, playerStatus));
  await page.route('**/api/guilds/*/queue?*', (route) => json(route, queue));
  await page.route('**/api/guilds/*/player/events?*', (route) => route.fulfill({
    status: 200,
    contentType: 'text/event-stream',
    body: `retry: 60000\nevent: snapshot\ndata: ${JSON.stringify({ status: playerStatus, queue })}\n\n`,
  }));
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => window.localStorage.setItem('bread_cookie_notice_v1', 'accepted'));
});

test('radio reads Live and shows the song on air', async ({ page }) => {
  await mockApi(page);
  await serveStatus(page, { ...status, currentTrack: station }, [{ ...station, title: 'Second station' }]);
  await page.goto(`/dashboard/${guildId}?view=player`);

  await expect(page.getByText('♪ Air - La Femme d\'Argent')).toBeVisible();
  await expect(page.getByRole('slider', { name: 'Seek' })).toHaveCount(0);
  await expect(page.getByRole('listitem').filter({ hasText: 'Second station' })).toContainText('Live');
});

test('someone without DJ rights cannot press pause', async ({ page }) => {
  await mockApi(page, { canControlPlayer: false });
  await page.goto(`/dashboard/${guildId}?view=player`);

  await expect(page.getByRole('button', { name: 'Pause' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Skip' })).toBeEnabled();
});

test('the same search can be sent again after it failed', async ({ page }) => {
  await mockApi(page);
  let attempts = 0;
  await page.route('**/player/search', (route) => {
    attempts += 1;
    return attempts === 1
      ? json(route, { error: 'busy' }, 503)
      : json(route, { tracks: [{ ...track, title: 'Found it', encoded: 'x' }] });
  });
  await page.goto(`/dashboard/${guildId}?view=player`);

  const box = page.getByRole('textbox', { name: 'Paste a link or search for a track' });
  await box.fill('midnight city');
  await box.press('Enter');
  await expect(page.getByText('Search failed')).toBeVisible();
  await expect(page.getByText('No results found.')).toHaveCount(0);
  await box.press('Enter');
  await expect(page.getByText('Found it')).toBeVisible();
});

test('nightcore moves the clock faster than real time', async ({ page }) => {
  await mockApi(page);
  await serveStatus(page, { ...status, speed: 2, currentTrack: { ...track, position: 10_000 } });
  await page.goto(`/dashboard/${guildId}?view=player`);

  const seek = page.getByRole('slider', { name: 'Seek' });
  await expect(seek).toBeVisible();
  const [from, startedAt] = [Number(await seek.inputValue()), Date.now()];
  await page.waitForTimeout(2000);
  const rate = (Number(await seek.inputValue()) - from) / (Date.now() - startedAt);
  expect(rate).toBeGreaterThan(1.6);
  expect(rate).toBeLessThan(2.4);
});

test('a default message channel is not reported as a problem', async ({ page }) => {
  await mockApi(page);
  await page.goto(`/dashboard/${guildId}?view=status`);

  await expect(page.getByText('Player messages go wherever /play was used')).toBeVisible();
  await expect(page.getByText('Healthy')).toBeVisible();
  await expect(page.getByText('Issue', { exact: true })).toHaveCount(0);
});

test('the cover leads on an upright phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/activity/demo');
  const cover = page.locator('.activity-player-stage .activity-track-art');
  await expect(cover).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('.activity-intro')).toHaveCount(0, { timeout: 20_000 });

  // They slide in after the intro, each at its own pace.
  await expect(async () => {
    const [art, controls, nav] = await Promise.all([
      cover.boundingBox(),
      page.locator('.activity-dock').boundingBox(),
      page.locator('.activity-panel-nav').boundingBox(),
    ]);
    expect(art!.width).toBeGreaterThan(280);
    expect(controls!.y).toBeGreaterThan(art!.y + art!.height);
    expect(controls!.y + controls!.height).toBeLessThanOrEqual(nav!.y + 1);
  }).toPass({ timeout: 5000 });
});
