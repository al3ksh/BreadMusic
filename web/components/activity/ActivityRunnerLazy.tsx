'use client';

import dynamic from 'next/dynamic';

// The game is a third of the Activity's code, and most visits are only for the music.
const loadRunner = () => import('@/components/activity/ActivityRunnerGame').then((module) => module.ActivityRunnerGame);

/** Fetched once the player is up, so the game still opens at once, even when the connection has gone by then. */
export const fetchRunner = () => { void loadRunner().catch(() => undefined); };

export const ActivityRunnerGame = dynamic(() => loadRunner().catch(() => () => null), { ssr: false });
