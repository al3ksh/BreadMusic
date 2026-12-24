'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUpRight, Check, Copy, Github, X } from 'lucide-react';
import styles from './invite.module.css';

interface AddToDiscordModalProps {
  open: boolean;
  onClose: () => void;
}

export function AddToDiscordModal({ open, onClose }: AddToDiscordModalProps) {
  const [copied, setCopied] = useState(false);
  const [hops, setHops] = useState(0);
  const [rendered, setRendered] = useState(open);
  const [closing, setClosing] = useState(false);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const onCloseRef = useRef(onClose);
  const titleId = useId();

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (open) {
      setRendered(true);
      setClosing(false);
      return;
    }

    if (!rendered) return;

    setClosing(true);
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timeout = window.setTimeout(() => {
      setRendered(false);
      setClosing(false);
    }, reducedMotion || document.documentElement.dataset.motion === 'off' ? 0 : 360);

    return () => window.clearTimeout(timeout);
  }, [open, rendered]);

  useEffect(() => {
    if (!rendered) return;

    const previousOverflow = document.body.style.overflow;
    const previousPaddingRight = document.body.style.paddingRight;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;

    if (scrollbarWidth > 0) {
      const bodyPaddingRight = Number.parseFloat(window.getComputedStyle(document.body).paddingRight) || 0;
      document.body.style.paddingRight = `${bodyPaddingRight + scrollbarWidth}px`;
    }

    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus({ preventScroll: true });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCloseRef.current();
      }
    };

    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      document.body.style.paddingRight = previousPaddingRight;
      previousFocus?.focus();
      setCopied(false);
      setHops(0);
    };
  }, [rendered]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText('aleksh8');
      setCopied(true);
      setHops((count) => count + 1);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  if (!rendered) return null;

  return createPortal(
    <div className={`${styles.overlay} ${closing ? styles.closing : ''}`}>
      <button
        type="button"
        aria-label="Close popup"
        onClick={onClose}
        className={styles.backdrop}
        tabIndex={-1}
      />

      <div className={styles.toaster}>
        {/* A new key replays the hop on every copy. */}
        <img key={hops} className={`${styles.slice} ${hops && !closing ? styles.again : ''}`} src="/assets/bread-slice.webp" width={320} height={335} alt="" draggable={false} />
        <div className={styles.slot} aria-hidden="true" />
        <div className={styles.lever} aria-hidden="true" />
        <div className={styles.feet} aria-hidden="true" />
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          className={styles.dialog}
          onKeyDown={event => {
            if (event.key !== 'Tab') return;
            const elements = event.currentTarget.querySelectorAll<HTMLElement>('button, a[href]');
            const first = elements[0];
            const last = elements[elements.length - 1];
            if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
            else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
          }}
        >
          <button ref={closeButtonRef} type="button" onClick={onClose} aria-label="Close" className={styles.close}>
            <X size={20} />
          </button>

          <h2 id={titleId}>Add to Discord</h2>
          <p className={styles.description}>
            Bread is private right now. Want it on your server? Message me on Discord and we will sort it out.
          </p>

          <button type="button" className={styles.contact} onClick={handleCopy} aria-label="Copy Discord username">
            <span><small>My Discord</small><strong>aleksh8</strong></span>
            <span className={styles.copyState} data-copied={copied} aria-live="polite">{copied ? <Check size={17} /> : <Copy size={17} />}{copied ? 'Copied' : 'Copy'}</span>
          </button>
          <a href="https://github.com/al3ksh/BreadMusic" target="_blank" rel="noreferrer" className={styles.source}>
            <Github size={19} /><span>Or host your own from the source</span><ArrowUpRight size={17} />
          </a>
          <footer className={styles.footer}><span>Private access</span><a href="/privacy">Privacy</a><a href="/terms">Terms</a></footer>
        </div>
      </div>
    </div>,
    document.body,
  );
}
