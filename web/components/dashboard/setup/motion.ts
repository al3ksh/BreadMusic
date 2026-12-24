import { useLayoutEffect, useRef, type RefObject } from 'react';

// A small timeline for the setup illustrations. Scenes name their moving parts with data-m and
// describe what happens in seconds; everything becomes one set of looping Web Animations over
// transform and opacity, so it can be paused, scrubbed and held as a still.

type Pose = { x: number; y: number; r: number; sx: number; sy: number; o: number };
type Key = { at: number; pose: Pose; ease: string };

export const EASE = {
  out: 'cubic-bezier(0.16, 0.9, 0.3, 1)',
  in: 'cubic-bezier(0.55, 0, 0.9, 0.45)',
  both: 'cubic-bezier(0.6, 0, 0.3, 1)',
  spring: 'cubic-bezier(0.34, 1.6, 0.6, 1)',
  line: 'linear',
};

const REST: Pose = { x: 0, y: 0, r: 0, sx: 1, sy: 1, o: 1 };

export class Loop {
  private parts = new Map<string, Key[]>();

  /** @param still The second that says the most on its own, shown when motion is reduced. */
  constructor(readonly seconds: number, readonly still: number) {}

  private keys(name: string) {
    let keys = this.parts.get(name);
    if (!keys) this.parts.set(name, keys = [{ at: 0, pose: REST, ease: EASE.line }]);
    return keys;
  }

  /** How a part looks when the loop begins. */
  start(name: string, pose: Partial<Pose>) {
    this.keys(name)[0].pose = { ...REST, ...pose };
    return this;
  }

  /** Moves a part from wherever it is. Calls for one part must be in order of time. */
  move(name: string, at: number, length: number, pose: Partial<Pose>, ease = EASE.out) {
    const keys = this.keys(name);
    const last = keys[keys.length - 1];
    const from = Math.max(at, last.at);
    const next = { ...last.pose, ...pose };
    keys.push({ at: from, pose: last.pose, ease }, { at: from + length, pose: next, ease: EASE.line });
    return this;
  }

  set(name: string, at: number, pose: Partial<Pose>) {
    return this.move(name, at, 0, pose);
  }

  /** Appears with a small bounce. */
  pop(name: string, at: number, length = 0.4) {
    return this.start(name, { sx: 0.4, sy: 0.4, o: 0 })
      .set(name, at, { o: 1 })
      .move(name, at, length, { sx: 1, sy: 1 }, EASE.spring);
  }

  /** Squeezes, jumps, lands and settles. */
  hop(name: string, at: number, height = 22) {
    const squash = `${name}-body`;
    this.move(squash, at, 0.09, { sx: 1.1, sy: 0.86 })
      .move(squash, at + 0.09, 0.09, { sx: 0.95, sy: 1.07 })
      .move(squash, at + 0.18, 0.25, { sx: 1, sy: 1 }, EASE.line)
      .move(squash, at + 0.45, 0.06, { sx: 1.12, sy: 0.86 })
      .move(squash, at + 0.51, 0.22, { sx: 1, sy: 1 }, EASE.spring);
    return this.move(`${name}-hop`, at + 0.09, 0.18, { y: -height }, 'cubic-bezier(0.2, 0.7, 0.5, 1)')
      .move(`${name}-hop`, at + 0.27, 0.18, { y: 0 }, 'cubic-bezier(0.5, 0, 0.8, 0.3)');
  }

  /** Which drawing of a bread shows from when. 'run' alternates its two running drawings. */
  look(name: string, plan: [at: number, look: Look][]) {
    const shown: [number, string][] = [];
    plan.forEach(([at, look], index) => {
      const until = plan[index + 1]?.[0] ?? this.seconds;
      if (look !== 'run') return void shown.push([at, look]);
      for (let time = at, step = 0; time < until - 0.01; time += 0.11, step += 1) shown.push([time, step % 2 ? 'runB' : 'runA']);
    });
    for (const frame of new Set([...FRAMES, 'stand'])) {
      const part = `${name}-${frame}`;
      this.start(part, { o: shown[0]?.[1] === frame && shown[0][0] === 0 ? 1 : 0 });
      let on = shown[0]?.[1] === frame && shown[0][0] === 0;
      for (const [at, current] of shown) {
        if ((current === frame) === on) continue;
        on = !on;
        this.set(part, at, { o: on ? 1 : 0 });
      }
    }
    return this;
  }

  /** Walks along the floor, legs and all. Pair it with look(). */
  walk(name: string, at: number, length: number, x: number) {
    return this.move(name, at, length, { x }, EASE.line);
  }

  play(root: Element) {
    const animations: Animation[] = [];
    this.parts.forEach((keys, name) => {
      const frames = keys.map(({ at, pose, ease }) => ({
        offset: Math.min(1, at / this.seconds),
        transform: `translate(${pose.x}px, ${pose.y}px) rotate(${pose.r}deg) scale(${pose.sx}, ${pose.sy})`,
        opacity: pose.o,
        easing: ease,
      }));
      frames.push({ ...frames[frames.length - 1], offset: 1 });
      root.querySelectorAll(`[data-m="${name}"]`).forEach((part) => {
        animations.push(part.animate(frames, { duration: this.seconds * 1000, iterations: Infinity }));
      });
    });
    return animations;
  }
}

export const FRAMES = ['stand', 'blink', 'happy', 'worried', 'runA', 'runB'] as const;
export type Frame = typeof FRAMES[number];
export type Look = Exclude<Frame, 'runA' | 'runB'> | 'run';

/**
 * Runs a scene while it can be seen. `act` starts the story over when it changes; `detail` rebuilds
 * it in place, for a slider being dragged.
 */
export function useLoop(ref: RefObject<SVGSVGElement | null>, build: () => Loop, act: string, detail = '') {
  const told = useRef({ act: '', time: 0 });
  const latest = useRef(build);
  latest.current = build;

  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    const loop = latest.current();
    const animations = loop.play(root);
    const startAt = told.current.act === act ? told.current.time : 0;
    animations.forEach((animation) => { animation.currentTime = startAt; });

    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    let visible = true;
    const sync = () => {
      const state = calm.matches ? 'still' : visible && !document.hidden ? 'playing' : 'paused';
      root.dataset.motion = state;
      animations.forEach((animation) => {
        if (state === 'playing') return animation.play();
        animation.pause();
        if (state === 'still') animation.currentTime = loop.still * 1000;
      });
    };
    const seen = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); });
    seen.observe(root);
    calm.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    sync();

    return () => {
      told.current = { act, time: Number(animations[0]?.currentTime ?? 0) };
      seen.disconnect();
      calm.removeEventListener('change', sync);
      document.removeEventListener('visibilitychange', sync);
      animations.forEach((animation) => animation.cancel());
    };
  }, [ref, act, detail]);
}
