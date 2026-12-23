// Records the real Activity (the public demo route) for the README.
// Run from web/ against a running dev server: node preview/readme-activity.mjs
import { chromium } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';

const base = process.env.PREVIEW_URL || 'http://localhost:3000';
const frames = path.resolve('../.tmp/readme/activity');
const output = path.resolve('../docs/readme/activity.webp');
await fs.rm(frames, { recursive: true, force: true });
await fs.mkdir(frames, { recursive: true });
await fs.mkdir(path.dirname(output), { recursive: true });

const SIZE = { width: 1000, height: 580 };
const found = [
  { title: 'The Less I Know The Better', artist: 'Tame Impala', cover: 'less-i-know', duration: '3:36' },
];
// Made-up lines, timed around the demo's starting position.
const lines = ['Turn the room into a chorus', 'Bread keeps everyone in sync', 'Let the next track find us',
  'Pass the aux around the circle', 'Every voice gets a line', 'Nobody has to leave the call',
  'Save the last one for the morning', 'And let it play again'].map((text, index) => ({ time: (94 + index * 2.6) * 1000, text }));

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: SIZE, deviceScaleFactor: 2 });
  page.setDefaultTimeout(8000);
  await page.addInitScript(() => localStorage.setItem('bread_cookie_notice_v1', 'accepted'));
  await page.route('**/demo/api/search', (route) => route.fulfill({ json: { tracks: found, playlist: null } }));
  await page.route('**/demo/api/lyrics**', (route) => route.fulfill({ json: { lyrics: { plainLyrics: lines.map((line) => line.text).join('\n'), lines, instrumental: false, provider: 'lrclib' } } }));
  await page.goto(`${base}/activity/demo`, { waitUntil: 'networkidle' });
  await page.addStyleTag({ content: 'nextjs-portal{display:none!important}' });
  await page.evaluate(() => {
    const cursor = document.createElement('div');
    cursor.id = 'demo-cursor';
    cursor.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24"><path d="M5 2.5v17l4.6-4.2 2.9 6.3 2.8-1.3-2.9-6.1 6.1-.5z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg><i></i>';
    const style = document.createElement('style');
    style.textContent = '::view-transition-group(demo-cursor){animation:none}::view-transition-old(demo-cursor){display:none}::view-transition-new(demo-cursor){animation:none}#demo-cursor{view-transition-name:demo-cursor;position:fixed;left:-5px;top:-2px;z-index:2147483647;pointer-events:none;filter:drop-shadow(0 2px 3px #0007)}#demo-cursor i{position:absolute;left:-9px;top:-11px;width:28px;height:28px;border-radius:50%;border:2px solid #fff;opacity:0}#demo-cursor.press i{animation:demo-press .4s ease-out}@keyframes demo-press{0%{opacity:.9;transform:scale(.3)}100%{opacity:0;transform:scale(1.3)}}';
    document.head.append(style);
    document.body.append(cursor);
    const move = (event) => { cursor.style.transform = `translate(${event.clientX}px,${event.clientY}px)`; };
    for (const name of ['mousemove', 'dragover', 'drag']) window.addEventListener(name, (event) => { if (event.clientX || event.clientY) move(event); }, true);
    window.addEventListener('mousedown', () => { cursor.classList.remove('press'); void cursor.offsetWidth; cursor.classList.add('press'); }, true);
  });

  let at = { x: 720, y: 520 };
  const wait = (ms) => page.waitForTimeout(ms);
  const glide = async (x, y, ms = 420) => {
    const from = at;
    const steps = Math.max(6, Math.round(ms / 20));
    for (let step = 1; step <= steps; step += 1) {
      const t = step / steps;
      const eased = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
      await page.mouse.move(from.x + (x - from.x) * eased, from.y + (y - from.y) * eased);
      await wait(12);
    }
    at = { x, y };
  };
  const centre = async (locator) => {
    const box = await locator.boundingBox();
    if (!box) throw new Error(`Not visible: ${locator}`);
    return [box.x + box.width / 2, box.y + box.height / 2];
  };
  const click = async (locator, ms) => {
    await locator.waitFor();
    await glide(...await centre(locator), ms);
    await wait(90);
    await page.mouse.down();
    await wait(60);
    await page.mouse.up();
  };
  const button = (name) => page.getByRole('button', { name, exact: true }).first();

  await page.mouse.move(at.x, at.y);
  await wait(1200);

  const client = await page.context().newCDPSession(page);
  const shots = [];
  const writes = [];
  client.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    const file = path.join(frames, `${String(shots.length).padStart(5, '0')}.jpg`);
    shots.push({ file, time: metadata.timestamp });
    writes.push(fs.writeFile(file, Buffer.from(data, 'base64')));
    void client.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  await client.send('Page.startScreencast', { format: 'jpeg', quality: 95, maxWidth: SIZE.width * 2, maxHeight: SIZE.height * 2 });
  const mark = (name) => console.log(name, shots.length ? (shots.at(-1).time - shots[0].time).toFixed(1) : 0);

  await wait(1100);
  mark('queue');
  await click(page.getByRole('button', { name: /^Queue/ }).first(), 600);
  await wait(900);
  const rows = page.locator('[draggable="true"]');
  if (await rows.count() > 1) {
    await glide(...await centre(rows.nth(1)), 400);
    await page.mouse.down();
    await wait(150);
    const [x, y] = await centre(rows.nth(0));
    await glide(x, y - 6, 550);
    await wait(150);
    await page.mouse.up();
    await wait(900);
  }
  mark('add');
  await click(button('Add music'), 450);
  const search = page.getByRole('textbox', { name: 'Search for a track' });
  await click(search, 350);
  await page.keyboard.type('tame impala', { delay: 55 });
  await wait(150);
  await page.keyboard.press('Enter');
  await click(button('Add The Less I Know The Better to queue'), 500);
  await wait(900);
  mark('close');
  await click(page.getByRole('button', { name: 'Close panel' }).last(), 450);
  await wait(700);
  mark('karaoke');
  await click(button('Open karaoke'), 500);
  await wait(300);
  await glide(940, 545, 500);
  await wait(6200);
  mark('back');
  await click(button('Back to player'), 500);
  await glide(720, 520, 500);
  await wait(1100);
  mark('end');
  await client.send('Page.stopScreencast');
  await Promise.all(writes);

  // The screencast only sends a frame when something changed, so each one keeps its real length.
  const list = shots.map((shot, index) => {
    const length = Math.max(0.001, (shots[index + 1]?.time ?? shot.time + 0.05) - shot.time);
    return `file '${path.basename(shot.file)}'\nduration ${length.toFixed(4)}`;
  });
  await fs.writeFile(path.join(frames, 'list.txt'), `${list.join('\n')}\n`);
  const result = spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', 'list.txt',
    '-vf', 'fps=20,scale=1200:-2:flags=lanczos', '-c:v', 'libwebp_anim', '-quality', '95', '-compression_level', '4', '-loop', '0', output], { cwd: frames, stdio: 'inherit' });
  if (result.status !== 0) throw new Error('ffmpeg failed');
  console.log(`${shots.length} frames, ${((await fs.stat(output)).size / 1e6).toFixed(2)} MB`);
} finally {
  await browser.close();
}
