import { EASE, Loop } from '../motion';
import { CONE, CRUMB, POST, SPEAKER } from './sprites';
import { Bread, FLOOR, INK, Part, Pixels, Stage, Words } from './Stage';

const LEFT = 40;
const LENGTH = 340;
const METER = 96;
const BARS = 34;

function story(start: number, limit: number, scale: number) {
  const loop = new Loop(5.8, 3.7);
  const x = (percent: number) => LEFT + (percent / scale) * LENGTH;
  // The runner stops short of the post, which stands on the limit itself.
  const from = Math.min(x(start), x(limit) - 22);
  const to = x(limit) - 22;
  const rough = limit > 150;

  loop.start('runner', { x: LEFT }).walk('runner', 0.1, 0.8, from).walk('runner', 2.3, 0.65, to)
    .move('runner', 2.95, 0.12, { x: to - 14 }, EASE.out).walk('runner', 3.2, 0.2, to).move('runner', 3.4, 0.12, { x: to - 8 }, EASE.out)
    .walk('runner', 4.6, 0.8, LEFT)
    .look('runner', [[0, 'run'], [0.9, 'stand'], [1.7, 'blink'], [1.82, 'stand'], [2.3, 'run'], [2.95, 'worried'], [3.2, 'run'], [3.4, 'worried'], [3.9, 'stand'], [4.6, 'run'], [5.4, 'stand']]);
  for (const hit of [2.95, 3.4]) loop.move('post', hit, 0.06, { r: 7 }).move('post', hit + 0.06, 0.4, { r: 0 }, EASE.spring);

  for (let bar = 0; bar < BARS; bar += 1) {
    const percent = ((bar + 0.5) / BARS) * scale;
    const name = `bar-${bar}`;
    loop.start(name, { o: 0 });
    if (percent <= start) loop.set(name, 0.1 + 0.8 * (percent / start), { o: 1 });
    else if (percent <= limit) loop.set(name, 2.3 + 0.65 * ((percent - start) / (limit - start)), { o: 1 });
    if (percent <= limit) loop.set(name, 5.4 - 0.8 * (percent / limit), { o: 0 });
  }

  const beats = (time: number, until: number, level: number, gap: number) => {
    for (let at = time; at < until; at += gap) {
      loop.move('cone', at, 0.07, { sx: 1 + level * 0.22, sy: 1 + level * 0.22 }).move('cone', at + 0.07, gap * 0.6, { sx: 1, sy: 1 });
      loop.move('ear-body', at, 0.08, { sy: 1 - level * 0.12, sx: 1 + level * 0.06 }).move('ear-body', at + 0.08, gap * 0.6, { sy: 1, sx: 1 });
      if (level > 0.8) loop.move('speaker', at, 0.05, { r: at % (gap * 2) < gap ? -1.6 : 1.6 }).move('speaker', at + 0.05, gap * 0.5, { r: 0 });
    }
  };
  beats(0.7, 2.9, 0.15 + (start / 100) * 0.4, 0.48);
  beats(3, 4.9, rough ? 1.2 : limit > 100 ? 0.95 : 0.35 + (limit / 100) * 0.35, rough ? 0.24 : limit > 100 ? 0.36 : 0.48);

  [0, 1, 2].forEach((ring) => {
    loop.start(`ring-${ring}`, { o: 0 });
    for (let at = 3 + ring * 0.2; at < 4.7; at += 0.6) {
      loop.set(`ring-${ring}`, at, { x: 0, sx: 0.6, sy: 0.6, o: limit > 100 ? 0.9 : 0.5 }).move(`ring-${ring}`, at, 0.55, { x: 74, sx: 1.2, sy: 1.2, o: 0 });
    }
  });

  if (rough) {
    for (let at = 3.05; at < 4.7; at += 0.1) loop.set('ear', at, { x: Math.round(at * 10) % 2 ? -3 : 3 });
    loop.set('ear', 4.75, { x: 0 });
  }
  [0, 1, 2, 3].forEach((crumb) => {
    loop.start(`crumb-${crumb}`, { o: 0 });
    if (rough) loop.set(`crumb-${crumb}`, 3.2 + crumb * 0.22, { o: 1 }).move(`crumb-${crumb}`, 3.2 + crumb * 0.22, 0.7, { x: (crumb % 2 ? 1 : -1) * (22 + crumb * 8), y: 74, r: 200 }, EASE.in).move(`crumb-${crumb}`, 4.8, 0.2, { o: 0 });
  });
  loop.look('ear', [[0, 'stand'], [0.8, start > 0 ? 'happy' : 'stand'], [3.05, rough ? 'worried' : 'happy'], [5, 'stand']]);
  return loop;
}

export function VolumeScene({ start, limit }: { start: number; limit: number }) {
  const scale = Math.max(200, limit);
  const shown = Math.min(start, limit);
  const x = (percent: number) => LEFT + (percent / scale) * LENGTH;
  return (
    <Stage build={() => story(shown, limit, scale)} act={String(limit)} detail={String(shown)}>
      {Array.from({ length: BARS }, (_, bar) => {
        const percent = ((bar + 0.5) / BARS) * scale;
        const place = LEFT + (bar / BARS) * LENGTH;
        const color = percent <= 100 ? INK.accent : percent <= 150 ? '#f2a65a' : '#e0574f';
        return (
          <g key={bar}>
            <rect x={place} y={METER} width={LENGTH / BARS - 3} height={12} fill={percent > limit ? INK.inset : INK.edge} />
            <g data-m={`bar-${bar}`}><rect x={place} y={METER} width={LENGTH / BARS - 3} height={12} fill={color} /></g>
          </g>
        );
      })}
      <g data-m="post" data-pivot="feet"><Pixels art={POST} x={x(limit) - 9} y={METER - 36} s={3} /></g>
      <Words x={Math.min(x(limit), 392)} y={METER - 46} size={14} weight={600} fill={INK.text} anchor="middle">{`max ${limit}%`}</Words>
      <path d={`M${x(shown)} ${METER + 15}v8`} stroke={INK.soft} strokeWidth={2} />
      <Words x={Math.max(76, x(shown))} y={METER + 37} size={14} weight={600} fill={INK.text} anchor="middle">{`starts at ${shown}%`}</Words>
      <Bread name="runner" bread="donut" x={0} y={METER} s={3} looks={['stand', 'blink', 'worried', 'runA', 'runB']} />

      <g data-m="speaker" data-pivot="feet">
        <Pixels art={SPEAKER} x={84} y={FLOOR - 105} s={5} />
        <Part name="cone" x={104} y={FLOOR - 55}><Pixels art={CONE} s={5} /></Part>
      </g>
      {[0, 1, 2].map((ring) => (
        <Part key={ring} name={`ring-${ring}`} x={176} y={FLOOR - 54}><path d="M0 0q14 20 0 40" fill="none" stroke="#c9c4ff" strokeWidth={4} /></Part>
      ))}
      <Bread name="ear" bread="toast" x={320} s={6} looks={['stand', 'happy', 'worried']} />
      {[0, 1, 2, 3].map((crumb) => <Part key={crumb} name={`crumb-${crumb}`} x={300 + crumb * 12} y={FLOOR - 78}><Pixels art={CRUMB} s={4} /></Part>)}
    </Stage>
  );
}
