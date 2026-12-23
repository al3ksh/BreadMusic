import { ArrowDown, ArrowLeft, ArrowUp, ArrowUpToLine, Check, Copy, GripVertical, Heart, ListEnd, ListMusic, ListStart, MoreHorizontal, Pencil, Play, Search, Share2, Shuffle, SquarePlus, Trash2, Undo2, X } from 'lucide-react';
import { useState } from 'react';
import type { CSSProperties, FormEvent } from 'react';
import { ActivityArtwork, ActivitySpinner } from '@/components/activity/ActivityArtwork';
import type { LibraryEntry, LibraryPlaylist, LibraryTrackMode } from '@/components/activity/ActivityLibraryPanel';
import { useActivityMenu } from '@/components/activity/ActivityMenu';
import type { ActivityMenuContent } from '@/components/activity/ActivityMenu';
import { ActivityPlaylistCover } from '@/components/activity/ActivityPlaylistCover';

type ActivityPlaylistDetailProps = {
  /** Null while it loads. The Liked list has no `id` to rename, share, reorder or delete. */
  playlist: LibraryPlaylist | null;
  isLiked: boolean;
  nameLimit: number;
  canQueue: boolean;
  canDj: boolean;
  hasTrack: boolean;
  busy: boolean;
  /** Title of the track that was just removed and can still come back. */
  removed: string | null;
  onBack: () => void;
  onPlay: (shuffle: boolean, fromKey?: string) => void;
  onPlayTrack: (entry: LibraryEntry, mode: LibraryTrackMode) => void;
  onRemove: (entry: LibraryEntry, index: number) => void;
  onUndo: () => void;
  onMove: (entry: LibraryEntry, to: number) => void;
  onRename: (name: string) => Promise<boolean>;
  onShare: (enabled: boolean) => void;
  onCopyCode: (code: string) => void;
  onDelete: () => void;
};

const FILTER_FROM = 9;

function formatDuration(duration: number) {
  const totalSeconds = Math.max(0, Math.floor(duration / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}` : `${minutes}:${seconds}`;
}

function formatLength(duration: number) {
  const minutes = Math.round(duration / 60_000);
  if (minutes < 60) return `${Math.max(1, minutes)} min`;
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

export function ActivityPlaylistDetail({
  playlist, isLiked, nameLimit, canQueue, canDj, hasTrack, busy, removed,
  onBack, onPlay, onPlayTrack, onRemove, onUndo, onMove, onRename, onShare, onCopyCode, onDelete,
}: ActivityPlaylistDetailProps) {
  const menu = useActivityMenu();
  const [draft, setDraft] = useState<string | null>(null);
  const [filter, setFilter] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [dragKey, setDragKey] = useState<string | null>(null);
  const [overKey, setOverKey] = useState<string | null>(null);

  const name = playlist?.name ?? '';
  const tracks = playlist?.tracks ?? [];
  const artworks = [...new Set(tracks.flatMap((entry) => entry.artwork || []))].slice(0, 4);
  const words = filter.toLowerCase().split(/\s+/).filter(Boolean);
  const rows = tracks
    .map((entry, index) => ({ entry, index }))
    .filter(({ entry }) => words.every((word) => `${entry.title} ${entry.author}`.toLowerCase().includes(word)));
  const canSort = !isLiked && !words.length && tracks.length > 1;

  const saveName = async (event: FormEvent) => {
    event.preventDefault();
    const next = (draft ?? '').trim();
    if (!next || next === name || await onRename(next)) setDraft(null);
  };

  const endDrag = () => { setDragKey(null); setOverKey(null); };
  const drop = (to: number) => {
    const moved = tracks.find((entry) => entry.key === dragKey);
    endDrag();
    if (moved && tracks[to] !== moved) onMove(moved, to);
  };

  const trackMenu = (entry: LibraryEntry, index: number): ActivityMenuContent => ({
    title: entry.title,
    groups: [
      [
        canDj && { label: 'Play now', icon: Play, onSelect: () => onPlayTrack(entry, 'now') },
        canDj && hasTrack && { label: 'Play next', icon: ListStart, onSelect: () => onPlayTrack(entry, 'next') },
        (canQueue || canDj) && { label: 'Add to queue', icon: SquarePlus, onSelect: () => onPlayTrack(entry, 'queue') },
        canQueue && index < tracks.length - 1 && { label: 'Queue from here', icon: ListEnd, onSelect: () => onPlay(false, entry.key) },
      ],
      canSort ? [
        index > 1 && { label: 'Move to top', icon: ArrowUpToLine, onSelect: () => onMove(entry, 0) },
        index > 0 && { label: 'Move up', icon: ArrowUp, onSelect: () => onMove(entry, index - 1) },
        index < tracks.length - 1 && { label: 'Move down', icon: ArrowDown, onSelect: () => onMove(entry, index + 1) },
      ] : [],
      menu.trackItems(entry, { like: !isLiked }),
      [{ label: isLiked ? 'Remove from Liked' : 'Remove from playlist', icon: Trash2, danger: true, onSelect: () => onRemove(entry, index) }],
    ],
  });

  return (
    <div className="activity-library-panel">
      <div className="activity-playlist-head">
        <button type="button" className="activity-library-back" onClick={onBack} aria-label="Back to library">
          <ArrowLeft size={16} />
        </button>
        {isLiked && !artworks.length
          ? <span className="activity-library-heart"><Heart size={22} /></span>
          : <ActivityPlaylistCover artworks={artworks} />}
        <div className="activity-playlist-name">
          {draft === null ? <strong title={name}>{name}</strong> : (
            <form onSubmit={saveName}>
              <input
                autoFocus
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onFocus={(event) => event.target.select()}
                onKeyDown={(event) => {
                  if (event.key !== 'Escape') return;
                  event.stopPropagation();
                  setDraft(null);
                }}
                aria-label="Playlist name"
                maxLength={nameLimit}
              />
              <button type="submit" disabled={!draft.trim() || busy} aria-label="Save name" title="Save"><Check size={15} /></button>
            </form>
          )}
          <span>{`${tracks.length} track${tracks.length === 1 ? '' : 's'}`}</span>
          {tracks.length > 0 && <span>{formatLength(tracks.reduce((total, entry) => total + (entry.duration || 0), 0))}</span>}
        </div>
        <div className="activity-history-actions activity-playlist-actions">
          <button type="button" className="is-text is-main" disabled={!canQueue || !tracks.length || busy} onClick={() => onPlay(false)} aria-label={`Play ${name}`}>
            <Play size={14} /> Play
          </button>
          <button type="button" className="is-text" disabled={!canQueue || !tracks.length || busy} onClick={() => onPlay(true)} aria-label={`Shuffle ${name}`}>
            <Shuffle size={14} /> Shuffle
          </button>
          {!isLiked && (
            <>
              <button type="button" disabled={!playlist || busy} onClick={() => setDraft(draft === null ? name : null)} aria-label={`Rename ${name}`} title="Rename">
                <Pencil size={14} />
              </button>
              <button
                type="button"
                className={playlist?.shareCode ? 'is-active' : ''}
                disabled={!playlist || busy}
                onClick={() => (playlist?.shareCode ? onCopyCode(playlist.shareCode) : onShare(true))}
                aria-label={playlist?.shareCode ? `Copy share code for ${name}` : `Share ${name}`}
                title={playlist?.shareCode ? 'Copy share code' : 'Share'}
              >
                <Share2 size={15} />
              </button>
              <button
                type="button"
                className={confirmDelete ? 'is-danger' : ''}
                disabled={!playlist || busy}
                onClick={() => (confirmDelete ? onDelete() : setConfirmDelete(true))}
                onBlur={() => setConfirmDelete(false)}
                aria-label={confirmDelete ? `Confirm deleting ${name}` : `Delete ${name}`}
                title={confirmDelete ? 'Click again to delete' : 'Delete playlist'}
              >
                <Trash2 size={15} />
              </button>
            </>
          )}
        </div>
      </div>

      {playlist?.shareCode && (
        <div className="activity-library-share" role="group" aria-label="Share code">
          <div>
            <span>Share code</span>
            <code>{playlist.shareCode}</code>
            <small>Others paste it into Import or use /playlist import. They get their own copy.</small>
          </div>
          <button type="button" onClick={() => onCopyCode(playlist.shareCode as string)} aria-label="Copy share code" title="Copy">
            <Copy size={15} />
          </button>
          <button type="button" disabled={busy} onClick={() => onShare(false)}>Stop sharing</button>
        </div>
      )}

      {tracks.length >= FILTER_FROM && (
        <div className="activity-playlist-filter">
          <Search size={14} aria-hidden="true" />
          <input value={filter} onChange={(event) => setFilter(event.target.value)} placeholder={`Find in ${name}`} aria-label={`Find in ${name}`} />
          {filter && <button type="button" onClick={() => setFilter('')} aria-label="Clear" title="Clear"><X size={14} /></button>}
        </div>
      )}

      {!playlist ? (
        <div className="activity-empty"><ActivitySpinner /> Loading playlist</div>
      ) : tracks.length === 0 ? (
        <div className="activity-empty">
          {isLiked ? <Heart size={20} /> : <ListMusic size={20} />}
          <span>{isLiked ? 'Like a track with the heart on the player to keep it here' : 'This playlist is empty. Right click any track, or hold it on a phone, to add it.'}</span>
        </div>
      ) : rows.length === 0 ? (
        <div className="activity-empty"><Search size={20} /><span>Nothing here matches</span></div>
      ) : (
        <div className="activity-history-list">
          {rows.map(({ entry, index }, row) => (
            <div
              className={`activity-queue-row activity-history-row activity-card${canSort ? ' is-sortable' : ''}${dragKey && dragKey !== entry.key && overKey === entry.key ? ' drop-target' : ''}`}
              key={entry.key}
              style={{ '--stagger-index': Math.min(row, 12) } as CSSProperties}
              draggable={canSort && !busy}
              onDragStart={(event) => { event.dataTransfer.effectAllowed = 'move'; setDragKey(entry.key); }}
              onDragOver={(event) => { if (dragKey) { event.preventDefault(); setOverKey(entry.key); } }}
              onDrop={(event) => { event.preventDefault(); drop(index); }}
              onDragEnd={endDrag}
              {...menu.menuProps(() => trackMenu(entry, index))}
            >
              {canSort && <GripVertical size={15} className="activity-drag-icon" aria-hidden="true" />}
              <ActivityArtwork src={entry.artwork} />
              <div className="activity-queue-copy">
                <strong>{entry.title}</strong>
                <span>{entry.author}</span>
              </div>
              <time>{formatDuration(entry.duration)}</time>
              <div className="activity-history-actions">
                {canQueue && !canDj && (
                  <button type="button" disabled={busy} onClick={() => onPlayTrack(entry, 'queue')} aria-label={`Add ${entry.title} to queue`} title="Add to queue">
                    <SquarePlus size={15} />
                  </button>
                )}
                {canDj && (
                  <button type="button" disabled={busy} onClick={() => onPlayTrack(entry, 'now')} aria-label={`Play ${entry.title} now`} title="Play now">
                    <Play size={15} />
                  </button>
                )}
                <button type="button" disabled={busy} onClick={() => onRemove(entry, index)} aria-label={`Remove ${entry.title}`} title="Remove">
                  <X size={15} />
                </button>
                <button type="button" onClick={(event) => menu.openFrom(event, () => trackMenu(entry, index))} aria-label={`More options for ${entry.title}`} aria-haspopup="menu" title="More">
                  <MoreHorizontal size={15} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {removed && (
        <div className="activity-undo" role="status">
          <span>Removed {removed}</span>
          <button type="button" disabled={busy} onClick={onUndo}><Undo2 size={14} /> Undo</button>
        </div>
      )}
    </div>
  );
}
