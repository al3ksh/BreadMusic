// @ts-check
const { ORIGINS, originLabel } = require('../music/trackOrigin');
const {
  BOTTOM, COLORS, GAP, LEFT, RIGHT, TOP,
  bar, columnChart, cover, figure, figureRow, formatCount, formatListened, frame, glass, paragraph, percent, words, wordsThatFit,
} = require('./card');

// Each view turns a plain model into { svg, text }; text is the embed fallback.
const VIEWS = {
  overview: { label: 'Overview', description: 'Plays, time listened and the last 14 days', emoji: '📊' },
  top: { label: 'Top tracks & artists', description: 'Most played songs, artists and requesters', emoji: '🥇' },
  month: { label: 'Monthly recap', description: 'This month so far: favourites, hours and best day', emoji: '🗓️' },
  sources: { label: 'Sources', description: 'Links, search, uploads, autoplay and platforms', emoji: '🔗' },
  rhythm: { label: 'Rhythm', description: 'Busiest hours and weekdays', emoji: '🕒' },
  arcade: { label: 'Arcade', description: 'Games, wins and BREAD', emoji: '🎰' },
  games: { label: 'Recent games', description: 'The last ten bets, with what came of them', emoji: '🧾' },
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FULL_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const FULL_WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const OTHER_COLOR = '#6b6880';
const MAX_ORIGIN_ROWS = 7;

const PLATFORMS = {
  youtube: { label: 'YouTube', color: '#ff4e45' },
  spotify: { label: 'Spotify', color: '#1ed760' },
  soundcloud: { label: 'SoundCloud', color: '#ff7a1a' },
  deezer: { label: 'Deezer', color: '#a238ff' },
  applemusic: { label: 'Apple Music', color: '#fa5c82' },
  bandcamp: { label: 'Bandcamp', color: '#3fb4c8' },
  localupload: { label: 'Upload', color: '#e9bb63' },
  http: { label: 'Direct link', color: '#9aa0b4' },
  unknown: { label: 'Unknown', color: '#4a4658' },
};

function platformInfo(source) {
  const key = String(source || 'unknown').replace(/[\s_-]+/g, '').toLowerCase();
  return PLATFORMS[key] ?? { label: String(source), color: OTHER_COLOR };
}

function dayLabel(dateKey) {
  const [, month, day] = String(dateKey).split('-').map(Number);
  return month ? `${MONTHS[month - 1]} ${day}` : '';
}

function monthLabel(monthKey) {
  const [year, month] = String(monthKey).split('-').map(Number);
  return `${FULL_MONTHS[month - 1]} ${year}`;
}

function hourLabel(hour) {
  return hour === null || hour === undefined ? '-' : `${String(hour).padStart(2, '0')}:00`;
}

const scopeOf = (model) => (model.isMember ? 'Member' : 'Server');
const eyebrow = (model) => `Bread stats · ${model.rangeLabel}`;
const plural = (count, one) => `${formatCount(count)} ${one}${count === 1 ? '' : 's'}`;
const heading = (x, y, text) => words(x, y, text, { size: 20, weight: 700, color: COLORS.soft });
const aside = (x, y, text, width = 0) => words(x, y, text, { size: 18, color: COLORS.muted, align: 'end', width });

/** One pane with one sentence, for when there is nothing to draw. */
function emptyPane(x, y, width, height, text, hint = 'Play something with /play and it will show up here.') {
  return `${glass(x, y, width, height)}
    ${words(x + width / 2, y + height / 2, text, { size: 26, weight: 700, align: 'middle', width: width - 60 })}
    ${words(x + width / 2, y + height / 2 + 36, hint, { size: 19, weight: 500, color: COLORS.muted, align: 'middle', width: width - 60 })}`;
}

function maxIndex(values) {
  let best = -1;
  values.forEach((value, index) => {
    if (value > 0 && (best === -1 || value > values[best])) best = index;
  });
  return best;
}

/** Names with a count and a bar. Only the first one is in full colour, so the eye knows where to start. */
function ranking(items, { x, y, width, step }) {
  const max = Math.max(1, ...items.map((item) => item.count));
  return items.map((item, index) => {
    const line = y + index * step;
    return `${words(x, line, item.name, { size: 21, weight: 700, width: width - 100 })}
      ${words(x + width, line, `${formatCount(item.count)}×`, { size: 19, weight: 700, color: index ? COLORS.muted : COLORS.gold, align: 'end' })}
      ${bar({ x, y: line + (step < 50 ? 9 : 12), width, share: item.count / max, color: index ? COLORS.accent : COLORS.gold })}`;
  }).join('');
}

function rankingPane(title, items, { x, y, width, height, step }) {
  return `${glass(x, y, width, height)}${heading(x + 24, y + 38, title)}
    ${items.length ? ranking(items, { x: x + 24, y: y + 36 + (step < 50 ? 36 : 46), width: width - 48, step }) : words(x + 24, y + 78, 'Nobody yet.', { size: 19, color: COLORS.muted })}`;
}

function trackRow(track, index, { x, y, width, size }) {
  const middle = y + size / 2;
  return `${cover(`art${index}`, x, y, size, track.art)}
    ${words(x + size + 18, middle - 4, track.title, { size: 22, weight: 700, width: width - size - 100 })}
    ${words(x + size + 18, middle + 22, track.author, { size: 18, weight: 500, color: COLORS.muted, width: width - size - 100 })}
    ${words(x + width, middle + 8, `${formatCount(track.count)}×`, { size: 21, weight: 700, color: COLORS.soft, align: 'end' })}`;
}

/** For a narrow column: the title may take two lines, and the count goes under it. */
function trackCard(track, index, { x, y, width, size }) {
  const left = x + size + 16;
  const room = width - size - 16;
  const title = paragraph(left, y + 20, track.title, { size: 20, weight: 700, width: room, step: 23 });
  return `${cover(`art${index}`, x, y, size, track.art)}${title.svg}
    ${words(left, y + 20 + title.lines * 23, track.author, { size: 17, weight: 500, color: COLORS.muted, width: room })}
    ${words(left, y + 21 + title.lines * 23 + 22, plural(track.count, 'play'), { size: 17, weight: 700, color: COLORS.soft })}`;
}

function overviewView(model) {
  const [track] = model.tracks ?? [];
  const small = model.isMember
    ? [{ label: 'Listened', value: formatListened(model.listenedMs) }, { label: 'Active days', value: formatCount(model.activeDays) }, { label: 'Best streak', value: `${model.streak}d` }]
    : [{ label: 'Listened', value: formatListened(model.listenedMs) }, { label: 'Tracks', value: formatCount(model.uniqueTracks) }, { label: 'Requesters', value: formatCount(model.uniqueUsers) }];
  const main = model.isMember ? 'Requests' : 'Plays';
  const counts = model.trend.map((day) => day.count);
  const total = counts.reduce((sum, count) => sum + count, 0);
  const best = maxIndex(counts);
  const autoplayShare = model.plays ? model.autoplayPlays / Math.max(1, model.retainedPlays || model.plays) : 0;
  const footer = model.historyScoped && model.isMember
    ? `Requests are all-time · listened, active days and streak use the last ${model.retentionDays} days.`
    : model.historyScoped
    ? `Totals are all-time · autoplay picked ${percent(autoplayShare)} in the last ${model.retentionDays} days.`
    : `${model.avgPerDay.toFixed(1)} plays per active day · ${model.autoplayPlays} picked by autoplay.`;

  const low = 366;
  const height = low - GAP - TOP;
  const right = 640;
  const wide = RIGHT - right;
  const size = height - 48;
  const title = track ? paragraph(right + size + 48, TOP + 98, track.title, { size: 30, weight: 800, width: wide - size - 72 }) : null;
  const song = track && title
    ? `${glass(right, TOP, wide, height)}${cover('hero', right + 24, TOP + 24, size, track.art)}
      ${heading(right + size + 48, TOP + 52, 'Most played')}${title.svg}
      ${words(right + size + 48, TOP + 98 + (title.lines - 1) * 36 + 32, track.author, { size: 20, color: COLORS.soft, width: wide - size - 72 })}
      ${words(right + size + 48, TOP + height - 30, plural(track.count, 'play'), { size: 21, weight: 800, color: COLORS.gold })}`
    : emptyPane(right, TOP, wide, height, 'No favourite yet.', 'It takes one song.');
  const chart = total > 0
    ? `${glass(LEFT, low, RIGHT - LEFT, BOTTOM - low)}${heading(LEFT + 24, low + 38, 'Last 14 days')}
      ${aside(RIGHT - 24, low + 38, `${plural(total, 'play')}, best on ${dayLabel(model.trend[best].dateKey)}`)}
      ${columnChart({
      x: LEFT + 14, y: low + 40, width: RIGHT - LEFT - 28, height: BOTTOM - low - 46, values: counts, highlight: best,
      // The month is only worth saying once, and again when it changes.
      labels: model.trend.map((day, index) => (index === 0 || String(day.dateKey).endsWith('-01') ? dayLabel(day.dateKey) : String(Number(String(day.dateKey).slice(-2))))),
    })}`
    : emptyPane(LEFT, low, RIGHT - LEFT, BOTTOM - low, 'Nothing played in the last 14 days.');

  const svg = frame({
    eyebrow: eyebrow(model),
    title: model.isMember ? 'Listening overview' : 'Server overview',
    scope: scopeOf(model),
    subject: model.subject,
    ambient: model.ambient,
    body: `${glass(LEFT, TOP, right - GAP - LEFT, height)}
      ${heading(LEFT + 28, TOP + 44, main)}
      ${wordsThatFit(LEFT + 24, TOP + 134, formatCount(model.plays), { size: 92, least: 40, width: 500, weight: 800 })}
      ${small.map((entry, index) => figure(LEFT + 28 + index * 188, TOP + 186, entry.label, entry.value, { size: 30, width: 170 })).join('')}
      ${song}${chart}`,
    footer,
  });
  const text = [
    ...[{ label: main, value: formatCount(model.plays) }, ...small].map((entry) => `**${entry.label}:** ${entry.value}`),
    `**Last 14 days:** ${total} plays`,
  ].join('\n');
  return { svg, text };
}

function topView(model) {
  const [first, ...rest] = model.tracks;
  const right = 704;
  const wide = RIGHT - right;
  const inner = right - GAP - LEFT - 48;
  const x = LEFT + 24;
  const tall = BOTTOM - TOP;
  let body = emptyPane(LEFT, TOP, RIGHT - LEFT, tall, 'No plays recorded in this period.');
  if (first) {
    const size = 184;
    const title = paragraph(x + size + 26, TOP + 96, first.title, { size: 32, weight: 800, width: inner - size - 30 });
    const half = (tall - GAP) / 2;
    const side = model.isMember
      ? rankingPane('Top artists', model.artists, { x: right, y: TOP, width: wide, height: tall, step: 84 })
      : `${rankingPane('Top artists', model.artists, { x: right, y: TOP, width: wide, height: half, step: 38 })}
        ${rankingPane('Top requesters', model.requesters, { x: right, y: TOP + half + GAP, width: wide, height: half, step: 38 })}`;
    body = `${glass(LEFT, TOP, right - GAP - LEFT, tall)}${cover('hero', x, TOP + 24, size, first.art)}
      ${heading(x + size + 26, TOP + 52, 'Most played')}${title.svg}
      ${words(x + size + 26, TOP + 96 + (title.lines - 1) * 38 + 34, first.author, { size: 21, color: COLORS.soft, width: inner - size - 30 })}
      ${words(x + size + 26, TOP + 24 + size - 6, plural(first.count, 'play'), { size: 22, weight: 800, color: COLORS.gold })}
      ${rest.map((track, index) => trackRow(track, index, { x, y: TOP + 232 + index * 72, width: inner, size: 56 })).join('')}${side}`;
  }
  const svg = frame({
    eyebrow: eyebrow(model),
    title: 'Top tracks & artists',
    scope: scopeOf(model),
    subject: model.subject,
    ambient: model.ambient,
    body,
    footer: model.footer,
  });
  const text = [
    '**Top tracks**',
    ...model.tracks.map((track, index) => `${index + 1}. ${track.title} · ${track.author} (${track.count}×)`),
    '',
    '**Top artists**',
    ...model.artists.map((item, index) => `${index + 1}. ${item.name} (${item.count}×)`),
    ...(model.isMember ? [] : ['', '**Top requesters**', ...model.requesters.map((item, index) => `${index + 1}. ${item.name} (${item.count}×)`)]),
  ].join('\n') || 'No plays recorded in this period.';
  return { svg, text };
}

function monthView(model) {
  const figures = [
    { label: model.isMember ? 'Requests' : 'Plays', value: formatCount(model.plays) },
    { label: 'Listened', value: formatListened(model.listenedMs) },
    { label: 'Tracks', value: formatCount(model.uniqueTracks) },
    model.isMember
      ? { label: 'Best streak', value: `${model.streak}d` }
      : { label: 'Requesters', value: formatCount(model.uniqueUsers) },
  ];
  const [first, ...rest] = model.tracks;
  const footer = model.busiestDay
    ? `Best day ${dayLabel(model.busiestDay)} with ${plural(model.busiestDayPlays, 'play')} · busiest around ${hourLabel(model.mostActiveHour)} · ${plural(model.activeDays, 'active day')}.`
    : 'Play something with /play and it will show up here.';
  let body = `${figureRow(figures)}${emptyPane(LEFT, TOP + 128, RIGHT - LEFT, BOTTOM - TOP - 128, 'Nothing played this month yet.')}`;
  if (first) {
    // The song of the month gets a poster, everything else stands beside it.
    const poster = 368;
    const size = poster - 48;
    const title = paragraph(LEFT + 24, TOP + size + 98, first.title, { size: 28, weight: 800, width: size, most: 1 });
    const x = LEFT + poster + GAP;
    const width = RIGHT - x;
    const y = TOP + 112 + GAP;
    const tall = BOTTOM - y;
    const column = (width - GAP) / 2;
    const half = (tall - GAP) / 2;
    const names = model.isMember
      ? rankingPane('Top artists', model.artists, { x: x + column + GAP, y, width: column, height: tall, step: 64 })
      : `${rankingPane('Top artists', model.artists.slice(0, 3), { x: x + column + GAP, y, width: column, height: half, step: 41 })}
        ${rankingPane('Top requesters', model.requesters.slice(0, 3), { x: x + column + GAP, y: y + half + GAP, width: column, height: half, step: 41 })}`;
    body = `${glass(LEFT, TOP, poster, BOTTOM - TOP)}${cover('hero', LEFT + 24, TOP + 24, size, first.art, 22)}
      ${heading(LEFT + 24, TOP + size + 60, 'Song of the month')}${title.svg}
      ${words(LEFT + 24, TOP + size + 130, first.author, { size: 20, color: COLORS.soft, width: size })}
      ${words(LEFT + 24, TOP + size + 172, plural(first.count, 'play'), { size: 21, weight: 800, color: COLORS.gold })}
      ${figureRow(figures, { x, width })}
      ${glass(x, y, column, tall)}${heading(x + 24, y + 38, 'Also on repeat')}
      ${rest.length
    ? rest.map((track, index) => trackCard(track, index, { x: x + 24, y: y + 62 + index * 110, width: column - 44, size: 88 })).join('')
    : words(x + 24, y + 78, 'Just the one song.', { size: 19, color: COLORS.muted })}${names}`;
  }
  const svg = frame({ eyebrow: 'Bread recap', title: model.monthLabel, scope: scopeOf(model), subject: model.subject, ambient: model.ambient, body, footer });
  const text = [
    ...figures.map((entry) => `**${entry.label}:** ${entry.value}`),
    '',
    '**Most played**',
    ...model.tracks.map((track, index) => `${index + 1}. ${track.title} by ${track.author} (${track.count}×)`),
    '',
    footer,
  ].join('\n');
  return { svg, text };
}

// Folds the long tail into one "Everything else" row so the legend fits.
function toOriginRows(origins) {
  const rows = origins.slice(0, MAX_ORIGIN_ROWS).map((entry) => ({
    ...entry,
    label: originLabel(entry.origin),
    color: ORIGINS[entry.origin]?.color ?? OTHER_COLOR,
  }));
  const rest = origins.slice(MAX_ORIGIN_ROWS);
  if (rest.length > 0) {
    const last = rows.pop();
    const folded = [last, ...rest];
    rows.push({
      origin: 'other',
      label: 'Everything else',
      color: OTHER_COLOR,
      count: folded.reduce((sum, entry) => sum + entry.count, 0),
      share: folded.reduce((sum, entry) => sum + entry.share, 0),
    });
  }
  return rows;
}

function donut(rows, total, { cx, cy, radius }) {
  const thick = 36;
  const around = 2 * Math.PI * radius;
  // A small gap between slices reads better than touching arcs, unless one slice is the whole ring.
  const gap = rows.length > 1 ? 5 : 0;
  let offset = 0;
  const slices = rows.map((row) => {
    const length = row.share * around;
    const visible = Math.max(1, length - gap);
    const slice = `<circle cx="${cx}" cy="${cy}" r="${radius}" fill="none" stroke="${row.color}" stroke-width="${thick}"
      stroke-dasharray="${visible.toFixed(2)} ${(around - visible).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 ${cx} ${cy})"/>`;
    offset += length;
    return slice;
  });
  return `<circle cx="${cx}" cy="${cy}" r="${radius}" fill="none" stroke="#ffffff" stroke-opacity="0.08" stroke-width="${thick}"/>${slices.join('')}
    ${wordsThatFit(cx, cy + 14, formatCount(total), { size: 66, least: 30, width: radius * 1.5, weight: 800, align: 'middle' })}
    ${words(cx, cy + 46, 'plays', { size: 20, color: COLORS.muted, align: 'middle' })}`;
}

/** One stacked bar for the platform the audio actually came from. */
function platformPane(platforms, { x, y, width, height }) {
  if (!platforms.length) return '';
  const inner = width - 48;
  let offset = 0;
  const segments = platforms.map((entry) => {
    const long = entry.share * inner;
    const rect = `<rect x="${(x + 24 + offset).toFixed(1)}" y="${y + 56}" width="${Math.max(0, long - 2).toFixed(1)}" height="14" fill="${platformInfo(entry.source).color}"/>`;
    offset += long;
    return rect;
  }).join('');
  const legend = platforms.slice(0, 4).map((entry) => `${platformInfo(entry.source).label} ${percent(entry.share)}`).join('  ·  ');
  return `${glass(x, y, width, height)}${heading(x + 24, y + 38, 'Audio streamed from')}
    <clipPath id="platformClip"><rect x="${x + 24}" y="${y + 56}" width="${inner}" height="14" rx="7"/></clipPath>
    <g clip-path="url(#platformClip)">${segments}</g>
    ${wordsThatFit(x + 24, y + 100, legend, { size: 18, least: 15, color: COLORS.soft, width: inner })}`;
}

function sourcesView(model) {
  const { insights } = model;
  const rows = toOriginRows(insights.origins);
  const [first] = rows;
  const platforms = insights.platforms || [];
  const footer = insights.untracked > 0
    ? `${insights.untracked} older plays were recorded before Bread tracked how songs were requested.`
    : `Counts the last ${insights.detailedHistoryDays} days at most. Radio streams are not counted.`;
  let body = emptyPane(LEFT, TOP, RIGHT - LEFT, BOTTOM - TOP, 'Nothing recorded yet.', 'Play something with /play, a link or the dashboard.');
  if (first) {
    const poster = 416;
    const x = LEFT + poster + GAP;
    const width = RIGHT - x;
    const foot = 124;
    const height = BOTTOM - TOP - (platforms.length ? foot + GAP : 0);
    const step = Math.min(66, (height - 40) / rows.length);
    const start = TOP + (height - step * rows.length) / 2 + step / 2 + 8;
    const most = Math.max(...rows.map((row) => row.share));
    body = `${glass(LEFT, TOP, poster, BOTTOM - TOP)}${donut(rows, insights.tracked, { cx: LEFT + poster / 2, cy: TOP + 222, radius: 148 })}
      ${words(LEFT + poster / 2, BOTTOM - 74, 'Mostly', { size: 19, color: COLORS.muted, align: 'middle' })}
      ${wordsThatFit(LEFT + poster / 2, BOTTOM - 38, first.label, { size: 30, least: 20, width: poster - 60, weight: 800, align: 'middle' })}
      ${glass(x, TOP, width, height)}
      ${rows.map((row, index) => {
    const y = Math.round(start + index * step);
    return `<circle cx="${x + 33}" cy="${y - 7}" r="8" fill="${row.color}"/>
        ${words(x + 54, y, row.label, { size: 21, weight: 700, width: 256 })}
        ${bar({ x: x + 316, y: y - 11, width: 176, share: row.share / most, color: row.color, height: 8 })}
        ${words(x + width - 104, y, `${formatCount(row.count)}×`, { size: 19, color: COLORS.muted, align: 'end' })}
        ${words(x + width - 26, y, percent(row.share), { size: 22, weight: 800, align: 'end' })}`;
  }).join('')}
      ${platformPane(platforms, { x, y: BOTTOM - foot, width, height: foot })}`;
  }
  const svg = frame({
    eyebrow: eyebrow(model),
    title: model.isMember ? 'How they request music' : 'Where the music came from',
    scope: scopeOf(model),
    subject: model.subject,
    tint: first?.color,
    body,
    footer,
  });
  const text = [
    ...rows.map((row) => `**${row.label}:** ${row.count} (${percent(row.share)})`),
    insights.platforms?.length
      ? `\n**Audio from:** ${insights.platforms.map((entry) => `${platformInfo(entry.source).label} ${percent(entry.share)}`).join(', ')}`
      : '',
  ].join('\n').trim() || 'Nothing recorded yet.';
  return { svg, text };
}

/** The day as a clock face with midnight on top: the longer the ray, the more was played in that hour. */
function dayClock(counts, peak, { cx, cy }) {
  const near = 122;
  const far = 218;
  const max = Math.max(1, ...counts);
  const at = (hour, distance) => {
    const angle = (hour / 24) * 2 * Math.PI - Math.PI / 2;
    return [(cx + Math.cos(angle) * distance).toFixed(1), (cy + Math.sin(angle) * distance).toFixed(1)];
  };
  const rays = counts.map((count, hour) => {
    const [ax, ay] = at(hour + 0.5, near);
    const [bx, by] = at(hour + 0.5, near + (count ? Math.max(3, (count / max) * (far - near)) : 0.1));
    const color = hour === peak ? COLORS.gold : count ? COLORS.accent : '#ffffff';
    return `<line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}" stroke="${color}" stroke-width="${count ? 18 : 8}"${count ? '' : ' stroke-opacity="0.16"'} stroke-linecap="round"/>`;
  }).join('');
  const marks = [0, 6, 12, 18].map((hour) => {
    const [x, y] = at(hour, near - 27);
    return words(Number(x), Number(y) + 7, String(hour).padStart(2, '0'), { size: 18, weight: 700, color: COLORS.muted, align: 'middle' });
  }).join('');
  return `${rays}${marks}
    ${words(cx, cy + 6, hourLabel(peak), { size: 38, weight: 800, align: 'middle' })}
    ${words(cx, cy + 36, 'peak hour', { size: 18, color: COLORS.muted, align: 'middle' })}`;
}

function rhythmView(model) {
  const busiest = maxIndex(model.weekdayCounts);
  const day = busiest === -1 ? '-' : WEEKDAYS[busiest];
  const perDay = model.avgPerDay.toFixed(1);
  const x = 560;
  let body = emptyPane(LEFT, TOP, RIGHT - LEFT, BOTTOM - TOP, 'No plays recorded in this period.');
  if (model.hourCounts.some((count) => count > 0)) {
    const y = TOP + 112 + GAP;
    body = `${glass(LEFT, TOP, x - GAP - LEFT, BOTTOM - TOP)}
      ${words(LEFT + 24, TOP + 38, 'By hour', { size: 20, weight: 700, color: COLORS.soft })}${aside(x - GAP - 24, TOP + 38, model.timeZone, 250)}
      ${dayClock(model.hourCounts, model.mostActiveHour ?? -1, { cx: (LEFT + x - GAP) / 2, cy: TOP + 288 })}
      ${figureRow([
    { label: 'Active days', value: formatCount(model.activeDays) },
    { label: 'Plays a day', value: perDay },
    { label: 'Best streak', value: `${model.streak}d` },
  ], { x, width: RIGHT - x })}
      ${glass(x, y, RIGHT - x, BOTTOM - y)}${heading(x + 24, y + 38, 'By weekday')}${aside(RIGHT - 24, y + 38, `${FULL_WEEKDAYS[busiest] ?? 'No day'} is the loudest`)}
      ${columnChart({ x: x + 14, y: y + 44, width: RIGHT - x - 28, height: BOTTOM - y - 52, values: model.weekdayCounts, labels: WEEKDAYS, highlight: busiest, most: 44 })}`;
  }
  const svg = frame({
    eyebrow: eyebrow(model),
    title: 'When the music plays',
    scope: scopeOf(model),
    subject: model.subject,
    ambient: model.ambient,
    body,
    footer: model.historyScoped ? `Patterns use the last ${model.retentionDays} days.` : `${plural(model.plays, 'play')} in this period.`,
  });
  const text = [
    `**Peak hour:** ${hourLabel(model.mostActiveHour)}`,
    `**Busiest day:** ${day}`,
    `**Active days:** ${formatCount(model.activeDays)}`,
    `**Per active day:** ${perDay}`,
    `**Best streak:** ${model.streak} days`,
    `Hours are shown in ${model.timeZone}.`,
  ].join('\n');
  return { svg, text };
}

function capitalize(value) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function signed(value) {
  const number = Math.round(Number(value) || 0);
  return `${number > 0 ? '+' : number < 0 ? '−' : ''}${formatCount(Math.abs(number))}`;
}

function arcadeView(model) {
  const { stats } = model;
  const net = stats.totalPayout - stats.totalWagered;
  const winRate = stats.games ? stats.wins / stats.games : 0;
  const figures = [
    { label: 'Games', value: formatCount(stats.games) },
    model.isMember
      ? { label: 'Win rate', value: percent(winRate) }
      : { label: 'Players', value: formatCount(model.playerCount) },
    { label: 'Net BREAD', value: signed(net), color: net >= 0 ? COLORS.good : COLORS.bad },
    { label: 'Biggest payout', value: formatCount(stats.biggestPayout), color: COLORS.gold },
  ];
  const games = Object.entries(stats.byGame)
    .sort((left, right) => right[1].games - left[1].games)
    .slice(0, 5);

  const y = TOP + 112 + GAP;
  const tall = BOTTOM - y;
  const right = 704;
  const wide = right - GAP - LEFT;
  const inner = wide - 48;
  const x = LEFT + 24;
  let body = `${figureRow(figures)}${emptyPane(LEFT, y, RIGHT - LEFT, tall, 'No Arcade games played yet.', 'Try /slots or /blackjack.')}`;
  if (stats.games) {
    let offset = 0;
    const record = /** @type {[number, string][]} */ ([[stats.wins, COLORS.good], [stats.losses, COLORS.bad], [stats.draws, COLORS.muted]]).map(([count, color]) => {
      const long = (count / stats.games) * inner;
      const rect = count ? `<rect x="${(x + offset).toFixed(1)}" y="${y + 54}" width="${Math.max(0, long - 2).toFixed(1)}" height="14" fill="${color}"/>` : '';
      offset += long;
      return rect;
    }).join('');
    const most = Math.max(1, ...games.map(([, value]) => value.games));
    const rows = games.map(([name, value], index) => {
      const line = y + 154 + index * 50;
      return `${words(x, line, capitalize(name), { size: 21, weight: 700, width: 240 })}
        ${words(x + inner, line, `${plural(value.games, 'game')}, ${plural(value.wins || 0, 'win')}`, { size: 18, color: COLORS.muted, align: 'end' })}
        ${bar({ x, y: line + 11, width: inner, share: value.games / most, color: index ? COLORS.accent : COLORS.gold })}`;
    }).join('');
    const sideWidth = RIGHT - right;
    const side = model.isMember
      ? `${heading(right + 24, y + 38, 'Economy')}${[
        ['Wagered', formatCount(stats.totalWagered)],
        ['Paid out', formatCount(stats.totalPayout)],
        ['Balance now', model.balance === null ? '-' : formatCount(model.balance)],
        ['Favourite', games[0] ? capitalize(games[0][0]) : '-'],
      ].map(([label, value], index) => `${words(right + 24, y + 104 + index * 74, label, { size: 20, color: COLORS.muted })}
        ${words(RIGHT - 24, y + 106 + index * 74, value, { size: 27, weight: 800, align: 'end', width: 240 })}`).join('')}`
      : `${heading(right + 24, y + 38, 'Top players')}${model.players.map((player, index) => {
        const won = player.totalPayout - player.totalWagered;
        const line = y + 84 + index * 64;
        return `${words(right + 24, line, `${index + 1}. ${player.name}`, { size: 21, weight: 700, width: sideWidth - 170 })}
          ${words(right + 24, line + 25, `${plural(player.games, 'game')}, ${plural(player.wins, 'win')}`, { size: 17, color: COLORS.muted })}
          ${words(RIGHT - 24, line + 12, signed(won), { size: 23, weight: 800, color: won >= 0 ? COLORS.good : COLORS.bad, align: 'end' })}`;
      }).join('')}`;
    body = `${figureRow(figures)}
      ${glass(LEFT, y, wide, tall)}${heading(x, y + 38, 'Record')}
      ${aside(x + inner, y + 38, `${plural(stats.wins, 'win')} · ${stats.losses} lost · ${plural(stats.draws, 'draw')}`)}
      <clipPath id="recordClip"><rect x="${x}" y="${y + 54}" width="${inner}" height="14" rx="7"/></clipPath>
      <g clip-path="url(#recordClip)">${record}</g>
      ${heading(x, y + 110, 'Games')}${rows}
      ${glass(right, y, sideWidth, tall)}${side}`;
  }

  const svg = frame({
    eyebrow: 'Bread stats · All time',
    title: 'Arcade record',
    scope: scopeOf(model),
    subject: model.subject,
    tint: '#b07a2e',
    body,
    footer: 'Arcade records are all-time for this server.',
  });
  const text = [
    `**Games:** ${stats.games} (${stats.wins}W / ${stats.losses}L / ${stats.draws}D)`,
    `**Net BREAD:** ${signed(net)} · wagered ${stats.totalWagered} · biggest payout ${stats.biggestPayout}`,
    ...games.map(([name, value]) => `**${name}:** ${value.games} games, ${value.wins || 0} wins`),
    ...(model.isMember ? [] : model.players.map((player, index) => `${index + 1}. ${player.name}: ${signed(player.totalPayout - player.totalWagered)}`)),
  ].join('\n');
  return { svg, text };
}

const GAME_NAMES = { 'rps-duel': 'RPS duel' };
const OUTCOMES = { win: ['Won', COLORS.good], loss: ['Lost', COLORS.bad], draw: ['Draw', COLORS.muted] };

function agoLabel(ms) {
  const minutes = Math.max(0, Math.floor(ms / 60_000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  return hours < 48 ? `${hours} h ago` : `${Math.floor(hours / 24)} days ago`;
}

function gamesView(model) {
  const games = model.recent.map((one) => {
    const [word, color] = OUTCOMES[one.outcome] ?? OUTCOMES.draw;
    return { ...one, word, color, title: GAME_NAMES[one.game] ?? capitalize(one.game), net: one.payout - one.bet, ago: agoLabel(model.now - one.at) };
  });
  let body = emptyPane(LEFT, TOP, RIGHT - LEFT, BOTTOM - TOP, 'No bets here yet.', 'Games are listed from now on. Try /blackjack or /coinflip.');
  if (games.length) {
    const step = 50;
    const x = LEFT + 28;
    const right = RIGHT - 28;
    body = `${glass(LEFT, TOP, RIGHT - LEFT, BOTTOM - TOP)}${games.map((one, index) => {
      const y = TOP + 46 + index * step;
      return `${index ? `<rect x="${x}" y="${y - 32}" width="${right - x}" height="1" fill="#ffffff" fill-opacity="0.07"/>` : ''}
        ${words(x, y, one.title, { size: 21, weight: 700, width: 150 })}
        ${words(x + 150, y, one.word, { size: 19, weight: 700, color: one.color })}
        ${one.name ? words(x + 216, y, one.name, { size: 18, weight: 700, color: COLORS.soft, width: 160 }) : ''}
        ${words(x + (one.name ? 388 : 216), y, one.note, { size: 18, color: COLORS.muted, width: 330 })}
        ${words(right - 260, y, `bet ${formatCount(one.bet)}`, { size: 18, color: COLORS.muted, align: 'end' })}
        ${words(right - 124, y, one.ago, { size: 17, color: COLORS.muted, align: 'end' })}
        ${words(right, y, signed(one.net), { size: 22, weight: 800, color: one.net > 0 ? COLORS.good : one.net < 0 ? COLORS.bad : COLORS.muted, align: 'end' })}`;
    }).join('')}`;
  }
  const svg = frame({
    eyebrow: `Bread stats · Last ${games.length > 1 ? `${games.length} bets` : 'bets'}`,
    title: 'Recent games',
    scope: scopeOf(model),
    subject: model.subject,
    tint: '#b07a2e',
    body,
    footer: 'On the right: what each game added or took once the bet was paid.',
  });
  const text = games.map((one) => `**${one.title}** · ${[one.word, one.name, one.note, `bet ${one.bet}`, one.ago].filter(Boolean).join(' · ')} · **${signed(one.net)}**`).join('\n') || 'No bets here yet.';
  return { svg, text };
}

const BUILDERS = { overview: overviewView, top: topView, month: monthView, sources: sourcesView, rhythm: rhythmView, arcade: arcadeView, games: gamesView };

function buildView(view, model) {
  const builder = BUILDERS[view] ?? overviewView;
  return builder(model);
}

module.exports = { VIEWS, buildView, monthLabel, platformInfo, toOriginRows };
