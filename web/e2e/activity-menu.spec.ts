import { expect, test, type Page, type Route } from '@playwright/test';

type Track = { title: string; author: string; uri: string; duration: number; artwork: string | null; requester: string; seekable: boolean; isStream: boolean };

const track = (id: string, title: string): Track => ({
  title, author: 'Bread Band', uri: `https://www.youtube.com/watch?v=${id}`, duration: 200_000,
  artwork: `https://covers.example/${id}.png`, requester: 'tester', seekable: true, isStream: false,
});
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

function json(route: Route, body: unknown, statusCode = 200) {
  return route.fulfill({ status: statusCode, contentType: 'application/json', body: JSON.stringify(body) });
}

async function openActivity(page: Page, initial: Track | null = track('one', 'First song')) {
  const state = {
    current: initial,
    queue: initial ? [track('two', 'Second song'), track('three', 'Third song')] : [],
    actions: [] as { action: string; body: Record<string, unknown> }[],
    library: [] as { path: string; body: Record<string, unknown> }[],
    artworkDelay: 0,
    push: () => {},
  };
  const status = () => ({
    connected: true, playing: Boolean(state.current), paused: false, voiceChannelId: 'voice-1', voiceChannelName: 'General',
    currentTrack: state.current && { ...state.current, position: 1000 }, queueLength: state.queue.length, repeatMode: 'off', volume: 80,
    filters: null, autoplay: false, voteSkip: null, sessionHistory: [],
  });
  const queue = () => ({ current: state.current, tracks: state.queue, total: state.queue.length, page: 0, totalPages: 1, revision: state.queue.map((entry) => entry.uri).join() });

  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const body = request.method() === 'POST' ? (request.postDataJSON() ?? {}) : {};
    if (path.endsWith('/activity/artwork')) {
      // Only covers nobody has asked for yet are slow, like the real proxy.
      if (state.artworkDelay) await new Promise((resolve) => { setTimeout(resolve, state.artworkDelay); });
      return route.fulfill({ status: 200, contentType: 'image/png', headers: { 'Cache-Control': 'public, max-age=86400' }, body: PIXEL });
    }
    const action = path.match(/\/player\/([a-z_]+)$/);
    if (action && request.method() === 'POST') {
      state.actions.push({ action: action[1], body });
      return json(route, { success: true });
    }
    const library = path.match(/\/library(\/.*)?$/);
    if (library) {
      if (request.method() === 'POST') {
        state.library.push({ path: library[1], body });
        return json(route, { success: true, added: 1, playlist: { id: 'pl-9', name: body.name, trackCount: 1, duration: 1 } });
      }
      return json(route, { liked: [], playlists: [{ id: 'pl-1', name: 'Road trip', trackCount: 2, duration: 400_000, artwork: null, artworks: [] }] });
    }
    if (path === '/api/me') return json(route, { id: 'user-1', username: 'tester', discriminator: '0001', avatar: '', global_name: 'Tester' });
    if (path === '/api/activity/config') return json(route, { enabled: true, clientId: 'test-client-id' });
    if (path === '/api/activity/token') return json(route, { access_token: 'test-activity-token' });
    if (path.endsWith('/access')) {
      return json(route, {
        accessLevel: 'dj', dashboardAccess: 'members', canAccess: true, canView: true, canControlPlayer: true, canQueue: true,
        canUpload: false, canManageConfig: false, canManageEconomy: false, canUseRemoteControl: false, maxVolume: 100,
      });
    }
    if (path.endsWith('/status')) return json(route, status());
    if (path.endsWith('/queue')) return json(route, queue());
    return json(route, {});
  });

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
    // A stream the test can push snapshots through.
    const realFetch = window.fetch.bind(window);
    window.fetch = (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (!url.includes('/player/events')) return realFetch(input, init);
      return Promise.resolve(new Response(new ReadableStream({
        start(controller) {
          (window as unknown as { __push: (data: string) => void }).__push = (data) => controller.enqueue(new TextEncoder().encode(`event: snapshot\ndata: ${data}\n\n`));
        },
      }), { headers: { 'Content-Type': 'text/event-stream' } }));
    };
  });
  await page.setContent('<iframe title="Bread Activity" src="http://127.0.0.1:3100/activity?frame_id=test&instance_id=test&platform=desktop" style="width:100%;height:100vh;border:0"></iframe>');
  const activity = page.frameLocator('iframe[title="Bread Activity"]');
  await expect(activity.getByText('Music Activity')).toBeVisible({ timeout: 30_000 });
  const push = async () => {
    const frame = page.frames().find((entry) => entry.url().includes('/activity?'))!;
    await frame.waitForFunction(() => '__push' in window);
    await frame.evaluate((data) => (window as unknown as { __push: (data: string) => void }).__push(data), JSON.stringify({ status: status(), queue: queue() }));
  };
  return { activity, state, push };
}

test('a right click on a queued track plays it, moves it up or saves it', async ({ page }) => {
  const { activity, state } = await openActivity(page);
  await activity.getByRole('button', { name: /^Queue/ }).first().click();
  const panel = activity.getByRole('complementary', { name: 'queue panel' });
  const row = panel.locator('.activity-queue-row', { hasText: 'Third song' });
  const menu = activity.getByRole('menu');

  await row.click({ button: 'right' });
  await expect(menu).toBeVisible();
  const screen = (await page.locator('iframe').boundingBox())!;
  const box = (await menu.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(screen.x);
  expect(box.x + box.width).toBeLessThanOrEqual(screen.x + screen.width);
  expect(box.y + box.height).toBeLessThanOrEqual(screen.y + screen.height);
  await menu.getByRole('menuitem', { name: 'Play now' }).click();
  await expect(menu).toHaveCount(0);
  await expect.poll(() => state.actions.at(-1)).toEqual({ action: 'jump', body: { index: 1, uri: 'https://www.youtube.com/watch?v=three' } });

  await row.click({ button: 'right' });
  await menu.getByRole('menuitem', { name: 'Play next' }).click();
  await expect.poll(() => state.actions.at(-1)).toEqual({ action: 'move', body: { from: 1, to: 0 } });

  await row.click({ button: 'right' });
  await menu.getByRole('menuitem', { name: 'Add to playlist' }).click();
  await menu.getByRole('textbox', { name: 'Name of a new playlist' }).fill('Fresh');
  // A phone's keyboard makes the page shorter, which must not close the menu.
  const viewport = page.viewportSize()!;
  await page.setViewportSize({ width: viewport.width, height: Math.round(viewport.height * 0.6) });
  await expect(menu).toBeInViewport({ ratio: 1 });
  await page.setViewportSize(viewport);
  await menu.getByRole('button', { name: 'Create playlist' }).click();
  await expect.poll(() => state.library.at(-1)).toEqual({ path: '/playlists', body: { name: 'Fresh', from: 'uri', uri: 'https://www.youtube.com/watch?v=three' } });

  // The keyboard reaches everything, and Escape closes only the menu.
  await row.click({ button: 'right' });
  await expect(menu).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(menu.getByRole('menuitem', { name: 'Play now' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(panel).toBeVisible();
});

test('the cover has a menu too, and an outside press only closes it', async ({ page }) => {
  const { activity, state } = await openActivity(page);
  const cover = activity.getByRole('button', { name: 'Open karaoke' }).first();
  await cover.click({ button: 'right' });
  const menu = activity.getByRole('menu', { name: 'Options for First song' });
  await menu.getByRole('menuitem', { name: 'Save to Liked' }).click();
  await expect.poll(() => state.actions.at(-1)?.action).toBe('library_like');

  await cover.click({ button: 'right' });
  await expect(menu).toBeVisible();
  await activity.getByText('Music Activity').click({ force: true });
  await expect(menu).toHaveCount(0);
});

test('the old cover stays until the next one has loaded, and going back turns the slide around', async ({ page }) => {
  const { activity, state, push } = await openActivity(page);
  const art = activity.locator('.activity-track-art');
  await expect(art.locator('img').first()).toHaveAttribute('src', /one\.png/);

  // Not one of the preloaded covers, so it takes its time.
  state.artworkDelay = 700;
  state.current = track('slow', 'Slow cover');
  await push();
  await expect(activity.getByRole('heading', { name: 'Slow cover' })).toBeVisible();
  await expect(art.locator('img').first()).toHaveAttribute('src', /one\.png/);
  await expect(art.locator('img').first()).toHaveAttribute('src', /slow\.png/);
  await expect(art).not.toHaveClass(/is-back/);

  state.artworkDelay = 0;
  state.current = track('one', 'First song');
  await push();
  await expect(art.locator('img').first()).toHaveAttribute('src', /one\.png/);
  await expect(art).toHaveClass(/is-back/);
});
