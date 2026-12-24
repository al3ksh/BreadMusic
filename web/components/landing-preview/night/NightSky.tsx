'use client';

import { useEffect, useRef } from 'react';
import { restoreMotion } from './motion';
import { startNight } from './engine';
import styles from './night.module.css';

/** The night behind the landing. Purely scenery: the page reads the same without it. */
export function NightSky() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const root = canvas?.closest('main');
    if (!canvas || !root) return;
    const forget = restoreMotion();
    const night = startNight(canvas, root);
    return () => { night.stop(); forget(); };
  }, []);
  return <canvas ref={ref} className={styles.sky} aria-hidden="true" />;
}
