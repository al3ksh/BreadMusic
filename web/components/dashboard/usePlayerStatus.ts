import { useEffect, useState } from 'react';
import { apiFetch, type PlayerStatus } from '@/lib/api';

// Live player status for views that need no queue or song clock.
export function usePlayerStatus(guildId: string) {
  const [status, setStatus] = useState<PlayerStatus | null>(null);

  useEffect(() => {
    let stopped = false;
    let source: EventSource | null = null;
    let retry: ReturnType<typeof setTimeout> | null = null;

    const load = () => apiFetch<PlayerStatus>(`/guilds/${guildId}/status`)
      .then((next) => { if (!stopped) setStatus(next); })
      .catch(() => {});

    const connect = () => {
      if (stopped) return;
      source = new EventSource(`/api/guilds/${guildId}/player/events?page=0`);
      source.addEventListener('snapshot', (event) => {
        try {
          const payload = JSON.parse((event as MessageEvent).data) as { status?: PlayerStatus };
          if (payload.status) setStatus(payload.status);
        } catch {
          // The next snapshot repairs a broken frame.
        }
      });
      source.onerror = () => {
        source?.close();
        void load();
        if (!stopped) retry = setTimeout(connect, 3000);
      };
    };

    void load();
    connect();
    return () => {
      stopped = true;
      source?.close();
      if (retry) clearTimeout(retry);
    };
  }, [guildId]);

  return [status, setStatus] as const;
}
