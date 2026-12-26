const API_URL = '';

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const url = path.startsWith('/api') ? `${API_URL}${path}` : `${API_URL}/api${path}`;
  const res = await fetch(url, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    ...options,
  });

  if (res.status === 401) {
    const body = await res.json().catch(() => ({})) as { reauth?: boolean; error?: string };
    if (typeof window !== 'undefined') {
      if (body.reauth) window.location.href = '/api/auth/discord';
      else if (!window.location.pathname.startsWith('/dashboard')) window.location.href = '/dashboard';
    }
    throw new Error(body.error || 'Unauthorized');
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw Object.assign(new Error(body.error || `Request failed: ${res.status}`), { status: res.status });
  }

  return res.json();
}

export interface DiscordUser {
  id: string;
  username: string;
  discriminator: string;
  avatar: string;
  global_name: string | null;
}

export interface GuildInfo {
  id: string;
  name: string;
  icon: string | null;
  permissions: number;
  member_count: number;
  bot_present: boolean;
  access_level: 'admin' | 'mod' | 'member';
  dashboard_access: 'admin' | 'mod' | 'members';
  can_access: boolean;
  can_invite: boolean;
}

export interface DashboardCapabilities {
  accessLevel: 'admin' | 'mod' | 'member';
  dashboardAccess: 'admin' | 'mod' | 'members';
  canAccess: boolean;
  canView: boolean;
  canControlPlayer: boolean;
  canQueue: boolean;
  canUpload: boolean;
  canManageConfig: boolean;
  canManageEconomy: boolean;
  canUseRemoteControl: boolean;
  maxVolume: number;
}

export interface GuildConfig {
  preferredSource: string | null;
  djRoleId: string | null;
  djRoleName: string | null;
  modRoleId: string | null;
  modRoleName: string | null;
  playerTextChannelId: string | null;
  playerTextChannelName: string | null;
  maxVolume: number;
  voteSkipPercent: number;
  stayInChannel: boolean;
  afkTimeout: number;
  persistentQueue: boolean;
  twentyFourSevenChannelId: string | null;
  twentyFourSevenChannelName: string | null;
  defaultVolume: number;
  autoplay: boolean;
  deezer?: DeezerStatus;
  activityControl: 'inherit' | 'admin' | 'mod' | 'dj' | 'members';
  voiceChannelStatus: boolean;
  openWithoutDJ: boolean;
  fairQueue: boolean;
  maxQueuedPerUser: number;
  heistMole: boolean;
  /** Missing when the API is older than the setting. */
  tidyMessages?: boolean;
  recapChannelId: string | null;
  recapChannelName: string | null;
  /** Missing when the API is older than the setting. */
  townChannelId?: string | null;
  townChannelName?: string | null;
  dashboardAccess: 'admin' | 'mod' | 'members';
}

export interface DeezerStatus {
  available: boolean;
  retryAt: number | null;
}

export interface AutoplayNextTrack {
  title: string;
  author: string;
  uri: string;
  duration: number;
  artwork?: string | null;
  source: string | null;
}

export type AutoplayFeedback = 'like' | 'dislike' | null;

export interface HistoryEntry {
  id: string;
  playedAt: number;
  autoplay: boolean;
  track: {
    title: string;
    author: string;
    uri: string;
    duration: number;
    artwork: string | null;
    source: string | null;
  };
  requester: {
    userId: string;
    username: string;
    displayName: string;
    avatar: string | null;
  } | null;
}

export interface HistoryPage {
  items: HistoryEntry[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface LyricsResult {
  id: number | null;
  title: string;
  artist: string;
  album: string | null;
  duration: number;
  instrumental: boolean;
  plainLyrics: string;
  syncedLyrics: string;
  provider: string;
}

export interface SoundState {
  preset: string | null;
  eq: number[];
  speed: number;
  pitch: number;
}

export interface PlayerStatus {
  connected: boolean;
  playing: boolean;
  paused: boolean;
  voiceChannelId: string | null;
  voiceChannelName: string | null;
  currentTrack: {
    title: string;
    author: string;
    uri: string;
    duration: number;
    position: number;
    seekable: boolean;
    artwork?: string;
    requester: string;
    requesterAvatar?: string | null;
    isStream?: boolean;
    nowPlaying?: string | null;
  } | null;
  queueLength: number;
  repeatMode: string;
  volume: number;
  filters: string | null;
  // How fast the song moves against real time: 1.2 with nightcore, below 1 when slowed.
  speed?: number;
  sound?: SoundState;
  autoplay: boolean;
  autoplayNext?: AutoplayNextTrack | null;
  autoplayFeedback?: AutoplayFeedback;
  autoplayRateable?: boolean;
  // The viewer's own library Liked list, separate from the autoplay thumbs.
  liked?: boolean;
  likeable?: boolean;
  likeKind?: 'track' | 'station';
  voteSkip: {
    votes: number;
    requiredVotes: number;
  } | null;
  sessionHistory: {
    title: string;
    author: string;
    uri: string;
    duration: number;
    artwork?: string;
    isStream?: boolean;
  }[];
}

export interface GuildHealth {
  api: {
    ok: boolean;
    timestamp: number;
  };
  discord: {
    ok: boolean;
    wsStatusCode: number | null;
    ping: number | null;
  };
  lavalink: {
    ok: boolean;
    connectedNodes: number;
    totalNodes: number;
  };
  player: {
    exists: boolean;
    connected: boolean;
  };
  playerMessageChannel: {
    configured: boolean;
    channelId: string | null;
    channelName: string | null;
    sendable: boolean | null;
  };
}

export interface GuildInsightsTrack {
  rank: number;
  key: string;
  title: string;
  author: string;
  uri: string;
  duration: number;
  artwork: string | null;
  count: number;
  lastPlayedAt: number | null;
}

export interface GuildInsightsUser {
  rank: number;
  userId: string;
  username: string;
  displayName: string;
  avatar: string | null;
  count: number;
  lastPlayedAt: number | null;
}

export type GuildInsightsRange = '24h' | '7d' | 'all';

export interface GuildInsightsTrendPoint {
  dateKey: string;
  label: string;
  count: number;
}

export interface GuildInsights {
  range: GuildInsightsRange;
  summary: {
    totalPlays: number;
    uniqueTracks: number;
    uniqueUsers: number;
    lastPlayAt: number | null;
  };
  topTracks: GuildInsightsTrack[];
  topUsers: GuildInsightsUser[];
  trend14d: GuildInsightsTrendPoint[];
}

export interface EconomyLeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  displayName: string;
  avatar: string | null;
  balance: number;
}

export interface EconomyPlayer {
  userId: string;
  username: string;
  displayName: string;
  avatar: string | null;
  /** Everything they own, with what is in the bank. */
  balance: number;
  saved: number;
  /** How much of it is from today. */
  today: number;
  servers: string[];
}

export interface QueueTrack {
  title: string;
  author: string;
  uri: string;
  duration: number;
  requester: string;
  artwork?: string;
  source?: string | null;
  seekable?: boolean;
  isStream?: boolean;
}

export interface BotStats {
  guilds: number;
  users: number;
  players: number;
  uptime: string;
}

export interface BotInfo {
  id: string;
  name: string;
  displayName: string;
  avatar: string | null;
  clientId: string;
}

export function formatDuration(ms: number): string {
  if (!ms || ms <= 0) return '0:00';
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

// Live streams have no end, so they read Live instead of a length.
export function formatTrackLength(track: { duration: number; isStream?: boolean }): string {
  return track.isStream ? 'Live' : formatDuration(track.duration);
}

export function formatTrackCount(count: number): string {
  return `${count.toLocaleString()} ${count === 1 ? 'track' : 'tracks'}`;
}

export function formatNumber(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

export const DISCORD_CDN = 'https://cdn.discordapp.com';

export function getGuildIcon(guild: GuildInfo): string {
  if (guild.icon) {
    return `${DISCORD_CDN}/icons/${guild.id}/${guild.icon}.png?size=128`;
  }
  return '';
}

export function getUserAvatar(user: DiscordUser): string {
  if (user.avatar) {
    return `${DISCORD_CDN}/avatars/${user.id}/${user.avatar}.png?size=128`;
  }
  const discriminator = parseInt(user.discriminator) || 0;
  const index = discriminator % 5;
  return `${DISCORD_CDN}/embed/avatars/${index}.png?size=128`;
}

export function getUserAvatarUrl(userId: string, avatar: string): string {
  if (avatar) {
    return `${DISCORD_CDN}/avatars/${userId}/${avatar}.png?size=64`;
  }
  return `${DISCORD_CDN}/embed/avatars/0.png?size=64`;
}
