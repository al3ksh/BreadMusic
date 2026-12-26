import { expect, test, type Locator, type Page, type Route } from '@playwright/test';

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
    saved: {} as Record<string, { likedKey: string | null; playlists: string[] }>,
    artworkDelay: 0,
    page: null as ((at: number) => object) | null,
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
      if (library[1] === '/saved') return json(route, state.saved[new URL(request.url()).searchParams.get('uri') || ''] ?? { likedKey: null, playlists: [] });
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
    if (path.includes('/lyrics')) {
      return json(route, { id: 1, trackName: 'Song', artistName: 'Band', plainLyrics: '', syncedLyrics: '[00:01.00] First line\n[00:20.00] Second line\n[01:00.00] Third line' });
    }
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
  await page.setContent('<meta name="viewport" content="width=device-width"><style>body{margin:0}iframe{display:block}</style><iframe title="Bread Activity" src="http://127.0.0.1:3100/activity?frame_id=test&instance_id=test&platform=desktop" style="width:100%;height:100vh;border:0"></iframe>');
  const activity = page.frameLocator('iframe[title="Bread Activity"]');
  await expect(activity.getByText('Music Activity')).toBeVisible({ timeout: 30_000 });
  const push = async () => {
    const frame = page.frames().find((entry) => entry.url().includes('/activity?'))!;
    await frame.waitForFunction(() => '__push' in window);
    await frame.evaluate((data) => (window as unknown as { __push: (data: string) => void }).__push(data), JSON.stringify({ status: status(), queue: state.page ? state.page(0) : queue() }));
  };
  return { activity, state, push };
}

/** A message from the server, the way the player's stream brings it. */
async function say(page: Page, message: string, tone = 'success') {
  const frame = page.frames().find((entry) => entry.url().includes('/activity?'))!;
  await frame.waitForFunction(() => '__push' in window);
  await frame.evaluate((data) => (window as unknown as { __push: (data: string) => void }).__push(data), JSON.stringify({ notice: { id: message, message, tone } }));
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

test('the menu fades out before it goes, and the next one does not wait for that', async ({ page }) => {
  const { activity } = await openActivity(page);
  await activity.getByRole('button', { name: /^Queue/ }).first().click();
  const panel = activity.getByRole('complementary', { name: 'queue panel' });
  const row = (name: string) => panel.locator('.activity-queue-row', { hasText: name });
  const menu = activity.getByRole('menu');
  await row('Third song').click({ button: 'right' });
  await expect(menu).toBeVisible();

  // Followed in the page: the way out is over before a test could ask about it.
  const way = await menu.evaluate((element) => new Promise<{ name: string; faded: boolean; clickable: boolean; opacity: number }>((resolve) => {
    const seen = { name: '', faded: false, clickable: true, opacity: 1 };
    const look = () => {
      if (!element.isConnected) return resolve(seen);
      if (element.classList.contains('is-closing')) {
        const style = getComputedStyle(element);
        const opacity = Number(style.opacity);
        seen.name = style.animationName;
        seen.clickable = style.pointerEvents !== 'none';
        if (opacity > 0 && opacity < 1) seen.faded = true;
        seen.opacity = opacity;
      }
      requestAnimationFrame(look);
    };
    look();
    element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  }));
  expect(way).toMatchObject({ name: 'activity-menu-out', faded: true, clickable: false });
  expect(way.opacity).toBeLessThan(0.2);

  await row('Third song').click({ button: 'right' });
  await expect(menu).toBeFocused();
  await page.keyboard.press('Escape');
  await row('Second song').click({ button: 'right' });
  await expect(activity.getByRole('menu', { name: 'Options for Second song' })).toBeFocused();
  await page.waitForTimeout(400);
  await expect(activity.locator('.activity-menu')).toHaveCount(1);
});

test('a long queue stays where it was scrolled when a track moves up, goes away or the song changes', async ({ page }) => {
  const { activity, state, push } = await openActivity(page);
  const PAGE = 25;
  state.queue = Array.from({ length: 90 }, (_, index) => track(`long-${index}`, `Song ${String(index).padStart(2, '0')}`));
  const revision = () => state.queue.map((entry) => entry.uri).join();
  const queuePage = (at: number) => ({
    current: state.current, tracks: state.queue.slice(at * PAGE, (at + 1) * PAGE), total: state.queue.length,
    page: at, totalPages: Math.ceil(state.queue.length / PAGE), revision: revision(),
  });
  await page.route('**/queue?page=*', async (route) => {
    await new Promise((resolve) => { setTimeout(resolve, 150); });
    return json(route, queuePage(Number(new URL(route.request().url()).searchParams.get('page'))));
  });
  state.page = queuePage;
  await push();
  await activity.getByRole('button', { name: /^Queue/ }).first().click();
  const panel = activity.getByRole('complementary', { name: 'queue panel' });
  const rows = panel.locator('.activity-queue-row');
  for (const count of [50, 75]) {
    await panel.getByRole('button', { name: /^Load more/ }).click();
    await expect(rows).toHaveCount(count);
  }
  const body = panel.locator('.activity-drawer-body');
  const row = (name: string) => panel.locator('.activity-queue-row', { hasText: name });
  await body.evaluate((element) => { element.scrollTop = element.querySelectorAll<HTMLElement>('.activity-queue-row')[55].offsetTop; });
  const scrolled = () => body.evaluate((element) => element.scrollTop);
  // The lowest it gets while the change comes in, and not only where it ends up.
  const lowest = async (change: () => Promise<unknown>) => {
    await body.evaluate((element) => {
      const seen = { low: element.scrollTop, on: true };
      (window as unknown as { __seen: typeof seen }).__seen = seen;
      const look = () => { seen.low = Math.min(seen.low, element.scrollTop); if (seen.on) requestAnimationFrame(look); };
      look();
    });
    await change();
    await push();
    await page.waitForTimeout(900);
    await expect(rows).toHaveCount(75);
    return body.evaluate(() => { const { __seen: seen } = window as unknown as { __seen: { low: number; on: boolean } }; seen.on = false; return seen.low; });
  };
  const height = await row('Song 58').evaluate((element) => element.getBoundingClientRect().height);
  const near = height * 2.5;

  // The first visible one is the row a browser likes to follow when it moves.
  const first = await body.evaluate((element) => {
    const top = element.getBoundingClientRect().top;
    return [...element.querySelectorAll('.activity-queue-row')].find((entry) => entry.getBoundingClientRect().bottom > top + 4)!.querySelector('strong')!.textContent!;
  });
  for (const name of ['Song 60', first]) {
    // Opened first: getting to the row may scroll the list a little, like a person would.
    await row(name).click({ button: 'right' });
    const before = await scrolled();
    const low = await lowest(async () => {
      await activity.getByRole('menuitem', { name: 'Play next' }).click();
      const at = state.queue.findIndex((entry) => entry.title === name);
      state.queue = [state.queue[at], ...state.queue.filter((_, index) => index !== at)];
    });
    expect(low).toBeGreaterThan(before - near);
    expect(Math.abs(await scrolled() - before)).toBeLessThan(near);
    await expect(rows.first()).toContainText(name);
  }

  // The next song starts.
  const before = await scrolled();
  const low = await lowest(async () => { state.current = state.queue[0]; state.queue = state.queue.slice(1); });
  expect(low).toBeGreaterThan(before - near);
  await expect(rows.first()).toContainText('Song 60');
  await expect(rows.nth(74).locator('.activity-queue-index')).toHaveText('75');
});

test('the whole queue goes in two clicks, and only when it is asked twice', async ({ page }) => {
  const { activity, state } = await openActivity(page);
  await activity.getByRole('button', { name: /^Queue/ }).first().click();
  const panel = activity.getByRole('complementary', { name: 'queue panel' });
  const rows = panel.locator('.activity-queue-row');
  await expect(rows.first()).toBeVisible();
  const total = state.queue.length;

  await panel.getByRole('button', { name: 'Clear', exact: true }).click();
  const sure = panel.getByRole('button', { name: `Remove all ${total}?` });
  await expect(sure).toBeInViewport({ ratio: 1 });
  // Going elsewhere takes the question back.
  await panel.getByRole('tab', { name: 'Queue' }).click();
  await expect(sure).toHaveCount(0);
  expect(state.actions.some(({ action }) => action === 'clearqueue')).toBe(false);

  await panel.getByRole('button', { name: 'Clear', exact: true }).click();
  await sure.click();
  await expect.poll(() => state.actions.at(-1)?.action).toBe('clearqueue');
  await expect(rows).toHaveCount(0);
  await expect(panel.getByText('Queue is empty')).toBeVisible();
  await expect(panel.locator('.activity-queue-clear')).toHaveCount(0);
});

test('a message lies in the header and stays put while a panel opens and closes', async ({ page, isMobile }) => {
  const { activity } = await openActivity(page);
  await activity.locator('.activity-track-art').first().waitFor();
  await say(page, 'Added to queue: After Hours');
  const notice = activity.locator('.activity-notice');
  await expect(notice).toContainText('After Hours');
  // Once its own way in is over, any move is the panel's doing.
  await notice.evaluate((node) => Promise.all(node.getAnimations().map((animation) => animation.finished)));
  const seen = notice.evaluate((node) => new Promise<string[]>((resolve) => {
    const places = new Set<string>();
    const from = performance.now();
    const look = () => {
      const box = node.getBoundingClientRect();
      places.add([box.left, box.top, box.width].map(Math.round).join());
      if (performance.now() - from < 1500) requestAnimationFrame(look);
      else resolve([...places]);
    };
    look();
  }));
  await activity.getByRole('button', { name: /^Queue/ }).first().click();
  await expect(activity.getByRole('complementary', { name: 'queue panel' })).toBeVisible();
  await page.waitForTimeout(450);
  await page.keyboard.press('Escape');
  expect(await seen).toHaveLength(1);

  if (isMobile) return;
  const [box, art] = [(await notice.boundingBox())!, (await activity.locator('.activity-track-art').first().boundingBox())!];
  expect(box.y + box.height).toBeLessThanOrEqual(art.y);
});

test('a track that is saved already says so in its menu', async ({ page }) => {
  const { activity, state } = await openActivity(page);
  state.saved['https://www.youtube.com/watch?v=three'] = { likedKey: 'id:three', playlists: ['pl-1'] };
  await activity.getByRole('button', { name: /^Queue/ }).first().click();
  const row = (name: string) => activity.getByRole('complementary', { name: 'queue panel' }).locator('.activity-queue-row', { hasText: name });
  const menu = activity.getByRole('menu');

  await row('Third song').click({ button: 'right' });
  const remove = menu.getByRole('menuitem', { name: 'Remove from Liked' });
  await expect(remove.locator('svg.is-filled')).toBeVisible();
  await menu.getByRole('menuitem', { name: 'Add to playlist' }).click();
  await expect(menu.getByRole('menuitem', { name: /Road trip/ }).getByLabel('Already has this track')).toBeVisible();
  await page.keyboard.press('Escape');
  await remove.click();
  await expect.poll(() => state.library.at(-1)).toEqual({ path: '/liked/remove', body: { key: 'id:three' } });

  await row('Second song').click({ button: 'right' });
  await expect(menu.getByRole('menuitem', { name: 'Save to Liked' })).toBeVisible();
  await expect(menu.locator('svg.is-filled')).toHaveCount(0);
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
  const bar = activity.locator('.activity-dock .activity-seek');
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

test('in a wide window a panel stands beside the player and the controls stay put', async ({ page, isMobile }) => {
  test.skip(isMobile, 'a phone gets the sheet');
  await page.setViewportSize({ width: 1280, height: 720 });
  const { activity, state } = await openActivity(page);
  // Inside the Activity: the page around the frame scrolls a little on its own.
  const place = (target: Locator) => target.evaluate((element) => {
    const { x, y, width } = element.getBoundingClientRect();
    return { x, y, width };
  });
  const pause = activity.getByRole('button', { name: 'Pause' });
  const nav = activity.getByRole('navigation', { name: 'Player panels' });
  const drawer = activity.locator('.activity-drawer');
  await expect(pause).toHaveCount(1);
  await expect(pause).toBeVisible();
  // The bar slides in with the song.
  await expect.poll(() => activity.locator('.activity-dock').evaluate((dock) => dock.getAnimations().length)).toBe(0);
  const before = await place(pause);

  // The line under the title shows more about the next song, and leads to the queue.
  const upNext = activity.getByRole('button', { name: /^Up next Second song/ });
  const card = upNext.locator('.activity-up-next-card');
  await expect(card).toHaveCSS('opacity', '0');
  await upNext.hover();
  await expect(card).toHaveCSS('opacity', '1');
  await expect(card).toContainText('3:20 · Added by tester');
  await upNext.click();
  await expect(drawer).toBeVisible();
  await expect.poll(async () => {
    const [panel, rail, title] = await Promise.all([drawer.boundingBox(), nav.boundingBox(), activity.locator('.activity-player-main').boundingBox()]);
    return Math.abs(panel!.x + panel!.width - rail!.x) < 1 && title!.x + title!.width <= panel!.x;
  }).toBe(true);
  expect(await place(pause)).toEqual(before);

  // Karaoke keeps the panel, the cover and the controls, and a line plays from where it is sung.
  await expect.poll(() => activity.locator('.activity-workspace').evaluate((area) => area.getAnimations().length)).toBe(0);
  const cover = await place(activity.locator('.activity-track-art'));
  await activity.getByRole('button', { name: 'Open karaoke' }).click();
  await expect(activity.locator('.activity-karaoke-text .is-current')).toHaveText('First line');
  await expect(drawer).toBeVisible();
  await expect(pause).toHaveCount(1);
  expect(await place(pause)).toEqual(before);
  const karaokeCover = await place(activity.getByRole('button', { name: 'Back to player' }));
  expect(Math.abs(karaokeCover.x - cover.x)).toBeLessThan(2);
  expect(Math.abs(karaokeCover.y - cover.y)).toBeLessThan(2);
  await activity.getByRole('button', { name: 'Third line' }).click();
  await expect(activity.locator('.activity-karaoke-text .is-current')).toHaveText('Third line');
  expect(state.actions.at(-1)).toEqual({ action: 'seek', body: { position: 60_000 } });

  await nav.getByRole('button', { name: /^Queue/ }).click();
  await expect(drawer).toHaveCount(0);
});

for (const [name, width, height] of [['a medium window', 760, 560], ['a phone on its side', 844, 390], ['a small window', 600, 480]] as const) {
  test(`${name} has the panel beside the player`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'the sizes are set here');
    await page.setViewportSize({ width, height });
    const { activity } = await openActivity(page);
    const cover = activity.locator('.activity-player-stage .activity-track-art');
    const words = activity.locator('.activity-player-main');
    const drawer = activity.locator('.activity-drawer');
    const nav = activity.getByRole('navigation', { name: 'Player panels' });
    const box = async (locator: Locator) => (await locator.boundingBox())!;
    // The seek bar glides on for as long as the song plays, so it does not count.
    const still = () => expect.poll(() => activity.locator('.activity-workspace').evaluate((el) => el.getAnimations({ subtree: true })
      .filter((animation) => animation.playState === 'running' && animation.effect?.getComputedTiming().iterations !== Infinity
        && !((animation.effect as KeyframeEffect).target as Element).closest('[class*="seek"]')).length)).toBe(0);

    await still();
    // What it says about the next song has to fit above the controls.
    const next = activity.locator('.activity-up-next');
    await next.hover();
    await expect(next.locator('.activity-up-next-card')).toHaveCSS('opacity', '1');
    await still();
    const [card, controls] = await Promise.all([next.locator('.activity-up-next-card'), activity.locator('.activity-dock')].map(box));
    expect(card.y).toBeGreaterThan(0);
    expect(card.y + card.height).toBeLessThanOrEqual(controls.y);
    await page.mouse.move(2, 2);
    await still();
    const before = await box(cover);
    expect((await box(words)).x).toBeGreaterThan(before.x + before.width);

    await nav.getByRole('button', { name: /^Queue/ }).click();
    await still();
    const [panel, rail, art, text, dock] = await Promise.all([drawer, nav, cover, words, activity.locator('.activity-dock')].map(box));
    expect(art.x + art.width).toBeLessThanOrEqual(panel.x);
    expect(text.x + text.width).toBeLessThanOrEqual(panel.x);
    expect(Math.abs(panel.x + panel.width - rail.x)).toBeLessThan(2);
    expect(text.y + text.height).toBeLessThanOrEqual(dock.y);
    expect(panel.y + panel.height).toBeLessThanOrEqual(dock.y + 1);
    if (height > 459) expect(text.y).toBeGreaterThanOrEqual(art.y + art.height);
    else expect(text.x).toBeGreaterThan(art.x + art.width);

    await nav.getByRole('button', { name: /^Queue/ }).click();
    await expect(drawer).toHaveCount(0);
    await still();
    expect(Math.abs((await box(cover)).width - before.width)).toBeLessThan(1);
  });
}

test('on an upright phone the panel leaves the controls and the tabs in reach', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the size is set here');
  await page.setViewportSize({ width: 390, height: 780 });
  const { activity } = await openActivity(page);
  const nav = activity.getByRole('navigation', { name: 'Player panels' });
  await nav.getByRole('button', { name: /^Queue/ }).click();
  const drawer = activity.locator('.activity-drawer');
  await expect.poll(() => drawer.evaluate((el) => el.getAnimations().length)).toBe(0);
  const [panel, dock, tabs] = await Promise.all([drawer, activity.locator('.activity-dock'), nav].map(async (locator) => (await locator.boundingBox())!));
  expect(panel.width).toBe(390);
  expect(panel.y + panel.height).toBeLessThanOrEqual(dock.y + 1);
  expect(dock.y + dock.height).toBeLessThanOrEqual(tabs.y + 1);
  await activity.locator('.activity-dock').getByRole('button', { name: 'Pause' }).click({ trial: true });
});
