import { useCallback, useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { Heart, History, ListPlus, ListStart, Play, Plus, SquarePlus } from 'lucide-react';
import type { HistoryPage } from '@/lib/api';
import { ActivityArtwork, ActivitySpinner } from '@/components/activity/ActivityArtwork';
import { useActivityMenu } from '@/components/activity/ActivityMenu';
import type { LibraryRequest } from '@/components/activity/ActivityLibraryPanel';

type ActivityHistoryPanelProps = {
  canDj: boolean;
  canQueue: boolean;
  actionBusy: string | null;
  fetchHistoryPage: (page: number) => Promise<HistoryPage>;
  onRequeue: (uri: string) => void | Promise<unknown>;
  onPlayNow: (uri: string) => void | Promise<unknown>;
  onPlayNext: (uri: string) => void | Promise<unknown>;
  libraryRequest: LibraryRequest;
  onLibraryChange: () => void;
  notify: (message: string, tone: 'success' | 'error' | 'info') => void;
};

function isReplayable(uri: string | undefined) {
  return typeof uri === 'string' && /^https?:\/\//i.test(uri);
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error && error.message ? error.message : fallback;
}

function relativeTime(timestamp: number) {
  const seconds = Math.max(1, Math.round((Date.now() - timestamp) / 1000));
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(timestamp).toLocaleDateString();
}

export function ActivityHistoryPanel({
  canDj,
  canQueue,
  actionBusy,
  fetchHistoryPage,
  onRequeue,
  onPlayNow,
  onPlayNext,
  libraryRequest,
  onLibraryChange,
  notify,
}: ActivityHistoryPanelProps) {
  const [history, setHistory] = useState<HistoryPage | null>(null);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyUri, setBusyUri] = useState<string | null>(null);
  const [likedUris, setLikedUris] = useState<Set<string>>(() => new Set());
  const menu = useActivityMenu();

  useEffect(() => {
    let cancelled = false;
    if (page === 0) setLoading(true);
    else setLoadingMore(true);
    setError(null);

    fetchHistoryPage(page)
      .then((result) => {
        if (cancelled) return;
        setHistory((current) => {
          if (page === 0 || !current) return result;
          const seen = new Set(current.items.map((entry) => entry.id));
          return { ...result, items: [...current.items, ...result.items.filter((entry) => !seen.has(entry.id))] };
        });
      })
      .catch((cause) => {
        if (!cancelled) setError(cause instanceof Error ? cause.message : 'History is unavailable.');
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
          setLoadingMore(false);
        }
      });

    return () => { cancelled = true; };
  }, [fetchHistoryPage, page]);

  const replay = useCallback(async (uri: string, mode: 'queue' | 'next' | 'now') => {
    if (busyUri || actionBusy) return;
    setBusyUri(uri);
    try {
      await (mode === 'now' ? onPlayNow(uri) : mode === 'next' ? onPlayNext(uri) : onRequeue(uri));
    } finally {
      setBusyUri(null);
    }
  }, [actionBusy, busyUri, onPlayNext, onPlayNow, onRequeue]);

  const markLiked = useCallback((uri: string, liked: boolean) => setLikedUris((current) => {
    const next = new Set(current);
    if (liked) next.add(uri);
    else next.delete(uri);
    return next;
  }), []);

  const like = useCallback(async (uri: string) => {
    if (busyUri) return;
    setBusyUri(uri);
    try {
      const result = await libraryRequest<{ title: string }>('/liked/add', { uri });
      markLiked(uri, true);
      onLibraryChange();
      notify(`Liked ${result.title}`, 'success');
    } catch (cause) {
      notify(errorMessage(cause, 'Could not like this track.'), 'error');
    } finally {
      setBusyUri(null);
    }
  }, [busyUri, libraryRequest, markLiked, notify, onLibraryChange]);

  if (loading) {
    return <div className="activity-empty"><ActivitySpinner /> Loading history</div>;
  }

  if (error) {
    return <div className="activity-empty"><History size={20} /><span>{error}</span></div>;
  }

  if (!history?.items.length) {
    return <div className="activity-empty"><History size={20} /><span>No listening history yet</span></div>;
  }

  return (
    <div className="activity-history-list">
      {history.items.map((entry, index) => {
        const uri = entry.track.uri;
        const replayable = isReplayable(uri);
        const rowBusy = busyUri === uri;
        const busy = rowBusy || Boolean(actionBusy);
        const liked = likedUris.has(uri);
        return (
          <div
            className="activity-queue-row activity-history-row activity-card"
            key={entry.id}
            style={{ '--stagger-index': Math.min(index, 12) } as CSSProperties}
            {...(replayable ? menu.menuProps(() => ({
              title: entry.track.title,
              groups: [
                [
                  canDj && { label: 'Play now', icon: Play, onSelect: () => replay(uri, 'now') },
                  canDj && { label: 'Play next', icon: ListStart, onSelect: () => replay(uri, 'next') },
                  (canDj || canQueue) && { label: 'Add to queue', icon: SquarePlus, onSelect: () => replay(uri, 'queue') },
                ],
                menu.trackItems(entry.track, { onLiked: (now) => markLiked(uri, now) }),
              ],
            })) : {})}
          >
            <ActivityArtwork row src={entry.track.artwork} />
            <div className="activity-queue-copy">
              <strong>
                {entry.track.title}
                {entry.autoplay && <span className="activity-history-badge">AUTO</span>}
              </strong>
              <span>
                {entry.track.author}
                {entry.requester ? ` - ${entry.requester.displayName}` : ''}
                {' - '}
                {relativeTime(entry.playedAt)}
              </span>
            </div>
            <time>{formatDuration(entry.track.duration)}</time>
            <div className="activity-history-actions">
              {replayable && (<>
                <button
                  type="button"
                  className={liked ? 'is-liked' : undefined}
                  disabled={rowBusy || liked}
                  onClick={() => like(uri)}
                  aria-label={liked ? `${entry.track.title} is liked` : `Like ${entry.track.title}`}
                  aria-pressed={liked}
                  title={liked ? 'Liked' : 'Like'}
                >
                  <Heart size={15} fill={liked ? 'currentColor' : 'none'} />
                </button>
                <button
                  type="button"
                  disabled={rowBusy}
                  onClick={(event) => menu.openFrom(event, () => ({ title: entry.track.title, groups: [], playlistsFor: uri }))}
                  aria-label={`Add ${entry.track.title} to a playlist`}
                  aria-haspopup="menu"
                  title="Add to playlist"
                >
                  <ListPlus size={15} />
                </button>
                {(canDj || canQueue) && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => replay(uri, 'queue')}
                    aria-label={`Add ${entry.track.title} to queue`}
                    title="Add to queue"
                  >
                    <SquarePlus size={15} />
                  </button>
                )}
                {canDj && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => replay(uri, 'now')}
                    aria-label={`Play ${entry.track.title} now`}
                    title="Play now"
                  >
                    <Play size={15} />
                  </button>
                )}
              </>)}
            </div>
          </div>
        );
      })}
      {history.items.length < history.total && (
        <button
          type="button"
          className="activity-queue-load-more"
          disabled={loadingMore}
          onClick={() => setPage((current) => current + 1)}
        >
          {loadingMore ? <ActivitySpinner /> : <Plus size={15} />}
          {loadingMore ? 'Loading history' : `Load more (${history.items.length}/${history.total})`}
        </button>
      )}
    </div>
  );
}

function formatDuration(duration: number) {
  const totalSeconds = Math.max(0, Math.floor(duration / 1000));
  return `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, '0')}`;
}
