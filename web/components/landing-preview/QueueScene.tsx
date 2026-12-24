'use client';

import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, type CSSProperties } from 'react';
import { flushSync } from 'react-dom';
import { ArrowUpToLine, Heart, SkipForward } from 'lucide-react';
import styles from './queueScene.module.css';

const TRACKS: Record<string, { title: string; artist: string; seconds: number }> = {
  'instant-crush': { title: 'Instant Crush', artist: 'Daft Punk', seconds: 337 },
  'less-i-know': { title: 'The Less I Know The Better', artist: 'Tame Impala', seconds: 216 },
  'not-like-us': { title: 'Not Like Us', artist: 'Kendrick Lamar', seconds: 274 },
  bubbletea: { title: 'BUBBLETEA', artist: 'Quebonafide', seconds: 284 },
  'new-gold': { title: 'New Gold', artist: 'Gorillaz', seconds: 215 },
};
const FULL = Object.keys(TRACKS).length;
const VOTES = 3;
const FRIENDS = ['mika', 'remi', 'nova'] as const;
type Friend = (typeof FRIENDS)[number];
type Who = Friend | 'you';

interface State {
  /** The playing track first, then what comes after it. */
  order: string[];
  /** The row in somebody's hand. It keeps the slot it was lifted from, its card does the travelling. */
  held: { id: string; slot: number } | null;
  /** The skipped track on its way out, with the votes and hearts it left with. */
  leaving: { id: string; votes: Who[]; likes: Who[] } | null;
  votes: Who[];
  likes: Who[];
  /** Who touched each track last, and how. */
  hands: Record<string, { who: Who; did: 'added' | 'moved' }>;
  /** The last touched row passes over the others. */
  front: string | null;
}

type Action =
  | { type: 'add'; id: string; at: number; who: Who }
  | { type: 'grab'; id: string }
  | { type: 'move'; id: string; to: number; who: Who }
  | { type: 'vote' | 'like'; who: Who }
  | { type: 'release' | 'skip' | 'gone' | 'settle' };

const START: State = {
  order: ['instant-crush', 'less-i-know', 'not-like-us', 'bubbletea'],
  held: null,
  leaving: null,
  votes: [],
  likes: ['nova'],
  hands: {
    'instant-crush': { who: 'nova', did: 'added' },
    'less-i-know': { who: 'remi', did: 'added' },
    'not-like-us': { who: 'mika', did: 'added' },
    bubbletea: { who: 'nova', did: 'added' },
  },
  front: null,
};

const insert = (list: string[], at: number, id: string) => [...list.slice(0, at), id, ...list.slice(at)];

function reduce(state: State, action: Action): State {
  switch (action.type) {
    case 'add':
      if (state.order.includes(action.id)) return state;
      return {
        ...state, front: action.id,
        order: insert(state.order, action.at, action.id),
        hands: { ...state.hands, [action.id]: { who: action.who, did: 'added' } },
      };
    case 'grab':
      return { ...state, front: action.id, held: { id: action.id, slot: state.order.indexOf(action.id) } };
    case 'move': {
      // The playing track stays put, everything else can go anywhere behind it.
      if (state.order.indexOf(action.id) < 1) return state;
      const rest = state.order.filter(id => id !== action.id);
      return {
        ...state, front: action.id,
        order: insert(rest, Math.max(1, action.to), action.id),
        hands: { ...state.hands, [action.id]: { who: action.who, did: 'moved' } },
      };
    }
    case 'vote': return state.votes.includes(action.who) ? state : { ...state, votes: [...state.votes, action.who] };
    case 'like': return state.likes.includes(action.who) ? state : { ...state, likes: [...state.likes, action.who] };
    case 'skip': {
      if (state.order.length < 2) return state;
      const [id, ...order] = state.order;
      return { ...state, order, votes: [], likes: [], leaving: { id, votes: state.votes, likes: state.likes } };
    }
    case 'release': return { ...state, held: null };
    case 'gone': return { ...state, leaving: null };
    case 'settle': return { ...state, held: null, leaving: null, votes: [] };
  }
}

interface Point { x: number; y: number }

const SPRING = 'cubic-bezier(.3, 1.32, .45, 1)';
const lifted = ({ x, y }: Point) => `translate(${x.toFixed(1)}px, ${(y - 3).toFixed(1)}px) rotate(-1.5deg) scale(1.03)`;
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
const isCalm = () => document.documentElement.dataset.motion === 'off' || matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The way a hand gets somewhere: a slight arc, quick at first, a hair too far and back. */
function trace(from: Point, to: Point, bend: number) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy) || 1;
  const past = Math.min(5, length * 0.03) / length;
  return (t: number): Point => {
    const reach = Math.min(1, t / 0.8) ** 0.86;
    const eased = reach ** 3 * (10 - 15 * reach + 6 * reach * reach);
    const back = Math.max(0, (t - 0.8) / 0.2);
    const along = eased * (1 + past) - past * back * back * (3 - 2 * back);
    const arc = Math.sin(Math.PI * Math.min(1, eased)) * bend;
    return { x: from.x + dx * along - (dy / length) * arc, y: from.y + dy * along + (dx / length) * arc };
  };
}
const sample = <T,>(steps: number, read: (t: number) => T) => Array.from({ length: steps + 1 }, (_, i) => read(i / steps));

function useQueueShow() {
  const [state, dispatch] = useReducer(reduce, START);
  const stageRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const now = useRef(state);
  const seen = useRef<{ slots: Map<string, number>; held: string | null; leaving: string | null }>({ slots: new Map(), held: null, leaving: null });
  /** Everything in motion, timers included, so one switch pauses it all. The script's own part can be interrupted. */
  const live = useRef(new Map<Animation, { el: HTMLElement; scripted: boolean }>());
  const running = useRef(false);
  /** Nobody starts anything new while the visitor is aiming at a row. */
  const busyUntil = useRef(0);
  const showRef = useRef<{ interrupt: () => void } | null>(null);

  const act = useCallback((action: Action) => flushSync(() => dispatch(action)), []);
  const rowOf = useCallback((id: string) => listRef.current!.querySelector<HTMLElement>(`[data-id="${id}"]`)!, []);
  const cardOf = useCallback((id: string) => rowOf(id).firstElementChild as HTMLElement, [rowOf]);
  const slotY = useCallback((slot: number) => {
    const css = getComputedStyle(listRef.current!);
    return slot ? parseFloat(css.getPropertyValue('--big')) + (slot - 1) * parseFloat(css.getPropertyValue('--row')) : 0;
  }, []);

  const play = useCallback((el: HTMLElement, frames: Keyframe[] | null, timing: KeyframeAnimationOptions, scripted = false) => {
    const animation = el.animate(frames, { fill: 'both', ...timing });
    if (!running.current) animation.pause();
    live.current.set(animation, { el, scripted });
    const end = frames?.at(-1)?.transform;
    const done = animation.finished.then(
      () => {
        if (end !== undefined) el.style.transform = end === 'none' ? '' : String(end);
        live.current.delete(animation);
        animation.cancel();
      },
      error => { live.current.delete(animation); throw error; },
    );
    // Most movements are not awaited, and being interrupted is not an error.
    done.catch(() => {});
    return done;
  }, []);

  const halt = useCallback((match: (entry: { el: HTMLElement; scripted: boolean }) => boolean, freeze = true) => {
    for (const [animation, entry] of [...live.current]) {
      if (!match(entry)) continue;
      if (freeze && animation.effect && (animation.effect as KeyframeEffect).getKeyframes().length) entry.el.style.transform = getComputedStyle(entry.el).transform;
      live.current.delete(animation);
      animation.cancel();
    }
  }, []);

  // Rows sit where CSS puts their slot. When the order changes this plays the way there from where each one was.
  useLayoutEffect(() => {
    now.current = state;
    const before = seen.current;
    const slots = new Map(state.order.map((id, slot) => [id, state.held?.id === id ? state.held.slot : slot]));
    seen.current = { slots, held: state.held?.id ?? null, leaving: state.leaving?.id ?? null };
    if (!before.slots.size) return;
    if (isCalm()) {
      halt(entry => listRef.current!.contains(entry.el), false);
      for (const id of state.order) cardOf(id).style.transform = '';
      return;
    }
    const left = state.leaving && before.leaving !== state.leaving.id ? state.leaving.id : null;

    for (const [id, slot] of slots) {
      const was = before.slots.get(id);
      if (was === undefined) continue;
      const row = rowOf(id);
      if (before.held === id && !state.held) {
        // Let go: the slot changes at once and the card falls into it from the hand.
        const card = cardOf(id);
        const hand = getComputedStyle(card).transform;
        card.style.transform = '';
        play(card, [
          { transform: `translate(0px, ${slotY(was) - slotY(slot)}px) ${hand === 'none' ? 'matrix(1, 0, 0, 1, 0, 0)' : hand}` },
          { transform: 'translate(0px, 0px) matrix(1, 0, 0, 1, 0, 0)' },
        ], { duration: 380, easing: SPRING }).then(() => { card.style.transform = ''; }, () => {});
        continue;
      }
      if (was === slot) continue;
      const moving = [...live.current.values()].some(entry => entry.el === row);
      const from = moving ? new DOMMatrix(getComputedStyle(row).transform).m42 : slotY(was);
      halt(entry => entry.el === row, false);
      row.style.transform = '';
      play(row, [{ transform: `translateY(${from}px)` }, { transform: `translateY(${slotY(slot)}px)` }], {
        duration: 520, easing: SPRING, delay: left ? 170 + slot * 35 : 0,
      }).then(() => { row.style.transform = ''; }, () => {});
      if (state.front === id && !left) play(cardOf(id).firstElementChild as HTMLElement, [{ opacity: 1 }, { opacity: 1, offset: 0.55 }, { opacity: 0 }], { duration: 620 });
    }

    if (left) {
      if (rowOf(left).contains(document.activeElement)) rowOf(state.order[0]).querySelector<HTMLElement>('[data-skip]')?.focus({ preventScroll: true });
      play(cardOf(left), [
        { transform: 'translate(0%, 0px) rotate(0deg) scale(1)', opacity: 1, easing: 'cubic-bezier(.3, 0, .4, 1)' },
        { transform: 'translate(-2.5%, 4px) rotate(-1.2deg) scale(.99)', opacity: 1, offset: 0.2, easing: 'cubic-bezier(.5, 0, .7, .6)' },
        { transform: 'translate(34%, -46px) rotate(6deg) scale(.96)', opacity: 0.9, offset: 0.68, easing: 'linear' },
        { transform: 'translate(62%, -92px) rotate(11deg) scale(.92)', opacity: 0 },
      ], { duration: 540 }).then(() => { if (now.current.leaving?.id === left) act({ type: 'gone' }); }, () => {});
    }
  }, [state, act, cardOf, halt, play, rowOf, slotY]);

  // The clock runs only while somebody can see it and has not asked for calm.
  useEffect(() => {
    const stage = stageRef.current!;
    let visible = false;
    const update = () => {
      running.current = visible && !document.hidden && document.documentElement.dataset.motion !== 'off';
      stage.dataset.running = String(running.current);
      for (const animation of live.current.keys()) if (running.current) animation.play(); else animation.pause();
    };
    const sight = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; update(); }, { threshold: 0.2 });
    const motion = new MutationObserver(update);
    sight.observe(stage);
    motion.observe(document.documentElement, { attributes: true, attributeFilter: ['data-motion'] });
    document.addEventListener('visibilitychange', update);
    return () => { sight.disconnect(); motion.disconnect(); document.removeEventListener('visibilitychange', update); };
  }, []);

  // The show: four short acts in a circle, each working on whatever order it finds.
  useEffect(() => {
    const stage = stageRef.current!;
    const list = listRef.current!;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const cursorOf = (who: Friend) => stage.querySelector<HTMLElement>(`[data-cursor="${who}"]`)!;
    const wait = (duration: number) => play(stage, null, { duration }, true);

    const at = (el: HTMLElement, x: number, y: number): Point => {
      const box = el.getBoundingClientRect();
      const origin = stage.getBoundingClientRect();
      return { x: box.left - origin.left + box.width * x, y: box.top - origin.top + box.height * y };
    };
    const slotAt = (slot: number, x: number): Point => {
      const top = at(list, x, 0);
      return { x: top.x, y: top.y + slotY(slot) + (slotY(2) - slotY(1)) / 2 };
    };
    /** Narrow screens get flatter arcs, so names stay on them. */
    const roomy = () => Math.min(1, stage.clientWidth / 640);
    const homeOf = (who: Friend): Point => ({ x: cursorOf(who).offsetLeft, y: cursorOf(who).offsetTop });
    const placeOf = (who: Friend): Point => {
      const offset = new DOMMatrix(getComputedStyle(cursorOf(who)).transform);
      const home = homeOf(who);
      return { x: home.x + offset.m41, y: home.y + offset.m42 };
    };
    const follow = (who: Friend, path: (t: number) => Point, duration: number) => {
      const home = homeOf(who);
      const el = cursorOf(who);
      halt(entry => entry.el === el);
      return play(el, sample(36, t => {
        const { x, y } = path(t);
        return { transform: `translate(${(x - home.x).toFixed(1)}px, ${(y - home.y).toFixed(1)}px)` };
      }), { duration }, true);
    };
    const glide = (who: Friend, to: Point) => {
      const from = placeOf(who);
      const length = Math.hypot(to.x - from.x, to.y - from.y);
      const duration = Math.min(980, 380 + length * 1.1);
      const bend = Math.min(46, length * 0.13) * roomy() * (to.x > from.x ? -1 : 1);
      return { duration, done: follow(who, trace(from, to, bend), duration) };
    };
    const goHome = (who: Friend) => {
      const home = homeOf(who);
      return glide(who, { x: home.x + (Math.random() - 0.5) * 16, y: home.y + (Math.random() - 0.5) * 16 });
    };
    const press = (who: Friend) => {
      const [hand, ring] = cursorOf(who).querySelectorAll<HTMLElement>('[data-hand], [data-ring]');
      play(hand, [{ transform: 'scale(1)' }, { transform: 'scale(.84)', offset: 0.35 }, { transform: 'none' }], { duration: 240, easing: 'ease-out' });
      play(ring, [{ transform: 'scale(.2)', opacity: 0.9 }, { transform: 'scale(1)', opacity: 0 }], { duration: 460, easing: 'ease-out' });
    };

    const dropIn = async () => {
      while (now.current.order.length < FULL) {
        const { order, leaving } = now.current;
        const id = Object.keys(TRACKS).find(track => !order.includes(track) && track !== leaving?.id);
        if (!id) return;
        const slot = Math.min(2, order.length);
        const start = placeOf('remi');
        const target = slotAt(slot, 0.3);
        const throwing = glide('remi', target);
        await wait(throwing.duration * 0.34);
        act({ type: 'add', id, at: slot, who: 'remi' });
        // It comes from his side, already on its way when it shows.
        const away = Math.sign(start.x - target.x) || -1;
        const card = cardOf(id);
        play(card, [
          { transform: `translate(${away * Math.min(180, list.clientWidth * 0.45)}px, ${Math.max(-70, Math.min(70, start.y - target.y))}px) rotate(${away * 5}deg) scale(.95)`, opacity: 0 },
          { opacity: 1, offset: 0.32 },
          { transform: 'translate(0px, 0px) rotate(0deg) scale(1)', opacity: 1 },
        ], { duration: 640, easing: 'cubic-bezier(.22, 1.2, .4, 1)' }).then(() => { card.style.transform = ''; }, () => {});
        play(card.firstElementChild as HTMLElement, [{ opacity: 1 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }], { duration: 860 });
        await throwing.done;
        await wait(240);
        goHome('remi');
        await wait(320);
      }
    };

    const pullForward = async () => {
      const { order, hands } = now.current;
      const from = order.length - 1;
      // A track the visitor just put next stays next.
      const to = hands[order[1]]?.who === 'you' ? 2 : 1;
      if (from <= to) return;
      const id = order[from];
      const card = cardOf(id);
      await glide('mika', slotAt(from, 0.54)).done;
      await wait(110);
      press('mika');
      act({ type: 'grab', id });
      await play(card, [{ transform: 'translate(0px, 0px) rotate(0deg) scale(1)' }, { transform: lifted({ x: 0, y: 0 }) }], { duration: 190, easing: SPRING }, true);

      const start = placeOf('mika');
      const path = trace(start, { x: start.x + 5, y: start.y + slotY(to) - slotY(from) }, 20 * roomy());
      const duration = 560 + (from - to) * 190;
      const travel = follow('mika', path, duration);
      play(card, sample(36, t => {
        // The card trails the hand by a breath.
        const { x, y } = path(Math.max(0, t - 0.02 * (1 - t)));
        return { transform: lifted({ x: x - start.x, y: y - start.y }) };
      }), { duration }, true);

      const rowHeight = slotY(2) - slotY(1);
      let passed = from;
      let spent = 0;
      for (const t of sample(60, value => value)) {
        const slot = Math.max(to, Math.min(from, Math.round(from + (path(t).y - start.y) / rowHeight)));
        if (slot >= passed) continue;
        await wait(t * duration - spent);
        spent = t * duration;
        passed = slot;
        act({ type: 'move', id, to: slot, who: 'mika' });
      }
      await travel;
      await wait(120);
      act({ type: 'release' });
      await wait(420);
    };

    const voteSkip = async () => {
      if (now.current.order.length < 3 && !now.current.votes.length) return;
      const voters = FRIENDS.filter(who => !now.current.votes.includes(who)).slice(0, VOTES - now.current.votes.length);
      for (const [turn, who] of voters.entries()) {
        const button = rowOf(now.current.order[0]).querySelector<HTMLElement>('[data-skip]')!;
        await glide(who, at(button, 0.34 + turn * 0.2, 0.62)).done;
        press(who);
        act({ type: 'vote', who });
        await wait(150);
        if (who !== 'nova') goHome(who);
      }
      await wait(300);
      act({ type: 'skip' });
      await wait(820);
    };

    const like = async () => {
      if (!now.current.likes.includes('nova')) {
        const heart = rowOf(now.current.order[0]).querySelector<HTMLElement>('[data-heart]')!;
        const spot = at(heart, 0.5, 0.6);
        // On a phone the heart is close to the edge, and her name should stay readable.
        await glide('nova', { ...spot, x: Math.min(spot.x, stage.clientWidth - 50) }).done;
        await wait(90);
        press('nova');
        act({ type: 'like', who: 'nova' });
        await wait(900);
      }
      goHome('nova');
      await wait(1300);
    };

    const acts = [dropIn, pullForward, voteSkip, like];
    let turn = 0;
    let beat = 500;
    let run = 0;

    const interrupt = () => {
      halt(entry => entry.scripted);
      if (now.current.held) act({ type: 'release' });
    };
    const perform = async () => {
      const mine = ++run;
      while (run === mine) {
        try {
          await wait(beat);
          while (performance.now() < busyUntil.current) await wait(200);
          await acts[turn]();
          turn = (turn + 1) % acts.length;
          beat = 60;
        } catch (error) {
          if ((error as Error).name !== 'AbortError') throw error;
          // The visitor stepped in. Look at it for a moment, then carry on, finishing a vote that has begun.
          const voting = now.current.votes.length > 0;
          turn = voting ? acts.indexOf(voteSkip) : (turn + 1) % acts.length;
          beat = voting ? 350 : 1500;
        }
      }
    };
    const stop = () => {
      run += 1;
      halt(() => true, false);
      for (const who of FRIENDS) cursorOf(who).style.transform = '';
      dispatch({ type: 'settle' });
    };
    const start = () => { if (!reduced.matches) void perform(); };
    const swap = () => { stop(); start(); };

    // After a resize the hands are nowhere sensible, so they start again from home.
    let width = stage.clientWidth;
    const size = new ResizeObserver(() => {
      if (stage.clientWidth === width) return;
      width = stage.clientWidth;
      interrupt();
      for (const who of FRIENDS) cursorOf(who).style.transform = '';
    });
    size.observe(stage);
    reduced.addEventListener('change', swap);
    showRef.current = { interrupt };
    start();
    return () => { size.disconnect(); reduced.removeEventListener('change', swap); showRef.current = null; stop(); };
  }, [act, cardOf, halt, play, rowOf, slotY]);

  const playNext = (id: string) => {
    if (state.order.indexOf(id) < 2) return;
    showRef.current?.interrupt();
    act({ type: 'move', id, to: 1, who: 'you' });
  };
  const vote = () => {
    if (now.current.votes.includes('you') || now.current.votes.length >= VOTES) return;
    showRef.current?.interrupt();
    if (isCalm()) {
      act({ type: 'skip' });
      act({ type: 'gone' });
    } else act({ type: 'vote', who: 'you' });
  };
  const aim = (ms: number) => { busyUntil.current = performance.now() + ms; };
  return { state, stageRef, listRef, playNext, vote, like: () => act({ type: 'like', who: 'you' }), aim };
}

export function QueueScene() {
  const { state, stageRef, listRef, playNext, vote, like, aim } = useQueueShow();
  const { order, held, leaving } = state;
  const minutes = Math.round(order.reduce((sum, id) => sum + TRACKS[id].seconds, 0) / 60);

  return <section id="queue" data-scene="queue" className={styles.scene} aria-labelledby="queue-title">
    <div className={styles.inner}>
      <div className={styles.copy}>
        <h2 id="queue-title">A queue everyone can shape.</h2>
        <p>Anyone in the channel can add a track, pull one forward or vote the current one off. Try it here: move a song and the others will work around you.</p>
        <small>DJ roles and vote skip stay in your admins&rsquo; hands.</small>
      </div>
      <div ref={stageRef} className={styles.stage}>
        <div className={styles.panel} data-room={order.length < FULL || undefined}>
          <div className={styles.head}><span>Queue</span><span>{order.length} tracks, {minutes} min</span></div>
          <ol ref={listRef} className={styles.list} aria-label="Shared queue, playing track first"
            onPointerMove={event => { if (event.pointerType === 'mouse') aim(900); }} onFocus={() => aim(4000)} onKeyDown={() => aim(4000)}>
            {[...(leaving ? [leaving.id] : []), ...order].map(id => {
              const gone = leaving?.id === id;
              const slot = gone ? 0 : order.indexOf(id);
              const { title, artist, seconds } = TRACKS[id];
              const hand = state.hands[id];
              const votes = gone ? leaving.votes : state.votes;
              const likes = gone ? leaving.likes : state.likes;
              return <li key={id} data-id={id} className={styles.row} data-current={slot === 0 || undefined} data-next={slot === 1 || undefined}
                data-held={held?.id === id || undefined} data-front={state.front === id || undefined} data-leaving={gone || undefined}
                aria-hidden={gone || undefined} inert={gone} style={{ '--slot': held?.id === id ? held.slot : slot } as CSSProperties}>
                <div className={styles.card}>
                  <span className={styles.plate} />
                  <img className={styles.cover} src={`/assets/landing-preview/${id}.jpg`} width={600} height={600} alt="" loading="lazy" draggable={false} />
                  <div className={styles.words}>
                    <b>{title}</b>
                    <span>{artist}<time>{clock(seconds)}</time></span>
                  </div>
                  {slot === 0 ? <>
                    {votes.length > 0 && <span className={styles.shine} aria-hidden="true"><i key={votes.length} /></span>}
                    <div className={styles.controls}>
                      <button type="button" data-skip className={styles.skip} aria-label={`Vote to skip ${title}`} disabled={order.length < 2} onClick={vote}>
                        <SkipForward size={16} aria-hidden="true" />Skip
                        <span className={styles.votes} aria-hidden="true">{Array.from({ length: VOTES }, (_, i) => <i key={i} data-who={votes[i]} />)}</span>
                        <span className={styles.tally}>{votes.length}/{VOTES}</span>
                      </button>
                      <button type="button" data-heart className={styles.heart} aria-label={`Like ${title}`} aria-pressed={likes.includes('you')} data-who={likes.at(-1)} onClick={like}>
                        <Heart key={likes.length} size={20} aria-hidden="true" />
                        {likes.length > 0 && <Heart key={`up${likes.length}`} className={styles.float} size={14} aria-hidden="true" />}
                      </button>
                      {votes.includes('you') && <span className={styles.you}>you</span>}
                    </div>
                  </> : <div className={styles.side}>
                    {hand.who === 'you'
                      ? <span className={styles.you}>you</span>
                      : <span className={styles.hand}>{hand.did} by <b data-who={hand.who}>{hand.who}</b></span>}
                    <button type="button" className={styles.next} aria-label={slot === 1 ? `${title} plays next` : `Play ${title} next`} aria-disabled={slot === 1 || undefined} onClick={() => playNext(id)}>
                      {slot === 1 ? 'Next' : <><ArrowUpToLine size={16} aria-hidden="true" /><span>Play next</span></>}
                    </button>
                  </div>}
                </div>
              </li>;
            })}
          </ol>
        </div>
        {FRIENDS.map(who => <div key={who} data-cursor={who} data-who={who} className={styles.cursor} aria-hidden="true">
          <div className={styles.drift}><div data-hand className={styles.pointer}>
            <svg width="20" height="22" viewBox="0 0 20 22"><path d="M2 1.8 17.6 11l-7 1.7-3.4 6.6Z" /></svg>
            <span>{who}</span>
          </div></div>
          <i data-ring className={styles.ring} />
        </div>)}
      </div>
    </div>
  </section>;
}
