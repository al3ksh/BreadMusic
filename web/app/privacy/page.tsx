import { LegalLayout } from '@/components/legal/LegalLayout';

export default function PrivacyPage() {
  return (
    <LegalLayout active="/privacy">
      <div className="max-w-3xl mx-auto rounded-xl border border-border bg-bg-card p-6 sm:p-8">
        <h1 className="text-2xl font-bold mt-2 text-text-primary">Privacy Policy</h1>
        <p className="text-sm text-text-secondary mt-2">Last updated: 2026-12-25</p>

        <div className="mt-6 space-y-5 text-sm text-text-secondary leading-relaxed">
          <section>
            <h2 className="text-base font-semibold text-text-primary">Who operates Bread</h2>
            <p className="mt-2">
              Bread is an independently operated Discord bot and dashboard maintained by aleksh.
              For privacy requests, contact <span className="font-mono text-text-primary">aleksh8</span> on Discord.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-text-primary">Data we process</h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-5">
              <li>Discord OAuth data: user ID, username, display name, avatar, server list, server permissions, and OAuth tokens.</li>
              <li>Discord server, channel, role, and member identifiers needed for features and access control.</li>
              <li>Track, requester, queue, history, autoplay, and server music configuration data.</li>
              <li>Economy balances, cooldown timestamps, and daily earnings associated with Discord user IDs.</li>
              <li>What you do with BREAD in the bot&apos;s games, described below.</li>
              <li>Leaderboard entries from the game in the Activity, described below.</li>
              <li>Uploaded audio files, original filenames, and technical metadata.</li>
              <li>Messages and attachments briefly fetched for live chat, plus Remote Control content sent to Discord.</li>
              <li>Direct messages sent to Bread, used only to answer them, described below.</li>
              <li>Request, error, and security logs that may include timestamps, routes, and IP addresses.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-base font-semibold text-text-primary">Website demo</h2>
            <p className="mt-2">
              The silent landing-page demo keeps its queue in the current browser tab and does not connect to
              your Discord account or server. When live search or lyrics are enabled, search terms and track
              metadata are sent through an isolated service to YouTube, SoundCloud or LRCLIB. Search results
              and artwork are cached in memory for up to five minutes; demo lyrics for up to one hour.
              Short-lived, hashed IP-based counters may be used for rate limiting. Closing the tab clears
              the demo queue. The demo does not stream audio or accept uploads.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-text-primary">Game leaderboard</h2>
            <p className="mt-2">
              When you finish a run of the game in the Activity while signed in, Bread checks the run and keeps
              your best score with the number of bosses beaten, the bread you ran as, and the date. It keeps one
              for each server you play in and one for the leaderboard across all servers, together with your
              Discord user ID, display name, and avatar. The button presses of a run are only used to check the
              score and are not stored. A checked run can also add BREAD, the bot&apos;s play currency, to your balance.
            </p>
            <p className="mt-2">
              Members of a server can see your entry on that server&apos;s leaderboard. The one across all servers is
              visible to everyone who opens the Activity and shows your name and avatar unless you turn off
              &quot;Show my name to other servers&quot; next to it. Your score then stays there without them.
              User IDs are never shown.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-text-primary">BREAD and its games</h2>
            <p className="mt-2">
              BREAD is play currency. It cannot be bought with money or cashed out. If you use its games, Bread
              keeps what they need under your Discord user ID: savings, breads you bought or were given and by
              whom, your bakery, shares and what you paid for them, lottery tickets, your last ten bets on each
              server and how they ended, your rank at work, your
              shift at the afterlife desk and what you have already seen there, your
              game of rent and how far you have got in it, and when you last worked or tried a
              crime, a robbery or a heist. Your stamp on the person everybody gets is counted without your name.
            </p>
            <p className="mt-2">
              Others on a server can rob you in the game, play harmless pranks on you or mention you in its paper.
              Turn that off for a server with <span className="font-mono text-text-primary">/rob peace</span>.
              Bread keeps when you last used it, so people who are away are left alone, and who robbed whom
              lately, so nobody is picked on. Balances with savings appear on the server&apos;s BREAD
              leaderboard, and recent bets in <span className="font-mono text-text-primary">/stats</span>. Results of robberies, heists and gifts are posted in the channel where they happen.
              A lottery winner is named only on servers they are a member of.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-text-primary">Direct messages to Bread</h2>
            <p className="mt-2">
              Bread answers direct messages with the help of Google Gemini. Your message goes there, up to 500
              characters of it, together with the last few messages of the same conversation and your display
              name. If you are in a voice channel where Bread is playing, the server and channel name, the current
              track and the number of listeners go along, and sometimes the tracks you requested most in the last
              week. Pictures, files and your Discord user ID are not sent.
            </p>
            <p className="mt-2">
              Bread keeps the conversation only in memory and forgets it 15 minutes after your last message.
              It does not store it. Slash commands you use in a direct message are not sent to Gemini.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-text-primary">Why we process it</h2>
            <p className="mt-2">
              We process data to authenticate users, enforce permissions, provide the requested bot and dashboard
              features, maintain security, diagnose failures, and prevent abuse. Processing is necessary to provide
              the service and for the legitimate interests of operating and securing Bread.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-text-primary">Storage and retention</h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-5">
              <li>Dashboard sessions expire after 7 days and are removed on logout.</li>
              <li>Uploaded audio is deleted after approximately 24 hours without use.</li>
              <li>Detailed playback history is retained for up to 35 days, subject to per-server limits.</li>
              <li>
                Leaderboard entries, and the choice to hide your name, remain until deleted with
                <span className="font-mono text-text-primary"> /privacy</span>, on request or removed with the service data. A better run replaces the entry before it.
              </li>
              <li>Lyrics results are cached in memory for up to 6 hours.</li>
              <li>Live chat data is cached briefly in memory and is not stored as a permanent chat archive.</li>
              <li>
                Server settings, persistent queues, economy balances, records of BREAD games, and limited playback statistics remain
                until reset, deleted on request, or removed with the service data.
              </li>
              <li>Operational logs are kept only as long as reasonably needed for security and troubleshooting.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-base font-semibold text-text-primary">Third-party services</h2>
            <p className="mt-2">
              Bread communicates with Discord for authentication and bot functionality, LRCLIB for lyrics,
              Deezer for similar music in autoplay, Google Gemini for optional autoplay discovery and ranking and for answers to direct messages, and configured providers such as YouTube,
              Spotify, SoundCloud, and Bandcamp for search and playback.
              Deezer receives only an artist and a title. For Gemini autoplay, Bread sends music metadata such as
              the title, artist and source context. Autoplay sends neither of them Discord IDs or usernames. These providers receive the requests and connection data needed to answer
              them and process data under their own privacy terms. Hosting and reverse-proxy providers may also
              process network and operational data.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-text-primary">Sharing and automated decisions</h2>
            <p className="mt-2">
              We do not sell personal data or use it for advertising. Data is shared only with providers needed
              to operate Bread, when an authorized server user invokes a feature, or when required by law. Gemini
              produces music suggestions, rankings and answers to direct messages; it does not make decisions about users or access.
              Bread does not make decisions that produce legal or similarly significant effects.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-text-primary">Your choices and rights</h2>
            <p className="mt-2">
              You may log out to delete the current dashboard session and stop using the bot at any time.
              <span className="font-mono text-text-primary"> /privacy</span> on Discord deletes what you saved,
              your listening history on every server, what autoplay learned about you and your scores in the game,
              right away. BREAD, debts and records of its games are not part of that and are deleted on request.
              Depending on applicable law, you may request access, correction, deletion, restriction, or a copy
              of your personal data, and object to processing based on legitimate interests. Contact
              <span className="font-mono text-text-primary"> aleksh8</span> on Discord with your user ID and the
              relevant server ID. You may also complain to your local data protection authority.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-text-primary">Security and changes</h2>
            <p className="mt-2">
              Bread uses permission checks, protected session cookies, OAuth state validation, request origin checks,
              and restricted local storage. No system is completely secure. This policy may change when features or
              data practices change; the date above identifies the current version.
            </p>
          </section>
        </div>

        <div className="mt-8 flex flex-wrap items-center gap-3 text-sm">
          <a href="/cookies" className="underline text-text-secondary hover:text-text-primary transition-colors">Cookies Policy</a>
          <span className="text-text-muted">•</span>
          <a href="/terms" className="underline text-text-secondary hover:text-text-primary transition-colors">Terms of Use</a>
          <span className="text-text-muted">•</span>
          <a href="/" className="underline text-text-secondary hover:text-text-primary transition-colors">Back to home</a>
        </div>
      </div>
    </LegalLayout>
  );
}
