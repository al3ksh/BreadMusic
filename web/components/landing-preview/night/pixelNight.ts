// The night after it runs out of resolution: the same sky, staff and equaliser on a tiny canvas,
// drawn the way the runner in the Activity is. The staff has become the road and the equaliser the town.

import { bayer, hash } from '@/components/activity/runner/backdrop';
import { breadSprite, DEFAULT_BREAD } from '@/components/activity/runner/breads';
import { drawOutlined, drawSprite, drawText, NOTE, OBSTACLE_SPRITES, TOAST_HEIGHT, TOAST_WIDTH, type ObstacleKind } from '@/components/activity/runner/sprites';
import { clamp, lerp, loudness, type Look } from './scenes';

type Ctx = CanvasRenderingContext2D;

const BANDS = 11;
const SPEED = 64;
const LEAP = 176;
const GRAVITY = 620;
const IN_THE_WAY: ObstacleKind[] = ['knife', 'toaster', 'eq', 'knives', 'toaster', 'eq'];
const ROAD = ['#ffb84f', '#6f4a9c', '#573a86', '#432c70', '#33215a'];
const BLOCK = 6;

export function smallCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  return [canvas, canvas.getContext('2d', { willReadFrequently: true })!] as const;
}

let sky: { key: string; canvas: HTMLCanvasElement; ctx: Ctx } | null = null;

/** The sky in a handful of colours, dithered from one to the next. Kept until its colours really change. */
function paintSky(ctx: Ctx, width: number, height: number, look: Look) {
  const key = `${width}x${height}:${look.sky.flat().map((part) => part >> 2).join()}`;
  if (sky?.key !== key) {
    if (sky?.canvas.width !== width || sky.canvas.height !== height) {
      const [canvas, context] = smallCanvas(width, height);
      sky = { key, canvas, ctx: context };
    }
    sky.key = key;
    const image = sky.ctx.createImageData(width, height);
    const pixels = new Uint32Array(image.data.buffer);
    const colours = Array.from({ length: BANDS }, (_, band) => {
      const at = (band / (BANDS - 1)) * 2;
      const [from, to] = at < 1 ? [look.sky[0], look.sky[1]] : [look.sky[1], look.sky[2]];
      const [r, g, b] = from.map((part, channel) => Math.round(lerp(part, to[channel], at < 1 ? at : at - 1)));
      return (255 << 24 | b << 16 | g << 8 | r) >>> 0;
    });
    for (let y = 0; y < height; y += 1) {
      const place = (y / height) * (BANDS - 1);
      const band = Math.floor(place);
      for (let x = 0; x < width; x += 1) pixels[y * width + x] = colours[Math.min(BANDS - 1, place - band > bayer(x, y) ? band + 1 : band)];
    }
    sky.ctx.putImageData(image, 0, 0);
  }
  ctx.drawImage(sky.canvas, 0, 0);
}

let moon: HTMLCanvasElement | null = null;

function moonSprite() {
  if (moon) return moon;
  const radius = 11;
  const [canvas, ctx] = smallCanvas(radius * 2 + 9, radius * 2 + 9);
  const middle = radius + 4;
  for (let y = 0; y < canvas.height; y += 1) for (let x = 0; x < canvas.width; x += 1) {
    const out = Math.hypot(x - middle, y - middle);
    const bite = Math.hypot(x - middle - 7, y - middle + 4);
    if (out <= radius && bite > radius - 1.5) ctx.fillStyle = out > radius - 2.2 && x < middle - 2 ? '#fff6e2' : bayer(x, y) > 0.8 ? '#cfc3ea' : '#e6dcf5';
    else if (out > radius && out < radius + 3.6 && bayer(x, y) > 0.72 + (out - radius) * 0.06) ctx.fillStyle = 'rgba(230, 220, 245, .35)';
    else continue;
    ctx.fillRect(x, y, 1, 1);
  }
  moon = canvas;
  return canvas;
}

type Thing = { kind: ObstacleKind; x: number; lift: number; push: number; hit: boolean };
type Loose = { x: number; y: number; vx: number; vy: number; left: number; colour: string };

/** The run along the bottom. It looks after itself, and whoever taps gets to jump early. */
export class Run {
  height = 0;
  pace = 0;
  travelled = 0;
  notes = 0;
  private things: Thing[] = [];
  private tunes: { x: number; up: number }[] = [];
  private loose: Loose[] = [];
  private next = 90;
  private count = 0;
  private said: { text: string; left: number } | null = null;

  jump(strength = 1) {
    if (this.height > 0.5) return false;
    this.pace = LEAP * strength;
    this.height = 0.6;
    return true;
  }

  burst(x: number, y: number, count: number, colours = ['#a8622a', '#d38c45', '#f0c27a', '#fde2a6']) {
    for (let index = 0; index < count; index += 1) {
      this.loose.push({ x, y, vx: (Math.random() - 0.5) * 70, vy: -30 - Math.random() * 70, left: 0.5 + Math.random() * 0.4, colour: colours[index % colours.length] });
    }
  }

  step(seconds: number, width: number, at: number) {
    const moved = SPEED * seconds;
    this.travelled += moved;
    this.next -= moved;
    if (this.next <= 0) {
      this.count += 1;
      const kind = IN_THE_WAY[this.count % IN_THE_WAY.length];
      const x = width + 10;
      this.things.push({ kind, x, lift: 0, push: 0, hit: false });
      const middle = x + OBSTACLE_SPRITES[kind].width / 2;
      for (const [dx, up] of [[-13, 19], [0, 25], [13, 19]]) this.tunes.push({ x: middle + dx, up });
      this.next = 100 + hash(this.count) * 90;
    }
    for (const thing of this.things) {
      thing.x -= moved;
      if (thing.hit) {
        thing.push -= GRAVITY * seconds;
        thing.lift += thing.push * seconds;
        thing.x += moved * 2.4;
        continue;
      }
      const image = OBSTACLE_SPRITES[thing.kind];
      const gap = thing.x - (at + TOAST_WIDTH);
      if (gap < 5 && gap > 0) this.jump();
      if (gap < -2 && thing.x + image.width > at + 2 && this.height < image.height - 4) {
        thing.hit = true;
        thing.push = 190;
        this.burst(thing.x, -8, 8);
        this.jump(0.7);
        this.said = { text: 'OW', left: 0.8 };
      }
    }
    this.things = this.things.filter((thing) => thing.x > -30 && thing.lift > -200);
    this.tunes = this.tunes.filter((tune) => {
      tune.x -= moved;
      const near = Math.abs(tune.x - (at + TOAST_WIDTH / 2)) < 9 && Math.abs(tune.up - (this.height + TOAST_HEIGHT / 2)) < 11;
      if (near) {
        this.notes += 1;
        this.burst(tune.x, -tune.up, 3, ['#ffd84d', '#fff2a8', '#ece9ff']);
        if (this.notes % 25 === 0) this.said = { text: `${this.notes}!`, left: 1.2 };
      }
      return !near && tune.x > -10;
    });
    if (this.height > 0 || this.pace > 0) {
      this.pace -= GRAVITY * seconds;
      this.height += this.pace * seconds;
      if (this.height <= 0) {
        this.height = 0;
        this.pace = 0;
        this.burst(at + 5, -1, 3);
      }
    }
    this.loose = this.loose.filter((crumb) => {
      crumb.left -= seconds;
      crumb.vy += 260 * seconds;
      crumb.x += (crumb.vx - SPEED * 0.4) * seconds;
      crumb.y = Math.min(0, crumb.y + crumb.vy * seconds);
      return crumb.left > 0;
    });
    if (this.said && (this.said.left -= seconds) <= 0) this.said = null;
  }

  clear() {
    this.things = [];
    this.tunes = [];
    this.loose = [];
    this.next = 90;
    this.said = null;
  }

  draw(ctx: Ctx, ground: number, at: number, time: number) {
    for (const thing of this.things) {
      const image = OBSTACLE_SPRITES[thing.kind];
      drawOutlined(ctx, image, thing.x, ground - image.height - thing.lift);
    }
    for (const tune of this.tunes) drawSprite(ctx, NOTE, tune.x - 3, ground - tune.up - 3 + Math.round(Math.sin(time * 5 + tune.x * 0.05)));
    for (const crumb of this.loose) {
      ctx.fillStyle = crumb.colour;
      ctx.fillRect(Math.round(crumb.x), Math.round(ground + crumb.y - 1), 1, 1);
    }
    ctx.fillStyle = 'rgba(8, 5, 26, .45)';
    ctx.fillRect(Math.round(at) + 2, ground, 8, 1);
    const pose = this.height > 0 ? 'jump' : Math.floor(this.travelled / 7) % 2 ? 'runA' : 'runB';
    const bread = breadSprite(DEFAULT_BREAD, pose, { mood: this.height > 0 ? 'happy' : 'calm', blink: time % 3.4 < 0.12 });
    drawOutlined(ctx, bread, at, ground - bread.height - this.height);
    if (this.said) drawText(ctx, this.said.text, at + TOAST_WIDTH + 2, ground - this.height - TOAST_HEIGHT - 5, '#ffe680');
  }
}

export type PixelFrame = {
  width: number;
  height: number;
  /** CSS pixels to a cell. */
  cell: number;
  time: number;
  look: Look;
  /** How far the staff has settled into a road, 0 to 1. */
  ground: number;
  groundRow: number;
  stars: { x: number; y: number; size: number; phase: number; clear: number }[];
  shots: { x: number; y: number; vx: number; vy: number; left: number }[];
  staffAt: (line: number, x: number) => number;
  lit: (x: number) => number;
  riders: { x: number; line: number; hop: number }[];
  travelled: number;
  moonTurn: number;
};

export function drawPixelNight(ctx: Ctx, frame: PixelFrame) {
  const { width, height, cell, time, look, ground, groundRow } = frame;
  ctx.imageSmoothingEnabled = false;
  paintSky(ctx, width, height, look);

  for (const star of frame.stars) {
    // Half a star would be a grey dot, so near small text it is there or it is not.
    if (star.clear < 0.5) continue;
    const glow = 0.35 + 0.65 * Math.abs(Math.sin(time * 0.8 + star.phase));
    const x = Math.round(star.x / cell);
    const y = Math.round(star.y / cell);
    ctx.globalAlpha = look.stars * (glow > 0.6 ? 1 : 0.5);
    ctx.fillStyle = '#fff3d6';
    ctx.fillRect(x, y, 1, 1);
    if (star.size > 1.9 && glow > 0.88) {
      ctx.globalAlpha = look.stars * 0.5;
      ctx.fillRect(x - 1, y, 3, 1);
      ctx.fillRect(x, y - 1, 1, 3);
    }
  }
  ctx.globalAlpha = look.moon;
  const disc = moonSprite();
  ctx.drawImage(disc, Math.round(look.moonX * width - disc.width / 2), Math.round(look.moonY * height - disc.height / 2 + Math.sin(frame.moonTurn) * 5));
  ctx.globalAlpha = 1;
  for (const shot of frame.shots) {
    for (let index = 0; index < 9; index += 1) {
      ctx.globalAlpha = clamp(shot.left * 2) * (1 - index / 9);
      ctx.fillStyle = index ? '#ffd58a' : '#fff';
      ctx.fillRect(Math.round((shot.x - shot.vx * index * 0.012) / cell), Math.round((shot.y - shot.vy * index * 0.012) / cell), 1, 1);
    }
  }
  ctx.globalAlpha = 1;

  // The equaliser, a column at a time turning into the town.
  for (const [layer, wide, tall, colour, window, slide] of [[0, 13, 0.3, '#2c2067', '#8d6ab8', 0.1], [1, 17, 0.2, '#1b1448', '#ffb84f', 0.28]] as const) {
    const moved = frame.travelled * slide;
    const first = Math.floor(moved / wide);
    for (let column = first; column <= first + Math.ceil(width / wide) + 1; column += 1) {
      const left = Math.round(column * wide - moved);
      const kind = hash(column * 3.7 + layer * 91);
      const built = kind < ground * 1.1;
      const level = loudness(((column * 0.137) % 1 + 1) % 1, time);
      const base = lerp(height, groundRow, ground);
      const rows = Math.round((built ? 0.35 + hash(column * 1.9 + layer * 7) * 0.65 : level) * tall * height * look.meter);
      const top = Math.round(base - rows);
      ctx.fillStyle = colour;
      if (!built) {
        for (let y = Math.round(base) - 4; y > top; y -= 5) ctx.fillRect(left, y, wide - 3, 4);
        continue;
      }
      ctx.fillRect(left, top, wide - 2, height - top);
      if (kind > 0.5) ctx.fillRect(left + 3, top - 3, 4, 3);
      if (kind < 0.25) ctx.fillRect(left + 5, top - 7, 1, 7);
      ctx.fillStyle = window;
      for (let y = top + 3; y < base - 3; y += 5) for (let x = 2; x < wide - 5; x += 4) {
        const seed = hash(column * 13 + y * 0.71 + x * 5.3 + layer);
        // Some windows keep time with the music.
        const on = seed > 0.82 || (seed > 0.68 && level > 0.55);
        if (!on) continue;
        ctx.globalAlpha = layer ? 0.9 : 0.5;
        ctx.fillRect(left + x, y, 2, 2);
      }
      ctx.globalAlpha = 1;
    }
  }

  if (ground > 0) {
    ctx.fillStyle = '#150f38';
    const reach = Math.round(width * clamp(ground * 1.25));
    for (let x = 0; x < reach; x += 1) {
      const y = Math.round(frame.staffAt(0, x * cell) / cell);
      ctx.fillRect(x, y, 1, height - y);
    }
  }
  for (let line = 4; line >= 0; line -= 1) {
    for (let x = 0; x < width; x += 1) {
      const y = Math.round(frame.staffAt(line, x * cell) / cell);
      const paved = x / width < ground * 1.25;
      const bright = frame.lit(x * cell);
      ctx.globalAlpha = paved ? 1 : look.staff * (bright > bayer(x, y) ? 1 : 0.42);
      ctx.fillStyle = paved ? ROAD[line] : bright > bayer(x, y) ? '#ffc76b' : '#c9a98a';
      if (paved && line && hash(Math.floor((x + frame.travelled) / 9) + line * 17) < 0.3) continue;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  ctx.globalAlpha = look.notes * (1 - ground);
  if (ctx.globalAlpha > 0.02) {
    for (const rider of frame.riders) drawSprite(ctx, NOTE, rider.x / cell - 3, (frame.staffAt(rider.line, rider.x) - rider.hop) / cell - 6);
  }
  ctx.globalAlpha = 1;
}

let mask: { cols: number; rows: number; seeds: Float32Array; whole: Ctx; coarse: Ctx; flash: Ctx; tiny: Ctx } | null = null;
const FLASH = [[255, 184, 79], [255, 243, 214], [122, 92, 255]];

/**
 * Leaves only the squares the change has reached, from the bottom up. A square arrives as one flat
 * colour, breaks into a few, and only then shows what is in it.
 */
export function dissolve(ctx: Ctx, width: number, height: number, front: number) {
  const cols = Math.ceil(width / BLOCK);
  const rows = Math.ceil(height / BLOCK);
  if (!mask || mask.cols !== cols || mask.rows !== rows) {
    const layer = () => smallCanvas(cols, rows)[1];
    const seeds = Float32Array.from({ length: cols * rows }, (_, at) => hash((at % cols) * 31.7 + Math.floor(at / cols) * 57.3));
    mask = { cols, rows, seeds, whole: layer(), coarse: layer(), flash: layer(), tiny: layer() };
  }
  const images = [mask.whole, mask.coarse, mask.flash].map((layer) => layer.createImageData(cols, rows));
  for (let row = 0; row < rows; row += 1) for (let col = 0; col < cols; col += 1) {
    const seed = mask.seeds[row * cols + col];
    const past = front * 1.16 - (seed * 0.36 + (1 - (row + 1) / rows) * 0.64);
    const at = (row * cols + col) * 4;
    if (past <= 0) continue;
    images[0].data[at + 3] = 255;
    if (past < 0.15) images[1].data[at + 3] = 255;
    if (past < 0.035 && seed > 0.35) images[2].data.set([...FLASH[Math.floor(seed * 97) % 3], 255], at);
  }
  const place = (layer: Ctx) => ctx.drawImage(layer.canvas, 0, 0, cols * BLOCK, rows * BLOCK);
  mask.tiny.globalCompositeOperation = 'source-over';
  mask.tiny.imageSmoothingEnabled = true;
  mask.tiny.drawImage(ctx.canvas, 0, 0, cols * BLOCK, rows * BLOCK, 0, 0, cols, rows);
  mask.whole.putImageData(images[0], 0, 0);
  mask.coarse.putImageData(images[1], 0, 0);
  mask.flash.putImageData(images[2], 0, 0);
  mask.tiny.globalCompositeOperation = 'destination-in';
  mask.tiny.drawImage(mask.coarse.canvas, 0, 0);
  ctx.imageSmoothingEnabled = false;
  place(mask.tiny);
  place(mask.flash);
  ctx.globalCompositeOperation = 'destination-in';
  place(mask.whole);
  ctx.globalCompositeOperation = 'source-over';
}
