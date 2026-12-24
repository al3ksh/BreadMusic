import { Gamepad2 } from 'lucide-react';
import { PixelText } from './PixelText';
import styles from './night.module.css';

/** Where the page runs out of resolution. The engine does the work; this holds the room for it and says what happened. */
export function SweepScene({ onPlay }: { onPlay: () => void }) {
  return <section id="fewer-pixels" data-scene="sweep" className={styles.sweep}>
    <div className={styles.sweepView}>
      <h2 className={styles.sweepTitle}>
        <span className={styles.sweepSmooth} aria-hidden="true">Same bread.<br />Fewer pixels.</span>
        <span className={styles.sweepPixels}><PixelText>Same bread.</PixelText>{' '}<PixelText>Fewer pixels.</PixelText></span>
      </h2>
      <p className={styles.resolution} aria-hidden="true"><span data-resolution>1920 x 1080</span></p>
      <div className={styles.sweepPlay}>
        <button type="button" className={styles.pixelButton} onClick={onPlay}><Gamepad2 size={18} />Play a round</button>
        <p>There is a whole runner inside the Activity. Tap the road to jump.</p>
      </div>
    </div>
  </section>;
}
