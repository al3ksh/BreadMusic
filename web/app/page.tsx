import type { Metadata } from 'next';
import { LandingPreview } from '@/components/landing-preview/LandingPreview';
import { landingDemoConfig } from '@/lib/landing-demo-server';
import ActivityPage from './activity/page';

type HomeProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ searchParams }: HomeProps): Promise<Metadata> {
  const params = await searchParams;
  if (params.frame_id && params.instance_id && params.platform) return { title: 'Bread Activity', robots: { index: false, follow: false } };
  const { origin } = landingDemoConfig();
  const title = 'Bread - Music for your Discord';
  const description = 'A shared player, live lyrics, radio and autoplay that learns. Try Bread Activity, slash commands and Arcade.';
  return {
    title, description, alternates: { canonical: origin || '/' },
    openGraph: { title, description, type: 'website', url: origin || undefined, images: [{ url: `${origin}/assets/landing-preview/share.jpg`, width: 1200, height: 630, alt: 'Bread: a slice of toast with a play button under the night sky. Music for your Discord.' }] },
    twitter: { card: 'summary_large_image', title, description, images: [`${origin}/assets/landing-preview/share.jpg`] },
  };
}

export default async function Home({ searchParams }: HomeProps) {
  const params = await searchParams;
  const isActivityRequest = Boolean(params.frame_id && params.instance_id && params.platform);

  if (isActivityRequest) return <ActivityPage />;

  return <LandingPreview liveSearch={landingDemoConfig().liveSearch} />;
}
