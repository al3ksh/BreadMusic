import { useMemo, useRef, type ReactNode } from 'react';
import { breadOf, breadSprite, type BreadId } from '@/components/activity/runner/breads';
import type { Sprite } from '@/components/activity/runner/sprites';
import { useLoop, type Frame, type Loop } from '../motion';
import styles from '../setup.module.css';
import { PALETTE, type Sleeve } from './sprites';

export const WIDTH = 440;
export const HEIGHT = 300;
export const FLOOR = 262;

export const INK = {
  wall: '#13121a',
  floor: '#1f1d29',
  edge: '#322f42',
  panel: '#1b1a24',
  inset: '#14131b',
  line: '#34314a',
  text: '#e6e3f2',
  soft: '#a5a2b8',
  accent: '#7a72c4',
};

/** One of the illustrations. The words under it say the same thing, so it is hidden from readers. */
export function Stage({ build, act, detail, floor = FLOOR, height = HEIGHT, children }: {
  build: () => Loop;
  act: string;
  detail?: string;
  floor?: number | null;
  height?: number;
  children: ReactNode;
}) {
  const ref = useRef<SVGSVGElement>(null);
  useLoop(ref, build, act, detail);
  return (
    <svg ref={ref} data-testid="setup-stage" className={styles.stage} viewBox={`0 0 ${WIDTH} ${height}`} aria-hidden="true">
      <rect width={WIDTH} height={height} fill={INK.wall} />
      {floor !== null && (
        <>
          <rect y={floor} width={WIDTH} height={height - floor} fill={INK.floor} />
          <rect y={floor} width={WIDTH} height={4} fill={INK.edge} />
        </>
      )}
      {children}
    </svg>
  );
}

const outlines = new Map<Sprite, [string, string][]>();

function outlinesOf(art: Sprite) {
  let paths = outlines.get(art);
  if (!paths) {
    const byKey = new Map<string, string>();
    art.rows.forEach((row, y) => {
      for (const run of row.matchAll(/([^.])\1*/g)) {
        byKey.set(run[1], `${byKey.get(run[1]) ?? ''}M${run.index} ${y}h${run[0].length}v1h-${run[0].length}z`);
      }
    });
    outlines.set(art, paths = [...byKey]);
  }
  return paths;
}

export function Pixels({ art, x = 0, y = 0, s = 4, colors = PALETTE }: { art: Sprite; x?: number; y?: number; s?: number; colors?: Record<string, string> }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} shapeRendering="crispEdges">
      {outlinesOf(art).map(([key, path]) => <path key={key} d={path} fill={colors[key]} />)}
    </g>
  );
}

export function Cover({ sleeve, x = 0, y = 0, s = 7 }: { sleeve: Sleeve; x?: number; y?: number; s?: number }) {
  return <Pixels art={sleeve.art} colors={sleeve.colors} x={x} y={y} s={s} />;
}

/** A part the timeline can move. */
export function Part({ name, pivot, x = 0, y = 0, children }: { name: string; pivot?: 'feet' | 'left' | 'top'; x?: number; y?: number; children: ReactNode }) {
  return <g transform={`translate(${x} ${y})`}><g data-m={name} data-pivot={pivot}>{children}</g></g>;
}

export function Words({ x, y, size = 13, fill = INK.soft, weight = 500, anchor, children }: { x: number; y: number; size?: number; fill?: string; weight?: number; anchor?: 'middle' | 'end'; children: ReactNode }) {
  return <text x={x} y={y} fontSize={size} fill={fill} fontWeight={weight} textAnchor={anchor}>{children}</text>;
}

function drawing(id: BreadId, frame: Frame) {
  const bread = breadOf(id);
  if (frame === 'runA' || frame === 'runB') return breadSprite(bread, frame);
  if (frame === 'blink') return breadSprite(bread, 'stand', { blink: true });
  return breadSprite(bread, 'stand', { mood: frame === 'stand' ? 'calm' : frame });
}

/**
 * A bread standing with its feet at x, y. Three nested parts keep walking, jumping and squashing
 * from fighting over one transform.
 */
export function Bread({ name, bread, x, y = FLOOR, s = 4, looks = ['stand', 'happy'], children }: {
  name: string;
  bread: BreadId;
  x: number;
  y?: number;
  s?: number;
  looks?: Frame[];
  /** Worn or carried, in the bread's own pixels from its top left corner. */
  children?: ReactNode;
}) {
  const frames = useMemo(() => looks.map((look) => [look, drawing(bread, look)] as const), [bread, looks.join()]);
  return (
    <Part name={name} x={x} y={y}>
      <g data-m={`${name}-hop`}>
        <g data-m={`${name}-body`} data-pivot="feet">
          <g transform={`translate(${-6 * s} ${-13 * s})`}>
            {frames.map(([look, art]) => <g key={look} data-m={`${name}-${look}`}><Pixels art={art} s={s} /></g>)}
            {children && <g transform={`scale(${s})`}>{children}</g>}
          </g>
        </g>
      </g>
    </Part>
  );
}

/** Things that spell out a cut-off name in the drawing. */
export const short = (name: string, length: number) => (name.length > length ? `${name.slice(0, length - 1)}…` : name);
