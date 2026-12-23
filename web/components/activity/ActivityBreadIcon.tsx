'use client';

import { useEffect, useRef } from 'react';
import { breadShadow, breadSprite, burntBread, type Bread } from './runner/breads';
import { drawSprite, TOAST_HEIGHT, TOAST_WIDTH } from './runner/sprites';

export type BreadLook = 'calm' | 'happy' | 'burnt' | 'shadow';

function spriteFor(bread: Bread, look: BreadLook) {
  if (look === 'shadow') return breadShadow(bread);
  if (look === 'burnt') return burntBread(bread);
  return breadSprite(bread, 'stand', { mood: look });
}

/** One of the runner's breads, standing. */
export function ActivityBreadIcon({ bread, look = 'calm' }: { bread: Bread; look?: BreadLook }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, TOAST_WIDTH, TOAST_HEIGHT);
    drawSprite(ctx, spriteFor(bread, look), 0, 0);
  }, [bread, look]);
  return <canvas ref={ref} width={TOAST_WIDTH} height={TOAST_HEIGHT} aria-hidden="true" />;
}
