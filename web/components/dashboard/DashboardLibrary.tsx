'use client';

import { useCallback } from 'react';
import { apiFetch, type DashboardCapabilities } from '@/lib/api';
import { ActivityLibraryPanel, type LibraryEntry, type LibraryTrackMode } from '@/components/activity/ActivityLibraryPanel';
import { usePanelRequests } from '@/components/dashboard/usePanelRequests';
import { usePlayerStatus } from '@/components/dashboard/usePlayerStatus';

// The same library as in the Activity: it belongs to the person, not to the server.
export function DashboardLibrary({ guildId, capabilities }: { guildId: string; capabilities: DashboardCapabilities }) {
  const [status] = usePlayerStatus(guildId);
  const { libraryRequest, notify, reportError } = usePanelRequests(guildId);
  const hasTrack = Boolean(status?.connected && status.currentTrack);

  const play = useCallback(async (playlistId: string, shuffle: boolean) => {
    try {
      const result = await apiFetch<{ title?: string; count?: number; skipped?: number }>(`/guilds/${guildId}/player/library`, {
        method: 'POST',
        body: JSON.stringify({ playlistId, shuffle }),
      });
      const leftOut = result.skipped ? `, ${result.skipped} left out by the per-person limit` : '';
      notify(`${shuffle ? 'Shuffled in' : 'Queued'} ${result.count ?? 0} tracks from ${result.title || 'your library'}${leftOut}`, 'success');
      return true;
    } catch (error) {
      return reportError(error, 'Could not queue that playlist');
    }
  }, [guildId, notify, reportError]);

  const playTrack = useCallback(async (playlistId: string, entry: LibraryEntry, mode: LibraryTrackMode) => {
    try {
      await apiFetch(`/guilds/${guildId}/player/library_track`, {
        method: 'POST',
        body: JSON.stringify({ playlistId, key: entry.key, mode }),
      });
      const message = mode === 'now' || !hasTrack ? 'Playing now' : mode === 'next' ? 'Up next' : 'Added to queue';
      notify(`${message}: ${entry.title}`, 'success');
      return true;
    } catch (error) {
      return reportError(error, 'Could not play that track');
    }
  }, [guildId, hasTrack, notify, reportError]);

  return (
    <div className="mx-auto w-full max-w-5xl rounded-lg border border-border bg-bg-card p-4 sm:p-5">
      <ActivityLibraryPanel
        canQueue={capabilities.canQueue || capabilities.canControlPlayer}
        canDj={capabilities.canControlPlayer}
        hasTrack={hasTrack}
        refreshKey={0}
        request={libraryRequest}
        onPlay={play}
        onPlayTrack={playTrack}
        notify={notify}
      />
    </div>
  );
}
