'use client';

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent, KeyboardEvent, MouseEvent, PointerEvent, ReactNode, SyntheticEvent } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronLeft, ChevronRight, ExternalLink, Heart, Link2, ListMusic, ListPlus, Plus } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { ActivitySpinner } from '@/components/activity/ActivityArtwork';
import { ActivityPlaylistCover } from '@/components/activity/ActivityPlaylistCover';
import type { LibraryPlaylistSummary, LibraryRequest, LibrarySnapshot } from '@/components/activity/ActivityLibraryPanel';
import { copyText } from '@/components/activity/clipboard';

export type ActivityMenuItem = {
  label: string;
  icon: LucideIcon;
  onSelect?: () => unknown;
  disabled?: boolean;
  danger?: boolean;
  /** One of a few to choose from: true for the one that is on. */
  checked?: boolean;
  /** The icon is filled in: the track is saved already. */
  filled?: boolean;
  /** Saves the track with this link; turns into taking it back when it is in Liked already. */
  likeFor?: string;
  /** Told when Liked changed from here. */
  onLiked?: (liked: boolean) => void;
  /** Asks once more, with this label, before it does anything. */
  confirm?: string;
  /** Opens the list of playlists for the track with this link instead. */
  playlistsFor?: string;
};

export type ActivityMenuContent = {
  title: string;
  /** Items in the same group stay together; the gaps between groups get a line. */
  groups: (ActivityMenuItem | false | null | undefined)[][];
  /** Opens straight on the list of playlists. */
  playlistsFor?: string;
};

type Saved = { likedKey: string | null; playlists: string[] };
type Build = () => ActivityMenuContent;
type OpenMenu = ActivityMenuContent & { id: number; x: number; y: number; edge?: number; closing?: boolean };

type MenuApi = {
  /** Right click, the menu key or a long press opens the menu. */
  menuProps: (build: Build) => {
    onContextMenu: (event: MouseEvent<HTMLElement>) => void;
    onPointerDown: (event: PointerEvent<HTMLElement>) => void;
    onPointerMove: (event: PointerEvent<HTMLElement>) => void;
    onPointerUp: () => void;
    onPointerCancel: () => void;
  };
  /** The same menu from a button. */
  openFrom: (event: MouseEvent<HTMLElement>, build: Build) => void;
  /** What can be done with any track that has a link. */
  trackItems: (track: { uri?: string | null; title: string }, options?: { like?: boolean; onLiked?: (liked: boolean) => void }) => ActivityMenuItem[];
};

type MenuOptions = {
  request: LibraryRequest;
  onLibraryChange: () => void;
  openLink: (url: string) => unknown;
  notify: (message: string, tone: 'success' | 'error' | 'info') => void;
};

const LONG_PRESS_MS = 450;
const MARGIN = 8;
/** The slower way out in the styles, the one for touch, and a few frames for a late start. */
const CLOSE_MS = 210;

const MenuContext = createContext<MenuApi | null>(null);
export const ActivityMenuProvider = MenuContext.Provider;

export function useActivityMenu() {
  const api = useContext(MenuContext);
  if (!api) throw new Error('useActivityMenu needs an ActivityMenuProvider above it');
  return api;
}

export function hasTrackLink(uri: string | null | undefined): uri is string {
  return typeof uri === 'string' && /^https?:\/\//i.test(uri) && !uri.includes('/api/uploads/');
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error && error.message ? error.message : fallback;
}

/** The press that closes the menu, and the finger that opened it, should not click what is underneath. */
function swallowNextClick() {
  const swallow = (event: Event) => {
    event.preventDefault();
    event.stopPropagation();
  };
  const release = () => window.setTimeout(() => {
    document.removeEventListener('click', swallow, true);
    window.removeEventListener('pointerup', release, true);
    window.removeEventListener('pointercancel', release, true);
  }, 50);
  document.addEventListener('click', swallow, true);
  window.addEventListener('pointerup', release, true);
  window.addEventListener('pointercancel', release, true);
}

/** Owns the one menu of the Activity: `api` goes to everything that opens it, `layer` is what it draws. */
export function useActivityMenuHost({ request, onLibraryChange, openLink, notify }: MenuOptions): { api: MenuApi; layer: ReactNode } {
  const [open, setOpen] = useState<OpenMenu | null>(null);
  const ids = useRef(0);
  const press = useRef({ timer: 0, x: 0, y: 0, openedAt: -Infinity });

  const show = useCallback((build: Build, x: number, y: number, edge?: number) => {
    ids.current += 1;
    setOpen({ ...build(), id: ids.current, x, y, edge });
  }, []);
  const close = useCallback(() => setOpen((menu) => (menu && !menu.closing ? { ...menu, closing: true } : menu)), []);

  // Stays for its way out. Another menu opened in the meantime takes its place at once.
  const closingId = open?.closing ? open.id : 0;
  useEffect(() => {
    if (!closingId) return undefined;
    const timer = window.setTimeout(() => setOpen((menu) => (menu?.id === closingId ? null : menu)), CLOSE_MS);
    return () => window.clearTimeout(timer);
  }, [closingId]);

  const cancelPress = useCallback(() => window.clearTimeout(press.current.timer), []);
  useEffect(() => cancelPress, [cancelPress]);

  const api = useMemo<MenuApi>(() => ({
    menuProps: (build) => ({
      onContextMenu: (event) => {
        // Text fields keep their own menu, with paste in it.
        if ((event.target as Element).closest('input, textarea')) return;
        event.preventDefault();
        event.stopPropagation();
        cancelPress();
        // Some phones send this on top of the long press.
        if (performance.now() - press.current.openedAt < 1000) return;
        const box = event.currentTarget.getBoundingClientRect();
        const fromKeyboard = event.clientX === 0 && event.clientY === 0;
        show(build, fromKeyboard ? box.left + 24 : event.clientX, fromKeyboard ? box.top + 24 : event.clientY);
      },
      onPointerDown: (event) => {
        cancelPress();
        if (event.pointerType !== 'touch' || (event.target as Element).closest('input, textarea')) return;
        const { clientX, clientY } = event;
        press.current.x = clientX;
        press.current.y = clientY;
        press.current.timer = window.setTimeout(() => {
          press.current.openedAt = performance.now();
          swallowNextClick();
          show(build, clientX, clientY);
        }, LONG_PRESS_MS);
      },
      onPointerMove: (event) => {
        if (Math.hypot(event.clientX - press.current.x, event.clientY - press.current.y) > 10) cancelPress();
      },
      onPointerUp: cancelPress,
      onPointerCancel: cancelPress,
    }),
    openFrom: (event, build) => {
      event.stopPropagation();
      const box = event.currentTarget.getBoundingClientRect();
      show(build, box.right, box.bottom + 4, box.right);
    },
    trackItems: ({ uri, title }, { like = true, onLiked } = {}) => {
      if (!hasTrackLink(uri)) return [];
      const items: ActivityMenuItem[] = [];
      if (like) {
        items.push({
          label: 'Save to Liked',
          icon: Heart,
          likeFor: uri,
          onLiked,
          onSelect: async () => {
            try {
              await request('/liked/add', { uri });
              onLiked?.(true);
              onLibraryChange();
              notify(`Liked ${title}`, 'success');
            } catch (cause) {
              notify(errorMessage(cause, 'Could not like this track.'), 'error');
            }
          },
        });
      }
      items.push(
        { label: 'Add to playlist', icon: ListPlus, playlistsFor: uri },
        {
          label: 'Copy link',
          icon: Link2,
          onSelect: async () => {
            const copied = await copyText(uri);
            notify(copied ? 'Link copied' : 'Discord blocked the clipboard. Open the link instead.', copied ? 'success' : 'info');
          },
        },
        { label: 'Open in browser', icon: ExternalLink, onSelect: () => openLink(uri) },
      );
      return items;
    },
  }), [cancelPress, notify, onLibraryChange, openLink, request, show]);

  const layer = open && typeof document !== 'undefined'
    ? createPortal(<MenuLayer key={open.id} menu={open} close={close} request={request} onLibraryChange={onLibraryChange} notify={notify} />, document.body)
    : null;
  return { api, layer };
}

function MenuLayer({ menu, close, request, onLibraryChange, notify }: Omit<MenuOptions, 'openLink'> & { menu: OpenMenu; close: () => void }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [playlistsFor, setPlaylistsFor] = useState(menu.playlistsFor ?? '');
  const [asked, setAsked] = useState('');
  const [spot, setSpot] = useState<{ left: number; top: number; transformOrigin: string } | null>(null);
  const closing = Boolean(menu.closing);
  const [saved, setSaved] = useState<Saved | null>(null);
  const plain = menu.groups.map((group) => group.filter((item): item is ActivityMenuItem => Boolean(item))).filter((group) => group.length);
  const asksFor = playlistsFor || plain.flat().find((item) => item.likeFor || item.playlistsFor);
  const savedUri = typeof asksFor === 'string' ? asksFor : asksFor?.likeFor || asksFor?.playlistsFor || '';

  // Without an answer the menu still works: saving twice changes nothing.
  useEffect(() => {
    if (!savedUri) return undefined;
    let cancelled = false;
    request<Partial<Saved>>(`/saved?uri=${encodeURIComponent(savedUri)}`)
      .then((answer) => { if (!cancelled) setSaved({ likedKey: answer.likedKey ?? null, playlists: answer.playlists ?? [] }); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [request, savedUri]);

  const likedKey = saved?.likedKey;
  const groups = !likedKey ? plain : plain.map((group) => group.map((item) => (item.likeFor ? {
    ...item,
    label: 'Remove from Liked',
    filled: true,
    onSelect: async () => {
      try {
        await request('/liked/remove', { key: likedKey });
        item.onLiked?.(false);
        onLibraryChange();
        notify(`Removed ${menu.title} from Liked`, 'success');
      } catch (cause) {
        notify(errorMessage(cause, 'Could not remove this track.'), 'error');
      }
    },
  } : item)));

  // Kept on the screen, also when the list of playlists turns out taller than the menu was.
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    const place = () => {
      const { offsetWidth: width, offsetHeight: height } = element;
      const left = menu.edge === undefined && menu.x + width + MARGIN <= window.innerWidth ? menu.x : menu.x - width;
      const at = {
        left: Math.max(MARGIN, Math.min(left, window.innerWidth - width - MARGIN)),
        top: Math.max(MARGIN, Math.min(menu.y, window.innerHeight - height - MARGIN)),
      };
      // It grows out of the finger or the pointer, wherever that is along its edge.
      setSpot({ ...at, transformOrigin: `${menu.x - at.left}px ${menu.y - at.top}px` });
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(element);
    window.addEventListener('resize', place);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', place);
    };
  }, [menu]);

  // Focus moves into the menu once it is placed (it is hidden before that) and goes back to where it was.
  const active = spot !== null && !closing;
  useEffect(() => {
    if (!active) return undefined;
    const before = document.activeElement;
    const element = ref.current;
    element?.focus({ preventScroll: true });
    return () => {
      // Unless what was picked opened a field that has the focus now, like renaming.
      const now = document.activeElement;
      const free = !now || now === document.body || element?.contains(now);
      if (free && before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true });
    };
  }, [active]);

  useEffect(() => {
    if (closing) return undefined;
    const inside = (event: Event) => ref.current?.contains(event.target as Node);
    const press = (event: globalThis.PointerEvent) => {
      if (inside(event)) return;
      if (event.button === 0) swallowNextClick();
      close();
    };
    // The on-screen keyboard resizes and scrolls the page while someone names a new playlist.
    const typing = () => document.activeElement instanceof HTMLInputElement && ref.current?.contains(document.activeElement);
    const scroll = (event: Event) => { if (!inside(event) && !typing()) close(); };
    const resize = () => { if (!typing()) close(); };
    document.addEventListener('pointerdown', press, true);
    document.addEventListener('scroll', scroll, true);
    window.addEventListener('resize', resize);
    window.addEventListener('blur', close);
    return () => {
      document.removeEventListener('pointerdown', press, true);
      document.removeEventListener('scroll', scroll, true);
      window.removeEventListener('resize', resize);
      window.removeEventListener('blur', close);
    };
  }, [close, closing]);

  const select = (item: ActivityMenuItem) => {
    if (item.playlistsFor) {
      setPlaylistsFor(item.playlistsFor);
      ref.current?.focus({ preventScroll: true });
    } else if (item.confirm && asked !== item.label) {
      setAsked(item.label);
    } else {
      close();
      void item.onSelect?.();
    }
  };

  const back = playlistsFor && !menu.playlistsFor ? () => {
    setPlaylistsFor('');
    ref.current?.focus({ preventScroll: true });
  } : null;

  const handleKey = (event: KeyboardEvent) => {
    // The drawer underneath listens for Escape as well.
    event.stopPropagation();
    const typing = event.target instanceof HTMLInputElement;
    if (event.key === 'Escape' || (event.key === 'ArrowLeft' && !typing && back)) {
      event.preventDefault();
      if (back) back();
      else close();
      return;
    }
    if (event.key === 'Tab') {
      event.preventDefault();
      close();
      return;
    }
    if (event.key === 'ArrowRight' && !typing) {
      const target = event.target as HTMLElement;
      if (target.getAttribute('aria-haspopup')) target.click();
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key) || (typing && ['Home', 'End'].includes(event.key))) return;
    event.preventDefault();
    const stops = [...(ref.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input') ?? [])];
    if (!stops.length) return;
    const at = stops.indexOf(document.activeElement as HTMLElement);
    const to = event.key === 'Home' ? 0
      : event.key === 'End' ? stops.length - 1
        : event.key === 'ArrowDown' ? (at + 1) % stops.length
          : (at <= 0 ? stops.length : at) - 1;
    stops[to].focus();
  };

  const quiet = (event: SyntheticEvent) => event.stopPropagation();

  return (
    <div
      ref={ref}
      className={`activity-menu${closing ? ' is-closing' : ''}`}
      inert={closing}
      role="menu"
      aria-label={playlistsFor ? 'Add to playlist' : `Options for ${menu.title}`}
      tabIndex={-1}
      style={spot ?? { left: 0, top: 0, visibility: 'hidden' }}
      onKeyDown={handleKey}
      onPointerDown={quiet}
      onClick={quiet}
      onContextMenu={(event) => { event.preventDefault(); event.stopPropagation(); }}
    >
      {playlistsFor ? (
        <PlaylistPicker uri={playlistsFor} savedIn={saved?.playlists ?? []} back={back} close={close} request={request} onLibraryChange={onLibraryChange} notify={notify} />
      ) : (
        <>
          <p className="activity-menu-title">{menu.title}</p>
          {groups.map((group) => (
            <div className="activity-menu-group" role="group" key={group[0].label}>
              {group.map((item) => {
                const { icon: Icon } = item;
                const sure = Boolean(item.confirm) && asked === item.label;
                return (
                  <button
                    type="button"
                    role={item.checked === undefined ? 'menuitem' : 'menuitemradio'}
                    aria-checked={item.checked}
                    key={item.label}
                    className={item.danger ? `is-danger${sure ? ' is-sure' : ''}` : undefined}
                    disabled={item.disabled}
                    aria-haspopup={item.playlistsFor ? 'menu' : undefined}
                    onClick={() => select(item)}
                  >
                    <Icon size={15} fill={item.filled ? 'currentColor' : 'none'} className={item.filled ? 'is-filled' : undefined} aria-hidden="true" />
                    <span>{sure ? item.confirm : item.label}</span>
                    {item.playlistsFor && <ChevronRight size={14} aria-hidden="true" />}
                    {item.checked && <Check size={14} aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          ))}
        </>
      )}
    </div>
  );
}

type PickerProps = Omit<MenuOptions, 'openLink'> & { uri: string; savedIn: string[]; back: (() => void) | null; close: () => void };

function PlaylistPicker({ uri, savedIn, back, close, request, onLibraryChange, notify }: PickerProps) {
  const [playlists, setPlaylists] = useState<LibraryPlaylistSummary[] | null>(null);
  const [name, setName] = useState('');

  useEffect(() => {
    let cancelled = false;
    request<LibrarySnapshot>('')
      .then((snapshot) => { if (!cancelled) setPlaylists(snapshot.playlists); })
      .catch((cause) => {
        if (cancelled) return;
        close();
        notify(errorMessage(cause, 'Your library is unavailable.'), 'error');
      });
    return () => { cancelled = true; };
  }, [close, notify, request]);

  const add = async (playlist: LibraryPlaylistSummary) => {
    close();
    try {
      const result = await request<{ added: number }>(`/playlists/${encodeURIComponent(playlist.id)}/add`, { from: 'uri', uri });
      onLibraryChange();
      notify(result.added ? `Added to ${playlist.name}` : `Already in ${playlist.name}`, result.added ? 'success' : 'info');
    } catch (cause) {
      notify(errorMessage(cause, 'Could not add this track.'), 'error');
    }
  };

  const create = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    close();
    try {
      const result = await request<{ playlist: LibraryPlaylistSummary }>('/playlists', { name: name.trim(), from: 'uri', uri });
      onLibraryChange();
      notify(`Started ${result.playlist.name} with this track`, 'success');
    } catch (cause) {
      notify(errorMessage(cause, 'Could not create the playlist.'), 'error');
    }
  };

  return (
    <>
      <div className="activity-menu-title">
        {back && <button type="button" onClick={back} aria-label="Back"><ChevronLeft size={15} /></button>}
        <span>Add to playlist</span>
      </div>
      <form className="activity-menu-new" onSubmit={create}>
        <input value={name} onChange={(event) => setName(event.target.value)} placeholder="New playlist" aria-label="Name of a new playlist" maxLength={60} />
        <button type="submit" disabled={!name.trim()} aria-label="Create playlist"><Plus size={15} /></button>
      </form>
      {playlists === null && <span className="activity-menu-note"><ActivitySpinner /> Loading</span>}
      {playlists?.length === 0 && <span className="activity-menu-note"><ListMusic size={14} /> No playlists yet</span>}
      {playlists && playlists.length > 0 && (
        <div className="activity-menu-group is-list" role="group">
          {playlists.map((playlist) => (
            <button type="button" role="menuitem" key={playlist.id} onClick={() => add(playlist)} title={savedIn.includes(playlist.id) ? 'Already has this track' : undefined}>
              <ActivityPlaylistCover artworks={playlist.artworks} artwork={playlist.artwork} />
              <span>{playlist.name}</span>
              {savedIn.includes(playlist.id) && <Check size={14} aria-label="Already has this track" />}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
