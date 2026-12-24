import type { GuildConfig } from '@/lib/api';

export interface SetupProgress {
  step: number;
  /** Picked on a screen but not saved to the server yet. */
  draft: Partial<GuildConfig>;
  /** Screens whose answer was changed, for the summary at the end. */
  changed: string[];
  /** Why the invitation no longer shows. */
  closed?: 'done' | 'dismissed';
}

const EMPTY: SetupProgress = { step: 0, draft: {}, changed: [] };
const keyFor = (guildId: string) => `bread-setup-${guildId}`;

export function readProgress(guildId: string): SetupProgress {
  try {
    const stored = JSON.parse(window.localStorage.getItem(keyFor(guildId)) ?? '{}');
    return {
      ...EMPTY,
      ...stored,
      step: Number.isInteger(stored.step) ? stored.step : 0,
      draft: stored.draft && typeof stored.draft === 'object' ? stored.draft : {},
      changed: Array.isArray(stored.changed) ? stored.changed : [],
    };
  } catch {
    return EMPTY;
  }
}

export function writeProgress(guildId: string, patch: Partial<SetupProgress>) {
  try {
    window.localStorage.setItem(keyFor(guildId), JSON.stringify({ ...readProgress(guildId), ...patch }));
  } catch {
    // Private windows can refuse storage; the guide still works, it just starts from the top next time.
  }
}
