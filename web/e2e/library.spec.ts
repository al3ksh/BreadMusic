import { expect, test, type Page, type Route } from '@playwright/test';

const current = {
  title: 'Digital Love',
  author: 'Daft Punk',
  uri: 'https://www.youtube.com/watch?v=current',
  duration: 301_000,
  position: 42_000,
  requester: 'tester',
  seekable: true,
  isStream: false,
};

type Entry = { key: string; title: string; author: string; uri: string; duration: number; artwork: null };
type Playlist = { id: string; name: string; tracks: Entry[]; shareCode?: string | null };

const entry = (key: string, title: string): Entry => ({ key, title, author: 'Bread Band', uri: `https://www.youtube.com/watch?v=${key}`, duration: 200_000, artwork: null });

// What the search in the open playlist finds.
const found = [entry('id:s1', 'Slow morning'), entry('id:s2', 'Fresh crust')];

function json(route: Route, body: unknown, statusCode = 200) {
  return route.fulfill({ status: statusCode, contentType: 'application/json', body: JSON.stringify(body) });
}

async function mockLibraryApi(page: Page) {
  const state = {
    liked: [entry('id:fav', 'Favourite')],
    playlists: [{ id: 'pl-1', name: 'Road trip', tracks: [entry('id:r1', 'Highway'), entry('id:r2', 'Night drive')] }] as Playlist[],
    played: [] as { playlistId: string; shuffle: boolean }[],
    imported: [] as string[],
    removed: null as { entry: Entry; index: number } | null,
    dislikes: {
      artists: [{ artistKey: 'nickelback', author: 'Nickelback', tracks: 0 }],
      tracks: [
        { key: 'id:d1', title: 'Barbie Girl', author: 'Aqua', artistKey: 'aqua', duration: 197_000, artwork: null, at: 2 },
        { key: 'id:d2', title: 'Crazy Frog', author: 'Crazy Frog', artistKey: 'crazy frog', duration: 170_000, artwork: null, at: 1 },
      ],
    },
  };
  const summary = (playlist: Playlist) => ({
    id: playlist.id,
    name: playlist.name,
    trackCount: playlist.tracks.length,
    duration: playlist.tracks.reduce((total, track) => total + track.duration, 0),
    artwork: null,
    updatedAt: 1,
    shareCode: playlist.shareCode ?? null,
  });
  const snapshot = () => ({ liked: state.liked, playlists: state.playlists.map(summary), limits: { liked: 500, playlists: 50, tracks: 500, name: 60 } });
  const status = {
    connected: true, playing: true, paused: false, voiceChannelId: 'voice-1', voiceChannelName: 'General', currentTrack: current,
    queueLength: 0, repeatMode: 'off', volume: 80, filters: null, autoplay: false, voteSkip: null, sessionHistory: [],
  };
  const access = {
    accessLevel: 'member', dashboardAccess: 'members', canAccess: true, canView: true, canControlPlayer: false,
    canQueue: true, canUpload: false, canManageConfig: false, canManageEconomy: false, canUseRemoteControl: false, maxVolume: 100,
  };

  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const body = request.method() === 'POST' ? (request.postDataJSON() ?? {}) : {};
    const library = path.match(/\/guilds\/[^/]+\/library(\/.*)?$/);
    if (library) {
      const rest = library[1] ?? '';
      if (rest === '') return json(route, snapshot());
      if (rest === '/dislikes') return json(route, state.dislikes);
      if (rest === '/dislikes/remove') {
        state.dislikes.tracks = state.dislikes.tracks.filter((track) => track.key !== body.key);
        return json(route, state.dislikes);
      }
      if (rest === '/dislikes/block') {
        state.dislikes.artists.push({ artistKey: body.artistKey, author: body.author, tracks: 1 });
        return json(route, state.dislikes);
      }
      if (rest === '/dislikes/unblock') {
        state.dislikes.artists = state.dislikes.artists.filter((artist) => artist.artistKey !== body.artistKey);
        state.dislikes.tracks = state.dislikes.tracks.filter((track) => track.artistKey !== body.artistKey);
        return json(route, state.dislikes);
      }
      if (rest === '/import') {
        state.imported.push(body.url);
        const playlist = { id: 'pl-2', name: 'Imported mix', tracks: [entry('id:i1', 'Imported one')] };
        state.playlists.unshift(playlist);
        return json(route, { success: true, playlist: summary(playlist), added: 1, skipped: 0 });
      }
      if (rest === '/playlists') {
        const playlist = { id: 'pl-3', name: body.name, tracks: body.from === 'empty' ? [] : [entry('id:now', current.title)] };
        state.playlists.unshift(playlist);
        return json(route, { success: true, playlist: summary(playlist), added: playlist.tracks.length, skipped: 0 });
      }
      const match = rest.match(/^\/playlists\/([^/]+)(?:\/(add|remove|restore|move|rename|delete|share))?$/);
      const playlist = match && state.playlists.find((item) => item.id === match[1]);
      if (match && playlist) {
        if (match[2] === 'add') {
          const added = body.from === 'uri' ? found.find((track) => track.uri === body.uri)! : entry('id:now', current.title);
          playlist.tracks.push(added);
          return json(route, { success: true, playlist: summary(playlist), added: 1, skipped: 0 });
        }
        if (match[2] === 'remove') {
          const [gone] = playlist.tracks.splice(body.index, 1);
          state.removed = { entry: gone, index: body.index };
          return json(route, { success: true, playlist });
        }
        if (match[2] === 'restore' && state.removed) {
          playlist.tracks.splice(state.removed.index, 0, state.removed.entry);
          return json(route, { success: true, playlist });
        }
        if (match[2] === 'move') {
          const moved = playlist.tracks.find((track) => track.key === body.key)!;
          playlist.tracks = playlist.tracks.filter((track) => track !== moved);
          playlist.tracks.splice(body.to, 0, moved);
          return json(route, { success: true, playlist });
        }
        if (match[2] === 'rename') {
          playlist.name = body.name;
          return json(route, { success: true, playlist: summary(playlist) });
        }
        if (match[2] === 'share') {
          playlist.shareCode = body.enabled === false ? null : 'BRD2345K';
          return json(route, { success: true, playlist: summary(playlist), code: playlist.shareCode });
        }
        if (match[2] === 'delete') {
          state.playlists = state.playlists.filter((item) => item !== playlist);
          return json(route, { success: true });
        }
        return json(route, playlist);
      }
      return json(route, { error: 'Playlist not found.' }, 404);
    }
    if (path.endsWith('/player/search')) return json(route, { tracks: found, playlist: null });
    if (request.method() === 'POST' && path.endsWith('/player/library')) {
      state.played.push(body);
      return json(route, { success: true, title: 'Road trip', count: 2, mode: 'queue' });
    }
    if (path === '/api/me') return json(route, { id: 'user-1', username: 'tester', discriminator: '0001', avatar: '', global_name: 'Tester' });
    if (path === '/api/activity/config') return json(route, { enabled: true, clientId: 'test-client-id' });
    if (path === '/api/activity/token') return json(route, { access_token: 'test-activity-token' });
    if (path.endsWith('/access')) return json(route, access);
    if (path.endsWith('/status')) return json(route, status);
    if (path.endsWith('/queue')) return json(route, { current, tracks: [], total: 0, page: 0, totalPages: 0, revision: 'rev-1' });
    return json(route, {});
  });
  // Keep the event stream open so the player stays online.
  await page.route('**/api/guilds/*/player/events?*', () => {});
  return state;
}

async function openActivity(page: Page) {
  await page.addInitScript(() => {
    window.__BREAD_TEST_ACTIVITY_SDK__ = {
      guildId: '123456789012345678',
      channelId: 'voice-1',
      ready: async () => undefined,
      commands: {
        authorize: async () => ({ code: 'test-code' }),
        authenticate: async () => ({ access_token: 'test-activity-token' }),
        openExternalLink: async () => ({ opened: true }),
        setActivity: async (options) => options.activity,
      },
    };
  });
  await page.setContent('<iframe title="Bread Activity" src="http://127.0.0.1:3100/activity?frame_id=test&instance_id=test&platform=desktop" style="width:100%;height:100vh;border:0"></iframe>');
  const activity = page.frameLocator('iframe[title="Bread Activity"]');
  await expect(activity.getByText('Music Activity')).toBeVisible({ timeout: 30_000 });
  return activity;
}

test('listeners play, import and curate their own library', async ({ page }) => {
  const state = await mockLibraryApi(page);
  const activity = await openActivity(page);

  await activity.getByRole('button', { name: 'Library', exact: true }).click();
  const panel = activity.getByRole('complementary', { name: 'library panel' });
  await expect(panel.getByText('Your Liked tracks and playlists')).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Open Liked' })).toContainText('1 track');

  await panel.getByRole('button', { name: 'Shuffle Road trip' }).click();
  await expect.poll(() => state.played.at(-1)).toEqual({ playlistId: 'pl-1', shuffle: true });

  await panel.getByRole('button', { name: 'Import a playlist' }).click();
  await panel.getByRole('textbox', { name: 'Playlist link or share code to import' }).fill('https://open.spotify.com/playlist/abc');
  await panel.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(panel.getByRole('button', { name: 'Open Imported mix' })).toBeVisible();
  expect(state.imported).toEqual(['https://open.spotify.com/playlist/abc']);

  await panel.getByRole('button', { name: 'Save the queue as a playlist' }).click();
  await panel.getByRole('textbox', { name: 'New playlist name' }).fill('Tonight');
  await panel.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(panel.getByRole('button', { name: 'Open Tonight' })).toBeVisible();

  await panel.getByRole('button', { name: 'Open Road trip' }).click();
  await expect(panel.getByText('Night drive')).toBeVisible();
  await panel.getByRole('button', { name: 'More options for Highway' }).click();
  await activity.getByRole('menuitem', { name: 'Remove from playlist' }).click();
  await expect(panel.getByRole('button', { name: 'More options for Highway' })).toHaveCount(0);
  await expect(panel.getByText('1 track', { exact: true })).toBeVisible();

  const more = panel.getByRole('button', { name: 'More options for Road trip' });
  await more.click();
  await activity.getByRole('menuitem', { name: 'Share', exact: true }).click();
  const share = panel.getByRole('group', { name: 'Share code' });
  await expect(share.locator('code')).toHaveText('BRD2345K');
  await expect(share.getByRole('button', { name: 'Copy share code' })).toBeVisible();
  await more.click();
  await activity.getByRole('menuitem', { name: 'Stop sharing' }).click();
  await expect(share).toHaveCount(0);

  await more.click();
  await activity.getByRole('menuitem', { name: 'Delete playlist' }).click();
  await activity.getByRole('menuitem', { name: 'Click again to delete' }).click();
  await expect(panel.getByRole('button', { name: 'Open Liked' })).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Open Road trip' })).toHaveCount(0);
});

test('a playlist starts empty and fills up from the search inside it', async ({ page }) => {
  const state = await mockLibraryApi(page);
  const activity = await openActivity(page);

  await activity.getByRole('button', { name: 'Library', exact: true }).click();
  const panel = activity.getByRole('complementary', { name: 'library panel' });
  await panel.getByRole('button', { name: 'New playlist' }).click();
  await panel.getByRole('textbox', { name: 'New playlist name' }).fill('Sunday');
  await panel.getByRole('button', { name: 'Create' }).click();

  await expect(panel.getByRole('heading', { name: 'Sunday' })).toBeVisible();
  await expect(panel.getByText('No songs yet')).toBeVisible();
  const search = panel.getByRole('textbox', { name: 'Search for songs to add' });
  await expect(search).toBeFocused();
  await search.fill('morning');
  await panel.getByRole('button', { name: 'Add Slow morning' }).click();
  await expect(panel.getByRole('button', { name: 'Slow morning is in this playlist' })).toBeDisabled();

  // The search stays open, so the next song is one click away.
  await panel.getByRole('button', { name: 'Add Fresh crust' }).click();
  await expect(panel.getByText('2 tracks', { exact: true })).toBeVisible();
  expect(state.playlists[0].tracks.map((track) => track.title)).toEqual(['Slow morning', 'Fresh crust']);
  expect(state.played).toEqual([]);

  await panel.getByRole('button', { name: 'Close search' }).click();
  await expect(panel.getByRole('listitem')).toHaveCount(2);
});

test('a playlist can be renamed, reordered, and a removed track comes back', async ({ page }) => {
  const state = await mockLibraryApi(page);
  const activity = await openActivity(page);
  const titles = () => state.playlists[0].tracks.map((track) => track.title);

  await activity.getByRole('button', { name: 'Library', exact: true }).click();
  const panel = activity.getByRole('complementary', { name: 'library panel' });
  await panel.getByRole('button', { name: 'Open Road trip' }).click();
  await expect(panel.getByText('7 min')).toBeVisible();

  await panel.getByRole('button', { name: 'More options for Road trip' }).click();
  await activity.getByRole('menuitem', { name: 'Rename' }).click();
  await panel.getByRole('textbox', { name: 'Playlist name' }).fill('Late road');
  await panel.getByRole('textbox', { name: 'Playlist name' }).press('Enter');
  await expect(panel.getByText('Late road', { exact: true })).toBeVisible();

  await panel.getByRole('button', { name: 'More options for Night drive' }).click();
  await activity.getByRole('menuitem', { name: 'Move up' }).click();
  await expect(activity.getByRole('menu')).toHaveCount(0);
  await expect.poll(titles).toEqual(['Night drive', 'Highway']);
  await expect(panel.locator('.activity-playlist-row').first()).toContainText('Night drive');

  await panel.getByRole('button', { name: 'More options for Night drive' }).click();
  await activity.getByRole('menuitem', { name: 'Remove from playlist' }).click();
  await expect(panel.locator('.activity-playlist-row')).toHaveCount(1);
  await panel.getByRole('button', { name: 'Undo' }).click();
  await expect(panel.locator('.activity-playlist-row').first()).toContainText('Night drive');
  await expect(panel.getByRole('button', { name: 'Undo' })).toHaveCount(0);

  await panel.getByRole('button', { name: 'More options for Night drive' }).click();
  await activity.getByRole('menuitem', { name: 'Queue from here' }).click();
  await expect.poll(() => state.played.at(-1)).toEqual({ playlistId: 'pl-1', shuffle: false, fromKey: 'id:r2' });

  // Deleting from the list asks once more, in the menu itself.
  await panel.getByRole('button', { name: 'Back to library' }).click();
  await panel.getByRole('button', { name: 'Open Late road' }).click({ button: 'right' });
  await activity.getByRole('menuitem', { name: 'Delete playlist' }).click();
  await activity.getByRole('menuitem', { name: 'Click again to delete' }).click();
  await expect(panel.getByRole('button', { name: 'Open Late road' })).toHaveCount(0);
});

test('the Disliked list blocks, unblocks and undoes dislikes', async ({ page }) => {
  const state = await mockLibraryApi(page);
  const activity = await openActivity(page);

  await activity.getByRole('button', { name: 'Library', exact: true }).click();
  const panel = activity.getByRole('complementary', { name: 'library panel' });
  await expect(panel.getByRole('button', { name: 'Open Disliked' })).toContainText('2 tracks - 1 blocked artist');
  await panel.getByRole('button', { name: 'Open Disliked' }).click();

  const blocked = panel.getByRole('region', { name: 'Blocked artists' });
  await expect(blocked.getByText('Nickelback')).toBeVisible();

  await panel.getByRole('button', { name: 'Block Aqua', exact: true }).click();
  await expect(blocked.getByText('Aqua')).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Block Aqua', exact: true })).toHaveCount(0);

  await panel.getByRole('button', { name: 'Unblock Aqua' }).click();
  await expect(panel.getByText('Barbie Girl')).toHaveCount(0);
  expect(state.dislikes.artists.map((artist) => artist.author)).toEqual(['Nickelback']);

  await panel.getByRole('button', { name: 'Undo dislike of Crazy Frog' }).click();
  await expect(panel.getByRole('region', { name: 'Disliked tracks' })).toHaveCount(0);
});
