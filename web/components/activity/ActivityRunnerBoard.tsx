'use client';

import { type CSSProperties, type KeyboardEvent, useCallback, useEffect, useRef, useState } from 'react';
import { Coins, Maximize2, X } from 'lucide-react';
import { ActivityBreadIcon } from './ActivityBreadIcon';
import { breadOf, DEFAULT_BREAD, type Bread } from './runner/breads';
import type { BoardRow, BoardScope, RunnerBoardClient, RunNews, Standings } from '@/lib/activity/runnerBoard';

// The runner's leaderboard: everybody's best run on this server, or anywhere. It lies in whatever room
// the game leaves, so showing it never moves the picture, and it never stands between a player and the
// next run.

/** Beside the results, under the game, or over all of it. */
export type BoardPlace = 'beside' | 'under' | 'cover';

const TAB_NAMES: Record<BoardScope, string> = { server: 'This server', world: 'Everywhere' };
const EMPTY: Record<BoardScope, [string, string]> = {
  server: ['Nobody has burnt here yet', 'One run and the top spot is yours.'],
  world: ['Nobody has burnt anywhere yet', 'One run and the top spot is yours.'],
};
const CRUMBS = 12;
const COUNT_UP_MS = 700;

const points = (value: number) => value.toLocaleString('en-US');

/** What a counted run came to, for whoever listens instead of looking. */
export function readNews(news: RunNews | null) {
  if (!news || news.state === 'sending') return '';
  if (news.state === 'refused') return 'This run was not counted.';
  if (news.state === 'unsent') return 'The leaderboard did not answer.';
  const ranks = [news.server && `number ${news.server} on this server`, `number ${news.world} everywhere`].filter(Boolean).join(', ');
  return `${news.newBest ? 'New best on the leaderboard: ' : 'You are '}${ranks}.${news.earned ? ` You earned ${points(news.earned)} BREAD.` : ''}`;
}

function headlineFor(news: RunNews | null, total: number | undefined): [string, string] {
  if (!news) return ['Best runs', total ? `${points(total)} ${total === 1 ? 'bread has' : 'breads have'} burnt so far` : 'One best run each'];
  if (news.state === 'sending') return ['Counting your run', 'It takes a moment.'];
  if (news.state === 'refused') return ['This run was not counted', 'The next one will be.'];
  if (news.state === 'unsent') return ['The board did not answer', 'This run is not on it.'];
  const place = news.server ? `#${points(news.server)} here` : `#${points(news.world)} everywhere`;
  if (news.newBest) return [`New best, ${place}!`, `${points(news.score)} points`];
  return [`You are ${place}`, `${points(news.score)} this time, your best is ${points(news.best)}`];
}

/** BREAD a run paid, counted up to unless motion is unwelcome. */
export function RunPay({ earned, balance }: { earned: number; balance?: number }) {
  const ref = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const amount = ref.current;
    if (!amount || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let frame = 0;
    const from = performance.now();
    const tick = (now: number) => {
      const part = Math.min(1, Math.max(0, now - from) / COUNT_UP_MS);
      amount.textContent = `+${points(Math.round(earned * (1 - (1 - part) ** 3)))} BREAD`;
      if (part < 1) frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [earned]);
  return (
    <span className="runner-ranks-pay">
      <Coins aria-hidden="true" />
      <b ref={ref}>{`+${points(earned)} BREAD`}</b>
      {balance !== undefined && <span>{points(balance)} now</span>}
    </span>
  );
}

function Portrait({ row }: { row: BoardRow }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [row.avatar]);
  // The key in the address says nothing about whose picture it is, so it loads as it is.
  if (row.avatar && !failed) return <img className="runner-ranks-face" src={row.avatar} alt="" loading="lazy" draggable={false} onError={() => setFailed(true)} />;
  if (row.name) return <span className="runner-ranks-face" aria-hidden="true">{[...row.name][0].toUpperCase()}</span>;
  return <span className="runner-ranks-face" aria-hidden="true"><ActivityBreadIcon bread={DEFAULT_BREAD} look="shadow" /></span>;
}

function RankRow({ row, happy }: { row: BoardRow; happy: boolean }) {
  const bread = breadOf(row.bread);
  return (
    <li className="runner-ranks-row" data-me={row.me || undefined} data-rank={row.rank <= 3 ? row.rank : undefined}>
      <span className="runner-ranks-place"><span className="sr-only">Number </span>{row.rank}</span>
      <Portrait row={row} />
      <span className="runner-ranks-who">
        <b><span>{row.name ?? (row.me ? 'You' : 'Someone')}</span>{row.me && row.name && <i>you</i>}</b>
        <small>{bread.name}{row.bosses > 0 && `, ${points(row.bosses)} ${row.bosses === 1 ? 'boss' : 'bosses'}`}</small>
      </span>
      <ActivityBreadIcon bread={bread} look={happy ? 'happy' : 'calm'} />
      <span className="runner-ranks-score">{points(row.score)}<span className="sr-only"> points</span></span>
    </li>
  );
}

type Loaded = { standings: Standings | null; failed: boolean };

export function ActivityRunnerBoard({ client, open, place, news, bread, uninvited, peeking, focusOnOpen, onExpand, onClose, onTouched }: {
  client: RunnerBoardClient;
  open: boolean;
  place: BoardPlace;
  /** How the run that just burnt fared, or null when there is nothing to say about one. */
  news: RunNews | null;
  bread: Bread;
  /** It came up by itself when the toast burnt, maybe under a thumb still jumping. */
  uninvited: boolean;
  /** Only the strip under the game, with more to see. */
  peeking: boolean;
  /** Opened from the keyboard, which then carries on in here. */
  focusOnOpen: boolean;
  onExpand: () => void;
  onClose: () => void;
  /** The mouse is done with a control in here, so the keys go back to the game. */
  onTouched: () => void;
}) {
  const scopes: BoardScope[] = client.guildId ? ['server', 'world'] : ['world'];
  const [scope, setScope] = useState<BoardScope>(scopes[0]);
  const [boards, setBoards] = useState<Partial<Record<BoardScope, Loaded>>>({});
  const [hidden, setHidden] = useState(false);
  const [hideFailed, setHideFailed] = useState(false);
  const [round, setRound] = useState(0);
  const tabsRef = useRef<HTMLDivElement | null>(null);
  const boardsRef = useRef(boards);
  boardsRef.current = boards;
  /** Standings asked for before the switch was flipped would flip it back. */
  const hidingRef = useRef(0);

  const state = news?.state;
  useEffect(() => {
    if (!open) return;
    // They are about to change, so what is there will do until then.
    if (state === 'sending' && boardsRef.current[scope]?.standings) return;
    let stale = false;
    const hiding = hidingRef.current;
    client.standings(scope).then((standings) => {
      if (stale) return;
      setBoards((current) => ({ ...current, [scope]: { standings, failed: false } }));
      if (hiding === hidingRef.current) setHidden(standings.hidden);
    }, () => {
      if (!stale) setBoards((current) => ({ ...current, [scope]: { standings: current[scope]?.standings ?? null, failed: true } }));
    });
    return () => { stale = true; };
  }, [client, open, round, scope, state]);

  useEffect(() => {
    if (open && focusOnOpen) tabsRef.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus({ preventScroll: true });
  }, [focusOnOpen, open]);

  const toggleHidden = useCallback(async () => {
    const next = !hidden;
    const turn = ++hidingRef.current;
    setHidden(next);
    setHideFailed(false);
    try {
      await client.setHidden(next);
      if (turn === hidingRef.current) setRound((current) => current + 1);
    } catch {
      if (turn !== hidingRef.current) return;
      setHidden(!next);
      setHideFailed(true);
    }
  }, [client, hidden]);

  if (!open) return null;

  const { standings = null, failed = false } = boards[scope] ?? {};
  const counted = news?.state === 'counted' ? news : null;
  const rankIn: Record<BoardScope, number | null | undefined> = {
    server: counted ? counted.server : boards.server?.standings?.me?.rank,
    world: counted ? counted.world : boards.world?.standings?.me?.rank,
  };
  const newBest = Boolean(counted?.newBest);
  const [title, line] = headlineFor(news, standings?.total);
  const rows = standings?.rows ?? [];
  const below = standings?.me && !rows.some((row) => row.me) ? standings.me : null;

  const moveTab = (event: KeyboardEvent) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!step || scopes.length < 2) return;
    event.preventDefault();
    const next = scopes[(scopes.indexOf(scope) + step + scopes.length) % scopes.length];
    setScope(next);
    tabsRef.current?.querySelector<HTMLElement>(`[data-scope="${next}"]`)?.focus({ preventScroll: true });
  };

  return (
    <section
      className="runner-ranks"
      data-place={place}
      data-uninvited={uninvited || undefined}
      data-best={newBest || undefined}
      aria-label="Leaderboard"
      // Nothing touched in here is a jump, let alone a new run.
      onPointerDown={(event) => event.stopPropagation()}
      // No detail means the keyboard pressed it, and then the focus belongs here.
      onClick={(event) => { if (event.detail > 0 && (event.target as HTMLElement).closest('button')) onTouched(); }}
    >
      <div className="runner-ranks-body">
        <header className="runner-ranks-head">
          <span className="runner-ranks-star">
            <ActivityBreadIcon bread={bread} look={newBest ? 'happy' : counted || news?.state === 'sending' ? 'burnt' : 'calm'} />
            {newBest && <span className="runner-ranks-crumbs" aria-hidden="true">{Array.from({ length: CRUMBS }, (_, index) => <i key={index} style={{ '--crumb': index } as CSSProperties} />)}</span>}
          </span>
          <div>
            <h2>{title}</h2>
            <p>{counted?.earned ? <RunPay earned={counted.earned} balance={counted.balance} /> : line}</p>
          </div>
          {peeking && <button type="button" className="runner-ranks-button" aria-label="Show the whole leaderboard" title="Show it all" onClick={onExpand}><Maximize2 aria-hidden="true" /></button>}
          <button type="button" className="runner-ranks-button" aria-label="Close the leaderboard" title="Close" onClick={onClose}><X aria-hidden="true" /></button>
        </header>
        <div ref={tabsRef} className="runner-ranks-tabs" role="tablist" aria-label="Whose runs" onKeyDown={moveTab}>
          {scopes.map((entry) => (
            <button
              key={entry}
              type="button"
              role="tab"
              id={`runner-ranks-tab-${entry}`}
              data-scope={entry}
              aria-selected={entry === scope}
              aria-controls="runner-ranks-list"
              tabIndex={entry === scope ? 0 : -1}
              onClick={() => setScope(entry)}
            >
              {TAB_NAMES[entry]}
              {rankIn[entry] ? <b><span className="sr-only">, you are number </span><span aria-hidden="true">#</span>{points(rankIn[entry])}</b> : null}
            </button>
          ))}
        </div>
        <div
          key={scope}
          id="runner-ranks-list"
          className="runner-ranks-list"
          role="tabpanel"
          aria-labelledby={`runner-ranks-tab-${scope}`}
          aria-busy={!standings && !failed}
          tabIndex={0}
        >
          {rows.length > 0 && (
            <ol role="list">
              {rows.map((row) => <RankRow key={row.rank} row={row} happy={row.me && newBest} />)}
              {below && <RankRow key="me" row={below} happy={newBest} />}
            </ol>
          )}
          {standings && rows.length === 0 && (
            <div className="runner-ranks-note">
              <ActivityBreadIcon bread={DEFAULT_BREAD} look="shadow" />
              <strong>{EMPTY[scope][0]}</strong>
              <span>{EMPTY[scope][1]}</span>
            </div>
          )}
          {!standings && failed && (
            <div className="runner-ranks-note">
              <strong>The board did not load</strong>
              <span>The game goes on without it.</span>
              <button type="button" onClick={() => { setBoards((current) => ({ ...current, [scope]: undefined })); setRound((current) => current + 1); }}>Try again</button>
            </div>
          )}
          {!standings && !failed && (
            <div className="runner-ranks-loading">
              <span className="sr-only">Loading the leaderboard</span>
              {Array.from({ length: 5 }, (_, index) => <i key={index} aria-hidden="true" />)}
            </div>
          )}
        </div>
        {scope === 'world' && !peeking && standings && (
          <div className="runner-ranks-name">
            <span id="runner-ranks-name-label">Show my name to other servers</span>
            <small id="runner-ranks-name-more">{hideFailed ? 'That did not save. Try once more.' : hidden ? 'They see your score as Someone.' : 'Turn it off and they see Someone.'}</small>
            <button type="button" role="switch" aria-checked={!hidden} aria-labelledby="runner-ranks-name-label" aria-describedby="runner-ranks-name-more" onClick={() => void toggleHidden()} />
          </div>
        )}
      </div>
    </section>
  );
}
