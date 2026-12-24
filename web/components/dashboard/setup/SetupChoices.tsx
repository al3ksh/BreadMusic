import type { ReactNode } from 'react';

export interface Choice {
  value: string;
  label: string;
  desc: string;
}

/** Answers to pick one from. Whatever the picked answer still needs to know sits right under it. */
export function Choices({ name, legend, showLegend, options, value, onChange, details }: {
  name: string;
  legend: string;
  showLegend?: boolean;
  options: Choice[];
  value: string;
  onChange: (value: string) => void;
  details?: Record<string, ReactNode>;
}) {
  return (
    <fieldset>
      <legend className={showLegend ? 'mb-2 text-sm font-medium text-text-primary' : 'sr-only'}>{legend}</legend>
      <div className="space-y-2">
        {options.map((option) => {
          const checked = option.value === value;
          return (
            <div key={option.value} className={`rounded-lg border transition-colors ${checked ? 'border-accent bg-accent/10' : 'border-border bg-bg-card hover:border-border-light hover:bg-bg-hover'}`}>
              <label className="relative flex cursor-pointer items-start gap-3 rounded-lg px-3.5 py-3 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent-text/60">
                <input
                  type="radio"
                  name={name}
                  value={option.value}
                  checked={checked}
                  onChange={() => onChange(option.value)}
                  className="peer absolute opacity-0"
                />
                <span aria-hidden="true" className={`mt-[3px] flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${checked ? 'border-accent-text' : 'border-text-muted'}`}>
                  <span className={`h-1.5 w-1.5 rounded-full bg-accent-text transition-transform ${checked ? 'scale-100' : 'scale-0'}`} />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-text-primary">{option.label}</span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-text-secondary">{option.desc}</span>
                </span>
              </label>
              {checked && details?.[option.value] && (
                <div className="animate-view-in space-y-3.5 border-t border-accent/25 px-3.5 py-3.5">{details[option.value]}</div>
              )}
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}

/** A label over a control, with a line of help when there is something worth saying. */
export function Field({ label, value, help, children }: { label: string; value?: string; help?: string; children: ReactNode }) {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <span className="text-[13px] font-medium text-text-primary">{label}</span>
        {value && <span className="text-[13px] tabular-nums text-accent-text">{value}</span>}
      </div>
      {children}
      {help && <p className="mt-1.5 text-xs leading-relaxed text-text-secondary">{help}</p>}
    </div>
  );
}
