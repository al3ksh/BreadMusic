import { EASE, Loop } from '../motion';
import { NOTE } from '@/components/activity/runner/sprites';
import { DOOR_OPEN, DOOR_SHUT, HEADPHONES, SIMILAR_SLEEVES, SLEEVES, ZED } from './sprites';
import { Bread, Cover, FLOOR, INK, Part, Pixels, Stage, Words } from './Stage';

const SLOTS = [44, 124, 198, 272];
const DOOR_X = 368;
const QUEUE = [...SLEEVES, ...SIMILAR_SLEEVES];

function story(autoplay: boolean, stay: boolean) {
  const loop = new Loop(autoplay || stay ? 6.4 : 5.8, autoplay ? 2.4 : stay ? 5.2 : 4.3);
  const end = loop.seconds;
  const curtain = end - 0.3;

  // The queue moves up by one three times and is then empty.
  const at = [0.5, 1.15, 1.8];
  QUEUE.forEach((_, index) => {
    const similar = index > 2;
    const name = `song-${index}`;
    if (similar) loop.start(name, { x: 460, r: 0, o: autoplay ? 1 : 0 });
    else loop.start(name, { x: SLOTS[index] });
    if (similar && !autoplay) return;
    if (similar) loop.move(name, 1.35 + (index - 3) * 0.16, 0.7, { x: SLOTS[index - 2], r: -360 });
    at.forEach((time, turn) => {
      const slot = index - turn - 1;
      if (similar && turn < 2) return;
      if (slot === -1 || (similar && turn < 2)) loop.move(name, time, 0.3, { x: -70 }, EASE.in);
      else if (slot >= 0 && !similar) loop.move(name, time + 0.08, 0.4, { x: SLOTS[slot] }, EASE.both);
      else if (similar) loop.move(name, 2.25, 0.4, { x: SLOTS[index - 3] }, EASE.both);
    });
    loop.move(name, curtain, 0.25, { o: 0 });
  });
  loop.start('empty', { o: 0 });
  if (!autoplay) loop.move('empty', 2.1, 0.3, { o: 1 }).move('empty', curtain, 0.25, { o: 0 });

  const silent = autoplay ? end : 2.1;
  const leaves = stay ? end : 4.5;
  for (let beat = 0; beat * 0.5 < Math.min(silent, leaves) - 0.4; beat += 1) {
    loop.move('bot-body', beat * 0.5, 0.18, { sy: 0.93, sx: 1.04 }).move('bot-body', beat * 0.5 + 0.18, 0.28, { sy: 1, sx: 1 });
  }
  [0, 1].forEach((note) => {
    loop.start(`note-${note}`, { o: 0 });
    for (let time = 0.1 + note * 0.7; time < Math.min(silent, leaves) - 1; time += 1.4) {
      loop.set(`note-${note}`, time, { x: 0, y: 0, o: 1 }).move(`note-${note}`, time, 1.1, { x: note ? 16 : -14, y: -34, o: 0 }, EASE.line);
    }
  });

  // With songs still coming it takes an empty room for Bread to go; without them, silence is enough.
  const guestsLeave = autoplay || stay;
  loop.start('door-open', { o: 0 });
  const door = (from: number, to: number) => loop.set('door-open', from, { o: 1 }).set('door-open', to, { o: 0 });
  if (guestsLeave) {
    door(2.9, 4.25);
    loop.walk('a', 2.7, 1.15, DOOR_X - 64).move('a', 3.85, 0.15, { o: 0 }).walk('b', 2.6, 0.7, DOOR_X - 262).move('b', 3.3, 0.15, { o: 0 });
    loop.look('a', [[0, 'happy'], [silent < 3 ? silent : 2.7, 'stand'], [2.7, 'run']]).look('b', [[0, 'happy'], [silent < 3 ? silent : 2.6, 'stand'], [2.6, 'run']]);
  } else {
    loop.look('a', [[0, 'happy'], [silent, 'stand'], [3.2, 'blink'], [3.35, 'stand'], [4.4, 'worried']]).look('b', [[0, 'happy'], [silent, 'stand'], [2.8, 'blink'], [2.95, 'stand'], [4.5, 'worried']]);
  }

  loop.start('wait', { o: 0 });
  if (!stay) {
    const from = guestsLeave ? 3.4 : 2.5;
    loop.move('wait', from, 0.2, { o: 1 }).move('wait-left', from + 0.1, leaves - from - 0.2, { sx: 0 }, EASE.line).move('wait', leaves - 0.05, 0.12, { o: 0 });
    door(leaves + 0.35, leaves + 1.15);
    loop.walk('bot', leaves, 0.95, DOOR_X - 178).move('bot', leaves + 0.95, 0.12, { o: 0 });
    loop.look('bot', [[0, 'happy'], [silent < 3 ? silent : 4.3, 'stand'], [leaves, 'run']]);
  } else {
    loop.look('bot', autoplay ? [[0, 'happy']] : [[0, 'happy'], [silent, 'stand'], [4, 'blink'], [4.15, 'stand'], [4.5, 'blink']]);
  }
  [0, 1, 2].forEach((zed) => {
    loop.start(`zed-${zed}`, { o: 0 });
    if (stay && !autoplay) loop.set(`zed-${zed}`, 4.6 + zed * 0.45, { o: 1, sx: 0.6, sy: 0.6 }).move(`zed-${zed}`, 4.6 + zed * 0.45, 1, { x: 18, y: -34, sx: 1.1, sy: 1.1, o: 0 }, EASE.line);
  });
  loop.start('dark', { o: 0 });
  if (guestsLeave) loop.move('dark', 4.2, 0.5, { o: 0.42 }).move('dark', curtain, 0.3, { o: 0 });
  for (const part of ['a', 'b', 'bot']) loop.move(part, curtain, 0.1, { o: 0 }).set(part, curtain + 0.12, { x: 0 }).move(part, curtain + 0.14, 0.14, { o: 1 });
  return loop;
}

export function EndingScene({ autoplay, stay, minutes }: { autoplay: boolean; stay: boolean; minutes: number }) {
  return (
    <Stage build={() => story(autoplay, stay)} act={`${autoplay}:${stay}`}>
      <rect y={104} width={440} height={6} fill={INK.edge} />
      <rect x={SLOTS[0] - 8} y={34} width={72} height={72} rx={6} fill={INK.inset} stroke={INK.accent} strokeWidth={2} />
      <g data-m="empty"><rect x={SLOTS[0]} y={42} width={56} height={56} rx={3} fill="none" stroke={INK.soft} strokeWidth={1.5} strokeDasharray="5 5" /></g>
      {QUEUE.map((sleeve, index) => (
        <g key={index} transform="translate(0 42)"><g data-m={`song-${index}`}><Cover sleeve={sleeve} s={7} /></g></g>
      ))}

      <Pixels art={DOOR_SHUT} x={DOOR_X - 28} y={FLOOR - 88} s={4} />
      <g data-m="door-open"><Pixels art={DOOR_OPEN} x={DOOR_X - 28} y={FLOOR - 88} s={4} /></g>

      <Bread name="a" bread="rye" x={64} looks={['stand', 'happy', 'blink', 'worried', 'runA', 'runB']} />
      <Bread name="b" bread="donut" x={262} looks={['stand', 'happy', 'blink', 'worried', 'runA', 'runB']} />
      <rect width={440} height={300} fill="#07060c" data-m="dark" />
      {/* Bread stays lit after the lights go down. */}
      <Bread name="bot" bread="toast" x={164} s={5} looks={['stand', 'happy', 'blink', 'runA', 'runB']}>
        <Pixels art={HEADPHONES} x={-1} y={-1} s={1} />
      </Bread>
      {[0, 1].map((note) => <Part key={note} name={`note-${note}`} x={note ? 194 : 112} y={176}><Pixels art={NOTE} s={3} /></Part>)}
      {[0, 1, 2].map((zed) => <Part key={zed} name={`zed-${zed}`} x={192} y={184}><Pixels art={ZED} s={3} /></Part>)}
      <g data-m="wait">
        <rect x={121} y={142} width={86} height={34} rx={6} fill={INK.panel} stroke={INK.line} />
        <Words x={164} y={159} size={13} weight={600} fill={INK.text} anchor="middle">{autoplay ? '30 s' : `${minutes} min`}</Words>
        <rect x={131} y={166} width={66} height={4} rx={2} fill={INK.line} />
        <Part name="wait-left" pivot="left" x={131} y={166}><rect width={66} height={4} rx={2} fill="#ffd84d" /></Part>
      </g>
    </Stage>
  );
}
