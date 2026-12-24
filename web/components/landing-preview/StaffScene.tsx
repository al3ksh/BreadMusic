'use client';

import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import styles from './staffScene.module.css';

// Desktop: the staff runs left to right and u (0..1) is a place along the content width.
// Phone: the same score turned a quarter clockwise, so u runs down the list and stems point at the text.
const VERTICAL = '(max-width: 899px)';
const GAP = 20; // between staff lines; the glyphs are drawn for this size
const SAG = 22; // how far the staff curves
const HANG = 44; // from the outer line to the text
const STEM = 64;
const STAFF_HEIGHT = 2 * (SAG + 2 * GAP + HANG);
const PHONE = { gap: 13, sag: 4, left: 8, text: 108, width: 70 };

const LOOP = 15; // seconds for the playhead to cross
const RING = 1.9; // seconds a plucked line keeps moving

const LINES = [0, 1, 2, 3, 4];

type Kind = 'quarter' | 'eighth' | 'pair' | 'half';
type Feature = { title: string; text: ReactNode; line: number; kind: Kind };

const Cmd = ({ children }: { children: string }) => <span className={styles.cmd}>{children}</span>;

// Even ones hang above the staff, odd ones below. The lines climb in broken thirds.
const FEATURES: Feature[] = [
  {
    title: 'Autoplay that learns',
    text: 'When the queue ends, the music doesn’t. Like or dislike a track, reroll the pick and see what plays next.',
    line: 0,
    kind: 'quarter',
  },
  {
    title: 'Live radio',
    text: <>Tune in to thousands of stations with <Cmd>/radio</Cmd>. Save your favourites and come back to them later.</>,
    line: 2,
    kind: 'eighth',
  },
  {
    title: 'Shape the sound',
    text: <>Presets, an equalizer, speed and pitch, all in <Cmd>/sound</Cmd>. Save a sound you like and bring it back by name.</>,
    line: 1,
    kind: 'pair',
  },
  {
    title: 'Lyrics and karaoke',
    text: 'Follow synced lyrics line by line in the Activity, or switch to karaoke view and sing along.',
    line: 3,
    kind: 'quarter',
  },
  {
    title: 'Stats as an image',
    text: <><Cmd>/stats</Cmd> draws your top tracks, how songs were requested, the busiest hours and Arcade results.</>,
    line: 2,
    kind: 'eighth',
  },
  {
    title: 'You choose who controls it',
    text: 'Every server gets its own DJ roles, vote skip and volume limits.',
    line: 4,
    kind: 'half',
  },
];

const wave = (u: number) => Math.cos((2 * Math.PI * (u - 0.35)) / 1.35);
const place = (i: number) => 0.055 + i * 0.139;

/** Where a line runs across the staff at u, in px of the staff box. */
function lineAt(line: number, u: number, vertical: boolean) {
  return vertical
    ? PHONE.left + line * PHONE.gap + wave(u) * PHONE.sag
    : STAFF_HEIGHT / 2 + (2 - line) * GAP + wave(u) * SAG;
}

const point = (u: number, across: number, vertical: boolean) => {
  const along = (u * 1000).toFixed(1);
  return vertical ? `${across.toFixed(1)} ${along}` : `${along} ${across.toFixed(1)}`;
};

/** The line at rest, long enough to leave the viewport on very wide screens. */
function restPath(line: number, vertical: boolean) {
  const [from, to] = vertical ? [-0.3, 1.3] : [-1.2, 2.2];
  const step = 0.025;
  let d = '';
  for (let i = 0; i <= Math.round((to - from) / step); i++) {
    const u = from + i * step;
    d += `${i ? 'L' : 'M'}${point(u, lineAt(line, u, vertical), vertical)}`;
  }
  return d;
}

const HEAD = 'M-11.84 4.31A12.6 9-20 1 1 11.84-4.31A12.6 9-20 1 1-11.84 4.31Z';
const HOLLOW = `${HEAD}M-8.8 4.6A10 4.6-32 1 0 8.8-4.6A10 4.6-32 1 0-8.8 4.6Z`;
const FLAG = 'M0-65C1-52 19-46 19-26C19-19 17-14 14-9C16-24 10-34 0-38Z';

/** Drawn around the point where the stem meets the head, so the stem lines up with the text. */
function Glyph({ kind, down }: { kind: Kind; down: boolean }) {
  const top = kind === 'pair' ? -84 : down ? -16 : -68;
  const width = kind === 'pair' ? 104 : 64;
  const side = down ? 11.4 : -11.4;
  return (
    <svg viewBox={`-32 ${top} ${width} ${kind === 'pair' ? 100 : 84}`} aria-hidden="true">
      <path d={kind === 'half' ? HOLLOW : HEAD} fillRule="evenodd" transform={`translate(${side} 0)`} />
      {kind === 'pair' ? (
        <>
          <path d={HEAD} transform={`translate(${42 + side} ${-GAP})`} />
          <path d="M-1.2-3V-65L43.2-77V-23H40.8V-67L1.2-56V-3Z" />
        </>
      ) : (
        <path d={down ? `M-1.2 3V${STEM}H1.2V3Z` : `M-1.2-3V-${STEM}H1.2V-3Z`} />
      )}
      {kind === 'eighth' && <path d={FLAG} transform={down ? 'scale(1 -1)' : undefined} />}
    </svg>
  );
}

/** Repeat signs at both ends: the bar loops. */
function RepeatBar({ end }: { end?: boolean }) {
  return (
    <svg
      className={end ? styles.barEnd : styles.barStart}
      style={{ '--bar': `${lineAt(4, end ? 1 : 0, false).toFixed(1)}px` } as CSSProperties}
      viewBox={`0 0 24 ${4 * GAP}`}
    >
      <path d={`M0-.6H5V${4 * GAP + 0.6}H0ZM9-.6H10.6V${4 * GAP + 0.6}H9Z`} />
      <circle cx="18" cy={1.5 * GAP} r="3" />
      <circle cx="18" cy={2.5 * GAP} r="3" />
    </svg>
  );
}

/** Per feature numbers for the stylesheet. Fixed decimals keep the server and client markup identical. */
function layout({ line }: Feature, i: number) {
  const down = i % 2 === 1;
  const u = place(i);
  const bend = wave(u + (down ? 0.01 : -0.01)) * SAG;
  return {
    '--x': `${(u * 100).toFixed(2)}%`,
    '--dip': `${(SAG + (down ? -bend : bend)).toFixed(1)}px`,
    '--drop': `${HANG + (down ? line : 4 - line) * GAP}px`,
    '--reach': `${(PHONE.text - lineAt(line, (i + 0.05) / FEATURES.length, true)).toFixed(1)}px`,
  } as CSSProperties;
}

export function StaffScene() {
  const root = useRef<HTMLElement>(null);
  const play = useRef<(i: number) => void>(() => {});

  useEffect(() => {
    const section = root.current!;
    const find = <T extends Element>(name: string) => [...section.querySelectorAll<T>(`[data-part="${name}"]`)];
    const [staff] = find<HTMLElement>('staff');
    const [head] = find<HTMLElement>('playhead');
    const strings = { across: find<SVGPathElement>('across'), down: find<SVGPathElement>('down') };
    const items = find<HTMLElement>('feature');
    const notes = find<HTMLElement>('note');
    const phone = matchMedia(VERTICAL);
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');

    let vertical = phone.matches;
    let size = 1; // px per u
    let start = 0; // the visible end of the strings, in px from u = 0
    let length = 1;
    let noteAt: number[] = [];
    let progress = 0;
    let inView = false;
    let frame = 0;
    let last = 0;
    const rings = new Map<number, { at: number; time: number }>();
    const timers: number[] = [];

    const rest = (line: number) => {
      strings.across[line].setAttribute('d', restPath(line, false));
      strings.down[line].setAttribute('d', restPath(line, true));
    };

    const measure = () => {
      vertical = phone.matches;
      const box = (vertical ? staff.firstElementChild! : staff).getBoundingClientRect();
      const view = (vertical ? staff : section).getBoundingClientRect();
      size = vertical ? box.height : box.width;
      start = vertical ? view.top - box.top : view.left - box.left;
      length = vertical ? view.height : view.width;
      noteAt = items.map((item) => {
        const { left, top } = item.getBoundingClientRect();
        return vertical ? top - box.top + 5 : left - box.left; // the head sits a little into the row
      });
    };

    /** A standing wave that starts at the note, spreads along the line and dies out. */
    const drawRing = (line: number, at: number, t: number) => {
      const swing = (vertical ? 5 : 8.5) * Math.exp(-t / 0.5) * Math.cos(t * 44);
      const reach = (vertical ? 90 : 170) + t * 420;
      const k = (2 * Math.PI) / (vertical ? 110 : 190);
      let d = '';
      for (let x = start - 6; x <= start + length + 6; x += 6) {
        const far = x - at;
        const ends = Math.max(0, Math.min(1, (x - start) / 60, (start + length - x) / 60));
        const bend = swing * ends * Math.cos(k * far) * Math.exp(-((far / reach) ** 2));
        const u = x / size;
        d += `${d ? 'L' : 'M'}${point(u, lineAt(line, u, vertical) + bend, vertical)}`;
      }
      (vertical ? strings.down : strings.across)[line].setAttribute('d', d);
    };

    const canMove = () => !reduced.matches && document.documentElement.dataset.motion !== 'off';

    const pluck = (i: number) => {
      const { line, kind } = FEATURES[i];
      items[i].dataset.lit = '';
      clearTimeout(timers[i]);
      timers[i] = window.setTimeout(() => delete items[i].dataset.lit, 1700);
      if (!canMove()) return;

      const now = performance.now();
      rings.set(line, { at: noteAt[i], time: now });
      if (kind === 'pair') rings.set(line + 1, { at: noteAt[i] + (vertical ? 27 : 42), time: now + 140 });
      // On the phone the odd glyphs are turned the other way, so their "up" is flipped.
      const up = vertical && i % 2 ? 1 : -1;
      notes[i].getAnimations().forEach((animation) => animation.cancel());
      notes[i].animate(
        [
          { transform: 'none', easing: 'cubic-bezier(.2,.7,.4,1)' },
          { transform: `translateY(${up * 17}px)`, offset: 0.34, easing: 'cubic-bezier(.6,0,.8,.4)' },
          { transform: 'none', offset: 0.68, easing: 'cubic-bezier(.2,.7,.4,1)' },
          { transform: `translateY(${up * 4}px)`, offset: 0.84, easing: 'cubic-bezier(.6,0,.8,.4)' },
          { transform: 'none' },
        ],
        620,
      );
    };
    play.current = pluck;

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const before = start + progress * length;
      progress += Math.min(now - last, 50) / 1000 / LOOP;
      last = now;
      const x = start + progress * length;
      noteAt.forEach((at, i) => {
        if (before < at && x >= at) pluck(i);
      });
      if (progress >= 1) progress = 0;

      const across = wave(x / size) * (vertical ? PHONE.sag : SAG);
      head.style.transform = vertical
        ? `translate3d(${across}px,${x - start}px,0)`
        : `translate3d(${x}px,${across}px,0)`;

      rings.forEach(({ at, time }, line) => {
        const t = (now - time) / 1000;
        if (t < 0) return;
        if (t < RING) return drawRing(line, at, t);
        rings.delete(line);
        rest(line);
      });
    };

    const sync = () => {
      const run = inView && !document.hidden && canMove();
      section.toggleAttribute('data-playing', canMove());
      if (run && !frame) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
      } else if (!run && frame) {
        cancelAnimationFrame(frame);
        frame = 0;
        rings.forEach((_, line) => rest(line));
        rings.clear();
        notes.forEach((note) => note.getAnimations().forEach((animation) => animation.cancel()));
      }
    };

    const resize = new ResizeObserver(() => {
      rings.forEach((_, line) => rest(line));
      rings.clear();
      measure();
    });
    resize.observe(section);
    const view = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      sync();
    });
    view.observe(staff);
    const motion = new MutationObserver(sync);
    motion.observe(document.documentElement, { attributes: true, attributeFilter: ['data-motion'] });
    reduced.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    measure();

    return () => {
      cancelAnimationFrame(frame);
      timers.forEach(clearTimeout);
      resize.disconnect();
      view.disconnect();
      motion.disconnect();
      reduced.removeEventListener('change', sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, []);

  return (
    <section id="features" data-scene="features" className={styles.scene} ref={root}>
      <header className={styles.head}>
        <h2>The music keeps going.</h2>
        <p>Six things Bread does while you listen.</p>
      </header>

      <div className={styles.stage}>
        <div className={styles.staff} style={{ '--staff': `${STAFF_HEIGHT}px` } as CSSProperties} data-part="staff" aria-hidden="true">
          <svg className={styles.down} viewBox={`0 0 ${PHONE.width} 1000`} preserveAspectRatio="none">
            {LINES.map((line) => <path key={line} data-part="down" d={restPath(line, true)} />)}
          </svg>
          <svg className={styles.across} viewBox={`0 0 1000 ${STAFF_HEIGHT}`} preserveAspectRatio="none">
            {LINES.map((line) => <path key={line} data-part="across" d={restPath(line, false)} />)}
          </svg>
          <RepeatBar />
          <RepeatBar end />
          <div className={styles.playhead} data-part="playhead" />
        </div>

        {/* The list is display: contents on desktop, which drops its role in some browsers. */}
        <ul className={styles.list} role="list">
          {FEATURES.map((feature, i) => (
            // A click anywhere on the feature counts; the button is there for keyboards and screen readers.
            <li
              key={feature.title}
              className={i % 2 ? styles.below : styles.above}
              style={layout(feature, i)}
              data-part="feature"
              onClick={() => play.current(i)}
              onPointerEnter={(event) => event.pointerType === 'mouse' && play.current(i)}
            >
              <h3>{feature.title}</h3>
              <p>{feature.text}</p>
              <button
                type="button"
                className={feature.kind === 'pair' ? styles.pair : undefined}
                aria-label={`Pluck the note for ${feature.title}`}
                onFocus={(event) => event.currentTarget.matches(':focus-visible') && play.current(i)}
              >
                <span data-part="note"><Glyph kind={feature.kind} down={i % 2 === 1} /></span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
