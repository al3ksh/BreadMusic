import { ChevronDown, Dices, Disc3, GripVertical, Infinity as Endless, ListStart, Play, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { CSSProperties, Dispatch, SetStateAction } from 'react';
import type { AutoplayNextTrack, QueueTrack } from '@/lib/api';
import { formatAutoplaySource } from '@/components/dashboard/DashboardAutoplay';
import { ActivityArtwork, ActivitySpinner } from '@/components/activity/ActivityArtwork';
import { useActivityMenu } from '@/components/activity/ActivityMenu';

type ActivityQueue = {
  tracks: QueueTrack[];
  total: number;
};
type QueueRestoreState = { id: number; revision: string; throughPage: number };

type ActivityQueuePanelProps = {
  queue: ActivityQueue | null;
  canDj: boolean;
  queueRestore: QueueRestoreState | null;
  dragIndex: number | null;
  dropIndex: number | null;
  queueLoadingMore: boolean;
  setDragIndex: Dispatch<SetStateAction<number | null>>;
  setDropIndex: Dispatch<SetStateAction<number | null>>;
  stopQueueAutoScroll: () => void;
  handleQueueDrop: (index: number) => void | Promise<unknown>;
  handleQueueRemove: (index: number) => void | Promise<unknown>;
  onPlayNow: (index: number, uri: string) => void | Promise<unknown>;
  onPlayNext: (index: number) => void | Promise<unknown>;
  loadMoreQueue: () => void | Promise<unknown>;
  autoplayNext?: AutoplayNextTrack | null;
  rerollBusy?: boolean;
  onReroll?: () => void | Promise<unknown>;
};

export function ActivityQueuePanel({
  queue,
  canDj,
  queueRestore,
  dragIndex,
  dropIndex,
  queueLoadingMore,
  setDragIndex,
  setDropIndex,
  stopQueueAutoScroll,
  handleQueueDrop,
  handleQueueRemove,
  onPlayNow,
  onPlayNext,
  loadMoreQueue,
  autoplayNext = null,
  rerollBusy = false,
  onReroll,
}: ActivityQueuePanelProps) {
  const showAutoplayNext = Boolean(autoplayNext && queue && queue.total === 0);
  const [leaving, setLeaving] = useState<string | null>(null);
  const menu = useActivityMenu();
  const keys = cardKeys(queue?.tracks ?? []);

  // The row collapses first and the request goes out once it has folded away. If removal
  // fails the row simply reappears with the next render.
  const removeWithCollapse = async (index: number, key: string) => {
    if (leaving) return;
    setLeaving(key);
    if (!prefersReducedMotion()) await new Promise((resolve) => window.setTimeout(resolve, 220));
    try {
      await handleQueueRemove(index);
    } finally {
      setLeaving(null);
    }
  };

  return (
    <div className="activity-queue-list">
      {!queue?.tracks.length ? (showAutoplayNext ? null : (
        <div className="activity-empty"><Disc3 size={20} /><span>Queue is empty</span></div>
      )) : queue.tracks.map((track, index) => (
        <div
          className={`activity-queue-row activity-card ${dropIndex === index ? 'drop-target' : ''}${leaving === keys[index] ? ' is-leaving' : ''}`}
          key={keys[index]}
          style={{ '--stagger-index': Math.min(index, 12) } as CSSProperties}
          draggable={canDj && !queueRestore}
          onDragStart={() => { stopQueueAutoScroll(); setDragIndex(index); setDropIndex(index); }}
          onDragOver={(event) => { if (canDj && !queueRestore) { event.preventDefault(); setDropIndex(index); } }}
          onDrop={() => handleQueueDrop(index)}
          onDragEnd={() => { stopQueueAutoScroll(); setDragIndex(null); setDropIndex(null); }}
          {...menu.menuProps(() => ({
            title: track.title,
            groups: [
              [
                canDj && { label: 'Play now', icon: Play, onSelect: () => onPlayNow(index, track.uri) },
                canDj && index > 0 && { label: 'Play next', icon: ListStart, onSelect: () => onPlayNext(index) },
              ],
              track.isStream ? [] : menu.trackItems(track),
              [canDj && { label: 'Remove from queue', icon: Trash2, danger: true, onSelect: () => removeWithCollapse(index, keys[index]) }],
            ],
          }))}
        >
          <GripVertical size={15} className="activity-drag-icon" />
          <div className="activity-queue-index">{index + 1}</div>
          <ActivityArtwork row src={track.artwork} />
          <div className="activity-queue-copy"><strong>{track.title}</strong><span>{track.author} - {track.requester || 'Unknown requester'}</span></div>
          <time>{track.isStream ? 'Live' : formatDuration(track.duration)}</time>
          <button type="button" className="activity-queue-remove" disabled={!canDj || Boolean(leaving)} onClick={(event) => { event.stopPropagation(); void removeWithCollapse(index, keys[index]); }} aria-label={`Remove ${track.title}`} title="Remove from queue"><Trash2 size={14} /></button>
        </div>
      ))}
      {showAutoplayNext && autoplayNext && (
        <div
          className="activity-queue-row activity-card activity-autoplay-next"
          key={autoplayNext.uri}
          {...menu.menuProps(() => ({
            title: autoplayNext.title,
            groups: [
              [onReroll && { label: 'Pick a different track', icon: Dices, disabled: rerollBusy, onSelect: onReroll }],
              menu.trackItems(autoplayNext),
            ],
          }))}
        >
          <Endless size={15} className="activity-drag-icon" />
          <div className="activity-queue-index">·</div>
          <ActivityArtwork row src={autoplayNext.artwork ?? null} />
          <div className="activity-queue-copy">
            <strong>{autoplayNext.title}</strong>
            <span><em>Up next · Autoplay{autoplayNext.source ? ` · ${formatAutoplaySource(autoplayNext.source)}` : ''}</em> - {autoplayNext.author}</span>
          </div>
          <time>{formatDuration(autoplayNext.duration)}</time>
          {onReroll && (
            <button type="button" className="activity-queue-remove" disabled={rerollBusy} onClick={() => onReroll()} aria-label="Pick a different next track" title="Pick a different next track">
              {rerollBusy ? <ActivitySpinner /> : <Dices size={14} />}
            </button>
          )}
        </div>
      )}
      {queue && queue.tracks.length < queue.total && (
        <button type="button" className="activity-queue-load-more" disabled={queueLoadingMore || Boolean(queueRestore)} onClick={loadMoreQueue}>
          {queueLoadingMore || queueRestore ? <ActivitySpinner /> : <ChevronDown size={15} />}
          {queueRestore ? 'Syncing loaded tracks' : queueLoadingMore ? 'Loading queue' : `Load more (${queue.tracks.length}/${queue.total})`}
        </button>
      )}
    </div>
  );
}

/** Everything that waits goes, the song that plays stays. It cannot be taken back, so it asks once more. */
export function ActivityQueueClear({ total, disabled, onClear }: { total: number; disabled: boolean; onClear: () => void | Promise<unknown> }) {
  const [asked, setAsked] = useState(false);

  useEffect(() => {
    if (!asked) return undefined;
    const timer = window.setTimeout(() => setAsked(false), 4000);
    return () => window.clearTimeout(timer);
  }, [asked]);

  return (
    <button
      type="button"
      className={`activity-queue-clear${asked ? ' is-sure' : ''}`}
      disabled={disabled}
      onClick={() => {
        setAsked(!asked);
        if (asked) void onClear();
      }}
      onBlur={() => setAsked(false)}
      title={asked ? undefined : 'Clear the queue'}
    >
      <Trash2 size={14} aria-hidden="true" />
      {asked ? `Remove all ${total}?` : 'Clear'}
    </button>
  );
}

// Keys survive removals above a row: the nth copy of a uri keeps the same key wherever it moves.
export function cardKeys(tracks: { uri: string }[]) {
  const seen = new Map<string, number>();
  return tracks.map(({ uri }) => {
    const occurrence = seen.get(uri) ?? 0;
    seen.set(uri, occurrence + 1);
    return `${uri}#${occurrence}`;
  });
}

export function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

function formatDuration(duration: number) {
  const totalSeconds = Math.max(0, Math.floor(duration / 1000));
  return `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, '0')}`;
}
