import type { Metadata } from 'next';
import { LandingPreview } from '@/components/landing-preview/LandingPreview';
import { landingDemoConfig } from '@/lib/landing-demo-server';

// The demo's settings come from the environment of the running server, not of the build.
export const dynamic = 'force-dynamic';

export function generateMetadata(): Metadata {
  const { origin } = landingDemoConfig();
  const title = 'Bread - Music for your Discord';
  const description = 'A shared player, live lyrics, radio and autoplay that learns. Try Bread Activity, slash commands and Arcade.';
  return {
    title, description, alternates: { canonical: origin || '/' },
    openGraph: { title, description, type: 'website', url: origin || undefined, images: [{ url: `${origin}/assets/landing-preview/share.jpg`, width: 1200, height: 630, alt: 'Bread: a slice of toast with a play button under the night sky. Music for your Discord.' }] },
    twitter: { card: 'summary_large_image', title, description, images: [`${origin}/assets/landing-preview/share.jpg`] },
  };
}

// Discord opens the Activity at this address too. next.config.mjs sends those visits to /activity.
export default function Home() {
  return <LandingPreview liveSearch={landingDemoConfig().liveSearch} />;
}
