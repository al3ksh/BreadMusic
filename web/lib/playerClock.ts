// Where a track is between two snapshots. Nightcore and slowed play a second of the song in less
// or more than a second of real time, so the wall clock is scaled by the speed Bread reports.
export type SongClock = {
  base: number;
  startedAt: number;
  paused: boolean;
  speed?: number;
};

export function clockPosition(clock: SongClock, now = Date.now()) {
  return clock.base + (clock.paused ? 0 : (now - clock.startedAt) * (clock.speed || 1));
}
