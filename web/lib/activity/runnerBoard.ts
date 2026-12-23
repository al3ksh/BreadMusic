import type { ActivityRequestError } from './transport';

// The runner's leaderboard as the game sees it. The bot hands out a ticket with the seed of a run,
// plays the same run again from what was pressed and counts the points itself.

export type BoardScope = 'server' | 'world';

export type RunTicket = { run: string; seed: number };

export type RunToCount = {
  /** The beat of the stop it began at, or null for the very start. */
  from: number | null;
  inputs: number[];
  ticks: number;
  score: number;
  bread: string;
};

export type CountedRun = {
  score: number;
  bosses: number;
  /** This player's best on the board, with this run in it. */
  best: number;
  newBest: boolean;
  server: number | null;
  world: number;
  /** BREAD the run paid and what that makes, from bots that pay for runs. */
  earned?: number;
  balance?: number;
};

export type BoardRow = {
  rank: number;
  /** Null for somebody who keeps their name from other servers. */
  name: string | null;
  avatar: string | null;
  bread: string;
  score: number;
  bosses: number;
  me: boolean;
};

export type Standings = { rows: BoardRow[]; me: BoardRow | null; hidden: boolean; total: number };

export type RunnerBoardClient = {
  guildId: string | null;
  ticket: () => Promise<RunTicket>;
  submit: (ticket: RunTicket, run: RunToCount) => Promise<CountedRun>;
  standings: (scope: BoardScope) => Promise<Standings>;
  setHidden: (hidden: boolean) => Promise<{ hidden: boolean }>;
};

/** How a run fared with the bot: being counted, counted, turned down, or never answered. */
export type RunNews = { state: 'sending' } | ({ state: 'counted' } & CountedRun) | { state: 'refused' } | { state: 'unsent' };

type Fetch = <T>(path: string, options?: RequestInit) => Promise<T>;

const RETRY_AFTER_MS = [2_000, 6_000];
// Any other answer uses the ticket up, so asking again could only be told it is gone.
const BUSY = new Set([429, 503]);
const REFUSED = new Set([400, 409, 410, 413]);

const statusOf = (error: unknown) => (error as ActivityRequestError | null)?.status ?? 0;

export const isRefused = (error: unknown) => REFUSED.has(statusOf(error));

export function createRunnerBoard(fetchJson: Fetch, guildId: string | null): RunnerBoardClient {
  const send = <T>(path: string, method: 'POST' | 'PUT', body: unknown) => fetchJson<T>(path, { method, body: JSON.stringify(body) });

  return {
    guildId,
    async ticket() {
      const { run, seed } = await send<RunTicket>('/api/activity/game/run', 'POST', {});
      if (typeof run !== 'string' || !Number.isInteger(seed)) throw new Error('No ticket for a run');
      return { run, seed };
    },
    async submit(ticket, run) {
      for (let attempt = 0; ; attempt += 1) {
        try {
          return await send<CountedRun>('/api/activity/game/score', 'POST', { run: ticket.run, guildId, ...run });
        } catch (error) {
          if (!BUSY.has(statusOf(error)) || attempt >= RETRY_AFTER_MS.length) throw error;
          await new Promise((resolve) => window.setTimeout(resolve, RETRY_AFTER_MS[attempt]));
        }
      }
    },
    standings: (scope) => fetchJson<Standings>(`/api/activity/game/board?${new URLSearchParams({ scope, ...(scope === 'server' && guildId ? { guildId } : {}) })}`),
    setHidden: (hidden) => send<{ hidden: boolean }>('/api/activity/game/profile', 'PUT', { hidden }),
  };
}
