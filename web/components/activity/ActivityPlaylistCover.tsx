import { ActivityArtwork } from '@/components/activity/ActivityArtwork';

/** Four different covers in one, or the only one there is. */
export function ActivityPlaylistCover({ artworks = [], artwork }: { artworks?: string[]; artwork?: string | null }) {
  if (artworks.length < 4) return <ActivityArtwork row src={artworks[0] ?? artwork} />;
  return (
    <span className="activity-playlist-cover" aria-hidden="true">
      {artworks.slice(0, 4).map((src) => <ActivityArtwork row key={src} src={src} />)}
    </span>
  );
}
