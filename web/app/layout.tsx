import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { ToastProvider } from '@/components/ui/ToastProvider';
import { CookieNotice } from '@/components/legal/CookieNotice';

// Served from here: nothing waits for Google, and Discord's frame would not let it through anyway.
const inter = Inter({ subsets: ['latin'], display: 'swap', variable: '--font-inter' });

export const metadata: Metadata = {
  title: 'Bread - Discord Music Bot',
  description: 'A Discord music bot with a shared player, live lyrics, radio and autoplay that learns.',
  icons: [
    { rel: 'icon', url: '/assets/bread-tab.png', type: 'image/png', sizes: '96x96' },
    { rel: 'apple-touch-icon', url: '/assets/breadicon.png?v=4' }
  ],
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <body className="min-h-screen">
        <ToastProvider>
          {children}
          <CookieNotice />
        </ToastProvider>
      </body>
    </html>
  );
}
