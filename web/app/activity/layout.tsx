import type { Viewport } from 'next';

// Declared before any style loads, so nothing the browser has yet to paint shows up white inside Discord.
export const viewport: Viewport = { colorScheme: 'dark' };

export default function ActivityLayout({ children }: { children: React.ReactNode }) {
  return children;
}
