// @ts-check
// Plays a runner run again from its inputs, away from the bot's own thread: an hour of play is a lot
// of steps, and nothing a player sends may hold up the music.
const path = require('node:path');
const { Worker } = require('node:worker_threads');

const WORKER_FILE = path.join(__dirname, 'runnerReplayWorker.js');
// The Activity gives up on a request after 15 seconds, so waiting and replaying have to fit into that.
const REPLAY_TIMEOUT_MS = 8_000;
const QUEUE_TIMEOUT_MS = 4_000;
const MAX_WAITING = 10;

/** The run was never looked at: trying again later is fine. */
class ReplayBusyError extends Error {}

function runInWorker(workerFile, timeoutMs, workerData) {
  return new Promise((resolve, reject) => {
    // A worker of its own for every run, so nothing is left over from the last one.
    const worker = new Worker(workerFile, { workerData, env: {}, resourceLimits: { maxOldGenerationSizeMb: 96 } });
    const finish = (settle, value) => {
      clearTimeout(timer);
      worker.terminate().catch(() => {});
      settle(value);
    };
    const timer = setTimeout(() => finish(reject, new Error('Replay timed out')), timeoutMs);
    worker.once('message', (result) => finish(resolve, result));
    worker.once('error', (error) => finish(reject, error));
    worker.once('exit', (code) => finish(reject, new Error(`Replay worker exited with code ${code}`)));
  });
}

function createReplayer({ workerFile = WORKER_FILE, timeoutMs = REPLAY_TIMEOUT_MS, queueTimeoutMs = QUEUE_TIMEOUT_MS, maxWaiting = MAX_WAITING } = {}) {
  const waiting = [];
  let running = false;

  function waitForTurn() {
    if (!running) {
      running = true;
      return Promise.resolve();
    }
    if (waiting.length >= maxWaiting) return Promise.reject(new ReplayBusyError('Too many runs waiting'));
    return new Promise((resolve, reject) => {
      const turn = { start: () => { clearTimeout(timer); resolve(); } };
      const timer = setTimeout(() => {
        waiting.splice(waiting.indexOf(turn), 1);
        reject(new ReplayBusyError('Waited too long for a replay'));
      }, queueTimeoutMs);
      waiting.push(turn);
    });
  }

  return async function replay(seed, record) {
    await waitForTurn();
    try {
      return await runInWorker(workerFile, timeoutMs, { seed, record });
    } finally {
      const next = waiting.shift();
      if (next) next.start();
      else running = false;
    }
  };
}

module.exports = { createReplayer, ReplayBusyError };
