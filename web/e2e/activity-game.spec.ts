import { expect, test, type Locator, type Page } from '@playwright/test';
import { fightStart, TICKS_PER_SECOND, timeAtBeat } from '../components/activity/runner/engine';
import { replay } from '../components/activity/runner/replay';
import type { BoardRow, CountedRun, Standings } from '../lib/activity/runnerBoard';
import { mockApi, status, track } from './mockApi';
import { GOOD_RUN, jumpsUntil, playRun } from './runnerPlay';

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

async function startSong(page: Page, more: object = {}) {
  const frame = page.frames().find((candidate) => candidate.url().includes('/activity'));
  await frame?.evaluate((next) => {
    (window as unknown as { __BREAD_TEST_PUSH_STATUS__?: PushStatus }).__BREAD_TEST_PUSH_STATUS__?.(next);
  }, { ...status, currentTrack: track, ...more });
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

test('Escape pauses a run and carries on with it, and never leaves one', async ({ page }) => {
  const activity = await openIdleActivity(page);
  await activity.getByRole('button', { name: 'Play a round' }).click();
  const runner = activity.locator('.activity-game-stage .activity-runner');
  await expect(runner).toBeFocused();
  await page.keyboard.press('Space');
  await expect(runner).toHaveAttribute('data-state', 'running');
  await page.keyboard.press('Escape');
  await expect(runner).toHaveAttribute('data-state', 'paused');
  await page.keyboard.press('Escape');
  await expect(runner).toHaveAttribute('data-state', 'resuming');
  // Also with the focus on one of the game's own buttons.
  await activity.getByRole('button', { name: 'Mute game sound' }).focus();
  await page.keyboard.press('Escape');
  await expect(runner).toHaveAttribute('data-state', 'paused');
  await activity.getByRole('button', { name: 'Back to player' }).click();
  await expect(runner).toHaveCount(0);
});

test('The smallest view shows an empty card, a waiting run or the song', async ({ page }) => {
  const activity = await openIdleActivity(page);
  const full = page.viewportSize()!;
  // What Discord leaves of the Activity in the corner of the screen.
  const corner = { width: 322, height: 182 };
  const shot = (name: string) => page.screenshot({ path: test.info().outputPath(`mini-${name}.png`) });
  const card = activity.locator('.activity-compact-player');

  await expect(card).toBeHidden();
  await page.setViewportSize(corner);
  await expect(card.getByRole('heading', { name: 'Nothing is playing' })).toBeVisible();
  await expect(card.getByText(/ off$/)).toHaveCount(0);
  await page.waitForTimeout(600);
  await shot('idle');

  await page.setViewportSize(full);
  await expect(card).toBeHidden();
  await activity.getByRole('button', { name: 'Play a round' }).click();
  const runner = activity.locator('.activity-game-stage .activity-runner');
  await expect(runner).toBeFocused();
  await page.keyboard.press('Space');
  await expect(runner).toHaveAttribute('data-state', 'running');
  await page.waitForTimeout(1_000);
  // Nobody can play it that small, so the run waits.
  await page.setViewportSize(corner);
  await expect(runner).toHaveAttribute('data-state', 'paused');
  await expect(activity.locator('.activity-mini-words').getByText('Run paused')).toBeVisible();
  await expect(runner.locator('.activity-runner-screen canvas').first()).toBeVisible();
  await expect(runner.locator('.activity-runner-score')).toBeVisible();
  await expect(card).toBeHidden();
  await page.waitForTimeout(300);
  await shot('run');

  await startSong(page, { currentTrack: { ...track, artwork: '/assets/landing-preview/less-i-know.jpg' } });
  await expect(card.getByRole('heading', { name: track.title })).toBeVisible();
  await expect(card.getByText('Run paused')).toBeVisible();
  await expect(runner).toBeHidden();
  await page.waitForTimeout(900);
  await shot('song');

  await startSong(page, {
    currentTrack: { ...track, title: 'A song with a name far too long for the corner of a screen', artwork: '/assets/landing-preview/instant-crush.jpg' },
    paused: true,
    repeatMode: 'queue',
    voteSkip: { votes: 1, requiredVotes: 3 },
  });
  await expect(card.locator('.activity-compact-brand')).toHaveText('Paused');
  await expect(card.getByText('Skip 1/3')).toBeVisible();
  await page.waitForTimeout(300);
  await shot('paused');

  await page.setViewportSize(full);
  await expect(runner).toHaveAttribute('data-state', 'paused');
  await page.keyboard.press('Space');
  await expect(runner).toHaveAttribute('data-state', /resuming|running/);
});

test('The idle cover keeps its left side when it grows under the pointer', async ({ page, isMobile }) => {
  test.skip(isMobile, 'There is no pointer to hover with.');
  for (const width of [820, 1000, 1280]) {
    await page.setViewportSize({ width, height: 640 });
    const activity = await openIdleActivity(page);
    const cover = activity.getByRole('button', { name: 'Play a round' });
    await cover.hover();
    await expect.poll(() => cover.evaluate((el) => el.getAnimations().length)).toBe(0);
    await page.screenshot({ path: test.info().outputPath(`cover-${width}.png`) });
    // A clipped edge cannot be hit either.
    expect(await cover.evaluate((el) => {
      const box = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(box.left + 0.3, box.top + box.height / 2));
    }), `at ${width} px`).toBe(true);
  }
});

test('The toast looks over the idle cover and is gone once a song plays', async ({ page }) => {
  const activity = await openIdleActivity(page);
  const peek = activity.locator('.activity-cover-peek');
  // Everything the canvas shows above the card, which starts 26 picture pixels down.
  const seen = () => peek.evaluate((canvas: HTMLCanvasElement) => {
    const pixels = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, 26).data;
    return pixels.some((value, index) => index % 4 === 3 && value > 0);
  });
  await expect.poll(seen, { intervals: [60], timeout: 15_000 }).toBe(true);
  await expect.poll(seen, { intervals: [60], timeout: 15_000 }).toBe(false);

  await startSong(page);
  await expect(activity.getByRole('button', { name: 'Open karaoke' })).toBeVisible();
  await expect(peek).toHaveCount(0);
});

test('The toast ducks back behind the cover when the mouse leaves', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Phones have no hover');
  const activity = await openIdleActivity(page);
  const cover = activity.getByRole('button', { name: 'Play a round' });
  await cover.hover();
  await page.waitForTimeout(900);
  // How many rows of the toast show above the card, frame by frame, from the moment the mouse leaves.
  const rows = activity.locator('.activity-cover-peek').evaluate((canvas: HTMLCanvasElement) => new Promise<number[]>((resolve) => {
    const seen: number[] = [];
    const look = () => {
      const { data, width } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, 26);
      const first = data.findIndex((value, index) => index % 4 === 3 && value > 0);
      seen.push(first < 0 ? 0 : 26 - Math.floor(first / 4 / width));
      if (seen.at(-1) === 0 || seen.length > 120) resolve(seen);
      else requestAnimationFrame(look);
    };
    canvas.parentElement!.addEventListener('pointerleave', () => requestAnimationFrame(look), { once: true });
  }));
  await page.waitForTimeout(100);
  await page.mouse.move(2, 2);
  const heights = await rows;
  expect(heights.at(-1)).toBe(0);
  expect(new Set(heights).size, heights.join()).toBeGreaterThan(3);
  expect(heights).toEqual([...heights].sort((a, b) => b - a));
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
  await playRun(frame!, fightStart(0));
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

test('A good run in the Activity wins a bread', async ({ page }) => {
  test.slow();
  await page.addInitScript(() => window.localStorage.setItem('bread-activity-runner-muted', '1'));
  const activity = await openIdleActivity(page);
  await activity.getByRole('button', { name: 'Play a round' }).click();
  const runner = activity.locator('.activity-game-stage .activity-runner');
  await expect(runner).toBeFocused();
  await page.clock.install();
  await playRun(page.frames().find((candidate) => candidate.url().includes('/activity'))!, GOOD_RUN);
  await page.clock.runFor((timeAtBeat(GOOD_RUN) + 12) * 1000);
  await expect(runner).toHaveAttribute('data-state', 'over');
  await expect(runner.getByText(/New bread to run as: .*Buttered/)).toBeAttached();
  await expect(runner.getByRole('button', { name: 'Choose your bread, new one unlocked' })).toBeVisible();
  await expect(runner.locator('.activity-runner-trial')).toHaveCount(0);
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

const SEED = 4242;
const NAMES = ['Marta', 'crumbs_of_joy', 'Pumpernickel', 'Olek', 'Someone with a very long display name', 'Ida', 'toastmaster', 'Wiktor', 'baguette.exe', 'Nina', 'Kuba', 'Zosia'];
const BREAD_IDS = ['croissant', 'golden', 'bagel', 'toast', 'butter', 'rye'];
const FACE = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><rect width="8" height="8" fill="#5a5494"/><circle cx="4" cy="3.4" r="1.6" fill="#f0c987"/><path d="M1 8a3 3 0 0 1 6 0" fill="#f0c987"/></svg>')}`;

function boardOf(count: number, me: Partial<BoardRow> | null, nameless = false): Standings {
  const row = (index: number): BoardRow => ({
    rank: index + 1,
    name: nameless && index % 5 === 2 ? null : NAMES[index % NAMES.length],
    avatar: index % 3 === 0 ? FACE : index % 3 === 1 && !(nameless && index % 5 === 2) ? '/api/activity/game/avatar/gone' : null,
    bread: BREAD_IDS[index % BREAD_IDS.length],
    score: Math.round(48_210 / (index + 1) ** 0.7),
    bosses: Math.max(0, 9 - index),
    me: false,
  });
  const rows = Array.from({ length: count }, (_, index) => row(index));
  const mine = me && { ...row((me.rank ?? count + 1) - 1), name: 'Tester', avatar: FACE, bread: 'toast', bosses: 0, me: true, ...me };
  if (mine && mine.rank <= count) rows[mine.rank - 1] = mine;
  return { rows, me: mine, hidden: false, total: Math.max(count, mine?.rank ?? 0) };
}

type SentRun = { run: string; guildId: string | null; from: number | null; inputs: number[]; ticks: number; score: number; bread: string };

type BoardMock = {
  server?: Standings;
  world?: Standings;
  counted?: Partial<CountedRun>;
  /** Answers instead of counting the run. */
  score?: () => { status: number } | null;
  board?: () => { status: number } | null;
};

/** A bot with a leaderboard: it plays every run it is sent again, as the real one does. */
async function mockBoard(page: Page, { server = boardOf(12, { rank: 3 }), world = boardOf(50, { rank: 412 }, true), counted = {}, score, board }: BoardMock) {
  const calls: string[] = [];
  const runs: SentRun[] = [];
  let tickets = 0;
  let hidden = false;
  await page.route('**/api/activity/game/**', async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname.replace('/api/activity/game/', '');
    calls.push(`${route.request().method()} ${path}${url.search}`);
    if (path === 'run') return route.fulfill({ json: { run: `ticket-${++tickets}`, seed: SEED } });
    if (path === 'board') {
      const refused = board?.();
      if (refused) return route.fulfill({ status: refused.status, json: { error: 'No' } });
      const standings = url.searchParams.get('scope') === 'server' ? server : world;
      return route.fulfill({ json: { ...standings, hidden } });
    }
    if (path === 'profile') {
      ({ hidden } = route.request().postDataJSON() as { hidden: boolean });
      return route.fulfill({ json: { hidden } });
    }
    if (path === 'score') {
      const sent = route.request().postDataJSON() as SentRun;
      runs.push(sent);
      const refused = score?.();
      if (refused) return route.fulfill({ status: refused.status, json: { error: 'No' } });
      const result = replay(SEED, sent);
      if (!result.ok || result.score !== sent.score) return route.fulfill({ status: 409, json: { error: 'That run does not add up' } });
      return route.fulfill({ json: { score: result.score, bosses: result.bosses, best: result.score, newBest: true, server: 3, world: 412, earned: 84, balance: 1324, ...counted } });
    }
    return route.fulfill({ status: 404, json: { error: 'Picture unavailable' } });
  });
  return { calls, runs, tickets: () => tickets };
}

async function openRankedGame(page: Page, options: BoardMock = {}) {
  await page.addInitScript(() => window.localStorage.setItem('bread-activity-runner-muted', '1'));
  const activity = await openIdleActivity(page);
  const bot = await mockBoard(page, options);
  await activity.getByRole('button', { name: 'Play a round' }).click();
  const runner = activity.locator('.activity-game-stage .activity-runner');
  await expect(runner).toBeFocused();
  return { activity, bot, runner, ranks: runner.getByRole('region', { name: 'Leaderboard' }), button: runner.locator('.activity-runner-rank') };
}

/** Jumps a few times, then lets it burn. */
async function burn(page: Page, runner: Locator) {
  // A run that just burnt takes no jump for a moment.
  await page.waitForTimeout(500);
  await page.keyboard.press('Space');
  await expect(runner).toHaveAttribute('data-state', 'running');
  for (let jump = 0; jump < 4; jump += 1) {
    await page.waitForTimeout(700);
    await page.keyboard.press('Space');
  }
  await expect(runner).toHaveAttribute('data-state', 'over', { timeout: 30_000 });
}

test('A bread is bought in the shop, worn at once and kept', async ({ page }) => {
  const activity = await openIdleActivity(page);
  const prices: Record<string, number> = { mouldy: 1275, pretzel: 2200, french: 3000, cinnamon: 4000, donut: 4250, pizza: 6000, ghost: 9000, space: 12000, disco: 12750, king: 40000 };
  const bought: unknown[] = [];
  let owned: string[] = [];
  let balance = 3000;
  let refuse = true;
  await page.route('**/api/activity/breads', (route) => route.fulfill({ json: { breads: owned, shop: { balance, prices } } }));
  await page.route('**/api/activity/breads/buy', async (route) => {
    const body = route.request().postDataJSON() as { bread: string; price: number };
    bought.push(body);
    if (refuse) {
      // Midnight came between looking and buying.
      refuse = false;
      prices.pretzel = 1870;
      await route.fulfill({ status: 409, json: { error: 'price' } });
      return;
    }
    owned = [...owned, body.bread];
    balance -= body.price;
    await route.fulfill({ json: { bread: body.bread, shop: { balance, prices } } });
  });

  await activity.getByRole('button', { name: 'Play a round' }).click();
  const stage = activity.locator('.activity-game-stage');
  const open = stage.getByRole('button', { name: 'Choose your bread' });
  await open.click();
  const mine = stage.getByRole('group', { name: 'Your bread' });
  const shop = stage.getByRole('group', { name: 'In the shop' });
  await expect(shop.getByRole('button')).toHaveCount(10);
  await expect(mine.getByRole('button')).toHaveCount(6);
  await expect(stage.getByText('You have 3,000 BREAD')).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('shop.png') });
  const shelf = stage.locator('.activity-runner-shelf');
  expect(await shelf.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(0);
  await shop.getByRole('button', { name: /King/ }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: test.info().outputPath('shop-end.png') });

  // Too dear: says how much is missing and has nothing to press but the way back.
  await shop.getByRole('button', { name: /Space/ }).click();
  await expect(stage.getByText('You are 9,000 BREAD short.', { exact: false })).toBeVisible();
  await expect(stage.getByRole('button', { name: /^Buy for/ })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(shop.getByRole('button', { name: /Space/ })).toBeFocused();

  // Nothing is spent without a second press, nor at a price that was not shown.
  await shop.getByRole('button', { name: 'Pretzel, 2,200 BREAD' }).click();
  await expect(stage.getByRole('button', { name: 'Back', exact: true })).toBeFocused();
  await page.screenshot({ path: test.info().outputPath('buy.png') });
  expect(bought).toEqual([]);
  await stage.getByRole('button', { name: 'Buy for 2,200' }).click();
  await expect(stage.getByRole('alert')).toHaveText('The price just changed. Have another look.');
  await stage.getByRole('button', { name: 'Buy for 1,870' }).click();
  await expect(shelf).toHaveCount(0);
  expect(bought).toEqual([{ bread: 'pretzel', price: 2200 }, { bread: 'pretzel', price: 1870 }]);

  await open.click();
  await expect(mine.getByRole('button', { name: 'Pretzel' })).toHaveAttribute('aria-pressed', 'true');
  await expect(shop.getByRole('button')).toHaveCount(9);
  await expect(stage.getByText('You have 1,130 BREAD')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(shelf).toHaveCount(0);
  await expect(stage).toBeVisible();
});

test('A run is counted by the bot and lands on the leaderboard', async ({ page }) => {
  test.slow();
  const { bot, runner, ranks, button } = await openRankedGame(page);
  await expect(button).toBeVisible();
  const screen = runner.locator('.activity-runner-screen canvas');
  const before = await screen.boundingBox();
  expect(bot.tickets()).toBe(1);

  await burn(page, runner);
  // The bot in the mock plays the run again from the ticket's seed, and only agrees if it is the same one.
  await expect.poll(() => bot.runs.length).toBe(1);
  const [sent] = bot.runs;
  expect(sent).toMatchObject({ run: 'ticket-1', guildId: '123456789012345678', from: null, bread: 'toast' });
  expect(sent.inputs.length).toBeGreaterThan(3);
  expect(replay(SEED, sent)).toMatchObject({ ok: true, score: sent.score });
  // The next ticket was asked for while this run was still going.
  expect(bot.tickets()).toBe(2);

  await expect(ranks.getByRole('heading', { name: 'New best, #3 here!' })).toBeVisible();
  await expect(ranks.getByText('+84 BREAD')).toBeVisible();
  await expect(ranks.getByText('1,324 now')).toBeVisible();
  await expect(runner.getByText(/New best on the leaderboard: number 3 on this server, number 412 everywhere\. You earned 84 BREAD\./)).toBeAttached();
  const tabs = ranks.getByRole('tab');
  await expect(tabs.first()).toHaveAttribute('aria-selected', 'true');
  await expect(tabs.first()).toContainText('This server');
  await expect(ranks.getByRole('listitem')).toHaveCount(12);
  await expect(ranks.getByRole('listitem').nth(2)).toContainText('Tester');
  await expect(ranks.getByRole('listitem').nth(2)).toHaveAttribute('data-me', 'true');
  expect(await screen.boundingBox()).toEqual(before);

  // Touching the leaderboard is not a jump.
  await ranks.getByRole('heading').click();
  await ranks.getByRole('listitem').first().click();
  await tabs.nth(1).click();
  await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
  await expect(ranks.getByRole('listitem')).toHaveCount(51);
  await expect(ranks.getByText('Someone', { exact: true }).first()).toBeVisible();
  // Outside the top, so my own row is the last one, in sight from the start.
  await expect(ranks.getByRole('listitem').last()).toContainText('Tester');
  await expect(ranks.getByRole('listitem').last()).toBeInViewport({ ratio: 0.9 });
  await expect(runner).toHaveAttribute('data-state', 'over');
  expect(await screen.boundingBox()).toEqual(before);

  // The mouse left the keys with the game: Space goes again, on the ticket that was waiting.
  await burn(page, runner);
  await expect.poll(() => bot.runs.length).toBe(2);
  expect(bot.runs[1].run).toBe('ticket-2');

  // Escape puts it away without leaving the game, and by then it waits to be asked for.
  await expect(ranks).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(ranks).toHaveCount(0);
  await expect(runner).toBeFocused();
  await expect(button).toHaveAccessibleName('Leaderboard, you are number 3 on this server');
  await burn(page, runner);
  await expect.poll(() => bot.runs.length).toBe(3);
  await expect(button).toHaveAccessibleName(/number 3/);
  await expect(ranks).toHaveCount(0);
});

test('A run with pauses, a resize and uneven frames is worth the same played again', async ({ page }) => {
  test.slow();
  const { bot, runner } = await openRankedGame(page);
  const frame = page.frames().find((candidate) => candidate.url().includes('/activity'));
  await frame?.evaluate((jumps) => {
    const game = document.querySelector('.activity-game-stage .activity-runner');
    const key = (type: string, code = 'Space') => game?.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
    const next = window.requestAnimationFrame.bind(window);
    // Smooth, then a hitch, then longer than the game makes up for.
    const waits = [0, 0, 7, 0, 23, 0, 0, 41, 3, 0, 68, 0, 11, 0, 0, 130, 0, 5];
    let frames = 0;
    let played = 0;
    let last = 0;
    window.requestAnimationFrame = (callback) => window.setTimeout(() => next((time) => {
      // Plays along on the time the run has had, which stands still while it is paused.
      if (game?.getAttribute('data-state') === 'running') {
        const now = played + Math.min(0.05, (time - last) / 1000);
        for (const [index, [from, to]] of jumps.entries()) {
          if (from >= played && from < now) {
            key('keydown');
            // Twice it is paused right there, off the ground and with the button down.
            if (index === 2 || index === 5) key('keydown', 'KeyP');
          }
          if (to >= played && to < now) key('keyup');
        }
        played = now;
      }
      last = time;
      callback(time);
    }), waits[frames++ % waits.length]);
  }, jumpsUntil(SEED, 44));

  await page.keyboard.press('Space');
  await expect(runner).toHaveAttribute('data-state', 'running');
  const size = page.viewportSize()!;
  for (const viewport of [{ width: size.height, height: size.width }, size]) {
    await expect(runner).toHaveAttribute('data-state', 'paused', { timeout: 40_000 });
    await page.keyboard.up('Space');
    // Turned on its side while it waits, and back the second time.
    await page.setViewportSize(viewport);
    await page.waitForTimeout(400);
    await page.keyboard.press('Space');
    await expect(runner).toHaveAttribute('data-state', 'running');
  }
  // And once more without stopping for it.
  await page.waitForTimeout(1_500);
  await page.setViewportSize({ width: size.width - 40, height: size.height - 60 });
  await expect(runner).toHaveAttribute('data-state', 'over', { timeout: 60_000 });

  await expect.poll(() => bot.runs.length).toBe(1);
  const [sent] = bot.runs;
  const again = replay(SEED, sent);
  expect(again).toMatchObject({ ok: true, score: sent.score });
  expect(sent.score).toBeGreaterThan(40);
  expect(sent.ticks).toBeGreaterThan(10 * TICKS_PER_SECOND);
  await expect(runner.getByText(/New best on the leaderboard/)).toBeAttached();
});

test('The leaderboard opens from the game and keeps a name from other servers', async ({ page }) => {
  const { bot, runner, ranks, button } = await openRankedGame(page);
  await page.keyboard.press('Space');
  await expect(runner).toHaveAttribute('data-state', 'running');
  if (await button.isVisible()) {
    await button.click();
    await expect(runner).toHaveAttribute('data-state', 'paused');
  } else {
    // No room for the button by the score of a run on a phone.
    await page.keyboard.press('KeyP');
    await button.click();
  }
  await expect(ranks.getByRole('heading', { name: 'Best runs' })).toBeVisible();
  await expect(ranks.getByText('12 breads have burnt so far')).toBeVisible();
  await ranks.getByRole('button', { name: 'Close the leaderboard' }).click();
  await expect(ranks).toHaveCount(0);
  await expect(runner).toHaveAttribute('data-state', 'paused');

  // From the keyboard the focus goes along, and the arrows change tabs.
  await button.focus();
  await page.keyboard.press('Enter');
  await expect(ranks.getByRole('tab', { name: /This server/ })).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(ranks.getByRole('tab', { name: /Everywhere/ })).toBeFocused();
  await expect(ranks.getByRole('tab', { name: /Everywhere/ })).toHaveAttribute('aria-selected', 'true');
  await expect(ranks.getByRole('tabpanel', { name: /Everywhere/ })).toBeVisible();

  const name = ranks.getByRole('switch', { name: 'Show my name to other servers' });
  await expect(name).toHaveAttribute('aria-checked', 'true');
  await name.click();
  await expect(name).toHaveAttribute('aria-checked', 'false');
  await expect(ranks.getByText('They see your score as Someone.')).toBeVisible();
  await expect.poll(() => bot.calls.filter((call) => call === 'PUT profile').length).toBe(1);
  await expect.poll(() => bot.calls.filter((call) => call === 'GET board?scope=world').length).toBe(2);
  await expect(name).toHaveAttribute('aria-checked', 'false');
  await expect(runner).toHaveAttribute('data-state', 'paused');

  await page.keyboard.press('Escape');
  await expect(ranks).toHaveCount(0);
  await expect(runner).toBeFocused();
  await page.keyboard.press('Space');
  await expect(runner).toHaveAttribute('data-state', /resuming|running/);
});

test('A run that is not counted, or a bot that is busy, does not stand in the way', async ({ page }) => {
  test.slow();
  let score: number | null = 409;
  let board: number | null = 500;
  const { bot, runner, ranks, button } = await openRankedGame(page, {
    server: boardOf(0, null),
    counted: { newBest: false, best: 2310, earned: 0, balance: 1240 },
    score: () => (score ? { status: score } : null),
    board: () => (board ? { status: board } : null),
  });
  await burn(page, runner);
  if (!(await ranks.isVisible())) await button.click();
  await expect(ranks.getByText('This run was not counted', { exact: true })).toBeVisible();
  await expect(ranks.getByText('The board did not load')).toBeVisible();
  expect(bot.runs).toHaveLength(1);
  board = null;
  await ranks.getByRole('button', { name: 'Try again' }).click();
  await expect(ranks.getByText('Nobody has burnt here yet')).toBeVisible();

  // Too busy the first time leaves the ticket good, so the same run is sent once more.
  score = 503;
  await burn(page, runner);
  await expect.poll(() => bot.runs.length).toBe(2);
  score = null;
  await expect.poll(() => bot.runs.length, { timeout: 8_000 }).toBe(3);
  expect(bot.runs[2]).toEqual(bot.runs[1]);
  if (!(await ranks.isVisible())) await button.click();
  await expect(ranks.getByRole('heading', { name: 'You are #3 here' })).toBeVisible();
  await expect(ranks.getByText('your best is 2,310')).toBeVisible();
  // Nothing earned, nothing said.
  await expect(runner.getByText(/BREAD/)).toHaveCount(0);
  await page.keyboard.press('Space');
  await expect(runner).toHaveAttribute('data-state', 'running');
});

test('Without a ticket there is no sign of a leaderboard', async ({ page }) => {
  const activity = await openIdleActivity(page);
  const calls: string[] = [];
  await page.route('**/api/activity/game/**', (route) => {
    calls.push(new URL(route.request().url()).pathname);
    return route.fulfill({ status: 503, json: { error: 'No' } });
  });
  await activity.getByRole('button', { name: 'Play a round' }).click();
  const runner = activity.locator('.activity-game-stage .activity-runner');
  await expect(runner).toBeFocused();
  await burn(page, runner);
  await expect(runner.getByText(/Burnt!/)).toBeVisible();
  await expect(runner.locator('.activity-runner-rank, .runner-ranks')).toHaveCount(0);
  expect(new Set(calls)).toEqual(new Set(['/api/activity/game/run']));
});

test('The outage screen plays on without asking for a leaderboard', async ({ page }) => {
  await mockApi(page);
  const { calls } = await mockBoard(page, {});
  await page.route('**/api/activity/config', (route) => route.fulfill({ status: 500, body: 'Internal Server Error' }));
  await page.route('**/api/healthz', (route) => route.fulfill({ status: 500, body: 'Internal Server Error' }));
  await page.goto('/activity?frame_id=test&instance_id=test&platform=desktop');
  const runner = page.locator('.activity-outage .activity-runner');
  await expect(runner).toHaveAttribute('data-state', 'idle', { timeout: 30_000 });
  await runner.click();
  await expect(runner).toHaveAttribute('data-state', 'over', { timeout: 30_000 });
  await expect(runner.locator('.activity-runner-rank, .runner-ranks')).toHaveCount(0);
  expect(calls).toEqual([]);
});
