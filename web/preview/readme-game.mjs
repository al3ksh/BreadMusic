// Records the runner clip in the README: the game's own engine and renderer, played by a script that
// never misses, drawn frame by frame. Run from web/: node preview/readme-game.mjs (needs ffmpeg)
// With --sheet it only writes a contact sheet to .tmp/readme/ for choosing what to show.
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const root = path.resolve(import.meta.dirname, '../..');
const runner = path.join(root, 'web/components/activity/runner');
const out = path.join(root, '.tmp/readme/game');
const sheet = process.argv.includes('--sheet');

const SEED = 7;
const FPS = 25;
const WIDTH = 320;
const HEIGHT = 168;
const SCALE = 3;
// From one beat to another, each one a shot in the clip.
const SHOTS = [[158.5, 166], [223, 230], [286.5, 294], [338.5, 348]];

const modules = fs.readdirSync(runner).filter((file) => file.endsWith('.ts')).map((file) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(path.join(runner, file), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  return `${JSON.stringify(`./${file.slice(0, -3)}`)}(exports, require) {${outputText}\n}`;
});

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  page.on('pageerror', (error) => console.error(error));
  await page.addScriptTag({ content: `const modules = {${modules.join(',\n')}}; const loaded = {};
    window.load = (name) => { if (!loaded[name]) { loaded[name] = {}; modules[name](loaded[name], load); } return loaded[name]; };` });
  await page.evaluate(({ SEED, WIDTH, HEIGHT, SCALE }) => {
    const engine = window.load('./engine');
    const render = window.load('./render');
    const { isLong } = window.load('./sprites');
    const bread = window.load('./breads').BREADS[0];
    const world = engine.createWorld(SEED);
    const fx = render.createFx();
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH * SCALE;
    canvas.height = HEIGHT * SCALE;
    const ctx = canvas.getContext('2d');
    const seen = new Set();
    const presses = [];
    let releaseAt = Infinity;
    const advance = (dt) => {
      for (const event of world.events) {
        if (seen.has(event.id)) continue;
        seen.add(event.id);
        if (event.type === 'overhead' || event.lift !== undefined) continue;
        const at = engine.timeAtBeat(event.pressBeat);
        presses.push({ at, end: isLong(event.kind) ? engine.timeAtBeat(event.centerBeat + (event.width / 2 + 9) / engine.PX_PER_BEAT) : at + 0.08 });
      }
      const cues = [];
      while (presses.length && presses[0].at <= world.songTime) {
        cues.push(...engine.press(world));
        releaseAt = presses.shift().end;
      }
      if (world.songTime >= releaseAt) {
        engine.release(world);
        releaseAt = Infinity;
      }
      cues.push(...engine.step(world, dt));
      render.applyCues(fx, cues, world, WIDTH, HEIGHT);
      render.updateFx(fx, dt);
    };
    window.advanceTo = (beat) => { while (world.beat < beat) advance(1 / 60); };
    window.frame = (seconds) => {
      for (let part = 0; part < 4; part += 1) advance(seconds / 4);
      ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
      ctx.imageSmoothingEnabled = false;
      render.drawScene(ctx, { world, fx, mode: 'running', width: WIDTH, height: HEIGHT, reducedMotion: false, countdown: 0, far: 0, newBest: false, bread, unlocked: null });
      if (world.over) throw new Error(`Burnt on beat ${world.beat}`);
      return { beat: world.beat, image: canvas.toDataURL('image/png') };
    };
  }, { SEED, WIDTH, HEIGHT, SCALE });

  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  let count = 0;
  const save = (image) => fs.writeFileSync(path.join(out, `${String(count++).padStart(4, '0')}.png`), Buffer.from(image.split(',')[1], 'base64'));
  if (sheet) {
    const [from, to, every] = (process.env.BEATS || '8,360,8').split(',').map(Number);
    for (let beat = from; beat <= to; beat += every) {
      await page.evaluate((next) => window.advanceTo(next), beat);
      save((await page.evaluate(() => window.frame(1 / 60))).image);
    }
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', path.join(out, '%04d.png'), '-vf', 'scale=480:-1,tile=4x12', '-frames:v', '1', path.join(root, '.tmp/readme/game-sheet.png')]);
    console.log(`${count} pictures on the sheet, one every ${every} beats from ${from}.`);
  } else {
    for (const [from, to] of SHOTS) {
      await page.evaluate((next) => window.advanceTo(next), from);
      for (let beat = from; beat < to;) {
        const shot = await page.evaluate((seconds) => window.frame(seconds), 1 / FPS);
        beat = shot.beat;
        save(shot.image);
      }
    }
    const file = path.join(root, 'docs/readme/runner.webp');
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-framerate', String(FPS), '-i', path.join(out, '%04d.png'), '-c:v', 'libwebp_anim', '-lossless', '1', '-compression_level', '6', '-loop', '0', file]);
    console.log(`${count} frames, ${(fs.statSync(file).size / 1e6).toFixed(1)} MB.`);
  }
} finally {
  await browser.close();
}
