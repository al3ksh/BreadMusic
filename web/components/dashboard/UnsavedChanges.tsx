'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';

interface Guard {
  /** Goes ahead at once, or holds the move back while there are unsaved changes. */
  attempt: (leave: () => void) => void;
  setDirty: (dirty: boolean) => void;
  /** The move being held back, and how many times somebody has tried. */
  held: { leave: () => void; tries: number } | null;
  leaveAnyway: () => void;
}

const GuardContext = createContext<Guard | null>(null);

const stay = () => window.history.pushState(window.history.state, '', window.location.href);

// Next can hold back a Link (onNavigate) but not the browser's own Back. While something is
// unsaved, a second copy of the page therefore sits on top of the history: Back lands on the copy
// underneath, the page stays, and the bar can say why.
export function UnsavedChangesProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [held, setHeld] = useState<Guard['held']>(null);
  const dirty = useRef(false);
  const padded = useRef(false);
  const afterPop = useRef<(() => void) | null>(null);

  const hold = useCallback((leave: () => void) => {
    setHeld((current) => ({ leave, tries: (current?.tries ?? 0) + 1 }));
  }, []);

  const go = useCallback((leave: () => void) => {
    if (!padded.current) return leave();
    // Takes the extra copy off first, so Back works in one press from wherever they go next.
    padded.current = false;
    let gone = false;
    const once = () => {
      if (gone) return;
      gone = true;
      afterPop.current = null;
      leave();
    };
    afterPop.current = once;
    window.history.back();
    window.setTimeout(once, 400);
  }, []);

  const leaveByBack = useCallback(() => {
    const from = window.location.href;
    padded.current = false;
    window.history.go(-2);
    // Nothing to go back to when this page was the first one in the tab.
    window.setTimeout(() => window.location.href === from && router.push('/dashboard'), 400);
  }, [router]);

  useEffect(() => {
    const onPop = () => {
      if (afterPop.current) return afterPop.current();
      if (!padded.current) return;
      if (!dirty.current) {
        padded.current = false;
        window.history.back();
        return;
      }
      stay();
      hold(leaveByBack);
    };
    const onUnload = (event: BeforeUnloadEvent) => {
      if (!dirty.current) return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('popstate', onPop);
    window.addEventListener('beforeunload', onUnload);
    return () => {
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('beforeunload', onUnload);
    };
  }, [hold, leaveByBack]);

  const setDirty = useCallback((next: boolean) => {
    dirty.current = next;
    if (!next) return setHeld(null);
    if (padded.current) return;
    padded.current = true;
    stay();
  }, []);

  const attempt = useCallback((leave: () => void) => {
    if (dirty.current) hold(leave);
    else go(leave);
  }, [go, hold]);

  const guard = useMemo<Guard>(() => ({
    attempt,
    setDirty,
    held,
    leaveAnyway: () => {
      if (!held) return;
      dirty.current = false;
      setHeld(null);
      if (held.leave === leaveByBack) leaveByBack();
      else go(held.leave);
    },
  }), [attempt, setDirty, held, go, leaveByBack]);

  return <GuardContext.Provider value={guard}>{children}</GuardContext.Provider>;
}

function useGuard() {
  const guard = useContext(GuardContext);
  if (!guard) throw new Error('UnsavedChangesProvider is missing');
  return guard;
}

/** The router, except that it waits when there are unsaved changes on the page. */
export function useGuardedRouter() {
  const router = useRouter();
  const { attempt, held } = useGuard();
  const push = useCallback((href: string) => attempt(() => router.push(href)), [router, attempt]);
  return { push, attempt, held };
}

export function UnsavedChangesBar({ dirty, saving, error, onSave, onDiscard }: {
  dirty: boolean;
  saving: boolean;
  error?: string | null;
  onSave: () => void;
  onDiscard: () => void;
}) {
  const { setDirty, held, leaveAnyway } = useGuard();
  const bar = useRef<HTMLDivElement>(null);
  const save = useRef(onSave);
  save.current = onSave;

  useEffect(() => setDirty(dirty), [dirty, setDirty]);
  useEffect(() => () => setDirty(false), [setDirty]);

  useEffect(() => {
    if (!dirty) return;
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 's') return;
      event.preventDefault();
      if (event.repeat) return;
      // A number still being typed only counts once its field loses focus.
      (document.activeElement as HTMLElement | null)?.blur();
      window.setTimeout(() => save.current());
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dirty]);

  const tries = held?.tries ?? 0;
  useEffect(() => {
    if (!tries || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    bar.current?.animate(
      [0, -9, 8, -6, 4, -2, 0].map((x) => ({ transform: `translateX(${x}px)` })),
      { duration: 420, easing: 'ease-out' },
    );
  }, [tries]);

  const message = held
    ? 'Save or discard your changes before you go'
    : error ? `Not saved. ${error}` : 'You have unsaved changes';
  const button = 'rounded-md px-2.5 sm:px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer disabled:cursor-default disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-text/60';

  if (typeof document === 'undefined') return null;
  return createPortal(
    <>
    {/* Apart from the bar: a live region has to be there before its text for the text to be read out. */}
    <p role="status" className="sr-only">{!dirty ? '' : held || error ? message : 'Changes are waiting to be saved at the bottom of the page.'}</p>
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[100] px-3 pb-[max(12px,env(safe-area-inset-bottom))] md:left-[260px] md:px-8 md:pb-[max(20px,env(safe-area-inset-bottom))]">
      <div
        data-testid="unsaved-bar"
        data-open={dirty}
        inert={!dirty}
        className="mx-auto max-w-5xl transition-[translate,opacity,visibility] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] data-[open=false]:invisible data-[open=false]:translate-y-[calc(100%+24px)] data-[open=false]:opacity-0 motion-reduce:transition-none"
      >
        <div
          ref={bar}
          className={`pointer-events-auto flex flex-col gap-2.5 rounded-lg border bg-bg-tertiary px-4 py-3 shadow-[0_12px_32px_rgba(0,0,0,0.55)] transition-colors sm:flex-row sm:items-center sm:gap-4 ${
            held ? 'border-warning/70' : error ? 'border-danger/60' : 'border-border-light'
          }`}
        >
          <p className="min-w-0 flex-1 text-sm text-text-primary">{message}</p>
          <div className="flex flex-wrap items-center justify-end gap-1.5 sm:flex-nowrap sm:gap-2">
            {held && (
              <button type="button" onClick={leaveAnyway} className={`${button} -ml-2.5 mr-auto text-danger hover:bg-danger/10 sm:mx-0`}>
                Leave without saving
              </button>
            )}
            <button type="button" disabled={saving} onClick={onDiscard} className={`${button} text-text-secondary hover:bg-bg-hover hover:text-text-primary`}>
              Discard
            </button>
            <button type="button" disabled={saving} onClick={onSave} className={`${button} bg-accent text-white hover:bg-accent-hover`}>
              {saving ? 'Saving...' : 'Save changes'}
            </button>
          </div>
        </div>
      </div>
    </div>
    </>,
    document.body,
  );
}
