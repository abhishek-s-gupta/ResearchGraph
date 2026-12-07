import type { AgentActionRecord, AgentRecord, TimelineEventRecord } from "../types";

interface RightAgentPanelProps {
  agents: AgentRecord[];
  pendingAction: AgentActionRecord | null;
  timelineEvents: TimelineEventRecord[];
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

export function RightAgentPanel({
  agents,
  pendingAction,
  timelineEvents,
}: RightAgentPanelProps) {
  const activeCount = agents.filter((a) => a.status !== "retired").length;
  const feedEvents = timelineEvents.slice(0, 5);

  return (
    <aside className="w-[340px] shrink-0 border-l border-outline-variant bg-surface p-gutter-md flex flex-col justify-between gap-gutter-md overflow-y-auto">
      <div className="flex flex-col gap-gutter-md">
        {/* Agent Team Header */}
        <div className="flex items-center justify-between">
          <h2 className="font-title text-title-md text-on-surface">Agent team</h2>
          <span className="font-label text-label-md text-success tabular-nums">
            {activeCount} active
          </span>
        </div>

        {/* Agent Cards */}
        <div className="flex flex-col gap-gutter-sm">
          {agents.map((agent) => {
            const palette = AVATAR_STYLES[agent.color_token] ?? AVATAR_STYLES.primary;
            return (
              <article
                key={agent.id}
                className="rounded-md bg-surface-container border border-outline-variant px-gutter-md py-gutter-sm flex items-center justify-between gap-gutter-sm"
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
                    <h3 className="font-title text-title-sm text-on-surface">{agent.name}</h3>
                    <p className="font-body text-body-sm text-on-surface-variant truncate">
                      {agent.current_task ?? agent.role}
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-headline text-headline-md tabular-nums text-on-surface">
                    <span className={palette.text}>{agent.score}</span>
                  </p>
                  <p className="font-label text-label-sm text-on-surface-variant">score</p>
                </div>
              </article>
            );
          })}
        </div>

        {/* Needs Your Approval Card */}
        {pendingAction && (
          <article className="rounded-md bg-error-container border border-error/60 glow-approval p-gutter-md flex flex-col gap-gutter-sm">
            <header className="flex flex-col gap-gutter-xs">
              <h3 className="font-title text-title-md text-on-error-container">
                Needs your approval
              </h3>
              <p className="font-body text-body-sm text-on-surface-variant">
                Env Fixer wants to run:
              </p>
            </header>
            <div className="rounded bg-surface-container-lowest border border-outline-variant px-gutter-sm py-gutter-sm">
              <p className="font-mono text-mono-md text-on-surface">
                {pendingAction.command_or_detail}
              </p>
            </div>
            {pendingAction.reason && (
              <p className="font-body text-body-sm text-on-surface-variant">
                {pendingAction.reason}
              </p>
            )}
            <footer className="grid grid-cols-3 gap-gutter-sm pt-gutter-xs">
              <button
                type="button"
                className="h-8 rounded bg-success text-on-success font-label text-label-lg hover:opacity-90 transition-opacity duration-state-change"
              >
                Approve
              </button>
              <button
                type="button"
                className="h-8 rounded bg-surface-container text-on-surface border border-outline-variant font-label text-label-lg hover:bg-surface-container-high transition-colors duration-state-change"
              >
                Reject
              </button>
              <button
                type="button"
                className="h-8 rounded bg-surface-container text-on-surface border border-outline-variant font-label text-label-lg hover:bg-surface-container-high transition-colors duration-state-change"
              >
                Redirect
              </button>
            </footer>
          </article>
        )}

        {/* Live Feed */}
        <section className="flex flex-col gap-gutter-sm pt-gutter-xs">
          <h2 className="font-title text-title-sm text-on-surface">Live feed</h2>
          <ul className="flex flex-col gap-gutter-sm">
            {feedEvents.map((evt) => {
              const timeStr =
                typeof evt.payload?.time === "string" ? evt.payload.time : "12:00";
              return (
                <li
                  key={evt.id}
                  className="grid grid-cols-[42px_68px_1fr] items-baseline gap-gutter-xs"
                >
                  <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                    {timeStr}
                  </span>
                  <span className="font-label text-label-md text-primary truncate">
                    {evt.actor}
                  </span>
                  <span className="font-body text-body-sm text-on-surface">
                    {evt.summary}
                  </span>
                </li>
              );
            })}
          </ul>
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
