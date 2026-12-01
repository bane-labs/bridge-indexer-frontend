import { getChainLabel } from "./formatters";

import type {
  BackendHealthIssue,
  BackendHealthResponse,
  BackendLegacyHealth,
  BackendOperationalHealth,
} from "../types/backend-api";
import type { BridgeDashboardSummary } from "../types/bridge";

const OPERATIONAL_STATUSES: readonly unknown[] = [
  "healthy",
  "degraded",
  "unhealthy",
  "paused",
  "unknown",
];
const LEGACY_STATUSES: readonly unknown[] = ["healthy", "degraded", "unhealthy"];

/** v1 responses always carry these fields, alongside the deprecated pre-v1 ones during rollout. */
function isOperational(response: BackendHealthResponse): response is BackendOperationalHealth {
  return (
    response.apiVersion === "v1" &&
    OPERATIONAL_STATUSES.includes(response.overallStatus) &&
    (typeof response.checkedAt === "string" || response.checkedAt === null) &&
    typeof response.summary === "string" &&
    typeof response.issueCount === "number" &&
    Array.isArray(response.issues) &&
    Array.isArray(response.bridges) &&
    typeof response.chains === "object" &&
    response.chains !== null
  );
}

/** A genuinely older backend: no operational fields at all, only the pre-v1 status and pauses. */
function isLegacy(response: BackendHealthResponse): response is BackendLegacyHealth {
  return (
    !("apiVersion" in response) &&
    !("overallStatus" in response) &&
    LEGACY_STATUSES.includes(response.status) &&
    Array.isArray(response.bridges) &&
    response.bridges.every(
      (bridge) =>
        typeof bridge.bridge_type === "string" &&
        typeof bridge.deposits_paused === "boolean" &&
        typeof bridge.withdrawals_paused === "boolean"
    )
  );
}

/**
 * Classify a GET /health result. The operational response wins whenever its fields identify it,
 * even though it also carries the deprecated `status`; anything else that is not a pre-v1
 * response is unrecognized rather than read as legacy.
 */
export function getOperationalHealth(
  response: BackendHealthResponse | undefined
): NonNullable<BridgeDashboardSummary["health"]> {
  if (response === undefined) return "failed";
  if (typeof response !== "object" || response === null) return "unavailable";
  if (isOperational(response)) return response;
  if (isLegacy(response)) return response;
  return "unavailable";
}

// shortcut: fixed threshold (10× the backend's default 30 s interval); use the interval once the
// backend exposes it.
const STALE_AFTER_MS = 5 * 60_000;

/** An evaluation older than this is stale however recently it was fetched. */
export function isStaleSnapshot(checkedAt: string, now = new Date()): boolean {
  const time = Date.parse(checkedAt);
  return Number.isNaN(time) || now.getTime() - time > STALE_AFTER_MS;
}

/** Chain labels for known chains; anything else is shown as reported. */
export function healthChainLabel(chain: string | undefined): string | undefined {
  if (chain === "neo_n3" || chain === "neo_x") return getChainLabel(chain);
  return chain;
}

function directionLabel(srcChain: string | undefined, dstChain: string | undefined): string {
  return `${healthChainLabel(srcChain) ?? "Unknown"} → ${healthChainLabel(dstChain) ?? "Unknown"}`;
}

const DIRECTION_CHAINS = {
  deposit: ["neo_n3", "neo_x"],
  withdrawal: ["neo_x", "neo_n3"],
} as const;

const BRIDGE_LABELS: Record<string, string> = {
  native: "Native",
  token: "Token",
  message: "Message",
};

/** Known directions by their chains; any other value is shown as reported. */
function issueDirectionLabel(direction: string): string {
  const chains: readonly [string, string] | undefined =
    DIRECTION_CHAINS[direction as keyof typeof DIRECTION_CHAINS];
  return chains ? directionLabel(chains[0], chains[1]) : direction;
}

/** Where an issue applies, e.g. "Token · Neo N3 → Neo X · instance" or a chain name. */
export function issueScope(issue: BackendHealthIssue): string | undefined {
  const parts = [
    issue.bridgeType && (BRIDGE_LABELS[issue.bridgeType] ?? issue.bridgeType),
    issue.direction && issueDirectionLabel(issue.direction),
    issue.instanceId,
    !issue.bridgeType && healthChainLabel(issue.chain),
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : undefined;
}

export interface PauseEntry {
  key: string;
  label: string;
  /** Flags as chain:flag, or token instance IDs for pair pauses. */
  details: string[];
}

/**
 * Pause state per direction as the backend reports it. A token-pair flag pauses only the listed
 * instances; unreadable flags are listed only where no set flag already pauses the direction.
 */
export function describePauses(health: BackendOperationalHealth) {
  const paused: PauseEntry[] = [];
  const pairs: PauseEntry[] = [];
  const unreadable: PauseEntry[] = [];
  let directions = 0;
  for (const bridge of health.bridges) {
    const bridgeLabel = BRIDGE_LABELS[bridge.bridgeType ?? ""] ?? bridge.bridgeType ?? "Bridge";
    for (const direction of bridge.directions ?? []) {
      directions += 1;
      const key = `${bridge.bridgeType}-${direction.srcChain}-${direction.dstChain}`;
      const label = `${bridgeLabel} · ${directionLabel(direction.srcChain, direction.dstChain)}`;
      if (direction.paused === true) paused.push({ key, label, details: direction.pausedBy ?? [] });
      else if (direction.pausedInstances?.length) {
        pairs.push({ key, label, details: direction.pausedInstances });
      }
      if (direction.paused !== true && direction.pauseUnavailable?.length) {
        unreadable.push({ key, label, details: direction.pauseUnavailable });
      }
    }
  }
  return { paused, pairs, unreadable, directions };
}

export interface RelayEntry {
  key: string;
  label: string;
  /** Requested, not arrived, within the relay threshold: in flight. */
  awaiting: number;
  /** Not arrived past the threshold on complete destination evidence: investigate the relayer. */
  overdue: number;
  /** Past the threshold without arrival evidence, but destination evidence is incomplete. */
  unverified: number;
  /** The direction or one of its token pairs is paused, which may block arrival. */
  paused: boolean;
}

/**
 * What the relayer still owes, per direction, from the backend's arrival evidence. Operations that
 * arrived are never counted, whatever their claim or execution. `reported` is true only when every
 * direction carries relay counts (the backend always sends them); otherwise the caller shows the
 * legacy totals rather than claim anything about directions it has no counts for.
 */
export function describeRelay(health: BackendOperationalHealth) {
  const entries: RelayEntry[] = [];
  let directions = 0;
  for (const bridge of health.bridges) {
    const bridgeLabel = BRIDGE_LABELS[bridge.bridgeType ?? ""] ?? bridge.bridgeType ?? "Bridge";
    for (const direction of bridge.directions ?? []) {
      directions += 1;
      if (!direction.relay) continue;
      entries.push({
        key: `${bridge.bridgeType}-${direction.srcChain}-${direction.dstChain}`,
        label: `${bridgeLabel} · ${directionLabel(direction.srcChain, direction.dstChain)}`,
        awaiting: direction.relay.awaiting ?? 0,
        overdue: direction.relay.overdue ?? 0,
        unverified: direction.relay.unverified ?? 0,
        paused: direction.paused === true || (direction.pausedInstances?.length ?? 0) > 0,
      });
    }
  }
  return { entries, reported: directions > 0 && entries.length === directions };
}
