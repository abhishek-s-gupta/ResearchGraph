import { useState } from "react";
import { api } from "../api";
import type {
  AgentActionRecord,
  AgentRecord,
  FailureMemoryRecord,
  PendingApprovalRecord,
} from "../types";

interface RightAgentPanelProps {
  workspaceId: string;
  agents: AgentRecord[];
  pendingApprovals: PendingApprovalRecord[];
  agentActions: AgentActionRecord[];
  failureMemory: FailureMemoryRecord[];
  agentsPaused: boolean;
  readOnly?: boolean;
  onTogglePauseAgents: () => Promise<void>;
  onDataMutated: () => Promise<void>;
}

const AVATAR_STYLES: Record<string, { bg: string; text: string }> = {
  warning: {
    bg: "bg-warning-container border-warning/50",
    text: "text-on-warning-container",
  },
  secondary: {
    bg: "bg-secondary-container border-secondary/50",
    text: "text-on-secondary-container",
  },
  success: {
    bg: "bg-success-container border-success/50",
    text: "text-on-success-container",
  },
  primary: {
    bg: "bg-primary-container border-primary/50",
    text: "text-on-primary-container",
  },
};

function formatActionTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "now";
  return date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function RightAgentPanel({
  workspaceId,
  agents,
  pendingApprovals,
  agentActions,
  failureMemory,
  agentsPaused,
  readOnly = false,
  onTogglePauseAgents,
  onDataMutated,
}: RightAgentPanelProps) {
  const [redirectOpen, setRedirectOpen] = useState(false);
  const [redirectText, setRedirectText] = useState("");
  const [deciding, setDeciding] = useState(false);
  const [startingRun, setStartingRun] = useState(false);
  const [forceFailure, setForceFailure] = useState(true);
  const [gateNotice, setGateNotice] = useState<string | null>(null);
  const [proposeOpen, setProposeOpen] = useState(false);
  const [proposeType, setProposeType] = useState<"install_package" | "run_code">(
    "install_package"
  );
  const [proposeCmd, setProposeCmd] = useState("pip install einops==0.8.0");
  const [proposeReason, setProposeReason] = useState(
    "Needed for tensor reshaping in train_small.py"
  );

  const activeCount = agents.filter((a) => a.status !== "retired").length;
  const agentNameMap = new Map(agents.map((a) => [a.id, a.name]));
  const pendingList = pendingApprovals.filter((p) => p.status === "pending");
  const currentApproval = pendingList[0] ?? null;
  const runnerWorking = agents.some(
    (a) => a.name === "Runner" && a.status === "working"
  );

  const handleRunReproduction = async () => {
    if (readOnly || agentsPaused || runnerWorking) return;
    setStartingRun(true);
    setGateNotice(null);
    try {
      await api.runReproduction({
        workspace_id: workspaceId,
        layers: 4,
        epochs: 5,
        samples: 5000,
        force_failure: forceFailure,
      });
    } catch (err) {
      setGateNotice(err instanceof Error ? err.message : "Failed to start run");
    } finally {
      setStartingRun(false);
    }
  };

  const handleDecision = async (
    approvalId: string,
    decision: "approve" | "reject" | "redirect"
  ) => {
    if (readOnly) return;
    if (decision === "redirect" && !redirectText.trim()) return;
    setDeciding(true);
    setGateNotice(null);
    try {
      await api.decideApproval(approvalId, {
        decision,
        redirect_instruction:
          decision === "redirect" ? redirectText.trim() : undefined,
      });
      setRedirectOpen(false);
      setRedirectText("");
      await onDataMutated();
    } catch (err) {
      setGateNotice(err instanceof Error ? err.message : "Action blocked");
    } finally {
      setDeciding(false);
    }
  };

  const handleProposeRisky = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly || !proposeCmd.trim()) return;
    setGateNotice(null);
    try {
      await api.requestApproval({
        workspace_id: workspaceId,
        agent_name: proposeType === "install_package" ? "Env Fixer" : "Runner",
        action_type: proposeType,
        command: proposeCmd.trim(),
        reason: proposeReason.trim() || undefined,
      });
      setProposeOpen(false);
      await onDataMutated();
    } catch (err) {
      setGateNotice(err instanceof Error ? err.message : "Action blocked");
    }
  };

  return (
    <aside className="w-[340px] shrink-0 border-l border-outline-variant bg-surface p-gutter-md flex flex-col justify-between gap-gutter-md overflow-y-auto">
      <div className="flex flex-col gap-gutter-md">
        {/* Agent Team Header + Pause Agents Toggle */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="font-title text-title-md text-on-surface">
              Agent team
            </h2>
            <span
              className={`font-label text-label-md tabular-nums ${
                agentsPaused ? "text-warning" : "text-success"
              }`}
            >
              {agentsPaused ? "paused" : `${activeCount} active`}
            </span>
          </div>

          {!readOnly && (
            <button
              type="button"
              onClick={() => void onTogglePauseAgents()}
              className={`inline-flex items-center gap-1 px-2.5 h-7 rounded-full border font-label text-label-md transition-colors duration-state-change ${
                agentsPaused
                  ? "bg-warning-container text-on-warning-container border-warning/50 hover:opacity-90"
                  : "bg-surface-container text-on-surface-variant border-outline-variant hover:text-on-surface hover:bg-surface-container-high"
              }`}
            >
              <span className="material-symbols-outlined text-[14px]">
                {agentsPaused ? "play_arrow" : "pause"}
              </span>
              {agentsPaused ? "Resume agents" : "Pause agents"}
            </button>
          )}
        </div>

        {/* Run Reproduction Control */}
        {!readOnly && (
          <div className="rounded-md bg-surface-container-low border border-outline-variant p-2.5 flex flex-col gap-2">
            <button
              type="button"
              disabled={agentsPaused || startingRun || runnerWorking}
              onClick={() => void handleRunReproduction()}
              className="w-full h-8 rounded bg-success text-on-success font-label text-label-lg inline-flex items-center justify-center gap-1.5 hover:opacity-90 transition-opacity duration-state-change disabled:opacity-40"
            >
              <span className="material-symbols-outlined text-[16px]">
                play_arrow
              </span>
              {runnerWorking
                ? "Runner executing..."
                : startingRun
                  ? "Starting run..."
                  : "Run reproduction"}
            </button>
            <label className="flex items-center justify-between gap-2 text-[11px] text-on-surface-variant cursor-pointer">
              <span>Demo mode: force missing sacrebleu</span>
              <input
                type="checkbox"
                checked={forceFailure}
                onChange={(e) => setForceFailure(e.target.checked)}
                className="rounded border-outline bg-surface-container text-primary focus:ring-primary"
              />
            </label>
          </div>
        )}

        {agentsPaused && (
          <div className="rounded bg-warning-container/70 border border-warning/40 px-2.5 py-1.5 font-body text-body-sm text-on-warning-container">
            All new agent actions are blocked until resumed.
          </div>
        )}

        {gateNotice && (
          <div className="rounded bg-error-container border border-error/50 px-2.5 py-1.5 font-body text-body-sm text-on-error-container">
            {gateNotice}
          </div>
        )}

        {/* Agent Cards */}
        <div className="flex flex-col gap-gutter-sm">
          {agents.map((agent) => {
            const palette = AVATAR_STYLES[agent.color_token] ?? AVATAR_STYLES.primary;
            const isWorking = agent.status === "working";
            return (
              <article
                key={agent.id}
                className={`rounded-md bg-surface-container border px-gutter-md py-gutter-sm flex items-center justify-between gap-gutter-sm transition-colors ${
                  isWorking
                    ? "border-primary/70 glow-active-node"
                    : "border-outline-variant"
                }`}
              >
                <div className="flex items-center gap-gutter-sm min-w-0">
                  <div
                    className={`w-8 h-8 rounded-full border flex items-center justify-center shrink-0 ${palette.bg}`}
                  >
                    <span className={`font-label text-label-lg ${palette.text}`}>
                      {agent.avatar_label}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h3 className="font-title text-title-sm text-on-surface">
                        {agent.name}
                      </h3>
                      <span
                        className={`inline-flex items-center gap-1 px-1.5 py-0.2 rounded-full text-[10px] font-label border ${
                          isWorking
                            ? "bg-primary-container text-on-primary-container border-primary/40"
                            : agent.status === "waiting_approval"
                              ? "bg-error-container text-on-error-container border-error/40"
                              : "bg-surface-container-low text-on-surface-variant border-outline-variant"
                        }`}
                      >
                        {isWorking && (
                          <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
                        )}
                        {agent.status}
                      </span>
                    </div>
                    <p className="font-body text-body-sm text-on-surface-variant truncate">
                      {agent.current_task ?? agent.role}
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-headline text-headline-md tabular-nums text-on-surface">
                    <span className={palette.text}>{agent.score}</span>
                  </p>
                  <p className="font-label text-label-sm text-on-surface-variant">
                    score
                  </p>
                </div>
              </article>
            );
          })}
        </div>

        {/* Needs Your Approval Card (from pending_approvals queue) */}
        {currentApproval ? (
          <article className="rounded-md bg-error-container border border-error/60 glow-approval p-gutter-md flex flex-col gap-gutter-sm">
            <header className="flex items-start justify-between gap-2">
              <div className="flex flex-col gap-gutter-xs">
                <h3 className="font-title text-title-md text-on-error-container">
                  Needs your approval
                </h3>
                <p className="font-body text-body-sm text-on-surface-variant">
                  {currentApproval.agent_name} wants to run ({currentApproval.action_type}):
                </p>
              </div>
              {pendingList.length > 1 && (
                <span className="px-1.5 py-0.5 rounded-full bg-surface-container-lowest border border-error/40 font-mono text-[10px] text-on-error-container">
                  +{pendingList.length - 1} queued
                </span>
              )}
            </header>

            <div className="rounded bg-surface-container-lowest border border-outline-variant px-gutter-sm py-gutter-sm">
              <p className="font-mono text-mono-md text-on-surface break-all">
                {currentApproval.command}
              </p>
            </div>

            {currentApproval.reason && (
              <p className="font-body text-body-sm text-on-surface-variant">
                {currentApproval.reason}
              </p>
            )}

            {redirectOpen && !readOnly ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleDecision(currentApproval.id, "redirect");
                }}
                className="flex flex-col gap-1.5 pt-1"
              >
                <input
                  type="text"
                  autoFocus
                  disabled={deciding || agentsPaused}
                  value={redirectText}
                  onChange={(e) => setRedirectText(e.target.value)}
                  placeholder="Type new instruction for agent..."
                  className="h-8 px-2.5 rounded bg-surface-container-lowest border border-outline text-body-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
                />
                <div className="flex gap-1.5">
                  <button
                    type="submit"
                    disabled={deciding || agentsPaused || !redirectText.trim()}
                    className="flex-1 h-7 rounded bg-primary-container text-on-primary-container border border-primary/40 font-label text-label-md disabled:opacity-50"
                  >
                    Send redirect
                  </button>
                  <button
                    type="button"
                    disabled={deciding}
                    onClick={() => setRedirectOpen(false)}
                    className="px-2.5 h-7 rounded bg-surface-container text-on-surface-variant border border-outline-variant font-label text-label-md"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              !readOnly && (
                <footer className="grid grid-cols-3 gap-gutter-sm pt-gutter-xs">
                  <button
                    type="button"
                    disabled={deciding || agentsPaused}
                    onClick={() =>
                      void handleDecision(currentApproval.id, "approve")
                    }
                    className="h-8 rounded bg-success text-on-success font-label text-label-lg hover:opacity-90 transition-opacity duration-state-change disabled:opacity-40"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    disabled={deciding}
                    onClick={() =>
                      void handleDecision(currentApproval.id, "reject")
                    }
                    className="h-8 rounded bg-surface-container text-on-surface border border-outline-variant font-label text-label-lg hover:bg-surface-container-high transition-colors duration-state-change disabled:opacity-40"
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    disabled={deciding || agentsPaused}
                    onClick={() => setRedirectOpen(true)}
                    className="h-8 rounded bg-surface-container text-on-surface border border-outline-variant font-label text-label-lg hover:bg-surface-container-high transition-colors duration-state-change disabled:opacity-40"
                  >
                    Redirect
                  </button>
                </footer>
              )
            )}
          </article>
        ) : (
          !readOnly && (
            <div className="rounded-md bg-surface-container-low border border-outline-variant p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-body text-body-sm text-on-surface-variant">
                  Approval gate clear
                </span>
                <button
                  type="button"
                  disabled={agentsPaused}
                  onClick={() => setProposeOpen((prev) => !prev)}
                  className="px-2 py-1 rounded bg-surface-container text-on-surface border border-outline-variant font-label text-label-md hover:bg-surface-container-high disabled:opacity-40"
                >
                  + Queue risky action
                </button>
              </div>
              {proposeOpen && (
                <form
                  onSubmit={handleProposeRisky}
                  className="flex flex-col gap-1.5 pt-1 border-t border-outline-variant"
                >
                  <select
                    value={proposeType}
                    onChange={(e) => {
                      const val = e.target.value as "install_package" | "run_code";
                      setProposeType(val);
                      setProposeCmd(
                        val === "install_package"
                          ? "pip install einops==0.8.0"
                          : "python train_small.py --layers 6 --epochs 5"
                      );
                    }}
                    className="h-7 px-2 rounded bg-surface-container border border-outline-variant text-body-sm text-on-surface"
                  >
                    <option value="install_package">Install package</option>
                    <option value="run_code">Run code</option>
                  </select>
                  <input
                    type="text"
                    value={proposeCmd}
                    onChange={(e) => setProposeCmd(e.target.value)}
                    className="h-7 px-2 rounded bg-surface-container border border-outline-variant font-mono text-mono-sm text-on-surface"
                  />
                  <input
                    type="text"
                    value={proposeReason}
                    onChange={(e) => setProposeReason(e.target.value)}
                    placeholder="Reason..."
                    className="h-7 px-2 rounded bg-surface-container border border-outline-variant text-body-sm text-on-surface"
                  />
                  <button
                    type="submit"
                    disabled={agentsPaused}
                    className="h-7 rounded bg-error-container text-on-error-container border border-error/50 font-label text-label-md disabled:opacity-40"
                  >
                    Submit to approval gate
                  </button>
                </form>
              )}
            </div>
          )
        )}

        {/* Failure Memory Panel */}
        <section className="flex flex-col gap-gutter-sm pt-gutter-xs">
          <div className="flex items-center justify-between">
            <h2 className="font-title text-title-sm text-on-surface">
              Failure memory
            </h2>
            <span className="font-mono text-[10px] text-on-surface-variant tabular-nums">
              {failureMemory.length} patterns
            </span>
          </div>

          {failureMemory.length === 0 ? (
            <p className="rounded bg-surface-container-low border border-outline-variant px-2.5 py-2 font-body text-body-sm text-on-surface-variant">
              No failures learned yet.
            </p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {failureMemory.map((fm) => (
                <li
                  key={fm.id}
                  className="rounded bg-surface-container-low border border-outline-variant px-2.5 py-2 flex flex-col gap-1"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-mono text-mono-sm text-on-error-container break-all">
                      {fm.error_signature}
                    </span>
                    <span className="px-1.5 py-0.2 rounded-full bg-success-container text-on-success-container border border-success/40 font-mono text-[10px] tabular-nums shrink-0">
                      reused {fm.reuse_count}x
                    </span>
                  </div>
                  <p className="font-body text-body-sm text-on-surface">
                    Fix: {fm.saved_fix}
                  </p>
                  {fm.result_summary && (
                    <p className="font-body text-[11px] text-on-surface-variant">
                      Result: {fm.result_summary}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Real-Time Live Feed (from agent_actions + WebSocket) */}
        <section className="flex flex-col gap-gutter-sm pt-gutter-xs">
          <div className="flex items-center justify-between">
            <h2 className="font-title text-title-sm text-on-surface">
              Live feed
            </h2>
            <span className="font-mono text-[10px] text-on-surface-variant tabular-nums">
              {agentActions.length} actions
            </span>
          </div>

          {agentActions.length === 0 ? (
            <p className="rounded bg-surface-container-low border border-outline-variant px-3 py-2.5 font-body text-body-sm text-on-surface-variant">
              No agent actions yet. Add a Paper/Question or click Run reproduction.
            </p>
          ) : (
            <ul className="flex flex-col gap-gutter-sm">
              {agentActions.slice(0, 8).map((action) => {
                const agentLabel =
                  action.agent_name ??
                  agentNameMap.get(action.agent_id) ??
                  "Agent";
                const statusClass =
                  action.status === "rejected" ||
                  action.status === "ignored" ||
                  action.status === "failed"
                    ? "bg-error-container text-on-error-container border-error/40"
                    : action.status === "pending_approval"
                      ? "bg-warning-container text-on-warning-container border-warning/40"
                      : action.status === "redirected"
                        ? "bg-secondary-container text-on-secondary-container border-secondary/40"
                        : action.status === "running"
                          ? "bg-primary-container text-on-primary-container border-primary/40"
                          : "bg-success-container text-on-success-container border-success/40";
                return (
                  <li
                    key={action.id}
                    className="rounded bg-surface-container-low border border-outline-variant px-2.5 py-2 flex flex-col gap-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                          {formatActionTime(action.created_at)}
                        </span>
                        <span className="font-label text-label-md text-primary truncate">
                          {agentLabel}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {action.simulated && (
                          <span className="px-1.5 py-0.2 rounded-full bg-warning-container text-on-warning-container border border-warning/40 text-[10px] font-label">
                            simulated
                          </span>
                        )}
                        <span
                          className={`px-1.5 py-0.2 rounded-full border text-[10px] font-label ${statusClass}`}
                        >
                          {action.status}
                        </span>
                      </div>
                    </div>
                    <p className="font-body text-body-sm text-on-surface">
                      {action.command_or_detail}
                    </p>
                    {action.reason && (
                      <p className="font-body text-[11px] text-on-surface-variant">
                        Why: {action.reason}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {/* Remote Monitoring Card */}
      <section className="rounded-md bg-surface-container-low border border-outline-variant p-gutter-md flex flex-col gap-gutter-xs">
        <h2 className="font-label text-label-md text-on-surface-variant">
          Remote monitoring
        </h2>
        <p className="font-title text-title-sm text-on-surface">
          Telegram bot connected
        </p>
        <p className="font-body text-body-sm text-on-surface-variant">
          Pause, approve or reject from your phone
        </p>
      </section>
    </aside>
  );
}
