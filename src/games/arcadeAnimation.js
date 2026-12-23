// @ts-check
const path = require('node:path');
const { Worker } = require('node:worker_threads');

const WIDTH = 800;
const HEIGHT = 467;
const RENDER_TIMEOUT = 30_000;
// Starting a worker costs about as much as a whole animation, and people rarely play just once.
const IDLE_TIMEOUT = 60_000;

function resolveWorkerCount(value) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed)) return 2;
  return Math.min(4, Math.max(1, parsed));
}

const WORKER_COUNT = resolveWorkerCount(process.env.ARCADE_ANIMATION_WORKERS);

const slots = Array.from({ length: WORKER_COUNT }, () => ({ worker: null, pending: null, idle: null }));
let requestId = 0;

function stopWorker(slot, activeWorker) {
  if (slot.worker === activeWorker) slot.worker = null;
  activeWorker?.terminate().catch(() => {});
}

function finishPending(slot, error, output) {
  if (!slot.pending) return;
  const current = slot.pending;
  const activeWorker = slot.worker;
  slot.pending = null;
  clearTimeout(current.timer);
  if (error) {
    stopWorker(slot, activeWorker);
    current.reject(error);
    return;
  }
  // An unreferenced worker does not keep the process alive.
  activeWorker?.unref();
  slot.idle = setTimeout(() => stopWorker(slot, activeWorker), IDLE_TIMEOUT);
  slot.idle.unref();
  current.resolve(Buffer.from(output));
}

function ensureWorker(slot) {
  if (slot.worker) return slot.worker;
  const activeWorker = new Worker(path.join(__dirname, 'arcadeAnimationWorker.js'));
  slot.worker = activeWorker;
  activeWorker.unref();
  activeWorker.on('message', ({ id, output, error }) => {
    if (!slot.pending || slot.pending.id !== id) return;
    finishPending(slot, error ? new Error(error) : null, output);
  });
  activeWorker.on('error', (error) => {
    finishPending(slot, error);
  });
  activeWorker.on('exit', (code) => {
    const ownsSlot = slot.worker === activeWorker;
    if (ownsSlot) slot.worker = null;
    if (ownsSlot && slot.pending && code !== 0) {
      finishPending(slot, new Error(`Animation worker exited with code ${code}`));
    }
  });
  return activeWorker;
}

function render(type, input) {
  const free = slots.filter((candidate) => !candidate.pending);
  const slot = free.find((candidate) => candidate.worker) || free[0];
  if (!slot) return Promise.reject(new Error('Animation renderer is busy'));

  clearTimeout(slot.idle);
  const activeWorker = ensureWorker(slot);
  activeWorker.ref();
  const id = ++requestId;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      finishPending(slot, new Error('Animation renderer timed out'));
    }, RENDER_TIMEOUT);
    slot.pending = { id, resolve, reject, timer };
    activeWorker.postMessage({ id, type, input });
  });
}

module.exports = {
  WIDTH,
  HEIGHT,
  WORKER_COUNT,
  resolveWorkerCount,
  renderSlotsAnimation: (input) => render('slots', input),
  renderRouletteAnimation: (input) => render('roulette', input),
  renderCoinflipAnimation: (input) => render('coinflip', input),
  renderDiceAnimation: (input) => render('dice', input),
};
