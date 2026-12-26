'use client';

import { useCallback, useEffect, useState } from 'react';
import { Coins, Search, TimerReset } from 'lucide-react';
import { apiFetch, type EconomyPlayer } from '@/lib/api';
import { useToast } from '@/components/ui/ToastProvider';
import { EmptyState, ListSkeleton, Section } from '@/components/dashboard/DashboardPrimitives';
import { Select } from '@/components/dashboard/DashboardSelect';

const inputClass = 'w-full rounded-md border border-border bg-bg-input text-text-primary px-3 py-2 text-sm outline-none focus:border-accent transition-colors placeholder:text-text-muted font-[inherit]';

const quietButton = 'inline-flex shrink-0 items-center gap-2 rounded-md border border-border px-3 py-1.5 text-sm text-text-secondary hover:bg-bg-hover hover:text-text-primary transition-colors disabled:opacity-50 cursor-pointer';

function today(change: number) {
  if (change === 0) return 'No change today';
  return `${change > 0 ? '+' : '-'}${Math.abs(change).toLocaleString()} today`;
}

/** Everybody with BREAD on every server. Only the bot's owner gets to see this. */
export function EconomyPlayers({ guildId, onChanged }: { guildId: string; onChanged: () => void }) {
  const toast = useToast();
  const [players, setPlayers] = useState<EconomyPlayer[] | null>(null);
  const [total, setTotal] = useState(0);
  const [failed, setFailed] = useState(false);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('balance');
  const [openId, setOpenId] = useState<string | null>(null);
  const [mode, setMode] = useState('add');
  const [amount, setAmount] = useState('100');
  const [saving, setSaving] = useState(false);
  const [round, setRound] = useState(0);

  useEffect(() => {
    let current = true;
    const load = () => apiFetch<{ players: EconomyPlayer[]; total: number }>(`/guilds/${guildId}/economy/players?${new URLSearchParams({ search, sort })}`)
      .then((result) => {
        if (!current) return;
        setPlayers(result.players);
        setTotal(result.total);
        setFailed(false);
      })
      .catch(() => { if (current) setFailed(true); });
    // Waits until the typing stops.
    const first = setTimeout(load, search ? 250 : 0);
    const interval = setInterval(load, 15000);
    return () => {
      current = false;
      clearTimeout(first);
      clearInterval(interval);
    };
  }, [guildId, search, sort, round]);

  const apply = useCallback(async (player: EconomyPlayer) => {
    const value = Number(amount);
    if (amount.trim() === '' || !Number.isInteger(value) || value < 0) {
      toast.error('Invalid amount', 'Use a whole number, 0 or higher.');
      return;
    }
    setSaving(true);
    try {
      const { balance } = await apiFetch<{ balance: number }>(`/guilds/${guildId}/economy/adjust`, {
        method: 'POST',
        body: JSON.stringify({ userId: player.userId, mode, amount: value }),
      });
      toast.success('Balance updated', `${player.displayName} now has ${balance.toLocaleString()} BREAD.`);
      setRound((n) => n + 1);
      onChanged();
    } catch (err) {
      toast.error('Balance update failed', err instanceof Error ? err.message : 'Try again in a moment.');
    } finally {
      setSaving(false);
    }
  }, [amount, guildId, mode, onChanged, toast]);

  const resetWaits = useCallback(async (player: EconomyPlayer | null) => {
    setSaving(true);
    try {
      await apiFetch(`/guilds/${guildId}/economy/cooldowns`, {
        method: 'POST',
        body: JSON.stringify(player ? { userId: player.userId } : { everyone: true }),
      });
      toast.success('Waits reset', `${player ? player.displayName : 'Everybody'} can use /hourly, /work, /afterlife, /rent, /crime, /rob and /heist again now.`);
    } catch (err) {
      toast.error('Waits were not reset', err instanceof Error ? err.message : 'Try again in a moment.');
    } finally {
      setSaving(false);
    }
  }, [guildId, toast]);

  return (
    <Section title="Players on every server">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-text-secondary">Only you can see this. Pick somebody to change what they have.</p>
        <button type="button" onClick={() => resetWaits(null)} disabled={saving} className={quietButton}>
          <TimerReset size={15} />
          Reset everyone&apos;s waits
        </button>
      </div>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
          <input
            type="search"
            aria-label="Search players"
            placeholder="Name or Discord ID"
            value={search}
            maxLength={100}
            onChange={(event) => setSearch(event.target.value)}
            className={`${inputClass} pl-9`}
          />
        </div>
        <Select
          ariaLabel="Sort players"
          value={sort}
          onChange={setSort}
          options={[{ value: 'balance', label: 'Richest first' }, { value: 'today', label: 'Most gained today' }]}
          className="w-full sm:w-52"
        />
      </div>

      {players === null && !failed && <ListSkeleton items={4} />}
      {failed && <p role="alert" className="mb-3 text-sm text-text-secondary">The list did not load. Trying again in a moment.</p>}
      {players?.length === 0 && (
        <EmptyState compact icon={Coins} title={search ? 'Nobody found' : 'No balances yet'} description={search ? 'Try another name, or paste a Discord ID.' : 'Everybody who earns BREAD shows up here.'} />
      )}
      <ul className="space-y-1">
        {players?.map((player) => {
          const open = player.userId === openId;
          return (
            <li key={player.userId} className={`rounded-md border ${open ? 'border-accent/60' : 'border-border/50'} bg-bg-secondary/40`}>
              <button
                type="button"
                aria-expanded={open}
                onClick={() => setOpenId(open ? null : player.userId)}
                className="flex w-full cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-left hover:bg-bg-hover/50 transition-colors"
              >
                {player.avatar ? (
                  <img src={player.avatar} alt="" className="w-8 h-8 rounded-full object-cover" />
                ) : (
                  <span className="w-8 h-8 shrink-0 rounded-full bg-bg-hover flex items-center justify-center text-xs text-text-muted">{player.displayName.charAt(0).toUpperCase()}</span>
                )}
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-medium truncate">{player.displayName}</span>
                  <span className="block text-xs text-text-muted truncate">{[player.username, ...player.servers].join(' · ')}</span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block text-sm font-semibold tabular-nums text-accent">{player.balance.toLocaleString()}</span>
                  <span className="block text-xs tabular-nums text-text-muted">{today(player.today)}</span>
                </span>
              </button>
              {open && (
                <div className="border-t border-border/50 p-3">
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    <Select
                      ariaLabel="Change"
                      value={mode}
                      onChange={setMode}
                      options={[{ value: 'add', label: 'Add' }, { value: 'remove', label: 'Remove' }, { value: 'set', label: 'Set to' }]}
                      className="w-full"
                    />
                    <input type="number" min={0} step={1} aria-label="Amount" value={amount} onChange={(event) => setAmount(event.target.value)} className={inputClass} />
                    <button
                      type="button"
                      onClick={() => apply(player)}
                      disabled={saving}
                      className="col-span-2 inline-flex items-center justify-center gap-2 rounded-md bg-accent px-4 py-2 text-sm text-white hover:bg-accent-hover transition-colors disabled:opacity-50 cursor-pointer sm:col-span-1"
                    >
                      <Coins size={15} />
                      {saving ? 'Saving...' : 'Apply'}
                    </button>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs text-text-muted">
                      {(player.balance - player.saved).toLocaleString()} in hand, {player.saved.toLocaleString()} in the bank. Discord ID <span className="select-all tabular-nums">{player.userId}</span>
                    </p>
                    <button type="button" onClick={() => resetWaits(player)} disabled={saving} className={quietButton}>
                      <TimerReset size={15} />
                      Reset waits
                    </button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {players !== null && total > players.length && (
        <p className="mt-3 text-xs text-text-muted">Showing {players.length} of {total.toLocaleString()}. Search to find the rest.</p>
      )}
    </Section>
  );
}
