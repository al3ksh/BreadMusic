// Renders the /stats images used on the landing page and in the README.
// Same renderer as the bot, sample numbers. Run from the repo root: node web/preview/stats-assets.cjs
const fs = require('node:fs/promises');
const path = require('node:path');
const sharp = require('sharp');
const { loadModel } = require('../../src/stats/panel');
const { buildView } = require('../../src/stats/views');
const { renderSvg } = require('../../src/stats/card');

const assets = path.resolve(process.env.PREVIEW_ASSETS || path.join(__dirname, '../public/assets/landing-preview'));
const DAY_MS = 24 * 60 * 60 * 1000;
const dayKey = (daysAgo) => new Date(Date.now() - daysAgo * DAY_MS).toISOString().slice(0, 10);

const people = [['maya', 'Maya', 640], ['remi', 'Remi', 455], ['jun', 'Jun', 298], ['rosa', 'Rosa', 214], ['sam', 'Sam', 121]];
const covers = [
  ['instant-crush', 'Instant Crush', 'Daft Punk', 58],
  ['not-like-us', 'Not Like Us', 'Kendrick Lamar', 47],
  ['bubbletea', 'BUBBLETEA', 'Quebonafide', 41],
  ['less-i-know', 'The Less I Know The Better', 'Tame Impala', 36],
  ['new-gold', 'New Gold', 'Gorillaz', 29],
];
const lastDays = [9, 14, 6, 11, 17, 26, 19, 8, 12, 10, 15, 21, 31, 13];
const hourCounts = [4, 1, 0, 0, 0, 0, 0, 2, 5, 7, 11, 9, 13, 16, 14, 19, 24, 31, 38, 46, 57, 49, 27, 11];
const weekdayCounts = [44, 39, 48, 52, 71, 86, 44];

const details = {
  listenedMs: (5 * 24 + 7) * 60 * 60 * 1000,
  activeDays: 33,
  longestStreakDays: 19,
  averagePerActiveDay: 11.6,
  autoplayPlays: 84,
  retainedEventCount: 384,
  historyScoped: true,
  hourCounts,
  weekdayCounts,
  mostActiveHour: hourCounts.indexOf(Math.max(...hourCounts)),
  timeZone: 'Europe/Warsaw',
};
const artists = (counts) => ['Daft Punk', 'Kendrick Lamar', 'Tame Impala', 'Quebonafide', 'Gorillaz'].map((name, index) => ({ name, count: counts[index] }));
const share = (rows, total) => rows.map(([key, count]) => ({ key, count, share: count / total }));

async function main() {
  const art = Object.fromEntries(await Promise.all(covers.map(async ([id]) => {
    const jpeg = await sharp(path.join(assets, `${id}.jpg`)).resize(256, 256).jpeg({ quality: 86 }).toBuffer();
    return [id, `data:image/jpeg;base64,${jpeg.toString('base64')}`];
  })));
  const tracks = (scale) => covers.map(([id, title, author, count]) => ({ title, author, count: Math.round(count * scale), artwork: id }));
  const users = (scale) => people.map(([userId, displayName, count]) => ({ userId, displayName, count: Math.round(count * scale) }));
  const data = {
    getGuildInsights: () => ({
      summary: { totalPlays: 1834, uniqueTracks: 612, uniqueUsers: 9 },
      topTracks: tracks(1), topUsers: users(1),
      details: { ...details, topArtists: artists([137, 112, 94, 81, 63]) },
      trend14d: lastDays.map((count, index) => ({ dateKey: dayKey(lastDays.length - 1 - index), count })),
      detailedHistoryDays: 35,
    }),
    getMonthInsights: () => ({
      summary: { totalPlays: 341, uniqueTracks: 158, uniqueUsers: 8 },
      topTracks: tracks(0.32), topUsers: users(0.17),
      details: { ...details, listenedMs: 21.5 * 60 * 60 * 1000, activeDays: 21, topArtists: artists([34, 27, 23, 19, 14]) },
      busiestDay: dayKey(1), busiestDayPlays: 31, detailedHistoryDays: 35,
    }),
    getOriginInsights: () => ({
      total: 384, tracked: 384, untracked: 0, detailedHistoryDays: 35,
      origins: share([['spotify', 118], ['search', 96], ['autoplay', 84], ['library', 41], ['youtube', 29], ['upload', 16]], 384).map(({ key, ...row }) => ({ origin: key, ...row })),
      platforms: share([['youtube', 249], ['spotify', 81], ['soundcloud', 38], ['localupload', 16]], 384).map(({ key, ...row }) => ({ source: key, ...row })),
    }),
    getGuildArcadeStats: () => ({
      games: 1026, wins: 447, losses: 531, draws: 48, totalWagered: 61200, totalPayout: 58450, biggestPayout: 4800,
      byGame: { slots: { games: 402, wins: 141 }, blackjack: { games: 286, wins: 138 }, roulette: { games: 171, wins: 78 }, coinflip: { games: 104, wins: 58 }, dice: { games: 63, wins: 32 } },
      players: [
        { userId: 'remi', games: 281, wins: 133, totalWagered: 15200, totalPayout: 17450 },
        { userId: 'maya', games: 244, wins: 109, totalWagered: 13900, totalPayout: 14620 },
        { userId: 'rosa', games: 187, wins: 82, totalWagered: 9800, totalPayout: 9560 },
        { userId: 'jun', games: 152, wins: 61, totalWagered: 9100, totalPayout: 7300 },
        { userId: 'sam', games: 98, wins: 38, totalWagered: 7400, totalPayout: 4900 },
      ],
      playerCount: 8,
    }),
    attachArtwork: async (list) => list.map((track) => ({ ...track, art: art[track.artwork] })),
  };
  const guild = { name: 'Bread Bakery', members: { cache: new Map(people.map(([id, displayName]) => [id, { displayName }])) } };
  for (const view of ['overview', 'top', 'month', 'sources', 'rhythm', 'arcade']) {
    const model = await loadModel({ guild, guildId: 'sample', view, range: 'all', data });
    await fs.writeFile(path.join(assets, `stats-${view}.png`), await renderSvg(buildView(view, model).svg));
  }
  console.log('Rendered six /stats images with sample numbers.');
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
