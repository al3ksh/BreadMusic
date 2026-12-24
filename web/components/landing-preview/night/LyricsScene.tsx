'use client';

import { useEffect, useRef } from 'react';
import { useStill } from './motion';
import styles from './night.module.css';

// Written for this page, so nobody's song is being quoted.
const LINES = [
  'You said one more song',
  'eleven songs ago',
  'and nobody has left the channel',
  'so play it one more time',
];

/** A verse that lights up a word at a time, the way the Activity follows a song. Here the scroll sings it. */
export function LyricsScene() {
  const ref = useRef<HTMLDivElement>(null);
  const still = useStill();

  useEffect(() => {
    const verse = ref.current;
    if (!verse) return;
    const words = [...verse.querySelectorAll<HTMLElement>('[data-word]')];
    const lines = [...verse.querySelectorAll<HTMLElement>('p')];
    let frame = 0;
    let sung = -1;
    const update = () => {
      frame = 0;
      const box = verse.getBoundingClientRect();
      const from = innerHeight * 0.78;
      const at = still ? 1 : Math.min(1, Math.max(0, (from - box.top) / (box.height + innerHeight * 0.22)));
      const count = Math.round(at * words.length);
      if (count === sung) return;
      sung = count;
      words.forEach((word, index) => { word.dataset.word = index < count - 1 ? 'sung' : index === count - 1 ? 'now' : ''; });
      lines.forEach((line) => { line.dataset.line = line.querySelector('[data-word="now"]') ? 'now' : ''; });
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    update();
    addEventListener('scroll', schedule, { passive: true });
    addEventListener('resize', schedule);
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener('scroll', schedule);
      removeEventListener('resize', schedule);
    };
  }, [still]);

  return <section id="lyrics" data-scene="lyrics" className={styles.lyrics}>
    <div className={styles.lyricsHead}>
      <h2>Lyrics that stay with the room.</h2>
      <p>Synced line by line for everyone in the channel, with a karaoke view for when somebody starts singing.</p>
    </div>
    <div ref={ref} className={styles.verse}>
      {LINES.map((line) => <p key={line}>{line.split(' ').map((word, index) => <span key={index}><span data-word="">{word}</span>{' '}</span>)}</p>)}
    </div>
  </section>;
}
