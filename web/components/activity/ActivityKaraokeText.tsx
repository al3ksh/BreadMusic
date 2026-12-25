import { memo, useLayoutEffect, useRef } from 'react';

type Line = { time: number; text: string };

/** The whole song, moving up so the line being sung stays in place. A click on a line plays from there. */
export const ActivityKaraokeText = memo(function ActivityKaraokeText({ lines, activeIndex, onSeek }: {
  lines: Line[];
  activeIndex: number;
  onSeek?: (time: number) => void;
}) {
  const frameRef = useRef<HTMLDivElement | null>(null);
  const listRef = useRef<HTMLOListElement | null>(null);

  useLayoutEffect(() => {
    const frame = frameRef.current;
    const list = listRef.current;
    if (!frame || !list) return;
    const place = () => {
      const line = list.children[Math.max(0, activeIndex)] as HTMLElement | undefined;
      if (!line) return;
      const target = frame.clientHeight * 0.42 - line.offsetTop - line.offsetHeight / 2;
      list.style.transform = `translateY(${Math.round(target)}px)`;
    };
    place();
    // The lines wrap anew when a panel opens or the window changes.
    const observer = new ResizeObserver(place);
    observer.observe(frame);
    return () => observer.disconnect();
  }, [activeIndex, lines]);

  return (
    <div className="activity-karaoke-text" ref={frameRef}>
      <ol ref={listRef}>
        {lines.map((line, index) => (
          <li key={`${line.time}-${index}`} className={index === activeIndex ? 'is-current' : index < activeIndex ? 'is-past' : ''} aria-current={index === activeIndex || undefined}>
            <button type="button" disabled={!onSeek} tabIndex={Math.abs(index - activeIndex) > 3 ? -1 : undefined} onClick={() => onSeek?.(line.time)}>
              {line.text === '...' ? '♪' : line.text}
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
});
