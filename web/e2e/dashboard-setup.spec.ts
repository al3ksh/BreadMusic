import { expect, test, type Page } from '@playwright/test';
import { guildId, mockApi } from './mockApi';
import { mockSettings } from './setupServer';

const guide = `/dashboard/${guildId}?view=setup`;
const question = (page: Page, name: string) => page.getByRole('heading', { name, level: 3 });
const pick = async (page: Page, field: string, option: string) => {
  await page.getByRole('combobox', { name: field }).click();
  await page.getByRole('option', { name: option, exact: true }).click();
};

test('answers six questions and the server ends up with exactly those settings', async ({ page }) => {
  const server = await mockSettings(page);
  await page.goto(`/dashboard/${guildId}`);
  await page.getByRole('region', { name: 'Set up Bread for this server' }).getByRole('button', { name: 'Start' }).click();
  await expect(page).toHaveURL(/view=setup/);

  await expect(question(page, 'Who controls the music?')).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Everybody listening' })).toBeChecked();
  await page.getByRole('radio', { name: 'People with a DJ role' }).check();
  await expect(page.getByRole('combobox', { name: 'DJ role' })).toHaveText('DJ');
  await page.getByRole('slider', { name: 'Listeners who have to agree on a skip' }).fill('80');
  await expect(page.getByText('a skip takes 4 votes')).toBeVisible();
  await page.getByRole('button', { name: 'Save and continue' }).click();

  await expect(question(page, 'Where should Bread show what is playing?')).toBeFocused();
  await page.getByRole('radio', { name: 'Always in one channel' }).check();
  await expect(page.getByText('the message goes to #music')).toBeVisible();
  await page.getByRole('button', { name: 'Save and continue' }).click();

  await page.getByRole('radio', { name: 'Keeps going' }).check();
  await page.getByRole('radio', { name: 'Stays in the channel' }).check();
  await expect(page.getByText('Bread plays on even when the room is empty')).toBeVisible();
  await page.getByRole('button', { name: 'Save and continue' }).click();

  await page.getByRole('slider', { name: 'Starting volume' }).fill('70');
  await page.getByRole('radio', { name: '150%' }).check();
  await page.getByRole('button', { name: 'Save and continue' }).click();

  await pick(page, 'Monthly recap channel', '#general');
  await pick(page, 'The Daily Crumb channel', '#games-and-bread');
  await page.getByRole('button', { name: 'Save and continue' }).click();

  await page.getByRole('radio', { name: 'Administrators and moderators' }).check();
  await expect(page.getByRole('combobox', { name: 'Moderator role' })).toHaveText('Moderators');
  await page.getByRole('button', { name: 'Save and finish' }).click();

  await expect(question(page, 'Bread is ready to play')).toBeVisible();
  await expect(page.getByText('Starts at 70%, never above 150%')).toBeVisible();
  await expect(page.getByText('Recap in #general, The Daily Crumb in #games-and-bread')).toBeVisible();
  expect(server.saves).toEqual([
    { djRoleId: 'role-2', voteSkipPercent: 0.8 },
    { playerTextChannelId: 'text-2' },
    { autoplay: true, stayInChannel: true },
    { defaultVolume: 70, maxVolume: 150 },
    { recapChannelId: 'text-1', townChannelId: 'text-3' },
    { dashboardAccess: 'mod', modRoleId: 'role-3' },
  ]);

  // The settings page agrees, has nothing left to save, and no longer invites.
  await page.getByRole('button', { name: 'All settings' }).click();
  await expect(page.getByRole('combobox', { name: 'Town Channel' })).toHaveText('#games-and-bread');
  await expect(page.getByTestId('unsaved-bar')).toHaveAttribute('data-open', 'false');
  await expect(page.getByRole('region', { name: 'Set up Bread for this server' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Go through it again' })).toBeVisible();
});

test('skipping changes nothing, and Back returns to what was picked', async ({ page }) => {
  const server = await mockSettings(page, { djRoleId: 'role-2' });
  await page.goto(guide);
  await page.getByRole('radio', { name: 'Everybody listening' }).check();
  await page.getByRole('button', { name: 'Skip' }).click();

  await page.getByRole('radio', { name: 'Nowhere' }).check();
  await page.getByRole('button', { name: 'Save and continue' }).click();
  await expect(question(page, 'What happens when the queue runs out?')).toBeVisible();
  await page.getByRole('button', { name: 'Back', exact: true }).last().click();
  await expect(page.getByRole('radio', { name: 'Nowhere' })).toBeChecked();
  await page.getByRole('button', { name: 'Back', exact: true }).last().click();
  // The skipped answer is gone, the server's own is back.
  await expect(page.getByRole('radio', { name: 'People with a DJ role' })).toBeChecked();

  await page.getByRole('radio', { name: 'Everybody listening' }).check();
  await page.getByRole('button', { name: 'Save and continue' }).click();
  await expect(question(page, 'Where should Bread show what is playing?')).toBeVisible();
  // An empty string is what clears a role; the API ignores null.
  expect(server.saves).toEqual([{ playerTextChannelId: 'disabled' }, { djRoleId: '' }]);
});

test('leaving in the middle keeps the place and the answer', async ({ page }) => {
  const server = await mockSettings(page);
  await page.goto(guide);
  for (let step = 0; step < 3; step += 1) await page.getByRole('button', { name: 'Skip' }).click();
  await page.getByRole('radio', { name: '200%' }).check();
  await page.goto(`/dashboard/${guildId}`);
  await expect(page.getByText('You stopped at question 4 of 6.')).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(question(page, 'How loud can it get?')).toBeVisible();
  await expect(page.getByRole('radio', { name: '200%' })).toBeChecked();
  expect(server.saves).toEqual([]);
});

test('a refused save says why and stays on the question', async ({ page }) => {
  const server = await mockSettings(page);
  server.refuse = 'Bread cannot post in that channel';
  await page.goto(guide);
  await page.getByRole('radio', { name: 'People with a DJ role' }).check();
  await page.getByRole('button', { name: 'Save and continue' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Not saved. Bread cannot post in that channel' })).toBeVisible();
  await expect(question(page, 'Who controls the music?')).toBeVisible();
  server.refuse = null;
  await page.getByRole('button', { name: 'Save and continue' }).click();
  await expect(question(page, 'Where should Bread show what is playing?')).toBeVisible();
});

test('an invitation waved off stays away, and the guide is still there', async ({ page }) => {
  await mockSettings(page);
  await page.goto(`/dashboard/${guildId}`);
  const invitation = page.getByRole('region', { name: 'Set up Bread for this server' });
  await invitation.getByRole('button', { name: 'Not now' }).click();
  await expect(invitation).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Start' })).toBeVisible();
  await expect(invitation).toHaveCount(0);
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(question(page, 'Who controls the music?')).toBeVisible();
});

test('a server without the town channel is not asked about it', async ({ page }) => {
  await mockSettings(page, { townChannelId: undefined, townChannelName: undefined });
  await page.addInitScript((key) => localStorage.setItem(key, '{"step":4}'), `bread-setup-${guildId}`);
  await page.goto(guide);
  await expect(page.getByRole('combobox', { name: 'Monthly recap channel' })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'The Daily Crumb channel' })).toHaveCount(0);
});

test('people who cannot change settings get no guide', async ({ page, isMobile }) => {
  await mockApi(page, { canControlPlayer: false });
  await page.goto(guide);
  await expect(page.getByRole('heading', { level: 2 }).first()).toBeVisible();
  await expect(question(page, 'Who controls the music?')).toHaveCount(0);
  if (isMobile) await page.getByRole('button', { name: 'Open menu' }).click();
  await expect(page.getByRole('button', { name: 'History', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Setup guide' })).toHaveCount(0);
});

test('the pictures play, and hold still when motion is reduced', async ({ page }) => {
  await mockSettings(page);
  await page.goto(guide);
  const stage = page.getByTestId('setup-stage');
  await expect(stage).toHaveAttribute('data-motion', 'playing');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(stage).toHaveAttribute('data-motion', 'still');
  const states = await stage.evaluate((svg) => svg.getAnimations({ subtree: true }).map((animation) => animation.playState));
  expect(states.length).toBeGreaterThan(0);
  expect(new Set(states)).toEqual(new Set(['paused']));
});
