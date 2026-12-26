'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch, type GuildConfig, type DeezerStatus } from '@/lib/api';
import { changedSettings, loadGuildSettings, mergeSaved, saveGuildSettings, type DiscordChannel, type DiscordRole } from '@/lib/guildSettings';
import { useToast } from '@/components/ui/ToastProvider';
import { rangeClass, Row, Section, SectionSkeleton, ToggleSwitch } from '@/components/dashboard/DashboardPrimitives';
import { Select } from '@/components/dashboard/DashboardSelect';
import { UnsavedChangesBar } from '@/components/dashboard/UnsavedChanges';
import { SetupEntry } from '@/components/dashboard/setup/SetupEntry';

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function NumberInput({
  value,
  min,
  max,
  step,
  onCommit,
  ariaLabel,
  className,
}: {
  value: number;
  min: number;
  max: number;
  step?: number;
  onCommit: (value: number) => void;
  ariaLabel: string;
  className: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);

  const commit = () => {
    if (draft === null) return;
    const parsed = Number(draft);
    if (draft.trim() !== '' && Number.isFinite(parsed)) {
      onCommit(clamp(parsed, min, max));
    }
    setDraft(null);
  };

  return (
    <input
      type="number"
      min={min}
      max={max}
      step={step}
      value={draft ?? value}
      aria-label={ariaLabel}
      className={className}
      onFocus={(event) => {
        setDraft(String(value));
        event.currentTarget.select();
      }}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur();
        if (event.key === 'Escape') {
          setDraft(null);
          event.currentTarget.blur();
        }
      }}
    />
  );
}

function DeezerBadge({ status }: { status?: DeezerStatus }) {
  const paused = status?.available === false;
  const until = paused && status.retryAt
    ? ` until ${new Date(status.retryAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
    : '';
  return (
    <div className="flex items-center gap-2 text-sm sm:w-48">
      <span className={`w-2 h-2 rounded-full shrink-0 ${paused ? 'bg-warning' : 'bg-success'}`} />
      <span className="text-text-primary">{paused ? `Paused${until}` : 'Available'}</span>
    </div>
  );
}

/** Asks on the page itself, away from the bar that saves and discards. */
function ResetRow({ busy, onReset }: { busy: boolean; onReset: () => void }) {
  const [asking, setAsking] = useState(false);
  const button = 'rounded-md border px-3 py-2 text-sm font-medium transition-colors cursor-pointer disabled:cursor-default disabled:opacity-50';
  return (
    <Row
      label={asking ? 'Reset every setting on this page?' : 'Reset to defaults'}
      desc={asking ? 'This happens at once and cannot be undone' : 'Puts every setting on this page back to how Bread arrived'}
    >
      {asking ? (
        <div className="flex gap-2">
          <button type="button" autoFocus onClick={() => setAsking(false)} className={`${button} flex-1 whitespace-nowrap border-border text-text-secondary hover:bg-bg-hover hover:text-text-primary`}>
            Keep settings
          </button>
          <button type="button" disabled={busy} onClick={() => { setAsking(false); onReset(); }} className={`${button} flex-1 whitespace-nowrap border-danger/40 bg-danger/10 text-danger hover:bg-danger/20`}>
            Reset them
          </button>
        </div>
      ) : (
        <button type="button" disabled={busy} onClick={() => setAsking(true)} className={`${button} w-full border-border text-danger hover:bg-danger/10 sm:w-48`}>
          Reset to defaults
        </button>
      )}
    </Row>
  );
}

export function DashboardSettings({ guildId, onOpenSetup }: { guildId: string; onOpenSetup: () => void }) {
  const toast = useToast();
  const [config, setConfig] = useState<GuildConfig | null>(null);
  const [savedConfig, setSavedConfig] = useState<GuildConfig | null>(null);
  const [roles, setRoles] = useState<DiscordRole[]>([]);
  const [textChannels, setTextChannels] = useState<DiscordChannel[]>([]);
  const [voiceChannels, setVoiceChannels] = useState<DiscordChannel[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [rebuilding, setRebuilding] = useState(false);

  const compactValueInputClass = 'w-14 h-7 rounded-md border border-border bg-bg-input text-text-primary px-2 text-xs text-right tabular-nums outline-none focus:border-accent transition-colors font-[inherit]';

  useEffect(() => {
    // An answer that arrives late must not write over edits made since.
    let current = true;
    loadGuildSettings(guildId)
      .then((settings) => {
        if (!current) return;
        setConfig(settings.config);
        setSavedConfig(settings.config);
        setRoles(settings.roles);
        setTextChannels(settings.textChannels);
        setVoiceChannels(settings.voiceChannels);
      })
      .catch(() => {
        if (current) toast.error('Failed to load settings', 'Could not load server configuration.');
      })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [guildId, toast]);

  const isDirty = Boolean(config && savedConfig && Object.keys(changedSettings(config, savedConfig)).length);

  const save = useCallback(async () => {
    if (!config || !savedConfig || saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      const kept = await saveGuildSettings(guildId, config, savedConfig);
      setSavedConfig(kept);
      setConfig((current) => current && mergeSaved(current, config, kept));
      toast.success('Settings saved');
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'The server did not answer.');
    } finally {
      setSaving(false);
    }
  }, [config, savedConfig, saving, guildId, toast]);

  const discard = useCallback(() => {
    setConfig(savedConfig);
    setSaveError(null);
  }, [savedConfig]);

  const reset = useCallback(async () => {
    setSaving(true);
    try {
      const res = await apiFetch<{ success: boolean; config: GuildConfig }>(`/guilds/${guildId}/config/reset`, { method: 'POST' });
      // The reset leaves out what is not a setting, like the state of Deezer.
      const fresh = savedConfig ? { ...savedConfig, ...res.config } : res.config;
      setConfig(fresh);
      setSavedConfig(fresh);
      setSaveError(null);
      toast.success('Settings reset', 'Default values have been restored.');
    } catch {
      toast.error('Reset failed', 'Could not reset server configuration.');
    } finally {
      setSaving(false);
    }
  }, [guildId, savedConfig, toast]);

  const rebuildAutoplay = useCallback(async () => {
    setRebuilding(true);
    try {
      const res = await apiFetch<{ success: boolean; seeds: number }>(`/guilds/${guildId}/autoplay/rebuild`, { method: 'POST' });
      if (res.seeds > 0) toast.success('Autoplay rebuilt', `Autoplay now follows ${res.seeds} recently queued or liked tracks.`);
      else toast.error('Nothing to rebuild from', 'Queue a few tracks first, then try again.');
    } catch (err) {
      toast.error('Rebuild failed', err instanceof Error ? err.message : 'Could not rebuild autoplay.');
    } finally {
      setRebuilding(false);
    }
  }, [guildId, toast]);

  if (loading) return (
    <div className="space-y-5 w-full max-w-5xl mx-auto">
      <SectionSkeleton rows={4} />
      <SectionSkeleton rows={3} />
      <SectionSkeleton rows={2} />
    </div>
  );
  if (!config) return <p className="text-text-secondary">Failed to load config.</p>;

  const roleOptions = roles.map((role) => ({ value: role.id, label: role.name }));
  const channelOptions = textChannels.map((channel) => ({ value: channel.id, label: `#${channel.name}` }));
  const playerTextChannelValue = config.playerTextChannelId === null
    ? '__default'
    : config.playerTextChannelId === 'disabled'
      ? '__disabled'
      : config.playerTextChannelId;

  return (
    <div className="space-y-5 w-full max-w-5xl mx-auto pb-32 sm:pb-20">
      <SetupEntry guildId={guildId} onOpen={onOpenSetup} />

      <Section title="Who controls the music">
        <Row label="DJ Role" desc="These people control the music. Without a DJ role everybody can">
          <Select
            ariaLabel="DJ Role"
            value={config.djRoleId || ''}
            onChange={(value) => setConfig({ ...config, djRoleId: value || null })}
            options={[{ value: '', label: 'None, everybody can' }, ...roleOptions]}
            className="w-full sm:w-64"
          />
        </Row>
        {config.djRoleId && (
          <Row label="Open Controls Without a DJ" desc="While no DJ is in the voice channel, everybody listening there can control the music">
            <ToggleSwitch label="Open Controls Without a DJ" checked={config.openWithoutDJ} onChange={(v) => setConfig({ ...config, openWithoutDJ: v })} />
          </Row>
        )}
        <Row label="Vote Skip Threshold" desc="How many of the listeners have to agree before a song is skipped. DJs skip without a vote">
          <div className="flex items-center gap-2">
            <input
              type="range" min={10} max={100} step={5}
              aria-label="Vote skip threshold"
              value={config.voteSkipPercent * 100}
              onChange={(e) => setConfig({ ...config, voteSkipPercent: Number(e.target.value) / 100 })}
              className={rangeClass}
            />
            <NumberInput
              value={Math.round(config.voteSkipPercent * 100)}
              min={10}
              max={100}
              step={1}
              onCommit={(value) => setConfig({ ...config, voteSkipPercent: value / 100 })}
              ariaLabel="Vote skip percent"
              className={compactValueInputClass}
            />
            <span className="text-xs text-text-secondary">%</span>
          </div>
        </Row>
        <Row label="Activity Control" desc="Who can pause, skip and change the volume in the Discord Activity. They have to be in the voice channel with Bread">
          <Select
            ariaLabel="Activity Control"
            value={config.activityControl || 'inherit'}
            onChange={(value) => setConfig({ ...config, activityControl: value as GuildConfig['activityControl'] })}
            options={[
              { value: 'inherit', label: 'Same as Dashboard Access' },
              { value: 'admin', label: 'Administrators only' },
              { value: 'mod', label: 'Admins and moderators' },
              { value: 'dj', label: 'Admins, moderators and DJs' },
              { value: 'members', label: 'All members' },
            ]}
            className="w-full sm:w-64"
          />
        </Row>
      </Section>

      <Section title="Who can open the dashboard">
        <Row label="Dashboard Access" desc="Who can open this dashboard. Only administrators can change these settings">
          <Select
            ariaLabel="Dashboard Access"
            value={config.dashboardAccess}
            onChange={(value) => setConfig({ ...config, dashboardAccess: value as GuildConfig['dashboardAccess'] })}
            options={[
              { value: 'admin', label: 'Administrators only' },
              { value: 'mod', label: 'Administrators and moderators' },
              { value: 'members', label: 'All server members' },
            ]}
            className="w-full sm:w-64"
          />
        </Row>
        <Row label="Mod Role" desc="Counts as a moderator here and in the Activity">
          <Select
            ariaLabel="Mod Role"
            value={config.modRoleId || ''}
            onChange={(value) => setConfig({ ...config, modRoleId: value || null })}
            options={[{ value: '', label: 'None' }, ...roleOptions]}
            className="w-full sm:w-64"
          />
        </Row>
      </Section>

      <Section title="Volume">
        <Row label="Default Volume" desc="How loud Bread is when it joins">
          <div className="flex items-center gap-2">
            <input type="range" aria-label="Default volume" min={0} max={100} value={config.defaultVolume} onChange={(e) => setConfig({ ...config, defaultVolume: Number(e.target.value) })} className={rangeClass} />
            <NumberInput
              value={config.defaultVolume}
              min={0}
              max={100}
              step={1}
              onCommit={(value) => setConfig({ ...config, defaultVolume: value })}
              ariaLabel="Default volume"
              className={compactValueInputClass}
            />
            <span className="text-xs text-text-secondary">%</span>
          </div>
        </Row>
        <Row label="Maximum Volume" desc="Nobody can turn Bread up past this. Above 100% songs can start to crackle">
          <div className="flex items-center gap-2">
            <input type="range" aria-label="Maximum volume" min={10} max={500} value={config.maxVolume} onChange={(e) => setConfig({ ...config, maxVolume: Number(e.target.value) })} className={rangeClass} />
            <NumberInput
              value={config.maxVolume}
              min={10}
              max={500}
              step={1}
              onCommit={(value) => setConfig({ ...config, maxVolume: value })}
              ariaLabel="Maximum volume"
              className={compactValueInputClass}
            />
            <span className="text-xs text-text-secondary">%</span>
          </div>
        </Row>
      </Section>

      <Section title="Queue and autoplay">
        <Row label="Autoplay" desc="When the queue runs out, keep going with similar songs">
          <ToggleSwitch label="Autoplay" checked={config.autoplay} onChange={(v) => setConfig({ ...config, autoplay: v })} />
        </Row>
        <Row label="Rebuild Autoplay" desc="Autoplay drifted off? Start it over from what people queued here recently and what the listeners like">
          <button
            type="button"
            onClick={rebuildAutoplay}
            disabled={rebuilding}
            className="w-full px-3 py-2 rounded-md border border-border text-sm font-medium text-text-secondary hover:bg-bg-hover hover:text-text-primary disabled:opacity-50 cursor-pointer transition-colors sm:w-48"
          >
            {rebuilding ? 'Rebuilding...' : 'Rebuild from history'}
          </button>
        </Row>
        <Row label="Deezer" desc="Where autoplay looks up similar artists and songs">
          <DeezerBadge status={config.deezer} />
        </Row>
        <Row label="Take Turns" desc="Alternate songs between the people who asked for them, so one long playlist does not hold everybody up">
          <ToggleSwitch label="Take Turns" checked={config.fairQueue} onChange={(v) => setConfig({ ...config, fairQueue: v })} />
        </Row>
        <Row label="Tracks Per Person" desc="How many songs one person can have waiting. 0 means no limit, and DJs are never limited">
          <NumberInput
            value={config.maxQueuedPerUser ?? 0}
            min={0}
            max={50}
            step={1}
            onCommit={(value) => setConfig({ ...config, maxQueuedPerUser: value })}
            ariaLabel="Tracks per person"
            className={compactValueInputClass}
          />
        </Row>
        <Row label="Persistent Queue" desc="Keep the queue when Bread restarts">
          <ToggleSwitch label="Persistent Queue" checked={config.persistentQueue} onChange={(v) => setConfig({ ...config, persistentQueue: v })} />
        </Row>
        <Row label="Preferred Source" desc="Where Bread searches first when somebody types a name instead of a link">
          <Select
            ariaLabel="Preferred Source"
            value={config.preferredSource || ''}
            onChange={(value) => setConfig({ ...config, preferredSource: value || null })}
            options={[
              { value: '', label: 'Auto' },
              { value: 'ytsearch', label: 'YouTube' },
              { value: 'scsearch', label: 'SoundCloud' },
              { value: 'spsearch', label: 'Spotify' },
            ]}
            className="w-full sm:w-48"
          />
        </Row>
      </Section>

      <Section title="In the voice channel">
        <Row label="Stay in Channel (24/7)" desc="Bread never leaves on its own, even when nothing plays">
          <ToggleSwitch label="Stay in Channel (24/7)" checked={config.stayInChannel} onChange={(v) => setConfig({ ...config, stayInChannel: v })} />
        </Row>
        <Row label="24/7 Voice Channel" desc="Where Bread comes back to after a restart. Needs Stay in Channel">
          <Select
            ariaLabel="24/7 Voice Channel"
            value={config.twentyFourSevenChannelId || ''}
            onChange={(value) => setConfig({ ...config, twentyFourSevenChannelId: value || null })}
            options={[
              { value: '', label: 'None' },
              ...voiceChannels.map(c => ({ value: c.id, label: c.name })),
            ]}
            className="w-full sm:w-64"
          />
        </Row>
        <Row label="AFK Timeout" desc="How long Bread waits in silence before it leaves. Not used while it stays 24/7">
          <div className="flex items-center gap-2">
            <input type="range" aria-label="AFK timeout in minutes" min={1} max={30} step={0.5} value={config.afkTimeout / 60000} onChange={(e) => setConfig({ ...config, afkTimeout: Number(e.target.value) * 60000 })} className={rangeClass} />
            <NumberInput
              value={Number((config.afkTimeout / 60000).toFixed(1))}
              min={1}
              max={30}
              step={0.5}
              onCommit={(value) => setConfig({ ...config, afkTimeout: value * 60000 })}
              ariaLabel="AFK timeout minutes"
              className={compactValueInputClass}
            />
            <span className="text-xs text-text-secondary">min</span>
          </div>
        </Row>
        <Row label="Voice Channel Status" desc="Show the current song under the name of the voice channel">
          <ToggleSwitch label="Voice Channel Status" checked={config.voiceChannelStatus} onChange={(v) => setConfig({ ...config, voiceChannelStatus: v })} />
        </Row>
      </Section>

      <Section title="Posts in Discord">
        <Row label="Clean Up Old Answers" desc="Answers and finished games disappear a few minutes after the last click. The player, big wins, heists and auctions stay">
          <ToggleSwitch label="Clean Up Old Answers" checked={config.tidyMessages !== false} onChange={(v) => setConfig({ ...config, tidyMessages: v })} />
        </Row>
        <Row label="Player Text Channel" desc="Where the message with the current song and its buttons goes">
          <Select
            ariaLabel="Player Text Channel"
            value={playerTextChannelValue}
            onChange={(value) => setConfig({ ...config, playerTextChannelId: value === '__default' ? null : value === '__disabled' ? 'disabled' : value })}
            options={[
              { value: '__default', label: 'Where the command was used' },
              { value: '__disabled', label: 'Nowhere, no player message' },
              ...channelOptions,
            ]}
            className="w-full sm:w-64"
          />
        </Row>
        <Row label="Monthly Recap" desc="A card with the month's favourites, posted on the 1st">
          <Select
            ariaLabel="Monthly Recap"
            value={config.recapChannelId || ''}
            onChange={(value) => setConfig({ ...config, recapChannelId: value || null })}
            options={[
              { value: '', label: 'Off' },
              ...channelOptions,
            ]}
            className="w-full sm:w-64"
          />
        </Row>
        {config.townChannelId !== undefined && (
          <Row label="Town Channel" desc="For the bread games: The Daily Crumb, a weekend auction and pranks. A few posts a day, no pings">
            <Select
              ariaLabel="Town Channel"
              value={config.townChannelId || ''}
              onChange={(value) => setConfig({ ...config, townChannelId: value || null })}
              options={[{ value: '', label: 'Off' }, ...channelOptions]}
              className="w-full sm:w-64"
            />
          </Row>
        )}
      </Section>

      <Section title="Games">
        <Row label="A Mole in the Heist" desc="In a /heist of three or more, the bank secretly makes one person an offer, and the crew votes on who took it">
          <ToggleSwitch label="A Mole in the Heist" checked={Boolean(config.heistMole)} onChange={(v) => setConfig({ ...config, heistMole: v })} />
        </Row>
      </Section>

      <Section title="Start over">
        <ResetRow busy={saving} onReset={reset} />
      </Section>

      <UnsavedChangesBar dirty={isDirty} saving={saving} error={saveError} onSave={save} onDiscard={discard} />
    </div>
  );
}
