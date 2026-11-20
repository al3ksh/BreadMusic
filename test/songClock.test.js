const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { attachSongClock, playbackSpeed, syncSongClock } = require('../src/music/songClock');

function setup(t, { speed = 1 } = {}) {
  t.mock.timers.enable({ apis: ['Date'], now: 1_000_000 });
  const lavalink = new EventEmitter();
  lavalink.nodeManager = new EventEmitter();
  const player = {
    guildId: 'guild',
    paused: false,
    lastPosition: 0,
    lastPositionChange: Date.now(),
    queue: { current: { info: { duration: 300_000 } } },
    filterManager: { data: { timescale: { speed, pitch: 1, rate: 1 } } },
  };
  lavalink.getPlayer = () => player;
  attachSongClock(lavalink);
  lavalink.emit('playerCreate', player);
  let reported = 0;
  return {
    player,
    setSpeed(value) {
      player.filterManager.data.timescale = { speed: value, pitch: 1, rate: 1 };
      syncSongClock(player);
    },
    seek(position) {
      player.lastPosition = position;
      player.lastPositionChange = Date.now();
      reported = position;
    },
    // Lavalink counts sent audio, so its position moves with the wall clock at any speed.
    play(ms, { report = true } = {}) {
      for (let left = ms; left > 0; left -= 5_000) {
        const step = Math.min(5_000, left);
        t.mock.timers.tick(step);
        reported += step;
        if (!report) continue;
        const payload = { op: 'playerUpdate', guildId: 'guild', state: { position: reported } };
        lavalink.nodeManager.emit('raw', {}, payload);
        player.lastPosition = payload.state.position;
        player.lastPositionChange = Date.now();
      }
    },
    start() {
      reported = 0;
      this.play(1);
    },
  };
}

test('normal speed keeps the position Lavalink reports', (t) => {
  const clock = setup(t);
  clock.start();
  clock.play(60_000);
  assert.equal(clock.player.position, 60_001);
});

test('nightcore moves through the song faster than the clock on the wall', (t) => {
  const clock = setup(t, { speed: 1.25 });
  clock.start();
  clock.play(60_000);
  assert.ok(Math.abs(clock.player.position - 75_000) < 10, String(clock.player.position));
  clock.play(2_000, { report: false });
  assert.ok(Math.abs(clock.player.position - 77_500) < 10);
});

test('changing the speed mid-song keeps the time already played', (t) => {
  const clock = setup(t);
  clock.start();
  clock.play(60_000);
  clock.play(2_000, { report: false });
  clock.setSpeed(1.5);
  assert.ok(Math.abs(clock.player.position - 62_000) < 10);
  clock.play(10_000);
  assert.ok(Math.abs(clock.player.position - 77_000) < 10, String(clock.player.position));
  clock.setSpeed(1);
  clock.play(10_000);
  assert.ok(Math.abs(clock.player.position - 87_000) < 10);
});

test('a seek and a repeat start from the right place', (t) => {
  const clock = setup(t, { speed: 1.25 });
  clock.start();
  clock.play(40_000);
  clock.seek(100_000);
  clock.play(10_000);
  assert.ok(Math.abs(clock.player.position - 112_500) < 10, String(clock.player.position));
  clock.start();
  clock.play(40_000);
  assert.ok(Math.abs(clock.player.position - 50_000) < 10);
});

test('pausing holds the position and the end of the track caps it', (t) => {
  const clock = setup(t, { speed: 1.25 });
  clock.start();
  clock.play(20_000);
  clock.player.paused = true;
  const held = clock.player.position;
  clock.play(5_000, { report: false });
  assert.equal(clock.player.position, held);
  clock.player.paused = false;
  clock.play(290_000);
  assert.equal(clock.player.position, 300_000);
  assert.equal(playbackSpeed({}), 1);
});
