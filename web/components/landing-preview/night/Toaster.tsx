'use client';

import { useCallback, useEffect, useRef } from 'react';
import { scatterCrumbs } from '../breadCatch';
import { useStill } from './motion';
import styles from './night.module.css';

/** The end of the night: the toaster goes off. Press the lever for another one. */
export function Toaster() {
  const ref = useRef<HTMLDivElement>(null);
  const still = useStill();

  const pop = useCallback(() => {
    const scene = ref.current;
    const slice = scene?.querySelector('img');
    const lever = scene?.querySelector('[data-lever]');
    const body = scene?.querySelector('svg');
    if (!scene || !slice || slice.getAnimations().length) return;
    lever?.animate([{ transform: 'none' }, { transform: 'translateY(46px)', offset: 0.18 }, { transform: 'translateY(46px)', offset: 0.42 }, { transform: 'none', offset: 0.5 }, { transform: 'none' }], { duration: 1700 });
    body?.animate([{ transform: 'none' }, { transform: 'none', offset: 0.42 }, { transform: 'scale(1.04, .93)', offset: 0.47 }, { transform: 'scale(.98, 1.04)', offset: 0.56 }, { transform: 'none', offset: 0.68 }, { transform: 'none' }], { duration: 1700 });
    slice.animate([
      { transform: 'translate(-50%, 0)' },
      { transform: 'translate(-50%, 64%)', offset: 0.18 },
      { transform: 'translate(-50%, 64%)', offset: 0.44, easing: 'cubic-bezier(.1, .7, .3, 1)' },
      { transform: 'translate(-50%, -118%) rotate(188deg)', offset: 0.7, easing: 'cubic-bezier(.6, 0, .9, .5)' },
      { transform: 'translate(-50%, 10%) rotate(360deg)', offset: 0.92 },
      { transform: 'translate(-50%, 0) rotate(360deg)' },
    ], { duration: 1700 });
    window.setTimeout(() => {
      const box = scene.getBoundingClientRect();
      if (box.bottom < 0 || box.top > innerHeight) return;
      scatterCrumbs(box.left + box.width / 2, box.top + box.height * 0.4, 22);
    }, 780);
  }, []);

  useEffect(() => {
    if (still || !ref.current) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      pop();
    }, { threshold: 0.75 });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [still, pop]);

  return <div ref={ref} className={styles.toaster}>
    <img src="/assets/bread-slice.webp" width={320} height={335} alt="" draggable={false} loading="lazy" />
    <svg viewBox="0 0 320 210" aria-hidden="true">
      <path d="M34 190V72Q34 26 82 26H238Q286 26 286 72V190Z" fill="#cfc6f2" />
      <path d="M34 190V72Q34 26 82 26H120Q74 32 74 80V190Z" fill="#f3eeff" />
      <path d="M286 190V72Q286 26 238 26H214Q254 34 254 80V190Z" fill="#a194d8" />
      <rect x="88" y="24" width="144" height="13" rx="6.5" fill="#3a2a72" />
      <rect x="22" y="182" width="276" height="16" rx="8" fill="#5d4aa3" />
      <path d="M52 198h26v10H52zM242 198h26v10h-26z" fill="#3a2a72" />
      <g fill="none" stroke="#7f6fc4" strokeWidth="2.4">{[0, 1, 2, 3, 4].map((line) => <path key={line} d={`M92 ${98 + line * 13}q34 ${-15 + line} 68 0t68 0`} />)}</g>
      <path d="M0 0a7.5 5.8-18 1 1-3.4-4.9V-33q1 9 9 13t7 14q-3-10-12.6-12z" transform="translate(134 124) scale(1.2)" fill="#ffb84f" />
      <path d="M0 0a7.5 5.8-18 1 1-3.4-4.9V-33q1 9 9 13t7 14q-3-10-12.6-12z" transform="translate(196 141) scale(1.2)" fill="#ffb84f" />
      <rect x="291" y="78" width="7" height="86" rx="3.5" fill="#3a2a72" />
      <g data-lever><rect x="283" y="82" width="30" height="17" rx="6" fill="#ffb84f" /></g>
    </svg>
    <button type="button" aria-label="Push the toaster lever" title="Go on" disabled={still} onClick={pop} />
  </div>;
}
