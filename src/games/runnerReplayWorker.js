// @ts-check
const { parentPort, workerData } = require('node:worker_threads');
const { replay } = require('./runnerReplayBundle');

parentPort.postMessage(replay(workerData.seed, workerData.record));
