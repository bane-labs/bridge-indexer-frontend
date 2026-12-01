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
  executedPastDeadlineMessage,
  expiredN3ToNeoXMessage,
  expiredNeoXToN3Message,
  legacyUnexecutedMessage,
  notApplicableMessage,
  openN3ToNeoXMessage,
  unknownAvailabilityMessage,
  unprovenExpiryMessage,
} from "@/test/fixtures/execution-availability";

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

describe("message execution availability (backend #55)", () => {
  test.each([
    [
      "Neo X → N3 message 14, expired",
      expiredNeoXToN3Message,
      "Expired — not executed",
      "secondary",
      undefined,
    ],
    [
      "N3 → Neo X message 3, expired",
      expiredN3ToNeoXMessage,
      "Expired — not executed",
      "secondary",
      undefined,
    ],
    [
      "N3 → Neo X, window open",
      openN3ToNeoXMessage,
      "Not executed — execution window open",
      "info",
      undefined,
    ],
    [
      "Neo X → N3 message 13, executed past its deadline",
      executedPastDeadlineMessage,
      "Executed",
      "success",
      undefined,
    ],
    ["coverage not proven", unknownAvailabilityMessage, "Unknown", "unknown", undefined],
    ["deadline passed, expiry not proven", unprovenExpiryMessage, "Unknown", "unknown", undefined],
    ["store-only", notApplicableMessage, "Not applicable", "secondary", undefined],
    ["older backend", legacyUnexecutedMessage, "Not executed", "secondary", undefined],
  ] as const)("%s", (_name, op, label, tone, note) => {
    const outcome = describeOutcome(op);
    expect(outcome.label).toBe(label);
    expect(outcome.tone).toBe(tone);
    // Rows carry the state; the exact deadline is shown in the operation sidebar.
    expect(outcome.note).toBe(note);
    // Nothing but an open window may read as executable later.
    if (op.executionAvailability !== "open") expect(outcome.label).not.toMatch(/await|open/i);
    // Relay status stays separate from execution availability.
    expect(describeRelay(op).label).toBe("Relayed");
  });

  describe("the browser clock never changes the backend's availability", () => {
    afterEach(() => jest.useRealTimers());

    test.each([
      [
        "1 ms after an open deadline",
        openN3ToNeoXMessage,
        "2026-12-05T12:00:00.001Z",
        "Not executed — execution window open",
      ],
      [
        "exactly at an open deadline",
        openN3ToNeoXMessage,
        "2026-12-05T12:00:00.000Z",
        "Not executed — execution window open",
      ],
      [
        "1 ms after an unproven deadline",
        unprovenExpiryMessage,
        "2026-11-22T09:47:42.147Z",
        "Unknown",
      ],
      [
        "before an expired deadline",
        expiredNeoXToN3Message,
        "2026-11-22T09:47:42.145Z",
        "Expired — not executed",
      ],
      [
        "long after an executed message's deadline",
        executedPastDeadlineMessage,
        "2030-01-01T00:00:00Z",
        "Executed",
      ],
    ] as const)("%s", (_name, op, now, label) => {
      jest.useFakeTimers().setSystemTime(new Date(now));
      expect(describeOutcome(op).label).toBe(label);
    });
  });

  test("an asset keeps its own outcome; its not_applicable availability is not a message state", () => {
    const asset = {
      ...recordedTokenClaim,
      executionAvailability: "not_applicable" as const,
      executionDeadline: null,
    };
    expect(describeOutcome(asset).label).toBe(describeOutcome(recordedTokenClaim).label);
    expect(describeOutcome(asset).label).not.toBe("Not applicable");
  });

  test("a value this frontend does not know falls back to executionStatus, never to awaiting", () => {
    const future = { ...expiredNeoXToN3Message, executionAvailability: "retired" as "expired" };
    expect(describeOutcome(future).label).toBe("Not executed");
  });
});

test("only the open window has compact row wording; its label keeps the full state", () => {
  expect(describeOutcome(openN3ToNeoXMessage)).toEqual({
    label: "Not executed — execution window open",
    compactLabel: "Window open",
    tone: "info",
  });
  for (const op of [
    expiredNeoXToN3Message,
    executedPastDeadlineMessage,
    unknownAvailabilityMessage,
    notApplicableMessage,
    legacyUnexecutedMessage,
    recordedTokenClaim,
  ]) {
    expect(describeOutcome(op).compactLabel).toBeUndefined();
  }
});
