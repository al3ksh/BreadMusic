import { EASE, Loop } from '../motion';
import { HEADPHONES, NEWSPAPER, PAGE_1, PAGE_31, RECAP, ZED } from './sprites';
import { Bread, INK, Part, Pixels, Stage, Words, short } from './Stage';

const BOARDS = [24, 268];

function story(recap: boolean, town: boolean) {
  const loop = new Loop(6, recap ? 1.95 : town ? 4.6 : 3.4);
  const hands = (at: number) => loop.move('bot-body', at - 0.14, 0.12, { sx: 1.1, sy: 0.84 }).move('bot-body', at, 0.3, { sx: 1, sy: 1 }, EASE.spring)
    .move('bot-hop', at, 0.14, { y: -12 }).move('bot-hop', at + 0.14, 0.14, { y: 0 }, EASE.in);
  // Thrown in an arc: across at an even pace, up and then down.
  const toss = (name: string, at: number, x: number, y: number, turn: number) => {
    loop.start(`${name}-x`, { o: 0 }).set(`${name}-x`, at, { o: 1 }).move(`${name}-x`, at, 0.7, { x }, EASE.line)
      .move(`${name}-y`, at, 0.32, { y: y - 46 }, 'cubic-bezier(0.2, 0.7, 0.5, 1)').move(`${name}-y`, at + 0.32, 0.38, { y }, 'cubic-bezier(0.5, 0, 0.8, 0.4)')
      .start(name, { sx: 0.45, sy: 0.45, r: 0 }).move(name, at, 0.7, { r: turn, sx: 1, sy: 1 }, EASE.line)
      .move(name, at + 0.7, 0.07, { sx: 1.08, sy: 0.9 }).move(name, at + 0.77, 0.3, { sx: 1, sy: 1 }, EASE.spring)
      .move(`${name}-x`, 5.6, 0.25, { o: 0 });
  };

  loop.start('page-1', { o: 0 }).move('page-31', 0.4, 0.45, { y: 26, r: 24, o: 0 }, EASE.in).set('page-1', 0.4, { o: 1 }).move('page-1', 5.6, 0.2, { o: 0 }).move('page-31', 5.8, 0, { y: 0, r: 0 }).move('page-31', 5.8, 0.15, { o: 1 });
  const smiles: [number, 'stand' | 'happy' | 'blink'][] = [[0, 'stand']];
  if (recap) {
    hands(1.1);
    toss('recap', 1.1, 99 - 220, -78, -360);
    smiles.push([1.1, 'happy'], [2, 'stand']);
  }
  if (town) {
    [2.6, 3.8].forEach((at, index) => {
      hands(at);
      toss(`paper-${index}`, at, 335 + index * 14 - 220, -88 + index * 22, 360 + (index ? 6 : -7));
      smiles.push([at, 'happy'], [at + 0.8, 'stand']);
    });
  }
  // Nothing to deliver: Bread notices the new page and dozes off.
  const idle = !recap && !town;
  if (idle) {
    loop.move('bot-hop', 0.75, 0.12, { y: -8 }).move('bot-hop', 0.87, 0.14, { y: 0 }, EASE.in);
    smiles.push([1.5, 'blink'], [1.65, 'stand'], [2.1, 'blink'], [5.5, 'stand']);
    for (let at = 2.4; at < 5; at += 1.3) loop.move('bot-body', at, 0.6, { sx: 1.03, sy: 0.96 }, EASE.both).move('bot-body', at + 0.6, 0.6, { sx: 1, sy: 1 }, EASE.both);
  }
  [0, 1, 2, 3].forEach((zed) => {
    loop.start(`zed-${zed}`, { o: 0 });
    if (idle) loop.set(`zed-${zed}`, 2.4 + zed * 0.65, { o: 1, sx: 0.7, sy: 0.7 }).move(`zed-${zed}`, 2.4 + zed * 0.65, 1.1, { x: 20, y: -34, sx: 1.2, sy: 1.2, o: 0 }, EASE.line);
  });
  return loop.look('bot', smiles);
}

export function PostsScene({ recap, town }: { recap: string | null; town: string | null }) {
  return (
    <Stage build={() => story(recap !== null, town !== null)} act={`${recap !== null}:${town !== null}`} floor={270}>
      {[recap, town].map((channel, side) => (
        <g key={side} opacity={channel === null ? 0.85 : 1}>
          <rect x={BOARDS[side]} y={52} width={148} height={154} rx={8} fill={INK.inset} stroke={channel === null ? '#57546e' : INK.line} strokeDasharray={channel === null ? '6 6' : undefined} />
          <Words x={BOARDS[side] + 12} y={74} fill={channel === null ? INK.soft : INK.text} weight={600}>{channel === null ? 'Off' : `# ${short(channel, 14)}`}</Words>
          <path d={`M${BOARDS[side]} 86h148`} stroke={INK.line} />
        </g>
      ))}
      <Pixels art={PAGE_1} x={196} y={36} s={4} />
      <g data-m="page-31"><Pixels art={PAGE_31} x={196} y={36} s={4} /></g>
      <Bread name="bot" bread="toast" x={220} y={270} s={5} looks={['stand', 'happy', 'blink']}>
        <Pixels art={HEADPHONES} x={-1} y={-1} s={1} />
      </Bread>
      {[0, 1, 2, 3].map((zed) => <Part key={zed} name={`zed-${zed}`} x={252} y={188}><Pixels art={ZED} s={3} /></Part>)}
      {(['recap', 'paper-0', 'paper-1'] as const).map((name) => (name === 'recap' ? recap : town) !== null && (
        <Part key={name} name={`${name}-x`} x={220} y={228}>
          <g data-m={`${name}-y`}><g data-m={name}>
            {name === 'recap' ? <Pixels art={RECAP} x={-60} y={-48} s={6} /> : <Pixels art={NEWSPAPER} x={-45} y={-40} s={5} />}
          </g></g>
        </Part>
      ))}
    </Stage>
  );
}
