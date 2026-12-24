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
    repeatMode: 'off',
    voteSkip: null as { votes: number; requiredVotes: number } | null,
    queue: initial ? [track('two', 'Second song'), track('three', 'Third song')] : [],
    actions: [] as { action: string; body: Record<string, unknown> }[],
    library: [] as { path: string; body: Record<string, unknown> }[],
    artworkDelay: 0,
    push: () => {},
  };
  const status = () => ({
    connected: true, playing: Boolean(state.current), paused: false, voiceChannelId: 'voice-1', voiceChannelName: 'General',
    currentTrack: state.current && { ...state.current, position: 1000 }, queueLength: state.queue.length, repeatMode: state.repeatMode, volume: 80,
    filters: null, autoplay: false, likeable: Boolean(state.current), voteSkip: state.voteSkip, sessionHistory: [],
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
  await page.setContent('<meta name="viewport" content="width=device-width"><iframe title="Bread Activity" src="http://127.0.0.1:3100/activity?frame_id=test&instance_id=test&platform=desktop" style="width:100%;height:100vh;border:0"></iframe>');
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

test('a right click on Loop picks the mode, a plain click goes to the next one', async ({ page }) => {
  const { activity, state, push } = await openActivity(page);
  const loop = activity.getByRole('button', { name: 'Loop off' }).first();
  await loop.click({ button: 'right' });
  const menu = activity.getByRole('menu', { name: 'Options for Loop' });
  await expect(menu.getByRole('menuitemradio', { name: 'Off' })).toBeChecked();
  await menu.getByRole('menuitemradio', { name: 'Whole queue' }).click();
  await expect.poll(() => state.actions.at(-1)).toEqual({ action: 'loop', body: { mode: 'queue' } });

  state.repeatMode = 'queue';
  await push();
  const looping = activity.getByRole('button', { name: 'Loop queue' }).first();
  await looping.click({ button: 'right' });
  await expect(menu.getByRole('menuitemradio', { name: 'Whole queue' })).toBeChecked();
  await page.keyboard.press('Escape');
  await looping.click();
  await expect.poll(() => state.actions.at(-1)).toEqual({ action: 'loop', body: {} });
});

test('the time over the seek bar stays inside it, and a click goes where it points', async ({ page, isMobile }) => {
  test.skip(isMobile, 'needs a mouse');
  const { activity, state } = await openActivity(page);
  const bar = activity.locator('.activity-player-stage .activity-seek');
  const time = bar.locator('output');
  for (const [at, reads] of [[0, '0:00'], [0.5, /1:(39|40)/], [1, /3:(19|20)/]] as const) {
    const width = (await bar.boundingBox())!.width;
    await bar.hover({ position: { x: Math.max(1, Math.min(width - 1, width * at)), y: 11 } });
    const box = (await bar.boundingBox())!;
    await expect(time).toHaveText(reads);
    const label = (await time.boundingBox())!;
    expect(label.x).toBeGreaterThanOrEqual(box.x - 1);
    expect(label.x + label.width).toBeLessThanOrEqual(box.x + box.width + 1);
  }
  const box = (await bar.boundingBox())!;
  await bar.click({ position: { x: box.width * 0.25, y: 11 } });
  await expect.poll(() => state.actions.at(-1)?.action).toBe('seek');
  expect(Math.abs(Number(state.actions.at(-1)!.body.position) - 50_000)).toBeLessThan(1000);
});

test('a skip vote catches the eye in the small window too', async ({ page }) => {
  const { activity, state, push } = await openActivity(page);
  await page.setViewportSize({ width: 400, height: 225 });
  state.voteSkip = { votes: 1, requiredVotes: 3 };
  await push();
  const vote = activity.locator('.activity-compact-badges .vote');
  await expect(vote).toBeVisible();
  await expect(vote).toHaveText('Skip 1/3');
  expect(await vote.evaluate((badge) => getComputedStyle(badge, '::after').animationName)).toBe('activity-vote-shine');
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

test('a finished swap leaves no old cover behind and does not play again from the small window', async ({ page }) => {
  const { activity, state, push } = await openActivity(page);
  const art = activity.locator('.activity-track-art');
  const title = activity.locator('.activity-player-stage h1');
  const size = page.viewportSize()!;
  state.current = null;
  await push();
  await expect(title).toHaveText('Nothing is playing');
  await expect(art).toHaveClass(/is-settled/);
  await expect(art.locator('.activity-art-previous')).toHaveCount(0);

  await page.setViewportSize({ width: 400, height: 225 });
  await expect(art).toBeHidden();
  await page.setViewportSize(size);
  await expect(art).toBeVisible();
  for (const part of [art.locator(':scope > :first-child'), title]) {
    expect(await part.evaluate((element) => getComputedStyle(element).animationName)).toBe('none');
  }
});

test('a title uses the room it has before it wraps, and the heart stays next to it', async ({ page, isMobile }) => {
  test.skip(isMobile, 'a phone has no room to spare');
  await page.setViewportSize({ width: 1280, height: 720 });
  const { activity, state, push } = await openActivity(page);
  state.current = track('long', 'Somebody Famous - A Longer Song (live)');
  await push();
  const title = activity.locator('.activity-player-stage h1');
  await expect(title).toHaveText(/Longer Song/);
  await expect(title).toHaveClass(/is-settled/);
  const { lines, right } = await title.evaluate((heading) => {
    const range = document.createRange();
    range.selectNodeContents(heading);
    return { lines: Math.round(heading.clientHeight / parseFloat(getComputedStyle(heading).lineHeight)), right: range.getBoundingClientRect().right };
  });
  expect(lines).toBe(1);
  const heart = (await activity.locator('.activity-player-stage .activity-title-row button').boundingBox())!;
  expect(heart.x - right).toBeLessThan(24);
  const heading = (await title.boundingBox())!;
  expect(Math.abs((heart.y + heart.height / 2) - (heading.y + heading.height / 2))).toBeLessThan(1);
});
