import { expect, test, type Page } from '@playwright/test';
import { createWorld, fightStart, press, release, step, timeAtBeat } from '../components/activity/runner/engine';
import { isLong } from '../components/activity/runner/sprites';
import { mockApi, status, track } from './mockApi';

type PushStatus = (next: unknown) => void;

// Opens the Activity with nothing playing. The live stream stays open, as the real one does, and
// the test feeds it through window.__BREAD_TEST_PUSH_STATUS__.
async function openIdleActivity(page: Page, breads: string[] = []) {
  await mockApi(page, { currentTrack: null as unknown as typeof track });
  await page.route('**/api/activity/breads', (route) => route.fulfill({ json: { breads } }));
  await page.addInitScript((idle) => {
    window.__BREAD_TEST_ACTIVITY_SDK__ = {
      guildId: '123456789012345678',
      channelId: 'voice-1',
      ready: async () => undefined,
      commands: {
        authorize: async () => ({ code: 'test-code' }),
        authenticate: async () => ({ access_token: 'test-activity-token' }),
        openExternalLink: async () => ({ opened: true }),
        setActivity: async (options) => {
          const page = window as unknown as { __BREAD_TEST_PRESENCE__?: unknown[] };
          (page.__BREAD_TEST_PRESENCE__ ??= []).push(options.activity);
          return options.activity;
        },
      },
    };
    const original = window.fetch.bind(window);
    const encoder = new TextEncoder();
    window.fetch = (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (!url.includes('/player/events')) return original(input, init);
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          const push: PushStatus = (next) => controller.enqueue(encoder.encode(`event: snapshot\ndata: ${JSON.stringify({ status: next })}\n\n`));
          (window as unknown as { __BREAD_TEST_PUSH_STATUS__?: PushStatus }).__BREAD_TEST_PUSH_STATUS__ = push;
          push(idle);
        },
      });
      return Promise.resolve(new Response(body, { status: 200, headers: { 'Content-Type': 'text/event-stream' } }));
    };
  }, { ...status, playing: false, currentTrack: null, queueLength: 0 });
  await page.setContent('<meta name="viewport" content="width=device-width, initial-scale=1"><style>body { margin: 0 } iframe { display: block }</style><iframe title="Bread Activity" src="http://127.0.0.1:3100/activity?frame_id=test&instance_id=test&platform=desktop" style="width:100%;height:100vh;border:0"></iframe>');
  const activity = page.frameLocator('iframe[title="Bread Activity"]');
  await expect(activity.getByRole('heading', { name: 'Nothing is playing' })).toBeVisible({ timeout: 30_000 });
  return activity;
}

async function startSong(page: Page) {
  const frame = page.frames().find((candidate) => candidate.url().includes('/activity'));
  await frame?.evaluate((next) => {
    (window as unknown as { __BREAD_TEST_PUSH_STATUS__?: PushStatus }).__BREAD_TEST_PUSH_STATUS__?.(next);
  }, { ...status, currentTrack: track });
}

test('The idle cover opens the runner in the player\'s place and gives it back', async ({ page }) => {
  const activity = await openIdleActivity(page);
  const cover = activity.getByRole('button', { name: 'Play a round' });

  await cover.click();
  const stage = activity.locator('.activity-game-stage');
  await expect(stage).toBeVisible();
  await expect(stage.getByText('Nothing is playing yet')).toBeVisible();
  await expect(stage.locator('.activity-runner')).toHaveAttribute('data-state', 'idle');
  await expect(activity.getByRole('button', { name: 'Add music' })).toBeVisible();

  await activity.getByRole('button', { name: 'Back to player' }).click();
  await expect(stage).toHaveCount(0);
  await expect(cover).toBeFocused();

  // Escape leaves too, as long as no run is going.
  await cover.click();
  await expect(stage.locator('.activity-runner')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(stage).toHaveCount(0);
});

test('A song that starts mid-run waits for the run to end before taking the view back', async ({ page }) => {
  const activity = await openIdleActivity(page);
  await activity.getByRole('button', { name: 'Play a round' }).click();
  const runner = activity.locator('.activity-game-stage .activity-runner');
  await expect(runner).toBeFocused();
  await page.keyboard.press('Space');
  await expect(runner).toHaveAttribute('data-state', 'running');

  await startSong(page);
  const bar = activity.locator('.activity-game-bar');
  await expect(bar).toHaveAttribute('data-live', 'true');
  await expect(bar.getByText('Now playing')).toBeVisible();
  await expect(bar.getByText('Test track')).toBeVisible();
  await expect(activity.getByRole('button', { name: 'Open player' })).toBeVisible();
  await expect(runner).toHaveAttribute('data-state', 'running');

  // Nobody jumps, so the toast burns; the score stays up a moment before the player returns.
  await expect(runner).toHaveAttribute('data-state', 'over', { timeout: 30_000 });
  await expect(activity.locator('.activity-game-stage')).toHaveCount(0, { timeout: 5_000 });
  await expect(activity.getByRole('heading', { name: 'Test track' })).toBeVisible();
});

test('Discord hears how the run is going until a song takes over', async ({ page }) => {
  const activity = await openIdleActivity(page);
  const presence = () => page.frames().find((candidate) => candidate.url().includes('/activity'))?.evaluate(() => {
    const last = (window as unknown as { __BREAD_TEST_PRESENCE__?: { type: number; details: string; state: string }[] }).__BREAD_TEST_PRESENCE__?.at(-1);
    return last && `${last.type} ${last.details}: ${last.state}`;
  });
  await expect.poll(presence).toContain('2 Choosing the next track');
  await activity.getByRole('button', { name: 'Play a round' }).click();
  const runner = activity.locator('.activity-game-stage .activity-runner');
  await expect(runner).toBeFocused();
  await page.keyboard.press('Space');
  await expect.poll(presence, { timeout: 8_000 }).toBe('0 Toast run as Toast: On the way to the Toaster');
  await expect(runner).toHaveAttribute('data-state', 'over', { timeout: 30_000 });
  await expect.poll(presence, { timeout: 8_000 }).toMatch(/^0 Burnt to a crisp: \d+ points$/);
  await startSong(page);
  await expect.poll(presence, { timeout: 8_000 }).toContain('2 Test track');
});

test('A song that starts before a run returns to the player at once', async ({ page }) => {
  const activity = await openIdleActivity(page);
  await activity.getByRole('button', { name: 'Play a round' }).click();
  await expect(activity.locator('.activity-game-stage .activity-runner')).toHaveAttribute('data-state', 'idle');

  await startSong(page);
  await expect(activity.locator('.activity-game-stage')).toHaveCount(0);
  await expect(activity.getByRole('button', { name: 'Open karaoke' })).toBeVisible();
});

test('An open panel pauses the run and keeps keys away from the game', async ({ page }) => {
  const activity = await openIdleActivity(page);
  // The Next.js dev badge sits on top of the mobile Queue button; it does not exist in production.
  await activity.locator('body').evaluate(body => {
    const style = document.createElement('style');
    style.textContent = 'nextjs-portal { display: none !important; }';
    body.append(style);
  });
  await activity.getByRole('button', { name: 'Play a round' }).click();
  const runner = activity.locator('.activity-game-stage .activity-runner');
  await runner.click();
  await expect(runner).toHaveAttribute('data-state', 'running');

  await activity.getByRole('button', { name: 'Queue' }).click();
  await expect(runner).toHaveAttribute('data-state', 'paused');
  // Escape closes the panel only; the game stays open and paused.
  await page.keyboard.press('Escape');
  await expect(activity.getByRole('complementary', { name: 'queue panel' })).toHaveCount(0);
  await expect(runner).toHaveAttribute('data-state', 'paused');

  // Coming back counts in first, so nobody lands straight on a knife; the count can be paused too.
  await runner.press('Space');
  await expect(runner).toHaveAttribute('data-state', 'resuming');
  await page.keyboard.press('KeyP');
  await expect(runner).toHaveAttribute('data-state', 'paused');
  await runner.press('Space');
  await expect(runner).toHaveAttribute('data-state', 'running');

  // Left alone, the toast is singed, then burnt, and the results are read out.
  await expect(runner).toHaveAttribute('data-state', 'over', { timeout: 30_000 });
  await expect(runner.getByText(/Score \d+, \d+% on the beat, best combo \d+\./)).toBeAttached();
});

test('Space still jumps after the mouse was on the sound controls', async ({ page }) => {
  const activity = await openIdleActivity(page);
  await activity.getByRole('button', { name: 'Play a round' }).click();
  const runner = activity.locator('.activity-game-stage .activity-runner');
  const volume = activity.getByRole('slider', { name: 'Game volume' });
  await expect(runner).toBeFocused();

  await activity.getByRole('button', { name: 'Mute game sound' }).click();
  await expect(runner).toBeFocused();
  await volume.click({ position: { x: 12, y: 6 } });
  await expect(runner).toBeFocused();

  // Reached with the keyboard the slider keeps its arrows, but Space is the jump.
  await volume.focus();
  const before = await volume.inputValue();
  await page.keyboard.press('ArrowRight');
  expect(Number(await volume.inputValue())).toBeGreaterThan(Number(before));
  await expect(volume).toBeFocused();
  await page.keyboard.press('Space');
  await expect(runner).toHaveAttribute('data-state', 'running');
  await expect(runner).toBeFocused();

  // The button keeps the focus when the keyboard pressed it.
  await activity.getByRole('button', { name: 'Mute game sound' }).focus();
  await page.keyboard.press('Enter');
  await expect(activity.getByRole('button', { name: 'Unmute game sound' })).toBeFocused();
});

/** When to hold the jump, in seconds into a run, to get as far as a beat without a scratch. */
function jumpsUntil(seed: number, beat: number) {
  const world = createWorld(seed);
  const jumps = new Map<number, [number, number]>();
  while (world.beat < beat) {
    for (const event of world.events) {
      if (jumps.has(event.id) || event.type === 'overhead' || event.lift !== undefined || event.pressBeat >= beat) continue;
      const at = timeAtBeat(event.pressBeat);
      jumps.set(event.id, [at, at + (isLong(event.kind) ? 1.2 : 0.08)]);
    }
    for (const [from, to] of jumps.values()) {
      if (from <= world.songTime && from > world.songTime - 1 / 60) press(world);
      if (to <= world.songTime && to > world.songTime - 1 / 60) release(world);
    }
    step(world, 1 / 60, 300);
  }
  expect(world.scratched).toBe(false);
  return [...jumps.values()];
}

test('A run that burns at the boss goes on from its door, or starts over', async ({ page }) => {
  test.slow();
  // Always the same run, and played on a clock of its own: it is a minute and a half to the boss.
  await page.addInitScript(() => window.localStorage.setItem('bread-activity-runner-muted', '1'));
  const activity = await openIdleActivity(page);
  await activity.getByRole('button', { name: 'Play a round' }).click();
  const runner = activity.locator('.activity-game-stage .activity-runner');
  const board = runner.locator('.activity-runner-board');
  const startOver = runner.getByRole('button', { name: 'Start over' });
  await expect(runner).toBeFocused();
  await page.clock.install();

  const frame = page.frames().find((candidate) => candidate.url().includes('/activity'));
  await frame?.evaluate((jumps) => {
    // Only now: Next's own dev client cannot do without real ones while it loads.
    Math.random = () => 0.25;
    // Fewer frames to draw, and still two for every sixteenth.
    window.requestAnimationFrame = (callback) => window.setTimeout(() => callback(performance.now()), 40);
    const key = (type: string) => document.querySelector('.activity-runner')?.dispatchEvent(new KeyboardEvent(type, { code: 'Space', bubbles: true }));
    key('keydown');
    key('keyup');
    for (const [from, to] of jumps) {
      window.setTimeout(() => key('keydown'), from * 1000);
      window.setTimeout(() => key('keyup'), to * 1000);
    }
  }, jumpsUntil(0.25 * 2 ** 32, fightStart(0)));
  await expect(runner).toHaveAttribute('data-state', 'running');
  const before = await board.boundingBox();
  await page.clock.runFor(timeAtBeat(fightStart(0)) * 1000);
  await expect(runner).toHaveAttribute('data-state', 'running');
  await page.screenshot({ path: test.info().outputPath('door.png') });

  await page.clock.runFor(16_000);
  await expect(runner).toHaveAttribute('data-state', 'over');
  await expect(runner.getByText("Tap to retry at the boss's door")).toBeVisible();
  await expect(startOver).toBeVisible();
  expect(await board.boundingBox()).toEqual(before);
  await page.screenshot({ path: test.info().outputPath('burnt.png') });

  // A tap or Space goes back to the door, from nothing.
  await page.keyboard.press('Space');
  await expect(runner).toHaveAttribute('data-state', 'running');
  await expect(startOver).toHaveCount(0);
  await page.clock.runFor(1500);
  await page.screenshot({ path: test.info().outputPath('retry.png') });
  await page.clock.runFor(20_000);
  await expect(runner).toHaveAttribute('data-state', 'over');

  // The button goes all the way back, and a run that gets nowhere has no stop to go on from.
  await startOver.click();
  await expect(runner).toHaveAttribute('data-state', 'running');
  await expect(runner).toBeFocused();
  await page.clock.runFor(12_000);
  await expect(runner).toHaveAttribute('data-state', 'over');
  await expect(runner.getByText(/^Burnt!/)).toBeVisible();
  await expect(startOver).toHaveCount(0);
});

test('Breads are won, picked off the shelf and kept', async ({ page }) => {
  await page.addInitScript(() => {
    if (window.localStorage.getItem('bread-activity-runner-record')) return;
    window.localStorage.setItem('bread-activity-runner-record', JSON.stringify({ combo: 25, bosses: 0 }));
  });
  const activity = await openIdleActivity(page);
  await activity.getByRole('button', { name: 'Play a round' }).click();
  const stage = activity.locator('.activity-game-stage');
  const runner = stage.locator('.activity-runner');
  const shelf = stage.getByRole('group', { name: 'Your bread' });
  const open = stage.getByRole('button', { name: 'Choose your bread' });

  // Escape puts the shelf away and leaves the game open.
  const before = await stage.locator('.activity-runner-board').boundingBox();
  await open.click();
  await expect(shelf.getByRole('button')).toHaveCount(6);
  // The secret one says nothing, and nobody hears of the one that is only handed out.
  await expect(shelf.getByRole('button', { name: /\?\?\?/ })).toHaveAttribute('aria-disabled', 'true');
  await expect(shelf.getByText(/Golden|Beta tester/)).toHaveCount(0);
  expect(await stage.locator('.activity-runner-board').boundingBox()).toEqual(before);
  await expect(shelf.getByRole('button', { name: 'Toast', exact: true })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(shelf).toHaveCount(0);
  await expect(runner).toBeFocused();
  await expect(runner).toHaveAttribute('data-state', 'idle');

  // One still to be won says how and stays put.
  await open.click();
  const bagel = shelf.getByRole('button', { name: /Bagel/ });
  await expect(bagel).toContainText('Beat a boss');
  await expect(bagel).toHaveAttribute('aria-disabled', 'true');
  await bagel.click({ force: true });
  await expect(bagel).toHaveAttribute('aria-pressed', 'false');

  await shelf.getByRole('button', { name: 'Buttered' }).click();
  await expect(shelf).toHaveCount(0);
  await expect(runner).toHaveAttribute('data-state', 'idle');
  const frame = page.frames().find((candidate) => candidate.url().includes('/activity'));
  expect(await frame?.evaluate(() => window.localStorage.getItem('bread-activity-runner-bread'))).toBe('butter');

  // Mid-run it pauses first, and the bread is the one that was picked.
  await page.keyboard.press('Space');
  await expect(runner).toHaveAttribute('data-state', 'running');
  await open.click();
  await expect(runner).toHaveAttribute('data-state', 'paused');
  await expect(shelf.getByRole('button', { name: 'Buttered' })).toHaveAttribute('aria-pressed', 'true');
});

test('Breads that go with the account turn up on the shelf and stay chosen', async ({ page }) => {
  const open = async () => {
    const activity = await openIdleActivity(page, ['golden', 'beta']);
    await activity.getByRole('button', { name: 'Play a round' }).click();
    return activity.locator('.activity-game-stage');
  };
  let stage = await open();
  await stage.getByRole('button', { name: 'Choose your bread, new one unlocked' }).click();
  const shelf = stage.getByRole('group', { name: 'Your bread' });
  await expect(shelf.getByRole('button')).toHaveCount(7);
  await expect(shelf.getByRole('button', { name: 'Beta tester' })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('shelf.png') });
  await shelf.getByRole('button', { name: 'Golden' }).click();

  // Seen once, so it is not news again, and still the one that runs.
  stage = await open();
  await stage.getByRole('button', { name: 'Choose your bread', exact: true }).click();
  await expect(stage.getByRole('button', { name: 'Golden' })).toHaveAttribute('aria-pressed', 'true');
});
