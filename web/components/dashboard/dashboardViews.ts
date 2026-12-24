import { Activity, BookOpenText, Coins, History, Library, Play, Settings, Signpost, SlidersHorizontal, Terminal, type LucideIcon } from 'lucide-react';

export type DashboardView = 'settings' | 'setup' | 'status' | 'player' | 'sound' | 'library' | 'history' | 'lyrics' | 'economy' | 'control';

// One place for each guild view's sidebar label, page title, subtitle and icon.
export const dashboardViews: Record<DashboardView, { label: string; title: string; description: string; icon: LucideIcon }> = {
  settings: { label: 'Settings', title: 'Server Settings', description: 'Permissions, volume, playback behaviour and integrations', icon: Settings },
  setup: { label: 'Setup guide', title: 'Set up Bread', description: 'The settings that matter most, one question at a time', icon: Signpost },
  status: { label: 'Status', title: 'Server Status', description: 'Bot health, connections and listening stats', icon: Activity },
  player: { label: 'Player', title: 'Music Player', description: 'Now playing, queue and playback controls', icon: Play },
  sound: { label: 'Sound', title: 'Sound', description: 'Presets, equalizer, speed and pitch for everyone listening', icon: SlidersHorizontal },
  library: { label: 'Library', title: 'Your Library', description: 'Your liked tracks and playlists, the same on every server', icon: Library },
  history: { label: 'History', title: 'Listening History', description: 'Everything played here, ready to queue again', icon: History },
  lyrics: { label: 'Lyrics', title: 'Lyrics', description: 'Synced lyrics for the current track or any song', icon: BookOpenText },
  economy: { label: 'Economy', title: 'Economy', description: 'Bread balances and the server leaderboard', icon: Coins },
  control: { label: 'Control', title: 'Remote Control', description: 'Send messages as Bread and move it between channels', icon: Terminal },
};

export const isDashboardView = (view: string | null): view is DashboardView => Boolean(view && view in dashboardViews);
