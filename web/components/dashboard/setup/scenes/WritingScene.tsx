import { EASE, Loop } from '../motion';
import { SLEEVES } from './sprites';
import { Bread, Cover, INK, Part, Stage, Words, short } from './Stage';

export type Place = 'asked' | 'chosen' | 'nowhere';

const ROWS = [0, 1, 2];
const rowY = (row: number) => 48 + row * 32;

function story(place: Place, asked: number, chosen: number) {
  const loop = new Loop(5.8, place === 'nowhere' ? 1.2 : 3.6);
  loop.pop('ask', 0.35);
  loop.start('voice', { o: 0.35 }).move('voice', 1, 0.3, { o: 1 })
    .start('bot-hop', { y: -14, o: 0 }).set('bot-hop', 1, { o: 1 }).move('bot-hop', 1, 0.24, { y: 0 }, EASE.in)
    .move('bot-body', 1.24, 0.08, { sx: 1.15, sy: 0.8 }).move('bot-body', 1.32, 0.3, { sx: 1, sy: 1 }, EASE.spring)
    .look('bot', [[0, 'happy']]);
  for (let bar = 0; bar < 4; bar += 1) {
    loop.start(`bar-${bar}`, { sy: 0.12 });
    for (let beat = 0; beat < 13; beat += 1) {
      loop.move(`bar-${bar}`, 1.3 + beat * 0.33 + bar * 0.05, 0.16, { sy: 0.35 + ((bar * 5 + beat * 7) % 9) / 14 }, EASE.both)
        .move(`bar-${bar}`, 1.48 + beat * 0.33 + bar * 0.05, 0.12, { sy: 0.2 });
    }
  }

  loop.start('here', { o: 1 }).start('there', { o: 0 }).start('glow', { o: 0 }).start('ghost', { o: 0 })
    .start('mini', { x: 296, y: 150, sx: 0.3, sy: 0.3, o: 0 }).start('card', { sx: 0.9, sy: 0.9, y: -12, o: 0 });
  if (place === 'asked') {
    loop.set('card', 1.5, { o: 1 }).move('card', 1.5, 0.5, { sx: 1, sy: 1, y: 0 }, EASE.spring);
  } else if (place === 'chosen') {
    loop.set('mini', 1.5, { o: 1 }).move('mini', 1.5, 0.3, { sx: 1, sy: 1 }, EASE.spring)
      .move('mini', 1.95, 0.55, { x: 118, y: rowY(chosen) + 13, sx: 0.7, sy: 0.7 }, EASE.both)
      .move('mini', 2.5, 0.16, { sx: 0.2, sy: 0.2, o: 0 })
      .move('glow', 2.5, 0.12, { o: 1 })
      .move('here', 2.8, 0.18, { o: 0 }).move('there', 2.8, 0.18, { o: 1 })
      .set('card', 3, { o: 1 }).move('card', 3, 0.5, { sx: 1, sy: 1, y: 0 }, EASE.spring);
  } else {
    loop.move('ghost', 1.7, 0.4, { o: 0.55 }).move('ghost', 2.9, 0.8, { o: 0 });
  }
  for (const part of ['ask', 'card', 'voice', 'bot-hop']) loop.move(part, 5.45, 0.25, { o: part === 'voice' ? 0.35 : 0 });
  loop.move('glow', 5.45, 0.25, { o: 0 }).move('there', 5.45, 0.25, { o: 0 }).move('here', 5.5, 0.25, { o: 1 });
  return loop;
}

/** The message with the current song, the way it looks in a channel. */
export function SongCard({ x, y, title }: { x: number; y: number; title?: string }) {
  return (
    <Part name="card" pivot="top" x={x} y={y}>
      <rect width={218} height={98} rx={5} fill={INK.panel} stroke={INK.line} />
      <rect width={4} height={98} rx={2} fill={INK.accent} />
      {title
        ? <Words x={16} y={28} size={14} weight={600} fill={INK.text}>{title}</Words>
        : <rect x={16} y={18} width={104} height={9} rx={2} fill={INK.text} opacity={0.85} />}
      <rect x={16} y={37} width={66} height={7} rx={2} fill={INK.soft} opacity={0.55} />
      <Cover sleeve={SLEEVES[0]} x={154} y={12} s={6.5} />
      {[0, 1, 2, 3].map((button) => (
        <rect key={button} x={16 + button * 30} y={62} width={25} height={22} rx={4} fill={button === 1 ? '#5a5494' : INK.line} />
      ))}
      <path d="M52 69v8M59 69v8" stroke="#fff" strokeWidth={2.5} />
      <path d="M24 69l7 4-7 4z" transform="translate(56 0)" fill={INK.text} />
      <rect x={113} y={69} width={8} height={8} fill={INK.text} opacity={0.8} />
      <path d="M33 69l-7 4 7 4z" fill={INK.text} opacity={0.8} />
    </Part>
  );
}

export function WritingScene({ place, names, chosen }: { place: Place; names: string[]; chosen: number }) {
  // Somebody asks in a channel that is not the chosen one, or there would be nothing to see.
  const asked = place === 'chosen' && chosen === 0 ? 1 : 0;
  return (
    <Stage build={() => story(place, asked, chosen)} act={`${place}:${chosen}`} floor={null}>
      <rect x={16} y={16} width={408} height={268} rx={10} fill={INK.inset} stroke={INK.line} />
      <path d="M150 16v268M150 46h274" stroke={INK.line} />

      <g data-m="here"><rect x={24} y={rowY(asked) - 10} width={118} height={28} rx={5} fill={INK.line} opacity={0.75} /></g>
      <g data-m="there"><rect x={24} y={rowY(chosen) - 10} width={118} height={28} rx={5} fill={INK.line} opacity={0.75} /></g>
      <g data-m="glow"><rect x={24} y={rowY(chosen) - 10} width={118} height={28} rx={5} fill="none" stroke="#ffd84d" strokeWidth={2} /></g>
      {ROWS.map((row) => (
        <Words key={row} x={33} y={rowY(row) + 9} fill={INK.soft}># {short(names[row], 11)}</Words>
      ))}

      <Words x={33} y={174} size={12}>Voice</Words>
      <g data-m="voice">
        <rect x={24} y={184} width={118} height={88} rx={6} fill={INK.panel} />
        {[0, 1, 2, 3].map((bar) => (
          <Part key={bar} name={`bar-${bar}`} pivot="feet" x={84 + bar * 12} y={206}><rect width={8} height={52} rx={1} fill={INK.accent} /></Part>
        ))}
      </g>
      <Bread name="bot" bread="toast" x={54} y={262} s={3} looks={['happy']} />

      <g data-m="here"><Words x={166} y={36} fill={INK.text} weight={600}># {short(names[asked], 24)}</Words></g>
      <g data-m="there"><Words x={166} y={36} fill={INK.text} weight={600}># {short(names[chosen], 24)}</Words></g>
      <g data-m="here">
        <Part name="ask" x={166} y={62}>
          <Bread name="fan" bread="rye" x={18} y={39} s={3} looks={['stand']} />
          <rect x={46} y={2} width={58} height={8} rx={2} fill={INK.soft} opacity={0.6} />
          <Words x={46} y={31} size={15} fill={INK.text} weight={600}>/play</Words>
          <rect x={92} y={21} width={92} height={10} rx={2} fill={INK.soft} opacity={0.35} />
        </Part>
      </g>
      <g data-m="ghost"><rect x={184} y={124} width={218} height={98} rx={5} fill="none" stroke={INK.soft} strokeWidth={1.5} strokeDasharray="6 6" /></g>
      <SongCard x={184} y={place === 'chosen' ? 66 : 124} />
      <g data-m="mini">
        <rect x={-26} y={-18} width={52} height={36} rx={5} fill={INK.line} stroke={INK.soft} strokeOpacity={0.5} />
        <Cover sleeve={SLEEVES[0]} x={-20} y={-12} s={3} />
        <rect x={9} y={-9} width={12} height={5} fill={INK.text} opacity={0.8} />
        <rect x={9} y={0} width={9} height={4} fill={INK.soft} opacity={0.8} />
      </g>
    </Stage>
  );
}
