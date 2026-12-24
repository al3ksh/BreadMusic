import { useEffect, useLayoutEffect, useState } from 'react';
import { activityArtworkSrc } from './ActivityArtwork';

/** After this long the cover changes anyway, loaded or not. */
const PATIENCE_MS = 1200;
/** The swap of the cover and the title is over by then. */
const SWAP_MS = 700;

const ready = new Set<string>();
const loading = new Map<string, Promise<void>>();

function loadCover(src: string) {
  let load = loading.get(src);
  if (!load) {
    const image = new Image();
    image.src = src;
    load = image.decode().then(() => { ready.add(src); }, () => {}).finally(() => loading.delete(src));
    loading.set(src, load);
  }
  return load;
}

type Cover = { key: string; artwork: string; previous: string };

/**
 * The cover to show for the current track. The last one stays until the new picture has loaded, so
 * the swap never plays on an empty frame, and the covers that come next are fetched ahead of time.
 * `back` tells whether the track is the one that played before, which comes in from the other side.
 * The settled flags tell that the swap is over. Without them a view that was hidden, as in Discord's
 * small window, would play the last swap again every time it is opened.
 */
export function useCoverArt(trackKey: string, artwork: string, next: { key: string; artworks: string[] }) {
  const [shown, setShown] = useState<Cover>({ key: trackKey, artwork, previous: '' });
  const [path, setPath] = useState({ played: [trackKey], next: next.key, back: false });
  const [settledKey, setSettledKey] = useState<string | null>(null);

  if (path.played.at(-1) !== trackKey) {
    const back = path.played.at(-2) === trackKey && path.next !== trackKey;
    setPath({ played: back ? path.played.slice(0, -1) : [...path.played.slice(-30), trackKey], next: next.key, back });
  } else if (path.next !== next.key) {
    setPath({ ...path, next: next.key });
  }

  useLayoutEffect(() => {
    if (shown.key === trackKey && shown.artwork === artwork) return undefined;
    let waiting = true;
    const show = () => {
      if (!waiting) return;
      waiting = false;
      setShown((current) => ({ key: trackKey, artwork, previous: current.key === trackKey ? current.previous : current.artwork }));
    };
    const src = activityArtworkSrc(artwork);
    if (!src || ready.has(src)) {
      show();
      return undefined;
    }
    void loadCover(src).then(show);
    const timer = window.setTimeout(show, PATIENCE_MS);
    return () => {
      waiting = false;
      window.clearTimeout(timer);
    };
  }, [artwork, shown.artwork, shown.key, trackKey]);

  useEffect(() => {
    if (shown.key !== trackKey) return undefined;
    const timer = window.setTimeout(() => {
      setSettledKey(trackKey);
      setShown((current) => (current.previous ? { ...current, previous: '' } : current));
    }, SWAP_MS);
    return () => window.clearTimeout(timer);
  }, [shown.key, trackKey]);

  const ahead = next.artworks.map(activityArtworkSrc).filter(Boolean).join('\n');
  useEffect(() => {
    if (ahead) ahead.split('\n').forEach((src) => { if (!ready.has(src)) void loadCover(src); });
  }, [ahead]);

  return { ...shown, back: path.back, artSettled: settledKey === shown.key, titleSettled: settledKey === trackKey };
}
