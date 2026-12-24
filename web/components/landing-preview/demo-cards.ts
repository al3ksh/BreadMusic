import contract from './bot-contract.json';
import { artwork, duration, time, type DemoStation, type DemoTrack } from './demo';
import type { Playback } from './demo-state';

// The bot's cards, written the way src/music does it. A test compares them with the real ones in bot-contract.json.
export type CardPart = { text: string; picture?: string } | { divider: true };
export type Card = { color: number; parts: CardPart[] };
export const QUEUE_PAGE_SIZE = 10;

const PRIMARY = contract.playing.color;
const SECONDARY = contract.empty.color;
const trackUrl = (track: DemoTrack) => track.uri || `https://www.youtube.com/results?search_query=${encodeURIComponent(`${track.artist} ${track.title}`)}`;
const link = (track: DemoTrack) => `[${(track.label ?? track.title).replaceAll('[', '(').replaceAll(']', ')')}](${trackUrl(track)})`;
const lines = (...values: (string | false | null | undefined)[]) => values.filter(Boolean).join('\n');
const counted = (count: number) => `${count} ${count === 1 ? 'track' : 'tracks'}`;

function progressBar(position: number, total: number) {
  const { cells, places } = contract.bar;
  const knob = Math.min(cells * places - 1, Math.floor(Math.max(0, Math.min(1, position / total)) * cells * places));
  const knobCell = Math.floor(knob / places);
  return Array.from({ length: cells }, (_, index) => {
    const side = index === 0 ? 'left' : index === cells - 1 ? 'right' : 'mid';
    return `<:bread_bar_${side}_${index < knobCell ? 'full' : index > knobCell ? 'empty' : `knob${knob % places + 1}`}:0>`;
  }).join('');
}

export function playerCard(state: Playback, autoplay?: { upNext: DemoTrack | null }): Card {
  const track = state.current;
  if (!track) return contract.empty;
  const details = [
    track.autoplay ? 'Picked by autoplay' : 'Requested by You',
    track.live && 'Radio',
    state.volume !== 100 && `Volume ${state.volume}%`,
    state.loop === 'track' && 'Looping this track',
    state.loop === 'queue' && 'Looping the queue',
  ].filter(Boolean).join(' · ');
  const [waiting] = state.queue;
  const next = waiting
    ? `Up next: ${link(waiting)} · ${waiting.artist}${state.queue.length > 1 ? ` · ${state.queue.length - 1} more` : ''}`
    : autoplay && !track.live && (autoplay.upNext ? `Autoplay next: ${link(autoplay.upNext)} · ${autoplay.upNext.artist}` : 'Autoplay is picking the next track…');
  const timeline = track.live
    ? state.paused ? 'Paused' : '⏺️ Live'
    : `${progressBar(state.position, duration(track))}\n${time(state.position)} / ${track.duration}${state.paused ? ' · paused' : ''}`;
  return {
    color: state.paused ? SECONDARY : PRIMARY,
    parts: [
      { text: lines(`### ${state.paused ? '📀' : '💿'} ${link(track)}`, track.artist, `-# ${details}`), picture: artwork(track) },
      { text: timeline },
      ...(next ? [{ text: `-# ${next}` }] : []),
    ],
  };
}

// Null when a live stream is ahead: it never ends on its own.
function secondsUntil(state: Playback, index: number) {
  const ahead = [...(state.current ? [state.current] : []), ...state.queue.slice(0, index)];
  if (ahead.some(track => track.live)) return null;
  return Math.max(0, ahead.reduce((total, track) => total + duration(track), 0) - state.position);
}

// The answer to /play. The index says where the track waits; without one it plays right away.
export function trackCard(track: DemoTrack, state: Playback, index?: number): Card {
  const queued = index !== undefined;
  const startsIn = queued ? secondsUntil(state, index) : null;
  const place = queued && `-# ${index === 0 ? 'Next in line' : `Number ${index + 1} in line`}${startsIn ? `, plays in ${time(startsIn)}` : ''}`;
  return {
    color: PRIMARY,
    parts: [{ text: lines(`-# ${queued ? '➕ Added to the queue' : '💿 Playing now'}`, `### ${link(track)}`, `${track.artist} · ${track.live ? 'Live' : track.duration}`, place), picture: artwork(track) }],
  };
}

export function stationCard(station: DemoStation, replaced: boolean): Card {
  return {
    color: PRIMARY,
    parts: [
      { text: lines(`-# 📻 ${replaced ? 'Switched station' : 'Live radio'}`, `### ${station.name}`, station.details), picture: station.artwork },
      { text: '-# Autoplay and lyrics take a break on the radio.' },
    ],
  };
}

export function queueCard(state: Playback, page = 0): Card {
  const { current, queue } = state;
  const pages = Math.max(1, Math.ceil(queue.length / QUEUE_PAGE_SIZE));
  const shown = Math.max(0, Math.min(page, pages - 1));
  const left = current && !current.live ? Math.max(0, duration(current) - state.position) : 0;
  const total = queue.reduce((sum, track) => sum + (track.live ? 0 : duration(track)), left);
  const rows = queue.slice(shown * QUEUE_PAGE_SIZE, (shown + 1) * QUEUE_PAGE_SIZE).map((track, offset) => {
    const index = shown * QUEUE_PAGE_SIZE + offset;
    const startsIn = secondsUntil(state, index);
    return `\`${index + 1}.\` ${link(track)}\n-# ${track.artist} · ${track.live ? '⏺️ Live' : track.duration}${startsIn ? ` · in ${time(startsIn)}` : ''}`;
  });
  const summary = [`${counted(queue.length)} waiting`, total > 0 && `${time(total)} left`, pages > 1 && `page ${shown + 1} of ${pages}`].filter(Boolean).join(' · ');
  return {
    color: SECONDARY,
    parts: [
      current
        ? { text: lines(`-# ${state.paused ? '📀 Paused' : '💿 Playing now'}`, `### ${link(current)}`, `${current.artist} · ${current.live ? '⏺️ Live' : `${time(left)} left`}`), picture: artwork(current) }
        : { text: '### Nothing is playing' },
      { divider: true },
      { text: rows.join('\n') || 'Nothing queued yet. Add something with `/play`.' },
      ...(rows.length ? [{ text: `-# 📜 ${summary}` }] : []),
    ],
  };
}
