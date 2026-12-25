// @ts-check
// What went wrong and when. Every incident is one message to the owner: it opens as trouble and is edited into the
// all-clear. An outage that took Discord down with it is told about once Bread is back.

const DAY = 24 * 60 * 60 * 1000;
const LOG_LIMIT = 60;
const LOG_DAYS = 30;
const DEFAULT_THRESHOLD = 3;

/**
 * @typedef {{ channelId: string, messageId: string }} Sent
 * @typedef {{ key: string, startedAt: number, endedAt: number | null, detail: string, sent: Sent | null, times: number, untold?: boolean }} Incident
 */

/**
 * @param {object} options
 * @param {{ get: (key: string, fallback?: any) => any, set: (key: string, value: any) => any }} options.store
 * @param {(incident: Incident, about: { week: number }) => Promise<Sent>} options.send
 * @param {(incident: Incident, about: { week: number }) => Promise<void>} options.edit
 * @param {() => number} [options.now]
 * @param {(message: string) => void} [options.logger]
 */
function createIncidents({ store, send, edit, now = Date.now, logger = console.warn }) {
  /** @type {Map<string, { count: number, since: number }>} */
  const streaks = new Map();
  let busy = Promise.resolve();
  /** Incidents that could not be sent, so the log says it once and not every half a minute. */
  const complained = new Set();

  /** @returns {Record<string, Incident>} */
  const open = () => store.get('open') ?? {};
  /** @returns {Incident[]} Newest last. */
  const log = () => store.get('log') ?? [];
  const quietUntil = () => {
    const until = store.get('quietUntil') ?? 0;
    return until > now() ? until : 0;
  };
  const about = (incident) => ({
    week: log().filter((one) => one.key === incident.key && one.startedAt !== incident.startedAt && one.startedAt > now() - 7 * DAY).length + 1,
  });

  function keep(incident) {
    const fresh = log().filter((one) => one !== incident && (one.endedAt ?? one.startedAt) > now() - LOG_DAYS * DAY);
    store.set('log', [...fresh, incident].slice(-LOG_LIMIT));
  }

  async function deliver(incident, act) {
    try {
      await act();
      complained.delete(incident.key);
      return true;
    } catch (error) {
      if (!complained.has(incident.key)) logger(`[Alerts] Could not tell the owner about "${incident.key}": ${error?.message ?? error}`);
      complained.add(incident.key);
      return false;
    }
  }

  async function announce(incident) {
    if (incident.sent || quietUntil()) return;
    await deliver(incident, async () => { incident.sent = await send(incident, about(incident)); });
  }

  // Ended, but the owner has not seen the end: kept until a message gets through.
  async function finish(incident) {
    if (!incident.sent && quietUntil()) return true;
    return deliver(incident, async () => {
      if (!incident.sent) {
        incident.sent = await send(incident, about(incident));
        return;
      }
      try {
        await edit(incident, about(incident));
      } catch (error) {
        // The owner deleted the message, so there is nothing left to correct.
        if (error?.code !== 10008) throw error;
      }
    });
  }

  // One at a time, or two checks could each send the same incident.
  function inTurn(work) {
    const next = busy.then(work);
    busy = next.then(() => {}, () => {});
    return next;
  }

  async function close(incident) {
    incident.untold = !(await finish(incident));
    keep(incident);
  }

  return {
    fail: (key, detail = '', { threshold = DEFAULT_THRESHOLD } = {}) => inTurn(async () => {
      const incidents = open();
      const current = incidents[key];
      if (current) {
        if (detail) current.detail = detail;
        await announce(current);
        store.set('open', incidents);
        return;
      }
      const streak = streaks.get(key) ?? { count: 0, since: now() };
      streak.count += 1;
      streaks.set(key, streak);
      if (streak.count < threshold) return;
      streaks.delete(key);
      const incident = { key, startedAt: streak.since, endedAt: null, detail, sent: null, times: 1 };
      incidents[key] = incident;
      await announce(incident);
      store.set('open', incidents);
    }),
    ok: (key) => inTurn(async () => {
      streaks.delete(key);
      const incidents = open();
      const incident = incidents[key];
      if (!incident) return;
      delete incidents[key];
      store.set('open', incidents);
      incident.endedAt = now();
      await close(incident);
    }),
    /** Something that is over by the time anybody can say it. A repeat within `joinMs` counts up on the same message. */
    note: (key, { startedAt, detail = '', joinMs = 0 }) => inTurn(async () => {
      const last = log().filter((one) => one.key === key).at(-1);
      const joined = last?.sent && last.endedAt && startedAt - last.endedAt < joinMs ? last : null;
      const incident = joined ?? { key, startedAt, endedAt: null, detail, sent: null, times: 0 };
      incident.times += 1;
      incident.endedAt = now();
      if (detail) incident.detail = detail;
      await close(incident);
    }),
    /** Tries again with everything the owner has not heard the end of. */
    retry: () => inTurn(async () => {
      for (const incident of log().filter((one) => one.untold)) {
        incident.untold = !(await finish(incident));
        if (!incident.untold) keep(incident);
      }
    }),
    quiet(ms) {
      store.set('quietUntil', ms > 0 ? now() + ms : 0);
      return quietUntil();
    },
    quietUntil,
    find: (messageId) => [...Object.values(open()), ...log()].find((one) => one.sent?.messageId === messageId) ?? null,
    current: () => Object.values(open()),
    last: () => log().at(-1) ?? null,
    about,
  };
}

module.exports = { createIncidents };
