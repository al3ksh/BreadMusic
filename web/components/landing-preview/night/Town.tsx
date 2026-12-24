'use client';

import { useEffect, useRef } from 'react';
import { asset } from '../demo';
import { PixelText } from './PixelText';
import styles from './night.module.css';

const PAPERS = [
  { file: 'town-paper.webp', width: 1200, height: 900, title: 'The Daily Crumb', text: 'Pull a /heist with friends. Read what you did wrong in the morning paper.', alt: 'Front page of The Daily Crumb with the headline Goose assaults guard and four pixel-art suspects' },
  { file: 'town-bakery.webp', width: 1200, height: 720, title: 'A bakery', text: 'It earns while you are away, and more while music plays.', alt: 'Pixel-art bakery with an oven, full shelves and a baker loaf behind the counter' },
  { file: 'town-plot.webp', width: 1200, height: 720, title: 'A plot of land', text: 'For the yacht, the lighthouse and the geese nobody needs.', alt: 'Pixel-art plot with a caravan, a yacht, a lighthouse, flamingos and geese' },
  { file: 'town-card.webp', width: 1200, height: 920, title: 'A name for yourself', text: 'Jobs, titles and a balance that can absolutely go below zero.', alt: 'Player card of nova, Friend of the Geese, with money in hand and in the bank' },
];

/** What the bot draws for the economy, tossed onto the table one after another. */
export function Town() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const table = ref.current;
    if (!table) return;
    const papers = [...table.children] as HTMLElement[];
    // Only what is still below the fold waits to be thrown, so nothing in view ever blinks out.
    papers.forEach((paper) => { if (paper.getBoundingClientRect().top > innerHeight) paper.dataset.held = ''; });
    const observer = new IntersectionObserver((entries) => entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      delete (entry.target as HTMLElement).dataset.held;
      observer.unobserve(entry.target);
    }), { rootMargin: '0px 0px -8% 0px' });
    papers.forEach((paper) => observer.observe(paper));
    return () => observer.disconnect();
  }, []);
  return <div className={styles.town}>
    <div className={styles.townHead}><h3><PixelText>Then it gets silly.</PixelText></h3><p>Bread runs a small town after hours. Everyone starts with a few crumbs, none of it is real money, and the geese are not to be trusted.</p></div>
    <div ref={ref} className={styles.papers}>
      {PAPERS.map((paper) => <figure key={paper.file}>
        <img src={asset(paper.file)} width={paper.width} height={paper.height} alt={paper.alt} loading="lazy" draggable={false} />
        <figcaption><b>{paper.title}</b><span>{paper.text}</span></figcaption>
      </figure>)}
    </div>
  </div>;
}
