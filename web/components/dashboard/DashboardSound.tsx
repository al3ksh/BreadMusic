'use client';

import { useCallback } from 'react';
import { Play, Unplug } from 'lucide-react';
import { apiFetch, type DashboardCapabilities, type SoundState } from '@/lib/api';
import { ActivitySoundPanel } from '@/components/activity/ActivitySoundPanel';
import { EmptyState, SectionSkeleton } from '@/components/dashboard/DashboardPrimitives';
import { usePanelRequests } from '@/components/dashboard/usePanelRequests';
import { usePlayerStatus } from '@/components/dashboard/usePlayerStatus';

export function DashboardSound({ guildId, capabilities, onOpenPlayer }: { guildId: string; capabilities: DashboardCapabilities; onOpenPlayer: () => void }) {
  const [status, setStatus] = usePlayerStatus(guildId);
  const { libraryRequest, notify, reportError } = usePanelRequests(guildId);

  const sendSound = useCallback(async (sound: SoundState) => {
    try {
      const result = await apiFetch<{ sound?: SoundState }>(`/guilds/${guildId}/player/sound`, {
        method: 'POST',
        body: JSON.stringify({ sound }),
      });
      const applied = result.sound;
      if (applied) setStatus((current) => (current ? { ...current, sound: applied, filters: applied.preset } : current));
      return true;
    } catch (error) {
      return reportError(error, 'Could not change the sound');
    }
  }, [guildId, reportError, setStatus]);

  if (!status) return <div className="mx-auto w-full max-w-5xl"><SectionSkeleton rows={4} /></div>;

  return (
    <div className="mx-auto w-full max-w-5xl rounded-lg border border-border bg-bg-card p-4 sm:p-5">
      {status.connected ? (
        <ActivitySoundPanel sound={status.sound} canEdit={capabilities.canControlPlayer} onChange={sendSound} libraryRequest={libraryRequest} notify={notify} />
      ) : (
        <EmptyState
          icon={Unplug}
          title="Bread is not in a voice channel"
          description="The sound can be shaped once something is playing."
          action={{ label: 'Open Player', onClick: onOpenPlayer, icon: Play }}
        />
      )}
    </div>
  );
}
