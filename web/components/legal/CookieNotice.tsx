'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import styles from './cookie.module.css';

const CONSENT_KEY = 'bread_cookie_notice_v1';
const EATEN_MS = 820; // three bites and the fade in cookie.module.css

export function CookieNotice() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [eaten, setEaten] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const isActivityFrame = Boolean(params.get('frame_id') && params.get('instance_id') && params.get('platform'));
    if (isActivityFrame || pathname?.startsWith('/activity')) {
      setOpen(false);
      return;
    }

    try {
      const consent = window.localStorage.getItem(CONSENT_KEY);
      setOpen(!consent);
    } catch {
      setOpen(true);
    }
  }, [pathname]);

  const accept = () => {
    try {
      window.localStorage.setItem(CONSENT_KEY, 'accepted');
    } catch {
      // Ignore storage failures and just hide the banner in memory.
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) setOpen(false);
    else setEaten(true);
  };

  useEffect(() => {
    if (!eaten) return;
    const timeout = window.setTimeout(() => setOpen(false), EATEN_MS);
    return () => window.clearTimeout(timeout);
  }, [eaten]);

  if (!open || pathname?.startsWith('/activity')) return null;

  return (
    <aside className={`${styles.notice} ${eaten ? styles.eaten : ''}`} aria-label="Cookie notice">
      <svg className={styles.cookie} viewBox="0 0 50 50" aria-hidden="true">
        <mask id="cookie-bites">
          <rect width="50" height="50" fill="#fff" />
          <circle className={styles.bite} cx="43" cy="9" r="11" />
          <circle className={styles.bite} cx="29" cy="15" r="12" />
          <circle className={styles.bite} cx="41" cy="29" r="13" />
        </mask>
        <g mask="url(#cookie-bites)">
          <circle cx="25" cy="25" r="22" fill="#c9762c" />
          <circle cx="24" cy="24" r="20" fill="#f0ad5a" />
          <g fill="#5d2f14"><circle cx="16" cy="17" r="3.4" /><circle cx="29" cy="13" r="2.6" /><circle cx="35" cy="24" r="3.4" /><circle cx="22" cy="28" r="2.8" /><circle cx="13" cy="31" r="2.4" /><circle cx="30" cy="36" r="3.2" /></g>
        </g>
      </svg>
      <div>
        <p className={styles.title}>One cookie, for signing in</p>
        <p className={styles.text}>It remembers you on the dashboard. No ads, no tracking.</p>
      </div>
      <nav className={styles.links} aria-label="Legal">
        <a href="/cookies">Cookies</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a>
      </nav>
      <button type="button" className={styles.accept} onClick={accept}>Got it</button>
    </aside>
  );
}
