import type { BreadId } from '@/components/activity/runner/breads';
import { EASE, Loop } from '../motion';
import { DOOR_OPEN, DOOR_SHUT, SHIELD } from './sprites';
import { Bread, FLOOR, INK, Part, Pixels, Stage, Words } from './Stage';

export type Entry = 'admin' | 'mod' | 'members';

const DOOR = { x: 352, s: 6 };
const VISITORS: { name: string; bread: BreadId; label: string; x: number }[] = [
  { name: 'admin', bread: 'king', label: 'Admin', x: 236 },
  { name: 'mod', bread: 'butter', label: 'Mod', x: 148 },
  { name: 'member', bread: 'rye', label: 'Member', x: 60 },
];

function story(entry: Entry) {
  const allowed = entry === 'members' ? 3 : entry === 'mod' ? 2 : 1;
  const loop = new Loop(6.2, entry === 'members' ? 0.2 : 2 + allowed * 1.5);
  loop.start('open', { o: 0 }).start('no', { o: 0 }).start('yes', { o: 0 });
  VISITORS.forEach(({ name, x }, index) => {
    const at = 0.3 + index * 1.5;
    const plan: [number, 'stand' | 'happy' | 'run' | 'worried' | 'blink'][] = [[0, 'stand']];
    if (index < allowed) {
      // Walks up, the door opens, and the light swallows them.
      const reach = 0.3 + (DOOR.x - x) / 260;
      loop.walk(name, at, reach, DOOR.x - x).set('open', at + 0.3, { o: 1 }).set('yes', at + 0.25, { o: 1 })
        .move(name, at + reach, 0.14, { o: 0 }).set('open', at + reach + 0.22, { o: 0 }).set('yes', at + reach + 0.22, { o: 0 });
      plan.push([at, 'run'], [at + reach, 'happy']);
      loop.move(name, 5.8, 0, { x: 0 }).move(name, 5.85, 0.25, { o: 1 });
      plan.push([5.8, 'stand']);
    } else {
      // Walks into a door that stays shut, and has to step back.
      const stop = 262 + (allowed - index) * 74 - x;
      const reach = 0.35 + stop / 330;
      const bump = at + reach;
      loop.walk(name, at, reach, stop);
      plan.push([at, 'run'], [bump, 'worried']);
      if (index === allowed) {
        loop.set('no', bump, { o: 1 }).move('door', bump, 0.05, { x: 3 }).move('door', bump + 0.05, 0.25, { x: 0 }, EASE.spring);
      }
      loop.move(name, bump, 0.22, { x: stop - 16 });
      loop.move(name, 5.55, 0.2, { o: 0 }).set(name, 5.8, { x: 0 }).move(name, 5.85, 0.25, { o: 1 });
      plan.push([5.8, 'stand']);
    }
    loop.look(name, plan);
  });
  return loop.set('no', 5.7, { o: 0 });
}

export function DoorScene({ entry }: { entry: Entry }) {
  return (
    <Stage build={() => story(entry)} act={entry}>
      <g data-m="door">
        <Pixels art={DOOR_SHUT} x={DOOR.x - 42} y={FLOOR - 132} s={DOOR.s} />
        <g data-m="open"><Pixels art={DOOR_OPEN} x={DOOR.x - 42} y={FLOOR - 132} s={DOOR.s} /></g>
      </g>
      <rect x={DOOR.x - 58} y={78} width={116} height={34} rx={6} fill={INK.panel} stroke={INK.line} />
      <Words x={DOOR.x} y={100} size={14} weight={600} fill={INK.text} anchor="middle">Dashboard</Words>
      <g data-m="no"><rect x={DOOR.x - 58} y={78} width={116} height={34} rx={6} fill="none" stroke="#e0574f" strokeWidth={3} /></g>
      <g data-m="yes"><rect x={DOOR.x - 58} y={78} width={116} height={34} rx={6} fill="none" stroke="#5fc49a" strokeWidth={3} /></g>
      {VISITORS.map(({ name, bread, label, x }) => (
        <g key={name}>
          <Bread name={name} bread={bread} x={x} s={5} looks={['stand', 'happy', 'worried', 'runA', 'runB']}>
            {name === 'mod' && <Pixels art={SHIELD} x={7.5} y={6.6} s={0.7} />}
          </Bread>
          <Part name={name} x={x} y={284}><Words x={0} y={4} anchor="middle" size={14} weight={600}>{label}</Words></Part>
        </g>
      ))}
    </Stage>
  );
}
