'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ArrowDown, ArrowUpRight, BookOpenText, Expand, Github, Headphones, LayoutDashboard, ListMusic, Menu, Monitor, Plus, X } from 'lucide-react';
import dynamic from 'next/dynamic';
import { AddToDiscordModal } from '@/components/landing/AddToDiscordModal';
import { CommandDemo } from './CommandDemo';
import { ArcadeCarousel } from './ArcadeCarousel';
import { BreadSky } from './BreadSky';
import { ScreenshotGallery } from './ScreenshotGallery';
import { useGallerySwipe } from './useGallerySwipe';
import { asset } from './demo';
import { QueueScene } from './QueueScene';
import { StaffScene } from './StaffScene';
import { LyricsScene } from './night/LyricsScene';
import { MotionSwitch } from './night/MotionSwitch';
import { NightSky } from './night/NightSky';
import { PixelText } from './night/PixelText';
import { SweepScene } from './night/SweepScene';
import { Toaster } from './night/Toaster';
import { Town } from './night/Town';
import night from './night/night.module.css';
import styles from './preview.module.css';

const BreakfastGame = dynamic(() => import('./BreakfastGame').then(module => module.BreakfastGame), { ssr: false });

const views = [
  { id: 'activity', label: 'Activity', icon: Headphones, file: 'activity.png', mobile: 'activity-phone.png', title: 'Music, together in Discord.', description: 'Find tracks, follow live lyrics and control playback from your voice channel.' },
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, file: 'dashboard.png', mobile: 'dashboard-phone.png', title: 'The player, in your browser.', description: 'See what is playing, line up what comes next and set the volume and sound from your desk or phone.' },
  { id: 'queue', label: 'Queue', icon: ListMusic, file: 'activity-queue.png', mobile: 'activity-queue-phone.png', title: 'A queue everyone can shape.', description: 'Add tracks together, drag them into order and vote to skip. DJ permissions stay in your hands.' },
  { id: 'lyrics', label: 'Lyrics', icon: BookOpenText, file: 'lyrics.png', mobile: 'lyrics-phone.png', title: 'Lyrics that stay with the room.', description: 'Follow synced lines in the drawer or switch to a focused karaoke view without leaving Activity.' },
];
const faqs = [
  ['Do I need to know the commands?', 'No. Open Activity in your Discord voice channel or use the web dashboard to search, queue and control playback. Slash commands are there when you want them.'],
  ['What can I play?', 'Search for tracks, paste supported music links or upload an audio file. Bread supports YouTube and SoundCloud playback, with Spotify links resolved to a playable source, and live radio stations through /radio. Availability depends on the source.'],
  ['Who can control the music?', 'You choose the control policy for your server. DJ roles, Activity permissions, vote skip and volume limits keep control with the right people.'],
  ['Is this a live connection to my server?', 'No. Search returns real YouTube and SoundCloud metadata, but the player is silent and its queue stays in this browser tab. The preview does not connect to Discord or change any server. Screenshots, stats images and Arcade rounds use sample data.'],
  ['Can I self-host Bread?', 'Yes. Bread is open source under AGPL-3.0. The GitHub repository includes the source code and setup documentation.'],
];

export function LandingPreview({ preview = false, liveSearch = false }: { preview?: boolean; liveSearch?: boolean }) {
  const currentYear = new Date().getFullYear();
  const [view, setView] = useState(0);
  const [mobileNav, setMobileNav] = useState(false);
  const [modal, setModal] = useState<'screen' | 'invite' | 'game' | null>(null);
  const [galleryIndex, setGalleryIndex] = useState(0);
  const navRef = useRef<HTMLElement>(null);
  const menuRef = useRef<HTMLButtonElement>(null);
  const playgroundRef = useRef<HTMLElement>(null);
  const [playgroundSeen, setPlaygroundSeen] = useState(false);
  const selected = views[view];
  const showcaseSwipe = useGallerySwipe(direction => setView(value => (value + direction + views.length) % views.length));
  const openGallery = (index: number) => {
    setGalleryIndex(index);
    setModal('screen');
  };
  const stepGallery = (direction: number) => setGalleryIndex(index => (index + direction + views.length) % views.length);
  useEffect(() => {
    const section = playgroundRef.current;
    if (!section) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setPlaygroundSeen(true);
      observer.disconnect();
    }, { rootMargin: '0px 0px -120px 0px' });
    observer.observe(section);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!mobileNav) return;
    const outside = (event: Event) => { if (!navRef.current?.contains(event.target as Node)) setMobileNav(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { setMobileNav(false); menuRef.current?.focus(); } };
    const wide = matchMedia('(min-width: 951px)');
    const resize = () => { if (wide.matches) setMobileNav(false); };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', escape);
    wide.addEventListener('change', resize);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('focusin', outside); document.removeEventListener('keydown', escape); wide.removeEventListener('change', resize); };
  }, [mobileNav]);

  return (
    <main className={styles.page}>
      <NightSky />
      <a className={styles.skipLink} href="#main-content">Skip to content</a>
      <header ref={navRef} className={styles.nav}>
        <div className={styles.navInner}>
          <a href="#main-content" className={styles.brand}><img src="/assets/breadicon.png?v=4" width={34} height={34} alt="" /><span>Bread</span></a>
          <nav id="landing-navigation" aria-label="Main navigation" className={`${styles.navLinks} ${mobileNav ? styles.navOpen : ''}`}>
            <a href="#inside-bread" onClick={() => setMobileNav(false)}>Experience</a>
            <a href="#playground" onClick={() => setMobileNav(false)}>Try Bread</a>
            <a href="#arcade" onClick={() => setMobileNav(false)}>Arcade</a>
            <a className={styles.mobileDashboard} href={preview ? 'https://breadmusic.aleksh.xyz/dashboard' : '/dashboard'} target={preview ? '_blank' : undefined} rel={preview ? 'noreferrer' : undefined}>Dashboard <ArrowUpRight size={12} /></a>
            <a href="https://github.com/al3ksh/BreadMusic" target="_blank" rel="noreferrer">Source <ArrowUpRight size={12} /></a>
          </nav>
          <div className={styles.navActions}><a className={styles.dashboardLink} href={preview ? 'https://breadmusic.aleksh.xyz/dashboard' : '/dashboard'} target={preview ? '_blank' : undefined} rel={preview ? 'noreferrer' : undefined}>Dashboard <ArrowUpRight size={14} /></a><button type="button" className={styles.navAdd} onClick={() => { setMobileNav(false); setModal('invite'); }}><Plus size={16} /><span>Add to Discord</span></button><button ref={menuRef} type="button" className={styles.mobileMenu} aria-label="Toggle navigation" aria-controls="landing-navigation" aria-expanded={mobileNav} onClick={() => setMobileNav(!mobileNav)}><Menu size={22} /><X size={22} /></button></div>
        </div>
      </header>

      <div className={styles.introScene}>
      <BreadSky />
      <section className={night.hero} id="main-content" data-scene="hero">
        <h1>Bread</h1>
        <p className={night.heroLine}>Music for your Discord.</p>
        <p className={night.heroMore}>One player for the whole voice channel. Everyone adds songs, everyone sees the lyrics, nobody has to be the DJ.</p>
        <div className={night.heroActions}><button type="button" className={styles.primary} onClick={() => setModal('invite')}><Plus size={18} />Add to Discord</button><a className={`${styles.secondary} ${styles.tryBreadCue}`} href="#playground">Try Bread <ArrowDown size={16} /></a></div>
        <MotionSwitch className={night.heroFoot} />
      </section>

      <div className={styles.sourceBand}><span>Bring your music.</span><div><b>YouTube</b><b>Spotify</b><b>SoundCloud</b><b>Radio</b><b>Local audio</b></div><span>Keep your people.</span></div>

      <section id="inside-bread" data-scene="show" className={`${styles.section} ${styles.productSection}`}>
        <div className={styles.sectionTop}><h2>It opens right in the call.</h2><p>Start the Activity and the whole channel looks at the same player. Rather have it in a browser tab? The dashboard does that too.</p></div>
        <div className={styles.showcaseToolbar}>
          <div role="tablist" aria-label="Explore Bread" className={`${styles.tabs} ${styles.showcaseTabs}`} style={{ '--view-index': view, '--tab-count': views.length } as CSSProperties}>{views.map((item, index) => <button type="button" key={item.id} role="tab" id={`tab-${item.id}`} aria-controls="product-panel" aria-selected={index === view} tabIndex={index === view ? 0 : -1} onClick={() => setView(index)} onKeyDown={(event) => {
            if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
            event.preventDefault(); const next = event.key === 'Home' ? 0 : event.key === 'End' ? views.length - 1 : (view + (event.key === 'ArrowRight' ? 1 : -1) + views.length) % views.length;
            setView(next); document.getElementById(`tab-${views[next].id}`)?.focus();
          }}><item.icon size={18} /><span>{item.label}</span></button>)}</div>
          <span className={styles.exampleLabel}>Actual interface / sample session</span>
        </div>
        <div role="tabpanel" id="product-panel" aria-labelledby={`tab-${selected.id}`} className={styles.showcase}>
          <button type="button" className={styles.screenButton} {...showcaseSwipe} onClick={() => openGallery(view)} aria-label={`Expand ${selected.label} screenshot`}><picture key={selected.file}><source media="(max-width: 620px)" srcSet={asset(selected.mobile)} /><img draggable={false} src={asset(selected.file)} alt={`Bread ${selected.label}: ${selected.description}`} loading="lazy" /></picture><span className={styles.expand}><Expand size={18} /></span></button>
          <div key={selected.id} className={styles.screenCaption}><h3>{selected.title}</h3><p>{selected.description}</p></div>
        </div>
      </section>

      <QueueScene />
      <LyricsScene />
      <StaffScene />
      </div>

      <section ref={playgroundRef} className={styles.playgroundBand} id="playground" data-scene="try" data-solid data-highlight={playgroundSeen}><div className={styles.section}>
        <div className={styles.sectionTop}><h2>Try Bread.</h2><p>Slash commands or Activity.<br />{liveSearch ? 'Real search. Your own demo queue.' : 'Sample tracks. Your own demo queue.'}</p></div>
        <CommandDemo />
      </div></section>

      <SweepScene onPlay={() => setModal('game')} />

      <section className={night.after} id="arcade" data-scene="arcade">
        <div className={night.afterTop}>
          <div className={night.screen}><ArcadeCarousel /></div>
          <div className={night.afterCopy}><h2><PixelText>Bread Arcade</PixelText></h2><p>Blackjack, slots, roulette, coinflip and head-to-head RPS. Bet your server&apos;s Bread balance, or play for nothing but the bragging.</p><a href="#playground" className={styles.textLink}>Try /slots <ArrowUpRight size={17} /></a></div>
        </div>
        <Town />
      </section>

      <section className={`${styles.section} ${styles.faq}`} id="questions" data-scene="questions" data-solid><h2>Questions &amp; answers.</h2><div>{faqs.map(([question, answer]) => <details key={question}><summary>{question}<Plus size={18} /></summary><p>{question === 'Is this a live connection to my server?' ? `${liveSearch ? 'Search returns real YouTube and SoundCloud metadata.' : 'The demo uses a small sample catalogue.'} The player is silent and its queue stays in this browser tab. It does not connect to Discord or change any server. Screenshots, stats images and Arcade rounds use sample data.` : answer}</p></details>)}</div></section>

      <section className={night.dawn} data-scene="dawn"><h2>Bring Bread home.</h2><div className={night.dawnActions}><button type="button" className={styles.primary} onClick={() => setModal('invite')}><Plus size={18} />Add to Discord</button><a className={styles.textLink} href="https://github.com/al3ksh/BreadMusic" target="_blank" rel="noreferrer"><Github size={17} />Explore the source <ArrowUpRight size={14} /></a></div><Toaster /></section>

      <footer className={styles.footer}><div className={styles.brand}><img src="/assets/breadicon.png?v=4" alt="" width={26} height={26} /><span>Bread</span></div><span>&copy; {currentYear} &middot; Made by <a href="https://aleksh.xyz" target="_blank" rel="noreferrer">aleksh</a></span><nav aria-label="Footer"><a href="/license">AGPL-3.0</a><a href="/privacy">Privacy</a><a href="/cookies">Cookies</a><a href="/terms">Terms</a></nav><MotionSwitch className={styles.footerMotion} />{preview && <span className={styles.previewStamp}><Monitor size={13} /> Local preview</span>}</footer>

      <AddToDiscordModal open={modal === 'invite'} onClose={() => setModal(null)} />
      <ScreenshotGallery open={modal === 'screen'} views={views} index={galleryIndex} step={stepGallery} onClose={() => setModal(null)} />
      {modal === 'game' && <BreakfastGame title="One round." text="Get the toast across town in one piece." onClose={() => setModal(null)} />}
    </main>
  );
}
