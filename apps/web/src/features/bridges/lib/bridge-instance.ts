import { deriveComparisonSummary } from "./bridge-comparison";
import { getBridgeSlug } from "./bridge-slugs";
import { getDirectionLabel } from "./formatters";
import { stateRootsEqual } from "./state-root";

import type {
  BridgeFamily,
  ChainId,
  DirectionalBridgeStatus,
  IndexerStatus,
  OperationStatus,
} from "../types/bridge";
import type { ComparisonSummary } from "../types/bridge-state";

/**
 * A flat, display-ready row representing a single directional bridge instance.
 * This is the primary unit of the operator dashboard — one row per direction.
 */
export interface BridgeInstanceRow {
  id: string;
  bridgeFamily: BridgeFamily;
  tokenSymbol?: string;
  sourceChain: ChainId;
  destinationChain: ChainId;
  /** "Neo N3 → Neo X" */
  directionLabel: string;
  /** "GAS", "Native", "Message", etc. */
  assetLabel: string;
  /** "native" | "message" | "token" */
  bridgeTypeLabel: string;
  sourceNonce?: number;
  destinationNonce?: number;
  /** source nonce - destination nonce */
  lag?: number;
  /** Relay progress of the bridge operation. */
  operationStatus: OperationStatus;
  /** Data freshness of the indexer backing this instance. */
  indexerStatus: IndexerStatus;
  lastUpdatedAt?: string;
  /** Only a registration so far; see DirectionalBridgeStatus.registration. */
  registration?: { at?: string };
  /** Slug for linking to the detail page */
  slug: string;
  /** Root comparison result */
  rootMatch: boolean;
  comparisonSummary: ComparisonSummary;
  /** 0 = critical, 1 = warning, 2 = info, 3 = ok */
  severity: number;
}

const SEVERITY_MAP: Record<OperationStatus, number> = {
  delayed: 0,
  root_mismatch: 0,
  unknown: 2,
  pending: 1,
  synced: 3,
};

/**
 * Flatten directional bridge statuses into display-ready instance rows.
 * Computes all derived fields: lag, rootMatch, severity, labels.
 */
export function toBridgeInstanceRows(statuses: DirectionalBridgeStatus[]): BridgeInstanceRow[] {
  return statuses.map((d) => {
    const lag =
      d.deltaNonce ??
      (d.source.nonce !== undefined && d.destination.nonce !== undefined
        ? d.source.nonce - d.destination.nonce
        : undefined);
    const rootMatch = stateRootsEqual(d.source.root, d.destination.root);
    const comparison =
      d.indexerStatus === "lagging"
        ? ("data_stale" as ComparisonSummary)
        : deriveComparisonSummary(d.source, d.destination);

    const assetLabel =
      d.tokenSymbol ??
      { token: "Unknown token", native: "Native (GAS)", message: "Message" }[d.bridgeFamily];
    const FAMILY_TYPE_LABELS: Record<BridgeFamily, string> = {
      token: "Token",
      native: "Native",
      message: "Message",
    };
    const bridgeTypeLabel = FAMILY_TYPE_LABELS[d.bridgeFamily];

    const slug = getBridgeSlug(d.bridgeFamily, d.tokenSymbol, d.tokenPairId, d.id);

    return {
      id: d.id,
      bridgeFamily: d.bridgeFamily,
      tokenSymbol: d.tokenSymbol,
      sourceChain: d.sourceChain,
      destinationChain: d.destinationChain,
      directionLabel: getDirectionLabel(d.sourceChain, d.destinationChain),
      assetLabel,
      bridgeTypeLabel,
      sourceNonce: d.source.nonce,
      destinationNonce: d.destination.nonce,
      lag,
      operationStatus: d.operationStatus,
      indexerStatus: d.indexerStatus,
      lastUpdatedAt: d.lastUpdatedAt,
      registration: d.registration,
      slug,
      rootMatch,
      comparisonSummary: comparison,
      severity: SEVERITY_MAP[d.operationStatus] ?? 1,
    };
  });
}

/** Sort instance rows by severity (worst first), then by lag descending. */
export function sortBySeverity(rows: BridgeInstanceRow[]): BridgeInstanceRow[] {
  return [...rows].sort((a, b) => {
    if (a.severity !== b.severity) return a.severity - b.severity;
    return Math.abs(b.lag ?? 0) - Math.abs(a.lag ?? 0);
  });
}

/** Whether a row needs attention: the backend reports a root mismatch or a delay. */
function isProblem(row: BridgeInstanceRow): boolean {
  return row.operationStatus === "root_mismatch" || row.operationStatus === "delayed";
}

/** Get only rows that need attention (operation not synced). */
export function getProblematicRows(rows: BridgeInstanceRow[]): BridgeInstanceRow[] {
  return sortBySeverity(rows.filter(isProblem));
}

const FAMILY_ORDER: Record<BridgeFamily, number> = { native: 0, token: 1, message: 2 };

/**
 * Native, then tokens by symbol, then message; Neo N3 → Neo X before Neo X → Neo N3.
 * `labels` names each bridge once (by slug), so both directions of a pair sort together even
 * when their labels differ, as the hex fallback for a missing symbol does.
 */
function compareBridgeOrder(
  a: BridgeInstanceRow,
  b: BridgeInstanceRow,
  labels: Map<string, string>
): number {
  return (
    FAMILY_ORDER[a.bridgeFamily] - FAMILY_ORDER[b.bridgeFamily] ||
    labels.get(a.slug)!.localeCompare(labels.get(b.slug)!, "en", { sensitivity: "base" }) ||
    // Same symbol on different pairs: the exact pair (in the slug) keeps the order stable.
    a.slug.localeCompare(b.slug) ||
    Number(a.sourceChain !== "neo_n3") - Number(b.sourceChain !== "neo_n3")
  );
}

/**
 * Dashboard order: rows that need attention first, in the order Needs attention lists them
 * (sortBySeverity), then every other row in bridge order.
 */
export function sortDashboardRows(rows: BridgeInstanceRow[]): BridgeInstanceRow[] {
  // Each bridge sorts under its Neo N3 → Neo X label, or its only direction's label.
  const labels = new Map<string, string>();
  for (const row of rows) {
    if (!labels.has(row.slug) || row.sourceChain === "neo_n3") labels.set(row.slug, row.assetLabel);
  }
  return [...rows].sort((a, b) => {
    const problemA = isProblem(a);
    const problemB = isProblem(b);
    if (problemA !== problemB) return problemA ? -1 : 1;
    if (problemA) {
      const worst = a.severity - b.severity || Math.abs(b.lag ?? 0) - Math.abs(a.lag ?? 0);
      if (worst !== 0) return worst;
    }
    return compareBridgeOrder(a, b, labels);
  });
}
