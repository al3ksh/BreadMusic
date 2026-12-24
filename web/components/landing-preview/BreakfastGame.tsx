'use client';

import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { ActivityRunnerGame } from '@/components/activity/ActivityRunnerGame';
import styles from './preview.module.css';

/** The Activity's runner, for whoever caught enough bread on the landing or asked for a round. */
export function BreakfastGame({ title = 'You caught breakfast.', text = 'Now get it across town in one piece.', onClose }: { title?: string; text?: string; onClose: () => void }) {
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
      // The game answers Escape itself, except while the button that closes it has the focus.
      if (document.activeElement?.closest('button')) onClose();
    }}
    onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className={styles.breakfastHead}>
      <div><h2 id="breakfast-title">{title}</h2><p>{text}</p></div>
      <button type="button" aria-label="Close game" title="Close" onClick={onClose}><X size={22} /></button>
    </div>
    <div className={styles.breakfastStage}><ActivityRunnerGame size="stage" trial onExit={onClose} /></div>
    <p className={styles.breakfastNote}>Your best score is kept in this browser.</p>
  </dialog>;
}
