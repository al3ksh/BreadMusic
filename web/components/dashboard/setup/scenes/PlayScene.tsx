import { EASE, Loop } from '../motion';
import { NOTE } from '@/components/activity/runner/sprites';
import { HEADPHONES } from './sprites';
import { Bread, INK, Part, Pixels, Stage, Words } from './Stage';
import { SongCard } from './WritingScene';

const TYPED = '/play';
const SONG = ' a song you like';

function story() {
  const loop = new Loop(6, 4);
  [...TYPED, ...SONG].forEach((_, index) => {
    loop.start(`key-${index}`, { o: 0 }).set(`key-${index}`, 0.4 + index * 0.065 + (index >= TYPED.length ? 0.25 : 0), { o: 1 }).set(`key-${index}`, 2.15, { o: 0 });
  });
  loop.start('hint', { o: 1 }).set('hint', 0.38, { o: 0 }).set('hint', 2.2, { o: 1 });
  loop.move('send', 2.05, 0.08, { sx: 0.8, sy: 0.8 }).move('send', 2.13, 0.3, { sx: 1, sy: 1 }, EASE.spring);
  loop.start('card', { o: 0, y: 34, sx: 0.94, sy: 0.94 }).set('card', 2.5, { o: 1 }).move('card', 2.5, 0.5, { y: 0, sx: 1, sy: 1 }, EASE.spring).move('card', 5.65, 0.25, { o: 0 });
  // Hops in from the side, puts the music on and dances.
  loop.start('bot', { x: -160 }).walk('bot', 2.3, 0.7, 0).look('bot', [[0, 'run'], [3, 'happy']]).move('bot', 5.65, 0.25, { o: 0 });
  loop.start('bot-hop', { y: 0 });
  [3.2, 3.9, 4.6].forEach((at) => loop.hop('bot', at, 16));
  [0, 1, 2].forEach((note) => {
    const at = 3.3 + note * 0.7;
    loop.start(`note-${note}`, { o: 0 }).set(`note-${note}`, at, { o: 1 }).move(`note-${note}`, at, 1, { y: -44, x: note % 2 ? 14 : -10, o: 0 }, EASE.line);
  });
  return loop;
}

export function PlayScene() {
  const glyphs = [...TYPED, ...SONG];
  return (
    <Stage build={story} act="play" floor={222}>
      <SongCard x={186} y={62} title="A song you like" />
      <Bread name="bot" bread="toast" x={98} y={222} s={6} looks={['happy', 'runA', 'runB']}>
        <Pixels art={HEADPHONES} x={-1} y={-1} s={1} />
      </Bread>
      {[0, 1, 2].map((note) => <Part key={note} name={`note-${note}`} x={note % 2 ? 142 : 34} y={132}><Pixels art={NOTE} s={3} /></Part>)}
      <rect y={226} width={440} height={74} fill={INK.wall} />
      <rect x={16} y={240} width={408} height={44} rx={8} fill={INK.panel} stroke={INK.line} />
      <g data-m="hint"><Words x={32} y={267} size={15}>Message #music</Words></g>
      {glyphs.map((glyph, index) => (
        <g key={index} data-m={`key-${index}`}>
          <text x={32 + index * 9.4} y={267} fontSize={15} fontWeight={600} fontFamily="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" fill={index < TYPED.length ? '#c9c4ff' : INK.text}>{glyph}</text>
        </g>
      ))}
      <Part name="send" x={400} y={262}><rect x={-12} y={-12} width={24} height={24} rx={5} fill="#5a5494" /><path d="M-4 -5l8 5-8 5z" fill="#fff" /></Part>
    </Stage>
  );
}
