export function WhatIfPlaceholder() {
  return (
    <div className="flex-1 min-h-0 flex items-center justify-center p-6">
      <section className="max-w-md w-full rounded-lg bg-surface-container border border-outline-variant p-6 flex flex-col gap-3 text-center">
        <div className="w-10 h-10 rounded-full bg-primary-container border border-primary/40 flex items-center justify-center mx-auto">
          <span className="material-symbols-outlined text-[20px] text-primary">
            science
          </span>
        </div>
        <h2 className="font-headline text-headline-md text-on-surface">
          What-If Branch Comparison
        </h2>
        <p className="font-body text-body-md text-on-surface-variant">
          Side-by-side baseline vs. projected experiment comparison, failure memory table, and agent leaderboard will be enabled in the next build step.
        </p>
        <div className="pt-2">
          <span className="inline-flex items-center px-3 py-1 rounded-full bg-surface-container-low border border-outline-variant font-label text-label-md text-on-surface-variant">
            Placeholder tab
          </span>
        </div>
      </section>
    </div>
  );
}
