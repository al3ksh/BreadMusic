import type { PlayerStatus } from '@/lib/api';
import type { RunnerReport } from '@/components/activity/runner/engine';

const BREAD_ICON_URL = 'https://breadmusic.aleksh.xyz/assets/breadicon.png?v=3';
const MAX_TEXT_LENGTH = 128;

export type RichPresenceActivity = {
  type: number;
  details: string;
  state: string;
  timestamps?: {
    start: number;
    end?: number;
  };
  assets: {
    large_image: string;
    large_text?: string;
    small_image?: string;
    small_text?: string;
  };
  instance: boolean;
};

function presenceText(value: string | null | undefined, fallback: string) {
  const normalized = String(value || '').trim() || fallback;
  if (normalized.length <= MAX_TEXT_LENGTH) return normalized;
  return `${normalized.slice(0, MAX_TEXT_LENGTH - 1).trimEnd()}…`;
}

/** A run of the toast game, as reported by ActivityRunnerGame. */
export type GameReport = RunnerReport & { bread: string; startedAt: number };

const BOSS_NAMES = { toaster: 'the Toaster', kettle: 'the Kettle', oven: 'the Oven' };

function toasted(count: number) {
  return `${count} ${count === 1 ? 'boss' : 'bosses'} toasted`;
}

function buildGamePresence({ stage, boss, beaten, score, bread, startedAt }: GameReport): RichPresenceActivity {
  const over = stage === 'over';
  const tally = beaten > 0 ? `, ${toasted(beaten)}` : '';
  const foe = boss ? BOSS_NAMES[boss] : 'a boss';
  const state = over ? `${score} points${tally}`
    : stage === 'boss' ? `Fighting ${foe}`
      : stage === 'endless' ? `In Endless${tally}`
        : `On the way to ${foe}`;
  return {
    type: 0,
    details: over ? 'Burnt to a crisp' : presenceText(`Toast run as ${bread}`, 'Toast run'),
    state,
    ...(over ? {} : { timestamps: { start: Math.floor(startedAt / 1000) } }),
    assets: {
      large_image: BREAD_ICON_URL,
      large_text: 'Bread Music Activity',
    },
    instance: true,
  };
}

export function buildActivityRichPresence(
  status: PlayerStatus,
  position: number,
  now = Date.now(),
  game: GameReport | null = null,
): RichPresenceActivity {
  const track = status.connected ? status.currentTrack : null;
  // The song comes first: that is what others can join in on.
  if (!track && game) return buildGamePresence(game);

  if (!track) {
    return {
      type: 2,
      details: 'Choosing the next track',
      state: status.voiceChannelName ? presenceText(`In ${status.voiceChannelName}`, 'In voice') : 'Ready to listen',
      assets: {
        large_image: BREAD_ICON_URL,
        large_text: 'Bread Music Activity',
      },
      instance: true,
    };
  }

  // A radio station leads with the song it is airing and keeps its own name underneath.
  const onAir = track.nowPlaying ? presenceText(track.nowPlaying, '') : '';
  const title = onAir || presenceText(track.title, 'Unknown track');
  const author = onAir ? presenceText(track.title, 'Radio') : presenceText(track.author, 'Unknown artist');
  const activity: RichPresenceActivity = {
    type: 2,
    details: title,
    state: status.paused ? presenceText(`Paused • ${author}`, 'Paused') : author,
    assets: {
      large_image: track.artwork || BREAD_ICON_URL,
      small_image: BREAD_ICON_URL,
      small_text: 'Bread Music',
    },
    instance: true,
  };

  if (!status.paused && track.duration > 0) {
    // Discord runs this bar on real time, which nightcore and slowed stretch.
    const speed = status.speed || 1;
    const safePosition = Math.max(0, Math.min(track.duration, position));
    activity.timestamps = {
      start: Math.floor((now - safePosition / speed) / 1000),
      end: Math.floor((now + (track.duration - safePosition) / speed) / 1000),
    };
  }

  return activity;
}
