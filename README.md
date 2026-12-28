<div align="center">

<a href="https://breadmusic.aleksh.xyz"><img src="docs/readme/banner.svg" alt="Bread Music" width="100%"></a>

### A self-hosted Discord music bot that plays together with the whole room.

Lavalink playback, autoplay that learns what your server likes, a Discord Activity,
a live dashboard, synced lyrics and an arcade, all from one stack you run yourself.

[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-8b7cf6?style=flat-square)](LICENSE)
![Node.js 22](https://img.shields.io/badge/node-22-5fa04e?style=flat-square&logo=nodedotjs&logoColor=white)
![discord.js](https://img.shields.io/badge/discord.js-14-5865f2?style=flat-square&logo=discord&logoColor=white)
![Lavalink 4](https://img.shields.io/badge/lavalink-4-f0b429?style=flat-square)
![Next.js](https://img.shields.io/badge/next.js-dashboard-111?style=flat-square&logo=nextdotjs&logoColor=white)
![Docker](https://img.shields.io/badge/docker-compose-2496ed?style=flat-square&logo=docker&logoColor=white)

**[Website](https://breadmusic.aleksh.xyz)** ·
**[Try it in the browser](https://breadmusic.aleksh.xyz/#playground)** ·
[Self-host](#quick-start) ·
[Commands](#commands) ·
[Configuration](#configuration)

</div>

---

## Why Bread

Most music bots give you a `/play` command and a queue. Bread treats the voice
channel as a shared listening room: everyone sees the same player, queue and
lyrics in Discord, in an Activity and on the web, and when the queue runs out
the bot keeps going with music that fits the people in the room.

<br>

<img src="docs/readme/activity.webp" alt="The Bread Activity: dragging a song up the queue, finding a new one and opening karaoke" width="100%">

### The Activity: a player inside the voice channel

Open Bread from the voice channel's Activity shelf and everyone gets the same live
player: artwork, seek bar, a queue you drag into order, search, uploads, playlists,
a radio tuner, the sound panel and karaoke. Click the cover and the lyrics take over
the room.

Permissions follow your server settings. Members without control still get the
read-only view and can start a vote skip.

<br>

<table>
<tr>
<td width="50%">
<img src="web/public/assets/landing-preview/stats-overview.webp" alt="Bread /stats overview image">
</td>
<td width="50%" valign="middle">

### `/stats`: your listening history as a picture

One command renders a card for the server or for one member: plays and hours
listened, top tracks and artists, the month so far, where songs came from, the
busiest hours and the arcade leaderboard. A menu under the image switches views.

</td>
</tr>
<tr>
<td width="50%" valign="middle">

### The Arcade: something to do between songs

Slots, roulette, blackjack, rock-paper-scissors duels, dice and coin flips,
rendered as animated cards and paid in **BREAD**, a play currency earned by
listening, hourly rewards and shifts at the bakery. Spend it on new breads, a
bakery, tiny crimes or a very silly stock market, or type `all` and find out. It is
never sold and never worth money.

</td>
<td width="50%">
<img src="web/public/assets/landing-preview/slots-1.gif" alt="Bread Arcade slots animation">
<img src="web/public/assets/landing-preview/carousel-blackjack.png" alt="A blackjack hand with a toast for a king" width="32%">
<img src="web/public/assets/landing-preview/carousel-roulette.png" alt="The roulette wheel" width="32%">
<img src="web/public/assets/landing-preview/carousel-rps.png" alt="A rock-paper-scissors duel" width="32%">
</td>
</tr>
</table>

<br>

<table>
<tr>
<td width="50%"><img src="web/public/assets/landing-preview/town-bakery.webp" alt="A pixel-art bakery with an oven, full shelves and a croissant in a chef's hat behind the counter"></td>
<td width="50%"><img src="web/public/assets/landing-preview/town-plot.webp" alt="A plot with a caravan, a yacht on the lawn, a lighthouse, flamingos and a moon on a ladder"></td>
</tr>
</table>

### A small town runs on it

Your bakery earns while you are away and earns more while you listen. The money
goes to a plot of land and things nobody needs, or it goes missing in a heist and
turns up on the front page.

<details>
<summary><b>Walk around the town</b>: the paper, the market, the auction and an invoice from a goose</summary>

<br>

<table>
<tr>
<td width="50%" valign="top">
<img src="web/public/assets/landing-preview/town-paper.webp" alt="The Daily Crumb, front page: Goose assaults guard">
<br><b>/heist</b>: a crew, a plan, and a newspaper that remembers it differently.
</td>
<td width="50%" valign="top">
<img src="web/public/assets/landing-preview/town-card.webp" alt="A player card with a cinnamon roll, its balance, titles, pets and plot">
<br><b>/balance</b>: your money, your job, your pets and whatever is in your pockets.
</td>
</tr>
<tr>
<td width="50%" valign="top">
<img src="docs/readme/town-market.webp" alt="The Bread Exchange: five companies and the newcomer of the week, their charts and the latest headlines">
<br><b>/market</b>: five companies that react to headlines like "Vat four has escaped", and a new one every week that ends on the moon or bankrupt.
</td>
<td width="50%" valign="top">
<img src="docs/readme/town-auction.webp" alt="An auction house selling a wind-up pigeon as lot 16">
<br><b>The auction</b>: one useless thing every weekend. No returns, no explanations.
</td>
</tr>
<tr>
<td width="50%" valign="top">
<img src="docs/readme/town-shop.webp" alt="Today's shelf in the bread shop: cinnamon roll, space bread and a mouldy slice">
<br><b>/shop</b>: breads for the runner. They change the look, not the game.
</td>
<td width="50%" valign="top">
<img src="docs/readme/town-invoice.webp" alt="An invoice for eye contact, signed by a goose and stamped Approved by a goose">
<br><b>/prank</b>: send a friend an invoice. Nobody owes anybody anything.
</td>
</tr>
</table>

</details>

<br>

<img src="docs/readme/runner.webp" alt="The runner game: a loaf of bread jumps to the beat and beats a furious toaster" width="100%">

### And there is a game in there

A loaf of bread, a track that builds and drops like a real song, and kitchen
appliances that would rather see you toasted. It waits in the Activity for the
moments when nothing is playing, and good runs pay BREAD. The website hides a copy
too, for anyone who catches enough falling bread.

<br>

### And everything around it

| | |
| --- | --- |
| **Autoplay that learns** | Likes, dislikes and skips shape what comes next. The next pick is ready before the queue ends, you can see it and reroll it, and recently played tracks stay out. |
| **Live radio** | `/radio` finds stations by name, genre or country, or plays a stream or Radio Garden link. Starred stations come first everywhere. |
| **Sound panel** | Presets like Bassboost and Nightcore, a 6-band EQ, speed and pitch. Save up to 15 of your own sounds. |
| **Your library** | Liked tracks and personal playlists: start one from nothing, save the queue, import from Spotify, YouTube or SoundCloud, share them with a code. |
| **Synced lyrics** | LRCLIB lyrics that follow the track, with autoscroll and a karaoke view in the Activity and dashboard. |
| **Web dashboard** | Live player and queue, your library, the sound panel, history, uploads, server settings, DJ roles and the economy, updated over SSE. |
| **Shared control** | Dashboard access levels, a DJ role, vote skip that stays in sync across Discord, the Activity and the web. |
| **Survives restarts** | After a restart or a redeploy Bread rejoins and carries on from the same second, with the queue, volume, loop and sound as they were. History, settings and taste profiles live in SQLite. |
| **Waits out an outage** | When the internet drops, the queue is held instead of burnt through, and the music carries on from the same second once the connection is back. |

---

## How it fits together

<img src="docs/readme/flow.svg" alt="Discord talks to the Bread bot. The bot plays audio through Lavalink, serves the web app, keeps its data in SQLite and asks Deezer, LRCLIB, Spotify and Gemini about music." width="100%">

| Component | What it does |
| --- | --- |
| **Bot** | Slash commands, buttons and menus, playback orchestration, autoplay |
| **API** | OAuth, dashboard and Activity data, player actions, live SSE updates |
| **Lavalink** | Audio loading and streaming, filters, YouTube and Spotify source plugins |
| **Web** | Public landing with a silent demo, the dashboard and the Discord Activity |
| **SQLite + sessions** | Guild config, queues, history, library, economy and encrypted OAuth sessions |

---

## Quick start

You need Node.js 22, Java 25 (for Lavalink), a Discord application with a bot
token and, optionally, Spotify developer credentials.

### With Docker (recommended)

```bash
git clone https://github.com/al3ksh/BreadMusic.git
cd BreadMusic
cp env.docker .env                                         # fill in, see Configuration
cp lavalink/application.example.yml lavalink/application.yml
docker compose up -d --build
docker compose exec bot npm run register
```

| Service | Port | Container |
| --- | --- | --- |
| Lavalink | 2333 | `breadmusic-lavalink` |
| Bot API | 3001 | `breadmusic-bot` |
| Web | 3000 | `breadmusic-web` |

Source code is baked into the images, so after pulling changes rebuild the
services that changed. Compose mounts `./data`, `./lavalink/application.yml`
and `./lavalink/plugins`, and applies bounded CPU and memory limits that can be
overridden with the `LAVALINK_*_LIMIT`, `BOT_*_LIMIT` and `WEB_*_LIMIT` variables.

<details>
<summary><b>Local development without Docker</b></summary>

```powershell
npm install
npm install --prefix web
Copy-Item .env.example .env
npm run register
```

Then start the stack in three terminals:

```powershell
npm run dev:lavalink   # Lavalink  http://localhost:2333
npm run dev:api        # Bot + API http://localhost:3001
npm run dev:web        # Web       http://localhost:3000
```

Slash commands are registered globally and Discord can take up to an hour to
propagate changes. `DISCORD_GUILD_ID`, `COMMAND_GUILD_IDS` and
`COMMAND_CLEANUP_GUILD_IDS` are only used to remove legacy guild-scoped commands.

</details>

---

## Configuration

The minimum `.env`:

```ini
DISCORD_TOKEN=bot_token
DISCORD_CLIENT_ID=application_id
DISCORD_CLIENT_SECRET=oauth_client_secret
SESSION_SECRET=long_random_value
WEB_URL=http://localhost:3000

LAVALINK_HOST=127.0.0.1
LAVALINK_PORT=2333
LAVALINK_PASSWORD=replace-with-a-long-random-password
LAVALINK_SECURE=false
```

The Discord OAuth redirect must be exactly `{WEB_URL}/api/auth/callback`. In
production, `WEB_URL` is the public HTTPS origin; it is passed to both the bot and
the web container. [`.env.example`](.env.example) lists every option.

<details>
<summary><b>Spotify and Gemini</b></summary>

```ini
SPOTIFY_CLIENT_ID=spotify_client_id
SPOTIFY_CLIENT_SECRET=spotify_client_secret

# Optional AI discovery and ranking for autoplay (key from Google AI Studio)
GEMINI_AUTOPLAY_ENABLED=true
GEMINI_API_KEY=
GEMINI_AUTOPLAY_MODEL=gemini-3.5-flash-lite
```

Without these keys autoplay still works. It gets similar music from Deezer,
which needs no key. Only music metadata is sent to Gemini and Deezer, never
Discord IDs or usernames.

</details>

<details>
<summary><b>Autoplay in detail</b></summary>

- The next pick is prepared before the queue ends, so skipping an autoplay track
  starts the next one right away. It never jumps ahead of tracks people queued.
- Candidates come from several sources at once: YouTube Radio mixes, Deezer
  similar tracks, searches seeded from recent manual requests and, when enabled,
  Gemini discovery. A local scorer ranks them, optionally re-ranked by Gemini.
- Each server keeps a taste profile in SQLite. 👍 and 👎, quick skips and recent
  plays all count, and the profile survives restarts.
- Tracks played in the server in the last three days are skipped, as are
  disliked tracks (`/autoplay disliked` lists them) and too many songs by the same artist.
- The up-next pick is shown in Discord, the dashboard and the Activity and can be
  rerolled with `/autoplay next`. When nothing fits, Bread says so instead of
  going quiet.
- Local uploads are never used as recommendation seeds.

</details>

<details>
<summary><b>Local uploads and artwork</b></summary>

Uploads are limited to 256 MB per file and 1 GB for `data/uploads` by default.
When the quota is reached the oldest uploads go first, except files used by a
player, a queue or a persistent queue being restored. Playback and cover URLs are
HMAC-signed, expire after 24 hours and are renewed in live snapshots and restored
queues.

```ini
UPLOAD_STORAGE_LIMIT_MB=1024
UPLOAD_SIGNING_SECRET=long_random_value
```

Embedded cover art (ID3/APIC, FLAC pictures, M4A tags) is extracted locally in a
single sandboxed subprocess with a four-second deadline, then stored as a
metadata-free JPEG of at most 512 × 512 pixels next to the upload. Failed or slow
extractions never block playback. Discord embeds need `WEB_URL` to be the public
HTTPS origin with `/api/uploads` routed to the bot.

</details>

<details>
<summary><b>Private guild access</b></summary>

Bread can stay publicly installable while only serving an allowlist of servers:

```ini
GUILD_ACCESS_MODE=allowlist
ALLOWED_GUILD_IDS=123456789012345678,987654321098765432
PRIVATE_ACCESS_CONTACT=your_discord_name
```

Other servers keep the installed bot, but commands reply with a private-access
notice, 24/7 playback is not restored there and the dashboard hides them. An
empty allowlist denies every server; `GUILD_ACCESS_MODE=public` lifts the restriction.

</details>

<details>
<summary><b>Arcade rendering, stats time zone and health checks</b></summary>

- `ARCADE_ANIMATION_WORKERS` (`1`-`4`, default `2`) sizes the GIF worker pool.
  Use `1`-`2` on a Raspberry Pi. Requests above the limit get a static PNG instead
  of waiting.
- `STATS_TIME_ZONE` (an IANA zone such as `Europe/Warsaw`, default `UTC`) sets the
  hours shown in `/stats`.
- `GET /api/healthz` returns `200` only when Discord is ready and a Lavalink node is
  connected, otherwise `503`, without exposing guild or user data.
- The landing demo uses a sample catalogue by default. Live demo search runs on an
  isolated worker; see [landing release and rollback](docs/landing-release.md).

</details>

---

## Who can do what

Each server picks who can open the dashboard: `admin` (Manage Server, the
default), `dj` or `members`. Change it from the dashboard settings or with
`/config set dashboard_access`.

| Capability | Member | DJ | Admin |
| --- | :---: | :---: | :---: |
| Status, history and lyrics | ✅ | ✅ | ✅ |
| Basic player controls | in voice | ✅ | ✅ |
| Queue management and sound | | ✅ | ✅ |
| Local audio uploads | | ✅ | ✅ |
| Server settings | | | ✅ |
| Economy administration | | | ✅ |
| Remote control / send as bot | | | ✅ |

When a DJ role is set, only admins, moderators and members with that role are
DJs. Everyone else can still skip by vote: Bread opens one shared vote, lists the
voters and keeps it in sync with the dashboard and the Activity. With no DJ role,
every member counts as a DJ.

---

## Commands

| Playback | |
| --- | --- |
| `/play <query>` | Play or queue a track, playlist or link |
| `/radio <station>` | Live radio by name, genre or country, or a stream / Radio Garden link |
| `/pause` · `/resume` · `/skip` · `/stop` | The usual |
| `/back` · `/replay` · `/seek` · `/volume` | Go back, replay, jump, set the level |
| `/sleep` | Fade the music out and leave after so many minutes, up to 12 hours |
| `/loop` · `/shuffle` | Change how the queue plays |
| `/autoplay` | Toggle it, `like`, `dislike`, `next` to reroll, `disliked` to review |

| Queue, sound and library | |
| --- | --- |
| `/queue` · `/remove` · `/move` · `/skipto` · `/clearqueue` | Manage what's coming up |
| `/sound` | Presets, 6-band EQ, speed and pitch; `Save as…` keeps your own |
| `/history` | Recently played, ready to queue again |
| `/liked` · `/playlist` | Your liked tracks and playlists: play, save, add, import, share |

| Everything else | |
| --- | --- |
| `/lyrics [query]` | Lyrics for the current track or `artist - title` |
| `/stats` | Overview, top, monthly recap, sources, rhythm, arcade and recent games as an image |
| `/slots` · `/roulette` · `/blackjack` · `/rps` · `/dice` · `/coinflip` | The Arcade. Bets take a number or `all`, and slots up to 500 a spin |
| `/today` | What you can collect right now, and when the rest is back |
| `/work` · `/hourly` · `/balance` · `/leaderboard` · `/bank` | Your BREAD |
| `/afterlife` | A shift at the desk where the dead check in: read the file, check the list, stamp up, down or back home. One shift a day with the same list for everybody, up to 1500 BREAD, and one person with no right answer: see how all the other clerks decided |
| `/rent` | A solo dice game about six months of rent. After every month somebody moves in and bends the rules: 39 of them, from a brother-in-law to a goose. Play as often as you like, the best game in three hours pays |
| `/shop` · `/bakery` · `/market` | Ways to spend it, grow it or lose it slowly |
| `/lottery` | Drawn every Sunday at 15:00 UTC, even with one player: the house holds five tickets of its own, and when it wins the pot stays and grows. The result is in The Daily Crumb |
| `/heist` | Two to eight people rob a bank together: secret pieces of the code, a shared alarm, and the front page of The Daily Crumb at the end. Three sizes, from 100 to 2,000 BREAD to join, and nobody knows how full the vault is |
| `/plot` | A piece of land behind the town and 24 things to put on it, from plastic flamingos to a second moon. None of them does anything. Stay in debt for three days and the bailiff takes one until you pay |
| `/alley` | A black market with three things a day: a lawyer, a blueprint, a goose for hire. Each one helps once |
| `/notice` | A paid notice in The Daily Crumb. With a town channel set (`/config set town_channel`), the paper comes out every evening, and on a dead day it reports on somebody else's life |
| `/auction` | One unique, useless thing under the hammer in the town channel, from Friday 19:00 to Sunday 20:00. Whoever is outbid gets their BREAD back at once |
| `/prank goose` `sign` `invoice` | Harmless jokes on servers with a town channel: a rude goose in front of their card, a yard sign, or an invoice for nothing. `/rob peace` keeps you out of them |
| `/crime` · `/rob` | Ways to lose it faster. A bad day can end up to 1,000 BREAD in debt. Odd things you bring home from `/crime` help in a `/heist`. `/rob` shows the odds first: get away with up to a quarter of what they carry, or get caught and pay as much, into debt if you have to. Banked BREAD is safe, and `/rob peace` opts you out |
| `/dashboard` · `/config` · `/help` | Open the dashboard, change settings, list every command. Bread deletes its answers five minutes after the last click and finished games after ten; `/config set tidy_messages` turns that off |

---

## Development

```powershell
npm test                                    # bot unit tests
npm run test:landing --prefix web           # landing demo tests
npx tsc --noEmit -p web                     # web type check
node web/preview/bot-contract.cjs --check   # demo matches the real bot embeds
npm run build --prefix web                  # production web build
docker compose config                       # compose validation
```

<details>
<summary><b>Repository layout and runtime data</b></summary>

```text
src/
  bot.js           Discord client and Lavalink events
  server.js        OAuth, dashboard and Activity API
  commands/        slash commands, grouped by domain
  dashboard/       access and capability rules
  music/           playback, autoplay, radio, sound, lyrics, embeds
  stats/           /stats views and image rendering
  games/           arcade and economy
  state/           SQLite-backed stores
  utils/           shared helpers
web/
  app/             Next.js routes: landing, dashboard, Activity
  components/      dashboard, Activity and landing components
  lib/             API client and helpers
lavalink/          Lavalink config example and plugins
test/              bot unit tests

data/              (created at runtime, never commit it)
  bread.sqlite     config, queues, history, library, economy
  sessions/        encrypted OAuth sessions
  uploads/         local audio and covers
```

Older `configs.json`, `queues.json`, `analytics.json` and `economy.json` files are
migrated into SQLite on first start and renamed with a `.migrated` suffix.

</details>

---

## License

Bread is free software under the [GNU Affero General Public License v3.0](LICENSE)
(`AGPL-3.0-only`), © 2026 al3ksh. If you run a modified version for others
over a network, you must offer them its source under the same license.
Third-party dependencies and the bundled Lavalink plugins keep their own licenses.

<div align="center">

<sub>audio in → queue → lavalink → voice out · events in → state → dashboard → control</sub>

</div>
