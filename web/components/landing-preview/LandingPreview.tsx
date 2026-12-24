'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ArrowDown, ArrowUpRight, ChartColumn, BookOpenText, Expand, Github, Headphones, LayoutDashboard, ListMusic, Menu, MicVocal, Monitor, Plus, Radio, ShieldCheck, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import { AddToDiscordModal } from '@/components/landing/AddToDiscordModal';
import { CommandDemo } from './CommandDemo';
import { ArcadeCarousel } from './ArcadeCarousel';
import { ScrollToTopNotch } from './ScrollToTopNotch';
import { BreadSky } from './BreadSky';
import { ScreenshotGallery } from './ScreenshotGallery';
import { useGallerySwipe } from './useGallerySwipe';
import { asset } from './demo';
import styles from './preview.module.css';

const heroView = { id: 'activity', label: 'Activity', file: 'activity.png', mobile: 'activity-phone.png', title: 'Music, together in Discord.', description: 'Find tracks, follow live lyrics and control playback from your voice channel.' };
const views = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, file: 'dashboard.png', mobile: 'dashboard-phone.png', title: 'The player, in your browser.', description: 'See what is playing, line up what comes next and set the volume and sound from your desk or phone.' },
  { id: 'queue', label: 'Shared queue', icon: ListMusic, file: 'activity-queue.png', mobile: 'activity-queue-phone.png', title: 'A queue everyone can shape.', description: 'Add tracks together, drag them into order and vote to skip. DJ permissions stay in your hands.' },
  { id: 'lyrics', label: 'Live lyrics', icon: BookOpenText, file: 'lyrics.png', mobile: 'lyrics-phone.png', title: 'Lyrics that stay with the room.', description: 'Follow synced lines in the drawer or switch to a focused karaoke view without leaving Activity.' },
];
const faqs = [
  ['Do I need to know the commands?', 'No. Open Activity in your Discord voice channel or use the web dashboard to search, queue and control playback. Slash commands are there when you want them.'],
  ['What can I play?', 'Search for tracks, paste supported music links or upload an audio file. Bread supports YouTube and SoundCloud playback, with Spotify links resolved to a playable source, and live radio stations through /radio. Availability depends on the source.'],
  ['Who can control the music?', 'You choose the control policy for your server. DJ roles, Activity permissions, vote skip and volume limits keep control with the right people.'],
  ['Is this a live connection to my server?', 'No. Search returns real YouTube and SoundCloud metadata, but the player is silent and its queue stays in this browser tab. The preview does not connect to Discord or change any server. Screenshots, stats images and Arcade rounds use sample data.'],
  ['Can I self-host Bread?', 'Yes. Bread is open source under AGPL-3.0. The GitHub repository includes the source code and setup documentation.'],
];
const galleryViews = [heroView, ...views];

export function LandingPreview({ preview = false, liveSearch = false }: { preview?: boolean; liveSearch?: boolean }) {
  const currentYear = new Date().getFullYear();
  const [view, setView] = useState(0);
  const [mobileNav, setMobileNav] = useState(false);
  const [modal, setModal] = useState<'screen' | 'hero' | 'invite' | null>(null);
  const [galleryIndex, setGalleryIndex] = useState(0);
  const navRef = useRef<HTMLElement>(null);
  const menuRef = useRef<HTMLButtonElement>(null);
  const heroRef = useRef<HTMLElement>(null);
  const [heroRunning, setHeroRunning] = useState(false);
  const playgroundRef = useRef<HTMLElement>(null);
  const [playgroundSeen, setPlaygroundSeen] = useState(false);
  const selected = views[view];
  const showcaseSwipe = useGallerySwipe(direction => setView(value => (value + direction + views.length) % views.length));
  const openGallery = (index: number, kind: 'hero' | 'screen') => {
    setGalleryIndex(index);
    setModal(kind);
  };
  const stepGallery = (direction: number) => setGalleryIndex(index => (index + direction + galleryViews.length) % galleryViews.length);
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
    const hero = heroRef.current;
    if (!hero) return;
    let visible = false;
    const update = () => setHeroRunning(visible && !document.hidden);
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    });
    observer.observe(hero);
    document.addEventListener('visibilitychange', update);
    return () => { observer.disconnect(); document.removeEventListener('visibilitychange', update); };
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
      <section ref={heroRef} className={styles.hero} id="main-content" data-running={heroRunning}>
        <div className={styles.heroText}>
          <h1>Bread<span className={styles.heroWave} aria-hidden="true">{[8, 14, 24, 38, 25, 46, 58, 40, 26, 44, 30, 18, 10].map((height, index) => <i key={index} style={{ '--height': `${height}px`, '--delay': `${index * -.17}s` } as CSSProperties} />)}</span></h1>
          <p>Music for your Discord.</p>
          <span className={styles.heroDescription}>A shared player, live lyrics and a queue everyone can add to.</span>
          <div className={styles.heroActions}><button type="button" className={styles.primary} onClick={() => setModal('invite')}><Plus size={18} />Add to Discord</button><a className={`${styles.secondary} ${styles.tryBreadCue}`} href="#playground">Try Bread <ArrowDown size={16} /></a></div>
        </div>
        <picture><source media="(max-width: 620px) and (max-height: 680px)" srcSet={asset('activity-compact.png')} /><source media="(max-width: 620px)" srcSet={asset('activity-mobile.png')} /><img className={styles.heroScreen} src={asset('activity-hero.png')} alt="Bread Activity playing Instant Crush with artwork and playback status" fetchPriority="high" /></picture>
        <button type="button" className={styles.heroCaption} onClick={() => openGallery(0, 'hero')}><Headphones size={15} /> Bread Activity <span>Inside your voice channel</span><Expand size={14} /></button>
      </section>

      <div className={styles.sourceBand}><span>Bring your music.</span><div><b>YouTube</b><b>Spotify</b><b>SoundCloud</b><b>Radio</b><b>Local audio</b></div><span>Keep your people.</span></div>

      <section id="inside-bread" className={`${styles.section} ${styles.productSection}`}>
        <div className={styles.sectionTop}><h2>Activity and dashboard.</h2><p>Your voice channel or your browser.<br />The same music and shared queue.</p></div>
        <div className={styles.showcaseToolbar}>
          <div role="tablist" aria-label="Explore Bread" className={`${styles.tabs} ${styles.showcaseTabs}`} style={{ '--view-index': view } as CSSProperties}>{views.map((item, index) => <button type="button" key={item.id} role="tab" id={`tab-${item.id}`} aria-controls="product-panel" aria-selected={index === view} tabIndex={index === view ? 0 : -1} onClick={() => setView(index)} onKeyDown={(event) => {
            if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
            event.preventDefault(); const next = event.key === 'Home' ? 0 : event.key === 'End' ? views.length - 1 : (view + (event.key === 'ArrowRight' ? 1 : -1) + views.length) % views.length;
            setView(next); document.getElementById(`tab-${views[next].id}`)?.focus();
          }}><item.icon size={18} /><span>{item.label}</span></button>)}</div>
          <span className={styles.exampleLabel}>Actual interface / sample session</span>
        </div>
        <div role="tabpanel" id="product-panel" aria-labelledby={`tab-${selected.id}`} className={styles.showcase}>
          <button type="button" className={styles.screenButton} {...showcaseSwipe} onClick={() => openGallery(view + 1, 'screen')} aria-label={`Expand ${selected.label} screenshot`}><picture key={selected.file}><source media="(max-width: 620px)" srcSet={asset(selected.mobile)} /><img draggable={false} src={asset(selected.file)} alt={`Bread ${selected.label}: ${selected.description}`} loading="lazy" /></picture><span className={styles.expand}><Expand size={18} /></span></button>
          <div key={selected.id} className={styles.screenCaption}><h3>{selected.title}</h3><p>{selected.description}</p></div>
        </div>
        <div className={styles.featureNotes}>
          <div><Sparkles size={20} /><h3>Autoplay that learns.</h3><p>Keeps the music going when the queue ends. Like or dislike tracks, reroll the pick and see what plays next.</p></div>
          <div><Radio size={20} /><h3>Live radio.</h3><p>Tune in to thousands of stations with /radio and save your favourites for later.</p></div>
          <div><SlidersHorizontal size={20} /><h3>Shape the sound.</h3><p>Presets, an equalizer, speed and pitch in /sound. Save a sound you like and bring it back by name.</p></div>
          <div><MicVocal size={20} /><h3>Lyrics and karaoke.</h3><p>Follow synced lyrics line by line in the Activity, or sing along in karaoke view.</p></div>
          <div><ChartColumn size={20} /><h3>Stats as an image.</h3><p>/stats shows top tracks, how songs were requested, busiest hours and Arcade results.</p></div>
          <div><ShieldCheck size={20} /><h3>You choose who controls it.</h3><p>Set DJ roles, vote skip and volume limits separately for each server.</p></div>
        </div>
      </section>

      </div>
      <section ref={playgroundRef} className={styles.playgroundBand} id="playground" data-highlight={playgroundSeen}><div className={styles.section}>
        <div className={styles.sectionTop}><h2>Try Bread.</h2><p>Slash commands or Activity.<br />{liveSearch ? 'Real search. Your own demo queue.' : 'Sample tracks. Your own demo queue.'}</p></div>
        <CommandDemo />
      </div></section>

      <section className={`${styles.section} ${styles.arcade}`} id="arcade">
        <ArcadeCarousel />
        <div className={styles.arcadeCopy}><h2>Bread Arcade</h2><p>Blackjack, slots, roulette and head-to-head RPS. Play with your server&apos;s Bread balance, or without a bet.</p><a href="#playground" className={styles.textLink}>Try /slots <ArrowUpRight size={17} /></a><div className={styles.gameNames}><span>Blackjack</span><span>Slots</span><span>Roulette</span><span>Coinflip</span><span>RPS</span></div></div>
      </section>

      <section className={`${styles.section} ${styles.faq}`} id="questions"><h2>Questions &amp; answers.</h2><div>{faqs.map(([question, answer]) => <details key={question}><summary>{question}<Plus size={18} /></summary><p>{question === 'Is this a live connection to my server?' ? `${liveSearch ? 'Search returns real YouTube and SoundCloud metadata.' : 'The demo uses a small sample catalogue.'} The player is silent and its queue stays in this browser tab. It does not connect to Discord or change any server. Screenshots, stats images and Arcade rounds use sample data.` : answer}</p></details>)}</div></section>

      <section className={styles.closing}><img src="/assets/breadicon.png?v=4" alt="" width={64} height={64} loading="lazy" /><h2>Bring Bread to your server.</h2><div><button type="button" className={styles.primary} onClick={() => setModal('invite')}><Plus size={18} />Add to Discord</button><a className={styles.textLink} href="https://github.com/al3ksh/BreadMusic" target="_blank" rel="noreferrer"><Github size={17} />Explore the source <ArrowUpRight size={14} /></a></div></section>

      <footer className={styles.footer}><div className={styles.brand}><img src="/assets/breadicon.png?v=4" alt="" width={26} height={26} /><span>Bread</span></div><span>&copy; {currentYear} &middot; Made by <a href="https://aleksh.xyz" target="_blank" rel="noreferrer">aleksh</a></span><nav aria-label="Footer"><a href="/license">AGPL-3.0</a><a href="/privacy">Privacy</a><a href="/cookies">Cookies</a><a href="/terms">Terms</a></nav>{preview && <span className={styles.previewStamp}><Monitor size={13} /> Local preview</span>}</footer>

      <ScrollToTopNotch hidden={modal !== null} />
      <AddToDiscordModal open={modal === 'invite'} onClose={() => setModal(null)} />
      <ScreenshotGallery open={modal === 'screen' || modal === 'hero'} views={galleryViews} index={galleryIndex} step={stepGallery} onClose={() => setModal(null)} />
    </main>
  );
}
