'use client';

import dynamic from 'next/dynamic';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { crunch, dropToast, scatterCrumbs, showCount } from './breadCatch';
import styles from './preview.module.css';

const BreakfastGame = dynamic(() => import('./BreakfastGame').then(module => module.BreakfastGame), { ssr: false });

// The breads drifting behind the hero can be caught. Nothing says so but the cursor and a glow;
// the third one brings the game.
const TO_CATCH = 3;
/** Short, since a phone may show a single bread at a time. */
const BACK_AFTER_MS = 4000;
/** How visible a bread has to be before it can be caught, as its opacity. */
const CATCHABLE = 0.02;

const trails = [
  { x: '8%', y: '6%', size: 60, delay: -8 },
  { x: '92%', y: '10%', size: 68, delay: -22 },
  { x: '14%', y: '28%', size: 56, delay: -16 },
  { x: '96%', y: '37%', size: 64, delay: -3 },
  { x: '7%', y: '53%', size: 66, delay: -25 },
  { x: '89%', y: '61%', size: 58, delay: -11 },
  { x: '12%', y: '79%', size: 60, delay: -1 },
  { x: '94%', y: '86%', size: 54, delay: -19 },
];

export function BreadSky() {
  const ref = useRef<HTMLDivElement>(null);
  const [running, setRunning] = useState(false);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const field = ref.current;
    if (!field) return;
    let visible = false;
    const update = () => setRunning(visible && !document.hidden);
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    });
    observer.observe(field);
    document.addEventListener('visibilitychange', update);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', update);
    };
  }, []);

  useEffect(() => {
    // The breads sit behind the hero, so the scene in front listens for them.
    const field = ref.current;
    const scene = field?.parentElement;
    if (!field || !scene) return;
    const breads = [...field.querySelectorAll<HTMLElement>('[data-bread]')];
    const timers = new Set<number>();
    let caught = 0;
    let near: HTMLElement | null = null;

    const breadAt = (event: PointerEvent | MouseEvent, slack: number) => {
      if ((event.target as Element | null)?.closest('a, button, input')) return null;
      return breads.find(bread => {
        if (bread.dataset.caught !== undefined) return false;
        const box = bread.getBoundingClientRect();
        if (event.clientX < box.left - slack || event.clientX > box.right + slack || event.clientY < box.top - slack || event.clientY > box.bottom + slack) return false;
        return Number(getComputedStyle(bread.firstElementChild!).opacity) > CATCHABLE;
      }) ?? null;
    };
    const point = (bread: HTMLElement | null) => {
      if (bread === near) return;
      near?.removeAttribute('data-near');
      bread?.setAttribute('data-near', '');
      near = bread;
      scene.style.cursor = bread ? 'pointer' : '';
    };
    const move = (event: PointerEvent) => { if (event.pointerType === 'mouse') point(breadAt(event, 0)); };
    const leave = () => point(null);
    const click = (event: MouseEvent) => {
      const bread = breadAt(event, matchMedia('(pointer: coarse)').matches ? 10 : 0);
      if (!bread) return;
      point(null);
      bread.dataset.caught = '';
      const timer = window.setTimeout(() => { timers.delete(timer); delete bread.dataset.caught; }, BACK_AFTER_MS);
      timers.add(timer);
      const box = bread.getBoundingClientRect();
      const x = box.left + box.width / 2;
      const y = box.top + box.height / 2;
      scatterCrumbs(x, y);
      caught += 1;
      showCount(x, y, `${caught}/${TO_CATCH}`);
      // Opening the audio device blocks for a moment the first time, so the crumbs go first.
      window.setTimeout(crunch);
      if (caught < TO_CATCH) return;
      caught = 0;
      dropToast(() => setPlaying(true));
    };
    scene.addEventListener('pointermove', move);
    scene.addEventListener('pointerleave', leave);
    scene.addEventListener('click', click);
    return () => {
      scene.removeEventListener('pointermove', move);
      scene.removeEventListener('pointerleave', leave);
      scene.removeEventListener('click', click);
      timers.forEach(timer => window.clearTimeout(timer));
      point(null);
    };
  }, []);

  return <><div ref={ref} className={styles.breadSky} data-running={running} aria-hidden="true">
    {trails.map((trail, index) => <span key={index} data-bread className={styles.breadMeteor} style={{ left: trail.x, top: trail.y, '--size': `${trail.size}px`, '--delay': `${trail.delay}s` } as CSSProperties}>
      <span className={styles.breadGlyph} />
      <span className={`${styles.breadGlyph} ${styles.breadGlow}`} />
    </span>)}
  </div>{playing && <BreakfastGame onClose={() => setPlaying(false)} />}</>;
}
