'use client';

import { useEffect, useRef } from 'react';
import { BOSSES, type Boss } from './runner/bosses';
import { breadOf, breadSprite, owns, type Bread, type BreadPose, type Mood, type RunnerRecord } from './runner/breads';
import { readGifts } from './runner/gifts';
import { drawSprite, NOTE, TOAST_HEIGHT, TOAST_WIDTH } from './runner/sprites';

// With nothing playing there is a game behind the cover, and now and then it shows: the toast looks
// over the edge, runs along the top of the frame, or finds one of the bosses back there with it.
// The canvas lies under the card and reaches past it, so whatever is behind the card stays hidden.

/** How far past the card the picture reaches, in its own pixels. */
const ABOVE = 26;
const BESIDE = 13;
/** From the top of a boss to just under its eyes. */
const BOSS_SHOWS = 15;
const BEAT = 60 / 112;
/** Mostly it stays out of sight, for this many milliseconds at a time: a surprise, not an animation. */
const AWAY = [40_000, 80_000] as const;

type Stage = {
  ctx: CanvasRenderingContext2D;
  /** The card, in picture pixels, from its own top left corner. */
  size: number;
  bread: Bread;
  met: Boss[];
};
type Act = {
  lasts: number;
  draw: (stage: Stage, t: number) => void;
  /** Which way out is behind the card: down by default, sideways for the one that leans out. */
  hides?: { x: number; y: number };
};

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const between = (from: number, to: number) => from + Math.random() * (to - from);
/** Up between two moments and down again between two others, quick to start and soft to land. */
function showing(t: number, up: number, down: number, rise = 0.24, fall = 0.18) {
  const out = t < down ? 1 - (1 - clamp((t - up) / rise)) ** 3 : 1 - clamp((t - down) / fall) ** 2;
  return t < up ? 0 : out;
}
const blinks = (t: number) => t % 1.9 > 1.75;

function toast(stage: Stage, x: number, feet: number, pose: BreadPose, mood: Mood = 'calm', blink = false) {
  const image = breadSprite(stage.bread, pose, { mood, blink });
  drawSprite(stage.ctx, image, x, feet - image.height);
}

/** Looks over the top, ducks, and has another look a little further along. */
function look(size: number): Act {
  const first = between(6, size - TOAST_WIDTH - 20);
  const second = first + between(8, 14);
  return {
    lasts: 3.6,
    draw: (stage, t) => {
      const again = t > 1.5;
      const up = again ? showing(t, 1.8, 3.3) : showing(t, 0, 1.3);
      const lean = again ? 0 : Math.round(Math.sin(clamp((t - 0.45) / 0.6) * Math.PI) * 2);
      if (up > 0) toast(stage, (again ? second : first) + lean, TOAST_HEIGHT - up * (again ? TOAST_HEIGHT - 1 : 6), 'stand', again && t > 2.3 ? 'happy' : 'calm', blinks(t + 1));
    },
  };
}

/** Leans out from one side. */
function lean(size: number): Act {
  const left = Math.random() < 0.5;
  const feet = between(size * 0.35, size * 0.8);
  return {
    lasts: 2.3,
    hides: { x: left ? 1 : -1, y: 0 },
    draw: (stage, t) => {
      const out = Math.round(showing(t, 0, 2, 0.35) * 9);
      if (out > 0) toast(stage, left ? -out : size - TOAST_WIDTH + out, feet, 'stand', t > 1.1 && t < 1.7 ? 'happy' : 'calm', blinks(t + 0.9));
    },
  };
}

/** Climbs up and runs along the top edge, over a note that hangs in the way. */
function run(size: number): Act {
  const from = 5;
  const to = size - TOAST_WIDTH - 5;
  const speed = 36;
  const climb = 0.3;
  const across = (to - from) / speed;
  const jump = 0.52;
  const jumpAt = climb + across / 2 - jump / 2;
  const back = Math.random() < 0.5;
  return {
    lasts: climb + across + 0.3,
    draw: (stage, t) => {
      const { ctx } = stage;
      const running = clamp((t - climb) / across);
      const x = from + running * (to - from);
      const air = clamp((t - jumpAt) / jump);
      const taken = t > jumpAt + jump / 2;
      ctx.save();
      if (back) {
        ctx.translate(size, 0);
        ctx.scale(-1, 1);
      }
      const appears = showing(t, climb, climb + across - 0.1);
      if (!taken && appears > 0.5) drawSprite(ctx, NOTE, size / 2 - NOTE.width / 2, -21 + Math.round(Math.sin(t * 5)));
      let feet = 0;
      let pose: BreadPose = Math.floor(t * 9) % 2 ? 'runA' : 'runB';
      if (t < climb) {
        feet = TOAST_HEIGHT * (1 - clamp(t / climb)) - Math.sin(clamp(t / climb) * Math.PI) * 5;
        pose = 'jump';
      } else if (air > 0 && air < 1) {
        feet = -Math.sin(air * Math.PI) * 10;
        pose = 'jump';
      } else if (running >= 1) {
        const drop = clamp((t - climb - across) / 0.3);
        feet = drop * drop * (TOAST_HEIGHT + 2) - Math.sin(drop * Math.PI) * 4;
        pose = 'jump';
      }
      toast(stage, x, feet, pose, taken ? 'happy' : 'calm');
      ctx.restore();
    },
  };
}

/** Bobs along to something only it can hear. */
function hum(size: number): Act {
  const x = between(size * 0.3, size * 0.6);
  const beats = 6;
  return {
    lasts: beats * BEAT + 0.4,
    draw: (stage, t) => {
      const up = showing(t, 0, beats * BEAT);
      const bob = Math.round(Math.abs(Math.sin((t / BEAT) * Math.PI)) * 3);
      for (let beat = 1; beat < beats - 1; beat += 1) {
        const age = t - beat * BEAT;
        if (age < 0 || age > 0.9) continue;
        stage.ctx.globalAlpha = age < 0.6 ? 1 : 1 - (age - 0.6) / 0.3;
        drawSprite(stage.ctx, NOTE, x + (beat % 2 ? 14 : -8), -4 - age * 18);
        stage.ctx.globalAlpha = 1;
      }
      if (up > 0) toast(stage, x, TOAST_HEIGHT - up * (7 + bob), 'stand', 'happy');
    },
  };
}

/** Is not alone back there. Only bosses that were beaten turn up, so nobody has one spoiled. */
function company(size: number, boss: Boss): Act {
  const look = boss.looks.small;
  const toastLeft = Math.random() < 0.5;
  const toastX = toastLeft ? 5 : size - TOAST_WIDTH - 5;
  const bossX = toastLeft ? size - look.width - 4 : 4;
  return {
    lasts: 4.6,
    draw: (stage, t) => {
      const seen = t > 1.9;
      const bossUp = showing(t, 1, 4.2, 0.9, 0.3);
      const toastUp = showing(t, 0, 2.7, 0.24, 0.1);
      const start = seen && t < 2.1 ? 4 : 0;
      if (bossUp > 0) {
        const image = look.pose({ blink: t > 3.2 && t < 3.35 }, false);
        drawSprite(stage.ctx, image, bossX, -bossUp * BOSS_SHOWS);
      }
      if (toastUp > 0) toast(stage, toastX, TOAST_HEIGHT - toastUp * 9 - start, 'stand', seen ? 'worried' : 'calm', !seen && blinks(t + 1));
    },
  };
}

/** Someone is about to press the cover. */
const CHEER: Act = {
  lasts: Infinity,
  draw: (stage, t) => {
    const x = (stage.size - TOAST_WIDTH) / 2;
    const climb = clamp(t / 0.2);
    const into = ((t - 0.2) / BEAT) % 1;
    const air = t < 0.2 ? 0 : clamp(into / 0.75);
    const hop = Math.sin(air * Math.PI) * 6;
    toast(stage, x, TOAST_HEIGHT * (1 - climb) - hop, climb < 1 || hop > 1 ? 'jump' : 'stand', 'happy');
  },
};

/** Cut short in the middle of something: whatever is out ducks back behind the card. */
function duck(act: Act, at: number): Act {
  const { x, y } = act.hides ?? { x: 0, y: 1 };
  return {
    lasts: 0.2,
    draw: (stage, t) => {
      const gone = clamp(t / 0.2) ** 2 * ABOVE;
      stage.ctx.save();
      stage.ctx.translate(Math.round(x * gone), Math.round(y * gone));
      act.draw(stage, at);
      stage.ctx.restore();
    },
  };
}

function pick(stage: Stage, last: string): [string, Act] {
  const acts: [string, () => Act][] = [
    ['look', () => look(stage.size)],
    ['lean', () => lean(stage.size)],
    ['run', () => run(stage.size)],
    ['hum', () => hum(stage.size)],
  ];
  // Both of them side by side need the room.
  const guests = stage.met.filter((boss) => boss.looks.small.width + TOAST_WIDTH + 12 < stage.size);
  if (guests.length) acts.push(['company', () => company(stage.size, guests[Math.floor(Math.random() * guests.length)])]);
  const open = acts.filter(([name]) => name !== last);
  const [name, make] = open[Math.floor(Math.random() * open.length)];
  return [name, make()];
}

/** The bread picked in the game, and who has been met there. */
function readPlayer(): Pick<Stage, 'bread' | 'met'> {
  try {
    const stored = JSON.parse(window.localStorage.getItem('bread-activity-runner-record') ?? '{}');
    const record: RunnerRecord = {
      best: Number(window.localStorage.getItem('bread-activity-runner-best')) || 0,
      combo: Number(stored?.combo) || 0,
      bosses: Number(stored?.bosses) || 0,
      flawless: Number(stored?.flawless) || 0,
      far: Number(stored?.far) || 0,
    };
    const chosen = breadOf(window.localStorage.getItem('bread-activity-runner-bread'));
    return { bread: owns(chosen, record, readGifts()) ? chosen : breadOf(null), met: BOSSES.slice(0, record.bosses) };
  } catch {
    return { bread: breadOf(null), met: [] };
  }
}

/** Goes inside the cover button, under the card. */
export function ActivityCoverPeek() {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    const cover = canvas?.parentElement;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !cover || !ctx) return undefined;

    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    const stage: Stage = { ctx, size: 0, ...readPlayer() };
    let act: Act | null = null;
    let last = '';
    let started = 0;
    let frame = 0;
    let timer = 0;
    let wanted = false;
    let ducking = false;

    const paint = (draw?: () => void) => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.translate(BESIDE, ABOVE);
      draw?.();
    };
    const stop = () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      act = null;
      ducking = false;
    };
    const tick = (now: number) => {
      const current = act;
      if (!current) return;
      const t = Math.max(0, (now - started) / 1000);
      if (t >= current.lasts) {
        begin();
        return;
      }
      paint(() => current.draw(stage, t));
      frame = window.requestAnimationFrame(tick);
    };
    const play = (next: Act) => {
      stop();
      act = next;
      started = performance.now();
      frame = window.requestAnimationFrame(tick);
    };
    const rest = (ms: number) => {
      stop();
      timer = window.setTimeout(() => {
        // The first thing anyone sees is it looking over the edge.
        const [name, next]: [string, Act] = last ? pick(stage, last) : ['look', look(stage.size)];
        last = name;
        play(next);
      }, ms);
    };
    const begin = () => {
      stop();
      paint();
      if (stage.size <= 0) return;
      if (calm.matches) paint(() => toast(stage, Math.round(stage.size * 0.62), TOAST_HEIGHT - 8, 'stand', wanted ? 'happy' : 'calm'));
      else if (wanted) play(CHEER);
      else rest(last ? between(...AWAY) : 3000);
    };
    const want = () => {
      const now = cover.matches(':focus-visible') || (cover.matches(':hover') && window.matchMedia('(hover: hover)').matches);
      if (now === wanted) return;
      wanted = now;
      // Already on its way down; what comes after that is decided at the bottom.
      if (ducking) return;
      if (!act || calm.matches) {
        begin();
        return;
      }
      last ||= 'look';
      play(duck(act, (performance.now() - started) / 1000));
      ducking = true;
    };

    const measure = () => {
      const width = cover.clientWidth;
      const scale = Math.max(2, Math.round(width / 72));
      const size = Math.round(width / scale);
      if (size === stage.size) return;
      stage.size = size;
      canvas.width = size + BESIDE * 2;
      canvas.height = size + ABOVE;
      canvas.style.width = `${canvas.width * scale}px`;
      canvas.style.height = `${canvas.height * scale}px`;
      canvas.style.left = `${-BESIDE * scale}px`;
      canvas.style.top = `${-ABOVE * scale}px`;
      begin();
    };
    const observer = new ResizeObserver(measure);
    observer.observe(cover);
    measure();

    const events = ['pointerenter', 'pointerleave', 'focus', 'blur'] as const;
    events.forEach((name) => cover.addEventListener(name, want));
    calm.addEventListener('change', begin);
    return () => {
      stop();
      observer.disconnect();
      events.forEach((name) => cover.removeEventListener(name, want));
      calm.removeEventListener('change', begin);
    };
  }, []);

  return <canvas ref={ref} className="activity-cover-peek" aria-hidden="true" />;
}
