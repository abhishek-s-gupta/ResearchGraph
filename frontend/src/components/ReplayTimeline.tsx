const MILESTONES = [
  { label: "Added", dotClass: "bg-primary" },
  { label: "Clustered", dotClass: "bg-warning" },
  { label: "Run 1", dotClass: "bg-secondary" },
  { label: "Fail", dotClass: "bg-error" },
  { label: "Fix", dotClass: "bg-on-surface-variant" },
  { label: "Run 2", dotClass: "bg-success" },
];

export function ReplayTimeline() {
  return (
    <section
      aria-label="Replay timeline"
      className="rounded-md bg-surface-container-low border border-outline-variant p-gutter-md flex flex-col gap-gutter-sm shrink-0"
    >
      <div className="flex items-center justify-between">
        <h2 className="font-title text-title-md text-on-surface">Replay timeline</h2>
        <span className="font-body text-body-sm text-on-surface-variant">Day 1 to now</span>
      </div>

      <div className="relative pt-gutter-lg pb-gutter-xs">
        {/* Step Callout */}
        <div className="absolute top-0 left-[73%] -translate-x-1/2">
          <span className="font-label text-label-md text-on-surface tabular-nums">
            Step 6 of 8
          </span>
        </div>

        {/* Track */}
        <div className="relative h-1.5 rounded-full bg-surface-container-highest flex items-center">
          <div className="h-full w-[73%] rounded-full bg-primary" />

          {/* Milestone Dots */}
          <div className="absolute inset-x-0 flex items-center justify-between px-2">
            {MILESTONES.map((m) => (
              <div key={m.label} className="flex flex-col items-center">
                <span className={`w-3 h-3 rounded-full ${m.dotClass} border-2 border-surface`} />
              </div>
            ))}
            {/* Active Scrubber Knob */}
            <div className="flex flex-col items-center">
              <button
                type="button"
                aria-label="Replay step 6 of 8"
                className="w-5 h-5 rounded-full bg-on-surface border-4 border-primary glow-knob cursor-grab"
              />
            </div>
            <div className="w-3" />
          </div>
        </div>

        {/* Milestone Labels */}
        <div className="flex items-center justify-between mt-gutter-sm pr-12">
          {MILESTONES.map((m) => (
            <span
              key={m.label}
              className="font-label text-label-md text-on-surface-variant"
            >
              {m.label}
            </span>
          ))}
          <span className="w-8" />
        </div>
      </div>

      <p className="font-body text-body-sm text-on-surface-variant">
        Drag to replay how the map grew
      </p>
    </section>
  );
}
