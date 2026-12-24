'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, RotateCw, Unplug } from 'lucide-react';
import type { GuildConfig } from '@/lib/api';
import { changedSettings, loadGuildSettings, saveGuildSettings, type GuildSettings } from '@/lib/guildSettings';
import type { DashboardView } from '@/components/dashboard/dashboardViews';
import { EmptyState, SectionSkeleton } from '@/components/dashboard/DashboardPrimitives';
import { readProgress, writeProgress } from './progress';
import { PlayScene } from './scenes/PlayScene';
import { SETUP_STEPS, type View } from './setupSteps';

const DONE = SETUP_STEPS.length;
const primary = 'rounded-md bg-accent px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-accent-hover cursor-pointer disabled:cursor-default disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-text/60';
const quiet = 'inline-flex items-center gap-1.5 rounded-md px-3.5 py-2.5 text-sm font-medium text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary cursor-pointer disabled:cursor-default disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-text/60';

function StepBar({ step, onPick }: { step: number; onPick: (step: number) => void }) {
  return (
    <nav aria-label="Setup progress">
      <ol className="grid gap-1.5 sm:gap-2" style={{ gridTemplateColumns: `repeat(${SETUP_STEPS.length}, minmax(0, 1fr))` }}>
        {SETUP_STEPS.map(({ id, name }, index) => (
          <li key={id}>
            <button
              type="button"
              onClick={() => onPick(index)}
              aria-current={index === step ? 'step' : undefined}
              aria-label={`Question ${index + 1}: ${name}`}
              className="group block w-full cursor-pointer rounded-sm py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-text/60"
            >
              <span className={`block h-1 rounded-full transition-colors ${index < step ? 'bg-accent' : index === step ? 'bg-accent-text' : 'bg-border-light group-hover:bg-text-muted'}`} />
              <span className={`mt-2 hidden truncate text-xs transition-colors lg:block ${index === step ? 'font-medium text-text-primary' : 'text-text-secondary group-hover:text-text-primary'}`}>{name}</span>
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}

function Finished({ settings, changed, onPick, onOpenView }: { settings: GuildSettings; changed: string[]; onPick: (step: number) => void; onOpenView: (view: DashboardView) => void }) {
  return (
    <>
      <ul className="overflow-hidden rounded-lg border border-border bg-bg-card">
        {SETUP_STEPS.map((step, index) => (
          <li key={step.id} className="border-b border-border/60 last:border-0">
            <button type="button" onClick={() => onPick(index)} aria-label={`Change ${step.name}`} className="group flex w-full cursor-pointer items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-bg-hover focus-visible:bg-bg-hover focus-visible:outline-none">
              <span className="min-w-0 flex-1">
                <span className="block text-xs text-text-secondary">{step.name}</span>
                <span className="mt-0.5 block text-sm leading-snug text-text-primary">{step.summary({ config: settings.config, settings })}</span>
              </span>
              {changed.includes(step.id) && (
                <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-accent-text"><Check size={13} aria-hidden="true" /> Set</span>
              )}
              <span aria-hidden="true" className="hidden shrink-0 text-xs text-text-secondary group-hover:text-text-primary sm:block">Change</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-5 flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => onOpenView('player')} className={primary}>Open the player</button>
        <button type="button" onClick={() => onOpenView('settings')} className={quiet}>All settings</button>
      </div>
    </>
  );
}

export function SetupGuide({ guildId, onOpenView }: { guildId: string; onOpenView: (view: DashboardView) => void }) {
  const [settings, setSettings] = useState<GuildSettings | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [progress, setProgress] = useState(() => {
    const stored = readProgress(guildId);
    return { ...stored, step: Math.min(Math.max(stored.step, 0), DONE - 1) };
  });
  const [view, setView] = useState<View>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);

  useEffect(() => {
    let current = true;
    setFailed(false);
    loadGuildSettings(guildId)
      .then((loaded) => { if (current) setSettings(loaded); })
      .catch(() => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [guildId, attempt]);

  // A new question starts at its heading, for the eyes and for a screen reader.
  useEffect(() => {
    if (!moved.current) return;
    heading.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [progress.step]);

  if (failed) return (
    <EmptyState icon={Unplug} title="The settings of this server did not load" description="Nothing was changed." action={{ label: 'Try again', icon: RotateCw, onClick: () => setAttempt((count) => count + 1) }} className="mx-auto max-w-5xl rounded-lg border border-border bg-bg-card" />
  );
  if (!settings) return <div className="mx-auto w-full max-w-5xl"><SectionSkeleton rows={4} /></div>;

  // Kept in the browser as it happens, so closing the tab in the middle loses nothing.
  const update = (patch: Partial<typeof progress>) => {
    setProgress((current) => ({ ...current, ...patch }));
    writeProgress(guildId, patch);
  };
  const goTo = (step: number, patch: Partial<typeof progress> = {}) => {
    moved.current = true;
    setView({});
    setError(null);
    // The summary is not a question to come back to: the next visit starts from the top.
    setProgress((current) => ({ ...current, ...patch, step }));
    writeProgress(guildId, { ...patch, step: step === DONE ? 0 : step });
  };

  const { step } = progress;
  const config: GuildConfig = { ...settings.config, ...progress.draft };
  const pending = changedSettings(config, settings.config);
  const current = SETUP_STEPS[step];
  const touched = current?.fields.some((field) => field in pending);

  const advance = async (skip: boolean) => {
    const draft = Object.fromEntries(Object.entries(pending).filter(([field]) => !skip || !current.fields.includes(field as keyof GuildConfig))) as Partial<GuildConfig>;
    const next = step + 1;
    const finished = next === DONE ? { closed: 'done' as const } : {};
    // Skipping leaves the server alone, except at the end, where answers left open elsewhere would be lost.
    if (!Object.keys(draft).length || (skip && next !== DONE)) return goTo(next, { draft, ...finished });
    setSaving(true);
    setError(null);
    try {
      const kept = await saveGuildSettings(guildId, { ...settings.config, ...draft }, settings.config);
      setSettings({ ...settings, config: kept });
      const saved = SETUP_STEPS.filter(({ fields }) => fields.some((field) => field in draft)).map(({ id }) => id);
      goTo(next, { draft: {}, changed: [...new Set([...progress.changed, ...saved])], ...finished });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The server did not answer.');
    } finally {
      setSaving(false);
    }
  };

  const props = {
    config,
    settings,
    view,
    setView,
    set: (patch: Partial<GuildConfig>) => { setError(null); update({ draft: { ...progress.draft, ...patch } }); },
  };
  const Form = current?.Form;
  const Scene = current?.Scene;

  return (
    <div className="mx-auto w-full max-w-5xl">
      <StepBar step={step} onPick={(index) => goTo(index)} />

      <div className="mt-4 space-y-4 lg:mt-6 lg:grid lg:grid-cols-2 lg:grid-rows-[auto_1fr] lg:items-start lg:gap-x-8 lg:gap-y-4 lg:space-y-0">
        <div>
          <p className="text-xs font-medium text-accent-text">{current ? `Question ${step + 1} of ${DONE}` : 'All done'}</p>
          <h3 ref={heading} tabIndex={-1} className="mt-1 text-xl font-semibold leading-snug text-text-primary outline-none sm:text-2xl">{current ? current.question : 'Bread is ready to play'}</h3>
          <p className="mt-1.5 text-[13px] leading-relaxed text-text-secondary sm:text-sm">{current ? current.intro : 'This is how the server is set now. Pick a line to change it.'}</p>
        </div>

        {/* Stays in sight on tall phones, where the answer being picked can be a screen further down. */}
        <figure className="z-10 overflow-hidden rounded-lg border border-border bg-bg-card max-lg:max-w-xl max-md:[@media(min-height:740px)]:sticky max-md:[@media(min-height:740px)]:top-14 lg:sticky lg:top-8 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <div className="aspect-[440/300]">{Scene ? <Scene key={current.id} {...props} /> : <PlayScene />}</div>
          <figcaption className="border-t border-border px-4 py-3 text-[13px] leading-relaxed text-text-secondary lg:min-h-[66px]">
            {current ? current.caption(props) : <>Join a voice channel in Discord and type <code className="font-semibold text-accent-text">/play</code> with the name of a song. Bread comes in and starts it.</>}
          </figcaption>
        </figure>

        <div>
          {Form ? (
            <>
              <div key={current.id} className="animate-view-in"><Form {...props} /></div>
              <div className="sticky bottom-0 z-10 -mx-4 mt-4 border-t border-border bg-bg-primary px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 md:static md:mx-0 md:border-0 md:px-0 md:pb-0">
                {error && <p role="alert" className="mb-2.5 text-[13px] text-danger">Not saved. {error}</p>}
                <div className="flex items-center gap-2">
                  {step > 0 && (
                    <button type="button" disabled={saving} onClick={() => goTo(step - 1)} className={`${quiet} -ml-2 mr-auto`}><ArrowLeft size={14} aria-hidden="true" /> Back</button>
                  )}
                  {step === 0 && (
                    <button type="button" onClick={() => onOpenView('settings')} className={`${quiet} -ml-2 mr-auto`}>All settings</button>
                  )}
                  <button type="button" disabled={saving} onClick={() => advance(true)} className={quiet}>Skip</button>
                  <button type="button" disabled={saving} onClick={() => advance(false)} className={primary}>
                    {saving ? 'Saving...' : touched ? (step === DONE - 1 ? 'Save and finish' : 'Save and continue') : step === DONE - 1 ? 'Finish' : 'Continue'}
                  </button>
                </div>
              </div>
            </>
          ) : (
            <Finished settings={settings} changed={progress.changed} onPick={(index) => goTo(index)} onOpenView={onOpenView} />
          )}
        </div>
      </div>
    </div>
  );
}
