'use client';

import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { ActivityRunnerGame } from '@/components/activity/ActivityRunnerGame';
import styles from './preview.module.css';

/** The Activity's runner, for whoever caught enough bread on the landing. */
export function BreakfastGame({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const body = document.body;
    const { overflow, paddingRight } = body.style;
    const gutter = innerWidth - document.documentElement.clientWidth;
    if (gutter > 0) body.style.paddingRight = `${parseFloat(getComputedStyle(body).paddingRight) + gutter}px`;
    body.style.overflow = 'hidden';
    dialog.showModal();
    dialog.querySelector<HTMLElement>('.activity-runner')?.focus();
    return () => {
      dialog.close();
      body.style.overflow = overflow;
      body.style.paddingRight = paddingRight;
    };
  }, []);

  return <dialog ref={ref} className={styles.breakfastDialog} aria-labelledby="breakfast-title"
    onCancel={event => {
      event.preventDefault();
      // The game answers Escape itself, pausing a run first, except while a button has the focus.
      if (document.activeElement?.closest('button, input')) onClose();
    }}
    onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className={styles.breakfastHead}>
      <div><h2 id="breakfast-title">You caught breakfast.</h2><p>Now get it across town in one piece.</p></div>
      <button type="button" aria-label="Close game" title="Close" onClick={onClose}><X size={22} /></button>
    </div>
    <div className={styles.breakfastStage}><ActivityRunnerGame size="stage" onExit={onClose} /></div>
    <p className={styles.breakfastNote}>It also lives in Bread Activity, for when the queue runs dry.</p>
  </dialog>;
}
