'use client';

import { useState } from 'react';
import { ArrowRight, X } from 'lucide-react';
import { readProgress, writeProgress } from './progress';
import { InviteScene } from './scenes/InviteScene';
import { SETUP_STEPS } from './setupSteps';

/** The way into the guide from Settings: an invitation at first, one quiet line once it is done or waved off. */
export function SetupEntry({ guildId, onOpen }: { guildId: string; onOpen: () => void }) {
  const [progress, setProgress] = useState(() => readProgress(guildId));
  const started = progress.step > 0 || Object.keys(progress.draft).length > 0;
  const action = started ? 'Continue' : progress.closed === 'done' ? 'Go through it again' : 'Start';

  if (progress.closed) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg border border-border bg-bg-card px-4 py-3 sm:px-5">
        <p className="text-sm text-text-secondary">
          <span className="font-medium text-text-primary">Setup guide.</span> The settings that matter most, one question at a time.
        </p>
        <button type="button" onClick={onOpen} className="inline-flex items-center gap-1.5 rounded-md text-sm font-medium text-accent-text transition-colors hover:text-text-primary cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-text/60">
          {action} <ArrowRight size={14} aria-hidden="true" />
        </button>
      </div>
    );
  }

  return (
    <section aria-labelledby="setup-invite" className="relative overflow-hidden rounded-lg border border-accent/45 bg-bg-card sm:grid sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="border-b border-border sm:order-2 sm:flex sm:items-center sm:border-b-0 sm:border-l sm:bg-[#13121a]">
        <InviteScene />
      </div>
      <div className="px-4 py-4 sm:px-6 sm:py-5">
        <h3 id="setup-invite" className="text-base font-semibold text-text-primary">Set up Bread for this server</h3>
        <p className="mt-1 text-[13px] leading-relaxed text-text-secondary">
          {started
            ? `You stopped at question ${Math.min(progress.step, SETUP_STEPS.length - 1) + 1} of ${SETUP_STEPS.length}. What you picked is still there.`
            : 'Six questions: who controls the music, where Bread writes, how loud it gets. Each one shows you what the answer does.'}
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button type="button" onClick={onOpen} className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-accent-hover cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-text/60">
            {started ? 'Continue' : 'Start'}
          </button>
          <button
            type="button"
            onClick={() => { writeProgress(guildId, { closed: 'dismissed' }); setProgress((current) => ({ ...current, closed: 'dismissed' })); }}
            className="inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-sm text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-text/60"
          >
            <X size={14} aria-hidden="true" /> Not now
          </button>
        </div>
      </div>
    </section>
  );
}
