'use client';

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ChangeEvent, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { flushSync } from 'react-dom';
import {
  AlertTriangle,
  AudioLines,
  Bot,
  CheckCircle2,
  ChevronRight,
  Disc3,
  Gamepad2,
  GripVertical,
  Heart,
  Info,
  KeyRound,
  Library,
  Mic2,
  Play,
  PlugZap,
  RefreshCw,
  Search,
  Server,
  ShieldAlert,
  Trash2,
  VolumeX,
  X,
} from 'lucide-react';
import type { DashboardCapabilities, HistoryPage, LyricsResult, PlayerStatus, QueueTrack, SoundState } from '@/lib/api';
import { clockPosition, type SongClock } from '@/lib/playerClock';
import { ActivityArtwork, activityArtworkSrc, ActivitySpinner } from '@/components/activity/ActivityArtwork';
import { ActivityTime, createSongTime } from '@/components/activity/ActivityTime';
import { ActivityMenuProvider, useActivityMenuHost } from '@/components/activity/ActivityMenu';
import type { ActivityMenuContent } from '@/components/activity/ActivityMenu';
import { useCoverArt } from '@/components/activity/useCoverArt';
import { ActivityKaraokeText } from '@/components/activity/ActivityKaraokeText';
import { ActivityCoverPeek } from '@/components/activity/ActivityCoverPeek';
import { ActivityIntro } from '@/components/activity/ActivityIntro';
import { ActivityPlayerControls } from '@/components/activity/ActivityPlayerControls';
import { ActivityStageArea } from '@/components/activity/ActivityStageArea';
import { ActivityOutageScreen } from '@/components/activity/ActivityOutageScreen';
import { ActivityRunnerGame, fetchRunner } from '@/components/activity/ActivityRunnerLazy';
import { keepGifts } from '@/components/activity/runner/gifts';
import { createBreadShop } from '@/components/activity/runner/shop';
import type { RunnerMode } from '@/components/activity/runner/render';
import { ActivityAutoplayBadge } from '@/components/activity/ActivityAutoplayBadge';
import { ActivityHeartButton } from '@/components/activity/ActivityHeartButton';
import { ActivityPanelNav } from '@/components/activity/ActivityPanelNav';
import { ActivityHistoryPanel } from '@/components/activity/ActivityHistoryPanel';
import { ActivityQueueClear, ActivityQueuePanel } from '@/components/activity/ActivityQueuePanel';
import { ActivitySearchPanel } from '@/components/activity/ActivitySearchPanel';
import { ActivityRadioPanel } from '@/components/activity/ActivityRadioPanel';
import type { LibraryEntry, LibraryTrackMode, RadioStation } from '@/components/activity/ActivityLibraryPanel';
import { ActivityLyricsPanel } from '@/components/activity/ActivityLyricsPanel';
import { ActivitySoundPanel } from '@/components/activity/ActivitySoundPanel';
import { ActivityLibraryPanel } from '@/components/activity/ActivityLibraryPanel';
import { useTrackSearch } from '@/components/activity/useTrackSearch';
import { createRunnerBoard } from '@/lib/activity/runnerBoard';
import { activityRequest } from '@/lib/activity/transport';
import { buildActivityRichPresence, type GameReport, type RichPresenceActivity } from '@/lib/activity/richPresence';

export type ActivitySdk = {
  ready: () => Promise<void>;
  guildId: string | null;
  channelId: string | null;
  commands: {
    authorize: (options: Record<string, unknown>) => Promise<{ code: string }>;
    authenticate: (options: { access_token: string }) => Promise<{ access_token?: string } | null>;
    openExternalLink: (options: { url: string }) => Promise<{ opened: boolean }>;
    setActivity?: (options: { activity: RichPresenceActivity | null }) => Promise<unknown>;
  };
};

declare global {
  interface Window {
    __BREAD_TEST_ACTIVITY_SDK__?: ActivitySdk;
    __BREAD_TEST_ACTIVITY_SCOPES__?: string[];
    __BREAD_TEST_RICH_PRESENCE_CALLS__?: Array<RichPresenceActivity | null>;
  }
}

type ActivityPhase = 'starting' | 'ready' | 'error' | 'unsupported';
type ActivityErrorKind = 'discord' | 'lavalink' | 'voice' | 'private' | 'auth' | 'access' | 'generic';

const ACTIVITY_ERROR_VISUALS: Record<ActivityErrorKind, { icon: typeof Bot; title: string }> = {
  discord: { icon: Bot, title: 'Bot is offline' },
  lavalink: { icon: AudioLines, title: 'Audio engine offline' },
  voice: { icon: VolumeX, title: 'Bread is not in a voice channel' },
  private: { icon: Server, title: 'Bread plays on servers' },
  auth: { icon: KeyRound, title: 'Session expired' },
  access: { icon: ShieldAlert, title: 'Access denied' },
  generic: { icon: AlertTriangle, title: 'Activity unavailable' },
};
/** The same small view as in the styles. */
const MINI = '(max-width: 600px) and (max-height: 360px)';

/** Too narrow for a panel beside the player: it comes up over it instead. The same line as in the styles. */
const PHONE = '(max-width: 599px)';

function useMedia(media: string) {
  return useSyncExternalStore(
    useCallback((changed: () => void) => {
      const query = window.matchMedia(media);
      query.addEventListener('change', changed);
      return () => query.removeEventListener('change', changed);
    }, [media]),
    () => window.matchMedia(media).matches,
    () => false,
  );
}

// Screens where the user can only wait or retry get the minigame; auth and access need action instead.
const ACTIVITY_GAME_KINDS = new Set<ActivityErrorKind>(['discord', 'lavalink', 'voice', 'private', 'generic']);
// Outages the screen watches for in the background, so it can return to the player by itself.
const ACTIVITY_RECOVERABLE_KINDS = new Set<ActivityErrorKind>(['discord', 'lavalink']);
// How long the "Burnt!" screen stays up before a song that started mid-run takes the view back.
const GAME_HANDBACK_MS = 1400;
const RICH_PRESENCE_GAP_MS = 4000;
const BOT_UNREACHABLE_MESSAGE = 'Bread is not responding right now. Try again in a moment.';
type ActivityPanel = 'queue' | 'search' | 'lyrics' | 'sound' | 'library' | null;
const ACTIVITY_PANEL_TITLES: Record<Exclude<ActivityPanel, null>, string> = {
  queue: 'Queue',
  search: 'Add music',
  lyrics: 'Live lyrics',
  sound: 'Sound',
  library: 'Library',
};
type ActivityNoticeTone = 'success' | 'error' | 'warning' | 'info';
type ActivityNotice = { id: number; message: string; tone: ActivityNoticeTone };
type ServerNotice = { id: string; message: string; tone: ActivityNoticeTone };
type QueueSnapshot = {
  current: QueueTrack | null;
  tracks: QueueTrack[];
  total: number;
  page: number;
  totalPages: number;
  revision: string;
};
type SearchTrack = QueueTrack & { encoded?: string; origin?: string };
type SearchPlaylist = {
  key: string;
  name: string;
  trackCount: number;
  totalDuration: number;
  artwork?: string | null;
  truncated?: boolean;
};
type SyncedLine = { time: number; text: string };
type PlayerClock = SongClock & { trackKey: string };

/** How many lines of the staff are lit on the way in, by what is going on. */
const INTRO_STEPS: Record<string, number> = {
  'Authorizing session...': 2,
  'Loading your server...': 3,
  'Checking server access...': 4,
};

// While a view transition runs the browser hands every tap to <html>, so one made during the fade
// would be lost. It ends the fade instead and lands on whatever is under the finger.
function letTapsThrough(transition: ViewTransition) {
  const root = document.documentElement;
  const onClick = (event: MouseEvent) => {
    if (event.target !== root) return;
    stop();
    transition.skipTransition();
    transition.finished.finally(() => requestAnimationFrame(() => {
      const target = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('button, a, input, [role="button"]');
      if (target instanceof HTMLInputElement) target.focus();
      else target?.click();
    }));
  };
  const stop = () => root.removeEventListener('click', onClick);
  root.addEventListener('click', onClick);
  // A tap that began in the last frames of the fade is only reported once it is over.
  transition.finished.finally(() => window.setTimeout(stop, 400));
}

// Entrance animations the karaoke and game morphs replace (see .activity-vt-karaoke and
// .activity-vt-game in globals.css).
const STAGE_ENTRANCES = new Set([
  'activity-player-arrive',
  'activity-karaoke-arrive',
  'activity-karaoke-content-in',
  'activity-art-swap',
  'activity-title-swap',
]);

// The morph already showed the new layout; jump its entrance animations to the end in the same
// frame so they do not replay as a flash.
function finishStageEntrances(selector: string) {
  document.querySelectorAll(selector).forEach((stage) => {
    stage.getAnimations({ subtree: true }).forEach((animation) => {
      if (animation instanceof CSSAnimation && STAGE_ENTRANCES.has(animation.animationName)) animation.finish();
    });
  });
}

const EMPTY_STATUS: PlayerStatus = {
  connected: false,
  playing: false,
  paused: false,
  voiceChannelId: null,
  voiceChannelName: null,
  currentTrack: null,
  queueLength: 0,
  repeatMode: 'off',
  volume: 100,
  filters: null,
  autoplay: false,
  voteSkip: null,
  sessionHistory: [],
};

/**
 * An update brings only the first page. The rows below it that were loaded before stay under it
 * until they are read again, so the list keeps its length and whoever scrolled down stays there.
 */
function withLoadedTail(current: QueueSnapshot | null, incoming: QueueSnapshot): QueueSnapshot {
  const page = incoming.tracks;
  if (!current || !page.length || current.tracks.length <= page.length) return incoming;
  const last = page[page.length - 1].uri;
  let cut = page.length;
  let distance = Infinity;
  current.tracks.forEach((track, index) => {
    const away = Math.abs(index + 1 - page.length);
    if (track.uri === last && away < distance) {
      cut = index + 1;
      distance = away;
    }
  });
  // A track that moved up from further down is on the page now, so its old row goes.
  const movedUp = new Map<string | null | undefined, number>();
  for (const { uri } of page) movedUp.set(uri, (movedUp.get(uri) ?? 0) + 1);
  for (const { uri } of current.tracks.slice(0, cut)) movedUp.set(uri, (movedUp.get(uri) ?? 0) - 1);
  const tail = current.tracks.slice(cut).filter(({ uri }) => {
    const left = movedUp.get(uri) ?? 0;
    if (left > 0) movedUp.set(uri, left - 1);
    return left <= 0;
  });
  return { ...incoming, tracks: [...page, ...tail].slice(0, Math.min(incoming.total, current.tracks.length)) };
}

function formatMs(ms: number) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function parseSyncedLyrics(value: string | null | undefined): SyncedLine[] {
  if (!value) return [];
  return value
    .split('\n')
    .map((line) => {
      const match = line.match(/^\[(\d+):(\d+(?:\.\d+)?)\](.*)$/);
      if (!match) return null;
      return {
        time: (Number(match[1]) * 60 + Number(match[2])) * 1000,
        text: match[3].trim() || '...',
      };
    })
    .filter((line): line is SyncedLine => Boolean(line))
    .sort((a, b) => a.time - b.time);
}

export type ActivityBackend = {
  sdk: ActivitySdk;
  fetch: typeof fetch;
  uploadsDisabled?: boolean;
  // Lets the host open a panel, e.g. lyrics after a /lyrics command in the landing demo.
  subscribePanel?: (open: (panel: Exclude<ActivityPanel, null>) => void) => () => void;
};

export function ActivityApp({ backend }: { backend?: ActivityBackend } = {}) {
  const backendRef = useRef(backend);
  backendRef.current = backend;
  const request = useCallback<typeof fetch>((input, init) => (backendRef.current?.fetch ?? fetch)(input, init), []);
  const sdkRef = useRef<ActivitySdk | null>(null);
  const activityTokenRef = useRef<string | null>(null);
  const drawerCloseTimerRef = useRef<number | null>(null);
  const controlFeedbackFrameRef = useRef<number | null>(null);
  const controlFeedbackTimerRef = useRef<number | null>(null);
  const volumeCommitTimerRef = useRef<number | null>(null);
  const volumeDraggingRef = useRef(false);
  const volumePendingRef = useRef<number | null>(null);
  const volumeControlRef = useRef<HTMLDivElement | null>(null);
  const seekCommitTimerRef = useRef<number | null>(null);
  const seekDraggingRef = useRef(false);
  const seekPendingRef = useRef<number | null>(null);
  const seekRollbackRef = useRef<PlayerClock | null>(null);
  const noticeIdRef = useRef(0);
  const lastServerNoticeIdRef = useRef<string | null>(null);
  const lastRichPresenceRef = useRef('');
  const richPresenceSentAtRef = useRef(0);
  /** How the game is going, while it is open. */
  const [gameReport, setGameReport] = useState<GameReport | null>(null);
  const lyricsRequestRef = useRef(0);
  // Track whose lyrics are already in state, so reopening lyrics or karaoke does not refetch them.
  const loadedLyricsUriRef = useRef('');
  const drawerGestureRef = useRef<{ pointerId: number; startY: number; lastY: number; lastAt: number; velocity: number } | null>(null);
  const clockRef = useRef<PlayerClock>({ trackKey: '', base: 0, startedAt: Date.now(), paused: true });
  const lyricsListRef = useRef<HTMLDivElement | null>(null);
  const activeLyricRef = useRef<HTMLParagraphElement | null>(null);
  const queueScrollContainerRef = useRef<HTMLDivElement | null>(null);
  const queueAutoScrollFrameRef = useRef<number | null>(null);
  const queueAutoScrollSpeedRef = useRef(0);
  const [phase, setPhase] = useState<ActivityPhase>('starting');
  const [errorKind, setErrorKind] = useState<ActivityErrorKind>('generic');
  const [summoning, setSummoning] = useState(false);
  const [introExiting, setIntroExiting] = useState(false);
  const [message, setMessage] = useState('Connecting to Discord...');
  const [guildId, setGuildId] = useState<string | null>(null);
  const [channelId, setChannelId] = useState<string | null>(null);
  const [capabilities, setCapabilities] = useState<DashboardCapabilities | null>(null);
  const [status, setStatus] = useState<PlayerStatus>(EMPTY_STATUS);
  const [queue, setQueue] = useState<QueueSnapshot | null>(null);
  const queueLoadedPageRef = useRef(0);
  const queueDesiredPageRef = useRef(0);
  const queueRevisionRef = useRef('empty');
  const queueRestoreIdRef = useRef(0);
  const [queueLoadingMore, setQueueLoadingMore] = useState(false);
  const [queueRestore, setQueueRestore] = useState<{ id: number; revision: string; throughPage: number; firstPage: number } | null>(null);
  // Kept out of state: it moves twice a second, and only a bar and a clock have to follow.
  const [songTime] = useState(createSongTime);
  const setPosition = songTime.set;
  const [activePanel, setActivePanel] = useState<ActivityPanel>(null);
  const [libraryRefreshKey, setLibraryRefreshKey] = useState(0);
  const [queueView, setQueueView] = useState<'queue' | 'history'>('queue');
  const [addView, setAddView] = useState<'music' | 'radio'>('music');
  const [drawerClosing, setDrawerClosing] = useState(false);
  const [panelSwitched, setPanelSwitched] = useState(false);
  const [drawerDragY, setDrawerDragY] = useState<number | null>(null);
  const [drawerDragging, setDrawerDragging] = useState(false);
  /** Where along the bar the pointer is, from 0 to 1. */
  const [seekPreview, setSeekPreview] = useState<number | null>(null);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [lyrics, setLyrics] = useState<LyricsResult | null>(null);
  const [lyricsLoading, setLyricsLoading] = useState(false);
  // Karaoke waits on the player until lyrics for this track arrive, instead of opening and bouncing back.
  const [karaokePendingUri, setKaraokePendingUri] = useState('');
  const [lyricsError, setLyricsError] = useState('');
  const [lyricsTrackUri, setLyricsTrackUri] = useState('');
  const [lyricsSyncEnabled, setLyricsSyncEnabled] = useState(false);
  const [karaokeEnabled, setKaraokeEnabled] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [controlFeedback, setControlFeedback] = useState<string | null>(null);
  const [volumeDraft, setVolumeDraft] = useState<number | null>(null);
  const [volumeOpen, setVolumeOpen] = useState(false);
  const [seekDraft, setSeekDraft] = useState<number | null>(null);
  const [richPresenceRevision, setRichPresenceRevision] = useState(0);
  const [notice, setNotice] = useState<ActivityNotice | null>(null);
  const [noticeClosing, setNoticeClosing] = useState(false);
  const noticeQueueRef = useRef<ActivityNotice[]>([]);

  const notify = useCallback((value: string, tone: ActivityNoticeTone = 'info') => {
    const message = value.trim();
    if (!message) return;
    const next = { id: ++noticeIdRef.current, message, tone };

    setNotice((current) => {
      if (!current) return next;
      if (current.message === message || noticeQueueRef.current.some((entry) => entry.message === message)) return current;
      noticeQueueRef.current = [...noticeQueueRef.current, next].slice(-4);
      return current;
    });
  }, []);

  const getClockPosition = useCallback(() => {
    return clockPosition(clockRef.current);
  }, []);

  const setClockPosition = useCallback((nextPosition: number) => {
    clockRef.current = { ...clockRef.current, base: nextPosition, startedAt: Date.now() };
    setPosition(nextPosition);
  }, []);

  const activityFetch = useCallback(async <T,>(path: string, options: RequestInit = {}) => {
    return activityRequest<T>(path, activityTokenRef.current, options, request);
  }, [request]);

  const breadShop = useMemo(() => createBreadShop(activityFetch, keepGifts), [activityFetch]);

  const refreshCapabilities = useCallback(async () => {
    if (!guildId) return null;
    try {
      const access = await activityFetch<DashboardCapabilities>(`/api/guilds/${guildId}/access`);
      setCapabilities((current) => (JSON.stringify(current) === JSON.stringify(access) ? current : access));
      return access;
    } catch {
      return null;
    }
  }, [activityFetch, guildId]);

  const applySnapshot = useCallback((payload: { status?: PlayerStatus; queue?: QueueSnapshot }) => {
    if (payload.status) {
      const incomingStatus = payload.status;
      const track = incomingStatus.currentTrack;

      if (!track) {
        clockRef.current = { trackKey: '', base: 0, startedAt: Date.now(), paused: true };
        seekRollbackRef.current = null;
        setPosition(0);
        setStatus(incomingStatus);
      } else {
        const now = Date.now();
        const trackKey = `${track.uri}|${track.title}|${track.author}`;
        const previous = clockRef.current;
        const incoming = track.position || 0;
        let stablePosition = incoming;

        if (previous.trackKey && previous.trackKey !== trackKey && (seekDraggingRef.current || seekPendingRef.current !== null)) {
          seekDraggingRef.current = false;
          seekPendingRef.current = null;
          setSeekDraft(null);
          if (seekCommitTimerRef.current) window.clearTimeout(seekCommitTimerRef.current);
          seekCommitTimerRef.current = null;
          seekRollbackRef.current = null;
        }

        if (seekDraggingRef.current || seekPendingRef.current !== null) {
          const target = seekPendingRef.current;
          const confirmed = target !== null && Math.abs(incoming - target) <= 1800;
          if (!confirmed) {
            stablePosition = previous.base;
          } else {
            seekPendingRef.current = null;
            setSeekDraft(null);
            if (seekCommitTimerRef.current) window.clearTimeout(seekCommitTimerRef.current);
            seekCommitTimerRef.current = null;
            seekRollbackRef.current = null;
          }
        }

        if (previous.trackKey === trackKey && !seekDraggingRef.current && seekPendingRef.current === null) {
          const estimated = clockPosition(previous, now);
          const intentionalBackwardsMove = incoming < estimated - 5000;

          if (incomingStatus.paused && !previous.paused) {
            stablePosition = Math.max(incoming, estimated);
          } else if (incomingStatus.paused && previous.paused && !intentionalBackwardsMove) {
            stablePosition = previous.base;
          } else if (!incomingStatus.paused && !intentionalBackwardsMove) {
            stablePosition = Math.max(incoming, estimated);
          }
        }

        stablePosition = Math.min(track.duration || Infinity, Math.max(0, stablePosition));
        clockRef.current = {
          trackKey,
          base: stablePosition,
          startedAt: now,
          paused: incomingStatus.paused,
          speed: incomingStatus.speed,
        };
        setPosition(stablePosition);
        setStatus({ ...incomingStatus, currentTrack: { ...track, position: stablePosition } });
      }
    }
    if (payload.queue) {
      const incomingQueue = payload.queue;
      const sameRevision = queueRevisionRef.current === incomingQueue.revision;
      const desiredPage = Math.min(queueDesiredPageRef.current, Math.max(0, incomingQueue.totalPages - 1));
      queueRevisionRef.current = incomingQueue.revision;
      if (incomingQueue.page === 0 && queueLoadedPageRef.current > 0 && sameRevision) {
        setQueue((current) => {
          if (!current || current.revision !== incomingQueue.revision) return incomingQueue;
          const retainedPages = current.tracks.slice(incomingQueue.tracks.length);
          return {
            ...incomingQueue,
            page: queueLoadedPageRef.current,
            tracks: [...incomingQueue.tracks, ...retainedPages].slice(0, incomingQueue.total),
          };
        });
      } else if (incomingQueue.page === 0 && sameRevision && desiredPage > 0) {
        // A restore is already rebuilding the requested pages for this revision.
        setQueue((current) => withLoadedTail(current, incomingQueue));
      } else if (incomingQueue.page === 0 && !sameRevision && desiredPage > 0) {
        queueLoadedPageRef.current = 0;
        queueDesiredPageRef.current = desiredPage;
        setQueue((current) => withLoadedTail(current, incomingQueue));
        setQueueRestore({
          id: ++queueRestoreIdRef.current,
          revision: incomingQueue.revision,
          throughPage: desiredPage,
          firstPage: incomingQueue.tracks.length,
        });
      } else {
        queueLoadedPageRef.current = incomingQueue.page;
        queueDesiredPageRef.current = incomingQueue.page;
        setQueueRestore(null);
        setQueue(incomingQueue);
      }
    }
  }, []);

  useEffect(() => {
    if (!guildId || !queueRestore) return;
    const restore = queueRestore;
    let cancelled = false;

    async function restoreLoadedQueuePages() {
      try {
        const pages: QueueSnapshot[] = [];
        for (let page = 0; page <= restore.throughPage; page += 1) {
          const snapshot = await activityFetch<QueueSnapshot>(`/api/guilds/${guildId}/queue?page=${page}`);
          if (cancelled || snapshot.revision !== restore.revision) return;
          pages.push(snapshot);
        }

        const first = pages[0];
        const last = pages[pages.length - 1];
        if (!first || !last || cancelled || restore.id !== queueRestoreIdRef.current) return;
        queueLoadedPageRef.current = last.page;
        queueDesiredPageRef.current = last.page;
        setQueue({
          ...first,
          page: last.page,
          tracks: pages.flatMap((page) => page.tracks).slice(0, first.total),
        });
        setQueueRestore((current) => (current?.id === restore.id ? null : current));
      } catch (error) {
        if (cancelled || restore.id !== queueRestoreIdRef.current) return;
        setQueueRestore(null);
        // The tail was only a guess. Load more continues from the page that is certain.
        setQueue((current) => current && { ...current, tracks: current.tracks.slice(0, restore.firstPage) });
        notify(error instanceof Error ? error.message : 'Could not restore loaded queue tracks', 'error');
      }
    }

    restoreLoadedQueuePages();
    return () => {
      cancelled = true;
    };
  }, [activityFetch, guildId, notify, queueRestore]);

  useEffect(() => {
    let cancelled = false;

    async function initialize() {
      let failureKind: ActivityErrorKind = 'generic';
      try {
        setMessage('Preparing Bread...');
        // The web proxy answers 5xx (or the fetch itself fails) when the bot process is down.
        const config = await request('/api/activity/config').catch(() => {
          failureKind = 'discord';
          throw new Error(BOT_UNREACHABLE_MESSAGE);
        }).then(async (response) => {
          if (response.status >= 500) {
            failureKind = 'discord';
            throw new Error(BOT_UNREACHABLE_MESSAGE);
          }
          if (!response.ok) throw new Error('Activity is not configured');
          return response.json() as Promise<{ enabled: boolean; clientId: string | null; debugFailure?: string | null }>;
        });

        if (config.debugFailure && config.debugFailure in ACTIVITY_ERROR_VISUALS) {
          setErrorKind(config.debugFailure as ActivityErrorKind);
          setMessage('Simulated failure for preview.');
          setPhase('error');
          return;
        }

        if (!config.enabled || !config.clientId) {
          setPhase('error');
          setMessage('Discord Activity is not configured on this deployment.');
          return;
        }

        if (!backendRef.current && (typeof window === 'undefined' || window.parent === window)) {
          setPhase('unsupported');
          setMessage('Open this page from Discord as a Bread Activity.');
          return;
        }

        setMessage('Connecting to Discord...');
        const { DiscordSDK } = await import('@discord/embedded-app-sdk');
        const injectedSdk = backendRef.current?.sdk ?? (process.env.NODE_ENV !== 'production'
          ? window.__BREAD_TEST_ACTIVITY_SDK__
          : undefined);
        const sdk = injectedSdk || new DiscordSDK(config.clientId) as unknown as ActivitySdk;
        sdkRef.current = sdk;
        await sdk.ready();

        setMessage('Authorizing session...');
        const { code } = await sdk.commands.authorize({
          client_id: config.clientId,
          response_type: 'code',
          state: '',
          prompt: 'none',
          scope: ['identify', 'guilds', 'rpc.activities.write'],
        });
        const tokenResponse = await request('/api/activity/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code }),
        }).then(async (response) => {
          const body = await response.json().catch(() => ({}));
          if (!response.ok) {
            // A 5xx is the bot failing, not the session; diagnostics below tell which part is down.
            if (response.status < 500) failureKind = 'auth';
            throw new Error(body.error || 'Activity authorization failed');
          }
          return body as { access_token: string };
        });
        const auth = await sdk.commands.authenticate({ access_token: tokenResponse.access_token });
        if (!auth) {
          failureKind = 'auth';
          throw new Error('Discord Activity authentication failed');
        }

        setMessage('Loading your server...');
        activityTokenRef.current = auth.access_token || tokenResponse.access_token;
        // Breads for the runner that go with the account. Nothing waits for them, and the demo has none to give.
        if (!backendRef.current) void breadShop.load().catch(() => undefined);
        if (!sdk.guildId) {
          failureKind = 'private';
          throw new Error('Private calls and DMs are not supported. Open the Activity from a voice channel on a server with Bread.');
        }
        if (cancelled) return;

        setGuildId(sdk.guildId);
        // The launch context can be a text channel when the Activity is opened
        // from a player button; playback targeting is resolved server-side.
        setChannelId(sdk.channelId ?? null);
        setMessage('Checking server access...');
        const access = await activityFetch<DashboardCapabilities>(`/api/guilds/${sdk.guildId}/access`);
        if (!access.canAccess) {
          failureKind = 'access';
          throw new Error('You do not have access to Bread on this server');
        }
        if (cancelled) return;
        setCapabilities(access);

        const [initialStatus, initialQueue] = await Promise.allSettled([
          activityFetch<PlayerStatus>(`/api/guilds/${sdk.guildId}/status`),
          activityFetch<QueueSnapshot>(`/api/guilds/${sdk.guildId}/queue?page=0`),
        ]);
        if (cancelled) return;
        applySnapshot({
          status: initialStatus.status === 'fulfilled' ? initialStatus.value : undefined,
          queue: initialQueue.status === 'fulfilled' ? initialQueue.value : undefined,
        });

        // The intro icon morphs into the player artwork where View Transitions exist; elsewhere
        // the intro's own fade-out is the transition. activity-vt keeps the icon on screen while
        // the rest of the intro leaves, so the morph starts from it.
        const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const morph = !reduceMotion && typeof document.startViewTransition === 'function';
        const root = document.documentElement;
        if (morph) root.classList.add('activity-vt');
        setMessage('Activity ready');
        setIntroExiting(true);
        if (!reduceMotion) await new Promise((resolve) => window.setTimeout(resolve, 360));
        if (cancelled) {
          root.classList.remove('activity-vt');
          return;
        }
        if (morph) {
          const transition = document.startViewTransition(() => {
            flushSync(() => {
              setPhase('ready');
              setMessage('');
            });
          });
          transition.finished.finally(() => root.classList.remove('activity-vt'));
          letTapsThrough(transition);
        } else {
          setPhase('ready');
          setMessage('');
        }
      } catch (error) {
        if (cancelled) return;
        const failureMessage = error instanceof Error ? error.message : 'Could not start Bread Activity';

        if (failureKind === 'generic') {
          try {
            const healthResponse = await request('/api/healthz');
            const health = healthResponse.ok ? await healthResponse.json() as {
              discord?: { ok?: boolean };
              lavalink?: { ok?: boolean };
            } : null;
            if (!health) failureKind = 'discord';
            else if (health.discord && health.discord.ok === false) failureKind = 'discord';
            else if (health?.lavalink && health.lavalink.ok === false) failureKind = 'lavalink';
            else if (guildId) {
              const status = await activityFetch<PlayerStatus>(`/api/guilds/${guildId}/status`).catch(() => null);
              if (status && status.connected === false) failureKind = 'voice';
            }
          } catch {
            // The health check itself failing means the bot cannot be reached at all.
            failureKind = 'discord';
          }
        }

        setErrorKind(failureKind);
        setPhase('error');
        setMessage(failureMessage);
      }
    }

    initialize();
    return () => { cancelled = true; };
  }, [activityFetch, applySnapshot, request]);

  useEffect(() => {
    if (phase !== 'ready' || !guildId) return;
    const refresh = () => { if (!document.hidden) void refreshCapabilities(); };
    const timer = window.setInterval(refresh, 10_000);
    // A role given or taken in the meantime shows as soon as they look again.
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [guildId, phase, refreshCapabilities]);

  useEffect(() => {
    if (phase !== 'ready') return;
    const sdk = sdkRef.current;
    if (!sdk?.commands.setActivity) return;

    const send = () => {
      const activity = buildActivityRichPresence(status, getClockPosition(), Date.now(), gameReport);
      const serialized = JSON.stringify(activity);
      if (serialized === lastRichPresenceRef.current) return;
      lastRichPresenceRef.current = serialized;
      richPresenceSentAtRef.current = Date.now();
      void sdk.commands.setActivity?.({ activity }).catch((error) => {
        lastRichPresenceRef.current = '';
        console.warn('Could not update Discord Rich Presence:', error);
      });
    };
    // Discord takes five of these in twenty seconds. In between only the latest is kept.
    const wait = richPresenceSentAtRef.current + RICH_PRESENCE_GAP_MS - Date.now();
    if (wait <= 0) {
      send();
      return;
    }
    const timer = window.setTimeout(send, wait);
    return () => window.clearTimeout(timer);
  }, [
    gameReport,
    getClockPosition,
    phase,
    richPresenceRevision,
    status.connected,
    status.currentTrack?.artwork,
    status.currentTrack?.author,
    status.currentTrack?.duration,
    status.currentTrack?.nowPlaying,
    status.currentTrack?.title,
    status.currentTrack?.uri,
    status.paused,
    status.voiceChannelName,
  ]);

  useEffect(() => () => {
    const setActivity = sdkRef.current?.commands.setActivity;
    if (setActivity) void setActivity({ activity: null }).catch(() => undefined);
  }, []);

  // A swipe leaves the sheet pushed off the screen until it is gone. A panel opened before that
  // has to take the push back, or it and every one after it would open out of sight.
  const clearDrawerExit = useCallback(() => {
    if (drawerCloseTimerRef.current) {
      window.clearTimeout(drawerCloseTimerRef.current);
      drawerCloseTimerRef.current = null;
    }
    drawerGestureRef.current = null;
    setDrawerDragging(false);
    setDrawerDragY(null);
  }, []);

  const closePanel = useCallback(() => {
    if (!activePanel || drawerClosing) return;
    setDrawerClosing(true);
    if (drawerCloseTimerRef.current) window.clearTimeout(drawerCloseTimerRef.current);
    drawerCloseTimerRef.current = window.setTimeout(() => {
      setActivePanel(null);
      setDrawerClosing(false);
      drawerCloseTimerRef.current = null;
    }, 190);
  }, [activePanel, drawerClosing]);

  const togglePanel = useCallback((panel: Exclude<ActivityPanel, null>) => {
    clearDrawerExit();
    if (activePanel === panel && !drawerClosing) {
      setDrawerClosing(true);
      drawerCloseTimerRef.current = window.setTimeout(() => {
        setActivePanel(null);
        setDrawerClosing(false);
        drawerCloseTimerRef.current = null;
      }, 190);
      return;
    }
    setDrawerClosing(false);
    setPanelSwitched(activePanel !== null && activePanel !== panel);
    setActivePanel(panel);
  }, [activePanel, clearDrawerExit, drawerClosing]);

  useEffect(() => {
    if (phase !== 'ready') return;
    return backendRef.current?.subscribePanel?.((panel) => {
      clearDrawerExit();
      setDrawerClosing(false);
      setActivePanel(panel);
    });
  }, [clearDrawerExit, phase]);

  const finishDrawerGesture = useCallback((shouldClose: boolean) => {
    setDrawerDragging(false);
    drawerGestureRef.current = null;

    if (shouldClose) {
      setDrawerClosing(true);
      setDrawerDragY(window.innerHeight);
      if (drawerCloseTimerRef.current) window.clearTimeout(drawerCloseTimerRef.current);
      drawerCloseTimerRef.current = window.setTimeout(() => {
        setActivePanel(null);
        setDrawerClosing(false);
        setDrawerDragY(null);
        drawerCloseTimerRef.current = null;
      }, 220);
      return;
    }

    setDrawerDragY(0);
    window.setTimeout(() => setDrawerDragY(null), 220);
  }, []);

  const handleDrawerPointerDown = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (!window.matchMedia(PHONE).matches || event.button !== 0) return;
    if ((event.target as HTMLElement).closest('button')) return;
    const now = performance.now();
    drawerGestureRef.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      lastY: event.clientY,
      lastAt: now,
      velocity: 0,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    setDrawerDragging(true);
    setDrawerDragY(0);
  }, []);

  const handleDrawerPointerMove = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const gesture = drawerGestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    const now = performance.now();
    const elapsed = Math.max(1, now - gesture.lastAt);
    gesture.velocity = ((event.clientY - gesture.lastY) / elapsed) * 1000;
    gesture.lastY = event.clientY;
    gesture.lastAt = now;
    setDrawerDragY(Math.max(0, event.clientY - gesture.startY));
  }, []);

  const handleDrawerPointerEnd = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const gesture = drawerGestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    const distance = Math.max(0, event.clientY - gesture.startY);
    finishDrawerGesture(distance > 96 || gesture.velocity > 700);
  }, [finishDrawerGesture]);

  useEffect(() => () => {
    if (drawerCloseTimerRef.current) window.clearTimeout(drawerCloseTimerRef.current);
    if (controlFeedbackFrameRef.current) window.cancelAnimationFrame(controlFeedbackFrameRef.current);
    if (controlFeedbackTimerRef.current) window.clearTimeout(controlFeedbackTimerRef.current);
    if (volumeCommitTimerRef.current) window.clearTimeout(volumeCommitTimerRef.current);
    if (seekCommitTimerRef.current) window.clearTimeout(seekCommitTimerRef.current);
  }, []);

  useEffect(() => {
    if (!volumeOpen) return;
    const closeOnPointerDown = (event: PointerEvent) => {
      if (!volumeControlRef.current?.contains(event.target as Node)) setVolumeOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setVolumeOpen(false);
    };
    window.addEventListener('pointerdown', closeOnPointerDown);
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      window.removeEventListener('pointerdown', closeOnPointerDown);
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [volumeOpen]);

  const openExternalUrl = useCallback(async (url: string) => {
    if (!/^https?:\/\//i.test(url)) return;
    try {
      await sdkRef.current?.commands.openExternalLink({ url });
    } catch {
      notify('Could not open the link in your browser', 'error');
    }
  }, [notify]);

  useEffect(() => {
    if (phase !== 'ready' || !guildId) return;
    const controller = new AbortController();
    let active = true;
    let retryDelay = 1000;
    let hasReportedDisconnect = false;

    const wait = (delay: number) => new Promise<void>((resolve) => {
      window.setTimeout(resolve, delay);
    });

    async function streamSnapshots() {
      while (active && !controller.signal.aborted) {
        try {
          const response = await request(`/api/guilds/${guildId}/player/events?page=0`, {
            headers: { Authorization: `Bearer ${activityTokenRef.current}` },
            signal: controller.signal,
          });
          if (!response.ok || !response.body) throw new Error('Live player connection failed');

          hasReportedDisconnect = false;
          retryDelay = 1000;
          const reader = response.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';
          while (active) {
            const { value, done } = await reader.read();
            if (done) throw new Error('Live player connection closed');
            buffer += decoder.decode(value, { stream: true });
            const frames = buffer.split('\n\n');
            buffer = frames.pop() || '';
            for (const frame of frames) {
              const dataLine = frame.split('\n').find((line) => line.startsWith('data:'));
              if (!dataLine) continue;
              try {
                const snapshot = JSON.parse(dataLine.slice(5).trim()) as {
                  status?: PlayerStatus;
                  queue?: QueueSnapshot;
                  notice?: ServerNotice | null;
                };
                if (snapshot.notice && snapshot.notice.id !== lastServerNoticeIdRef.current) {
                  lastServerNoticeIdRef.current = snapshot.notice.id;
                  notify(snapshot.notice.message, snapshot.notice.tone);
                }
                applySnapshot(snapshot);
              } catch {
                // The next snapshot repairs malformed or incomplete data.
              }
            }
          }
        } catch (error) {
          if (!active || controller.signal.aborted) return;
          setStatus((current) => ({ ...current, connected: false }));
          if (!hasReportedDisconnect) {
            notify(error instanceof Error ? error.message : 'Live player connection lost', 'warning');
            hasReportedDisconnect = true;
          }
          await wait(retryDelay);
          retryDelay = Math.min(10_000, retryDelay * 2);
        }
      }
    }

    streamSnapshots();
    return () => {
      active = false;
      controller.abort();
    };
  }, [applySnapshot, guildId, notify, phase]);

  useEffect(() => {
    if (phase === 'starting') return;
    const timer = window.setTimeout(fetchRunner, 2000);
    return () => window.clearTimeout(timer);
  }, [phase]);

  useEffect(() => {
    if (phase !== 'ready') return;
    const tick = () => {
      const duration = status.currentTrack?.duration || Infinity;
      if (!seekDraggingRef.current && seekDraft === null) {
        setPosition(Math.min(duration, getClockPosition()));
      }
    };
    tick();
    const timer = setInterval(tick, 500);
    return () => clearInterval(timer);
  }, [getClockPosition, phase, seekDraft, status.currentTrack?.duration]);

  const playerAction = useCallback(async (action: string, body?: Record<string, unknown>) => {
    if (!guildId) return false;
    const previousClock = { ...clockRef.current };
    const previousStatus = status;

    if (action === 'toggle' && status.currentTrack) {
      const nextPaused = !status.paused;
      const frozenPosition = Math.min(status.currentTrack.duration || Infinity, getClockPosition());
      clockRef.current = { ...clockRef.current, base: frozenPosition, startedAt: Date.now(), paused: nextPaused };
      setPosition(frozenPosition);
      setStatus((current) => ({ ...current, paused: nextPaused, playing: true }));
    }
    if (action === 'autoplay') {
      const nextAutoplay = typeof body?.enabled === 'boolean' ? body.enabled : !status.autoplay;
      setStatus((current) => ({ ...current, autoplay: nextAutoplay }));
    }
    if (action === 'autoplay_like') {
      setStatus((current) => ({ ...current, autoplayFeedback: current.autoplayFeedback === 'like' ? null : 'like' }));
    }
    if (action === 'autoplay_dislike') {
      setStatus((current) => ({ ...current, autoplayFeedback: current.autoplayFeedback === 'dislike' ? null : 'dislike' }));
    }
    if (action === 'library_like') {
      setStatus((current) => ({ ...current, liked: !current.liked }));
    }

    setActionBusy(action);
    try {
      const result = await activityFetch<{ message?: string; liked?: boolean; station?: boolean; disliked?: boolean; count?: number; skipped?: number; voteSkip?: { votes: number; requiredVotes: number } | null }>(`/api/guilds/${guildId}/player/${action}`, {
        method: 'POST',
        body: body ? JSON.stringify(body) : undefined,
      });
      if (action === 'skip' && result.message && result.voteSkip) notify(result.message, 'info');
      if (action === 'autoplay_like') {
        setStatus((current) => ({ ...current, autoplayFeedback: result.liked ? 'like' : null }));
        notify(result.liked ? 'Liked: autoplay will pick more like this' : 'Like removed', 'success');
      }
      if (action === 'autoplay_dislike') {
        setStatus((current) => ({ ...current, autoplayFeedback: result.disliked ? 'dislike' : null }));
        notify(result.disliked ? 'Disliked: autoplay will steer clear of it' : 'Dislike removed', 'success');
      }
      if (action === 'library_like') {
        setStatus((current) => ({ ...current, liked: Boolean(result.liked) }));
        if (result.station) notify(result.liked ? 'Saved to your stations' : 'Removed from your stations', 'success');
        else notify(result.liked ? 'Saved to your Library' : 'Removed from your Library', 'success');
        setLibraryRefreshKey((key) => key + 1);
      }
      return result;
    } catch (error) {
      if ((error as Error & { status?: number }).status === 403) {
        await refreshCapabilities();
      }
      if (['toggle', 'autoplay', 'autoplay_like', 'autoplay_dislike', 'library_like', 'seek', 'volume'].includes(action)) {
        const rollbackClock = action === 'seek' ? seekRollbackRef.current || previousClock : previousClock;
        clockRef.current = rollbackClock;
        setStatus(previousStatus);
        setPosition(rollbackClock.base);
        if (action === 'seek') {
          seekPendingRef.current = null;
          setSeekDraft(null);
          seekRollbackRef.current = null;
        }
        if (action === 'volume') {
          volumePendingRef.current = null;
          setVolumeDraft(null);
        }
      }
      // 409 means a queue rule said no (a copy already waiting, the per-person limit), not a failure.
      const tone = (error as Error & { status?: number }).status === 409 ? 'info' : 'error';
      notify(error instanceof Error ? error.message : 'Player action failed', tone);
      return false;
    } finally {
      setActionBusy(null);
    }
  }, [activityFetch, getClockPosition, guildId, notify, refreshCapabilities, status]);

  const flashControl = useCallback((action: string) => {
    if (controlFeedbackFrameRef.current) window.cancelAnimationFrame(controlFeedbackFrameRef.current);
    if (controlFeedbackTimerRef.current) window.clearTimeout(controlFeedbackTimerRef.current);
    setControlFeedback(null);
    controlFeedbackFrameRef.current = window.requestAnimationFrame(() => {
      setControlFeedback(action);
      controlFeedbackFrameRef.current = null;
      controlFeedbackTimerRef.current = window.setTimeout(() => {
        setControlFeedback(null);
        controlFeedbackTimerRef.current = null;
      }, 680);
    });
  }, []);

  const runControlAction = useCallback(async (action: string, body?: Record<string, unknown>) => {
    const applied = await playerAction(action, body);
    if (applied) flashControl(action);
  }, [flashControl, playerAction]);

  // Sound edits bypass playerAction so dragging a slider never locks the other controls.
  const sendSound = useCallback(async (sound: SoundState) => {
    if (!guildId) return false;
    try {
      const result = await activityFetch<{ sound?: SoundState }>(`/api/guilds/${guildId}/player/sound`, {
        method: 'POST',
        body: JSON.stringify({ sound }),
      });
      if (result.sound) {
        const applied = result.sound;
        setStatus((current) => ({ ...current, sound: applied, filters: applied.preset }));
      }
      return true;
    } catch (error) {
      if ((error as Error & { status?: number }).status === 403) await refreshCapabilities();
      notify(error instanceof Error ? error.message : 'Could not change the sound', 'error');
      return false;
    }
  }, [activityFetch, guildId, notify, refreshCapabilities]);

  const libraryRequest = useCallback(<T,>(path: string, body?: Record<string, unknown>) => {
    return activityFetch<T>(`/api/guilds/${guildId}/library${path}`, body
      ? { method: 'POST', body: JSON.stringify(body) }
      : {});
  }, [activityFetch, guildId]);

  const searchTracks = useCallback((query: string, signal: AbortSignal) => (
    activityFetch<{ tracks?: SearchTrack[]; playlist?: SearchPlaylist | null }>(`/api/guilds/${guildId}/player/search`, { method: 'POST', body: JSON.stringify({ query }), signal })
  ), [activityFetch, guildId]);
  const musicSearch = useTrackSearch(searchTracks);
  const clearSearch = musicSearch.clear;
  const searchPlaylist = musicSearch.data?.playlist ?? null;

  const playLibrary = useCallback(async (playlistId: string, shuffle: boolean, fromKey?: string) => {
    if (!guildId) return false;
    try {
      const result = await activityFetch<{ title?: string; count?: number; skipped?: number }>(`/api/guilds/${guildId}/player/library`, {
        method: 'POST',
        body: JSON.stringify({ playlistId, shuffle, fromKey }),
      });
      const leftOut = result.skipped ? `, ${result.skipped} left out by the per-person limit` : '';
      notify(`${shuffle ? 'Shuffled in' : 'Queued'} ${result.count ?? 0} tracks from ${result.title || 'your library'}${leftOut}`, 'success');
      return true;
    } catch (error) {
      const status = (error as Error & { status?: number }).status;
      if (status === 403) await refreshCapabilities();
      notify(error instanceof Error ? error.message : 'Could not queue that playlist', status === 409 ? 'info' : 'error');
      return false;
    }
  }, [activityFetch, guildId, notify, refreshCapabilities]);

  const playLibraryTrack = useCallback(async (playlistId: string, entry: LibraryEntry, mode: LibraryTrackMode) => {
    const startsPlayback = !status.currentTrack;
    const queued = await playerAction('library_track', { playlistId, key: entry.key, mode, channelId });
    if (!queued) return false;
    const message = mode === 'now' || startsPlayback ? 'Playing now' : mode === 'next' ? 'Up next' : 'Added to queue';
    notify(`${message}: ${entry.title}`, 'success');
    return true;
  }, [channelId, notify, playerAction, status.currentTrack]);

  const searchRadioStations = useCallback(async (query: string) => {
    const result = await activityFetch<{ stations: RadioStation[] }>(`/api/guilds/${guildId}/radio/search?q=${encodeURIComponent(query)}`);
    return result.stations;
  }, [activityFetch, guildId]);

  const playRadioStation = useCallback(async (station: RadioStation) => {
    const applied = await playerAction('radio', { stationId: station.id, channelId });
    if (applied) notify(`Tuned in to ${station.name}`, 'success');
    return Boolean(applied);
  }, [channelId, notify, playerAction]);

  const fetchHistoryPage = useCallback((page: number) => {
    return activityFetch<HistoryPage>(`/api/guilds/${guildId}/history?page=${page}&limit=25`);
  }, [activityFetch, guildId]);

  const checkBotRecovered = useCallback(async () => {
    const response = await request('/api/healthz');
    if (!response.ok) return false;
    const health = await response.json() as { discord?: { ok?: boolean }; lavalink?: { ok?: boolean } };
    return health.discord?.ok !== false && health.lavalink?.ok !== false;
  }, [request]);

  const summonBot = useCallback(async () => {
    if (!guildId || summoning) return;
    setSummoning(true);
    try {
      await activityFetch(`/api/guilds/${guildId}/player/join`, {
        method: 'POST',
        body: JSON.stringify({ channelId: channelId ?? undefined }),
      });
      notify('Bread joined your voice channel', 'success');
      window.setTimeout(() => window.location.reload(), 700);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Summon failed', 'error');
    } finally {
      setSummoning(false);
    }
  }, [channelId, guildId, notify, summoning]);

  const bumpLibrary = useCallback(() => setLibraryRefreshKey((key) => key + 1), []);

  const { api: menu, layer: menuLayer } = useActivityMenuHost({ request: libraryRequest, onLibraryChange: bumpLibrary, openLink: openExternalUrl, notify });

  const requeueHistoryTrack = useCallback((uri: string) => {
    const queued = playerAction('play', { query: uri, origin: 'history' });
    if (queued instanceof Promise) {
      return queued.then((ok) => {
        if (ok) notify('Added to queue from history', 'success');
        return ok;
      });
    }
    return queued;
  }, [notify, playerAction]);

  const playHistoryTrackNext = useCallback(async (uri: string) => {
    const queued = await playerAction('playnext', { query: uri, origin: 'history' });
    if (queued) notify('Up next from history', 'success');
    return queued;
  }, [notify, playerAction]);

  const playHistoryTrackNow = useCallback((uri: string) => {
    const started = playerAction('playnow', { query: uri, origin: 'history' });
    if (started instanceof Promise) {
      return started.then((ok) => {
        if (ok) notify('Playing from history', 'success');
        return ok;
      });
    }
    return started;
  }, [notify, playerAction]);

  const commitSeek = useCallback(async (value: number) => {
    const duration = status.currentTrack?.duration || 0;
    const normalized = Math.max(0, Math.min(duration, Math.round(value)));
    seekDraggingRef.current = false;
    if (seekPendingRef.current === normalized) return;
    seekRollbackRef.current = { ...clockRef.current };
    seekPendingRef.current = normalized;
    setClockPosition(normalized);
    setSeekDraft(normalized);

    const applied = await playerAction('seek', { position: normalized });
    if (!applied) {
      seekPendingRef.current = null;
      setSeekDraft(null);
      seekRollbackRef.current = null;
      return;
    }
    setRichPresenceRevision((current) => current + 1);

    if (seekCommitTimerRef.current) window.clearTimeout(seekCommitTimerRef.current);
    seekCommitTimerRef.current = window.setTimeout(() => {
      seekPendingRef.current = null;
      setSeekDraft(null);
      seekRollbackRef.current = null;
      seekCommitTimerRef.current = null;
    }, 1800);
  }, [playerAction, setClockPosition, status.currentTrack?.duration]);

  const volumeLimit = Math.max(1, Math.round(capabilities?.maxVolume ?? 100));
  const commitVolume = useCallback(async (value: number) => {
    const normalized = Math.max(0, Math.min(volumeLimit, Math.round(value)));
    volumeDraggingRef.current = false;
    if (volumePendingRef.current === normalized) return;
    volumePendingRef.current = normalized;

    const applied = await playerAction('volume', { volume: normalized });
    if (!applied) {
      volumePendingRef.current = null;
      setVolumeDraft(null);
      return;
    }

    if (volumeCommitTimerRef.current) window.clearTimeout(volumeCommitTimerRef.current);
    volumeCommitTimerRef.current = window.setTimeout(() => {
      volumePendingRef.current = null;
      setVolumeDraft(null);
      volumeCommitTimerRef.current = null;
    }, 1800);
  }, [playerAction, volumeLimit]);

  useEffect(() => {
    if (volumeDraft === null || volumeDraggingRef.current || volumePendingRef.current === null) return;
    if (status.volume !== volumePendingRef.current) return;
    if (volumeCommitTimerRef.current) window.clearTimeout(volumeCommitTimerRef.current);
    volumePendingRef.current = null;
    volumeCommitTimerRef.current = null;
    setVolumeDraft(null);
  }, [status.volume, volumeDraft]);

  const currentTrackUri = status.currentTrack?.uri || '';
  const loadLyrics = useCallback(async () => {
    if (!guildId || !currentTrackUri) return;
    const requestId = ++lyricsRequestRef.current;
    const requestedTrackUri = currentTrackUri;
    setLyricsLoading(true);
    setLyrics(null);
    setLyricsError('');
    setLyricsTrackUri('');
    loadedLyricsUriRef.current = '';
    try {
      const result = await activityFetch<LyricsResult>(`/api/guilds/${guildId}/lyrics`);
      if (requestId !== lyricsRequestRef.current) return;
      setLyrics(result);
      setLyricsTrackUri(requestedTrackUri);
      loadedLyricsUriRef.current = requestedTrackUri;
    } catch (error) {
      if (requestId !== lyricsRequestRef.current) return;
      setLyrics(null);
      setLyricsError(error instanceof Error ? error.message : 'Lyrics are unavailable');
      setLyricsTrackUri(requestedTrackUri);
    } finally {
      if (requestId === lyricsRequestRef.current) setLyricsLoading(false);
    }
  }, [activityFetch, currentTrackUri, guildId]);

  useEffect(() => {
    if (activePanel === 'lyrics' || karaokeEnabled) {
      if (loadedLyricsUriRef.current !== currentTrackUri) loadLyrics();
    } else setLyricsError('');
  }, [activePanel, currentTrackUri, karaokeEnabled, loadLyrics]);

  // The Discord app swallows the native "select all" inside an Activity, so text fields do it themselves.
  // Alt is left alone: AltGr+A types a letter on some keyboards.
  useEffect(() => {
    const selectAll = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 'a' || !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
      const field = event.target;
      if (!(field instanceof HTMLTextAreaElement) && !(field instanceof HTMLInputElement && field.type === 'text')) return;
      event.preventDefault();
      field.select();
    };
    window.addEventListener('keydown', selectAll);
    return () => window.removeEventListener('keydown', selectAll);
  }, []);

  useEffect(() => {
    if (!activePanel) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closePanel();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activePanel, closePanel]);

  useEffect(() => {
    if (!notice) return;
    setNoticeClosing(false);
    const closeTimeout = window.setTimeout(() => setNoticeClosing(true), 4200);
    const removeTimeout = window.setTimeout(() => {
      const next = noticeQueueRef.current.shift() || null;
      setNoticeClosing(false);
      setNotice(next);
    }, 4480);
    return () => {
      window.clearTimeout(closeTimeout);
      window.clearTimeout(removeTimeout);
    };
  }, [notice]);

  const dismissNotice = useCallback(() => {
    if (!notice || noticeClosing) return;
    setNoticeClosing(true);
    window.setTimeout(() => {
      noticeQueueRef.current = [];
      setNotice(null);
      setNoticeClosing(false);
    }, 180);
  }, [notice, noticeClosing]);

  const handleUploadSelection = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] || null;
    if (!file) return;
    if (!/\.(mp3|flac|wav|ogg|m4a|aac|opus|webm)$/i.test(file.name)) {
      notify('Unsupported audio file type', 'warning');
      event.target.value = '';
      return;
    }
    if (file.size > 256 * 1024 * 1024) {
      notify('Maximum audio upload size is 256 MB', 'warning');
      event.target.value = '';
      return;
    }
    setUploadFile(file);
  }, [notify]);

  const handleUpload = useCallback(async () => {
    if (!guildId || !uploadFile || !activityTokenRef.current) return;
    setUploading(true);
    try {
      const response = await request(`/api/guilds/${guildId}/player/upload`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${activityTokenRef.current}`,
          'Content-Type': uploadFile.type || 'application/octet-stream',
          // HTTP header values are ASCII-only in browsers; keep the original name encoded.
          'X-File-Name': encodeURIComponent(uploadFile.name),
        },
        body: uploadFile,
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || `Upload failed: ${response.status}`);
      notify(`${body.started ? 'Playing now' : 'Queued'}: ${body.title || uploadFile.name}`, 'success');
      setUploadFile(null);
      setActivePanel('queue');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Upload failed', 'error');
    } finally {
      setUploading(false);
    }
  }, [guildId, notify, uploadFile]);

  const playSearchResult = useCallback(async (track: SearchTrack, mode: LibraryTrackMode) => {
    const startsPlayback = !status.currentTrack;
    const action = mode === 'now' ? 'playnow' : mode === 'next' ? 'playnext' : 'play';
    const queued = await playerAction(action, {
      encoded: track.encoded,
      query: track.encoded ? undefined : track.uri || `${track.author} ${track.title}`,
      track: {
        title: track.title,
        author: track.author,
        uri: track.uri,
        duration: track.duration,
        artwork: track.artwork,
        source: track.source,
        seekable: track.seekable,
        isStream: track.isStream,
        origin: track.origin,
      },
      channelId,
    });
    if (!queued) return;
    const message = mode === 'now' || startsPlayback ? 'Playing now' : mode === 'next' ? 'Up next' : 'Added to queue';
    notify(`${message}: ${track.title}`, 'success');
    if (mode === 'now' || startsPlayback) {
      clearSearch();
      closePanel();
    }
  }, [channelId, clearSearch, closePanel, notify, playerAction, status.currentTrack]);

  const addSearchPlaylist = useCallback(async () => {
    if (!searchPlaylist) return;
    const added = await playerAction('playlist', {
      cacheKey: searchPlaylist.key,
      channelId,
    });
    if (!added) return;
    const leftOut = added.skipped ? `, ${added.skipped} left out by the per-person limit` : '';
    notify(
      `${status.currentTrack ? 'Added to queue' : 'Playing'}: ${searchPlaylist.name} (${added.count ?? searchPlaylist.trackCount} tracks${leftOut})`,
      'success',
    );
    clearSearch();
    closePanel();
  }, [channelId, clearSearch, closePanel, notify, playerAction, searchPlaylist, status.currentTrack]);

  const canDj = capabilities?.canControlPlayer === true;
  const soundCustomized = Boolean(status.sound && (status.sound.preset || status.sound.speed !== 1 || status.sound.pitch !== 1 || status.sound.eq.some((gain) => gain !== 0)));
  const canQueue = capabilities?.canQueue === true;
  const hasTrack = Boolean(status.connected && status.currentTrack);
  const canSeekTrack = Boolean(canDj && status.currentTrack?.seekable);
  const normalizedRepeatMode = String(status.repeatMode || 'off').toLowerCase();
  const loopActive = !['off', 'none', 'false'].includes(normalizedRepeatMode);
  const loopLabel = normalizedRepeatMode === 'track'
    ? 'Loop track'
    : normalizedRepeatMode === 'queue'
      ? 'Loop queue'
      : 'Loop on';
  const displayedVolume = Math.min(volumeLimit, volumeDraft ?? status.volume);
  // Radio and other live streams have no end, so they read Live instead of a length.
  const isLiveTrack = Boolean(status.currentTrack?.isStream);
  const currentDuration = isLiveTrack ? 0 : status.currentTrack?.duration || 0;
  const durationLabel = isLiveTrack ? 'Live' : formatMs(currentDuration);
  // Signed upload URLs are for playback, not public track pages.
  const trackKey = status.currentTrack?.uri || 'idle';
  const upNext = queue?.tracks.length ? queue.tracks.slice(0, 2) : status.autoplayNext ? [status.autoplayNext] : [];
  const upNextNote = upNext[0] && [
    'isStream' in upNext[0] && upNext[0].isStream ? 'Live' : formatMs(upNext[0].duration),
    'requester' in upNext[0] ? upNext[0].requester && `Added by ${upNext[0].requester}` : 'Picked by autoplay',
  ].filter(Boolean).join(' · ');
  const cover = useCoverArt(trackKey, status.currentTrack?.artwork || '', {
    key: upNext[0]?.uri || '',
    artworks: upNext.map((track) => track.artwork || ''),
  });
  const swapSide = cover.back ? ' is-back' : '';
  const artSwap = `${swapSide}${cover.artSettled ? ' is-settled' : ''}`;
  const titleSwap = `${swapSide}${cover.titleSettled ? ' is-settled' : ''}`;
  // Stations that report their current song show it where the artist usually goes.
  const onAirLine = status.currentTrack?.nowPlaying ? `♪ ${status.currentTrack.nowPlaying}` : '';
  // On the radio this line changes with every song, while the station stays the same track.
  const authorSwap = onAirLine ? swapSide : titleSwap;
  const currentTrackLink = /^https?:\/\//i.test(currentTrackUri) && !currentTrackUri.includes('/api/uploads/')
    ? currentTrackUri
    : '';
  const percentAt = (time: number) => (currentDuration ? Math.min(100, (time / currentDuration) * 100) : 0);
  const syncedLyrics = useMemo(() => parseSyncedLyrics(lyrics?.syncedLyrics), [lyrics?.syncedLyrics]);
  const lyricIndexNow = () => {
    const time = seekDraft ?? songTime.get();
    return syncedLyrics.reduce((current, line, index) => (line.time <= time ? index : current), -1);
  };
  const activeLyricIndex = useSyncExternalStore(songTime.subscribe, lyricIndexNow, () => -1);
  const activeLyric = syncedLyrics[activeLyricIndex]?.text || '';
  const previousLyric = syncedLyrics[activeLyricIndex - 1]?.text || '';
  const nextLyric = syncedLyrics[activeLyricIndex + 1]?.text || '';
  const NoticeIcon = notice?.tone === 'success'
    ? CheckCircle2
    : notice?.tone === 'error' || notice?.tone === 'warning'
      ? AlertTriangle
      : Info;

  useEffect(() => {
    if (!lyricsSyncEnabled || activePanel !== 'lyrics' || activeLyricIndex < 0) return;
    const container = lyricsListRef.current;
    const activeLine = activeLyricRef.current;
    if (!container || !activeLine) return;
    const top = activeLine.offsetTop - container.clientHeight / 2 + activeLine.clientHeight / 2;
    container.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
  }, [activeLyricIndex, activePanel, lyricsSyncEnabled]);

  // Artwork, title and controls morph between the player and karaoke where View Transitions exist.
  const switchKaraoke = useCallback((enabled: boolean, extra?: () => void) => {
    const apply = () => {
      setKaraokeEnabled(enabled);
      extra?.();
    };
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion || typeof document.startViewTransition !== 'function') {
      apply();
      return;
    }
    const root = document.documentElement;
    root.classList.add('activity-vt-karaoke');
    const transition = document.startViewTransition(() => flushSync(apply));
    transition.finished.finally(() => {
      root.classList.remove('activity-vt-karaoke');
      finishStageEntrances('.activity-player-stage, .activity-karaoke-stage');
    });
  }, []);

  // Beside karaoke a panel can stay, unless it holds the same words or stands over them.
  const enterKaraoke = useCallback(() => switchKaraoke(true, () => {
    setLyricsSyncEnabled(true);
    if (activePanel === 'lyrics' || window.matchMedia(PHONE).matches) closePanel();
  }), [activePanel, closePanel, switchKaraoke]);

  const openKaraoke = useCallback(() => {
    if (!currentTrackUri) return;
    setKaraokePendingUri(currentTrackUri);
    if (loadedLyricsUriRef.current !== currentTrackUri && !lyricsLoading) void loadLyrics();
  }, [currentTrackUri, loadLyrics, lyricsLoading]);

  useEffect(() => {
    if (!karaokePendingUri) return;
    if (karaokePendingUri !== currentTrackUri) {
      setKaraokePendingUri('');
      return;
    }
    if (lyricsLoading || lyricsTrackUri !== currentTrackUri) return;
    setKaraokePendingUri('');
    if (syncedLyrics.length > 0) enterKaraoke();
    else notify('Synced lyrics are unavailable for this track.', 'warning');
  }, [currentTrackUri, enterKaraoke, karaokePendingUri, lyricsLoading, lyricsTrackUri, notify, syncedLyrics.length]);
  const karaokePending = Boolean(karaokePendingUri) && karaokePendingUri === currentTrackUri;

  // With nothing playing, the cover opens the runner in the player's place.
  const [gameOpen, setGameOpen] = useState(false);
  const [gameMode, setGameMode] = useState<RunnerMode>('idle');
  // The landing demo brings a backend of its own, and nobody there to rank.
  const demo = Boolean(backend);
  const leaderboard = useMemo(() => (demo ? undefined : createRunnerBoard(activityFetch, guildId)), [activityFetch, demo, guildId]);
  const trackArtRef = useRef<HTMLButtonElement | null>(null);
  // Discord shrinks the Activity to a corner of the screen. A run waits there instead of burning unseen.
  const mini = useMedia(MINI);
  const runUnderWay = gameOpen && gameMode !== 'idle' && gameMode !== 'over';

  // The cover grows into the game board and the board folds back into it where View Transitions exist.
  const switchGame = useCallback((open: boolean) => {
    const apply = () => {
      flushSync(() => {
        setGameOpen(open);
        if (!open) {
          setGameMode('idle');
          setGameReport(null);
        }
      });
      if (!open) trackArtRef.current?.focus({ preventScroll: true });
    };
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion || typeof document.startViewTransition !== 'function') {
      apply();
      return;
    }
    const root = document.documentElement;
    root.classList.add('activity-vt-game');
    const transition = document.startViewTransition(apply);
    transition.finished.finally(() => {
      root.classList.remove('activity-vt-game');
      finishStageEntrances('.activity-player-stage, .activity-game-stage');
    });
  }, []);
  const openGame = useCallback(() => {
    // An open panel holds the run, and beside the player it can be open while the cover is clicked.
    closePanel();
    switchGame(true);
  }, [closePanel, switchGame]);
  const closeGame = useCallback(() => switchGame(false), [switchGame]);

  // A song starting hands the view back to the player, but never pulls a run out from under someone.
  useEffect(() => {
    if (!gameOpen || !hasTrack || gameMode === 'running' || gameMode === 'paused' || gameMode === 'resuming') return;
    const timer = window.setTimeout(closeGame, gameMode === 'over' ? GAME_HANDBACK_MS : 0);
    return () => window.clearTimeout(timer);
  }, [closeGame, gameMode, gameOpen, hasTrack]);

  // The next track may have no synced lyrics; leave karaoke with the same morph that opened it.
  useEffect(() => {
    if (!karaokeEnabled || lyricsLoading) return;
    if (lyricsTrackUri !== currentTrackUri || syncedLyrics.length > 0) return;
    switchKaraoke(false, () => setLyricsSyncEnabled(false));
    notify('Synced lyrics are unavailable for this track. Karaoke was closed.', 'warning');
  }, [currentTrackUri, karaokeEnabled, lyricsLoading, lyricsTrackUri, notify, switchKaraoke, syncedLyrics.length]);

  const stopQueueAutoScroll = useCallback(() => {
    queueAutoScrollSpeedRef.current = 0;
    if (queueAutoScrollFrameRef.current !== null) {
      cancelAnimationFrame(queueAutoScrollFrameRef.current);
      queueAutoScrollFrameRef.current = null;
    }
  }, []);

  const updateQueueAutoScroll = useCallback((clientY: number) => {
    const container = queueScrollContainerRef.current;
    if (!container) return;

    const bounds = container.getBoundingClientRect();
    const edgeSize = Math.min(72, bounds.height * 0.24);
    const distanceFromTop = clientY - bounds.top;
    const distanceFromBottom = bounds.bottom - clientY;
    let speed = 0;

    if (distanceFromTop < edgeSize) {
      speed = -Math.ceil(18 * (1 - Math.max(0, distanceFromTop) / edgeSize));
    } else if (distanceFromBottom < edgeSize) {
      speed = Math.ceil(18 * (1 - Math.max(0, distanceFromBottom) / edgeSize));
    }

    queueAutoScrollSpeedRef.current = speed;
    if (speed === 0 || queueAutoScrollFrameRef.current !== null) return;

    const scroll = () => {
      const scrollContainer = queueScrollContainerRef.current;
      const currentSpeed = queueAutoScrollSpeedRef.current;
      if (!scrollContainer || currentSpeed === 0) {
        queueAutoScrollFrameRef.current = null;
        return;
      }
      scrollContainer.scrollTop += currentSpeed;
      queueAutoScrollFrameRef.current = requestAnimationFrame(scroll);
    };
    queueAutoScrollFrameRef.current = requestAnimationFrame(scroll);
  }, []);

  useEffect(() => stopQueueAutoScroll, [stopQueueAutoScroll]);

  const handleQueueDrop = useCallback(async (targetIndex: number) => {
    stopQueueAutoScroll();
    if (!canDj || dragIndex === null || dragIndex === targetIndex) {
      setDragIndex(null);
      setDropIndex(null);
      return;
    }
    await playerAction('move', { from: dragIndex, to: targetIndex });
    setDragIndex(null);
    setDropIndex(null);
  }, [canDj, dragIndex, playerAction, stopQueueAutoScroll]);

  // Drops the row locally once the bot confirms, so the collapsed card doesn't flash back
  // before the queue update arrives over the event stream.
  const handleQueueRemove = useCallback(async (index: number) => {
    if (!canDj) return;
    const revision = queueRevisionRef.current;
    const removed = await playerAction('remove', { start: index });
    // The new list can be here before the answer, and then this row is another track already.
    if (!removed || queueRevisionRef.current !== revision) return;
    setQueue((current) => current && {
      ...current,
      tracks: current.tracks.filter((_, trackIndex) => trackIndex !== index),
      total: Math.max(0, current.total - 1),
    });
  }, [canDj, playerAction]);

  const handleQueueClear = useCallback(async () => {
    const revision = queueRevisionRef.current;
    const result = await playerAction('clearqueue');
    if (!result) return;
    if (queueRevisionRef.current === revision) {
      queueLoadedPageRef.current = 0;
      queueDesiredPageRef.current = 0;
      setQueueRestore(null);
      setQueue((current) => current && { ...current, tracks: [], total: 0, page: 0, totalPages: 0 });
    }
    notify('Queue cleared', 'success');
  }, [notify, playerAction]);

  const playQueuedNow = useCallback((index: number, uri: string) => playerAction('jump', { index, uri }), [playerAction]);
  const playQueuedNext = useCallback((index: number) => playerAction('move', { from: index, to: 0 }), [playerAction]);

  const loadMoreQueue = useCallback(async () => {
    if (!guildId || !queue || queueLoadingMore || queue.tracks.length >= queue.total) return;
    const nextPage = queueLoadedPageRef.current + 1;
    if (nextPage >= queue.totalPages) return;

    setQueueLoadingMore(true);
    try {
      const nextQueue = await activityFetch<QueueSnapshot>(`/api/guilds/${guildId}/queue?page=${nextPage}`);
      if (nextQueue.revision !== queueRevisionRef.current || nextQueue.revision !== queue.revision) {
        const refreshedQueue = await activityFetch<QueueSnapshot>(`/api/guilds/${guildId}/queue?page=0`);
        queueLoadedPageRef.current = 0;
        queueRevisionRef.current = refreshedQueue.revision;
        setQueue(refreshedQueue);
        notify('Queue changed while loading. Showing the latest tracks.', 'info');
      } else {
        queueLoadedPageRef.current = nextQueue.page;
        queueDesiredPageRef.current = nextQueue.page;
        setQueue((current) => ({
          ...nextQueue,
          tracks: [...(current?.tracks || []), ...nextQueue.tracks],
        }));
      }
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not load more queue tracks', 'error');
    } finally {
      setQueueLoadingMore(false);
    }
  }, [activityFetch, guildId, notify, queue, queueLoadingMore]);

  const renderSeek = () => (
    <ActivityTime time={songTime} held={seekDraft}>{(displayedPosition) => (
      <div className="activity-seek-group">
        <div
          className="activity-seek"
          data-dragging={seekDraft !== null || undefined}
          style={{ '--seek-at': `${percentAt(displayedPosition)}%` } as CSSProperties}
          onPointerMove={(event) => {
            if (!canSeekTrack || !currentDuration) return;
            const rect = event.currentTarget.getBoundingClientRect();
            if (rect.width > 0) setSeekPreview(Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)));
          }}
          onPointerLeave={() => setSeekPreview(null)}
        >
          <span className="activity-seek-bar" aria-hidden="true">
            {seekPreview !== null && canSeekTrack && <i className="is-ahead" style={{ width: `${seekPreview * 100}%` }} />}
            <i className="is-played" />
          </span>
          {canSeekTrack && <span className="activity-seek-knob" aria-hidden="true" />}
          {seekPreview !== null && canSeekTrack && (
            <output
              className="activity-seek-preview"
              style={{ '--seek-pointer': `${seekPreview * 100}%`, '--seek-letters': formatMs(seekPreview * currentDuration).length } as CSSProperties}
            >
              {formatMs(seekPreview * currentDuration)}
            </output>
          )}
          <input
            className="activity-seek-input"
            type="range"
            min={0}
            max={currentDuration || 1}
            value={Math.min(displayedPosition, currentDuration || 1)}
            disabled={!canSeekTrack}
            onPointerDown={(event) => {
              if (seekCommitTimerRef.current) window.clearTimeout(seekCommitTimerRef.current);
              seekCommitTimerRef.current = null;
              seekPendingRef.current = null;
              seekDraggingRef.current = true;
              event.currentTarget.setPointerCapture(event.pointerId);
              setSeekDraft(Number(event.currentTarget.value));
            }}
            onChange={(event) => setSeekDraft(Number(event.target.value))}
            onPointerUp={(event) => commitSeek(Number(event.currentTarget.value))}
            onPointerCancel={() => {
              seekDraggingRef.current = false;
              seekPendingRef.current = null;
              setSeekDraft(null);
            }}
            onKeyUp={(event) => {
              if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'].includes(event.key)) {
                commitSeek(Number(event.currentTarget.value));
              }
            }}
            onBlur={(event) => {
              if (seekDraft !== null && seekPendingRef.current === null) commitSeek(Number(event.currentTarget.value));
            }}
            aria-label={canSeekTrack ? 'Track position' : 'Track position (not seekable)'}
            aria-valuetext={`${formatMs(displayedPosition)} of ${durationLabel}`}
          />
        </div>
        <div className="activity-time-row"><span>{formatMs(displayedPosition)}</span><span>{durationLabel}</span></div>
      </div>
    )}</ActivityTime>
  );

  const renderPlayerControls = () => (
    <ActivityPlayerControls
      seek={renderSeek()}
      status={status}
      queueTotal={queue?.total || 0}
      canDj={canDj}
      hasTrack={hasTrack}
      actionBusy={actionBusy}
      controlFeedback={controlFeedback}
      loopActive={loopActive}
      runControlAction={runControlAction}
      playerAction={playerAction}
      volumeOpen={volumeOpen}
      setVolumeOpen={setVolumeOpen}
      volumeControlRef={volumeControlRef}
      displayedVolume={displayedVolume}
      volumeLimit={volumeLimit}
      volumeCommitTimerRef={volumeCommitTimerRef}
      volumeDraggingRef={volumeDraggingRef}
      volumePendingRef={volumePendingRef}
      volumeDraft={volumeDraft}
      setVolumeDraft={setVolumeDraft}
      commitVolume={commitVolume}
      soundOpen={activePanel === 'sound'}
      soundActive={soundCustomized}
      onToggleSound={() => togglePanel('sound')}
    />
  );

  // Right click on the cover. With nothing playing it leads to things to play.
  const coverMenu = (): ActivityMenuContent => ({
    title: status.currentTrack?.title || 'Nothing is playing',
    groups: hasTrack ? [
      [
        !isLiveTrack && { label: karaokeEnabled ? 'Back to player' : 'Karaoke', icon: Mic2, onSelect: karaokeEnabled ? () => switchKaraoke(false) : openKaraoke },
        status.likeable !== false && {
          label: status.liked ? 'Remove from Liked' : isLiveTrack ? 'Save station' : 'Save to Liked',
          icon: Heart,
          filled: Boolean(status.liked),
          onSelect: () => runControlAction('library_like'),
        },
      ],
      isLiveTrack ? [] : menu.trackItems({ uri: currentTrackUri, title: status.currentTrack?.title || '' }, { like: false }),
    ] : [[
      { label: 'Add music', icon: Search, onSelect: () => togglePanel('search') },
      { label: 'Open Library', icon: Library, onSelect: () => togglePanel('library') },
      !gameOpen && { label: 'Play a round', icon: Gamepad2, onSelect: openGame },
    ]],
  });

  if (phase === 'starting') {
    return <ActivityIntro message={message} step={introExiting ? 5 : INTRO_STEPS[message] ?? 1} leaving={introExiting} />;
  }

  if (phase === 'error') {
    const visual = ACTIVITY_ERROR_VISUALS[errorKind];
    const VisualIcon = visual.icon;
    return (
      <ActivityOutageScreen
        icon={<VisualIcon size={30} />}
        title={visual.title}
        message={message}
        game={ACTIVITY_GAME_KINDS.has(errorKind)}
        checkRecovery={ACTIVITY_RECOVERABLE_KINDS.has(errorKind) ? checkBotRecovered : undefined}
        actions={(
          <>
            {errorKind === 'voice' && guildId && (
              <button type="button" className="activity-error-button primary" onClick={summonBot} disabled={summoning}>
                <PlugZap size={16} /><span>{summoning ? 'Summoning…' : 'Summon bot'}</span>
              </button>
            )}
            <button type="button" className="activity-error-button" onClick={() => window.location.reload()}>
              <RefreshCw size={16} /><span>Retry</span>
            </button>
          </>
        )}
      />
    );
  }

  if (phase !== 'ready') {
    return (
      <main className="activity-shell activity-centered">
        <div className="activity-status-mark"><Disc3 size={30} /></div>
        <p className="activity-kicker">Bread Activity</p>
        <h1>{phase === 'unsupported' ? 'Open in Discord' : 'Loading Bread'}</h1>
        <p className="activity-muted">{message}</p>
        {phase === 'unsupported' && <a className="activity-link" href="/">Back to Bread</a>}
      </main>
    );
  }

  // Shared by the small views of the player and of karaoke.
  const compactGlow = cover.artwork && <img className="activity-compact-glow" src={activityArtworkSrc(cover.artwork)} alt="" aria-hidden="true" />;
  const compactProgress = (
    <ActivityTime time={songTime} held={seekDraft}>{(displayedPosition) => (
      <div className="activity-compact-progress" aria-label={`${formatMs(displayedPosition)} of ${durationLabel}`}>
        <time>{formatMs(displayedPosition)}</time>
        <span><i style={{ transform: `scaleX(${percentAt(displayedPosition) / 100})` }} /></span>
        <time>{durationLabel}</time>
      </div>
    )}</ActivityTime>
  );

  return (
    <ActivityMenuProvider value={menu}>
    <main className="activity-shell activity-workspace-shell" data-mini={runUnderWay && !hasTrack && !karaokeEnabled ? 'run' : undefined} data-docked={!mini || undefined}>
      <header className="activity-header">
        <button type="button" className="activity-brand" onClick={() => openExternalUrl('https://breadmusic.aleksh.xyz')} aria-label="Open Bread website">
          <img src="/assets/bread-mark.webp" alt="" />
          <div><strong>Bread</strong><span>Music Activity</span></div>
        </button>
        <div className="activity-context">
          <span className="activity-live-dot" />
          <span>{status.voiceChannelName || (channelId ? 'Voice channel' : 'Discord')}</span>
          <span className="activity-context-divider" />
          <span>{canDj ? 'DJ controls' : 'View only'}</span>
        </div>
      </header>

      {notice && (
        <div
          key={notice.id}
          className={`activity-notice tone-${notice.tone}${noticeClosing ? ' is-closing' : ''}`}
          role={notice.tone === 'error' ? 'alert' : 'status'}
        >
          <NoticeIcon className="activity-notice-icon" size={17} aria-hidden="true" />
          <span>{notice.message}</span>
          <button type="button" onClick={dismissNotice} aria-label="Dismiss message"><X size={16} /></button>
        </div>
      )}

      <div className="activity-workspace" data-panel={activePanel && !drawerClosing ? '' : undefined}>
        <ActivityStageArea panelOpen={Boolean(activePanel) && !drawerClosing}>
        {karaokeEnabled ? (
          <section className={`activity-karaoke-stage ${status.paused ? 'is-paused' : 'is-playing'}`}>
            {mini && compactGlow}
            <div className="activity-karaoke-track">
              <button type="button" {...menu.menuProps(coverMenu)} className="activity-karaoke-art" onClick={() => switchKaraoke(false)} title="Back to player" aria-label="Back to player">
                <ActivityArtwork src={cover.artwork} />
              </button>
              <div>
                <strong>{status.currentTrack?.title || 'Nothing is playing'}</strong>
                <span className="activity-karaoke-author">{onAirLine || status.currentTrack?.author || 'Bread'}</span>
              </div>
              <button type="button" onClick={() => switchKaraoke(false)} title="Exit karaoke" aria-label="Exit karaoke"><X size={16} /></button>
            </div>
            {!mini && !lyricsLoading && !lyricsError ? (
              <ActivityKaraokeText lines={syncedLyrics} activeIndex={activeLyricIndex} onSeek={canSeekTrack ? commitSeek : undefined} />
            ) : (
            <div className="activity-karaoke-lines" aria-live="polite" aria-atomic="true">
              {lyricsLoading ? (
                <div className="activity-karaoke-empty"><ActivitySpinner /> Loading lyrics</div>
              ) : lyricsError ? (
                <div className="activity-karaoke-empty">{lyricsError}</div>
              ) : (
                <>
                  <p key={`previous-${activeLyricIndex}`} className="is-previous">{previousLyric}</p>
                  <strong key={`current-${activeLyricIndex}`} className="is-current">{activeLyric || 'Instrumental'}</strong>
                  <p key={`next-${activeLyricIndex}`} className="is-next">{nextLyric}</p>
                </>
              )}
            </div>
            )}
            {mini && compactProgress}
          </section>
        ) : (
        <>
        {status.currentTrack ? (
        <section className={`activity-compact-player ${status.paused || !hasTrack ? 'is-paused' : 'is-playing'}`}>
          {compactGlow}
          <div className="activity-compact-track">
            <div className={`activity-compact-art${artSwap}`} {...menu.menuProps(coverMenu)}>
              <ActivityArtwork key={cover.key} src={cover.artwork} />
            </div>
            <div className="activity-compact-copy">
              <div className="activity-compact-brand">
                <span className={`activity-playing-indicator ${status.paused || !hasTrack ? 'paused' : ''}`} aria-hidden="true" />
                <span>{!hasTrack ? 'Player offline' : status.paused ? 'Paused' : 'Playing'}</span>
              </div>
              <div className="activity-title-row">
                <h1 key={`title-${trackKey}`} className={`activity-track-swap${titleSwap}`}>
                  {currentTrackLink ? (
                    <a href={currentTrackLink} target="_blank" rel="noreferrer" onClick={(event) => { event.preventDefault(); openExternalUrl(currentTrackLink); }}>
                      {status.currentTrack.title}
                    </a>
                  ) : status.currentTrack.title}
                </h1>
                <ActivityHeartButton status={status} hasTrack={hasTrack} actionBusy={actionBusy} controlFeedback={controlFeedback} onToggle={() => runControlAction('library_like')} />
              </div>
              <p key={`author-${trackKey}-${onAirLine}`} className={`activity-track-swap is-second${authorSwap}`}>{onAirLine || status.currentTrack?.author || 'Bread'}</p>
            </div>
          </div>

          {compactProgress}

          <div className="activity-compact-badges" aria-label="Playback status">
            {status.autoplay && (
              <ActivityAutoplayBadge
                label="Autoplay"
                status={status}
                hasTrack={hasTrack}
                actionBusy={actionBusy}
                controlFeedback={controlFeedback}
                runControlAction={runControlAction}
              />
            )}
            {loopActive && <span>{loopLabel}</span>}
            {runUnderWay && <span className="paused">Run paused</span>}
            {status.voteSkip && <span key={`vote-${status.voteSkip.votes}-${status.voteSkip.requiredVotes}`} className="vote">Skip {status.voteSkip.votes}/{status.voteSkip.requiredVotes}</span>}
          </div>
        </section>
        ) : (
        <section className="activity-compact-player is-empty">
          <img src="/assets/bread-mark.webp" alt="" />
          <h1>Nothing is playing</h1>
          <p>Open Bread and pick a song</p>
        </section>
        )}

        {gameOpen ? (
        <section className="activity-game-stage">
          <div className="activity-game-bar" data-live={hasTrack || undefined}>
            <div key={hasTrack ? `mark-${trackKey}` : 'mark-idle'} className="activity-game-mark">
              {hasTrack ? <ActivityArtwork src={status.currentTrack?.artwork} /> : <Gamepad2 size={20} aria-hidden="true" />}
            </div>
            <div key={hasTrack ? 'copy-live' : 'copy-idle'} className="activity-game-copy" aria-live="polite">
              <strong>{hasTrack ? 'Now playing' : 'Nothing is playing yet'}</strong>
              <span>{hasTrack ? status.currentTrack?.title : 'Add a song and the game makes way.'}</span>
            </div>
            <button type="button" className={`activity-error-button${hasTrack ? ' primary' : ''}`} onClick={closeGame}>
              {hasTrack ? <Play size={16} aria-hidden="true" /> : <X size={16} aria-hidden="true" />}
              <span>{hasTrack ? 'Open player' : 'Back to player'}</span>
            </button>
          </div>
          <ActivityRunnerGame
            size="stage"
            autoFocus
            ducked={hasTrack}
            suspended={Boolean(activePanel) || mini}
            leaderboard={leaderboard}
            shop={demo ? undefined : breadShop}
            trial={demo}
            onModeChange={setGameMode}
            onReport={setGameReport}
            onExit={closeGame}
          />
          {runUnderWay && (
            <div className="activity-mini-words" aria-hidden="true">
              <i />
              <strong>Run paused</strong>
              <span>Open Bread to carry on</span>
            </div>
          )}
        </section>
        ) : (
        <section className={`activity-player-stage ${status.paused ? 'is-paused' : 'is-playing'}`}>
          <button
            ref={trackArtRef}
            type="button"
            className={`activity-track-art${hasTrack ? '' : ' is-idle'}${artSwap}`}
            aria-busy={karaokePending}
            onClick={hasTrack ? openKaraoke : openGame}
            aria-label={hasTrack ? 'Open karaoke' : 'Play a round'}
            title={hasTrack ? 'Open karaoke' : 'Play a round'}
            {...menu.menuProps(coverMenu)}
          >
            <ActivityArtwork key={cover.key} src={cover.artwork} large />
            {cover.previous && (
              <img key={`previous-${cover.key}`} className="activity-art-previous" src={activityArtworkSrc(cover.previous)} alt="" aria-hidden="true" />
            )}
            {!hasTrack && <ActivityCoverPeek />}
            <span className={`activity-track-art-hint${karaokePending ? ' is-pending' : ''}`} aria-hidden="true">
              {!hasTrack ? <><Gamepad2 size={15} /> Play a round</> : karaokePending ? <><ActivitySpinner /> Finding lyrics</> : <><Mic2 size={15} /> Karaoke</>}
            </span>
          </button>

          <div className="activity-player-main">
            <div className="activity-track-copy">
              <div className="activity-playback-state">
                <span className={hasTrack && status.paused ? 'paused' : ''}>{hasTrack ? (status.paused ? 'Paused' : 'Now playing') : status.connected ? 'Player idle' : 'Player offline'}</span>
                {status.autoplay && (
                  <ActivityAutoplayBadge
                    label="Autoplay"
                    status={status}
                    hasTrack={hasTrack}
                    actionBusy={actionBusy}
                    controlFeedback={controlFeedback}
                    runControlAction={runControlAction}
                  />
                )}
                {loopActive && <span className="loop">{loopLabel}</span>}
                {status.voteSkip && (
                  <span
                    key={`vote-${status.voteSkip.votes}-${status.voteSkip.requiredVotes}`}
                    className="vote"
                  >
                    Skip {status.voteSkip.votes}/{status.voteSkip.requiredVotes}
                  </span>
                )}
              </div>
              <div className="activity-title-row">
                <h1 key={`title-${trackKey}`} className={`activity-track-swap${titleSwap}`}>
                  {currentTrackLink ? (
                    <a href={currentTrackLink} target="_blank" rel="noreferrer" onClick={(event) => { event.preventDefault(); openExternalUrl(currentTrackLink); }}>
                      {status.currentTrack?.title}
                    </a>
                  ) : status.currentTrack?.title || 'Nothing is playing'}
                </h1>
                <ActivityHeartButton status={status} hasTrack={hasTrack} actionBusy={actionBusy} controlFeedback={controlFeedback} onToggle={() => runControlAction('library_like')} />
              </div>
              <p key={`author-${trackKey}-${onAirLine}`} className={`activity-track-swap is-second${authorSwap}`}>{onAirLine || status.currentTrack?.author || 'Open Add music to start playback.'}</p>
              {hasTrack && <small className="activity-track-requester">
                {status.currentTrack?.requesterAvatar && (
                  <img key={status.currentTrack.requesterAvatar} src={activityArtworkSrc(status.currentTrack.requesterAvatar)} alt="" onError={(event) => { event.currentTarget.hidden = true; }} />
                )}
                Requested by <strong>{status.currentTrack?.requester || 'Unknown'}</strong>
              </small>}
            </div>

            {hasTrack && upNext[0] && (
              <button type="button" className="activity-up-next" onClick={() => activePanel !== 'queue' && togglePanel('queue')} title="Open the queue">
                <span className="activity-up-next-arrow" aria-hidden="true"><ChevronRight size={13} /></span>
                <span className="activity-up-next-line"><span>Up next</span> <strong>{upNext[0].title}</strong> <span>{upNext[0].author}</span></span>
                <span className="activity-up-next-card frost" aria-hidden="true">
                  <ActivityArtwork src={upNext[0].artwork} />
                  <span>
                    <strong>{upNext[0].title}</strong>
                    <small>{upNext[0].author}</small>
                    <small>{upNextNote}</small>
                  </span>
                </span>
              </button>
            )}
          </div>
        </section>
        )}
        </>
        )}
        </ActivityStageArea>

        <ActivityPanelNav
          activePanel={activePanel}
          queueTotal={queue?.total || 0}
          canQueue={canQueue}
          hasTrack={hasTrack}
          togglePanel={togglePanel}
          showLibrary
        />

        {activePanel && (
          <>
            <button type="button" className={`activity-drawer-backdrop ${drawerClosing ? 'is-closing' : ''}`} onClick={closePanel} aria-label="Close panel" />
            <aside
              className={`activity-drawer ${drawerClosing ? 'is-closing' : ''}${panelSwitched ? ' is-switching' : ''}${drawerDragging ? ' is-dragging' : ''}${drawerClosing && drawerDragY !== null ? ' is-gesture-closing' : ''}`}
              aria-label={`${activePanel} panel`}
              style={drawerDragY === null ? undefined : {
                transform: `translateY(${drawerDragY}px)`,
                transition: drawerDragging ? 'none' : 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
              }}
            >
              <div
                className="activity-drawer-header"
                onPointerDown={handleDrawerPointerDown}
                onPointerMove={handleDrawerPointerMove}
                onPointerUp={handleDrawerPointerEnd}
                onPointerCancel={() => finishDrawerGesture(false)}
              >
                <div key={activePanel} className="activity-drawer-title">
                  <strong>{ACTIVITY_PANEL_TITLES[activePanel]}</strong>
                  <span>
                    {activePanel === 'queue'
                      ? `${queue?.total || 0} tracks`
                      : activePanel === 'search'
                        ? addView === 'radio' ? 'Live stations from around the world' : 'Search or upload audio'
                        : activePanel === 'sound'
                          ? 'Presets, EQ, speed and pitch'
                          : activePanel === 'library'
                            ? 'Your Liked tracks and playlists'
                          : status.currentTrack?.title || 'Current track'}
                  </span>
                </div>
                {activePanel === 'queue' && queueView === 'queue' && canDj && Boolean(queue?.total) && (
                  <ActivityQueueClear total={queue?.total ?? 0} disabled={Boolean(actionBusy)} onClear={handleQueueClear} />
                )}
                <button type="button" onClick={closePanel} aria-label="Close panel"><X size={18} /></button>
              </div>

              <div
                key={activePanel}
                className="activity-drawer-body"
                ref={activePanel === 'queue' || activePanel === 'library' ? queueScrollContainerRef : undefined}
                onDragOver={(event) => {
                  if (dragIndex === null && activePanel !== 'library') return;
                  event.preventDefault();
                  updateQueueAutoScroll(event.clientY);
                }}
                onDrop={stopQueueAutoScroll}
                onDragEnd={stopQueueAutoScroll}
                onDragLeave={(event) => {
                  const nextTarget = event.relatedTarget;
                  if (!(nextTarget instanceof Node) || !event.currentTarget.contains(nextTarget)) stopQueueAutoScroll();
                }}
              >
                {activePanel === 'queue' && (
                  <>
                    <div className="activity-queue-switch" role="tablist" aria-label="Queue panel view">
                      <button
                        type="button"
                        role="tab"
                        aria-selected={queueView === 'queue'}
                        className={queueView === 'queue' ? 'active' : ''}
                        onClick={() => setQueueView('queue')}
                      >
                        Queue
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={queueView === 'history'}
                        className={queueView === 'history' ? 'active' : ''}
                        onClick={() => setQueueView('history')}
                      >
                        History
                      </button>
                    </div>
                    {queueView === 'history' ? (
                      <ActivityHistoryPanel
                        canDj={canDj}
                        canQueue={canQueue}
                        actionBusy={actionBusy}
                        fetchHistoryPage={fetchHistoryPage}
                        onRequeue={requeueHistoryTrack}
                        onPlayNow={playHistoryTrackNow}
                        onPlayNext={playHistoryTrackNext}
                        libraryRequest={libraryRequest}
                        onLibraryChange={bumpLibrary}
                        notify={notify}
                      />
                    ) : (
                      <ActivityQueuePanel
                        queue={queue}
                        canDj={canDj}
                        queueRestore={queueRestore}
                        dragIndex={dragIndex}
                        dropIndex={dropIndex}
                        queueLoadingMore={queueLoadingMore}
                        setDragIndex={setDragIndex}
                        setDropIndex={setDropIndex}
                        stopQueueAutoScroll={stopQueueAutoScroll}
                        handleQueueDrop={handleQueueDrop}
                        handleQueueRemove={handleQueueRemove}
                        onPlayNow={playQueuedNow}
                        onPlayNext={playQueuedNext}
                        loadMoreQueue={loadMoreQueue}
                        autoplayNext={status.autoplay ? status.autoplayNext ?? null : null}
                        rerollBusy={actionBusy === 'autoplay_reroll'}
                        onReroll={hasTrack ? () => playerAction('autoplay_reroll') : undefined}
                      />
                    )}
                  </>
                )}

                {activePanel === 'search' && (
                  <div className="activity-queue-switch" role="tablist" aria-label="Add music view">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={addView === 'music'}
                      className={addView === 'music' ? 'active' : ''}
                      onClick={() => setAddView('music')}
                    >
                      Music
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={addView === 'radio'}
                      className={addView === 'radio' ? 'active' : ''}
                      onClick={() => setAddView('radio')}
                    >
                      Radio
                    </button>
                  </div>
                )}

                {activePanel === 'search' && addView === 'radio' && (
                  <ActivityRadioPanel
                    canQueue={canQueue}
                    refreshKey={libraryRefreshKey}
                    searchStations={searchRadioStations}
                    libraryRequest={libraryRequest}
                    onPlay={playRadioStation}
                    openLink={openExternalUrl}
                    onLibraryChange={bumpLibrary}
                    notify={notify}
                  />
                )}

                {activePanel === 'search' && addView === 'music' && (
                  <ActivitySearchPanel
                    uploadDisabled={backend?.uploadsDisabled}
                    canDj={canDj}
                    canQueue={canQueue}
                    hasTrack={hasTrack}
                    actionBusy={actionBusy}
                    search={musicSearch}
                    uploadFile={uploadFile}
                    uploading={uploading}
                    handleUploadSelection={handleUploadSelection}
                    handleUpload={handleUpload}
                    addSearchPlaylist={addSearchPlaylist}
                    playSearchResult={playSearchResult}
                  />
                )}

                {activePanel === 'lyrics' && (
                  <ActivityLyricsPanel
                    lyricsSyncEnabled={lyricsSyncEnabled}
                    karaokeEnabled={karaokeEnabled}
                    lyricsLoading={lyricsLoading}
                    syncedLyrics={syncedLyrics}
                    lyricsError={lyricsError}
                    plainLyrics={lyrics?.plainLyrics}
                    activeLyricIndex={activeLyricIndex}
                    lyricsListRef={lyricsListRef}
                    activeLyricRef={activeLyricRef}
                    onToggleSync={() => setLyricsSyncEnabled((enabled) => !enabled)}
                    onToggleKaraoke={() => {
                      if (!karaokeEnabled) {
                        openKaraoke();
                        return;
                      }
                      switchKaraoke(false, () => {
                        setLyricsSyncEnabled(false);
                        closePanel();
                      });
                    }}
                    loadLyrics={loadLyrics}
                  />
                )}

                {activePanel === 'sound' && (
                  <ActivitySoundPanel sound={status.sound} canEdit={canDj} onChange={sendSound} libraryRequest={libraryRequest} notify={notify} />
                )}

                {activePanel === 'library' && (
                  <ActivityLibraryPanel
                    canQueue={canQueue}
                    hasTrack={hasTrack}
                    refreshKey={libraryRefreshKey}
                    request={libraryRequest}
                    search={searchTracks}
                    canDj={canDj}
                    onPlay={playLibrary}
                    onPlayTrack={playLibraryTrack}
                    notify={notify}
                  />
                )}
              </div>
            </aside>
          </>
        )}

        {!mini && hasTrack && (karaokeEnabled || !gameOpen) && (
          <section className={`activity-dock ${status.paused ? 'is-paused' : 'is-playing'}`} aria-label="Player controls">
            {renderPlayerControls()}
          </section>
        )}
      </div>
    </main>
    {menuLayer}
    </ActivityMenuProvider>
  );
}
