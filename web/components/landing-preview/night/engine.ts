// One night behind the whole landing. A single canvas follows the scroll through the scenes in
// scenes.ts: the staff, the moon and the slice all travel on, nothing is cut. In the sweep the same
// night is drawn a second time on a tiny canvas (pixelNight.ts) and takes over square by square.

import { scatterCrumbs } from '../breadCatch';
import { hash } from '@/components/activity/runner/backdrop';
import { isStill, onMotionChange } from './motion';
import { dissolve, drawPixelNight, Run, smallCanvas } from './pixelNight';
import { blend, clamp, lerp, lookOf, loudness, smooth, type Look, type SceneId } from './scenes';

const NOTE = 'M0 0a7.5 5.8-18 1 1-3.4-4.9V-33q1 9 9 13t7 14q-3-10-12.6-12z';
const PAIR = 'M0 0a7 5.4-18 1 1-3.2-4.6V-32l25-5V-5a7 5.4-18 1 1-3.2-4.6V-26l-18.6 3.8z';
const MOON = 'M688 62a42 42 0 1 0 38 62a36 36 0 0 1-38-62z';
const INTERACTIVE = 'a, button, input, select, textarea, summary, label, iframe, dialog, img, [role="tab"], [role="slider"], [data-solid]';

/** How far a held slice is from done, by when it was picked up. */
const TOASTING_MS = 1300;

type Mark = { id: SceneId; top: number; height: number };
type Box = { left: number; right: number; top: number; bottom: number };
type Shot = { x: number; y: number; vx: number; vy: number; left: number };

/** Stars go out behind small text, where they read as stray dots and accents. */
function clearOf(words: Box[], x: number, y: number) {
  let clear = 1;
  for (const box of words) {
    const away = Math.max(box.left - x, x - box.right, box.top - y, y - box.bottom);
    clear = Math.min(clear, clamp((away - 3) / 14));
  }
  return clear;
}

export function startNight(canvas: HTMLCanvasElement, root: HTMLElement) {
  const ctx = canvas.getContext('2d')!;
  const main = root;
  let width = 0;
  let height = 0;
  let scale = 1;
  let cell = 5;
  let small = smallCanvas(1, 1);
  let narrow = false;
  let marks: Mark[] = [];
  let words: Box[] = [];
  let readout: HTMLElement | null = null;
  let frame = 0;
  let last = 0;
  let time = 14;
  let still = isStill();
  let busyUntil = 0;
  let scrollY = window.scrollY;
  let stir = 0;
  let running = false;
  let stopped = false;
  // Gives up sharpness rather than smoothness where the device cannot keep up with both.
  let sharpness = 1.5;
  let slow = 0;

  const pointer = { x: -1, y: -1, dx: 0, dy: 0 };
  const plucks = Array.from({ length: 5 }, () => ({ x: 0, force: 0, age: 9 }));
  const run = new Run();
  const slice = { x: 0, y: 0, half: 0, hop: 0, pace: 0, spin: 0, whirl: 0, brown: 0, heldAt: 0, seen: 0 };
  const moon = { x: 0, y: 0, radius: 1, whirl: 0, turn: 0 };
  let shots: Shot[] = [];
  let nextShot = 5;

  const note = new Path2D(NOTE);
  const pair = new Path2D(PAIR);
  const crescent = new Path2D(MOON);
  const stars = Array.from({ length: 110 }, (_, index) => ({
    across: hash(index + 1), down: hash(index * 2.3 + 40), size: 0.8 + hash(index * 1.7 + 9) ** 3 * 2, depth: 0.02 + hash(index * 3.1) * 0.07, phase: hash(index * 5.7) * 7, x: 0, y: 0, clear: 1,
  }));

  const image = new Image();
  const toasted = smallCanvas(1, 1);
  image.onload = () => {
    toasted[0].width = image.naturalWidth;
    toasted[0].height = image.naturalHeight;
    toasted[1].drawImage(image, 0, 0);
    toasted[1].globalCompositeOperation = 'source-atop';
    toasted[1].fillStyle = 'rgba(74, 32, 8, .72)';
    toasted[1].fillRect(0, 0, image.naturalWidth, image.naturalHeight);
    busyUntil = performance.now() + 900;
    if (still) redraw();
  };
  image.src = '/assets/bread-slice.webp';

  // ---- Where we are -----------------------------------------------------------------------

  function measure() {
    marks = [...main.querySelectorAll<HTMLElement>('[data-scene]')].map((element) => {
      const box = element.getBoundingClientRect();
      return { id: element.dataset.scene as SceneId, top: box.top + window.scrollY, height: box.height };
    }).sort((first, second) => first.top - second.top);
    words = [...main.querySelectorAll<HTMLElement>('header a, p, h2, summary')].map((element) => {
      const box = element.getBoundingClientRect();
      return { left: box.left, right: box.right, top: box.top + window.scrollY, bottom: box.bottom + window.scrollY };
    }).filter((box) => box.right > box.left);
    readout = main.querySelector<HTMLElement>('[data-resolution]');
  }

  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    narrow = width < 760;
    scale = Math.min(devicePixelRatio || 1, sharpness);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    cell = Math.max(3, Math.round((narrow ? 4 : clamp(Math.round(width / 250), 5, 8)) * scale)) / scale;
    small = smallCanvas(Math.ceil(width / cell), Math.ceil(height / cell));
    measure();
    redraw();
  }

  function whereAreWe() {
    let look = lookOf(marks[0]?.id ?? 'hero', narrow);
    let leaving = 0;
    for (let index = 1; index < marks.length; index += 1) {
      const mark = marks[index];
      // Morning waits until the questions are out of the way.
      const early = mark.id === 'dawn' ? 0.62 : 0.95;
      let at = smooth((scrollY + height * early - mark.top) / (height * (early - 0.25)));
      if (still) at = at > 0.5 ? 1 : 0;
      look = blend(look, lookOf(mark.id, narrow), at);
      if (mark.id === 'questions') leaving = clamp((scrollY + height * 0.8 - mark.top) / (height * 0.7));
    }
    const sweep = marks.find((mark) => mark.id === 'sweep');
    const through = sweep ? clamp((scrollY - sweep.top) / Math.max(1, sweep.height - height)) : 0;
    let front = clamp((through - 0.06) / 0.5);
    if (still) { front = through > 0.3 ? 1 : 0; leaving = leaving > 0.5 ? 1 : 0; }
    return {
      look,
      front: Math.min(front, 1 - leaving),
      ground: (still ? front : smooth((through - 0.3) / 0.3)) * (1 - smooth(leaving * 1.3)),
      landing: still ? front : smooth((through - 0.44) / 0.24),
      leaving,
      road: narrow ? 0.84 : 0.87,
    };
  }

  // ---- The staff --------------------------------------------------------------------------

  let now = whereAreWe();

  function staffAt(line: number, x: number) {
    const { look, ground, road } = now;
    const along = narrow ? 210 : 330;
    const gap = clamp(height * 0.03, 15, 27);
    const spread = gap * (1.05 + 0.4 * Math.sin(x / (along * 1.9) + time * 0.13 + 1));
    const swing = look.swing * height;
    let y = look.staffY * height + (line - 2) * spread
      + swing * (Math.sin(x / along - time * 0.34 + line * 0.07) * 0.72 + Math.sin(x / (along * 0.47) + time * 0.2 + line * 0.16) * 0.24)
      + stir * 13 * Math.sin(x / 46 - time * 9 + line * 0.9);
    const pluck = plucks[line];
    if (pluck.age < 2.4) y += pluck.force * Math.exp(-pluck.age * 2.3) * Math.cos(pluck.age * 34) * Math.exp(-(((x - pluck.x) / 150) ** 2));
    if (ground <= 0) return y;
    return lerp(y, Math.round(road * height / cell) * cell + line * 3 * cell, ground);
  }

  const litFrom = () => ((time * 0.075) % 1.5) * width - width * 0.25;
  const litAt = (x: number) => clamp(1 - Math.abs(x - litFrom()) / (width * 0.3));

  const riders = Array.from({ length: 10 }, (_, index) => ({ line: [0, 3, 1, 4, 2, 0, 3, 2, 4, 1][index], from: hash(index * 7 + 2), speed: 0.018 + hash(index * 3 + 5) * 0.014, pair: index % 3 === 1, warm: index % 2 === 0 }));
  function ridersNow() {
    return riders.slice(0, narrow ? 5 : 10).map((rider) => ({
      ...rider,
      x: (((rider.from + time * rider.speed) % 1.16) - 0.08) * width,
      hop: loudness(rider.from, time) * 7,
    }));
  }

  // ---- Drawing ----------------------------------------------------------------------------

  function drawSmooth() {
    const { look } = now;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.globalAlpha = 1;
    const colours = look.sky.map((stop) => `rgb(${stop.map(Math.round).join()})`);
    const sky = ctx.createLinearGradient(0, 0, width * 0.16, height);
    sky.addColorStop(0, colours[0]);
    sky.addColorStop(0.55, colours[1]);
    sky.addColorStop(1, colours[2]);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = '#fff3d6';
    for (const star of stars) {
      if (star.clear <= 0) continue;
      ctx.globalAlpha = star.clear * look.stars * (0.25 + 0.65 * Math.abs(Math.sin(time * 0.6 + star.phase)));
      ctx.beginPath();
      ctx.arc(star.x, star.y, star.size, 0, 7);
      ctx.fill();
    }
    for (const shot of shots) {
      const tail = ctx.createLinearGradient(shot.x, shot.y, shot.x - shot.vx * 0.16, shot.y - shot.vy * 0.16);
      tail.addColorStop(0, '#fff6e2');
      tail.addColorStop(1, 'rgba(255, 184, 79, 0)');
      ctx.globalAlpha = clamp(shot.left * 2);
      ctx.strokeStyle = tail;
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(shot.x, shot.y);
      ctx.lineTo(shot.x - shot.vx * 0.16, shot.y - shot.vy * 0.16);
      ctx.stroke();
    }

    if (look.moon > 0.01) {
      const halo = ctx.createRadialGradient(moon.x, moon.y, moon.radius * 0.4, moon.x, moon.y, moon.radius * 3.4);
      halo.addColorStop(0, 'rgba(230, 220, 245, .2)');
      halo.addColorStop(1, 'rgba(230, 220, 245, 0)');
      ctx.globalAlpha = look.moon;
      ctx.fillStyle = halo;
      ctx.fillRect(moon.x - moon.radius * 3.4, moon.y - moon.radius * 3.4, moon.radius * 6.8, moon.radius * 6.8);
      ctx.save();
      ctx.translate(moon.x, moon.y);
      ctx.rotate(Math.sin(time * 0.3) * 0.05 + moon.turn);
      ctx.scale(moon.radius / 42, moon.radius / 42);
      ctx.translate(-689, -104);
      ctx.fillStyle = '#e6dcf5';
      ctx.fill(crescent);
      ctx.restore();
    }

    // The equaliser from Bread's banner, columns cut into rows.
    const step = clamp(width / 27, 34, 62);
    const row = step * 0.5;
    ctx.globalAlpha = 0.13;
    ctx.fillStyle = '#a9b2ee';
    ctx.beginPath();
    for (let column = 0; column * step < width; column += 1) {
      const place = Math.abs(((column * step) / width) * 2 - 1);
      const rows = Math.round((loudness(place, time) * look.meter * height * 0.36) / row);
      for (let index = 0; index < rows; index += 1) ctx.rect(column * step + step * 0.15, height - (index + 1) * row, step * 0.7, row * 0.8);
    }
    ctx.fill();

    if (look.staff > 0.01) {
      const from = litFrom();
      const glow = ctx.createLinearGradient(from - width * 0.3, 0, from + width * 0.3, 0);
      glow.addColorStop(0, 'rgba(255, 199, 107, 0)');
      glow.addColorStop(0.5, 'rgba(255, 199, 107, .95)');
      glow.addColorStop(1, 'rgba(255, 199, 107, 0)');
      ctx.lineWidth = 1.7;
      ctx.lineJoin = 'round';
      for (let line = 0; line < 5; line += 1) {
        const path = new Path2D();
        for (let x = -10; x <= width + 14; x += 14) path.lineTo(x, staffAt(line, x));
        ctx.globalAlpha = look.staff;
        ctx.strokeStyle = 'rgba(255, 226, 176, .27)';
        ctx.stroke(path);
        ctx.strokeStyle = glow;
        ctx.stroke(path);
      }
    }
    if (look.notes > 0.02) {
      const size = narrow ? 0.95 : 1.3;
      for (const rider of ridersNow()) {
        const y = staffAt(rider.line, rider.x);
        ctx.save();
        ctx.globalAlpha = look.notes * clamp(Math.min(rider.x, width - rider.x) / 60);
        ctx.translate(rider.x, y - rider.hop + 5);
        ctx.rotate(Math.atan2(staffAt(rider.line, rider.x + 12) - y, 12) * 0.8);
        ctx.scale(size, size);
        ctx.fillStyle = rider.warm ? '#ffc76b' : '#cfc8ff';
        ctx.fill(rider.pair ? pair : note);
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
  }

  function placeSlice() {
    const { look, landing } = now;
    const reach = Math.min(width, height * 0.92);
    const size = look.size * reach * smooth(slice.seen);
    const ownX = narrow ? 0.2 : 0.24;
    const feet = Math.round(now.road * height / cell) * cell;
    slice.half = lerp(size / 2, 6.5 * cell, landing);
    slice.x = lerp(look.x * width + (still ? 0 : (pointer.x < 0 ? 0 : (pointer.x / width - 0.5) * -16)), (ownX * width) + 6 * cell, landing);
    // On its way down it takes the long way round, so the landing reads as a leap.
    slice.y = lerp(look.y * height + Math.sin(time * 0.9) * height * 0.012, feet - 6.5 * cell, landing) - Math.sin(landing * Math.PI) * height * 0.2;
    return ownX;
  }

  function drawSlice(target: CanvasRenderingContext2D, unit: number) {
    const { look } = now;
    if (!image.complete || !image.naturalWidth || look.slice < 0.02 || slice.half < 1) return;
    const shake = slice.heldAt ? Math.sin(time * 70) * (1 + slice.brown * 3) : 0;
    const wide = (slice.half * 2) / unit;
    const tall = wide * (image.naturalHeight / image.naturalWidth);
    target.save();
    target.globalAlpha = look.slice;
    target.translate((slice.x + shake) / unit, (slice.y - slice.hop) / unit);
    target.rotate(look.turn * (still ? 0 : 1) + Math.sin(time * 0.7) * 0.05 + slice.spin);
    target.imageSmoothingEnabled = true;
    target.drawImage(image, -wide / 2, -tall / 2, wide, tall);
    if (slice.brown > 0.01) {
      target.globalAlpha = look.slice * slice.brown;
      target.drawImage(toasted[0], -wide / 2, -tall / 2, wide, tall);
    }
    target.restore();
  }

  function draw() {
    const { look, front, ground, landing, leaving } = now;
    const near = words.filter((box) => box.bottom > scrollY && box.top < scrollY + height);
    for (const star of stars) {
      const room = height * 1.1;
      star.x = star.across * width;
      star.y = (((star.down * room - scrollY * star.depth) % room) + room) % room - height * 0.05;
      star.clear = clearOf(near, star.x, star.y + scrollY);
    }
    moon.radius = clamp(Math.min(width, height) * 0.062, 26, 58);
    moon.x = look.moonX * width;
    moon.y = look.moonY * height;
    const ownX = placeSlice();

    if (front < 1) {
      drawSmooth();
      drawSlice(ctx, 1);
    }
    if (front > 0) {
      const [little, soft] = small;
      soft.setTransform(1, 0, 0, 1, 0, 0);
      soft.globalAlpha = 1;
      drawPixelNight(soft, {
        width: little.width, height: little.height, cell, time, look, ground, groundRow: Math.round(now.road * height / cell),
        stars, shots, staffAt, lit: litAt, riders: ridersNow(), travelled: run.travelled, moonTurn: moon.turn,
      });
      if (landing >= 1) run.draw(soft, Math.round(now.road * height / cell), (ownX + leaving * 1.1) * little.width, time);
      else drawSlice(soft, cell);
      if (front < 1) dissolve(soft, little.width, little.height, front);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.imageSmoothingEnabled = false;
      const unit = Math.round(cell * scale);
      ctx.drawImage(little, 0, 0, little.width * unit, little.height * unit);
      ctx.imageSmoothingEnabled = true;
    }
    const landed = landing >= 1 && front > 0;
    if (landed !== running) {
      running = landed;
      root.dataset.run = landed ? 'on' : 'off';
    }
    root.style.setProperty('--front', front.toFixed(3));
    if (readout) {
      const full = canvas.width;
      const across = Math.round(full * (small[0].width / full) ** smooth(front));
      const text = `${across} x ${Math.round((across * height) / width)}`;
      if (readout.textContent !== text) readout.textContent = text;
    }
  }

  function redraw() {
    now = whereAreWe();
    if (still) { slice.seen = 1; slice.brown = 0; stir = 0; }
    draw();
  }

  // ---- Moving -----------------------------------------------------------------------------

  function step(seconds: number) {
    time += seconds;
    stir = lerp(stir, 0, 1 - Math.exp(-seconds * 3.2));
    plucks.forEach((pluck) => { pluck.age += seconds; });
    if (image.complete) slice.seen = Math.min(1, slice.seen + seconds * 1.6);

    slice.pace -= 1500 * seconds;
    slice.hop = Math.max(0, slice.hop + slice.pace * seconds);
    if (slice.hop <= 0) slice.pace = Math.max(0, slice.pace);
    slice.whirl = lerp(slice.whirl, 0, 1 - Math.exp(-seconds * 1.6));
    slice.spin += slice.whirl * seconds;
    if (Math.abs(slice.whirl) < 2.4) {
      // Comes to rest upright, by whichever way round is shorter.
      const rest = Math.round(slice.spin / (Math.PI * 2)) * Math.PI * 2;
      slice.spin = lerp(slice.spin, rest, 1 - Math.exp(-seconds * 4));
    }
    slice.brown = slice.heldAt ? clamp((performance.now() - slice.heldAt) / TOASTING_MS) : Math.max(0, slice.brown - seconds * 0.12);
    moon.whirl = lerp(moon.whirl, 0, 1 - Math.exp(-seconds * 1.4));
    moon.turn += moon.whirl * seconds;
    if (Math.abs(moon.whirl) < 1) moon.turn = lerp(moon.turn, Math.round(moon.turn / (Math.PI * 2)) * Math.PI * 2, 1 - Math.exp(-seconds * 3));

    nextShot -= seconds;
    if (nextShot <= 0) {
      nextShot = 7 + Math.random() * 9;
      if (now.look.stars > 0.4) shoot();
    }
    shots = shots.filter((shot) => {
      shot.left -= seconds;
      shot.x += shot.vx * seconds;
      shot.y += shot.vy * seconds;
      return shot.left > 0;
    });

    if (now.landing >= 1 && now.front > 0) run.step(seconds, small[0].width, (narrow ? 0.2 : 0.24) * small[0].width);
    else if (run.travelled) { run.clear(); run.travelled = 0; }
  }

  function shoot(x = (0.15 + Math.random() * 0.6) * width, y = Math.random() * height * 0.25) {
    const speed = 620 + Math.random() * 260;
    const angle = 0.35 + Math.random() * 0.3;
    shots.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, left: 0.55 + Math.random() * 0.4 });
  }

  function tick(at: number) {
    frame = 0;
    if (stopped || still || document.hidden) return;
    frame = requestAnimationFrame(tick);
    // Half the frames are plenty for a sky nobody is touching.
    const busy = at < busyUntil || now.landing >= 1 && now.leaving < 1 || slice.hop > 0 || shots.length > 0;
    if (at - last < (busy ? 7 : 30)) return;
    if (document.querySelector('dialog[open]')) { last = at; return; }
    slow = at - last > (busy ? 26 : 48) ? slow + 1 : Math.max(0, slow - 0.5);
    if (slow > 24 && sharpness > 0.75) {
      sharpness = Math.max(0.75, scale - 0.35);
      slow = 0;
      resize();
    }
    const seconds = Math.min(0.05, (at - last) / 1000);
    last = at;
    now = whereAreWe();
    step(seconds);
    draw();
  }

  function wake() {
    still = isStill();
    if (still) {
      cancelAnimationFrame(frame);
      frame = 0;
      redraw();
    } else if (!frame && !document.hidden) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }

  // ---- What people do to it -----------------------------------------------------------------

  let waiting = 0;
  const onScroll = () => {
    const moved = window.scrollY - scrollY;
    scrollY = window.scrollY;
    busyUntil = performance.now() + 260;
    if (still) {
      if (!waiting) waiting = requestAnimationFrame(() => { waiting = 0; redraw(); });
      return;
    }
    stir = clamp(stir + Math.abs(moved) / 900, 0, 1);
  };

  const free = (event: Event) => !(event.target as Element | null)?.closest?.(INTERACTIVE);
  const onSlice = (x: number, y: number) => now.look.slice > 0.6 && now.landing <= 0 && slice.half > 30 && Math.hypot(x - slice.x, y - (slice.y - slice.hop)) < slice.half * 0.95;
  const onMoon = (x: number, y: number) => now.look.moon > 0.5 && now.front < 1 && Math.hypot(x - moon.x, y - moon.y) < moon.radius * 1.3;

  const onMove = (event: PointerEvent) => {
    const { clientX: x, clientY: y } = event;
    if (!still && pointer.x >= 0 && now.look.staff > 0.2 && now.ground <= 0 && event.pointerType === 'mouse') {
      for (let line = 0; line < 5; line += 1) {
        const at = staffAt(line, x);
        if ((pointer.y - at) * (y - at) < 0) {
          plucks[line] = { x, force: clamp((y - pointer.y) * 0.9, -26, 26), age: 0 };
          busyUntil = performance.now() + 1500;
        }
      }
    }
    pointer.x = x;
    pointer.y = y;
    if (event.pointerType === 'mouse') main.style.cursor = !still && free(event) && (onSlice(x, y) || onMoon(x, y)) ? 'pointer' : '';
  };

  const release = () => {
    if (!slice.heldAt) return;
    const done = slice.brown;
    slice.heldAt = 0;
    slice.pace = 380 + done * 520;
    slice.whirl = (Math.random() < 0.5 ? -1 : 1) * (5 + done * 9);
    busyUntil = performance.now() + 2600;
    scatterCrumbs(slice.x, slice.y - slice.hop, done > 0.95 ? 26 : 9);
    if (done > 0.95) for (let index = 0; index < 4; index += 1) shoot(slice.x - width * 0.3 + Math.random() * width * 0.4, Math.max(0, slice.y - height * 0.4 + Math.random() * 90));
  };

  const onDown = (event: PointerEvent) => {
    if (still || event.button || !free(event)) return;
    const { clientX: x, clientY: y } = event;
    if (onSlice(x, y)) {
      slice.heldAt = performance.now();
      busyUntil = slice.heldAt + 9000;
      if (event.pointerType === 'mouse') event.preventDefault();
    } else if (onMoon(x, y)) {
      moon.whirl = 13;
      busyUntil = performance.now() + 2500;
      for (let index = 0; index < 5; index += 1) shoot(moon.x - width * 0.35 + Math.random() * width * 0.3, Math.random() * height * 0.2);
    }
  };
  const onClick = (event: MouseEvent) => {
    if (!still && free(event) && now.landing >= 1 && now.leaving <= 0) run.jump();
  };
  const onHide = () => { if (document.hidden) { cancelAnimationFrame(frame); frame = 0; } else wake(); };

  const sizes = new ResizeObserver(() => {
    if (canvas.clientWidth !== width || canvas.clientHeight !== height) resize();
    else { measure(); if (still) redraw(); }
  });
  sizes.observe(main);
  sizes.observe(canvas);
  const offMotion = onMotionChange(wake);
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('pointermove', onMove, { passive: true });
  addEventListener('pointerdown', onDown);
  addEventListener('pointerup', release);
  addEventListener('pointercancel', release);
  main.addEventListener('click', onClick);
  document.addEventListener('visibilitychange', onHide);
  resize();
  wake();

  return {
    jump: () => run.jump(),
    stop() {
      stopped = true;
      cancelAnimationFrame(frame);
      cancelAnimationFrame(waiting);
      sizes.disconnect();
      offMotion();
      removeEventListener('scroll', onScroll);
      removeEventListener('pointermove', onMove);
      removeEventListener('pointerdown', onDown);
      removeEventListener('pointerup', release);
      removeEventListener('pointercancel', release);
      main.removeEventListener('click', onClick);
      document.removeEventListener('visibilitychange', onHide);
    },
  };
}
