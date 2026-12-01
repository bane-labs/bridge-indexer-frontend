/**
 * Message operations with the execution availability of backend #55 (PR #56 at 713d121, branch
 * feat/55-execution-deadline), shaped like the mainnet examples in the contract comment on
 * bane-labs/bridge-indexer-backend#55: deadlines read from the destination contract's
 * ExecutableState (N3 milliseconds, Neo X seconds), expiry proven by destination coverage.
 */
import {
  recordedExecutableMessage,
  syntheticFailedTargetMessage,
  syntheticStoreMessage,
} from "./operation-lifecycle";

import type { BackendBridgeOperation } from "@/features/bridges/types/backend-api";

const n3Settlement = `0x${recordedExecutableMessage.settlement_tx_hash}`;
const neoXSettlement = syntheticFailedTargetMessage.settlement_tx_hash!;

const n3Deadline = (value: string, deadline: string) => ({
  chain: "neo_n3",
  // N3 contracts are script hashes without 0x, like the other evidence (backend 713d121).
  contract: "de9cc59df7484ae2f2d2c1ce7a66dccbd5c8bd11", // gitleaks:allow (public bridge contract)
  method: "getExecutableState",
  value,
  unit: "ms",
  executed_at_read: false,
  read_at: "2026-12-01T10:00:00Z",
  settlement_tx_hash: n3Settlement,
  deadline,
});

const neoXDeadline = (value: string, deadline: string) => ({
  chain: "neo_x",
  contract: "0x1212000000000000000000000000000000000004", // gitleaks:allow (public bridge contract)
  method: "getEvmExecutableState",
  value,
  unit: "s",
  executed_at_read: false,
  read_at: "2026-12-01T10:00:00Z",
  settlement_tx_hash: neoXSettlement,
  deadline,
});

const n3Coverage = {
  chain: "neo_n3",
  proven: true,
  proven_through: 14990000,
  proven_through_time: "2026-12-01T09:59:30Z",
};
const neoXCoverage = {
  chain: "neo_x",
  proven: true,
  proven_through: 6123456,
  proven_through_time: "2026-12-01T09:59:58Z",
};

/** Neo X → N3 message 14: arrived, not executed, window expired on 2026-11-22. */
export const expiredNeoXToN3Message: BackendBridgeOperation = {
  ...recordedExecutableMessage,
  nonce: 14,
  executionStatus: "not_executed",
  execution_tx_hash: null,
  executionAvailability: "expired",
  executionDeadline: "2026-11-22T09:47:42.146Z",
  lifecycle: {
    ...recordedExecutableMessage.lifecycle,
    coverage: n3Coverage,
    unknown: [],
    execution_deadline: n3Deadline("1795340862146", "2026-11-22T09:47:42.146Z"),
  },
};

/** Neo X → N3 message 13: executed before its deadline, which has since passed. */
export const executedPastDeadlineMessage: BackendBridgeOperation = {
  ...recordedExecutableMessage,
  nonce: 13,
  executionStatus: "executed",
  execution_tx_hash: `0x${"c".repeat(64)}`,
  executionAvailability: "executed",
  executionDeadline: "2026-04-18T16:37:16.553Z",
  lifecycle: {
    ...recordedExecutableMessage.lifecycle,
    coverage: n3Coverage,
    unknown: [],
    execution_deadline: n3Deadline("1776530236553", "2026-04-18T16:37:16.553Z"),
  },
};

const n3ToNeoX: BackendBridgeOperation = {
  ...syntheticFailedTargetMessage,
  executionStatus: "not_executed",
  execution_tx_hash: null,
  lifecycle: {
    ...syntheticFailedTargetMessage.lifecycle,
    coverage: neoXCoverage,
    execution: null,
    unknown: [],
  },
};

/** N3 → Neo X message 3: Neo X deadline in seconds; expired, not executed. */
export const expiredN3ToNeoXMessage: BackendBridgeOperation = {
  ...n3ToNeoX,
  nonce: 3,
  executionAvailability: "expired",
  executionDeadline: "2025-12-17T10:48:57Z",
  lifecycle: {
    ...n3ToNeoX.lifecycle,
    execution_deadline: neoXDeadline("1765968537", "2025-12-17T10:48:57Z"),
  },
};

/** N3 → Neo X, arrived, not executed, window still open at the request time. */
export const openN3ToNeoXMessage: BackendBridgeOperation = {
  ...n3ToNeoX,
  executionAvailability: "open",
  executionDeadline: "2026-12-05T12:00:00Z",
  lifecycle: {
    ...n3ToNeoX.lifecycle,
    execution_deadline: neoXDeadline("1796472000", "2026-12-05T12:00:00Z"),
  },
};

/** Coverage not proven: executionStatus and the deadline are absent (lifecycle.unknown). */
export const unknownAvailabilityMessage: BackendBridgeOperation = {
  ...recordedExecutableMessage,
  executionAvailability: "unknown",
  lifecycle: { ...recordedExecutableMessage.lifecycle, execution_deadline: null },
};

/**
 * Deadline known and past by the clock, but indexed coverage has not reached a later block:
 * the backend reports unknown, never expired.
 */
export const unprovenExpiryMessage: BackendBridgeOperation = {
  ...expiredNeoXToN3Message,
  executionAvailability: "unknown",
  lifecycle: {
    ...expiredNeoXToN3Message.lifecycle,
    coverage: { ...n3Coverage, proven_through_time: "2026-11-22T09:47:42.146Z" },
  },
};

/** Store-only message: execution does not apply. */
export const notApplicableMessage: BackendBridgeOperation = {
  ...syntheticStoreMessage,
  executionAvailability: "not_applicable",
  executionDeadline: null,
  lifecycle: { ...syntheticStoreMessage.lifecycle, execution_deadline: null },
};

/** An older backend: the same arrived, unexecuted message 14 without the #55 fields. */
export const legacyUnexecutedMessage: BackendBridgeOperation = {
  ...recordedExecutableMessage,
  nonce: 14,
  executionStatus: "not_executed",
  execution_tx_hash: null,
  lifecycle: { ...recordedExecutableMessage.lifecycle, coverage: n3Coverage, unknown: [] },
};
