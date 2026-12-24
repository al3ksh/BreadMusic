'use client';

import { memo, useEffect, useState } from 'react';
import { Music2 } from 'lucide-react';

export function activityArtworkSrc(value: string | null | undefined) {
  // Local paths and inline images need no proxy; remote artwork goes through it.
  if (!value || value.startsWith('/') || value.startsWith('data:image/')) return value || '';
  return `/api/activity/artwork?url=${encodeURIComponent(value)}`;
}

export const ActivitySpinner = memo(function ActivitySpinner() {
  return <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />;
});

export const ActivityArtwork = memo(function ActivityArtwork({ src, large = false }: { src?: string | null; large?: boolean }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => setFailed(false), [src]);

  if (!src || failed) {
    return (
      <div className={large ? 'activity-art-fallback' : 'activity-queue-art'}>
        <Music2 size={large ? 46 : 15} />
      </div>
    );
  }

  // Decoded together with the rest of the frame: a cover that slides in is never an empty box first.
  return <img src={activityArtworkSrc(src)} alt="" decoding="sync" onError={() => setFailed(true)} />;
});
