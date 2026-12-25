import type { Metadata, Viewport } from 'next';

export const metadata: Metadata = { title: 'Bread Activity', robots: { index: false, follow: false } };

// Declared before any style loads, so nothing the browser has yet to paint shows up white inside Discord.
export const viewport: Viewport = { colorScheme: 'dark' };

export default function ActivityLayout({ children }: { children: React.ReactNode }) {
  return children;
}
