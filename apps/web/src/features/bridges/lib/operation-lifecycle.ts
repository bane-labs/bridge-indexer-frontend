import { formatTimestamp } from "./formatters";
import { sameHex } from "./hex";

import type { BackendBridgeOperation, BackendLifecycleEvidence } from "../types/backend-api";

/**
 * Presentation of the backend lifecycle projection (backend PR #41).
 *
 * Every label comes from the projection fields and their evidence only. Legacy
 * `status`, `dest_tx_hash`, `completion_timestamp` and `amb_message_type` are never
 * read here: an absent projection field stays Unknown.
 */

export type LifecycleTone = "success" | "warning" | "info" | "secondary" | "unknown";

export interface LifecycleLabel {
  label: string;
  tone: LifecycleTone;
  /** Supporting fact from evidence, e.g. how an asset operation completed. */
  note?: string;
}

/** True when the backend serves the lifecycle projection; otherwise use the legacy view. */
export function hasLifecycle(op: BackendBridgeOperation): boolean {
  return op.lifecycle !== undefined;
}

export function describeRelay(op: BackendBridgeOperation): LifecycleLabel {
  if (op.settlementStatus === "settled") return { label: "Relayed", tone: "success" };
  if (op.settlementStatus === "not_settled") return { label: "Awaiting relay", tone: "info" };
  return { label: "Unknown", tone: "unknown" };
}

const MESSAGE_TYPE_LABELS = { execute: "Execute", store: "Store", return: "Result" } as const;

export function describeMessageType(op: BackendBridgeOperation): string {
  const type = op.message?.type;
  return type ? MESSAGE_TYPE_LABELS[type] : "Unknown";
}

/**
 * The target call's success as reported by the execution event. Only Neo X Execution
 * events carry a success flag; N3 keeps a typed result without one.
 */
export function targetCallSucceeded(execution?: BackendLifecycleEvidence | null) {
  const success = execution?.payload?.success;
  return typeof success === "boolean" ? success : undefined;
}

const TARGET_RESULT = { true: "Target call succeeded", false: "Target call failed" } as const;

/** Destination outcome: distribution or claim for assets, execution for messages. */
export function describeOutcome(op: BackendBridgeOperation): LifecycleLabel {
  const status = op.executionStatus;
  const evidence = op.lifecycle;
  const settled = op.settlementStatus === "settled";

  if (op.bridge_type === "message") {
    // Backend #55 decides availability; never derived here from the clock or the deadline.
    const availability = op.executionAvailability;
    if (availability === "open") {
      return {
        label: "Not executed — execution window open",
        tone: "info",
        note: op.executionDeadline
          ? `Window open until ${formatTimestamp(op.executionDeadline, true)}`
          : undefined,
      };
    }
    if (availability === "expired") {
      return {
        label: "Expired — not executed",
        tone: "secondary",
        note: op.executionDeadline
          ? `Window closed ${formatTimestamp(op.executionDeadline, true)}`
          : undefined,
      };
    }
    if (availability === "unknown") return { label: "Unknown", tone: "unknown" };
    if (availability === "not_applicable" || status === null) {
      return { label: "Not applicable", tone: "secondary" };
    }
    if (availability === "executed" || status === "executed") {
      const success = targetCallSucceeded(evidence?.execution);
      return {
        label: "Executed",
        tone: success === false ? "warning" : "success",
        note: success === undefined ? undefined : TARGET_RESULT[`${success}`],
      };
    }
    // Older backends: without expiry evidence the window may have closed, so never "awaiting".
    if (status === "not_executed") return { label: "Not executed", tone: "secondary" };
    return { label: "Unknown", tone: "unknown" };
  }

  if (status === "executed") {
    return {
      label: "Completed",
      tone: "success",
      note:
        (evidence?.claim && "Claimed") ||
        (evidence?.distribution && "Distributed at relay") ||
        undefined,
    };
  }
  if (status === "not_executed") {
    // Claimable needs both proven non-execution and claimable evidence from the relay.
    return settled && evidence?.claimable
      ? { label: "Claimable", tone: "warning" }
      : { label: "Not executed", tone: "secondary" };
  }
  return {
    label: "Unknown",
    tone: "unknown",
    note: evidence?.claimable ? "Made claimable at relay; claim not verified" : undefined,
  };
}

/** Names the transaction in `execution_tx_hash` by the evidence that produced it. */
export function outcomeTransactionLabel(op: BackendBridgeOperation): string {
  if (op.bridge_type === "message") return "Execution transaction";
  const hash = op.execution_tx_hash;
  if (sameHex(hash, op.lifecycle?.claim?.tx_hash)) return "Claim transaction";
  if (sameHex(hash, op.lifecycle?.distribution?.tx_hash)) return "Distribution transaction";
  return "Outcome transaction";
}

/** Message metadata timestamp (seconds, sender chain) as an ISO string. */
export function messageMetadataTime(op: BackendBridgeOperation): string | undefined {
  const seconds = op.message?.metadata?.timestamp;
  return seconds === undefined ? undefined : new Date(seconds * 1000).toISOString();
}

/** The metadata sender, only when it comes from the source MessageSend event. */
export function verifiedMessageSender(op: BackendBridgeOperation): string | undefined {
  return op.message?.metadata_source === "source" ? op.message.metadata?.sender : undefined;
}
