import { useMemo, useState } from "react";
import { api } from "../api";
import type {
  AgentActionRecord,
  AgentRecord,
  ExperimentRecord,
  FailureMemoryRecord,
} from "../types";

interface WhatIfComparisonViewProps {
  workspaceId: string;
  experiments: ExperimentRecord[];
  failureMemory: FailureMemoryRecord[];
  agentActions: AgentActionRecord[];
  agents: AgentRecord[];
  agentsPaused: boolean;
  readOnly?: boolean;
  onSwitchToGraph?: () => void;
}

const QUICK_CHIPS = [
  "learning rate x2",
  "6 layers",
  "batch size 16",
  "cosine schedule",
];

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

function formatDuration(exp: ExperimentRecord | null): string {
  if (!exp) return "—";
  if (typeof exp.duration_seconds === "number") {
    return exp.duration_seconds >= 60
      ? `${(exp.duration_seconds / 60).toFixed(1)} min`
      : `${exp.duration_seconds.toFixed(1)}s`;
  }
  if (typeof exp.wall_clock_minutes === "number") {
    return `${exp.wall_clock_minutes} min`;
  }
  return "—";
}

function getDurationSeconds(exp: ExperimentRecord | null): number {
  if (!exp) return 0;
  if (typeof exp.duration_seconds === "number") return exp.duration_seconds;
  if (typeof exp.wall_clock_minutes === "number") return exp.wall_clock_minutes * 60;
  return 0;
}

function formatActionTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "now";
  return date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function getActionChip(status: string): { label: string; classes: string } {
  if (status === "rejected" || status === "failed" || status === "ignored") {
    return {
      label: status,
      classes: "bg-error-container text-on-error-container border-error/40",
    };
  }
  if (status === "redirected" || status === "pending_approval") {
    return {
      label: status === "pending_approval" ? "Gated" : "Redirected",
      classes:
        "bg-secondary-container text-on-secondary-container border-secondary/40",
    };
  }
  return {
    label: status === "running" ? "Running" : "Completed",
    classes: "bg-success-container text-on-success-container border-success/40",
  };
}

export function WhatIfComparisonView({
  workspaceId,
  experiments,
  failureMemory,
  agentActions,
  agents,
  agentsPaused,
  readOnly = false,
  onSwitchToGraph,
}: WhatIfComparisonViewProps) {
  const [prompt, setPrompt] = useState("");
  const [selectedWhatIfId, setSelectedWhatIfId] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const baselineExp = useMemo(() => {
    return (
      experiments.find((e) => e.is_baseline) ??
      experiments.find((e) => e.status === "completed" && !e.parent_experiment_id) ??
      experiments[0] ??
      null
    );
  }, [experiments]);

  const whatIfRuns = useMemo(
    () =>
      experiments.filter(
        (e) =>
          Boolean(e.parent_experiment_id) ||
          Boolean(e.what_if_prompt) ||
          e.is_projected
      ),
    [experiments]
  );

  const activeWhatIf = useMemo(() => {
    if (selectedWhatIfId) {
      const found = whatIfRuns.find((e) => e.id === selectedWhatIfId);
      if (found) return found;
    }
    return whatIfRuns[0] ?? null;
  }, [whatIfRuns, selectedWhatIfId]);

  const runnerWorking = agents.some(
    (a) => a.name === "Runner" && a.status === "working"
  );

  const handleRunWhatIf = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = prompt.trim();
    if (!clean || readOnly || agentsPaused || submitting) return;
    setSubmitting(true);
    setNotice(null);
    try {
      const res = await api.runWhatIf({
        workspace_id: workspaceId,
        prompt: clean,
        baseline_experiment_id: baselineExp?.id ?? null,
      });
      if (res.requires_approval) {
        setNotice(
          "What-If requires a package install and was paused at the approval gate. Switch to Graph / Agent team to approve."
        );
      } else {
        setPrompt("");
        setSelectedWhatIfId("");
      }
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Failed to run What-If");
    } finally {
      setSubmitting(false);
    }
  };

  const handleChipClick = (chip: string) => {
    setPrompt((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return chip;
      if (trimmed.toLowerCase().includes(chip.toLowerCase())) return trimmed;
      return `${trimmed}, ${chip}`;
    });
  };

  const baseBleu =
    typeof baselineExp?.metrics?.bleu === "number"
      ? (baselineExp.metrics.bleu as number)
      : 0;
  const baseLoss =
    typeof baselineExp?.metrics?.loss === "number"
      ? (baselineExp.metrics.loss as number)
      : 0;
  const basePaperBleu =
    typeof baselineExp?.metrics?.paper_bleu === "number"
      ? (baselineExp.metrics.paper_bleu as number)
      : 27.3;
  const basePct =
    typeof baselineExp?.metrics?.reproduced_pct === "number"
      ? (baselineExp.metrics.reproduced_pct as number)
      : Math.round((baseBleu / basePaperBleu) * 100);

  const newBleu =
    typeof activeWhatIf?.metrics?.bleu === "number"
      ? (activeWhatIf.metrics.bleu as number)
      : 0;
  const newLoss =
    typeof activeWhatIf?.metrics?.loss === "number"
      ? (activeWhatIf.metrics.loss as number)
      : 0;
  const newPct =
    typeof activeWhatIf?.metrics?.reproduced_pct === "number"
      ? (activeWhatIf.metrics.reproduced_pct as number)
      : Math.round((newBleu / basePaperBleu) * 100);

  const bleuDelta = Number((newBleu - baseBleu).toFixed(1));
  const maxBleu = Math.max(basePaperBleu, baseBleu, newBleu, 1);
  const maxLoss = Math.max(baseLoss, newLoss, 1.5);
  const baseSec = getDurationSeconds(baselineExp);
  const newSec = getDurationSeconds(activeWhatIf);
  const maxSec = Math.max(baseSec, newSec, 1);

  const sortedAgents = useMemo(
    () => [...agents].sort((a, b) => b.score - a.score),
    [agents]
  );

  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-gutter-sm flex flex-col gap-gutter-lg">
      {/* Header + What-If Prompt Form */}
      <div className="flex flex-col gap-gutter-sm">
        <div className="flex items-center justify-between gap-gutter-md flex-wrap">
          <div className="flex flex-col gap-gutter-xs">
            <h1 className="font-headline text-headline-lg text-on-surface">
              What-if branch comparison
            </h1>
            <p className="font-body text-body-md text-on-surface-variant">
              Test parameter hypotheses against the baseline run with live CPU
              reproduction and LLM analysis.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {whatIfRuns.length > 1 && (
              <select
                value={activeWhatIf?.id ?? ""}
                onChange={(e) => setSelectedWhatIfId(e.target.value)}
                aria-label="Select what-if run"
                className="h-8 px-2.5 rounded bg-surface-container border border-outline-variant text-body-sm text-on-surface focus:outline-none focus:border-primary"
              >
                {whatIfRuns.map((run) => (
                  <option key={run.id} value={run.id}>
                    {run.name} ({run.status})
                  </option>
                ))}
              </select>
            )}
            {onSwitchToGraph && (
              <button
                type="button"
                onClick={onSwitchToGraph}
                className="inline-flex items-center gap-1.5 px-3 h-8 rounded bg-surface-container text-on-surface border border-outline-variant hover:bg-surface-container-high font-label text-label-md"
              >
                View on Graph
              </button>
            )}
          </div>
        </div>

        {/* Prompt Input & Quick Chips */}
        {!readOnly && (
          <div className="rounded-md bg-surface-container-low border border-outline-variant p-gutter-md flex flex-col gap-2.5">
            <form onSubmit={handleRunWhatIf} className="flex items-center gap-2">
              <div className="flex-1 relative">
                <span
                  className="material-symbols-outlined text-[16px] text-primary absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                >
                  science
                </span>
                <input
                  type="text"
                  disabled={agentsPaused || submitting || runnerWorking}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="Try a What-If: e.g. 6 layers with learning rate x2 and batch size 16..."
                  className="w-full h-9 pl-9 pr-3 rounded bg-surface-container border border-outline-variant text-body-md text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-primary disabled:opacity-50"
                />
              </div>
              <button
                type="submit"
                disabled={
                  agentsPaused || submitting || runnerWorking || !prompt.trim()
                }
                className="inline-flex items-center gap-gutter-xs px-gutter-md h-9 rounded bg-success text-on-success hover:opacity-90 transition-opacity duration-state-change disabled:opacity-40 font-label text-label-lg shrink-0"
              >
                <span className="material-symbols-outlined text-[16px]">
                  play_arrow
                </span>
                {runnerWorking
                  ? "Runner running..."
                  : submitting
                    ? "Parsing..."
                    : "Run What-If"}
              </button>
            </form>

            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-label text-label-md text-on-surface-variant">
                Quick chips:
              </span>
              {QUICK_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  disabled={agentsPaused || submitting}
                  onClick={() => handleChipClick(chip)}
                  className="px-2.5 py-0.5 rounded-full bg-surface-container border border-outline-variant hover:border-primary/60 text-label-md font-label text-on-surface transition-colors disabled:opacity-40"
                >
                  + {chip}
                </button>
              ))}
              {agentsPaused && (
                <span className="ml-auto font-label text-label-md text-warning">
                  Agents paused — resume to run What-If
                </span>
              )}
            </div>

            {notice && (
              <p className="rounded bg-warning-container/70 border border-warning/40 px-3 py-1.5 text-body-sm text-on-warning-container">
                {notice}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Top Row: Side-by-Side Result Cards + Why It Differs Card */}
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
                  Baseline · Run #{baselineExp?.run_number ?? 2}
                </span>
                <h2 className="font-headline text-headline-md text-on-surface">
                  {baselineExp?.name ?? "Baseline run"}
                </h2>
              </div>
              <span className="inline-flex items-center px-gutter-sm py-0.5 rounded-full bg-primary-container text-on-primary-container border border-primary/40">
                <span className="font-label text-label-md">
                  {baselineExp?.status ?? "verified"}
                </span>
              </span>
            </header>

            <div className="rounded bg-surface-container-low border border-outline-variant p-gutter-md flex items-baseline justify-between">
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface-variant">
                  Validation BLEU
                </span>
                <p className="font-display text-display-lg text-on-surface tabular-nums">
                  {baseBleu || "—"}
                </p>
              </div>
              <span className="font-label text-label-md text-on-surface-variant tabular-nums">
                {basePct}% of paper ({basePaperBleu})
              </span>
            </div>

            <dl className="grid grid-cols-2 gap-gutter-sm">
              <div className="rounded bg-surface-container-low border border-outline-variant px-gutter-sm py-gutter-sm">
                <dt className="font-label text-label-md text-on-surface-variant">
                  Loss
                </dt>
                <dd className="font-mono text-mono-md text-on-surface tabular-nums">
                  {baseLoss ? baseLoss.toFixed(4) : "—"}
                </dd>
              </div>
              <div className="rounded bg-surface-container-low border border-outline-variant px-gutter-sm py-gutter-sm">
                <dt className="font-label text-label-md text-on-surface-variant">
                  Duration
                </dt>
                <dd className="font-mono text-mono-md text-on-surface tabular-nums">
                  {formatDuration(baselineExp)}
                </dd>
              </div>
              <div className="rounded bg-surface-container-low border border-outline-variant px-gutter-sm py-gutter-sm">
                <dt className="font-label text-label-md text-on-surface-variant">
                  Layers / Sched
                </dt>
                <dd className="font-mono text-mono-md text-on-surface tabular-nums">
                  {String(baselineExp?.parameters?.layers ?? 4)}L ·{" "}
                  {String(baselineExp?.parameters?.lr_schedule ?? "fixed")}
                </dd>
              </div>
              <div className="rounded bg-surface-container-low border border-outline-variant px-gutter-sm py-gutter-sm">
                <dt className="font-label text-label-md text-on-surface-variant">
                  LR / Batch
                </dt>
                <dd className="font-mono text-mono-md text-on-surface tabular-nums">
                  {String(baselineExp?.parameters?.lr ?? 0.005)} /{" "}
                  {String(baselineExp?.parameters?.batch_size ?? 500)}
                </dd>
              </div>
            </dl>
          </div>

          <footer className="pt-gutter-sm border-t border-outline-variant flex items-center justify-between">
            <span className="font-mono text-mono-sm text-on-surface-variant">
              branch {baselineExp?.branch_name ?? "baseline"}
            </span>
            <span className="font-label text-label-md text-on-surface-variant">
              CPU
            </span>
          </footer>
        </article>

        {/* Result Card B: What-If Branch */}
        <article className="col-span-12 xl:col-span-4 h-full rounded-md bg-surface-container border border-success/60 glow-active-branch p-gutter-md flex flex-col justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-md">
            <header className="flex items-start justify-between gap-gutter-sm">
              <div className="flex flex-col gap-gutter-xs min-w-0">
                <span className="font-label text-label-md text-success">
                  What-If Branch · Run #{activeWhatIf?.run_number ?? "—"}
                </span>
                <h2 className="font-headline text-headline-md text-on-surface truncate">
                  {activeWhatIf?.name ?? "No What-If run yet"}
                </h2>
              </div>
              <span
                className={`inline-flex items-center px-gutter-sm py-0.5 rounded-full border shrink-0 ${
                  activeWhatIf?.status === "running"
                    ? "bg-primary-container text-on-primary-container border-primary/40"
                    : activeWhatIf?.is_projected
                      ? "bg-warning-container text-on-warning-container border-warning/40"
                      : "bg-success-container text-on-success-container border-success/40"
                }`}
              >
                <span className="font-label text-label-md">
                  {activeWhatIf?.is_projected
                    ? "Projected"
                    : activeWhatIf?.status ?? "pending"}
                </span>
              </span>
            </header>

            <div className="rounded bg-surface-container-low border border-success/40 p-gutter-md flex items-baseline justify-between">
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface-variant">
                  {activeWhatIf?.is_projected ? "Projected BLEU" : "Measured BLEU"}
                </span>
                <div className="flex items-center gap-gutter-sm">
                  <p className="font-display text-display-lg text-on-surface tabular-nums">
                    {activeWhatIf?.status === "running"
                      ? "..."
                      : newBleu || "—"}
                  </p>
                  {newBleu > 0 && (
                    <span
                      className={`font-label text-label-lg tabular-nums ${
                        bleuDelta >= 0 ? "text-success" : "text-error"
                      }`}
                    >
                      {bleuDelta >= 0 ? `+${bleuDelta}` : bleuDelta}
                    </span>
                  )}
                </div>
              </div>
              <span className="font-label text-label-md text-success tabular-nums">
                {newPct}% of paper ({basePaperBleu})
              </span>
            </div>

            <dl className="grid grid-cols-2 gap-gutter-sm">
              <div className="rounded bg-surface-container-low border border-outline-variant px-gutter-sm py-gutter-sm">
                <dt className="font-label text-label-md text-on-surface-variant">
                  Loss
                </dt>
                <dd className="font-mono text-mono-md text-on-surface tabular-nums">
                  {newLoss ? newLoss.toFixed(4) : "—"}
                </dd>
              </div>
              <div className="rounded bg-surface-container-low border border-outline-variant px-gutter-sm py-gutter-sm">
                <dt className="font-label text-label-md text-on-surface-variant">
                  Duration
                </dt>
                <dd className="font-mono text-mono-md text-on-surface tabular-nums">
                  {formatDuration(activeWhatIf)}
                </dd>
              </div>
              <div className="rounded bg-surface-container-low border border-outline-variant px-gutter-sm py-gutter-sm">
                <dt className="font-label text-label-md text-on-surface-variant">
                  Layers / Sched
                </dt>
                <dd className="font-mono text-mono-md text-on-surface tabular-nums">
                  {String(activeWhatIf?.parameters?.layers ?? 6)}L ·{" "}
                  {String(activeWhatIf?.parameters?.lr_schedule ?? "cosine")}
                </dd>
              </div>
              <div className="rounded bg-surface-container-low border border-outline-variant px-gutter-sm py-gutter-sm">
                <dt className="font-label text-label-md text-on-surface-variant">
                  LR / Batch
                </dt>
                <dd className="font-mono text-mono-md text-on-surface tabular-nums">
                  {String(activeWhatIf?.parameters?.lr ?? 0.005)} /{" "}
                  {String(activeWhatIf?.parameters?.batch_size ?? 500)}
                </dd>
              </div>
            </dl>
          </div>

          <footer className="pt-gutter-sm border-t border-outline-variant flex items-center justify-between gap-gutter-sm">
            <span className="font-mono text-mono-sm text-on-surface-variant truncate">
              branch {activeWhatIf?.branch_name ?? "—"}
            </span>
            <span className="font-label text-label-md text-success tabular-nums shrink-0">
              {activeWhatIf?.parent_experiment_id
                ? `linked to #${baselineExp?.run_number ?? 2}`
                : "preview"}
            </span>
          </footer>
        </article>

        {/* Why It Differs Card (LLM generated) + Metric Bars */}
        <article className="col-span-12 xl:col-span-4 h-full rounded-md bg-surface-container border border-outline-variant p-gutter-md flex flex-col justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-sm">
            <header className="flex items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-sm">
                <span
                  className="material-symbols-outlined text-[18px] text-primary"
                  aria-hidden="true"
                >
                  psychology
                </span>
                <h2 className="font-headline text-headline-md text-on-surface">
                  Why it differs
                </h2>
              </div>
              <div className="flex items-center gap-1.5">
                {activeWhatIf?.explanation_simulated && (
                  <span className="px-1.5 py-0.5 rounded-full bg-warning-container text-on-warning-container border border-warning/40 text-[10px] font-label">
                    simulated
                  </span>
                )}
                <span className="font-label text-label-md text-on-surface-variant">
                  LLM analysis
                </span>
              </div>
            </header>

            <p className="font-body text-body-md text-on-surface">
              {activeWhatIf?.explanation ??
                "Run a What-If branch above to compare real CPU reproduction metrics against the baseline."}
            </p>
          </div>

          {/* Metric Comparison Bars (BLEU, Loss, Time) */}
          <div className="flex flex-col gap-2.5 pt-2 border-t border-outline-variant">
            {/* BLEU Bar */}
            <div className="flex flex-col gap-1">
              <div className="flex justify-between text-[11px] font-label text-on-surface-variant">
                <span>BLEU (higher better)</span>
                <span className="font-mono text-on-surface tabular-nums">
                  {baseBleu} vs {newBleu || "—"}
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <div className="h-2 rounded-full bg-surface-container-low overflow-hidden">
                  <div
                    className="h-full rounded-full bg-primary transition-all duration-300"
                    style={{ width: `${Math.round((baseBleu / maxBleu) * 100)}%` }}
                  />
                </div>
                <div className="h-2 rounded-full bg-surface-container-low overflow-hidden">
                  <div
                    className="h-full rounded-full bg-success transition-all duration-300"
                    style={{ width: `${Math.round((newBleu / maxBleu) * 100)}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Loss Bar */}
            <div className="flex flex-col gap-1">
              <div className="flex justify-between text-[11px] font-label text-on-surface-variant">
                <span>Loss (lower better)</span>
                <span className="font-mono text-on-surface tabular-nums">
                  {baseLoss ? baseLoss.toFixed(3) : "—"} vs{" "}
                  {newLoss ? newLoss.toFixed(3) : "—"}
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <div className="h-2 rounded-full bg-surface-container-low overflow-hidden">
                  <div
                    className="h-full rounded-full bg-primary/80 transition-all duration-300"
                    style={{ width: `${Math.round((baseLoss / maxLoss) * 100)}%` }}
                  />
                </div>
                <div className="h-2 rounded-full bg-surface-container-low overflow-hidden">
                  <div
                    className="h-full rounded-full bg-warning transition-all duration-300"
                    style={{ width: `${Math.round((newLoss / maxLoss) * 100)}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Time Bar */}
            <div className="flex flex-col gap-1">
              <div className="flex justify-between text-[11px] font-label text-on-surface-variant">
                <span>Time</span>
                <span className="font-mono text-on-surface tabular-nums">
                  {formatDuration(baselineExp)} vs {formatDuration(activeWhatIf)}
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <div className="h-2 rounded-full bg-surface-container-low overflow-hidden">
                  <div
                    className="h-full rounded-full bg-primary/70 transition-all duration-300"
                    style={{ width: `${Math.round((baseSec / maxSec) * 100)}%` }}
                  />
                </div>
                <div className="h-2 rounded-full bg-surface-container-low overflow-hidden">
                  <div
                    className="h-full rounded-full bg-secondary transition-all duration-300"
                    style={{ width: `${Math.round((newSec / maxSec) * 100)}%` }}
                  />
                </div>
              </div>
            </div>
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

        {/* Controller Log (real agent_actions) */}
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
            {agentActions.length === 0 ? (
              <p className="font-body text-body-sm text-on-surface-variant">
                No controller actions logged yet.
              </p>
            ) : (
              <ul className="flex flex-col gap-gutter-sm">
                {agentActions.slice(0, 4).map((act, idx, arr) => {
                  const chip = getActionChip(act.status);
                  const isLast = idx === arr.length - 1;
                  return (
                    <li
                      key={act.id}
                      className={`flex items-start justify-between gap-gutter-sm ${
                        isLast ? "" : "pb-gutter-sm border-b border-outline-variant"
                      }`}
                    >
                      <div className="flex items-start gap-gutter-sm min-w-0">
                        <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums pt-0.5 shrink-0">
                          {formatActionTime(act.created_at)}
                        </span>
                        <p className="font-body text-body-sm text-on-surface">
                          {act.agent_name ?? "Agent"}: {act.command_or_detail}
                        </p>
                      </div>
                      <span
                        className={`inline-flex items-center px-gutter-sm py-0.5 rounded-full border shrink-0 ${chip.classes}`}
                      >
                        <span className="font-label text-label-md">
                          {chip.label}
                        </span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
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
