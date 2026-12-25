import { ArrowDown, ArrowUp, ArrowUpToLine, Check, ChevronLeft, Copy, GripVertical, Heart, ListEnd, ListMusic, ListStart, MoreHorizontal, Pencil, Play, Plus, Search, Share2, Shuffle, SquarePlus, Trash2, Undo2, X } from 'lucide-react';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { ActivityArtwork, ActivitySpinner } from '@/components/activity/ActivityArtwork';
import type { LibraryEntry, LibraryPlaylist, LibrarySearch, LibraryTrackMode } from '@/components/activity/ActivityLibraryPanel';
import { useActivityMenu } from '@/components/activity/ActivityMenu';
import type { ActivityMenuContent } from '@/components/activity/ActivityMenu';
import { ActivityPlaylistAdd } from '@/components/activity/ActivityPlaylistAdd';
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
  search: LibrarySearch;
  onAdd: (uri: string) => Promise<void>;
  onAddCurrent: () => void;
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
  playlist, isLiked, nameLimit, canQueue, canDj, hasTrack, busy, removed, search,
  onAdd, onAddCurrent, onBack, onPlay, onPlayTrack, onRemove, onUndo, onMove, onRename, onShare, onCopyCode, onDelete,
}: ActivityPlaylistDetailProps) {
  const menu = useActivityMenu();
  const [draft, setDraft] = useState<string | null>(null);
  const [filter, setFilter] = useState('');
  // Null until it is used: an empty playlist starts with the search open, and it stays open after the first song.
  const [adding, setAdding] = useState<boolean | null>(null);
  const [dragKey, setDragKey] = useState<string | null>(null);
  const [overKey, setOverKey] = useState<string | null>(null);

  const name = playlist?.name ?? '';
  const tracks = playlist?.tracks ?? [];
  const artworks = [...new Set(tracks.flatMap((entry) => entry.artwork || []))].slice(0, 4);
  const words = filter.toLowerCase().split(/\s+/).filter(Boolean);
  const rows = tracks
    .map((entry, index) => ({ entry, index }))
    .filter(({ entry }) => words.every((word) => `${entry.title} ${entry.author}`.toLowerCase().includes(word)));
  const savedLinks = new Set(tracks.flatMap((entry) => entry.uri || []));
  const canAdd = !isLiked && (canQueue || canDj);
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

  const headMenu = (): ActivityMenuContent => ({
    title: name,
    groups: [
      [
        { label: 'Rename', icon: Pencil, onSelect: () => setDraft(name) },
        playlist?.shareCode
          ? { label: 'Stop sharing', icon: Share2, onSelect: () => onShare(false) }
          : { label: 'Share', icon: Share2, onSelect: () => onShare(true) },
      ],
      [{ label: 'Delete playlist', icon: Trash2, danger: true, confirm: 'Click again to delete', onSelect: onDelete }],
    ],
  });

  const searchOpen = canAdd && (adding ?? (Boolean(playlist) && tracks.length === 0));

  return (
    <div className="activity-playlist-view">
      <button type="button" className="activity-playlist-back" onClick={onBack} aria-label="Back to library">
        <ChevronLeft size={15} /> Library
      </button>

      <header className="activity-playlist-head">
        {isLiked && !artworks.length
          ? <span className="activity-library-heart"><Heart size={30} /></span>
          : <ActivityPlaylistCover artworks={artworks} />}
        <div className="activity-playlist-name">
          {draft === null ? <h2 title={name}>{name}</h2> : (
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
          {playlist && (
            <p>
              <span>{tracks.length ? `${tracks.length} track${tracks.length === 1 ? '' : 's'}` : 'No songs yet'}</span>
              {tracks.length > 0 && <span>{formatLength(tracks.reduce((total, entry) => total + (entry.duration || 0), 0))}</span>}
            </p>
          )}
        </div>
      </header>

      <div className="activity-playlist-actions">
        <button type="button" className="is-main" disabled={!canQueue || !tracks.length || busy} onClick={() => onPlay(false)} aria-label={`Play ${name}`}>
          <Play size={15} fill="currentColor" /> Play
        </button>
        <button type="button" className="is-icon" disabled={!canQueue || !tracks.length || busy} onClick={() => onPlay(true)} aria-label={`Shuffle ${name}`} title="Shuffle">
          <Shuffle size={17} />
        </button>
        {canAdd && (
          <button type="button" disabled={!playlist} aria-expanded={searchOpen} onClick={() => setAdding(!searchOpen)}>
            <Plus size={16} /> Add songs
          </button>
        )}
        {!isLiked && (
          <button type="button" className="is-icon is-last" disabled={!playlist || busy} onClick={(event) => menu.openFrom(event, headMenu)} aria-label={`More options for ${name}`} aria-haspopup="menu" title="More">
            <MoreHorizontal size={18} />
          </button>
        )}
      </div>

      {searchOpen && (
        <ActivityPlaylistAdd
          search={search}
          saved={savedLinks}
          hasTrack={hasTrack}
          busy={busy}
          onAdd={(uri) => { setAdding(true); return onAdd(uri); }}
          onAddCurrent={() => { setAdding(true); onAddCurrent(); }}
          onClose={() => setAdding(false)}
        />
      )}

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
        </div>
      )}

      {tracks.length >= FILTER_FROM && !searchOpen && (
        <div className="activity-playlist-filter">
          <Search size={14} aria-hidden="true" />
          <input value={filter} onChange={(event) => setFilter(event.target.value)} placeholder={`Find in ${name}`} aria-label={`Find in ${name}`} />
          {filter && <button type="button" onClick={() => setFilter('')} aria-label="Clear" title="Clear"><X size={14} /></button>}
        </div>
      )}

      {!playlist ? (
        <div className="activity-empty"><ActivitySpinner /> Loading playlist</div>
      ) : tracks.length === 0 ? (
        !searchOpen && (
          <div className="activity-empty">
            {isLiked ? <Heart size={20} /> : <ListMusic size={20} />}
            <span>{isLiked
              ? 'Like a track with the heart on the player to keep it here'
              : canAdd ? 'Press Add songs to find the first one' : 'Right click any track, or hold it on a phone, to add it here'}</span>
          </div>
        )
      ) : rows.length === 0 ? (
        <div className="activity-empty"><Search size={20} /><span>Nothing here matches</span></div>
      ) : (
        <div className="activity-playlist-rows" role="list" aria-label={`Tracks in ${name}`}>
          {rows.map(({ entry, index }) => {
            const line = dragKey && dragKey !== entry.key && overKey === entry.key
              ? (tracks.findIndex((track) => track.key === dragKey) < index ? ' drop-below' : ' drop-above')
              : '';
            return (
              <div
                role="listitem"
                className={`activity-playlist-row${line}${dragKey === entry.key ? ' is-dragged' : ''}`}
                key={entry.key}
                draggable={canSort && !busy}
                onDragStart={(event) => { event.dataTransfer.effectAllowed = 'move'; setDragKey(entry.key); }}
                onDragOver={(event) => { if (dragKey) { event.preventDefault(); setOverKey(entry.key); } }}
                onDrop={(event) => { event.preventDefault(); drop(index); }}
                onDragEnd={endDrag}
                {...menu.menuProps(() => trackMenu(entry, index))}
              >
                {canSort && <GripVertical size={13} className="activity-playlist-grip" aria-hidden="true" />}
                <button
                  type="button"
                  className="activity-playlist-art"
                  disabled={busy || !(canDj || canQueue)}
                  onClick={() => onPlayTrack(entry, canDj ? 'now' : 'queue')}
                  aria-label={canDj ? `Play ${entry.title} now` : `Add ${entry.title} to queue`}
                  title={canDj ? 'Play now' : 'Add to queue'}
                >
                  <ActivityArtwork row src={entry.artwork} />
                  <span aria-hidden="true">{canDj ? <Play size={16} fill="currentColor" /> : <SquarePlus size={16} />}</span>
                </button>
                <div className="activity-queue-copy">
                  <strong>{entry.title}</strong>
                  <span>{entry.author}</span>
                </div>
                <time>{formatDuration(entry.duration)}</time>
                <button type="button" className="activity-playlist-icon" onClick={(event) => menu.openFrom(event, () => trackMenu(entry, index))} aria-label={`More options for ${entry.title}`} aria-haspopup="menu" title="More">
                  <MoreHorizontal size={17} />
                </button>
              </div>
            );
          })}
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
