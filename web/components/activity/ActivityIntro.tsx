// What is on screen while the Activity connects: the night from Bread's icon, with a staff running
// through it. Every step of the way in lights one more line, so waiting has something to show for it.

const LINES = [0, 1, 2, 3, 4].map((line) => {
  const y = line * 26;
  return `M-60 ${190 + y} C 170 ${336 + y * 0.9}, 380 ${322 + y * 0.8}, 600 ${212 + y} S 1010 ${76 + y * 1.1}, 1260 ${150 + y * 1.15}`;
});
const NOTE = 'M0 0a7.5 5.8-18 1 1-3.4-4.9V-33q1 9 9 13t7 14q-3-10-12.6-12z';
const PAIR = 'M0 0a7 5.4-18 1 1-3.2-4.6V-32l25-5V-5a7 5.4-18 1 1-3.2-4.6V-26l-18.6 3.8z';
const NOTES = [
  { line: 0, shape: NOTE, seconds: 11, at: 0.12 },
  { line: 3, shape: PAIR, seconds: 13, at: 0.36 },
  { line: 1, shape: NOTE, seconds: 12, at: 0.62 },
  { line: 4, shape: NOTE, seconds: 14, at: 0.84 },
  { line: 2, shape: PAIR, seconds: 15, at: 0.05 },
];
const STARS = [[90, 92], [214, 40], [352, 118], [486, 58], [790, 46], [866, 36], [1118, 74], [1012, 330], [138, 214], [930, 470], [300, 520], [1080, 540], [560, 500]];
const COLUMNS = [3, 6, 4, 7, 5, 2, 4, 6, 3, 5, 7, 4, 2, 5, 3, 6, 4, 2, 3, 5, 7, 5, 3, 4];

export function ActivityIntro({ message, step, leaving }: { message: string; step: number; leaving: boolean }) {
  return (
    <main className={`activity-shell activity-intro${leaving ? ' is-leaving' : ''}`}>
      <svg className="activity-intro-sky" viewBox="0 0 1200 600" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          {LINES.map((line, index) => <path key={line} id={`activity-intro-line-${index}`} d={line} />)}
        </defs>
        {STARS.map(([x, y], index) => (
          <circle key={`${x}-${y}`} className="activity-intro-star" cx={x} cy={y} r={index % 3 ? 1.4 : 2.2} style={{ animationDelay: `${index * -0.7}s` }} />
        ))}
        <path className="activity-intro-moon" d="M688 62a42 42 0 1 0 38 62a36 36 0 0 1-38-62z" />
        <g className="activity-intro-equaliser">
          {COLUMNS.map((height, index) => (
            <rect key={index} x={18 + index * 49} y={600 - height * 24} width={34} height={height * 24} rx={3} style={{ animationDelay: `${(index * -0.37) % 2.4}s` }} />
          ))}
        </g>
        <g className="activity-intro-staff">
          {LINES.map((line, index) => <use key={line} href={`#activity-intro-line-${index}`} />)}
          {LINES.map((line, index) => (
            <path key={line} className="is-lit" d={line} pathLength={1} data-on={index < step || undefined} />
          ))}
        </g>
        <g className="activity-intro-notes">
          {NOTES.map((note) => (
            <g key={`${note.line}-${note.at}`}>
              <path d={note.shape} />
              <animateMotion dur={`${note.seconds}s`} begin={`${-note.at * note.seconds}s`} repeatCount="indefinite">
                <mpath href={`#activity-intro-line-${note.line}`} />
              </animateMotion>
            </g>
          ))}
        </g>
      </svg>
      <div className="activity-intro-content">
        <div className="activity-intro-visual" aria-hidden="true">
          <img src="/assets/bread-slice.webp" alt="" />
        </div>
        <h1>Bread</h1>
        <p className="activity-intro-message" key={message} role="status">{message}</p>
      </div>
    </main>
  );
}
