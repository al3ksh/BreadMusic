import { apiFetch, type GuildConfig } from '@/lib/api';

export interface DiscordRole {
  id: string;
  name: string;
  color: string;
}

export interface DiscordChannel {
  id: string;
  name: string;
  type: number;
}

export interface GuildSettings {
  config: GuildConfig;
  /** Without @everyone, which cannot be picked anywhere. */
  roles: DiscordRole[];
  textChannels: DiscordChannel[];
  voiceChannels: DiscordChannel[];
}

export async function loadGuildSettings(guildId: string): Promise<GuildSettings> {
  const [config, roles, channels] = await Promise.all([
    apiFetch<GuildConfig>(`/guilds/${guildId}/config`),
    apiFetch<DiscordRole[]>(`/guilds/${guildId}/roles`),
    apiFetch<DiscordChannel[]>(`/guilds/${guildId}/channels`),
  ]);
  return {
    config,
    roles: (roles || []).filter((role) => role.name !== '@everyone'),
    textChannels: (channels || []).filter((channel) => channel.type === 0 || channel.type === 5),
    voiceChannels: (channels || []).filter((channel) => channel.type === 2 || channel.type === 13),
  };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

export function changedSettings(next: GuildConfig, saved: GuildConfig): Partial<GuildConfig> {
  return Object.fromEntries(Object.entries(next).filter(([key, value]) => !same(value, saved[key as keyof GuildConfig])));
}

/**
 * Sends only the fields that differ, so saving cannot undo a change made elsewhere since the page
 * loaded (autoplay toggled from the player, for one). Returns the settings as the server keeps
 * them, which can differ from what was asked: the default volume never goes above the maximum.
 */
export async function saveGuildSettings(guildId: string, next: GuildConfig, saved: GuildConfig): Promise<GuildConfig> {
  const updates = Object.entries(changedSettings(next, saved));
  if (!updates.length) return next;
  const result = await apiFetch<{ config?: Partial<GuildConfig> }>(`/guilds/${guildId}/config`, {
    method: 'PUT',
    // The API skips a role or voice channel sent as null; an empty string is what clears it.
    body: JSON.stringify(Object.fromEntries(updates.map(([key, value]) => [key, value ?? '']))),
  });
  return { ...next, ...result.config };
}

/** Takes in what the server kept, without touching fields edited while the save was on its way. */
export function mergeSaved(current: GuildConfig, sent: GuildConfig, kept: GuildConfig): GuildConfig {
  return Object.fromEntries(Object.entries(kept).map(([key, value]) => {
    const field = key as keyof GuildConfig;
    return [key, same(current[field], sent[field]) ? value : current[field]];
  })) as unknown as GuildConfig;
}
