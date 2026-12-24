// Headings for the half of the page that has run out of resolution. Drawn as shapes, a square at a
// time, with the real words beside them for whoever listens or searches.

import styles from './night.module.css';

const FONT: Record<string, string> = {
  A: '.###. #...# #...# ##### #...# #...# #...#', B: '####. #...# #...# ####. #...# #...# ####.', C: '.#### #.... #.... #.... #.... #.... .####',
  D: '####. #...# #...# #...# #...# #...# ####.', E: '##### #.... #.... ####. #.... #.... #####', F: '##### #.... #.... ####. #.... #.... #....',
  G: '.#### #.... #.... #.### #...# #...# .###.', H: '#...# #...# #...# ##### #...# #...# #...#', I: '### .#. .#. .#. .#. .#. ###',
  J: '..### ...#. ...#. ...#. ...#. #..#. .##..', K: '#...# #..#. #.#.. ##... #.#.. #..#. #...#', L: '#.... #.... #.... #.... #.... #.... #####',
  M: '#...# ##.## #.#.# #.#.# #...# #...# #...#', N: '#...# ##..# #.#.# #..## #...# #...# #...#', O: '.###. #...# #...# #...# #...# #...# .###.',
  P: '####. #...# #...# ####. #.... #.... #....', Q: '.###. #...# #...# #...# #.#.# #..#. .##.#', R: '####. #...# #...# ####. #.#.. #..#. #...#',
  S: '.#### #.... #.... .###. ....# ....# ####.', T: '##### ..#.. ..#.. ..#.. ..#.. ..#.. ..#..', U: '#...# #...# #...# #...# #...# #...# .###.',
  V: '#...# #...# #...# #...# #...# .#.#. ..#..', W: '#...# #...# #...# #.#.# #.#.# ##.## #...#', X: '#...# #...# .#.#. ..#.. .#.#. #...# #...#',
  Y: '#...# #...# .#.#. ..#.. ..#.. ..#.. ..#..', Z: '##### ....# ...#. ..#.. .#... #.... #####', '.': '. . . . . . #', "'": '# # . . . . .',
};

function outline(word: string) {
  let x = 0;
  let path = '';
  for (const letter of word.toUpperCase()) {
    const rows = FONT[letter]?.split(' ');
    if (!rows) continue;
    rows.forEach((row, y) => [...row.matchAll(/#+/g)].forEach((run) => { path += `M${x + run.index} ${y}h${run[0].length}v1h-${run[0].length}z`; }));
    x += rows[0].length + 1;
  }
  return { path, width: x };
}

export function PixelText({ children }: { children: string }) {
  return <>
    <span className={styles.spoken}>{children}</span>
    <span className={styles.pixelWords} aria-hidden="true">
      {children.split(' ').map((word, index) => {
        const { path, width } = outline(word);
        return <svg key={index} viewBox={`0 0 ${width} 8`} style={{ width: `${width / 8}em` }} shapeRendering="crispEdges">
          <path className={styles.pixelShade} d={path} transform="translate(1 1)" />
          <path d={path} />
        </svg>;
      })}
    </span>
  </>;
}
