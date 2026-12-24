import type { BreadId } from '@/components/activity/runner/breads';
import { EASE, Loop } from '../motion';
import { HEADPHONES, SKIP, SLEEVES } from './sprites';
import { Bread, Cover, INK, Part, Pixels, Stage, Words } from './Stage';

export type Rule = 'everyone' | 'votes' | 'dj-away-open' | 'dj-away-votes';

const CROWD: { name: string; bread: BreadId; x: number }[] = [
  { name: 'a', bread: 'rye', x: 56 },
  { name: 'b', bread: 'croissant', x: 138 },
  { name: 'dj', bread: 'bagel', x: 220 },
  { name: 'c', bread: 'butter', x: 302 },
  { name: 'd', bread: 'cinnamon', x: 384 },
];
const SHELF = 150;
const BUTTON = { x: 336, y: 125 };
const slot = (index: number) => ({ x: 158 + index * 22, y: 125 });

/** How many of the listeners in the picture have to press. */
export const votesNeeded = (share: number, listeners: number) => Math.max(1, Math.ceil(listeners * share));

function story(rule: Rule, share: number) {
  const loop = new Loop(6, rule === 'everyone' ? 1.35 : rule === 'votes' ? 1.9 : 2.6);
  const happy: number[] = [];
  let cover = 0;

  // A press leaves the bread that made it and lands on the button, or in the next empty slot.
  const press = (who: string, at: number, to: { x: number; y: number }) => {
    const from = CROWD.find(({ name }) => name === who)!;
    loop.hop(who, at, 26)
      .set(`press-${who}`, at + 0.24, { x: from.x, y: 188, o: 1, sx: 0.6, sy: 0.6 })
      .move(`press-${who}`, at + 0.24, 0.36, { ...to, sx: 1, sy: 1 }, EASE.both);
    return at + 0.6;
  };
  const drop = (who: string, at: number) => loop.move(`press-${who}`, at, 0.12, { o: 0, sx: 1.6, sy: 1.6 });
  const skip = (at: number) => {
    loop.move('button', at, 0.08, { sx: 0.86, sy: 0.8 }).move('button', at + 0.08, 0.35, { sx: 1, sy: 1 }, EASE.spring)
      .set('flash', at, { o: 0.9 }).move('flash', at, 0.45, { o: 0 })
      .move(`cover-${cover}`, at + 0.05, 0.3, { x: -76 }, EASE.in);
    cover = 1 - cover;
    loop.set(`cover-${cover}`, at + 0.1, { x: 76 }).move(`cover-${cover}`, at + 0.14, 0.4, { x: 0 })
      .set('time', at + 0.1, { sx: 0.02 }).move('time', at + 0.12, 2.2, { sx: 0.4 }, EASE.line);
    happy.push(at + 0.15);
  };

  loop.start('cover-1', { x: 76 }).start('flash', { o: 0 }).start('time', { sx: 0.45 }).move('time', 0, 0.5, { sx: 0.55 }, EASE.line);
  CROWD.forEach(({ name }) => loop.start(`press-${name}`, { o: 0 }));

  const vote = (voters: string[], needed: number, at: number, gap: number) => {
    const used = voters.slice(0, needed);
    const landed = used.map((who, index) => press(who, at + index * gap, slot(index)));
    const done = (landed.at(-1) ?? at) + 0.2;
    used.forEach((who) => drop(who, done));
    skip(done);
    return done;
  };

  if (rule === 'everyone') {
    const first = press('a', 0.6, BUTTON);
    drop('a', first);
    skip(first);
    const second = press('c', 3.3, BUTTON);
    drop('c', second);
    skip(second);
  } else if (rule === 'votes') {
    const needed = votesNeeded(share, 5);
    const done = vote(['a', 'c', 'b', 'd', 'dj'], needed, 0.4, 0.4);
    const second = press('dj', Math.max(done + 1.2, 3.8), BUTTON);
    drop('dj', second);
    skip(second);
  } else {
    // The DJ steps out, and what a press is worth now depends on the setting.
    loop.walk('dj', 0.2, 1, 270).walk('dj', 4.9, 1, 0);
    if (rule === 'dj-away-open') {
      const first = press('c', 1.7, BUTTON);
      drop('c', first);
      skip(first);
      const second = press('b', 3.5, BUTTON);
      drop('b', second);
      skip(second);
    } else {
      const done = vote(['c', 'b', 'a', 'd'], votesNeeded(share, 4), 1.5, 0.42);
      const extra = press('b', Math.max(done + 0.8, 4), slot(0));
      drop('b', extra + 0.7);
      loop.set('cover-0', 5.8, { x: 0 }).set('cover-1', 5.8, { x: 76 });
    }
  }

  const cheer = (name: string, moving: [number, 'run' | 'stand'][] = []) => {
    const plan: [number, 'run' | 'stand' | 'happy'][] = [[0, 'stand'], ...moving];
    happy.forEach((at) => {
      if (moving.some(([from, look]) => look === 'run' && at >= from && at < from + 1)) return;
      plan.push([at, 'happy'], [Math.min(at + 0.8, 5.95), 'stand']);
    });
    loop.look(name, plan.sort((one, two) => one[0] - two[0]));
  };
  const away = rule.startsWith('dj-away');
  CROWD.forEach(({ name }) => cheer(name, name === 'dj' && away ? [[0.2, 'run'], [1.2, 'stand'], [4.9, 'run'], [5.9, 'stand']] : []));
  cheer('bot');
  // Keeps time, whatever plays.
  for (let beat = 0; beat < 11; beat += 1) {
    loop.move('bot-body', beat * 0.54, 0.2, { sy: 0.94, sx: 1.03 }, EASE.out).move('bot-body', beat * 0.54 + 0.2, 0.3, { sy: 1, sx: 1 }, EASE.out);
  }
  return loop;
}

export function ControlScene({ rule, share }: { rule: Rule; share: number }) {
  const needed = rule === 'votes' ? votesNeeded(share, 5) : rule === 'dj-away-votes' ? votesNeeded(share, 4) : 0;
  return (
    <Stage build={() => story(rule, share)} act={`${rule}:${needed}`}>
      <rect x={40} y={SHELF} width={360} height={8} fill={INK.edge} />
      <rect x={40} y={SHELF + 8} width={360} height={4} fill={INK.inset} />
      <Bread name="bot" bread="toast" x={88} y={SHELF} s={5} />

      <rect x={136} y={24} width={246} height={126} rx={8} fill={INK.panel} stroke={INK.line} />
      <svg x={150} y={36} width={64} height={64} viewBox="0 0 64 64">
        <rect width={64} height={64} fill={INK.inset} />
        {[SLEEVES[0], SLEEVES[1]].map((sleeve, index) => (
          <Part key={index} name={`cover-${index}`}><Cover sleeve={sleeve} s={8} /></Part>
        ))}
      </svg>
      <rect x={228} y={42} width={116} height={9} rx={2} fill={INK.text} opacity={0.85} />
      <rect x={228} y={59} width={72} height={7} rx={2} fill={INK.soft} opacity={0.6} />
      <rect x={228} y={86} width={138} height={5} rx={2} fill={INK.line} />
      <Part name="time" pivot="left" x={228} y={86}><rect width={138} height={5} rx={2} fill={INK.accent} /></Part>

      {Array.from({ length: needed }, (_, index) => (
        <rect key={index} x={slot(index).x - 7} y={slot(index).y - 7} width={14} height={14} rx={3} fill={INK.inset} stroke={INK.soft} strokeOpacity={0.6} strokeWidth={1.5} />
      ))}
      <Part name="button" x={BUTTON.x} y={BUTTON.y}>
        <rect x={-30} y={-15} width={60} height={30} rx={6} fill="#5a5494" />
        <Pixels art={SKIP} x={-12} y={-7.5} s={3} />
      </Part>
      <g data-m="flash"><rect x={BUTTON.x - 34} y={BUTTON.y - 19} width={68} height={38} rx={9} fill="none" stroke="#ffd84d" strokeWidth={3} /></g>

      {CROWD.map(({ name, bread, x }) => (
        <Bread key={name} name={name} bread={bread} x={x} looks={['stand', 'happy', 'runA', 'runB']}>
          {name === 'dj' && rule !== 'everyone' && <Pixels art={HEADPHONES} x={-1} y={-1} s={1} />}
        </Bread>
      ))}
      {rule !== 'everyone' && (
        <Part name="dj" x={220} y={280}>
          <Words x={0} y={6} size={14} weight={700} fill="#c9c4ff" anchor="middle">DJ</Words>
        </Part>
      )}
      {CROWD.map(({ name }) => (
        <g key={name} data-m={`press-${name}`}>
          <rect x={-6} y={-6} width={12} height={12} rx={2} fill={name === 'dj' && rule !== 'everyone' ? '#a29ce5' : '#ffd84d'} />
        </g>
      ))}
    </Stage>
  );
}

