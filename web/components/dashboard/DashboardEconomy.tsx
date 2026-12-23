'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch, type EconomyLeaderboardEntry } from '@/lib/api';
import { Coins } from 'lucide-react';
import { EmptyState, ListSkeleton, Section, SectionSkeleton, Skeleton } from '@/components/dashboard/DashboardPrimitives';
import { EconomyPlayers } from '@/components/dashboard/EconomyPlayers';

export function DashboardEconomy({ guildId }: { guildId: string }) {
  const [leaderboard, setLeaderboard] = useState<EconomyLeaderboardEntry[]>([]);
  // BREAD is shared by every server, so only the bot's owner may hand it out.
  const [canAdjust, setCanAdjust] = useState(false);
  const [loading, setLoading] = useState(true);

  const fetchEconomy = useCallback(() => {
    apiFetch<{ entries: EconomyLeaderboardEntry[]; canAdjust?: boolean }>(`/guilds/${guildId}/economy/leaderboard?limit=20`)
      .then((board) => {
        setLeaderboard(board.entries || []);
        setCanAdjust(Boolean(board.canAdjust));
      })
      // The next round of fetching tries again.
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, [guildId]);

  useEffect(() => {
    fetchEconomy();
    const interval = setInterval(fetchEconomy, 15000);
    return () => clearInterval(interval);
  }, [fetchEconomy]);

  if (loading) {
    return (
      <div className="space-y-5 w-full max-w-6xl mx-auto">
        <div className="bg-bg-card rounded-lg border border-border overflow-hidden">
          <div className="bg-bg-secondary px-5 py-3.5 border-b border-border"><Skeleton className="h-4 w-44" /></div>
          <div className="p-4 sm:p-5">
            <ListSkeleton items={5} />
          </div>
        </div>
        <SectionSkeleton rows={2} />
      </div>
    );
  }

  return (
    <div className="space-y-5 w-full max-w-6xl mx-auto">
      <Section title="Economy Leaderboard">
        {leaderboard.length === 0 ? (
          <EmptyState compact icon={Coins} title="No balances yet" description="Members earn BREAD by listening with Bread and playing the Arcade. The leaderboard fills in as they do." />
        ) : (
          <div className="space-y-1">
            {leaderboard.map((entry) => (
              <div key={entry.userId} className="flex items-center gap-3 px-3 py-2 rounded-md border border-border/50 bg-bg-secondary/40">
                <span className="w-8 text-xs tabular-nums text-text-muted">#{entry.rank}</span>
                {entry.avatar ? (
                  <img src={entry.avatar} alt="" className="w-8 h-8 rounded-full object-cover" />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-bg-hover flex items-center justify-center text-xs text-text-muted">{entry.displayName.charAt(0).toUpperCase()}</div>
                )}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{entry.displayName}</p>
                  <p className="text-xs text-text-muted truncate">{entry.username}</p>
                </div>
                <span className="text-sm font-semibold tabular-nums text-accent">{entry.balance.toLocaleString()}</span>
              </div>
            ))}
          </div>
        )}
      </Section>

      {canAdjust && <EconomyPlayers guildId={guildId} onChanged={fetchEconomy} />}
    </div>
  );
}
