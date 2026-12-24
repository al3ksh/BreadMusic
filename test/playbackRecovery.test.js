const test = require('node:test');
const assert = require('node:assert/strict');
const { createPlaybackRecovery } = require('../src/music/playbackRecovery');

test('playback recovery skips a stuck track when queue has another track', async () => {
  const events = [];
  const recover = createPlaybackRecovery({
    recoverySet: new Set(),
    isPlayerStopping: () => false,
    sendPlaybackError: () => events.push('notice'),
    handleAutoplay: async () => false,
    clearVoiceTrackStatus: async () => events.push('clear'),
    refreshPlayer: async () => events.push('refresh'),
    scheduleIdleLeave: () => events.push('idle'),
    broadcastPlayerUpdate: (guildId) => events.push(`broadcast:${guildId}`),
  });
  const player = {
    guildId: 'guild',
    queue: { tracks: [{}] },
    skip: async () => events.push('skip'),
  };

  assert.equal(await recover({ player, track: {}, payload: {}, label: 'TrackStuck' }), true);
  assert.deepEqual(events, ['notice', 'skip', 'broadcast:guild']);
});

test('playback recovery starts autoplay when a failed track was last in queue', async () => {
  const events = [];
  const recover = createPlaybackRecovery({
    recoverySet: new Set(),
    isPlayerStopping: () => false,
    sendPlaybackError: () => events.push('notice'),
    handleAutoplay: async () => false,
    clearVoiceTrackStatus: async () => events.push('clear'),
    refreshPlayer: async () => events.push('refresh'),
    scheduleIdleLeave: () => events.push('idle'),
    broadcastPlayerUpdate: (guildId) => events.push(`broadcast:${guildId}`),
  });
  const player = {
    guildId: 'guild',
    queue: { tracks: [] },
    stopPlaying: async () => events.push('stop'),
  };

  assert.equal(await recover({ player, track: {}, payload: {}, label: 'TrackStuck' }), true);
  assert.deepEqual(events, ['notice', 'stop', 'clear', 'idle', 'refresh', 'broadcast:guild']);
});

test('playback recovery suspends autoplay before stopping a failed final track', async () => {
  const events = [];
  const recover = createPlaybackRecovery({
    recoverySet: new Set(),
    isPlayerStopping: () => false,
    suspendAutoplay: (guildId) => events.push(`suspend:${guildId}`),
    sendPlaybackError: () => events.push('notice'),
    handleAutoplay: async () => {
      events.push('autoplay');
      return false;
    },
    clearVoiceTrackStatus: async () => events.push('clear'),
    refreshPlayer: async () => events.push('refresh'),
    scheduleIdleLeave: () => events.push('idle'),
    broadcastPlayerUpdate: (guildId) => events.push(`broadcast:${guildId}`),
  });
  const player = {
    guildId: 'guild',
    queue: { tracks: [] },
    stopPlaying: async () => events.push('stop'),
  };

  assert.equal(await recover({ player, track: {}, payload: {}, label: 'TrackError' }), true);
  assert.deepEqual(events, [
    'suspend:guild',
    'notice',
    'stop',
    'autoplay',
    'clear',
    'idle',
    'refresh',
    'broadcast:guild',
  ]);
});

const baseDeps = () => ({
  recoverySet: new Set(),
  isPlayerStopping: () => false,
  sendPlaybackError: () => {},
  handleAutoplay: async () => false,
  clearVoiceTrackStatus: async () => {},
  refreshPlayer: async () => {},
  scheduleIdleLeave: () => {},
  broadcastPlayerUpdate: () => {},
});

test('plays a replacement immediately when the queue is empty', async () => {
  const events = [];
  const recover = createPlaybackRecovery({
    ...baseDeps(),
    sendPlaybackError: () => events.push('notice'),
    findReplacement: async () => ({ info: { identifier: 'mirror' } }),
    notifyReplacement: async () => events.push('notify'),
  });
  const player = {
    guildId: 'guild',
    playing: false,
    paused: false,
    queue: {
      tracks: [],
      add: async (track, index) => events.push(`add:${index ?? 'end'}:${track.info.identifier}`),
    },
    play: async () => events.push('play'),
    stopPlaying: async () => events.push('stop'),
  };

  assert.equal(await recover({ player, track: { info: {} }, payload: {} }), true);
  assert.deepEqual(events, ['notice', 'add:end:mirror', 'notify', 'play']);
});

test('inserts a replacement at the head of the queue and skips to it', async () => {
  const events = [];
  const recover = createPlaybackRecovery({
    ...baseDeps(),
    sendPlaybackError: () => events.push('notice'),
    findReplacement: async () => ({ info: { identifier: 'mirror' } }),
    notifyReplacement: async () => events.push('notify'),
  });
  const player = {
    guildId: 'guild',
    playing: false,
    paused: false,
    queue: {
      tracks: [{ info: { identifier: 'next-up' } }],
      add: async (track, index) => events.push(`add:${index}:${track.info.identifier}`),
    },
    skip: async () => events.push('skip'),
    stopPlaying: async () => events.push('stop'),
  };

  assert.equal(await recover({ player, track: { info: {} }, payload: {} }), true);
  assert.deepEqual(events, ['notice', 'add:0:mirror', 'notify', 'skip']);
});

test('falls back to the legacy path when no replacement is found', async () => {
  const events = [];
  const recover = createPlaybackRecovery({
    ...baseDeps(),
    sendPlaybackError: () => events.push('notice'),
    findReplacement: async () => null,
    handleAutoplay: async () => {
      events.push('autoplay');
      return false;
    },
  });
  const player = {
    guildId: 'guild',
    queue: { tracks: [] },
    stopPlaying: async () => events.push('stop'),
  };

  assert.equal(await recover({ player, track: {}, payload: {} }), true);
  assert.deepEqual(events, ['notice', 'stop', 'autoplay']);
});

test('a failing replacement lookup does not break recovery', async () => {
  const events = [];
  const recover = createPlaybackRecovery({
    ...baseDeps(),
    sendPlaybackError: () => events.push('notice'),
    findReplacement: async () => {
      throw new Error('search down');
    },
  });
  const player = {
    guildId: 'guild',
    queue: { tracks: [{}] },
    skip: async () => events.push('skip'),
  };

  assert.equal(await recover({ player, track: {}, payload: {} }), true);
  assert.deepEqual(events, ['notice', 'skip']);
});

// Mirrors lavalink-client: the failed track has already been replaced by the next one.
function movedOnPlayer(failed, tracks = [{ info: { identifier: 'C' } }]) {
  const events = [];
  const player = {
    guildId: 'guild',
    playing: true,
    paused: false,
    queue: {
      current: failed,
      tracks,
      add: async (track, index) => {
        events.push(`add:${index ?? 'end'}:${track.info.identifier}`);
        if (index === 0) tracks.unshift(track);
        else tracks.push(track);
      },
    },
    skip: async () => events.push('skip'),
    play: async () => events.push('play'),
    stopPlaying: async () => events.push('stop'),
  };
  const advance = (next) => { player.queue.current = next; };
  return { player, events, advance };
}

for (const upcoming of [1, 0]) {
  for (const withReplacement of [true, false]) {
    test(`the track playing after a failure is left alone (${upcoming} queued, ${withReplacement ? 'with' : 'no'} replacement)`, async () => {
      const failed = { info: { title: 'A' } };
      const { player, events, advance } = movedOnPlayer(failed, upcoming ? [{ info: { identifier: 'C' } }] : []);
      const recover = createPlaybackRecovery({
        ...baseDeps(),
        sendPlaybackError: async () => advance({ info: { title: 'B' } }),
        findReplacement: async () => (withReplacement ? { info: { identifier: 'mirror' } } : null),
      });
      assert.equal(await recover({ player, track: failed, payload: {} }), true);
      assert.deepEqual(events, withReplacement ? [`add:${upcoming ? 0 : 'end'}:mirror`] : []);
    });
  }
}

test('recovery waits for the library to advance before it skips', async () => {
  const failed = { info: { title: 'A' } };
  const { player, events, advance } = movedOnPlayer(failed);
  const recover = createPlaybackRecovery({ ...baseDeps(), advanceGraceMs: 30 });
  setTimeout(() => advance({ info: { title: 'B' } }), 5);
  await recover({ player, track: failed, payload: {} });
  assert.deepEqual(events, []);

  const stuck = movedOnPlayer(failed);
  await recover({ player: stuck.player, track: failed, payload: {} });
  assert.deepEqual(stuck.events, ['skip'], 'a track that really hangs is still skipped');
});

test('an already ended queue starts the replacement without stopping anything', async () => {
  const failed = { info: { title: 'A' } };
  const { player, events, advance } = movedOnPlayer(failed, []);
  const recover = createPlaybackRecovery({
    ...baseDeps(),
    sendPlaybackError: async () => advance(null),
    findReplacement: async () => ({ info: { identifier: 'mirror' } }),
  });
  await recover({ player, track: failed, payload: {} });
  assert.deepEqual(events, ['add:end:mirror', 'play']);
});
