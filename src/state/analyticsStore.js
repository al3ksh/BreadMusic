// @ts-check
const { SqliteRowStore } = require('./sqliteStore');
const { normalizeSourceName } = require('../music/sourceNames');
const { originOf } = require('../music/trackOrigin');
const { withoutTopic } = require('../utils/trackTitles');

const analyticsStore = new SqliteRowStore('analytics.json', {});

const MAX_TRACKS_PER_GUILD = 1200;
const MAX_USERS_PER_GUILD = 1200;
const MAX_EVENTS_PER_GUILD = 40_000;
const EVENT_RETENTION_DAYS = 35;
const TREND_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_LIMIT = 5;
const MAX_LIMIT = 25;
const RANGE_ALL = 'all';
const RANGE_24H = '24h';
const RANGE_7D = '7d';
const RANGE_CHOICES = new Set([RANGE_ALL, RANGE_24H, RANGE_7D]);
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

// Hours and weekdays are read in the server's zone so "most active hour" means local time.
function resolveTimeZone(value) {
  const zone = typeof value === 'string' && value.trim() ? value.trim() : 'UTC';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone });
    return zone;
  } catch {
    return 'UTC';
  }
}

const STATS_TIME_ZONE = resolveTimeZone(process.env.STATS_TIME_ZONE);
const clockFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: STATS_TIME_ZONE,
  hour: 'numeric',
  hourCycle: 'h23',
  weekday: 'short',
});
// Days are cut at local midnight too, or an evening in the server's zone could fall on two days.
const dayFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: STATS_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function localClock(timestamp) {
  const parts = clockFormat.formatToParts(new Date(timestamp));
  const hour = Number.parseInt(parts.find((part) => part.type === 'hour')?.value, 10) % 24;
  const weekday = WEEKDAYS.indexOf(parts.find((part) => part.type === 'weekday')?.value);
  return { hour: Number.isFinite(hour) ? hour : 0, weekday: Math.max(0, weekday) };
}

function ensureGuildBucket(guildId) {
  const fallback = {
    summary: {
      totalPlays: 0,
      lastPlayAt: null,
    },
    tracks: {},
    users: {},
    events: [],
  };

  const current = analyticsStore.get(guildId, null);
  if (!current || typeof current !== 'object') {
    analyticsStore.set(guildId, fallback);
    return fallback;
  }

  if (!current.summary || typeof current.summary !== 'object') {
    current.summary = { totalPlays: 0, lastPlayAt: null };
  }
  if (!current.tracks || typeof current.tracks !== 'object') {
    current.tracks = {};
  }
  if (!current.users || typeof current.users !== 'object') {
    current.users = {};
  }
  if (!Array.isArray(current.events)) {
    current.events = [];
  }
  if (!Number.isFinite(current.summary.totalPlays)) {
    current.summary.totalPlays = Object.values(current.tracks).reduce((sum, entry) => sum + (entry.count || 0), 0);
  }
  if (!Number.isFinite(current.summary.lastPlayAt)) {
    current.summary.lastPlayAt = null;
  }

  return current;
}

function makeTrackKey(info = {}) {
  const identifier = typeof info.identifier === 'string' ? info.identifier.trim() : '';
  if (identifier) return `id:${identifier}`;

  const uri = typeof info.uri === 'string' ? info.uri.trim() : '';
  if (uri) return `uri:${uri}`;

  const title = typeof info.title === 'string' ? info.title.trim() : 'Unknown';
  const author = typeof info.author === 'string' ? info.author.trim() : 'Unknown';
  return `meta:${title}:${author}`.slice(0, 260);
}

function normalizeTrackInfo(track) {
  const info = track?.info || {};
  return {
    title: typeof info.title === 'string' && info.title.trim() ? info.title.trim() : 'Unknown',
    author: typeof info.author === 'string' && info.author.trim() ? withoutTopic(info.author.trim()) : 'Unknown',
    uri: typeof info.uri === 'string' ? info.uri : '',
    duration: Number.isFinite(info.duration) ? info.duration : 0,
    artwork: extractArtwork(info),
    source: normalizeSourceName(info),
  };
}

function extractArtwork(info = {}) {
  if (typeof info.artworkUrl === 'string' && info.artworkUrl) return info.artworkUrl;
  if (
    typeof info.uri === 'string' &&
    info.uri &&
    (info.uri.includes('youtube.com') || info.uri.includes('youtu.be')) &&
    typeof info.identifier === 'string' &&
    info.identifier
  ) {
    return `https://img.youtube.com/vi/${info.identifier}/mqdefault.jpg`;
  }
  return null;
}

function toAvatarUrl(requester) {
  if (!requester || typeof requester !== 'object') return null;

  if (typeof requester.displayAvatarURL === 'function') {
    try {
      return requester.displayAvatarURL({ size: 64 });
    } catch {
      return null;
    }
  }

  if (typeof requester.avatarURL === 'function') {
    try {
      return requester.avatarURL({ size: 64 });
    } catch {
      return null;
    }
  }

  if (typeof requester.avatar === 'string' && requester.avatar && requester.id) {
    return `https://cdn.discordapp.com/avatars/${requester.id}/${requester.avatar}.png?size=64`;
  }

  return null;
}

function normalizeRequester(requester) {
  if (!requester) return null;

  if (typeof requester === 'string') {
    return {
      id: requester,
      username: requester,
      displayName: requester,
      avatar: null,
      isBot: false,
    };
  }

  if (typeof requester !== 'object') return null;

  const id = typeof requester.id === 'string' ? requester.id : null;
  if (!id) return null;

  const username =
    (typeof requester.username === 'string' && requester.username) ||
    (typeof requester.tag === 'string' && requester.tag) ||
    `User ${id}`;

  const displayName =
    (typeof requester.globalName === 'string' && requester.globalName) ||
    (typeof requester.global_name === 'string' && requester.global_name) ||
    username;

  return {
    id,
    username,
    displayName,
    avatar: toAvatarUrl(requester),
    isBot: Boolean(requester.bot),
  };
}

/** @returns {string[]} the keys that were let go */
function pruneEntries(map, limit) {
  const entries = Object.entries(map);
  if (entries.length <= limit) return [];

  entries.sort(([, a], [, b]) => {
    const byCount = (a.count || 0) - (b.count || 0);
    if (byCount !== 0) return byCount;
    return (a.lastPlayedAt || 0) - (b.lastPlayedAt || 0);
  });

  const removeCount = entries.length - limit;
  const removed = entries.slice(0, removeCount).map(([key]) => key);
  for (const key of removed) delete map[key];
  return removed;
}

// A play names its track and person by key. When one of them is let go, its plays keep a copy.
function pruneTracks(guild) {
  const before = guild.tracks;
  guild.tracks = { ...before };
  const removed = new Set(pruneEntries(guild.tracks, MAX_TRACKS_PER_GUILD));
  if (!removed.size) return;
  for (const event of guild.events) {
    if (!event.track && removed.has(event.trackKey)) event.track = trackCopy(before[event.trackKey]);
  }
}

function pruneUsers(guild) {
  const before = guild.users;
  guild.users = { ...before };
  const removed = new Set(pruneEntries(guild.users, MAX_USERS_PER_GUILD));
  if (!removed.size) return;
  for (const event of guild.events) {
    if (!event.requester && removed.has(event.userId)) event.requester = personCopy(before[event.userId]);
  }
}

const trackCopy = ({ title, author, uri, duration, artwork, source }) => ({ title, author, uri, duration, artwork, source });
const personCopy = ({ userId, username, displayName, avatar }) => ({ userId, username, displayName, avatar });

/** Plays used to carry both copies always, which was most of what was stored. */
function dropCopies(guild) {
  let dropped = false;
  for (const event of Array.isArray(guild?.events) ? guild.events : []) {
    if (event?.track && guild.tracks?.[event.trackKey]) {
      delete event.track;
      dropped = true;
    }
    if (event && 'requester' in event && (!event.requester || guild.users?.[event.userId])) {
      delete event.requester;
      dropped = true;
    }
  }
  return dropped;
}

for (const [guildId, guild] of analyticsStore.entries()) if (dropCopies(guild)) analyticsStore.touch(guildId);

function normalizeRange(range) {
  const value = typeof range === 'string' ? range.trim().toLowerCase() : RANGE_ALL;
  return RANGE_CHOICES.has(value) ? value : RANGE_ALL;
}

function getRangeStartTimestamp(range, now) {
  if (range === RANGE_24H) return now - 24 * 60 * 60 * 1000;
  if (range === RANGE_7D) return now - 7 * DAY_MS;
  return null;
}

function pruneEvents(events, now) {
  if (!Array.isArray(events) || events.length === 0) return [];

  const cutoff = now - EVENT_RETENTION_DAYS * DAY_MS;
  const cleaned = events.filter((event) => (
    Number.isFinite(event?.ts) &&
    event.ts >= cutoff &&
    typeof event.trackKey === 'string' &&
    event.trackKey
  ));

  if (cleaned.length <= MAX_EVENTS_PER_GUILD) return cleaned;
  return cleaned.slice(cleaned.length - MAX_EVENTS_PER_GUILD);
}

function buildRangeAggregates(events, startTimestamp = null) {
  const tracks = {};
  const users = {};
  let totalPlays = 0;
  let lastPlayAt = null;

  for (const event of events || []) {
    const ts = event?.ts;
    if (!Number.isFinite(ts)) continue;
    if (startTimestamp !== null && ts < startTimestamp) continue;

    totalPlays += 1;
    if (!lastPlayAt || ts > lastPlayAt) {
      lastPlayAt = ts;
    }

    const trackKey = event?.trackKey;
    if (typeof trackKey === 'string' && trackKey) {
      const trackAggregate = tracks[trackKey] || { count: 0, lastPlayedAt: null };
      trackAggregate.count += 1;
      trackAggregate.lastPlayedAt = !trackAggregate.lastPlayedAt || ts > trackAggregate.lastPlayedAt
        ? ts
        : trackAggregate.lastPlayedAt;
      tracks[trackKey] = trackAggregate;
    }

    const userId = event?.userId;
    if (typeof userId === 'string' && userId) {
      const userAggregate = users[userId] || { count: 0, lastPlayedAt: null };
      userAggregate.count += 1;
      userAggregate.lastPlayedAt = !userAggregate.lastPlayedAt || ts > userAggregate.lastPlayedAt
        ? ts
        : userAggregate.lastPlayedAt;
      users[userId] = userAggregate;
    }
  }

  return {
    tracks,
    users,
    totalPlays,
    lastPlayAt,
  };
}

function sortAggregateEntries(a, b) {
  const byCount = (b[1]?.count || 0) - (a[1]?.count || 0);
  if (byCount !== 0) return byCount;
  return (b[1]?.lastPlayedAt || 0) - (a[1]?.lastPlayedAt || 0);
}

function parseTrackKeyFallback(trackKey) {
  if (typeof trackKey !== 'string') {
    return { title: 'Unknown', author: 'Unknown' };
  }

  if (trackKey.startsWith('meta:')) {
    const payload = trackKey.slice(5);
    const splitIndex = payload.lastIndexOf(':');
    if (splitIndex > 0) {
      return {
        title: payload.slice(0, splitIndex) || 'Unknown',
        author: payload.slice(splitIndex + 1) || 'Unknown',
      };
    }
  }

  return { title: 'Unknown', author: 'Unknown' };
}

function buildTopTracksFromRange(rangeTracks, tracksMap, limit) {
  return Object.entries(rangeTracks)
    .sort(sortAggregateEntries)
    .slice(0, limit)
    .map(([trackKey, aggregate], index) => {
      const stored = tracksMap[trackKey] || {};
      const fallback = parseTrackKeyFallback(trackKey);

      return {
        rank: index + 1,
        key: trackKey,
        title: stored.title || fallback.title,
        author: withoutTopic(stored.author || fallback.author),
        uri: stored.uri || '',
        duration: Number.isFinite(stored.duration) ? stored.duration : 0,
        artwork: stored.artwork || null,
        count: Number.isFinite(aggregate?.count) ? aggregate.count : 0,
        lastPlayedAt: Number.isFinite(aggregate?.lastPlayedAt) ? aggregate.lastPlayedAt : null,
      };
    });
}

function buildTopUsersFromRange(rangeUsers, usersMap, limit) {
  return Object.entries(rangeUsers)
    .sort(sortAggregateEntries)
    .slice(0, limit)
    .map(([userId, aggregate], index) => {
      const stored = usersMap[userId] || {};

      return {
        rank: index + 1,
        userId,
        username: stored.username || 'unknown',
        displayName: stored.displayName || stored.username || `User ${userId}`,
        avatar: stored.avatar || null,
        count: Number.isFinite(aggregate?.count) ? aggregate.count : 0,
        lastPlayedAt: Number.isFinite(aggregate?.lastPlayedAt) ? aggregate.lastPlayedAt : null,
      };
    });
}

// The calendar day in the stats zone, as YYYY-MM-DD.
function toDayKey(timestamp) {
  return dayFormat.format(new Date(timestamp));
}

function currentMonthKey(now = Date.now()) {
  return toDayKey(now).slice(0, 7);
}

function previousMonthKey(monthKey) {
  const [year, month] = monthKey.split('-').map(Number);
  return new Date(Date.UTC(year, month - 2, 1)).toISOString().slice(0, 7);
}

function monthClock(now = Date.now()) {
  return { day: Number(toDayKey(now).slice(8)), hour: localClock(now).hour };
}

function buildTrend14d(events, now) {
  // Counting calendar days from noon keeps clock changes from skipping or repeating one.
  const today = Date.parse(`${toDayKey(now)}T12:00:00.000Z`);
  const dayCounts = {};

  for (const event of events || []) {
    if (!Number.isFinite(event?.ts) || event.ts < now - (TREND_DAYS + 1) * DAY_MS) continue;
    const key = toDayKey(event.ts);
    dayCounts[key] = (dayCounts[key] || 0) + 1;
  }

  const trend = [];
  for (let index = 0; index < TREND_DAYS; index += 1) {
    const dateKey = new Date(today - (TREND_DAYS - 1 - index) * DAY_MS).toISOString().slice(0, 10);
    trend.push({
      dateKey,
      label: dateKey.slice(5),
      count: dayCounts[dateKey] || 0,
    });
  }

  return trend;
}

// Returns the recorded play, which addListenedTime() then fills with the time actually heard.
function recordTrackPlay(guildId, track, options = {}) {
  if (!guildId || !track) return null;

  const now = Date.now();
  const guild = ensureGuildBucket(guildId);
  const normalizedTrack = normalizeTrackInfo(track);
  const trackKey = makeTrackKey(track.info || {});

  const previousTrack = guild.tracks[trackKey] || {
    key: trackKey,
    title: normalizedTrack.title,
    author: normalizedTrack.author,
    uri: normalizedTrack.uri,
    duration: normalizedTrack.duration,
    artwork: normalizedTrack.artwork,
    source: normalizedTrack.source,
    count: 0,
    lastPlayedAt: null,
  };

  guild.tracks[trackKey] = {
    ...previousTrack,
    title: normalizedTrack.title || previousTrack.title,
    author: normalizedTrack.author || previousTrack.author,
    uri: normalizedTrack.uri || previousTrack.uri,
    duration: normalizedTrack.duration || previousTrack.duration,
    artwork: normalizedTrack.artwork || previousTrack.artwork || null,
    source: normalizedTrack.source || previousTrack.source || null,
    count: (previousTrack.count || 0) + 1,
    // Plays from before listening time was measured count as a full play each.
    measured: (previousTrack.measured || 0) + 1,
    listened: previousTrack.listened || 0,
    lastPlayedAt: now,
  };

  pruneTracks(guild);

  const requester = normalizeRequester(track.requester);
  const botUserId = typeof options.botUserId === 'string' ? options.botUserId : null;

  if (requester && requester.id && !requester.isBot && requester.id !== botUserId) {
    const previousUser = guild.users[requester.id] || {
      userId: requester.id,
      username: requester.username,
      displayName: requester.displayName,
      avatar: requester.avatar,
      count: 0,
      lastPlayedAt: null,
    };

    guild.users[requester.id] = {
      ...previousUser,
      username: requester.username || previousUser.username,
      displayName: requester.displayName || previousUser.displayName,
      avatar: requester.avatar || previousUser.avatar || null,
      count: (previousUser.count || 0) + 1,
      lastPlayedAt: now,
    };

    pruneUsers(guild);
  }

  const event = {
    ts: now,
    listened: 0,
    trackKey,
    userId: requester && requester.id && !requester.isBot && requester.id !== botUserId
      ? requester.id
      : null,
    autoplay: Boolean(track.isAutoplay),
    origin: originOf({ origin: track.origin, autoplay: track.isAutoplay, source: normalizedTrack.source }),
  };
  guild.events.push(event);
  guild.events = pruneEvents(guild.events, now);

  guild.summary.totalPlays = (guild.summary.totalPlays || 0) + 1;
  guild.summary.lastPlayAt = now;

  analyticsStore.set(guildId, guild);
  return event;
}

/** Once a day, so that a server where nobody plays anything any more forgets on time too. */
function pruneHistory(now = Date.now()) {
  for (const [guildId, guild] of analyticsStore.entries()) {
    const kept = pruneEvents(guild?.events, now);
    if (kept.length === (guild?.events?.length ?? 0)) continue;
    guild.events = kept;
    analyticsStore.touch(guildId);
  }
}

/** Takes a person out of the history of every server. What was played stays, without who asked for it. */
function forgetListener(userId) {
  for (const [guildId, guild] of analyticsStore.entries()) {
    let known = false;
    if (guild?.users?.[userId]) {
      delete guild.users[userId];
      known = true;
    }
    for (const event of Array.isArray(guild?.events) ? guild.events : []) {
      if (event?.userId !== userId) continue;
      event.userId = null;
      delete event.requester;
      known = true;
    }
    if (known) analyticsStore.touch(guildId);
  }
}

// The play a track belongs to when it continues after a bot restart.
function findOpenPlay(guildId, track) {
  const last = ensureGuildBucket(guildId).events.at(-1);
  return last && Number.isFinite(last.listened) && last.trackKey === makeTrackKey(track?.info || {}) ? last : null;
}

// Only changes memory: it runs every few seconds, and saveListenedTime() writes the result.
function addListenedTime(guildId, event, ms) {
  if (!event || !(ms > 0)) return;
  event.listened = (event.listened || 0) + ms;
  const track = ensureGuildBucket(guildId).tracks[event.trackKey];
  if (track) track.listened = (track.listened || 0) + ms;
}

function saveListenedTime(guildId) {
  analyticsStore.set(guildId, ensureGuildBucket(guildId));
}

function heardTime(event, track) {
  if (Number.isFinite(event.listened)) return event.listened;
  return Number.isFinite(track.duration) ? track.duration : 0;
}

function getGuildHistory(guildId, options = {}) {
  const requestedPage = Number.parseInt(options.page, 10);
  const requestedLimit = Number.parseInt(options.limit, 10);
  const page = Number.isFinite(requestedPage) ? Math.max(0, requestedPage) : 0;
  const limit = Number.isFinite(requestedLimit) ? Math.max(1, Math.min(100, requestedLimit)) : 30;
  const guild = ensureGuildBucket(guildId);
  const now = Date.now();
  const originalLength = guild.events.length;
  guild.events = pruneEvents(guild.events, now);
  if (guild.events.length !== originalLength) analyticsStore.set(guildId, guild);

  const events = [...guild.events].reverse();
  const total = events.length;
  const start = page * limit;
  const items = events.slice(start, start + limit).map((event, index) => {
    const track = event.track || guild.tracks[event.trackKey] || {};
    const fallback = parseTrackKeyFallback(event.trackKey);
    const requester = event.requester || (event.userId ? guild.users[event.userId] || null : null);
    return {
      id: `${event.ts}-${event.trackKey}-${start + index}`,
      playedAt: event.ts,
      autoplay: Boolean(event.autoplay),
      track: {
        title: track.title || fallback.title,
        author: withoutTopic(track.author || fallback.author),
        uri: track.uri || '',
        duration: Number.isFinite(track.duration) ? track.duration : 0,
        artwork: track.artwork || null,
        source: track.source || null,
      },
      requester: requester
        ? {
            userId: requester.userId ?? requester.id,
            username: requester.username,
            displayName: requester.displayName,
            avatar: requester.avatar || null,
          }
        : null,
    };
  });

  return {
    items,
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}

function sortByCountAndRecent(a, b) {
  const byCount = (b.count || 0) - (a.count || 0);
  if (byCount !== 0) return byCount;
  return (b.lastPlayedAt || 0) - (a.lastPlayedAt || 0);
}

function toRankedCounts(counts, limit = DEFAULT_LIMIT) {
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([name, count], index) => ({ rank: index + 1, name, count }));
}

function getLongestDayStreak(dayKeys) {
  const days = [...dayKeys]
    .map((key) => Date.parse(`${key}T00:00:00.000Z`))
    .filter(Number.isFinite)
    .sort((a, b) => a - b);
  let longest = 0;
  let current = 0;
  let previous = null;
  for (const day of days) {
    current = previous !== null && day - previous === DAY_MS ? current + 1 : 1;
    longest = Math.max(longest, current);
    previous = day;
  }
  return longest;
}

function buildEventDetails(events, tracksMap, limit) {
  const sourceCounts = {};
  const artistCounts = {};
  const hourCounts = Array.from({ length: 24 }, () => 0);
  const weekdayCounts = Array.from({ length: 7 }, () => 0);
  const activeDays = new Set();
  let listenedMs = 0;
  let autoplayPlays = 0;

  for (const event of events) {
    const track = event.track || tracksMap[event.trackKey] || {};
    const source = track.source || 'unknown';
    const artist = withoutTopic(track.author) || 'Unknown artist';
    sourceCounts[source] = (sourceCounts[source] || 0) + 1;
    artistCounts[artist] = (artistCounts[artist] || 0) + 1;
    listenedMs += heardTime(event, track);
    if (event.autoplay) autoplayPlays += 1;
    if (Number.isFinite(event.ts)) {
      const clock = localClock(event.ts);
      hourCounts[clock.hour] += 1;
      weekdayCounts[clock.weekday] += 1;
      activeDays.add(toDayKey(event.ts));
    }
  }

  const mostActiveHour = hourCounts.reduce((best, count, hour) => (
    count > best.count ? { hour, count } : best
  ), { hour: null, count: 0 });

  return {
    listenedMs,
    autoplayPlays,
    activeDays: activeDays.size,
    averagePerActiveDay: activeDays.size ? events.length / activeDays.size : 0,
    longestStreakDays: getLongestDayStreak(activeDays),
    mostActiveHour: mostActiveHour.hour,
    hourCounts,
    weekdayCounts,
    timeZone: STATS_TIME_ZONE,
    topSources: toRankedCounts(sourceCounts, limit),
    topArtists: toRankedCounts(artistCounts, limit),
    retainedEventCount: events.length,
  };
}

function buildAllTimeTrackDetails(tracksMap, recentDetails, limit) {
  const sourceCounts = {};
  const artistCounts = {};
  let listenedMs = 0;
  for (const track of Object.values(tracksMap)) {
    const count = Number.isFinite(track.count) ? track.count : 0;
    const source = track.source || 'unknown';
    const artist = withoutTopic(track.author) || 'Unknown artist';
    sourceCounts[source] = (sourceCounts[source] || 0) + count;
    artistCounts[artist] = (artistCounts[artist] || 0) + count;
    const unmeasured = Math.max(0, count - (track.measured || 0));
    listenedMs += (track.listened || 0) + (Number.isFinite(track.duration) ? track.duration : 0) * unmeasured;
  }
  return {
    ...recentDetails,
    listenedMs,
    topSources: toRankedCounts(sourceCounts, limit),
    topArtists: toRankedCounts(artistCounts, limit),
    historyScoped: true,
  };
}

function getGuildInsights(guildId, options = {}) {
  const requestedLimit = Number.parseInt(options.limit, 10);
  const limit = Number.isFinite(requestedLimit)
    ? Math.max(1, Math.min(MAX_LIMIT, requestedLimit))
    : DEFAULT_LIMIT;
  const range = normalizeRange(options.range);
  const now = Date.now();

  const guild = ensureGuildBucket(guildId);
  const originalEventsLength = guild.events.length;
  guild.events = pruneEvents(guild.events, now);
  if (guild.events.length !== originalEventsLength) {
    analyticsStore.set(guildId, guild);
  }

  const tracksMap = guild?.tracks && typeof guild.tracks === 'object' ? guild.tracks : {};
  const usersMap = guild?.users && typeof guild.users === 'object' ? guild.users : {};
  const events = Array.isArray(guild?.events) ? guild.events : [];

  let topTracks = [];
  let topUsers = [];
  let summary;
  let details;

  if (range === RANGE_ALL) {
    topTracks = Object.values(tracksMap)
      .sort(sortByCountAndRecent)
      .slice(0, limit)
      .map((entry, index) => ({
        rank: index + 1,
        key: entry.key,
        title: entry.title || 'Unknown',
        author: entry.author || 'Unknown',
        uri: entry.uri || '',
        duration: Number.isFinite(entry.duration) ? entry.duration : 0,
        artwork: entry.artwork || null,
        count: Number.isFinite(entry.count) ? entry.count : 0,
        lastPlayedAt: Number.isFinite(entry.lastPlayedAt) ? entry.lastPlayedAt : null,
      }));

    topUsers = Object.values(usersMap)
      .sort(sortByCountAndRecent)
      .slice(0, limit)
      .map((entry, index) => ({
        rank: index + 1,
        userId: entry.userId,
        username: entry.username || 'unknown',
        displayName: entry.displayName || entry.username || 'Unknown user',
        avatar: entry.avatar || null,
        count: Number.isFinite(entry.count) ? entry.count : 0,
        lastPlayedAt: Number.isFinite(entry.lastPlayedAt) ? entry.lastPlayedAt : null,
      }));

    const totalPlays = Number.isFinite(guild?.summary?.totalPlays)
      ? guild.summary.totalPlays
      : Object.values(tracksMap).reduce((sum, entry) => sum + (entry.count || 0), 0);

    summary = {
      totalPlays,
      uniqueTracks: Object.keys(tracksMap).length,
      uniqueUsers: Object.keys(usersMap).length,
      lastPlayAt: Number.isFinite(guild?.summary?.lastPlayAt) ? guild.summary.lastPlayAt : null,
    };
    details = buildAllTimeTrackDetails(tracksMap, buildEventDetails(events, tracksMap, limit), limit);
  } else {
    const startTimestamp = getRangeStartTimestamp(range, now);
    const aggregates = buildRangeAggregates(events, startTimestamp);
    const rangeEvents = events.filter((event) => event.ts >= startTimestamp);

    topTracks = buildTopTracksFromRange(aggregates.tracks, tracksMap, limit);
    topUsers = buildTopUsersFromRange(aggregates.users, usersMap, limit);

    summary = {
      totalPlays: aggregates.totalPlays,
      uniqueTracks: Object.keys(aggregates.tracks).length,
      uniqueUsers: Object.keys(aggregates.users).length,
      lastPlayAt: aggregates.lastPlayAt,
    };
    details = { ...buildEventDetails(rangeEvents, tracksMap, limit), historyScoped: false };
  }

  return {
    range,
    summary,
    topTracks,
    topUsers,
    details,
    trend14d: buildTrend14d(events, now),
    detailedHistoryDays: EVENT_RETENTION_DAYS,
  };
}

function getUserInsights(guildId, userId, options = {}) {
  const requestedLimit = Number.parseInt(options.limit, 10);
  const limit = Number.isFinite(requestedLimit)
    ? Math.max(1, Math.min(MAX_LIMIT, requestedLimit))
    : DEFAULT_LIMIT;
  const range = normalizeRange(options.range);
  const now = Date.now();
  const guild = ensureGuildBucket(guildId);
  const events = pruneEvents(guild.events, now);
  if (events.length !== guild.events.length) {
    guild.events = events;
    analyticsStore.set(guildId, guild);
  }

  const startTimestamp = getRangeStartTimestamp(range, now);
  const userEvents = events.filter((event) => (
    event?.userId === userId && (startTimestamp === null || event.ts >= startTimestamp)
  ));
  const aggregates = buildRangeAggregates(userEvents, null);
  const storedUser = guild.users?.[userId] || null;
  const details = buildEventDetails(userEvents, guild.tracks || {}, limit);

  return {
    range,
    user: storedUser,
    totalRequests: range === RANGE_ALL ? (storedUser?.count || 0) : userEvents.length,
    lastRequestAt: range === RANGE_ALL ? (storedUser?.lastPlayedAt || null) : aggregates.lastPlayAt,
    topTracks: buildTopTracksFromRange(aggregates.tracks, guild.tracks || {}, limit),
    details: { ...details, historyScoped: range === RANGE_ALL },
    trend14d: buildTrend14d(events.filter((event) => event?.userId === userId), now),
    detailedHistoryDays: EVENT_RETENTION_DAYS,
  };
}

const canPlayAgain = (track) => /^https?:\/\//i.test(track?.uri ?? '') && track.source !== 'localUpload'
  && track.duration > 0 && track.duration < DAY_MS;

/**
 * What people here asked for most in the kept history. Autoplay picks, radio and uploads do not count.
 * @param {string} guildId
 * @param {{ limit?: number, except?: string }} [options] `except` is the identifier of a track to leave out.
 */
function getFavouriteTracks(guildId, { limit = 10, except } = {}) {
  const { events, tracks } = ensureGuildBucket(guildId);
  const { tracks: counts } = buildRangeAggregates(events.filter((event) => (
    !event?.autoplay && event?.trackKey !== `id:${except}` && event?.trackKey?.length <= 100 && canPlayAgain(tracks[event.trackKey])
  )));
  return buildTopTracksFromRange(counts, tracks, limit);
}

function getPlayedTrack(guildId, trackKey) {
  const { tracks } = ensureGuildBucket(guildId);
  return Object.hasOwn(tracks, trackKey) ? tracks[trackKey] : null;
}

// One calendar month in the stats zone, for the whole server or one member.
function getMonthInsights(guildId, monthKey, options = {}) {
  const limit = Number.isFinite(options.limit) ? Math.max(1, Math.min(MAX_LIMIT, options.limit)) : DEFAULT_LIMIT;
  const guild = ensureGuildBucket(guildId);
  // Two days of slack around the month keeps the costly zone formatting to events that may match.
  const from = Date.parse(`${monthKey}-01T00:00:00.000Z`) - 2 * DAY_MS;
  const until = from + 35 * DAY_MS;
  const events = guild.events.filter((event) => event?.ts >= from && event.ts < until
    && (!options.userId || event.userId === options.userId)
    && toDayKey(event.ts).startsWith(monthKey));
  const aggregates = buildRangeAggregates(events);
  const dayCounts = {};
  for (const event of events) {
    const key = toDayKey(event.ts);
    dayCounts[key] = (dayCounts[key] || 0) + 1;
  }
  const [busiestDay = null, busiestDayPlays = 0] = Object.entries(dayCounts).sort((a, b) => b[1] - a[1])[0] ?? [];
  return {
    month: monthKey,
    summary: {
      totalPlays: aggregates.totalPlays,
      uniqueTracks: Object.keys(aggregates.tracks).length,
      uniqueUsers: Object.keys(aggregates.users).length,
      lastPlayAt: aggregates.lastPlayAt,
    },
    topTracks: buildTopTracksFromRange(aggregates.tracks, guild.tracks, limit),
    topUsers: buildTopUsersFromRange(aggregates.users, guild.users, limit),
    details: { ...buildEventDetails(events, guild.tracks, limit), historyScoped: false },
    busiestDay,
    busiestDayPlays,
    detailedHistoryDays: EVENT_RETENTION_DAYS,
  };
}

// Counts how plays were requested (link, search, upload, library, autoplay...).
// Only the retained detailed history knows this, so "all" means the last 35 days.
function getOriginInsights(guildId, options = {}) {
  const range = normalizeRange(options.range);
  const userId = typeof options.userId === 'string' && options.userId ? options.userId : null;
  const now = Date.now();
  const guild = ensureGuildBucket(guildId);
  const events = pruneEvents(guild.events, now);
  if (events.length !== guild.events.length) {
    guild.events = events;
    analyticsStore.set(guildId, guild);
  }

  const startTimestamp = getRangeStartTimestamp(range, now);
  const counts = {};
  const platformCounts = {};
  let total = 0;
  let untracked = 0;
  for (const event of events) {
    if (startTimestamp !== null && event.ts < startTimestamp) continue;
    if (userId && event.userId !== userId) continue;
    total += 1;
    const track = event.track || guild.tracks[event.trackKey] || {};
    const platform = track.source || 'unknown';
    platformCounts[platform] = (platformCounts[platform] || 0) + 1;
    const origin = originOf({ origin: event.origin, autoplay: event.autoplay, source: track.source });
    if (!origin) {
      untracked += 1;
      continue;
    }
    counts[origin] = (counts[origin] || 0) + 1;
  }

  const tracked = total - untracked;
  const origins = Object.entries(counts)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([origin, count]) => ({ origin, count, share: tracked ? count / tracked : 0 }));

  // Where the audio actually streamed from, which differs from the request for Spotify links.
  const platforms = Object.entries(platformCounts)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([source, count]) => ({ source, count, share: total ? count / total : 0 }));

  return { range, userId, total, tracked, untracked, origins, platforms, detailedHistoryDays: EVENT_RETENTION_DAYS };
}

module.exports = {
  getOriginInsights,
  recordTrackPlay,
  pruneHistory,
  forgetListener,
  findOpenPlay,
  addListenedTime,
  saveListenedTime,
  getFavouriteTracks,
  getPlayedTrack,
  getGuildInsights,
  getUserInsights,
  getMonthInsights,
  toAvatarUrl,
  currentMonthKey,
  previousMonthKey,
  monthClock,
  getGuildHistory,
};
