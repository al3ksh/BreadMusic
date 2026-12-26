import type { Page } from '@playwright/test';
import { json, mockApi } from './mockApi';

const startingConfig = {
  dashboardAccess: 'admin', modRoleId: null, modRoleName: null, djRoleId: null, djRoleName: null, voteSkipPercent: 0.5, openWithoutDJ: false,
  maxVolume: 100, defaultVolume: 50, autoplay: false, persistentQueue: false, preferredSource: null,
  playerTextChannelId: null, playerTextChannelName: null, stayInChannel: false, afkTimeout: 150_000,
  twentyFourSevenChannelId: null, twentyFourSevenChannelName: null, voiceChannelStatus: false, fairQueue: false, maxQueuedPerUser: 0,
  heistMole: false, tidyMessages: true, recapChannelId: null, recapChannelName: null, townChannelId: null, townChannelName: null,
};

/** The mocked dashboard, with roles, channels and settings which stay changed once saved. */
export async function mockSettings(page: Page, overrides: Record<string, unknown> = {}) {
  await mockApi(page);
  const server = {
    config: { ...startingConfig, ...overrides } as Record<string, unknown>,
    saves: [] as Record<string, unknown>[],
    refuse: null as string | null,
  };
  await page.route('**/api/guilds/*/roles', (route) => json(route, [
    { id: 'role-0', name: '@everyone', color: '#000000' }, { id: 'role-1', name: 'Regulars', color: '#99aab5' },
    { id: 'role-2', name: 'DJ', color: '#5a5494' }, { id: 'role-3', name: 'Moderators', color: '#2ecc71' },
  ]));
  await page.route('**/api/guilds/*/channels', (route) => json(route, [
    { id: 'text-1', name: 'general', type: 0 }, { id: 'text-2', name: 'music', type: 0 }, { id: 'text-3', name: 'games-and-bread', type: 0 },
    { id: 'voice-1', name: 'Lounge', type: 2 },
  ]));
  await page.route('**/api/guilds/*/config', (route) => {
    if (route.request().method() === 'GET') return json(route, server.config);
    if (server.refuse) return json(route, { error: server.refuse }, 500);
    const body = route.request().postDataJSON() as Record<string, unknown>;
    server.saves.push(body);
    server.config = { ...server.config, ...Object.fromEntries(Object.entries(body).map(([key, value]) => [key, value === '' ? null : value])) };
    return json(route, { success: true, config: server.config });
  });
  await page.route('**/api/guilds/*/history**', (route) => json(route, { items: [], page: 1, limit: 25, total: 0, totalPages: 0 }));
  // The badge of the dev server covers the Back button on phones.
  await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => {
    const style = document.createElement('style');
    style.textContent = 'nextjs-portal { display: none }';
    document.head.append(style);
  }));
  // The cookie notice sits over the bottom of the page on phones; these tests are not about it.
  await page.addInitScript(() => window.localStorage.setItem('bread_cookie_notice_v1', 'accepted'));
  return server;
}
