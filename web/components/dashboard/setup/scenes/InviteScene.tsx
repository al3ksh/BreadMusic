import { EASE, Loop } from '../motion';
import { HEADPHONES } from './sprites';
import { Bread, INK, Part, Pixels, Stage } from './Stage';


// Bread runs along three switches and stamps each one on.
function story() {
  const loop = new Loop(5, 2.9);
  const stops = [86, 192, 298];
  loop.start('bot', { x: -40 });
  const looks: [number, 'run' | 'stand' | 'happy'][] = [[0, 'run']];
  stops.forEach((x, index) => {
    const at = 0.6 + index * 1.05;
    loop.walk('bot', at - 0.55, 0.5, x).hop('bot', at, 30);
    loop.start(`lamp-${index}`, { o: 0 }).set(`lamp-${index}`, at + 0.45, { o: 1 }).move(`lamp-${index}`, 4.6, 0.3, { o: 0 })
      .move(`knob-${index}`, at + 0.45, 0.14, { y: 6 }, EASE.out).move(`knob-${index}`, 4.6, 0.3, { y: 0 });
    looks.push([at - 0.05, 'happy'], [at + 0.5, 'run']);
  });
  looks.pop();
  looks.push([3.9, 'run']);
  loop.walk('bot', 3.9, 0.7, 490);
  return loop.look('bot', looks);
}

export function InviteScene() {
  return (
    <Stage build={story} act="invite" floor={null} height={150}>
      <rect y={112} width={440} height={38} fill={INK.floor} />
      <rect y={112} width={440} height={4} fill={INK.edge} />
      {[86, 192, 298].map((x, index) => (
        <g key={x}>
          <Part name={`knob-${index}`} x={x} y={100}><rect x={-30} width={60} height={12} rx={2} fill="#5a5494" /><rect x={-30} width={60} height={4} rx={2} fill="#a29ce5" /></Part>
          <rect x={x - 36} y={112} width={72} height={10} fill={INK.edge} />
          <rect x={x - 6} y={128} width={12} height={12} fill={INK.inset} />
          <g data-m={`lamp-${index}`}><rect x={x - 6} y={128} width={12} height={12} fill="#ffd84d" /></g>
        </g>
      ))}
      <Bread name="bot" bread="toast" x={0} y={106} s={5} looks={['stand', 'happy', 'runA', 'runB']}>
        <Pixels art={HEADPHONES} x={-1} y={-1} s={1} />
      </Bread>
    </Stage>
  );
}
