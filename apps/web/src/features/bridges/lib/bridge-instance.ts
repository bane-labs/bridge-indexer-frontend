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

/** Get only rows that need attention (operation not synced). */
export function getProblematicRows(rows: BridgeInstanceRow[]): BridgeInstanceRow[] {
  return sortBySeverity(
    rows.filter((r) => r.operationStatus === "root_mismatch" || r.operationStatus === "delayed")
  );
}
