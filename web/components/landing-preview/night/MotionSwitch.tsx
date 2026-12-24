'use client';

import { Pause, Play } from 'lucide-react';
import { setMotionPaused, useMotionPaused } from './motion';
import styles from './night.module.css';

export function MotionSwitch({ className = '' }: { className?: string }) {
  const paused = useMotionPaused();
  return <button type="button" className={`${styles.motionSwitch} ${className}`} aria-pressed={paused} onClick={() => setMotionPaused(!paused)}>
    {paused ? <Play size={13} /> : <Pause size={13} />}{paused ? 'Resume motion' : 'Pause motion'}
  </button>;
}
