// @ts-check
// Where in the song we really are. Lavalink reports how much audio it has sent, so at 1.25x it
// falls 15 seconds behind the song every minute. That also made the library, which seeks to the
// reported position after a filter change, jump back in the track.

/**
 * @typedef {{ offset: number, reported: number, reportedAt: number, speed: number, written: number | null }} ClockState
 */

// Updates arrive every few seconds; a bigger step means a seek or another track.
const MAX_DRIFT_MS = 3_000;

/** @type {WeakMap<object, ClockState>} */
const clocks = new WeakMap();

function playbackSpeed(player) {
  const { speed = 1, rate = 1 } = player?.filterManager?.data?.timescale ?? {};
  const effective = Number(speed) * Number(rate);
  return Number.isFinite(effective) && effective > 0 ? effective : 1;
}

function clockOf(player) {
  let clock = clocks.get(player);
  if (!clock) {
    clock = { offset: 0, reported: 0, reportedAt: Date.now(), speed: playbackSpeed(player), written: null };
    clocks.set(player, clock);
  }
  return clock;
}

/**
 * Turns the position Lavalink reports into the position in the song.
 * @param {any} player
 * @param {number} reported
 */
function toSongPosition(player, reported) {
  const clock = clockOf(player);
  const now = Date.now();
  // Seeks and new tracks write lastPosition themselves; from there both clocks agree again.
  const movedByHand = clock.written === null || player.lastPosition !== clock.written;
  if (movedByHand) {
    clock.offset = 0;
    clock.reported = Number(player.lastPosition) || 0;
    clock.reportedAt = player.lastPositionChange || now;
  }
  const step = reported - clock.reported;
  const jumped = step < 0 || step > now - clock.reportedAt + MAX_DRIFT_MS;
  clock.offset = jumped ? 0 : clock.offset + step * (clock.speed - 1);
  clock.reported = reported;
  clock.reportedAt = now;
  clock.speed = playbackSpeed(player);
  clock.written = reported + clock.offset;
  return clock.written;
}

/** Settles the time played so far at the old speed. Call it right after the speed changes. */
function syncSongClock(player) {
  if (!player || !clocks.has(player)) return;
  const clock = clockOf(player);
  const speed = playbackSpeed(player);
  if (speed === clock.speed) return;
  const now = Date.now();
  if (clock.written !== null && player.lastPosition === clock.written && !player.paused && player.lastPositionChange) {
    const played = now - player.lastPositionChange;
    clock.offset += played * (clock.speed - 1);
    clock.reported += played;
    clock.reportedAt = now;
    clock.written = clock.reported + clock.offset;
    player.lastPosition = clock.written;
    player.lastPositionChange = now;
  }
  clock.speed = speed;
}

/** Forgets the drift when a track is sent to Lavalink again from a known position. */
function resetSongClock(player) {
  clocks.delete(player);
}

function songPosition(player) {
  const base = Number(player.lastPosition) || 0;
  const elapsed = player.paused || !player.lastPositionChange ? 0 : Date.now() - player.lastPositionChange;
  const position = base + elapsed * playbackSpeed(player);
  const info = player.queue?.current?.info;
  const duration = info?.isStream ? 0 : Number(info?.duration) || 0;
  return duration > 0 ? Math.min(duration, position) : position;
}

/** @param {any} lavalink */
function attachSongClock(lavalink) {
  lavalink.on('playerCreate', (player) => {
    Object.defineProperty(player, 'position', { configurable: true, get: () => songPosition(player) });
  });
  // This runs before the library reads the same message.
  lavalink.nodeManager.on('raw', (_node, payload) => {
    if (payload?.op !== 'playerUpdate' || !Number.isFinite(payload.state?.position)) return;
    const player = lavalink.getPlayer(payload.guildId);
    if (player) payload.state.position = toSongPosition(player, payload.state.position);
  });
}

module.exports = { attachSongClock, playbackSpeed, resetSongClock, syncSongClock };
