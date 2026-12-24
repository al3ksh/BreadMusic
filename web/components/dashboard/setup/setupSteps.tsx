import type { ReactNode } from 'react';
import type { GuildConfig } from '@/lib/api';
import type { GuildSettings } from '@/lib/guildSettings';
import { Select } from '@/components/dashboard/DashboardSelect';
import { rangeClass, ToggleSwitch } from '@/components/dashboard/DashboardPrimitives';
import { Choices, Field, type Choice } from './SetupChoices';
import { ControlScene, votesNeeded, type Rule } from './scenes/ControlScene';
import { DoorScene } from './scenes/DoorScene';
import { EndingScene } from './scenes/EndingScene';
import { PostsScene } from './scenes/PostsScene';
import { VolumeScene } from './scenes/VolumeScene';
import { WritingScene, type Place } from './scenes/WritingScene';

/** What the screen is showing that is not a setting: an answer still missing its role, or what was touched last. */
export type View = { answer?: string; touched?: string };

export interface StepProps {
  config: GuildConfig;
  settings: GuildSettings;
  set: (patch: Partial<GuildConfig>) => void;
  view: View;
  setView: (view: View) => void;
}

export interface SetupStep {
  id: string;
  /** In the progress bar and the summary. */
  name: string;
  question: string;
  intro: string;
  fields: (keyof GuildConfig)[];
  Form: (props: StepProps) => ReactNode;
  Scene: (props: StepProps) => ReactNode;
  /** What the picture shows, in words. */
  caption: (props: StepProps) => string;
  summary: (props: Pick<StepProps, 'config' | 'settings'>) => string;
}

const minutes = (config: GuildConfig) => Number((config.afkTimeout / 60000).toFixed(1));
const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
const roleName = (settings: GuildSettings, id: string | null, stored: string | null) => settings.roles.find((role) => role.id === id)?.name ?? stored ?? 'a role that is gone';
const channelName = (settings: GuildSettings, id: string | null | undefined, stored?: string | null) => settings.textChannels.find((channel) => channel.id === id)?.name ?? stored ?? 'a deleted channel';
const roleOptions = (settings: GuildSettings) => settings.roles.map((role) => ({ value: role.id, label: role.name }));
const channelOptions = (settings: GuildSettings) => settings.textChannels.map((channel) => ({ value: channel.id, label: `#${channel.name}` }));

function RolePicker({ label, value, fallback, settings, onChange }: { label: string; value: string | null; fallback: string; settings: GuildSettings; onChange: (id: string) => void }) {
  if (!settings.roles.length) {
    return <p className="text-xs leading-relaxed text-text-secondary">This server has no roles yet. Create one in Discord under Server Settings, then come back to this screen.</p>;
  }
  return (
    <Field label={label} help={value ? undefined : fallback}>
      <Select ariaLabel={label} value={value ?? ''} placeholder="Pick a role" onChange={onChange} options={roleOptions(settings)} className="w-full" />
    </Field>
  );
}

// Who runs the music

const wantsDj = ({ config, view }: StepProps) => (view.answer ? view.answer === 'dj' : Boolean(config.djRoleId));
function ruleOf(props: StepProps): Rule {
  if (!wantsDj(props)) return 'everyone';
  if (props.view.touched !== 'away') return 'votes';
  return props.config.openWithoutDJ ? 'dj-away-open' : 'dj-away-votes';
}

const control: SetupStep = {
  id: 'control',
  name: 'Control',
  question: 'Who controls the music?',
  intro: 'Anybody in the voice channel can add songs either way. This is about pausing, skipping and the volume.',
  fields: ['djRoleId', 'voteSkipPercent', 'openWithoutDJ'],
  Form: (props) => {
    const { config, settings, set, setView } = props;
    return (
      <Choices
        name="control"
        legend="Who controls the music?"
        value={wantsDj(props) ? 'dj' : 'everyone'}
        onChange={(answer) => {
          setView({ answer });
          set({ djRoleId: answer === 'everyone' ? null : settings.roles.find((role) => /\bdj\b/i.test(role.name))?.id ?? null });
        }}
        options={[
          { value: 'everyone', label: 'Everybody listening', desc: 'One press is enough, whoever makes it.' },
          { value: 'dj', label: 'People with a DJ role', desc: 'Everybody else can still ask for a skip, and it goes to a vote.' },
        ]}
        details={{
          dj: (
            <>
              <RolePicker label="DJ role" value={config.djRoleId} fallback="Until a role is picked, everybody keeps control." settings={settings} onChange={(id) => { set({ djRoleId: id }); setView({ answer: 'dj' }); }} />
              <Field label="Listeners who have to agree on a skip" value={`${Math.round(config.voteSkipPercent * 100)}%`}>
                <input
                  type="range" min={10} max={100} step={5}
                  aria-label="Listeners who have to agree on a skip"
                  aria-valuetext={`${Math.round(config.voteSkipPercent * 100)}%`}
                  value={Math.round(config.voteSkipPercent * 100)}
                  onChange={(event) => { set({ voteSkipPercent: Number(event.target.value) / 100 }); setView({ answer: 'dj' }); }}
                  className={rangeClass}
                />
              </Field>
              <div className="flex items-center justify-between gap-4">
                <p className="text-[13px] font-medium text-text-primary">With no DJ in the channel, everybody has control</p>
                <span className="flex shrink-0"><ToggleSwitch label="With no DJ in the channel, everybody has control" checked={config.openWithoutDJ} onChange={(value) => { set({ openWithoutDJ: value }); setView({ answer: 'dj', touched: 'away' }); }} /></span>
              </div>
            </>
          ),
        }}
      />
    );
  },
  Scene: (props) => <ControlScene rule={ruleOf(props)} share={props.config.voteSkipPercent} />,
  caption: (props) => {
    const needed = votesNeeded(props.config.voteSkipPercent, 5);
    return {
      everyone: 'One listener presses skip and the next song starts.',
      votes: `With five people listening, a skip takes ${plural(needed, 'vote', 'votes')}. A DJ skips straight away.`,
      'dj-away-open': 'The DJ steps out, and from then on any listener can skip.',
      'dj-away-votes': 'The DJ steps out, and a skip still goes to a vote.',
    }[ruleOf(props)];
  },
  summary: ({ config, settings }) => (config.djRoleId
    ? `${roleName(settings, config.djRoleId, config.djRoleName)}. Others need ${Math.round(config.voteSkipPercent * 100)}% of the votes to skip`
    : 'Everybody listening'),
};

// Where Bread writes

const placeOf = ({ config, view }: StepProps): Place => {
  if (config.playerTextChannelId === 'disabled') return 'nowhere';
  return config.playerTextChannelId || view.answer === 'chosen' ? 'chosen' : 'asked';
};

const messages: SetupStep = {
  id: 'messages',
  name: 'Player message',
  question: 'Where should Bread show what is playing?',
  intro: 'It is one message with the current song and buttons to pause, skip and more. It updates itself instead of filling the chat.',
  fields: ['playerTextChannelId'],
  Form: (props) => {
    const { config, settings, set, setView } = props;
    const place = placeOf(props);
    return (
      <Choices
        name="messages"
        legend="Where should Bread show what is playing?"
        value={place}
        onChange={(answer) => {
          setView({ answer });
          if (answer === 'asked') set({ playerTextChannelId: null });
          else if (answer === 'nowhere') set({ playerTextChannelId: 'disabled' });
          else set({ playerTextChannelId: settings.textChannels.find((channel) => /music|song|bot/i.test(channel.name))?.id ?? null });
        }}
        options={[
          { value: 'asked', label: 'Where somebody asks for a song', desc: 'The message shows up in the channel the command was used in.' },
          { value: 'chosen', label: 'Always in one channel', desc: 'Good when music has a channel of its own.' },
          { value: 'nowhere', label: 'Nowhere', desc: 'No message at all. Commands, the Activity and this dashboard still work.' },
        ]}
        details={{
          chosen: settings.textChannels.length ? (
            <Field label="Channel" help={config.playerTextChannelId ? undefined : 'Until a channel is picked, the message goes where the command was used.'}>
              <Select ariaLabel="Player message channel" value={config.playerTextChannelId ?? ''} placeholder="Pick a channel" onChange={(id) => { set({ playerTextChannelId: id }); setView({ answer: 'chosen' }); }} options={channelOptions(settings)} className="w-full" />
            </Field>
          ) : <p className="text-xs leading-relaxed text-text-secondary">Bread cannot see any text channels here. Check its permissions in Discord.</p>,
        }}
      />
    );
  },
  Scene: (props) => {
    const { config, settings } = props;
    const place = placeOf(props);
    const chosen = place === 'chosen' && config.playerTextChannelId ? channelName(settings, config.playerTextChannelId, config.playerTextChannelName) : null;
    const others = [...settings.textChannels.map((channel) => channel.name), 'general', 'music', 'memes'].filter((name, index, all) => name !== chosen && all.indexOf(name) === index);
    const names = chosen ? [others[0], chosen, others[1]] : others.slice(0, 3);
    return <WritingScene place={place} names={names} chosen={1} />;
  },
  caption: (props) => {
    const { config, settings } = props;
    const place = placeOf(props);
    if (place === 'asked') return 'Somebody types /play, and the message appears right under it.';
    if (place === 'nowhere') return 'Somebody types /play. The music starts and the chat stays quiet.';
    return config.playerTextChannelId
      ? `Wherever somebody types /play, the message goes to #${channelName(settings, config.playerTextChannelId, config.playerTextChannelName)}.`
      : 'Wherever somebody types /play, the message goes to the channel you pick.';
  },
  summary: ({ config, settings }) => (config.playerTextChannelId === 'disabled'
    ? 'No player message'
    : config.playerTextChannelId ? `Always in #${channelName(settings, config.playerTextChannelId, config.playerTextChannelName)}` : 'In the channel where somebody asks'),
};

// When the queue ends

const queue: SetupStep = {
  id: 'queue',
  name: 'After the queue',
  question: 'What happens when the queue runs out?',
  intro: 'Somebody forgets to add the next song. It happens every evening.',
  fields: ['autoplay', 'stayInChannel', 'afkTimeout'],
  Form: ({ config, set }) => (
    <div className="space-y-5">
      <Choices
        name="autoplay"
        legend="The music"
        showLegend
        value={config.autoplay ? 'on' : 'off'}
        onChange={(value) => set({ autoplay: value === 'on' })}
        options={[
          { value: 'on', label: 'Keeps going', desc: 'Autoplay picks similar songs until somebody adds one.' },
          { value: 'off', label: 'Stops', desc: 'Nothing plays until somebody asks for it.' },
        ]}
      />
      <Choices
        name="stay"
        legend="Bread"
        showLegend
        value={config.stayInChannel ? 'stay' : 'leave'}
        onChange={(value) => set({ stayInChannel: value === 'stay' })}
        options={[
          { value: 'leave', label: 'Leaves after a while', desc: 'When it has been quiet for some time, or 30 seconds after everybody left.' },
          { value: 'stay', label: 'Stays in the channel, 24/7', desc: 'Until somebody tells it to leave.' },
        ]}
        details={{
          leave: (
            <Field label="Silence before it leaves" value={`${minutes(config)} min`}>
              <input type="range" min={1} max={30} step={0.5} aria-label="Silence before it leaves, in minutes" value={minutes(config)} onChange={(event) => set({ afkTimeout: Number(event.target.value) * 60000 })} className={rangeClass} />
            </Field>
          ),
        }}
      />
    </div>
  ),
  Scene: ({ config }) => <EndingScene autoplay={config.autoplay} stay={config.stayInChannel} minutes={minutes(config)} />,
  caption: ({ config }) => {
    if (config.autoplay) return config.stayInChannel
      ? 'Similar songs keep rolling in, and Bread plays on even when the room is empty.'
      : 'Similar songs keep rolling in. Once everybody has left, Bread follows 30 seconds later.';
    return config.stayInChannel
      ? 'The last song ends and Bread waits in the channel for the next one.'
      : `The last song ends. After ${plural(minutes(config), 'quiet minute', 'quiet minutes')} Bread leaves.`;
  },
  summary: ({ config }) => `${config.autoplay ? 'Similar songs keep playing' : 'The music stops'}, Bread ${config.stayInChannel ? 'stays 24/7' : `leaves after ${minutes(config)} min of silence`}`,
};

// Volume

const LIMITS: Choice[] = [
  { value: '100', label: '100%', desc: 'Songs never get louder than they were recorded.' },
  { value: '150', label: '150%', desc: 'Room to push quiet recordings.' },
  { value: '200', label: '200%', desc: 'Loud, and some songs will crackle.' },
];

const volume: SetupStep = {
  id: 'volume',
  name: 'Volume',
  question: 'How loud can it get?',
  intro: 'Bread starts at one level every time it joins. The limit is as far as anybody can turn it up.',
  fields: ['defaultVolume', 'maxVolume'],
  Form: ({ config, settings, set }) => {
    const own = settings.config.maxVolume;
    const limits = LIMITS.some((limit) => Number(limit.value) === own)
      ? LIMITS
      : [...LIMITS, { value: String(own), label: `${own}%`, desc: 'The limit this server has now.' }].sort((a, b) => Number(a.value) - Number(b.value));
    const loudest = Math.min(100, config.maxVolume);
    const start = Math.min(config.defaultVolume, loudest);
    return (
      <div className="space-y-5">
        <div className="rounded-lg border border-border bg-bg-card px-3.5 py-3.5">
          <Field label="Starting volume" value={`${start}%`}>
            <input type="range" min={0} max={loudest} step={5} aria-label="Starting volume" aria-valuetext={`${start}%`} value={start} onChange={(event) => set({ defaultVolume: Number(event.target.value) })} className={rangeClass} />
          </Field>
        </div>
        <Choices name="limit" legend="Limit" showLegend value={String(config.maxVolume)} onChange={(value) => set({ maxVolume: Number(value) })} options={limits} />
      </div>
    );
  },
  Scene: ({ config }) => <VolumeScene start={config.defaultVolume} limit={config.maxVolume} />,
  caption: ({ config }) => {
    const start = Math.min(config.defaultVolume, config.maxVolume);
    if (config.maxVolume > 150) return `Bread starts at ${start}%. At ${config.maxVolume}% it shakes the crumbs off.`;
    return `Bread starts at ${start}%. Somebody pushes it up, and at ${config.maxVolume}% it will not go any further.`;
  },
  summary: ({ config }) => `Starts at ${Math.min(config.defaultVolume, config.maxVolume)}%, never above ${config.maxVolume}%`,
};

// Posts

const posts: SetupStep = {
  id: 'posts',
  name: 'Posts',
  question: 'Should Bread post anything on its own?',
  intro: 'Two small things people like to read. Both are optional, and neither pings anybody.',
  fields: ['recapChannelId', 'townChannelId'],
  Form: ({ config, settings, set }) => {
    const options = [{ value: '', label: 'Off' }, ...channelOptions(settings)];
    return (
      <div className="space-y-2">
        <div className="rounded-lg border border-border bg-bg-card px-3.5 py-3.5">
          <Field label="Monthly recap" help="A card with the songs and artists the server played most, on the 1st of every month.">
            <Select ariaLabel="Monthly recap channel" value={config.recapChannelId ?? ''} onChange={(id) => set({ recapChannelId: id || null })} options={options} className="w-full" />
          </Field>
        </div>
        {settings.config.townChannelId !== undefined && (
          <div className="rounded-lg border border-border bg-bg-card px-3.5 py-3.5">
            <Field label="The Daily Crumb" help="The town paper for those who play the bread games. A weekend auction and pranks come to the same channel. A few posts a day.">
              <Select ariaLabel="The Daily Crumb channel" value={config.townChannelId ?? ''} onChange={(id) => set({ townChannelId: id || null })} options={options} className="w-full" />
            </Field>
          </div>
        )}
      </div>
    );
  },
  Scene: ({ config, settings }) => (
    <PostsScene
      recap={config.recapChannelId ? channelName(settings, config.recapChannelId, config.recapChannelName) : null}
      town={config.townChannelId ? channelName(settings, config.townChannelId, config.townChannelName) : null}
    />
  ),
  caption: ({ config, settings }) => {
    const recap = config.recapChannelId && `On the 1st the recap lands in #${channelName(settings, config.recapChannelId, config.recapChannelName)}.`;
    const town = config.townChannelId && `The paper lands in #${channelName(settings, config.townChannelId, config.townChannelName)} when there is news.`;
    return [recap, town].filter(Boolean).join(' ') || 'Both are off, so a new month starts and nothing gets posted.';
  },
  summary: ({ config, settings }) => [
    config.recapChannelId && `Recap in #${channelName(settings, config.recapChannelId, config.recapChannelName)}`,
    config.townChannelId && `The Daily Crumb in #${channelName(settings, config.townChannelId, config.townChannelName)}`,
  ].filter(Boolean).join(', ') || 'Nothing on its own',
};

// The dashboard

const access: SetupStep = {
  id: 'access',
  name: 'Dashboard',
  question: 'Who can open this dashboard?',
  intro: 'They get the player, the queue and the listening stats. Settings stay with administrators.',
  fields: ['dashboardAccess', 'modRoleId'],
  Form: ({ config, settings, set }) => (
    <Choices
      name="access"
      legend="Who can open this dashboard?"
      value={config.dashboardAccess}
      onChange={(value) => set({
        dashboardAccess: value as GuildConfig['dashboardAccess'],
        ...(value === 'mod' && !config.modRoleId ? { modRoleId: settings.roles.find((role) => /\bmod(erator)?s?\b/i.test(role.name))?.id ?? null } : {}),
      })}
      options={[
        { value: 'admin', label: 'Administrators', desc: 'People who can manage the server in Discord.' },
        { value: 'mod', label: 'Administrators and moderators', desc: 'You say which role the moderators have.' },
        { value: 'members', label: 'Every member', desc: 'Anybody on the server can look in.' },
      ]}
      details={{
        mod: <RolePicker label="Moderator role" value={config.modRoleId} fallback="Until a role is picked, only administrators get in." settings={settings} onChange={(id) => set({ modRoleId: id })} />,
      }}
    />
  ),
  Scene: ({ config }) => <DoorScene entry={config.dashboardAccess} />,
  caption: ({ config }) => ({
    admin: 'The admin walks in. For everybody else the door stays shut.',
    mod: 'Admins and mods walk in. For members the door stays shut.',
    members: 'The door opens for everybody.',
  }[config.dashboardAccess]),
  summary: ({ config, settings }) => ({
    admin: 'Administrators',
    mod: config.modRoleId ? `Administrators and ${roleName(settings, config.modRoleId, config.modRoleName)}` : 'Administrators, no moderator role picked yet',
    members: 'Every member',
  }[config.dashboardAccess]),
};

export const SETUP_STEPS: SetupStep[] = [control, messages, queue, volume, posts, access];
