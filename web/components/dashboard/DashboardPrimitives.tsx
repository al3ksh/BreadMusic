'use client';

import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

export const rangeClass = 'w-full min-w-24 h-1.5 rounded-full appearance-none cursor-pointer bg-border accent-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 focus-visible:ring-offset-2 focus-visible:ring-offset-bg-card';

export function Spinner() {
  return <span role="status" aria-label="Loading" className="inline-block h-4 w-4 rounded-full border-2 border-current border-t-transparent animate-spin" />;
}

// Shared look for "nothing here yet": an icon, one line saying why, and an optional next step.
export function EmptyState({ icon: Icon, title, description, action, compact, className }: {
  icon: LucideIcon;
  title: string;
  description?: ReactNode;
  action?: { label: string; onClick: () => void; icon?: LucideIcon };
  compact?: boolean;
  className?: string;
}) {
  const ActionIcon = action?.icon;
  return (
    <div className={`flex flex-col items-center text-center ${compact ? 'px-4 py-6' : 'px-6 py-10'} ${className || ''}`}>
      <div className={`flex items-center justify-center rounded-full border border-border-light bg-bg-hover text-text-muted ${compact ? 'mb-3 h-10 w-10' : 'mb-4 h-12 w-12'}`}>
        <Icon size={compact ? 18 : 22} aria-hidden="true" />
      </div>
      <p className="text-sm font-medium text-text-primary">{title}</p>
      {description && <p className="mt-1 max-w-sm text-xs leading-relaxed text-text-muted">{description}</p>}
      {action && (
        <button
          type="button"
          onClick={action.onClick}
          className="mt-4 inline-flex items-center gap-2 rounded-md border border-accent/35 bg-accent/10 px-3.5 py-2 text-xs font-medium text-accent-text transition-colors hover:bg-accent/20 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
        >
          {ActionIcon && <ActionIcon size={14} aria-hidden="true" />}
          {action.label}
        </button>
      )}
    </div>
  );
}

// Marks radio and other endless streams where a track would show its length.
export function LiveBadge({ paused }: { paused?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ${paused ? 'bg-bg-hover text-text-muted' : 'bg-danger/15 text-danger'}`}>
      <span className={`h-1.5 w-1.5 rounded-full bg-current ${paused ? '' : 'motion-safe:animate-pulse'}`} aria-hidden="true" />
      Live
    </span>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={`dashboard-skeleton rounded-md ${className || ''}`} />;
}

const SKELETON_LABEL_WIDTHS = ['w-32', 'w-40', 'w-28', 'w-36', 'w-24'];

// Placeholder in the shape of a Section full of Rows, so content does not jump when it loads.
export function SectionSkeleton({ rows = 3, className }: { rows?: number; className?: string }) {
  return (
    <div className={`bg-bg-card rounded-lg border border-border overflow-hidden ${className || ''}`}>
      <div className="bg-bg-secondary px-4 py-3 border-b border-border sm:px-5 sm:py-3.5">
        <Skeleton className="h-4 w-36" />
      </div>
      <div className="px-4 py-1 sm:px-5">
        {Array.from({ length: rows }, (_, index) => (
          <div key={index} className="flex flex-col gap-3 py-3.5 border-b border-border/50 last:border-0 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-2">
              <Skeleton className={`h-3.5 ${SKELETON_LABEL_WIDTHS[index % SKELETON_LABEL_WIDTHS.length]}`} />
              <Skeleton className="h-3 w-56 max-w-full opacity-60" />
            </div>
            <Skeleton className="h-[38px] w-full sm:w-48" />
          </div>
        ))}
      </div>
    </div>
  );
}

// Placeholder for track lists: artwork plus a title and an artist line.
export function ListSkeleton({ items = 6 }: { items?: number }) {
  return (
    <div className="space-y-1">
      {Array.from({ length: items }, (_, index) => (
        <div key={index} className="flex items-center gap-3 rounded-md px-3 py-2.5">
          <Skeleton className="h-10 w-10 shrink-0" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className={`h-3.5 ${['w-2/3', 'w-1/2', 'w-3/5'][index % 3]}`} />
            <Skeleton className="h-3 w-1/3 opacity-60" />
          </div>
          <Skeleton className="hidden h-3 w-10 sm:block" />
        </div>
      ))}
    </div>
  );
}

export function Section({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <div className={`bg-bg-card rounded-lg border border-border overflow-hidden ${className || ''}`}>
      <div className="bg-bg-secondary px-4 py-3 border-b border-border sm:px-5 sm:py-3.5">
        <h3 className="text-[15px] font-medium flex items-center gap-2">{title}</h3>
      </div>
      <div className="p-4 sm:p-5">{children}</div>
    </div>
  );
}

export function Row({ label, desc, children }: { label: string; desc?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col items-stretch justify-between gap-3 py-3 border-b border-border/50 last:border-0 sm:flex-row sm:items-center sm:gap-4">
      <div className="min-w-0">
        <p className="text-sm font-medium text-text-primary">{label}</p>
        {desc && <p className="text-xs text-text-secondary mt-0.5">{desc}</p>}
      </div>
      <div className="w-full sm:w-auto sm:shrink-0">{children}</div>
    </div>
  );
}

export function ToggleSwitch({ checked, onChange, label }: { checked: boolean; onChange: (value: boolean) => void; label?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 focus-visible:ring-offset-2 focus-visible:ring-offset-bg-card ${checked ? 'bg-accent' : 'bg-border'}`}
    >
      <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-5' : ''}`} />
    </button>
  );
}

export function CtrlBtn({ onClick, title, primary, badge, disabled, children }: {
  onClick: () => void;
  title: string;
  primary?: boolean;
  badge?: string;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={title}
      disabled={disabled}
      className={`relative w-10 h-10 rounded-full flex items-center justify-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 focus-visible:ring-offset-2 focus-visible:ring-offset-bg-card ${
        disabled
          ? 'opacity-35 cursor-not-allowed'
          : primary
            ? 'bg-accent text-white hover:bg-accent-hover shadow-lg shadow-accent/30 cursor-pointer'
            : 'bg-bg-hover text-text-secondary hover:bg-border hover:text-text-primary border border-border cursor-pointer'
      }`}
    >
      {children}
      {badge && (
        <span aria-hidden="true" className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-accent text-[9px] text-white flex items-center justify-center font-bold leading-none">
          {badge}
        </span>
      )}
    </button>
  );
}
