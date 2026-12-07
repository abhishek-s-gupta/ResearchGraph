import { useMemo, useState } from "react";
import type {
  AgentRecord,
  FailureMemoryRecord,
  NodeRecord,
  TimelineEventRecord,
} from "../types";

interface WhatIfComparisonViewProps {
  nodes: NodeRecord[];
  failureMemory: FailureMemoryRecord[];
  timelineEvents: TimelineEventRecord[];
  agents: AgentRecord[];
  readOnly?: boolean;
}

const SPARKLINE_COLORS: Record<string, string> = {
  warning: "#F59E0B",
  secondary: "#8B5CF6",
  success: "#22C55E",
  primary: "#3B82F6",
};

const AVATAR_STYLES: Record<string, { container: string; text: string }> = {
  warning: {
    container: "bg-warning-container border-warning/50",
    text: "text-on-warning-container",
  },
  secondary: {
    container: "bg-secondary-container border-secondary/50",
    text: "text-on-secondary-container",
  },
  success: {
    container: "bg-success-container border-success/50",
    text: "text-on-success-container",
  },
  primary: {
    container: "bg-primary-container border-primary/50",
    text: "text-on-primary-container",
  },
};

function buildSparklinePoints(history: number[]): string {
  const values = history.length >= 2 ? history : [72, 74, 73, 76, 79, 81];
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(1, max - min);
  return values
    .map((val, idx) => {
      const x = Math.round(2 + (idx / (values.length - 1)) * 60);
      const y = Math.round(20 - ((val - min) / span) * 16);
      return `${x},${y}`;
    })
    .join(" ");
}

function getStatusChip(eventType: string): { label: string; classes: string } {
  if (eventType.includes("fail")) {
    return {
      label: "Retired",
      classes: "bg-error-container text-on-error-container border-error/40",
    };
  }
  if (eventType.includes("memory") || eventType.includes("approval")) {
    return {
      label: "Merged",
      classes:
        "bg-secondary-container text-on-secondary-container border-secondary/40",
    };
  }
  return {
    label: "Spawned",
    classes: "bg-success-container text-on-success-container border-success/40",
  };
}

export function WhatIfComparisonView({
  nodes,
  failureMemory,
  timelineEvents,
  agents,
  readOnly = false,
}: WhatIfComparisonViewProps) {
  const [editingParams, setEditingParams] = useState(false);
  const [layers, setLayers] = useState<4 | 6 | 8>(6);
  const [schedule, setSchedule] = useState<"cosine" | "fixed">("cosine");
  const [warmupSteps, setWarmupSteps] = useState(400);
  const [launchedRun, setLaunchedRun] = useState(false);

  const resultNode = useMemo(
    () => nodes.find((n) => n.node_type === "result") ?? null,
    [nodes]
  );
  const codeNode = useMemo(
    () => nodes.find((n) => n.node_type === "code") ?? null,
    [nodes]
  );

  const baseBleu =
    typeof resultNode?.metadata_json?.bleu === "number"
      ? (resultNode.metadata_json.bleu as number)
      : 21.3;
  const paperBleu =
    typeof resultNode?.metadata_json?.paper_bleu === "number"
      ? (resultNode.metadata_json.paper_bleu as number)
      : 27.3;
  const basePct =
    typeof resultNode?.metadata_json?.reproduced_pct === "number"
      ? (resultNode.metadata_json.reproduced_pct as number)
      : 78;

  // Dynamic projected metrics based on editable What-If branch parameters
  const layerDelta = layers === 6 ? 2.4 : layers === 8 ? 3.1 : 0;
  const schedDelta = schedule === "cosine" ? 1.1 : 0;
  const projectedBleu = Number((baseBleu + layerDelta + schedDelta).toFixed(1));
  const deltaBleu = Number((projectedBleu - baseBleu).toFixed(1));
  const projectedPct = Math.min(99, Math.round((projectedBleu / paperBleu) * 100));
  const estMinutes = layers === 6 ? 54 : layers === 8 ? 72 : 38;
  const estParams = layers === 6 ? "16.2M" : layers === 8 ? "21.0M" : "11.4M";
  const estRam = layers === 6 ? "3.9 GB" : layers === 8 ? "5.1 GB" : "2.8 GB";

  const sortedAgents = useMemo(
    () => [...agents].sort((a, b) => b.score - a.score),
    [agents]
  );

  const logEvents = useMemo(
    () => [...timelineEvents].slice(-4).reverse(),
    [timelineEvents]
  );

  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-gutter-sm flex flex-col gap-gutter-lg">
      {/* Section Header */}
      <div className="flex items-center justify-between gap-gutter-md flex-wrap">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg text-on-surface">
            What-if branch comparison
          </h1>
          <p className="font-body text-body-md text-on-surface-variant">
            Comparing verified baseline (4 layers) against projected {layers}-layer{" "}
            {schedule} schedule on Multi30k CPU.
          </p>
        </div>

        <div className="flex items-center gap-gutter-sm">
          {!readOnly && (
            <>
              <button
                type="button"
                onClick={() => setEditingParams((prev) => !prev)}
                className="inline-flex items-center gap-gutter-xs px-gutter-md h-8 rounded bg-surface-container text-on-surface border border-outline-variant hover:bg-surface-container-high transition-colors duration-state-change ease-state-change"
              >
                <span
                  className="material-symbols-outlined text-[16px] text-on-surface-variant"
                  aria-hidden="true"
                >
                  tune
                </span>
                <span className="font-label text-label-lg">Edit parameters</span>
              </button>

              <button
                type="button"
                onClick={() => setLaunchedRun(true)}
                className="inline-flex items-center gap-gutter-xs px-gutter-md h-8 rounded bg-success text-on-success hover:opacity-90 transition-opacity duration-state-change ease-state-change"
              >
                <span
                  className="material-symbols-outlined text-[16px]"
                  aria-hidden="true"
                >
                  play_arrow
                </span>
                <span className="font-label text-label-lg">
                  {launchedRun ? "Run #3 queued" : "Launch Run #3"}
                </span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Interactive Parameter Editor */}
      {editingParams && !readOnly && (
        <section className="rounded-md bg-surface-container-low border border-outline-variant p-gutter-md grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-md text-on-surface-variant">
              Encoder / Decoder Layers
            </span>
            <select
              value={layers}
              onChange={(e) => setLayers(Number(e.target.value) as 4 | 6 | 8)}
              className="h-8 px-2.5 rounded bg-surface-container border border-outline-variant text-body-sm text-on-surface focus:outline-none focus:border-primary"
            >
              <option value={4}>4 layers (baseline)</option>
              <option value={6}>6 layers (recommended)</option>
              <option value={8}>8 layers (deep)</option>
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-label text-label-md text-on-surface-variant">
              LR Schedule
            </span>
            <select
              value={schedule}
              onChange={(e) => setSchedule(e.target.value as "cosine" | "fixed")}
              className="h-8 px-2.5 rounded bg-surface-container border border-outline-variant text-body-sm text-on-surface focus:outline-none focus:border-primary"
            >
              <option value="cosine">Cosine decay</option>
              <option value="fixed">Fixed LR</option>
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-label text-label-md text-on-surface-variant">
              Warmup Steps
            </span>
            <input
              type="number"
              min={100}
              max={4000}
              step={100}
              value={warmupSteps}
              onChange={(e) => setWarmupSteps(Number(e.target.value) || 400)}
              className="h-8 px-2.5 rounded bg-surface-container border border-outline-variant font-mono text-mono-md text-on-surface focus:outline-none focus:border-primary"
            />
          </label>
        </section>
      )}

      {/* Top Row: Side-by-Side Result Cards + Explanation Card */}
      <section
        aria-label="Result comparison"
        className="grid grid-cols-12 gap-gutter-md items-stretch"
      >
        {/* Result Card A: Baseline */}
        <article className="col-span-12 xl:col-span-4 h-full rounded-md bg-surface-container border border-outline-variant p-gutter-md flex flex-col justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-md">
            <header className="flex items-start justify-between gap-gutter-sm">
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface-variant">
                  Baseline · Run #2
                </span>
                <h2 className="font-headline text-headline-md text-on-surface">
                  4 layers · Fixed LR
                </h2>
              </div>
              <span className="inline-flex items-center px-gutter-sm py-0.5 rounded-full bg-primary-container text-on-primary-container border border-primary/40">
                <span className="font-label text-label-md">Verified</span>
              </span>
            </header>

            <div className="rounded bg-surface-container-low border border-outline-variant p-gutter-md flex items-baseline justify-between">
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface-variant">
                  Validation BLEU
                </span>
                <p className="font-display text-display-lg text-on-surface tabular-nums">
                  {baseBleu}
                </p>
              </div>
              <span className="font-label text-label-md text-on-surface-variant tabular-nums">
                {basePct}% of paper ({paperBleu})
              </span>
            </div>

            <dl className="grid grid-cols-2 gap-gutter-sm">
              <div className="rounded bg-surface-container-low border border-outline-variant px-gutter-sm py-gutter-sm">
                <dt className="font-label text-label-md text-on-surface-variant">
                  Wall-clock
                </dt>
                <dd className="font-mono text-mono-md text-on-surface tabular-nums">
                  38 min
                </dd>
              </div>
              <div className="rounded bg-surface-container-low border border-outline-variant px-gutter-sm py-gutter-sm">
                <dt className="font-label text-label-md text-on-surface-variant">
                  Parameters
                </dt>
                <dd className="font-mono text-mono-md text-on-surface tabular-nums">
                  11.4M
                </dd>
              </div>
              <div className="rounded bg-surface-container-low border border-outline-variant px-gutter-sm py-gutter-sm">
                <dt className="font-label text-label-md text-on-surface-variant">
                  Peak RAM
                </dt>
                <dd className="font-mono text-mono-md text-on-surface tabular-nums">
                  2.8 GB
                </dd>
              </div>
              <div className="rounded bg-surface-container-low border border-outline-variant px-gutter-sm py-gutter-sm">
                <dt className="font-label text-label-md text-on-surface-variant">
                  Epochs
                </dt>
                <dd className="font-mono text-mono-md text-on-surface tabular-nums">
                  5 / 5
                </dd>
              </div>
            </dl>
          </div>

          <footer className="pt-gutter-sm border-t border-outline-variant flex items-center justify-between">
            <span className="font-mono text-mono-sm text-on-surface-variant">
              {codeNode?.title ?? "train_small.py"} · commit 8f3a1c
            </span>
            <span className="font-label text-label-md text-on-surface-variant">
              CPU 4 threads
            </span>
          </footer>
        </article>

        {/* Result Card B: What-If Branch */}
        <article className="col-span-12 xl:col-span-4 h-full rounded-md bg-surface-container border border-success/60 glow-active-branch p-gutter-md flex flex-col justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-md">
            <header className="flex items-start justify-between gap-gutter-sm">
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-success">
                  What-If Branch · Run #3
                </span>
                <h2 className="font-headline text-headline-md text-on-surface">
                  {layers} layers · {schedule === "cosine" ? "Cosine LR" : "Fixed LR"}
                </h2>
              </div>
              <span className="inline-flex items-center px-gutter-sm py-0.5 rounded-full bg-success-container text-on-success-container border border-success/40">
                <span className="font-label text-label-md">
                  {launchedRun ? "Queued" : "Projected"}
                </span>
              </span>
            </header>

            <div className="rounded bg-surface-container-low border border-success/40 p-gutter-md flex items-baseline justify-between">
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface-variant">
                  Projected BLEU
                </span>
                <div className="flex items-center gap-gutter-sm">
                  <p className="font-display text-display-lg text-on-surface tabular-nums">
                    {projectedBleu}
                  </p>
                  <span className="font-label text-label-lg text-success tabular-nums">
                    +{deltaBleu}
                  </span>
                </div>
              </div>
              <span className="font-label text-label-md text-success tabular-nums">
                {projectedPct}% of paper ({paperBleu})
              </span>
            </div>

            <dl className="grid grid-cols-2 gap-gutter-sm">
              <div className="rounded bg-surface-container-low border border-outline-variant px-gutter-sm py-gutter-sm">
                <dt className="font-label text-label-md text-on-surface-variant">
                  Est. wall-clock
                </dt>
                <dd className="font-mono text-mono-md text-on-surface tabular-nums">
                  {estMinutes} min (+{estMinutes - 38}m)
                </dd>
              </div>
              <div className="rounded bg-surface-container-low border border-outline-variant px-gutter-sm py-gutter-sm">
                <dt className="font-label text-label-md text-on-surface-variant">
                  Parameters
                </dt>
                <dd className="font-mono text-mono-md text-on-surface tabular-nums">
                  {estParams}
                </dd>
              </div>
              <div className="rounded bg-surface-container-low border border-outline-variant px-gutter-sm py-gutter-sm">
                <dt className="font-label text-label-md text-on-surface-variant">
                  Est. peak RAM
                </dt>
                <dd className="font-mono text-mono-md text-on-surface tabular-nums">
                  {estRam}
                </dd>
              </div>
              <div className="rounded bg-surface-container-low border border-outline-variant px-gutter-sm py-gutter-sm">
                <dt className="font-label text-label-md text-on-surface-variant">
                  Warmup steps
                </dt>
                <dd className="font-mono text-mono-md text-on-surface tabular-nums">
                  {warmupSteps}
                </dd>
              </div>
            </dl>
          </div>

          <footer className="pt-gutter-sm border-t border-outline-variant flex items-center justify-between gap-gutter-sm">
            <span className="font-mono text-mono-sm text-on-surface-variant truncate">
              branch {layers}L-{schedule === "cosine" ? "cos" : "fix"}
            </span>
            <span className="font-label text-label-md text-success tabular-nums shrink-0">
              89% confidence
            </span>
          </footer>
        </article>

        {/* Explanation Card */}
        <article className="col-span-12 xl:col-span-4 h-full rounded-md bg-surface-container border border-outline-variant p-gutter-md flex flex-col justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-md">
            <header className="flex items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-sm">
                <span
                  className="material-symbols-outlined text-[18px] text-primary"
                  aria-hidden="true"
                >
                  psychology
                </span>
                <h2 className="font-headline text-headline-md text-on-surface">
                  Why {layers} layers wins
                </h2>
              </div>
              <span className="font-label text-label-md text-on-surface-variant">
                Reader + Runner
              </span>
            </header>

            <p className="font-body text-body-md text-on-surface">
              Adding encoder-decoder depth resolves the long-clause attention
              bottleneck observed in Run #2 validation translations, while{" "}
              {schedule} scheduling stabilizes late-epoch updates.
            </p>

            <ul className="flex flex-col gap-gutter-sm">
              <li className="rounded bg-surface-container-low border border-outline-variant p-gutter-sm flex items-center gap-gutter-sm">
                <span className="w-2 h-2 rounded-full bg-success shrink-0" />
                <div>
                  <p className="font-title text-title-sm text-on-surface">
                    Compositional depth (+{layerDelta} BLEU)
                  </p>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Captures nested German-English clauses above 22 tokens.
                  </p>
                </div>
              </li>
              <li className="rounded bg-surface-container-low border border-outline-variant p-gutter-sm flex items-center gap-gutter-sm">
                <span className="w-2 h-2 rounded-full bg-primary shrink-0" />
                <div>
                  <p className="font-title text-title-sm text-on-surface">
                    Cosine schedule (+{schedDelta} BLEU)
                  </p>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Smooths gradient norms after epoch 3 on small batches.
                  </p>
                </div>
              </li>
              <li className="rounded bg-surface-container-low border border-outline-variant p-gutter-sm flex items-center gap-gutter-sm">
                <span className="w-2 h-2 rounded-full bg-warning shrink-0" />
                <div>
                  <p className="font-title text-title-sm text-on-surface">
                    CPU budget trade-off
                  </p>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    +{Math.round(((estMinutes - 38) / 38) * 100)}% wall-clock
                    time, safely within 8 GB laptop RAM.
                  </p>
                </div>
              </li>
            </ul>
          </div>
        </article>
      </section>

      {/* Bottom Row: Failure-Memory Table, Controller Log, Agent Leaderboard */}
      <section
        aria-label="Memory, controller log, and agent leaderboard"
        className="grid grid-cols-12 gap-gutter-md items-stretch"
      >
        {/* Failure-Memory Table */}
        <div className="col-span-12 xl:col-span-5 flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between">
            <h2 className="font-title text-title-md text-on-surface">
              Failure memory
            </h2>
            <span className="font-label text-label-md text-on-surface-variant tabular-nums">
              {failureMemory.length} patterns indexed
            </span>
          </div>

          <div className="flex-1 rounded-md bg-surface-container-low border border-outline-variant overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead className="bg-surface-container border-b border-outline-variant">
                <tr>
                  <th scope="col" className="px-gutter-md py-gutter-sm">
                    <span className="font-label text-label-md text-on-surface-variant">
                      Error signature
                    </span>
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm">
                    <span className="font-label text-label-md text-on-surface-variant">
                      Saved fix
                    </span>
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm text-right">
                    <span className="font-label text-label-md text-on-surface-variant">
                      Reused
                    </span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {failureMemory.map((item) => (
                  <tr
                    key={item.id}
                    className="hover:bg-surface-container/60 transition-colors duration-state-change"
                  >
                    <td className="px-gutter-md py-gutter-sm">
                      <span className="font-mono text-mono-sm text-on-error-container">
                        {item.error_signature}
                      </span>
                    </td>
                    <td className="px-gutter-md py-gutter-sm">
                      <span className="font-body text-body-sm text-on-surface">
                        {item.saved_fix}
                      </span>
                    </td>
                    <td className="px-gutter-md py-gutter-sm text-right">
                      <span className="font-mono text-mono-sm text-success tabular-nums">
                        {item.reuse_count}x
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Controller Log */}
        <div className="col-span-12 xl:col-span-4 flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between">
            <h2 className="font-title text-title-md text-on-surface">
              Controller log
            </h2>
            <span className="font-label text-label-md text-on-surface-variant">
              Auto-orchestrator
            </span>
          </div>

          <div className="flex-1 rounded-md bg-surface-container-low border border-outline-variant p-gutter-md flex flex-col justify-between gap-gutter-sm">
            <ul className="flex flex-col gap-gutter-sm">
              {logEvents.map((evt, idx) => {
                const timeStr =
                  typeof evt.payload?.time === "string" ? evt.payload.time : "12:00";
                const chip = getStatusChip(evt.event_type);
                const isLast = idx === logEvents.length - 1;
                return (
                  <li
                    key={evt.id}
                    className={`flex items-start justify-between gap-gutter-sm ${
                      isLast ? "" : "pb-gutter-sm border-b border-outline-variant"
                    }`}
                  >
                    <div className="flex items-start gap-gutter-sm">
                      <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums pt-0.5">
                        {timeStr}
                      </span>
                      <p className="font-body text-body-sm text-on-surface">
                        {evt.actor}: {evt.summary}
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center px-gutter-sm py-0.5 rounded-full border shrink-0 ${chip.classes}`}
                    >
                      <span className="font-label text-label-md">{chip.label}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        {/* Agent Score Leaderboard */}
        <div className="col-span-12 xl:col-span-3 flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between">
            <h2 className="font-title text-title-md text-on-surface">
              Agent leaderboard
            </h2>
            <span className="font-label text-label-md text-on-surface-variant">
              7d trend
            </span>
          </div>

          <div className="flex-1 rounded-md bg-surface-container-low border border-outline-variant p-gutter-md flex flex-col justify-between gap-gutter-sm">
            <ul className="flex flex-col gap-gutter-sm">
              {sortedAgents.map((agent, idx) => {
                const palette =
                  AVATAR_STYLES[agent.color_token] ?? AVATAR_STYLES.primary;
                const stroke =
                  SPARKLINE_COLORS[agent.color_token] ?? SPARKLINE_COLORS.primary;
                const isLast = idx === sortedAgents.length - 1;
                return (
                  <li
                    key={agent.id}
                    className={`flex items-center justify-between gap-gutter-sm ${
                      isLast ? "" : "pb-gutter-sm border-b border-outline-variant"
                    }`}
                  >
                    <div className="flex items-center gap-gutter-sm min-w-0">
                      <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums w-5">
                        #{idx + 1}
                      </span>
                      <div
                        className={`w-7 h-7 rounded-full border flex items-center justify-center shrink-0 ${palette.container}`}
                      >
                        <span className={`font-label text-label-md ${palette.text}`}>
                          {agent.avatar_label}
                        </span>
                      </div>
                      <span className="font-title text-title-sm text-on-surface truncate">
                        {agent.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-gutter-sm shrink-0">
                      <svg
                        className="w-12 h-5"
                        viewBox="0 0 64 24"
                        fill="none"
                        aria-hidden="true"
                      >
                        <polyline
                          points={buildSparklinePoints(agent.score_history)}
                          stroke={stroke}
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                      <span
                        className={`font-mono text-mono-md tabular-nums w-6 text-right ${palette.text}`}
                      >
                        {agent.score}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}
