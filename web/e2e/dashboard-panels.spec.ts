import { expect, test, type Page } from '@playwright/test';
import { guildId, json, mockApi, status, track } from './mockApi';

const flat = { preset: null, eq: [0, 0, 0, 0, 0, 0], speed: 1, pitch: 1 };
const entry = (key: string, title: string) => ({ key, title, author: 'Bread Band', duration: 200_000, artwork: null });

async function mockPanels(page: Page, playerStatus: Record<string, unknown> = {}, options: { canControlPlayer?: boolean } = {}) {
  const sent: { path: string; body: Record<string, unknown> }[] = [];
  const current = { ...status, sound: flat, likeable: true, liked: false, likeKind: 'track', ...playerStatus };
  await mockApi(page, options);
  await page.route('**/api/guilds/*/status', (route) => json(route, current));
  await page.route('**/api/guilds/*/player/events?*', (route) => route.fulfill({
    status: 200,
    contentType: 'text/event-stream',
    body: `retry: 60000\nevent: snapshot\ndata: ${JSON.stringify({ status: current })}\n\n`,
  }));
  await page.route(/\/library(\/.*)?$/, (route) => {
    const path = new URL(route.request().url()).pathname;
    if (route.request().method() === 'POST') return route.fallback();
    if (path.endsWith('/dislikes')) return json(route, { artists: [], tracks: [] });
    if (path.endsWith('/playlists/pl-1')) return json(route, { id: 'pl-1', name: 'Road trip', tracks: [entry('id:r1', 'Highway')] });
    return json(route, {
      liked: [entry('id:fav', 'Favourite')],
      playlists: [{ id: 'pl-1', name: 'Road trip', trackCount: 1, duration: 200_000, artwork: null }],
      sounds: [],
      limits: { liked: 500, playlists: 50, tracks: 500, name: 60 },
    });
  });
  await page.route('**/api/guilds/*/player/*', (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    const path = new URL(route.request().url()).pathname;
    const body = (route.request().postDataJSON() ?? {}) as Record<string, unknown>;
    sent.push({ path: path.split('/player/')[1], body });
    if (path.endsWith('/sound')) return json(route, { success: true, sound: body.sound });
    if (path.endsWith('/player/library')) return json(route, { success: true, title: 'Road trip', count: 1 });
    if (path.endsWith('/library_like')) {
      current.liked = true;
      return json(route, { success: true, liked: true });
    }
    return json(route, { success: true });
  });
  return sent;
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => window.localStorage.setItem('bread_cookie_notice_v1', 'accepted'));
});

test('the sound can be shaped from the dashboard', async ({ page }) => {
  const sent = await mockPanels(page);
  await page.goto(`/dashboard/${guildId}?view=sound`);
  await page.getByRole('button', { name: 'Nightcore' }).click();
  await expect(page.getByRole('button', { name: 'Nightcore' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('slider', { name: /^Bass / }).fill('3');
  await expect.poll(() => sent.at(-1)).toEqual({ path: 'sound', body: { sound: { ...flat, preset: 'nightcore', eq: [0, 3, 0, 0, 0, 0] } } });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('listeners see the sound but cannot change it', async ({ page }) => {
  await mockPanels(page, {}, { canControlPlayer: false });
  await page.goto(`/dashboard/${guildId}?view=sound`);
  await expect(page.getByText('Only DJs can change the sound.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Nightcore' })).toBeDisabled();
});

test('the sound view explains itself when nothing plays', async ({ page }) => {
  await mockPanels(page, { connected: false, currentTrack: null });
  await page.goto(`/dashboard/${guildId}?view=sound`);
  await expect(page.getByText('Bread is not in a voice channel')).toBeVisible();
});

test('playlists and single tracks play from the dashboard library', async ({ page }) => {
  const sent = await mockPanels(page);
  await page.goto(`/dashboard/${guildId}?view=library`);
  await page.getByRole('button', { name: 'Shuffle Road trip' }).click();
  await expect(page.getByText('Shuffled in 1 tracks from Road trip')).toBeVisible();
  await page.getByRole('button', { name: 'Open Road trip' }).click();
  await page.locator('.activity-playlist-row', { hasText: 'Highway' }).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Play next' }).click();
  await expect(page.getByText('Up next: Highway')).toBeVisible();
  expect(sent).toEqual([
    { path: 'library', body: { playlistId: 'pl-1', shuffle: true } },
    { path: 'library_track', body: { playlistId: 'pl-1', key: 'id:r1', mode: 'next' } },
  ]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('the heart in the player saves the song to the library', async ({ page }) => {
  const sent = await mockPanels(page, { currentTrack: track });
  await page.goto(`/dashboard/${guildId}?view=player`);
  await page.getByRole('button', { name: 'Save to your library' }).click();
  await expect(page.getByText('Saved to your library.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Remove from your library' })).toHaveAttribute('aria-pressed', 'true');
  expect(sent[0].path).toBe('library_like');
});

test('the bot owner finds a player from any server and changes their balance', async ({ page }) => {
  await mockPanels(page);
  const player = { userId: '100000000000000004', username: 'grace', displayName: 'Grace', avatar: null, balance: 900, saved: 300, today: 250, servers: ['Elsewhere'] };
  const adjusted: unknown[] = [];
  await page.route('**/economy/leaderboard?*', (route) => json(route, { canAdjust: true, entries: [] }));
  await page.route('**/economy/players?*', (route) => {
    const search = new URL(route.request().url()).searchParams.get('search') ?? '';
    const players = 'grace'.includes(search) ? [player] : [];
    return json(route, { players, total: players.length });
  });
  const waits: unknown[] = [];
  await page.route('**/economy/cooldowns', (route) => {
    waits.push(route.request().postDataJSON());
    return json(route, { success: true, players: 1 });
  });
  await page.route('**/economy/adjust', (route) => {
    adjusted.push(route.request().postDataJSON());
    player.balance = 400;
    return json(route, { success: true, balance: 400 });
  });
  await page.goto(`/dashboard/${guildId}?view=economy`);
  await page.getByRole('searchbox', { name: 'Search players' }).fill('nobody');
  await expect(page.getByText('Nobody found')).toBeVisible();
  await page.getByRole('searchbox', { name: 'Search players' }).fill('gra');
  await page.getByRole('button', { name: /Grace.*Elsewhere.*900.*\+250 today/ }).click();
  await expect(page.getByText('600 in hand, 300 in the bank.')).toBeVisible();
  await page.getByRole('combobox', { name: 'Change' }).click();
  await page.getByRole('option', { name: 'Remove' }).click();
  await page.getByRole('spinbutton', { name: 'Amount' }).fill('500');
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page.getByText('Grace now has 400 BREAD.')).toBeVisible();
  await expect(page.getByRole('button', { name: /Grace.*400/ })).toBeVisible();
  expect(adjusted).toEqual([{ userId: player.userId, mode: 'remove', amount: 500 }]);
  await page.getByRole('button', { name: 'Reset waits' }).click();
  await expect(page.getByText(/^Grace can use .*\/heist again now\.$/)).toBeVisible();
  await page.getByRole('button', { name: "Reset everyone's waits" }).click();
  await expect(page.getByText(/^Everybody can use /)).toBeVisible();
  expect(waits).toEqual([{ userId: player.userId }, { everyone: true }]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT, fullPage: true });
});

test('other admins see the leaderboard and nothing about players elsewhere', async ({ page }) => {
  await mockPanels(page);
  let asked = 0;
  await page.route('**/economy/leaderboard?*', (route) => json(route, {
    canAdjust: false,
    entries: [{ rank: 1, userId: '1', username: 'ada', displayName: 'Ada', avatar: null, balance: 1200 }],
  }));
  await page.route('**/economy/players?*', (route) => {
    asked += 1;
    return json(route, { players: [], total: 0 });
  });
  await page.goto(`/dashboard/${guildId}?view=economy`);
  await expect(page.getByText('Ada', { exact: true })).toBeVisible();
  await expect(page.getByText('Players on every server')).toHaveCount(0);
  expect(asked).toBe(0);
});
