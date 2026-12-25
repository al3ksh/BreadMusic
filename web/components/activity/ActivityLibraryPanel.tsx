import { Copy, Download, FolderOpen, Heart, ListMusic, ListPlus, MoreHorizontal, Play, Plus, Share2, Shuffle, ThumbsDown, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { CSSProperties, FormEvent } from 'react';
import { ActivityArtwork, ActivitySpinner } from '@/components/activity/ActivityArtwork';
import { ActivityDislikedView } from '@/components/activity/ActivityDislikedView';
import type { BlockedArtist, DislikedTrack, DislikeSummary } from '@/components/activity/ActivityDislikedView';
import { useActivityMenu } from '@/components/activity/ActivityMenu';
import type { ActivityMenuContent } from '@/components/activity/ActivityMenu';
import { ActivityPlaylistCover } from '@/components/activity/ActivityPlaylistCover';
import { ActivityPlaylistDetail } from '@/components/activity/ActivityPlaylistDetail';
import { copyText } from '@/components/activity/clipboard';

export type LibraryEntry = {
  key: string;
  title: string;
  author: string;
  uri?: string | null;
  duration: number;
  artwork?: string | null;
  source?: string | null;
  addedAt?: number;
};

export type LibraryPlaylistSummary = {
  id: string;
  name: string;
  trackCount: number;
  duration: number;
  artwork?: string | null;
  artworks?: string[];
  updatedAt?: number;
  shareCode?: string | null;
};

export type RadioStation = {
  id: string;
  source: string;
  name: string;
  homepage: string;
  country: string;
  place: string;
  tags: string[];
  favicon: string;
  codec: string;
  bitrate: number;
  addedAt?: number;
};

export type LibrarySnapshot = {
  liked: LibraryEntry[];
  playlists: LibraryPlaylistSummary[];
  stations?: RadioStation[];
  limits?: { liked: number; playlists: number; tracks: number; name: number; stations?: number };
};

export type LibraryPlaylist = { id: string; name: string; tracks: LibraryEntry[]; shareCode?: string | null };

export type LibraryRequest = <T>(path: string, body?: Record<string, unknown>) => Promise<T>;

export type LibrarySearchTrack = { title: string; author: string; uri?: string | null; duration: number; artwork?: string | null; isStream?: boolean };

export type LibrarySearch = (query: string, signal: AbortSignal) => Promise<{ tracks?: LibrarySearchTrack[]; playlist?: unknown }>;

export type LibraryTrackMode = 'queue' | 'next' | 'now';

type ActivityLibraryPanelProps = {
  canQueue: boolean;
  canDj: boolean;
  hasTrack: boolean;
  refreshKey: number;
  request: LibraryRequest;
  search: LibrarySearch;
  onPlay: (playlistId: string, shuffle: boolean, fromKey?: string) => Promise<boolean>;
  onPlayTrack: (playlistId: string, entry: LibraryEntry, mode: LibraryTrackMode) => Promise<boolean>;
  notify: (message: string, tone: 'success' | 'error' | 'info') => void;
};

const LIKED_ID = 'liked';
const DISLIKED_ID = 'disliked';
const UNDO_MS = 8000;

const FORMS = {
  empty: { placeholder: 'Name your playlist', label: 'New playlist name', submit: 'Create' },
  queue: { placeholder: 'Name for this queue', label: 'New playlist name', submit: 'Save' },
  import: { placeholder: 'Playlist link or share code', label: 'Playlist link or share code to import', submit: 'Import' },
};

function formatDuration(duration: number) {
  const totalSeconds = Math.max(0, Math.floor(duration / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}` : `${minutes}:${seconds}`;
}

function plural(count: number, word: string) {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}

// Mirrors parseShareCode in src/music/library.js.
function isShareCode(value: string) {
  return /^[A-HJ-KM-NP-Z2-9]{8}$/.test(value.toUpperCase().replace(/[\s-]/g, ''));
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error && error.message ? error.message : fallback;
}

// Per-user Liked list and playlists. Everything is the signed-in listener's own,
// so it works on any server where they can queue music.
export function ActivityLibraryPanel({ canQueue, canDj, hasTrack, refreshKey, request, search, onPlay, onPlayTrack, notify }: ActivityLibraryPanelProps) {
  const [snapshot, setSnapshot] = useState<LibrarySnapshot | null>(null);
  const [dislikes, setDislikes] = useState<DislikeSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [detail, setDetail] = useState<LibraryPlaylist | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [form, setForm] = useState<keyof typeof FORMS | null>(null);
  const [draft, setDraft] = useState('');
  const [removed, setRemoved] = useState<{ listId: string; title: string } | null>(null);
  const undoTimer = useRef(0);
  const menu = useActivityMenu();

  const load = useCallback(async () => {
    try {
      const [library, disliked] = await Promise.all([
        request<LibrarySnapshot>(''),
        request<DislikeSummary>('/dislikes').catch(() => null),
      ]);
      setSnapshot(library);
      setDislikes(disliked);
      setError(null);
    } catch (cause) {
      setError(errorMessage(cause, 'Your library is unavailable.'));
    }
  }, [request]);

  useEffect(() => { void load(); }, [load, refreshKey]);

  useEffect(() => () => window.clearTimeout(undoTimer.current), []);

  // Also runs after a change made elsewhere, like adding a track to the open playlist from a menu.
  useEffect(() => {
    if (!openId || openId === LIKED_ID || openId === DISLIKED_ID) {
      setDetail(null);
      return;
    }
    let cancelled = false;
    request<LibraryPlaylist>(`/playlists/${encodeURIComponent(openId)}`)
      .then((playlist) => { if (!cancelled) setDetail(playlist); })
      .catch((cause) => {
        if (cancelled) return;
        notify(errorMessage(cause, 'Playlist not found.'), 'error');
        setOpenId(null);
      });
    return () => { cancelled = true; };
  }, [notify, openId, refreshKey, request]);

  const run = useCallback(async (key: string, task: () => Promise<void>) => {
    if (busy) return;
    setBusy(key);
    try {
      await task();
    } catch (cause) {
      notify(errorMessage(cause, 'Library action failed'), 'error');
    } finally {
      setBusy(null);
    }
  }, [busy, notify]);

  const play = (playlistId: string, shuffle: boolean, fromKey?: string) => run(`play:${playlistId}:${shuffle}`, async () => {
    await onPlay(playlistId, shuffle, fromKey);
  });

  const playTrack = (playlistId: string, entry: LibraryEntry, mode: LibraryTrackMode) => run(`track:${entry.key}:${mode}`, async () => {
    await onPlayTrack(playlistId, entry, mode);
  });

  const addCurrent = (playlist: LibraryPlaylistSummary) => run(`add:${playlist.id}`, async () => {
    const result = await request<{ added: number }>(`/playlists/${encodeURIComponent(playlist.id)}/add`, { from: 'current' });
    notify(result.added ? `Added to ${playlist.name}` : `Already in ${playlist.name}`, result.added ? 'success' : 'info');
    await load();
  });

  const openForm = (next: keyof typeof FORMS | null) => {
    setForm(next === form ? null : next);
    setDraft('');
  };

  const submitForm = (event: FormEvent) => {
    event.preventDefault();
    const value = draft.trim();
    if (!value || !form) return;
    void run('form', async () => {
      if (form === 'import') {
        const result = await request<{ playlist: LibraryPlaylistSummary; added: number }>('/import', { url: value });
        notify(`${isShareCode(value) ? 'Copied' : 'Imported'} ${plural(result.added, 'track')} as ${result.playlist.name}`, 'success');
      } else {
        const result = await request<{ playlist: LibraryPlaylistSummary; added: number }>('/playlists', { name: value, from: form });
        if (form === 'queue') {
          notify(`Saved ${plural(result.added, 'track')} to ${result.playlist.name}`, 'success');
        } else {
          // A new playlist opens at once, ready for its first song.
          setDetail({ id: result.playlist.id, name: result.playlist.name, tracks: [] });
          setOpenId(result.playlist.id);
        }
      }
      openForm(null);
      await load();
    });
  };

  const addTo = (playlistId: string, source: { from: 'current' } | { from: 'uri'; uri: string }) => run('add', async () => {
    const path = `/playlists/${encodeURIComponent(playlistId)}`;
    const result = await request<{ added: number }>(`${path}/add`, source);
    if (!result.added) notify('Already in this playlist', 'info');
    setDetail(await request<LibraryPlaylist>(path));
    await load();
  });

  const offerUndo = (listId: string, title: string) => {
    window.clearTimeout(undoTimer.current);
    setRemoved({ listId, title });
    undoTimer.current = window.setTimeout(() => setRemoved(null), UNDO_MS);
  };

  const removeTrack = (entry: LibraryEntry, index: number) => run(`remove:${entry.key}`, async () => {
    if (openId === LIKED_ID) {
      setSnapshot(await request<LibrarySnapshot>('/liked/remove', { key: entry.key }));
      offerUndo(LIKED_ID, entry.title);
      return;
    }
    if (!detail) return;
    const result = await request<{ playlist: LibraryPlaylist }>(`/playlists/${encodeURIComponent(detail.id)}/remove`, { index });
    setDetail(result.playlist);
    offerUndo(detail.id, entry.title);
    await load();
  });

  const undoRemove = () => run('undo', async () => {
    if (!removed) return;
    window.clearTimeout(undoTimer.current);
    setRemoved(null);
    if (removed.listId === LIKED_ID) {
      setSnapshot(await request<LibrarySnapshot>('/liked/restore', {}));
      return;
    }
    const result = await request<{ playlist: LibraryPlaylist }>(`/playlists/${encodeURIComponent(removed.listId)}/restore`, {});
    setDetail(result.playlist);
    await load();
  });

  // The row lands at once; the server's answer, or the old order, follows.
  const moveTrack = (entry: LibraryEntry, to: number) => run('move', async () => {
    if (!detail) return;
    const before = detail;
    const tracks = before.tracks.filter((track) => track.key !== entry.key);
    tracks.splice(to, 0, entry);
    setDetail({ ...before, tracks });
    try {
      const result = await request<{ playlist: LibraryPlaylist }>(`/playlists/${encodeURIComponent(before.id)}/move`, { key: entry.key, to });
      setDetail(result.playlist);
    } catch (cause) {
      setDetail(before);
      throw cause;
    }
    await load();
  });

  const renameOpen = async (name: string) => {
    let renamed = false;
    await run('rename', async () => {
      if (!detail) return;
      const result = await request<{ playlist: LibraryPlaylistSummary }>(`/playlists/${encodeURIComponent(detail.id)}/rename`, { name });
      setDetail({ ...detail, name: result.playlist.name });
      renamed = true;
      await load();
    });
    return renamed;
  };

  const setShared = (enabled: boolean) => run('share', async () => {
    if (!detail) return;
    const result = await request<{ code: string | null }>(`/playlists/${encodeURIComponent(detail.id)}/share`, { enabled });
    setDetail({ ...detail, shareCode: result.code });
    if (!enabled) notify(`${detail.name} is no longer shared`, 'info');
    await load();
  });

  const copyCode = async (code: string) => {
    const copied = await copyText(code);
    notify(copied ? 'Share code copied' : 'Select the code to copy it', copied ? 'success' : 'info');
  };

  // From the list there is nowhere to select the code, so a blocked clipboard opens the playlist.
  const shareFromList = (playlist: LibraryPlaylistSummary) => run('share', async () => {
    let code = playlist.shareCode ?? null;
    if (!code) {
      ({ code } = await request<{ code: string | null }>(`/playlists/${encodeURIComponent(playlist.id)}/share`, { enabled: true }));
      await load();
    }
    if (code && await copyText(code)) notify(`Share code ${code} copied`, 'success');
    else setOpenId(playlist.id);
  });

  const deletePlaylist = (playlist: { id: string; name: string }) => run('delete', async () => {
    await request(`/playlists/${encodeURIComponent(playlist.id)}/delete`, {});
    notify(`Deleted ${playlist.name}`, 'success');
    setOpenId(null);
    await load();
  });

  if (!snapshot) {
    return error
      ? <div className="activity-empty"><ListMusic size={20} /><span>{error}</span></div>
      : <div className="activity-empty"><ActivitySpinner /> Loading your library</div>;
  }

  if (openId === DISLIKED_ID) {
    if (!dislikes) return <div className="activity-empty"><ActivitySpinner /> Loading</div>;
    return (
      <ActivityDislikedView
        dislikes={dislikes}
        busy={busy}
        onBack={() => setOpenId(null)}
        onRemove={(track: DislikedTrack) => run(`undislike:${track.key}`, async () => {
          setDislikes(await request<DislikeSummary>('/dislikes/remove', { key: track.key }));
        })}
        onBlock={(artistKey: string, author: string) => run(`block:${artistKey}`, async () => {
          setDislikes(await request<DislikeSummary>('/dislikes/block', { artistKey, author }));
          notify(`Blocked ${author} for your autoplay`, 'success');
        })}
        onUnblock={(artist: BlockedArtist) => run(`unblock:${artist.artistKey}`, async () => {
          setDislikes(await request<DislikeSummary>('/dislikes/unblock', { artistKey: artist.artistKey }));
          notify(`Unblocked ${artist.author}`, 'success');
        })}
      />
    );
  }

  if (openId) {
    const isLiked = openId === LIKED_ID;
    return (
      <ActivityPlaylistDetail
        key={openId}
        playlist={isLiked ? { id: LIKED_ID, name: 'Liked', tracks: snapshot.liked } : detail}
        isLiked={isLiked}
        nameLimit={snapshot.limits?.name ?? 60}
        canQueue={canQueue}
        canDj={canDj}
        hasTrack={hasTrack}
        busy={Boolean(busy)}
        removed={removed?.listId === openId ? removed.title : null}
        search={search}
        onAdd={(uri) => addTo(openId, { from: 'uri', uri })}
        onAddCurrent={() => void addTo(openId, { from: 'current' })}
        onBack={() => setOpenId(null)}
        onPlay={(shuffle, fromKey) => void play(openId, shuffle, fromKey)}
        onPlayTrack={(entry, mode) => void playTrack(openId, entry, mode)}
        onRemove={removeTrack}
        onUndo={undoRemove}
        onMove={moveTrack}
        onRename={renameOpen}
        onShare={setShared}
        onCopyCode={copyCode}
        onDelete={() => { if (detail) void deletePlaylist(detail); }}
      />
    );
  }

  const listMenu = (id: string, name: string, trackCount: number, own?: LibraryPlaylistSummary): ActivityMenuContent => ({
    title: name,
    groups: [
      [
        { label: 'Open', icon: FolderOpen, onSelect: () => setOpenId(id) },
        canQueue && { label: 'Play', icon: Play, disabled: !trackCount, onSelect: () => play(id, false) },
        canQueue && { label: 'Shuffle', icon: Shuffle, disabled: !trackCount, onSelect: () => play(id, true) },
      ],
      own ? [
        hasTrack && { label: 'Add the current track', icon: ListPlus, onSelect: () => addCurrent(own) },
        { label: own.shareCode ? 'Copy share code' : 'Share', icon: own.shareCode ? Copy : Share2, onSelect: () => shareFromList(own) },
      ] : [],
      own ? [{ label: 'Delete playlist', icon: Trash2, danger: true, confirm: 'Click again to delete', onSelect: () => deletePlaylist(own) }] : [],
    ],
  });

  const likedArtwork = snapshot.liked[0]?.artwork ?? null;
  return (
    <div className="activity-library-panel">
      <div className="activity-library-new">
        <button type="button" aria-expanded={form === 'empty'} onClick={() => openForm('empty')}><Plus size={15} /> New playlist</button>
        {hasTrack && <button type="button" aria-expanded={form === 'queue'} onClick={() => openForm('queue')} aria-label="Save the queue as a playlist"><ListPlus size={15} /> Save queue</button>}
        <button type="button" aria-expanded={form === 'import'} onClick={() => openForm('import')} aria-label="Import a playlist"><Download size={15} /> Import</button>
      </div>

      {form && (
        <form className="activity-search-box activity-library-form" onSubmit={submitForm}>
          <input
            key={form}
            autoFocus
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== 'Escape') return;
              event.stopPropagation();
              openForm(null);
            }}
            placeholder={FORMS[form].placeholder}
            aria-label={FORMS[form].label}
            maxLength={form === 'import' ? 500 : snapshot.limits?.name ?? 60}
          />
          <button type="submit" disabled={!draft.trim() || Boolean(busy)}>
            {busy === 'form' ? <ActivitySpinner /> : FORMS[form].submit}
          </button>
        </form>
      )}

      <div className="activity-history-list">
        <div className="activity-library-row activity-library-liked activity-card" style={{ '--stagger-index': 0 } as CSSProperties} {...menu.menuProps(() => listMenu(LIKED_ID, 'Liked', snapshot.liked.length))}>
          <button type="button" className="activity-library-open" onClick={() => setOpenId(LIKED_ID)} aria-label="Open Liked">
            {likedArtwork ? <ActivityArtwork row src={likedArtwork} /> : <span className="activity-library-heart"><Heart size={18} /></span>}
            <span className="activity-queue-copy">
              <strong>Liked</strong>
              <span>{plural(snapshot.liked.length, 'track')}</span>
            </span>
          </button>
          <div className="activity-history-actions">
            <button type="button" disabled={!canQueue || snapshot.liked.length === 0 || Boolean(busy)} onClick={() => play(LIKED_ID, false)} aria-label="Play Liked" title="Play">
              <Play size={15} />
            </button>
            <button type="button" disabled={!canQueue || snapshot.liked.length === 0 || Boolean(busy)} onClick={() => play(LIKED_ID, true)} aria-label="Shuffle Liked" title="Shuffle">
              <Shuffle size={15} />
            </button>
          </div>
        </div>

        {dislikes && (
          <div className="activity-library-row activity-library-disliked activity-card" style={{ '--stagger-index': 1 } as CSSProperties}>
            <button type="button" className="activity-library-open" onClick={() => setOpenId(DISLIKED_ID)} aria-label="Open Disliked">
              <span className="activity-library-heart is-blocked"><ThumbsDown size={18} /></span>
              <span className="activity-queue-copy">
                <strong>Disliked</strong>
                <span>{plural(dislikes.tracks.length, 'track')} - {plural(dislikes.artists.length, 'blocked artist')}</span>
              </span>
            </button>
          </div>
        )}

        {snapshot.playlists.map((playlist, index) => (
          <div
            className="activity-library-row activity-card"
            key={playlist.id}
            style={{ '--stagger-index': Math.min(index + 2, 12) } as CSSProperties}
            {...menu.menuProps(() => listMenu(playlist.id, playlist.name, playlist.trackCount, playlist))}
          >
            <button type="button" className="activity-library-open" onClick={() => setOpenId(playlist.id)} aria-label={`Open ${playlist.name}`}>
              <ActivityPlaylistCover artworks={playlist.artworks} artwork={playlist.artwork} />
              <span className="activity-queue-copy">
                <strong>{playlist.name}</strong>
                <span>{plural(playlist.trackCount, 'track')} - {formatDuration(playlist.duration)}</span>
              </span>
            </button>
            <div className="activity-history-actions">
              <button type="button" disabled={!hasTrack || Boolean(busy)} onClick={() => addCurrent(playlist)} aria-label={`Add the current track to ${playlist.name}`} title="Add the current track">
                <ListPlus size={15} />
              </button>
              <button type="button" disabled={!canQueue || playlist.trackCount === 0 || Boolean(busy)} onClick={() => play(playlist.id, false)} aria-label={`Play ${playlist.name}`} title="Play">
                <Play size={15} />
              </button>
              <button type="button" disabled={!canQueue || playlist.trackCount === 0 || Boolean(busy)} onClick={() => play(playlist.id, true)} aria-label={`Shuffle ${playlist.name}`} title="Shuffle">
                <Shuffle size={15} />
              </button>
              <button type="button" onClick={(event) => menu.openFrom(event, () => listMenu(playlist.id, playlist.name, playlist.trackCount, playlist))} aria-label={`More options for ${playlist.name}`} aria-haspopup="menu" title="More">
                <MoreHorizontal size={15} />
              </button>
            </div>
          </div>
        ))}

        {snapshot.playlists.length === 0 && (
          <p className="activity-library-hint">No playlists yet. Start one above and add songs to it.</p>
        )}
      </div>
    </div>
  );
}
