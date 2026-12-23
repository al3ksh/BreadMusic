// Breads handed to a Discord account rather than won: the bot says which when the Activity signs in.
// They are kept on the device too, so the game on an outage screen still has them.

const GIFTS_KEY = 'bread-activity-runner-gifts';
const SEEN_KEY = 'bread-activity-runner-gifts-seen';

// Storage can be blocked inside the Discord iframe; then these last for the session.
const held = new Map<string, string[]>();

function read(key: string): string[] {
  const kept = held.get(key);
  if (kept) return kept;
  try {
    const stored = JSON.parse(window.localStorage.getItem(key) ?? '[]');
    return Array.isArray(stored) ? stored.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

function write(key: string, ids: string[]) {
  held.set(key, ids);
  try {
    window.localStorage.setItem(key, JSON.stringify(ids));
  } catch {
    // Held above.
  }
}

/** The bot's word is final: what it no longer lists is gone, say on someone else's account. */
export function keepGifts(ids: unknown) {
  if (Array.isArray(ids)) write(GIFTS_KEY, ids.filter((id) => typeof id === 'string'));
}

export function readGifts() {
  return read(GIFTS_KEY);
}

/** Gifts that arrived since the shelf was last looked at. */
export function newGifts() {
  const seen = read(SEEN_KEY);
  return readGifts().filter((id) => !seen.includes(id));
}

export function seeGifts() {
  write(SEEN_KEY, readGifts());
}
