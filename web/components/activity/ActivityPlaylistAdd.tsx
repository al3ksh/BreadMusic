import { Check, ListMusic, Plus, Search, X } from 'lucide-react';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { ActivityArtwork, ActivitySpinner } from '@/components/activity/ActivityArtwork';
import type { LibrarySearch } from '@/components/activity/ActivityLibraryPanel';
import { useTrackSearch } from '@/components/activity/useTrackSearch';

type ActivityPlaylistAddProps = {
  search: LibrarySearch;
  /** Links of the tracks that are in the playlist already. */
  saved: Set<string>;
  hasTrack: boolean;
  busy: boolean;
  onAdd: (uri: string) => Promise<void>;
  onAddCurrent: () => void;
  onClose: () => void;
};

function formatMs(value: number) {
  const seconds = Math.max(0, Math.floor(value / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** Finds songs and puts them straight into the open playlist, without touching the queue. */
export function ActivityPlaylistAdd({ search, saved, hasTrack, busy, onAdd, onAddCurrent, onClose }: ActivityPlaylistAddProps) {
  const { query, setQuery, submit: searchNow, pending: searching, data, error } = useTrackSearch(search);
  const [adding, setAdding] = useState<string | null>(null);

  const text = query.trim();
  const tracks = data?.tracks ?? [];

  const submit = (event: FormEvent) => {
    event.preventDefault();
    searchNow();
  };

  const add = async (uri: string) => {
    setAdding(uri);
    await onAdd(uri);
    setAdding(null);
  };

  return (
    <section className="activity-playlist-add" aria-label="Add songs">
      <form className="activity-search-box" onSubmit={submit}>
        {searching ? <ActivitySpinner /> : <Search size={17} aria-hidden="true" />}
        <input
          autoFocus
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Escape') return;
            event.stopPropagation();
            onClose();
          }}
          placeholder="Search for a song or paste a link"
          aria-label="Search for songs to add"
          enterKeyHint="search"
          autoComplete="off"
          maxLength={500}
        />
        <button type="button" onClick={onClose} aria-label="Close search" title="Close"><X size={16} /></button>
      </form>

      {!text && hasTrack && (
        <button type="button" className="activity-playlist-current" disabled={busy} onClick={onAddCurrent}>
          <Plus size={14} /> Add what is playing now
        </button>
      )}

      {Boolean(data?.playlist) && <p className="activity-library-hint">This link is a whole playlist. To save all of it, go back to the library and choose Import.</p>}
      {!searching && error && <p className="activity-library-hint" role="status">{error}</p>}
      {data && tracks.length === 0 && !searching && (
        <p className="activity-library-hint" role="status">Nothing found. Try another title or artist.</p>
      )}

      {tracks.length > 0 && (
        <div className={`activity-playlist-rows${searching ? ' is-stale' : ''}`} role="group" aria-label="Search results">
          {tracks.map((track, index) => {
            const has = Boolean(track.uri && saved.has(track.uri));
            return (
              <div className="activity-playlist-row is-result" key={`${track.uri}-${index}`}>
                <ActivityArtwork row src={track.artwork} />
                <div className="activity-queue-copy">
                  <strong>{track.title}</strong>
                  <span>{track.author}</span>
                </div>
                <time>{track.isStream ? 'Live' : formatMs(track.duration)}</time>
                <button
                  type="button"
                  className={`activity-playlist-icon${has ? ' is-done' : ' is-visible'}`}
                  disabled={has || busy || !track.uri || track.isStream}
                  onClick={() => { if (track.uri) void add(track.uri); }}
                  aria-label={has ? `${track.title} is in this playlist` : `Add ${track.title}`}
                  title={has ? 'In this playlist' : track.isStream ? 'Live streams cannot be saved' : 'Add'}
                >
                  {adding === track.uri ? <ActivitySpinner /> : has ? <Check size={16} /> : <Plus size={16} />}
                </button>
              </div>
            );
          })}
        </div>
      )}
      {!text && !hasTrack && <p className="activity-library-hint"><ListMusic size={13} aria-hidden="true" /> Songs you add here stay in the playlist. They are not queued.</p>}
    </section>
  );
}
