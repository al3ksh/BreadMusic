import { expect, test, type Locator, type Page, type Route } from '@playwright/test';

const current = {
  title: 'Digital Love',
  author: 'Daft Punk',
  uri: 'https://www.youtube.com/watch?v=current',
  duration: 301_000,
  position: 42_000,
  requester: 'tester',
  seekable: true,
  isStream: false,
};

const track = (title: string, id: string) => ({
  title,
  author: 'Bread Band',
  uri: `https://www.youtube.com/watch?v=${id}`,
  duration: 200_000,
  requester: 'tester',
  seekable: true,
  isStream: false,
});

function json(route: Route, body: unknown, statusCode = 200) {
  return route.fulfill({ status: statusCode, contentType: 'application/json', body: JSON.stringify(body) });
}

async function mockQueueApi(page: Page) {
  const state = {
    tracks: [track('First song', 'a'), track('Second song', 'b'), track('Third song', 'c')],
    removed: [] as number[],
  };
  const status = () => ({
    connected: true,
    playing: true,
    paused: false,
    voiceChannelId: 'voice-1',
    voiceChannelName: 'General',
    currentTrack: current,
    queueLength: state.tracks.length,
    repeatMode: 'off',
    volume: 80,
    filters: null,
    autoplay: false,
    voteSkip: null,
    sessionHistory: [],
  });
  const access = {
    accessLevel: 'dj', dashboardAccess: 'members', canAccess: true, canView: true, canControlPlayer: true,
    canQueue: true, canUpload: false, canManageConfig: false, canManageEconomy: false, canUseRemoteControl: false, maxVolume: 100,
  };

  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (request.method() === 'POST' && path.endsWith('/player/remove')) {
      const { start } = request.postDataJSON() as { start: number };
      state.removed.push(start);
      state.tracks.splice(start, 1);
      return json(route, { success: true });
    }
    if (path.endsWith('/lyrics')) {
      return json(route, {
        id: 1, title: current.title, artist: current.author, album: null, duration: 301, instrumental: false, provider: 'test',
        plainLyrics: ['Too late', 'Digital love'].join('\n'),
        syncedLyrics: ['[00:30.00] Too late', '[00:40.00] Digital love', '[00:50.00] Why do I feel so'].join('\n'),
      });
    }
    if (path === '/api/me') return json(route, { id: 'user-1', username: 'tester', discriminator: '0001', avatar: '', global_name: 'Tester' });
    if (path === '/api/activity/config') return json(route, { enabled: true, clientId: 'test-client-id' });
    if (path === '/api/activity/token') return json(route, { access_token: 'test-activity-token' });
    if (path.endsWith('/access')) return json(route, access);
    if (path.endsWith('/status')) return json(route, status());
    if (path.endsWith('/queue')) {
      return json(route, { current, tracks: state.tracks, total: state.tracks.length, page: 0, totalPages: 1, revision: `rev-${state.removed.length}` });
    }
    return json(route, {});
  });
  await page.route('**/api/guilds/*/player/events?*', () => {});
  return state;
}

async function openActivity(page: Page) {
  await page.addInitScript(() => {
    window.__BREAD_TEST_ACTIVITY_SDK__ = {
      guildId: '123456789012345678',
      channelId: 'voice-1',
      ready: async () => undefined,
      commands: {
        authorize: async () => ({ code: 'test-code' }),
        authenticate: async () => ({ access_token: 'test-activity-token' }),
        openExternalLink: async () => ({ opened: true }),
        setActivity: async (options) => options.activity,
      },
    };
  });
  await page.setContent('<meta name="viewport" content="width=device-width, initial-scale=1"><style>body { margin: 0 } iframe { display: block }</style><iframe title="Bread Activity" src="http://127.0.0.1:3100/activity?frame_id=test&instance_id=test&platform=desktop" style="width:100%;height:100vh;border:0"></iframe>');
  const activity = page.frameLocator('iframe[title="Bread Activity"]');
  await expect(activity.getByText('Music Activity')).toBeVisible({ timeout: 30_000 });
  return activity;
}

test('removing a queue card collapses it and keeps the others', async ({ page }) => {
  const state = await mockQueueApi(page);
  const activity = await openActivity(page);

  await activity.getByRole('button', { name: /^Queue/ }).first().click();
  const panel = activity.getByRole('complementary', { name: 'queue panel' });
  await expect(panel.getByText('Second song')).toBeVisible();

  await panel.getByRole('button', { name: 'Remove Second song' }).click();
  await expect.poll(() => state.removed).toEqual([1]);
  await expect(panel.getByText('Second song')).toHaveCount(0);
  await expect(panel.getByText('First song')).toBeVisible();
  await expect(panel.getByText('Third song')).toBeVisible();
});

test('reduced motion turns the card and panel animations off', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mockQueueApi(page);
  const activity = await openActivity(page);

  await activity.getByRole('button', { name: /^Queue/ }).first().click();
  const panel = activity.getByRole('complementary', { name: 'queue panel' });
  const card = panel.locator('.activity-card').first();
  await expect(card).toBeVisible();
  expect(await card.evaluate((element) => getComputedStyle(element).animationName)).toBe('none');
  expect(await panel.evaluate((element) => getComputedStyle(element).animationName)).toBe('none');
});

test('karaoke morphs in and out of the player', async ({ page }) => {
  await mockQueueApi(page);
  const activity = await openActivity(page);

  await activity.getByRole('button', { name: /^Lyrics/ }).first().click();
  await activity.getByRole('button', { name: 'Karaoke', exact: true }).click();
  const stage = activity.locator('.activity-karaoke-stage');
  await expect(stage).toBeVisible();
  await expect(stage.locator('.is-current')).toHaveText('Digital love');
  const root = activity.locator('html');
  await expect(root).not.toHaveClass(/activity-vt-karaoke/);
  // Ending the morph must not replay the entrance animations (a visible flash).
  expect(await runningAnimations(stage)).toEqual([]);

  // Shrunk to a corner of the screen it keeps the lines and the time, and loses the buttons.
  const full = page.viewportSize()!;
  await page.setViewportSize({ width: 322, height: 182 });
  await expect(stage.locator('.is-current')).toBeVisible();
  await expect(stage.locator('.activity-compact-progress')).toBeInViewport({ ratio: 1 });
  await expect(stage.getByRole('button', { name: 'Exit karaoke' })).toBeHidden();
  await page.setViewportSize(full);

  await activity.getByRole('button', { name: 'Exit karaoke' }).click();
  await expect(stage).toHaveCount(0);
  await expect(root).not.toHaveClass(/activity-vt-karaoke/);
  expect(await runningAnimations(activity.locator('.activity-player-stage'))).toEqual([]);
});

function runningAnimations(locator: Locator) {
  return locator.evaluate((element) => element.getAnimations({ subtree: true })
    .filter((animation) => animation.playState === 'running')
    .map((animation) => (animation as CSSAnimation).animationName));
}

test('clicking the cover opens karaoke', async ({ page }) => {
  await mockQueueApi(page);
  const activity = await openActivity(page);

  await activity.getByRole('button', { name: 'Open karaoke' }).click();
  const stage = activity.locator('.activity-karaoke-stage');
  await expect(stage.locator('.is-current')).toHaveText('Digital love');
  await activity.getByRole('button', { name: 'Exit karaoke' }).click();
  await expect(stage).toHaveCount(0);
});

test('the sheet follows the finger and keeps its place while tabs change', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The phone layout is set by hand below.');
  await page.setViewportSize({ width: 390, height: 720 });
  await mockQueueApi(page);
  const activity = await openActivity(page);
  const nav = activity.getByRole('navigation', { name: 'Player panels' });
  await nav.getByRole('button', { name: /^Queue/ }).click();
  const sheet = activity.locator('.activity-drawer');
  const settled = () => expect.poll(() => sheet.evaluate((el) => el.getAnimations().some((a) => a.playState === 'running'))).toBe(false);
  await settled();
  const top = async () => (await sheet.boundingBox())!.y;
  const rest = await top();

  // Another tab swaps the content; the sheet itself does not leave and come back.
  await sheet.evaluate((el) => { (el as HTMLElement).dataset.same = 'yes'; });
  await nav.getByRole('button', { name: 'Add music' }).click();
  await expect(activity.getByRole('complementary', { name: 'search panel' })).toHaveAttribute('data-same', 'yes');
  expect(Math.abs((await top()) - rest)).toBeLessThan(1);

  const header = (await activity.locator('.activity-drawer-header').boundingBox())!;
  await page.mouse.move(header.x + 120, header.y + 20);
  await page.mouse.down();
  await page.mouse.move(header.x + 120, header.y + 80, { steps: 4 });
  await expect.poll(async () => Math.round((await top()) - rest)).toBe(60);
  await page.waitForTimeout(120);
  await page.mouse.up();
  await expect.poll(async () => Math.abs((await top()) - rest)).toBeLessThan(1);
});

test('a panel opened right after the last one was swiped away comes up on the screen', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The phone layout is set by hand below.');
  await page.setViewportSize({ width: 390, height: 720 });
  await mockQueueApi(page);
  const activity = await openActivity(page);
  const nav = activity.getByRole('navigation', { name: 'Player panels' });
  const sheet = activity.locator('.activity-drawer');
  const settled = () => expect.poll(() => sheet.evaluate((el) => el.getAnimations().some((a) => a.playState === 'running'))).toBe(false);
  await nav.getByRole('button', { name: /^Queue/ }).click();
  await settled();
  const rest = (await sheet.boundingBox())!.y;

  // The tab is pressed the moment the finger lets go, while the sheet is still on its way out.
  await nav.getByRole('button', { name: 'Add music' }).evaluate((button) => {
    button.ownerDocument.addEventListener('pointerup', () => setTimeout(() => (button as HTMLElement).click(), 60), { once: true });
  });
  const header = (await activity.locator('.activity-drawer-header').boundingBox())!;
  await page.mouse.move(header.x + 120, header.y + 20);
  await page.mouse.down();
  await page.mouse.move(header.x + 120, header.y + 220, { steps: 4 });
  await page.mouse.up();
  await expect(activity.getByRole('complementary', { name: 'search panel' })).toBeVisible();
  await expect.poll(async () => Math.abs((await sheet.boundingBox())!.y - rest)).toBeLessThan(1);

  // And so does every one after it.
  await nav.getByRole('button', { name: 'Add music' }).click();
  await expect(sheet).toHaveCount(0);
  await nav.getByRole('button', { name: /^Queue/ }).click();
  await expect.poll(async () => Math.abs((await sheet.boundingBox())!.y - rest)).toBeLessThan(1);
});

test('Ctrl+A selects the search text even when the host swallows the native shortcut', async ({ page }) => {
  await mockQueueApi(page);
  const activity = await openActivity(page);
  await activity.getByRole('button', { name: 'Add music' }).click();
  const field = activity.getByRole('textbox', { name: 'Search for a track' });
  await field.fill('some long link');
  // A scripted key press has no native effect, just like one the Discord app has already handled.
  const press = (init: { ctrlKey: boolean; altKey?: boolean }) => field.evaluate((element: HTMLInputElement, options) => {
    element.setSelectionRange(3, 3);
    element.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true, ...options }));
    return element.value.slice(element.selectionStart!, element.selectionEnd!);
  }, init);
  expect(await press({ ctrlKey: true })).toBe('some long link');
  expect(await press({ ctrlKey: true, altKey: true })).toBe('');
});

test('a tap while the loading screen is still fading reaches the panel', async ({ page }) => {
  await page.goto('/activity/demo');
  // Holds the fade open so that the tap lands in the middle of it.
  await page.addStyleTag({ content: '::view-transition-group(*), ::view-transition-old(*), ::view-transition-new(*) { animation-duration: 6s !important; }' });
  const queue = page.getByRole('button', { name: /^Queue/ }).first();
  await queue.waitFor();
  const box = (await queue.boundingBox())!;
  await expect.poll(() => page.evaluate(() => document.documentElement.classList.contains('activity-vt'))).toBe(true);
  await page.waitForTimeout(200);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.getByRole('complementary', { name: 'queue panel' })).toBeVisible({ timeout: 2500 });
  await expect(page.locator('html')).not.toHaveClass(/activity-vt/);
});
