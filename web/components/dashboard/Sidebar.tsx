'use client';

import { useState, useEffect, useRef } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { apiFetch, type DiscordUser, type DashboardCapabilities, getUserAvatar } from '@/lib/api';
import {
  LayoutDashboard,
  LogOut,
  Menu,
  X,
  Home,
} from 'lucide-react';
import { dashboardViews, type DashboardView } from '@/components/dashboard/dashboardViews';
import { useGuardedRouter } from '@/components/dashboard/UnsavedChanges';

interface SidebarProps {
  user: DiscordUser;
  onLogout: () => void;
}

export function Sidebar({ user, onLogout }: SidebarProps) {
  const router = useGuardedRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const botName = 'Bread';
  const [mobileOpen, setMobileOpen] = useState(false);
  const [capabilities, setCapabilities] = useState<DashboardCapabilities | null>(null);

  // Close the mobile menu on arrival, or when unsaved changes hold the move back: their bar is behind it.
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname, searchParams, router.held]);

  // Escape closes the drawer, and the page behind it stays put while it is open.
  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setMobileOpen(false);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [mobileOpen]);

  const currentView = searchParams.get('view') || (capabilities?.canManageConfig ? 'settings' : 'player');

  const isActive = (path: string, view?: string) => {
    if (view) return pathname === path && currentView === view;
    return pathname === path && !searchParams.get('view');
  };

  // Extract guildId from pathname if on a guild page
  const guildMatch = pathname?.match(/^\/dashboard\/(\d+)/);
  const currentGuildId = guildMatch ? guildMatch[1] : null;

  useEffect(() => {
    if (!currentGuildId) {
      setCapabilities(null);
      return;
    }
    apiFetch<DashboardCapabilities>(`/guilds/${currentGuildId}/access`)
      .then(setCapabilities)
      .catch(() => setCapabilities(null));
  }, [currentGuildId]);

  // On short screens the nav scrolls. Capabilities are a dependency because they add entries after load.
  const navRef = useRef<HTMLElement>(null);
  useEffect(() => {
    navRef.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' });
  }, [pathname, currentView, capabilities, mobileOpen]);

  const mobileTitle = currentGuildId
    ? dashboardViews[currentView as DashboardView]?.label ?? null
    : pathname === '/dashboard' ? 'Servers' : null;

  const navItems = [
    { href: '/', icon: <Home size={18} />, label: 'Home' },
    { href: '/dashboard', icon: <LayoutDashboard size={18} />, label: 'Servers', exact: true },
  ];

  const guildViews: DashboardView[] = [
    ...(capabilities?.canManageConfig ? ['settings' as const, 'setup' as const] : []),
    'status', 'player', 'sound', 'library', 'history', 'lyrics',
    ...(capabilities?.canManageEconomy ? ['economy' as const] : []),
    ...(capabilities?.canUseRemoteControl ? ['control' as const] : []),
  ];
  const guildNavItems = currentGuildId
    ? guildViews.map((view) => {
        const { icon: Icon, label } = dashboardViews[view];
        return {
          href: view === 'settings' ? `/dashboard/${currentGuildId}` : `/dashboard/${currentGuildId}?view=${view}`,
          view,
          icon: <Icon size={18} />,
          label,
        };
      })
    : [];

  return (
    <>
      {/* Mobile top bar: the menu button lives here instead of floating over the page */}
      <header className="sticky top-0 z-[150] flex h-14 items-center gap-2 border-b border-border bg-bg-secondary/95 px-2 backdrop-blur md:hidden">
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="flex h-10 w-10 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
          aria-label="Open menu"
          aria-expanded={mobileOpen}
          aria-controls="dashboard-sidebar"
        >
          <Menu size={20} />
        </button>
        <button
          type="button"
          onClick={() => router.push('/dashboard')}
          className="flex min-w-0 items-center gap-2.5 rounded-lg px-1 py-1 cursor-pointer"
        >
          <img src="/assets/breadicon.png?v=3" alt="" className="h-7 w-7 shrink-0 rounded-md object-cover" />
          <span className="font-semibold tracking-wide text-text-primary">{botName}</span>
        </button>
        {mobileTitle && (
          <span className="ml-auto mr-2 min-w-0 truncate rounded-full border border-border bg-bg-card px-2.5 py-1 text-xs text-text-secondary">
            {mobileTitle}
          </span>
        )}
      </header>

      {/* Mobile overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-black/75 backdrop-blur-[2px] z-[199] md:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        id="dashboard-sidebar"
        className={`fixed top-0 left-0 h-screen h-dvh z-[200] w-[min(320px,calc(100vw-56px))] bg-bg-secondary border-r border-border flex flex-col transition-transform duration-300 ease-[cubic-bezier(0.4,0,0.2,1)] md:w-[260px] md:translate-x-0 ${
          mobileOpen ? 'translate-x-0 shadow-[4px_0_20px_rgba(0,0,0,0.5)]' : '-translate-x-full'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-5 border-b border-border [@media(max-height:800px)]:py-3">
          <button
            onClick={() => router.push('/dashboard')}
            className="flex items-center gap-3 cursor-pointer hover:opacity-80 transition-opacity"
          >
            <div className="relative w-8 h-8 rounded-lg shadow-md overflow-hidden shrink-0">
              <img src="/assets/breadicon.png?v=3" alt="" className="w-full h-full object-cover" />
            </div>
            <h1 className="font-semibold text-xl tracking-wide text-text-primary">{botName}</h1>
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="-mr-2 flex h-9 w-9 items-center justify-center rounded-lg text-text-muted transition-colors hover:bg-bg-hover hover:text-text-primary cursor-pointer md:hidden"
            aria-label="Close menu"
          >
            <X size={18} />
          </button>
        </div>

        {/* Navigation */}
        <nav ref={navRef} className="flex-1 py-2.5 overflow-y-auto [@media(max-height:800px)]:py-1">
          <div className="px-5 py-2.5 text-[11px] uppercase text-text-secondary tracking-[1px] mt-1.5 [@media(max-height:800px)]:mt-0 [@media(max-height:800px)]:py-1.5">
            Menu
          </div>
          {navItems.map((item) => {
            const active = item.exact
              ? pathname === item.href
              : isActive(item.href);
            return (
              <button
                key={item.href}
                onClick={() => router.push(item.href)}
                aria-current={active ? 'page' : undefined}
                className={`w-full flex items-center gap-3 px-5 py-3 text-sm transition-all border-l-[3px] cursor-pointer [@media(max-height:800px)]:py-2.5 ${
                  active
                    ? 'bg-bg-card text-text-primary border-l-accent'
                    : 'text-text-secondary border-l-transparent hover:bg-bg-hover hover:text-text-primary'
                }`}
              >
                <span className="flex items-center justify-center w-5">{item.icon}</span>
                {item.label}
              </button>
            );
          })}

          {guildNavItems.length > 0 && (
            <>
              <div className="px-5 py-2.5 text-[11px] uppercase text-text-secondary tracking-[1px] mt-3 [@media(max-height:800px)]:mt-1 [@media(max-height:800px)]:py-1.5">
                Server
              </div>
              {guildNavItems.map((item) => {
                const active = item.view
                  ? isActive(item.href.split('?')[0], item.view)
                  : pathname === item.href;
                return (
                  <button
                    key={item.href}
                    onClick={() => router.push(item.href)}
                    aria-current={active ? 'page' : undefined}
                    className={`w-full flex items-center gap-3 px-5 py-3 text-sm transition-all border-l-[3px] cursor-pointer [@media(max-height:800px)]:py-2.5 ${
                      active
                        ? 'bg-bg-card text-text-primary border-l-accent'
                        : 'text-text-secondary border-l-transparent hover:bg-bg-hover hover:text-text-primary'
                    }`}
                  >
                    <span className="flex items-center justify-center w-5">{item.icon}</span>
                    {item.label}
                  </button>
                );
              })}
            </>
          )}
        </nav>

        {/* User profile footer */}
        <div className="p-4 border-t border-border bg-black/10 [@media(max-height:800px)]:px-3 [@media(max-height:800px)]:py-2">
          <div className="flex items-center gap-3 bg-bg-card p-3 rounded-lg border border-border [@media(max-height:800px)]:py-1.5">
            <img
              src={getUserAvatar(user)}
              alt={user.username}
              className="w-8 h-8 rounded-full"
            />
            <div className="flex-1 min-w-0">
              <div className="text-[13px] font-medium text-text-primary truncate">
                {user.global_name || user.username}
              </div>
              <div className="text-[11px] text-text-secondary truncate font-mono">
                @{user.username}
              </div>
            </div>
            <button
              onClick={() => router.attempt(onLogout)}
              className="p-1.5 text-text-muted hover:text-danger rounded-md transition-colors cursor-pointer"
              title="Logout"
            >
              <LogOut size={14} />
            </button>
          </div>
          <div className="mt-2 flex items-center justify-center gap-2 text-[10px] text-text-muted [@media(max-height:800px)]:mt-1">
            <a href="https://github.com/al3ksh/BreadMusic" target="_blank" rel="noreferrer" className="hover:text-text-secondary transition-colors">
              Source
            </a>
            <span>/</span>
            <a href="https://github.com/al3ksh/BreadMusic/blob/main/LICENSE" target="_blank" rel="noreferrer" className="hover:text-text-secondary transition-colors">
              AGPL-3.0
            </a>
            <span>/</span>
            <span>No warranty</span>
          </div>
        </div>
      </aside>
    </>
  );
}

// ---- Auth Hook (kept here for backwards compat) ----

export function useAuth() {
  const [user, setUser] = useState<DiscordUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<DiscordUser>('/me')
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  const logout = () => {
    fetch('/api/auth/logout', { method: 'POST', credentials: 'include' })
      .catch(() => {})
      .finally(() => {
        setUser(null);
        window.location.href = '/';
      });
  };

  return { user, loading, logout };
}
