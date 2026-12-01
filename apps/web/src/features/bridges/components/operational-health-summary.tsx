import { Badge } from "@atlas/ui";

import {
  formatBlockNumber,
  formatTimestamp,
  getDirectionLabel,
  relativeTime,
} from "../lib/formatters";
import {
  describePauses,
  describeRelay,
  healthChainLabel,
  isStaleSnapshot,
  issueScope,
  type PauseEntry,
  type RelayEntry,
} from "../lib/operational-health";

import type {
  BackendChainHealth,
  BackendHealthIssue,
  BackendLegacyHealth,
  BackendOperationalHealth,
} from "../types/backend-api";
import type { BridgeDashboardSummary } from "../types/bridge";

type Verdict = BackendOperationalHealth["overallStatus"];

const VERDICTS: Record<
  Verdict,
  { label: string; variant: "success" | "warning" | "destructive" | "secondary" }
> = {
  healthy: { label: "Healthy", variant: "success" },
  degraded: { label: "Degraded", variant: "warning" },
  unhealthy: { label: "Unhealthy", variant: "destructive" },
  paused: { label: "All directions paused", variant: "warning" },
  // Unknown is a lack of evidence, not a failure: neutral, never red.
  unknown: { label: "Health unknown", variant: "secondary" },
};

const SEVERITIES: Record<string, { label: string; className: string }> = {
  critical: { label: "Critical", className: "text-destructive-text" },
  warning: { label: "Warning", className: "text-warning-text" },
  unknown: { label: "Unknown", className: "text-muted-foreground" },
};

const STARTUP_SUMMARY = "Waiting for the first health check.";
/** Issues shown before the rest are disclosed; the backend lists them by severity. */
const VISIBLE_ISSUES = 3;

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <section
      aria-labelledby="operational-health-heading"
      className="bg-card space-y-3 rounded-lg border p-4 text-sm"
    >
      {children}
    </section>
  );
}

function Heading({ children }: { children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <h2 id="operational-health-heading" className="font-semibold">
        Bridge health
      </h2>
      {children}
    </div>
  );
}

export function OperationalHealthSummary({
  health,
  now = new Date(),
}: {
  health: BridgeDashboardSummary["health"];
  now?: Date;
}) {
  // Classified upstream: only a pre-v1 response lacks overallStatus.
  if (health && typeof health !== "string" && !("overallStatus" in health)) {
    return <LegacyPauseSummary health={health} />;
  }
  if (health === "failed") {
    return (
      <Frame>
        <Heading />
        <p>Could not load bridge health.</p>
        <p className="text-muted-foreground text-xs">
          Bridge sync state and history are loaded separately.
        </p>
      </Frame>
    );
  }
  if (!health || health === "unavailable") {
    return (
      <Frame>
        <Heading />
        <p>Operational health is unavailable: the backend response was not recognized.</p>
      </Frame>
    );
  }
  return <OperationalSnapshot health={health} now={now} />;
}

function OperationalSnapshot({ health, now }: { health: BackendOperationalHealth; now: Date }) {
  const verdict = VERDICTS[health.overallStatus];
  const startup = health.checkedAt === null;
  const stale = health.checkedAt !== null && isStaleSnapshot(health.checkedAt, now);
  const pauses = describePauses(health);
  const shown = health.issues.slice(0, VISIBLE_ISSUES);
  const more = health.issues.slice(VISIBLE_ISSUES);
  const unlisted = health.issueCount - health.issues.length;
  // With issues, the backend's summary is the top issue's message, plus " (N issues)" if several.
  const top = health.issues[0]?.message;
  const repeatsTopIssue =
    top !== undefined &&
    (health.summary === top || health.summary === `${top} (${health.issueCount} issues)`);

  return (
    <Frame>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <Heading>
          <Badge variant={verdict.variant}>{verdict.label}</Badge>
        </Heading>
        {health.checkedAt && (
          <p className="text-muted-foreground text-xs">
            Checked{" "}
            <time dateTime={health.checkedAt} title={formatTimestamp(health.checkedAt)}>
              {relativeTime(health.checkedAt, now)}
            </time>
          </p>
        )}
      </div>

      {startup && <p>{STARTUP_SUMMARY}</p>}
      {stale && (
        <p className="text-warning-text">
          Stale snapshot: the last completed health check was {relativeTime(health.checkedAt!, now)}{" "}
          ({formatTimestamp(health.checkedAt!)}). The verdict may no longer be current.
        </p>
      )}
      {health.summary && health.summary !== STARTUP_SUMMARY && !repeatsTopIssue && (
        <p>{health.summary}</p>
      )}
      {health.overallStatus === "unknown" && !startup && (
        <p className="text-muted-foreground text-xs">
          Unknown means the backend lacks the evidence for a verdict; it does not mean the bridges
          are failing.
        </p>
      )}

      {shown.length > 0 && (
        <div className="space-y-1">
          <h3 className="sr-only">Health issues</h3>
          <IssueList issues={shown} now={now} />
          {more.length > 0 && (
            <details>
              <summary className="text-primary cursor-pointer text-xs">
                Show {more.length} more issue{more.length === 1 ? "" : "s"}
              </summary>
              <IssueList issues={more} now={now} />
            </details>
          )}
          {unlisted > 0 && (
            <p className="text-muted-foreground text-xs">
              {unlisted} more issue{unlisted === 1 ? " is" : "s are"} counted but not listed by the
              backend.
            </p>
          )}
        </div>
      )}

      <PauseLines title="Paused" entries={pauses.paused} />
      <PauseLines
        title="Token pairs paused"
        note="Other token pairs in these directions stay open."
        entries={pauses.pairs}
      />
      <PauseLines
        title="Pause flags unreadable"
        note="The backend treats these directions as open."
        entries={pauses.unreadable}
      />

      {!startup && <SnapshotDetails health={health} pauses={pauses} now={now} />}
    </Frame>
  );
}

function IssueList({ issues, now }: { issues: BackendHealthIssue[]; now: Date }) {
  return (
    <ul className="space-y-1 [overflow-wrap:anywhere]">
      {issues.map((issue, index) => {
        const severity = SEVERITIES[issue.severity ?? ""] ?? SEVERITIES.unknown!;
        const scope = issueScope(issue);
        return (
          <li key={`${issue.code}-${index}`}>
            <span className={`font-medium ${severity.className}`}>{severity.label}:</span>{" "}
            {issue.message}
            {(scope || issue.since) && (
              <span className="text-muted-foreground text-xs">
                {" "}
                (
                {[scope, issue.since && `since ${relativeTime(issue.since, now)}`]
                  .filter(Boolean)
                  .join(", ")}
                )
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function PauseLines({
  title,
  note,
  entries,
}: {
  title: string;
  note?: string;
  entries: PauseEntry[];
}) {
  if (entries.length === 0) return null;
  return (
    <div>
      <h3 className="font-medium">{title}</h3>
      <ul className="text-muted-foreground [overflow-wrap:anywhere]">
        {entries.map((entry) => (
          <li key={entry.key}>
            <span className="text-foreground">{entry.label}</span>
            {entry.details.length > 0 && ` (${entry.details.join(", ")})`}
          </li>
        ))}
      </ul>
      {note && <p className="text-muted-foreground text-xs">{note}</p>}
    </div>
  );
}

const INDEXING: Record<string, string> = {
  current: "current",
  catching_up: "catching up",
  stalled: "stalled",
  unavailable: "unavailable",
};

function height(value: number | null | undefined) {
  return value === null || value === undefined ? "unavailable" : formatBlockNumber(value);
}

function ChainLine({ chain, state, now }: { chain: string; state: BackendChainHealth; now: Date }) {
  return (
    <div>
      <dt className="font-medium">{healthChainLabel(chain)}</dt>
      <dd className="text-muted-foreground">
        RPC {state.rpcStatus ?? "unavailable"} · Indexing{" "}
        {INDEXING[state.indexing ?? ""] ?? state.indexing ?? "unavailable"} · Indexed{" "}
        {height(state.indexedHeight)} of tip {height(state.tipHeight)}
        {state.gap !== null &&
          state.gap !== undefined &&
          ` (gap ${state.gap.toLocaleString("en-US")})`}{" "}
        · Indexer last advanced{" "}
        {state.lastProgressAt ? (
          <time dateTime={state.lastProgressAt} title={formatTimestamp(state.lastProgressAt)}>
            {relativeTime(state.lastProgressAt, now)}
          </time>
        ) : (
          "unavailable"
        )}
      </dd>
    </div>
  );
}

function SnapshotDetails({
  health,
  pauses,
  now,
}: {
  health: BackendOperationalHealth;
  pauses: ReturnType<typeof describePauses>;
  now: Date;
}) {
  const chains = Object.entries(health.chains);
  const counts = health.sync?.counts;
  // Entries without directions are placeholders around the legacy fields, not evaluated counts.
  const measured = health.bridges.filter((bridge) => (bridge.directions ?? []).length > 0);
  const relay = describeRelay(health);
  const nonePaused = pauses.directions > 0 && pauses.paused.length + pauses.pairs.length === 0;
  return (
    <details className="border-t pt-2">
      <summary className="text-primary cursor-pointer text-xs">Chains, sync and relay</summary>
      <div className="mt-2 space-y-3">
        <div>
          <h3 className="font-medium">Chain indexing</h3>
          <p className="text-muted-foreground text-xs">
            When each indexer last advanced, at the health check. Old bridge activity does not make
            indexing stale.
          </p>
          {chains.length > 0 ? (
            <dl className="mt-1 space-y-1">
              {chains.map(([chain, state]) => (
                <ChainLine key={chain} chain={chain} state={state} now={now} />
              ))}
            </dl>
          ) : (
            <p className="text-muted-foreground">No chain state in this snapshot.</p>
          )}
        </div>
        <div>
          <h3 className="font-medium">Directional sync</h3>
          <p className="text-muted-foreground">
            {counts
              ? `${counts.total ?? 0} instances: ${counts.synced ?? 0} synced, ${counts.source_ahead ?? 0} source ahead, ${counts.root_mismatch ?? 0} root mismatch, ${counts.unknown ?? 0} unknown`
              : "Not in this snapshot."}
          </p>
        </div>
        <div>
          <h3 className="font-medium">Relay</h3>
          {measured.length === 0 && (
            <p className="text-muted-foreground">No bridge state in this snapshot.</p>
          )}
          {measured.length > 0 && relay.reported && <RelayLines entries={relay.entries} />}
          {measured.length > 0 && !relay.reported && <LegacyOperationCounts bridges={measured} />}
        </div>
        {nonePaused && (
          <p className="text-muted-foreground">No direction or token pair is reported paused.</p>
        )}
      </div>
    </details>
  );
}

/**
 * What the relayer still owes each direction. Only overdue relays call for operator action; an
 * operation that arrived is never listed, whatever its claim or execution.
 */
function RelayLines({ entries }: { entries: RelayEntry[] }) {
  const owing = entries.filter((e) => e.awaiting + e.overdue + e.unverified > 0);
  return (
    <>
      <p className="text-muted-foreground text-xs">
        What the relayer still owes, from arrival evidence. Arrived operations are excluded from
        relay counts. Their execution or claim outcome—including expiry—is shown in operation
        history. Store-only and result messages sent from Neo X are not tracked here.
      </p>
      {owing.length === 0 ? (
        <p className="text-muted-foreground mt-1">Nothing counted as awaiting relay.</p>
      ) : (
        <ul className="mt-1 space-y-1">
          {owing.map((entry) => (
            <li key={entry.key}>
              <span className="font-medium">{entry.label}</span>
              <ul className="text-muted-foreground ml-4 list-disc">
                {entry.awaiting > 0 && (
                  <li>{entry.awaiting} in flight: requested and not yet arrived. No action.</li>
                )}
                {entry.overdue > 0 && entry.paused && (
                  <li>
                    {entry.overdue} overdue: not arrived past the relay threshold, but this
                    direction or a token pair in it is paused, which may block arrival. Check the
                    pause before investigating the relayer.
                  </li>
                )}
                {entry.overdue > 0 && !entry.paused && (
                  <li className="text-warning-text">
                    {entry.overdue} overdue: not arrived past the relay threshold, with complete
                    destination evidence. Investigate the relayer.
                  </li>
                )}
                {entry.unverified > 0 && (
                  <li>
                    {entry.unverified} arrival unverified: no arrival evidence past the relay
                    threshold, but destination evidence is incomplete. No action unless verification
                    shows {entry.unverified === 1 ? "it" : "them"} missing.
                  </li>
                )}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** Before relay counts: the deprecated totals, worded without implying a relay problem. */
function LegacyOperationCounts({ bridges }: { bridges: BackendOperationalHealth["bridges"] }) {
  return (
    <ul className="text-muted-foreground">
      {bridges.map((bridge) => (
        <li key={bridge.bridgeType ?? bridge.bridge_type}>
          <span className="text-foreground capitalize">
            {bridge.bridgeType ?? bridge.bridge_type}
          </span>
          : {bridge.pending ?? 0} in the legacy pending status (including operations that already
          arrived; their outcome is in operation history), {bridge.stuck ?? 0} stuck
          {(bridge.stuckUnverified ?? 0) > 0 &&
            `, ${bridge.stuckUnverified} past the stuck threshold with arrival unverified (destination coverage incomplete)`}
        </li>
      ))}
    </ul>
  );
}

function LegacyPauseSummary({ health }: { health: BackendLegacyHealth }) {
  const pausedDirections = health.bridges
    .flatMap((bridge) => [
      {
        bridgeType: bridge.bridge_type,
        source: "neo_n3" as const,
        destination: "neo_x" as const,
        paused: bridge.deposits_paused,
      },
      {
        bridgeType: bridge.bridge_type,
        source: "neo_x" as const,
        destination: "neo_n3" as const,
        paused: bridge.withdrawals_paused,
      },
    ])
    .filter((direction) => direction.paused);

  let label = "Pause state unavailable";
  if (health.bridges.length > 0) {
    label =
      pausedDirections.length === 0
        ? "All directions unpaused"
        : `${pausedDirections.length} direction${pausedDirections.length === 1 ? "" : "s"} paused`;
  }

  return (
    <section
      aria-labelledby="bridge-pause-heading"
      className="bg-card rounded-lg border px-4 py-3 text-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h2 id="bridge-pause-heading" className="text-muted-foreground">
            Bridge pauses
          </h2>
          <p
            className={
              pausedDirections.length > 0 ? "text-warning-text font-medium" : "font-medium"
            }
          >
            {label}
          </p>
        </div>
        {health.updated_at && (
          <time
            dateTime={health.updated_at}
            title={health.updated_at}
            className="text-muted-foreground text-xs"
          >
            Checked {formatTimestamp(health.updated_at)}
          </time>
        )}
      </div>
      {pausedDirections.length > 0 && (
        <ul aria-label="Paused bridge directions" className="mt-2 flex flex-wrap gap-x-6 gap-y-1">
          {pausedDirections.map((direction) => (
            <li key={`${direction.bridgeType}-${direction.source}`}>
              <span className="capitalize">{direction.bridgeType}</span>
              {" · "}
              {getDirectionLabel(direction.source, direction.destination)}
              {" · Paused"}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
