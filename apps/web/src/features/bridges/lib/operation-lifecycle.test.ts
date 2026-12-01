import {
  legacyCompletedWithoutEvidence,
  productionLegacyOperation,
  recordedClaimableUnknown,
  recordedExecutableMessage,
  recordedImmediateDistribution,
  recordedTokenClaim,
  syntheticAwaitingRelay,
  syntheticClaimableProven,
  syntheticFailedTargetMessage,
  syntheticResultMessage,
  syntheticStoreMessage,
} from "@/test/fixtures/operation-lifecycle";

import {
  describeMessageType,
  describeOutcome,
  describeRelay,
  hasLifecycle,
  outcomeTransactionLabel,
  verifiedMessageSender,
} from "./operation-lifecycle";

import type { BackendBridgeOperation } from "../types/backend-api";

test.each<[string, BackendBridgeOperation, string, string, string | undefined, string]>([
  [
    "immediate distribution",
    recordedImmediateDistribution,
    "Relayed",
    "Completed",
    "Distributed at relay",
    "Distribution transaction",
  ],
  ["claim after relay", recordedTokenClaim, "Relayed", "Completed", "Claimed", "Claim transaction"],
  [
    "claimable without proven coverage",
    recordedClaimableUnknown,
    "Relayed",
    "Unknown",
    "Made claimable at relay; claim not verified",
    "Outcome transaction",
  ],
  [
    "verified claimable",
    syntheticClaimableProven,
    "Relayed",
    "Claimable",
    undefined,
    "Outcome transaction",
  ],
  [
    "awaiting relay",
    syntheticAwaitingRelay,
    "Awaiting relay",
    "Not executed",
    undefined,
    "Outcome transaction",
  ],
  [
    "relay-only executable message",
    recordedExecutableMessage,
    "Relayed",
    "Unknown",
    undefined,
    "Execution transaction",
  ],
  [
    "store message",
    syntheticStoreMessage,
    "Relayed",
    "Not applicable",
    undefined,
    "Execution transaction",
  ],
  [
    "result message",
    syntheticResultMessage,
    "Relayed",
    "Not applicable",
    undefined,
    "Execution transaction",
  ],
  [
    "executed message with a failed target call",
    syntheticFailedTargetMessage,
    "Relayed",
    "Executed",
    "Target call failed",
    "Execution transaction",
  ],
  [
    "legacy completed record without evidence",
    legacyCompletedWithoutEvidence,
    "Unknown",
    "Unknown",
    undefined,
    "Outcome transaction",
  ],
])("%s", (_name, op, relay, outcome, note, txLabel) => {
  expect(hasLifecycle(op)).toBe(true);
  expect(describeRelay(op).label).toBe(relay);
  expect(describeOutcome(op).label).toBe(outcome);
  expect(describeOutcome(op).note).toBe(note);
  expect(outcomeTransactionLabel(op)).toBe(txLabel);
});

test("does not label a claimable Claimable without proven non-execution", () => {
  expect(describeOutcome(recordedClaimableUnknown).label).not.toBe("Claimable");
  // Proven non-execution without claimable evidence is not Claimable either.
  const noEvidence = {
    ...syntheticClaimableProven,
    lifecycle: { ...syntheticClaimableProven.lifecycle, claimable: null },
  };
  expect(describeOutcome(noEvidence).label).toBe("Not executed");
});

test("a relayed message without execution is neutral, never awaiting execution", () => {
  // Older responses carry no expiry evidence: the window may already have closed.
  const proven = { ...recordedExecutableMessage, executionStatus: "not_executed" as const };
  expect(proven.settlementStatus).toBe("settled");
  expect(describeOutcome(proven)).toEqual({ label: "Not executed", tone: "secondary" });
});

test("a successful or unreported target result keeps the execution recorded", () => {
  const execution = syntheticFailedTargetMessage.lifecycle!.execution!;
  const succeeded = {
    ...syntheticFailedTargetMessage,
    lifecycle: {
      ...syntheticFailedTargetMessage.lifecycle,
      execution: { ...execution, payload: { success: true } },
    },
  };
  expect(describeOutcome(succeeded)).toMatchObject({
    label: "Executed",
    tone: "success",
    note: "Target call succeeded",
  });
  // N3 Execution payloads carry a typed result without a success flag.
  const n3 = {
    ...syntheticFailedTargetMessage,
    lifecycle: {
      ...syntheticFailedTargetMessage.lifecycle,
      execution: {
        ...execution,
        payload: { result: { type: "Boolean", value: false }, chunks: [] },
      },
    },
  };
  expect(describeOutcome(n3).label).toBe("Executed");
  expect(describeOutcome(n3).note).toBeUndefined();
});

test("message type labels", () => {
  expect(describeMessageType(recordedExecutableMessage)).toBe("Execute");
  expect(describeMessageType(syntheticStoreMessage)).toBe("Store");
  expect(describeMessageType(syntheticResultMessage)).toBe("Result");
  expect(describeMessageType({ ...recordedExecutableMessage, message: {} })).toBe("Unknown");
});

test("only source MessageSend metadata provides a verified sender", () => {
  expect(verifiedMessageSender(syntheticFailedTargetMessage)).toBe(
    "d237b0efebfde59633394c6ef04485c241ab2e62"
  );
  const storeWithSender = {
    ...recordedExecutableMessage,
    message: {
      ...recordedExecutableMessage.message,
      metadata: { ...recordedExecutableMessage.message!.metadata, sender: "0xrelayer-encoded" },
    },
  };
  expect(verifiedMessageSender(storeWithSender)).toBeUndefined();
});

test("legacy responses have no lifecycle and are never projected from legacy fields", () => {
  expect(hasLifecycle(productionLegacyOperation)).toBe(false);
  expect(describeRelay(productionLegacyOperation).label).toBe("Unknown");
  expect(describeOutcome(productionLegacyOperation).label).toBe("Unknown");
});
