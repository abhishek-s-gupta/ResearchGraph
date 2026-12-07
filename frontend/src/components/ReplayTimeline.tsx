import { useRef, useState } from "react";

const MILESTONES = [
  { label: "Added", dotClass: "bg-primary", step: 1 },
  { label: "Clustered", dotClass: "bg-warning", step: 2 },
  { label: "Run 1", dotClass: "bg-secondary", step: 3 },
  { label: "Fail", dotClass: "bg-error", step: 4 },
  { label: "Fix", dotClass: "bg-on-surface-variant", step: 5 },
  { label: "Run 2", dotClass: "bg-success", step: 6 },
];

export function ReplayTimeline() {
  const totalSteps = 8;
  const [step, setStep] = useState(6);
  const trackRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);

  const percent = Math.max(4, Math.min(96, Math.round(((step - 1) / (totalSteps - 1)) * 100)));

  const updateFromClientX = (clientX: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const nextStep = Math.round(ratio * (totalSteps - 1)) + 1;
    setStep(nextStep);
  };

  return (
    <section
      aria-label="Replay timeline"
      className="rounded-md bg-surface-container-low border border-outline-variant p-gutter-md flex flex-col gap-gutter-sm shrink-0 select-none"
    >
      <div className="flex items-center justify-between">
        <h2 className="font-title text-title-md text-on-surface">
          Replay timeline
        </h2>
        <span className="font-body text-body-sm text-on-surface-variant">
          Day 1 to now
        </span>
      </div>

      <div className="relative pt-gutter-lg pb-gutter-xs">
        {/* Step Callout */}
        <div
          className="absolute top-0 -translate-x-1/2 transition-all duration-75"
          style={{ left: `${percent}%` }}
        >
          <span className="font-label text-label-md text-on-surface tabular-nums whitespace-nowrap">
            Step {step} of {totalSteps}
          </span>
        </div>

        {/* Track */}
        <div
          ref={trackRef}
          onPointerDown={(e) => {
            draggingRef.current = true;
            (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
            updateFromClientX(e.clientX);
          }}
          onPointerMove={(e) => {
            if (draggingRef.current) {
              updateFromClientX(e.clientX);
            }
          }}
          onPointerUp={() => {
            draggingRef.current = false;
          }}
          className="relative h-1.5 rounded-full bg-surface-container-highest flex items-center cursor-pointer"
        >
          <div
            className="h-full rounded-full bg-primary transition-all duration-75"
            style={{ width: `${percent}%` }}
          />

          {/* Milestone Dots */}
          <div className="absolute inset-x-0 grid grid-cols-6 pr-16 pointer-events-none">
            {MILESTONES.map((m) => (
              <div key={m.label} className="flex justify-center">
                <span
                  className={`w-3 h-3 rounded-full ${m.dotClass} border-2 border-surface`}
                />
              </div>
            ))}
          </div>

          {/* Draggable Scrubber Handle */}
          <button
            type="button"
            aria-label={`Replay step ${step} of ${totalSteps}`}
            style={{ left: `${percent}%` }}
            className="absolute -translate-x-1/2 w-5 h-5 rounded-full bg-on-surface border-4 border-primary glow-knob cursor-grab active:cursor-grabbing"
          />
        </div>

        {/* Milestone Labels */}
        <div className="grid grid-cols-6 pr-16 mt-2">
          {MILESTONES.map((m) => (
            <button
              key={m.label}
              type="button"
              onClick={() => setStep(m.step)}
              className="font-label text-label-md text-on-surface-variant hover:text-on-surface transition-colors text-center"
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      <p className="font-body text-body-sm text-on-surface-variant">
        Drag to replay how the map grew
      </p>
    </section>
  );
}
