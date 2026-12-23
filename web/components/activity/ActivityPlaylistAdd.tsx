import { Check, ListMusic, Plus, Search, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { ActivityArtwork, ActivitySpinner } from '@/components/activity/ActivityArtwork';
import type { LibrarySearch, LibrarySearchTrack } from '@/components/activity/ActivityLibraryPanel';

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

const DEBOUNCE_MS = 800;

function formatMs(value: number) {
  const seconds = Math.max(0, Math.floor(value / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** Finds songs and puts them straight into the open playlist, without touching the queue. */
export function ActivityPlaylistAdd({ search, saved, hasTrack, busy, onAdd, onAddCurrent, onClose }: ActivityPlaylistAddProps) {
  const [query, setQuery] = useState('');
  const [sent, setSent] = useState<{ text: string } | null>(null);
  const [result, setResult] = useState<{ query: string; tracks: LibrarySearchTrack[]; playlist: boolean; error?: string } | null>(null);
  const [adding, setAdding] = useState<string | null>(null);

  const text = query.trim();
  useEffect(() => {
    if (!text) return undefined;
    const timer = window.setTimeout(() => setSent((last) => (last?.text === text ? last : { text })), DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [text]);

  useEffect(() => {
    if (!sent) return undefined;
    const controller = new AbortController();
    search(sent.text, controller.signal)
      .then(({ tracks, playlist }) => {
        if (!controller.signal.aborted) setResult({ query: sent.text, tracks: tracks ?? [], playlist: Boolean(playlist) });
      })
      .catch((cause) => {
        if (controller.signal.aborted) return;
        setResult({ query: sent.text, tracks: [], playlist: false, error: cause instanceof Error && cause.message ? cause.message : 'Search failed. Try again.' });
      });
    return () => controller.abort();
  }, [search, sent]);

  const searching = Boolean(text) && Boolean(sent) && result?.query !== sent?.text;
  const shown = text ? result : null;

  // Enter searches at once, and asks again after a failure.
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!text || (sent?.text === text && !result?.error)) return;
    setResult(null);
    setSent({ text });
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
          maxLength={500}
        />
        <button type="button" onClick={onClose} aria-label="Close search" title="Close"><X size={16} /></button>
      </form>

      {!text && hasTrack && (
        <button type="button" className="activity-playlist-current" disabled={busy} onClick={onAddCurrent}>
          <Plus size={14} /> Add what is playing now
        </button>
      )}

      {shown?.playlist && <p className="activity-library-hint">This link is a whole playlist. To save all of it, go back to the library and choose Import.</p>}
      {shown?.error && <p className="activity-library-hint" role="status">{shown.error}</p>}
      {shown && !shown.error && shown.tracks.length === 0 && !searching && (
        <p className="activity-library-hint" role="status">Nothing found. Try another title or artist.</p>
      )}

      {shown && shown.tracks.length > 0 && (
        <div className="activity-playlist-rows" role="group" aria-label="Search results">
          {shown.tracks.map((track, index) => {
            const has = Boolean(track.uri && saved.has(track.uri));
            return (
              <div className="activity-playlist-row is-result" key={`${track.uri}-${index}`}>
                <ActivityArtwork src={track.artwork} />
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
