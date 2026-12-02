/**
 * Message operations with the execution results and result-message links of backend PR #58
 * (issue #57, head f87a281).
 *
 * Recorded: mainnet values from the backend's docs/fixtures/message-results.json (read-only calls
 * on 2026-12-01): N3 → Neo X message 4 executed on Neo X with success and 32 bytes of return
 * data, answered by Neo X → N3 result message 4; Neo X → N3 message 2 returned Boolean false on N3
 * (stored serialized as "IAA="), answered by N3 → Neo X result message 1. Everything else in
 * these objects (relay times, other hashes, coverage heights) is synthetic and marked so.
 */
import {
  recordedExecutableMessage,
  syntheticFailedTargetMessage,
  syntheticResultMessage,
} from "./operation-lifecycle";

import type { BackendBridgeOperation } from "@/features/bridges/types/backend-api";

type Message = NonNullable<BackendBridgeOperation["message"]>;
type ResultLookup = NonNullable<Message["result_messages"]>;

/** Recorded: the Neo X Execution log of N3 → Neo X message 4. */
export const recordedNeoXReturnData =
  "0x00000000000000000000000000000000000000000000152a3f037b809d940000";
export const recordedNeoXExecutionTx =
  "0xed5a669b2dd1430a286524ffe0f81dad27826104c20de4e4e3c9d8a2295ef9bf";

/** Synthetic coverage heights for complete lookups. */
const neoXThrough = 8467214;
const n3Through = 14990000;

/** Base: an executed N3 → Neo X executable message (synthetic lifecycle evidence). */
const n3ToNeoXExecutable: BackendBridgeOperation = {
  ...syntheticFailedTargetMessage,
  executionStatus: "executed",
  executionAvailability: "executed",
  message: {
    ...syntheticFailedTargetMessage.message,
    type: "execute",
    metadata: { ...syntheticFailedTargetMessage.message?.metadata, store_result: true },
  },
};

/** Base: an executed Neo X → N3 executable message (synthetic lifecycle evidence). */
const neoXToN3Executable: BackendBridgeOperation = {
  ...recordedExecutableMessage,
  executionStatus: "executed",
  executionAvailability: "executed",
  execution_tx_hash: "c".repeat(64),
  message: {
    ...recordedExecutableMessage.message,
    type: "execute",
    metadata: { ...recordedExecutableMessage.message?.metadata, store_result: true },
  },
};

function lookup(partial: Partial<ResultLookup>): ResultLookup {
  return { lookup: "complete", items: [], ...partial };
}

/** Recorded relation and result: N3 → Neo X message 4, answered by Neo X → N3 message 4. */
export const recordedN3ToNeoXMessage4: BackendBridgeOperation = {
  ...n3ToNeoXExecutable,
  nonce: 4,
  execution_tx_hash: recordedNeoXExecutionTx,
  message: {
    ...n3ToNeoXExecutable.message,
    execution_result: { chain: "neo_x", success: true, return_data: recordedNeoXReturnData },
    result_messages: lookup({
      searched_chain: "neo_x",
      searched_through: neoXThrough,
      items: [
        {
          direction: "withdrawal",
          nonce: 4,
          found: true,
          metadata_source: "source",
          settlementStatus: "settled",
          settledAt: "2026-11-30T12:00:00Z", // synthetic
          settlement_tx_hash: "b".repeat(64), // synthetic
        },
      ],
    }),
  },
};

/** Recorded relation: Neo X → N3 result message 4 answers N3 → Neo X message 4 (same nonce). */
export const recordedNeoXToN3ResultMessage4: BackendBridgeOperation = {
  ...syntheticResultMessage,
  nonce: 4,
  message: {
    ...syntheticResultMessage.message,
    type: "return",
    metadata: { related_message_nonce: "4", timestamp: 1794132302 },
    related_message: { direction: "deposit", nonce: 4, found: true },
  },
  executionStatus: null,
  executionAvailability: "not_applicable",
  executionDeadline: null,
};

/** Recorded result: Neo X → N3 message 2 returned Boolean false on N3 (a value, not a failure). */
export const recordedNeoXToN3Message2: BackendBridgeOperation = {
  ...neoXToN3Executable,
  nonce: 2,
  message: {
    ...neoXToN3Executable.message,
    execution_result: { chain: "neo_n3", result: { type: "Boolean", value: false }, chunks: 1 },
    result_messages: lookup({
      searched_chain: "neo_n3",
      searched_through: n3Through,
      items: [{ direction: "deposit", nonce: 1, found: true, settlementStatus: "settled" }],
    }),
  },
};

/** Recorded relation: N3 → Neo X result message 1 answers Neo X → N3 message 2. */
export const recordedN3ToNeoXResultMessage1: BackendBridgeOperation = {
  ...recordedNeoXToN3ResultMessage4,
  direction: "deposit",
  source_chain: "neo_n3",
  destination_chain: "neo_x",
  nonce: 1,
  message: {
    ...recordedNeoXToN3ResultMessage4.message,
    metadata: { related_message_nonce: "2", timestamp: 1794132302 },
    related_message: { direction: "withdrawal", nonce: 2, found: true },
  },
};

/** Synthetic: a Neo X committed execution whose target call failed (Error(string) revert data). */
export const syntheticNeoXCommittedFailure: BackendBridgeOperation = {
  ...n3ToNeoXExecutable,
  nonce: 7,
  message: {
    ...n3ToNeoXExecutable.message,
    execution_result: {
      chain: "neo_x",
      success: false,
      return_data:
        "0x08c379a0000000000000000000000000000000000000000000000000000000000000002000000000000000000000000000000000000000000000000000000000000000146e6f7420656e6f7567682062616c616e63650000000000000000000000000000",
    },
    result_messages: lookup({ searched_chain: "neo_x", searched_through: neoXThrough }),
  },
};

/** Synthetic: three result messages for one execution, with different relay states. */
export const syntheticRepeatedResults: BackendBridgeOperation = {
  ...recordedN3ToNeoXMessage4,
  nonce: 8,
  message: {
    ...recordedN3ToNeoXMessage4.message,
    result_messages: lookup({
      searched_chain: "neo_x",
      searched_through: neoXThrough,
      items: [
        {
          direction: "withdrawal",
          nonce: 9,
          found: true,
          metadata_source: "source",
          settlementStatus: "settled",
          settledAt: "2026-11-30T12:00:00Z",
          settlement_tx_hash: "1".repeat(64),
        },
        { direction: "withdrawal", nonce: 10, found: true, settlementStatus: "not_settled" },
        { direction: "withdrawal", nonce: 11, found: false },
      ],
    }),
  },
};

/** Synthetic: a result message whose original has no stored record. */
export const syntheticMissingOriginal: BackendBridgeOperation = {
  ...recordedNeoXToN3ResultMessage4,
  nonce: 12,
  message: {
    ...recordedNeoXToN3ResultMessage4.message,
    metadata: { related_message_nonce: "30", timestamp: 1794132302 },
    related_message: { direction: "deposit", nonce: 30, found: false },
  },
};

/** Synthetic, with the backend's exact reasons: lookups that are not complete yet. */
export const syntheticReconcilingLookup: BackendBridgeOperation = {
  ...recordedNeoXToN3Message2,
  message: {
    ...recordedNeoXToN3Message2.message,
    result_messages: {
      lookup: "incomplete",
      lookup_reason: "result message index is being reconciled with the stored records",
      searched_chain: "neo_n3",
      items: [],
    },
  },
};
export const syntheticUnprovenCoverageLookup: BackendBridgeOperation = {
  ...recordedN3ToNeoXMessage4,
  message: {
    ...recordedN3ToNeoXMessage4.message,
    result_messages: {
      ...recordedN3ToNeoXMessage4.message!.result_messages,
      lookup: "incomplete",
      lookup_reason:
        "neo_x coverage not proven: historical recovery not handed off to live indexing",
      searched_through: undefined,
    },
  },
};

/** Synthetic: empty and large results on both chains. */
export const syntheticEmptyNeoXResult: BackendBridgeOperation = {
  ...n3ToNeoXExecutable,
  nonce: 13,
  message: {
    ...n3ToNeoXExecutable.message,
    execution_result: { chain: "neo_x", success: true, return_data: "0x" },
  },
};
export const syntheticLargeNeoXResult: BackendBridgeOperation = {
  ...n3ToNeoXExecutable,
  nonce: 14,
  message: {
    ...n3ToNeoXExecutable.message,
    execution_result: { chain: "neo_x", success: true, return_data: `0x${"ab".repeat(2048)}` },
  },
};
export const syntheticVoidN3Result: BackendBridgeOperation = {
  ...neoXToN3Executable,
  nonce: 15,
  message: {
    ...neoXToN3Executable.message,
    execution_result: { chain: "neo_n3", result: { type: "Any" }, chunks: 1 },
  },
};
export const syntheticZeroN3Result: BackendBridgeOperation = {
  ...neoXToN3Executable,
  nonce: 16,
  message: {
    ...neoXToN3Executable.message,
    execution_result: { chain: "neo_n3", result: { type: "Integer", value: "0" }, chunks: 1 },
  },
};
export const syntheticChunkedN3Result: BackendBridgeOperation = {
  ...neoXToN3Executable,
  nonce: 17,
  message: {
    ...neoXToN3Executable.message,
    execution_result: {
      chain: "neo_n3",
      result: {
        type: "Array",
        value: [
          { type: "Integer", value: "0" },
          { type: "Boolean", value: false },
          { type: "ByteString", value: "" },
          { type: "ByteString", value: "q".repeat(4000) },
        ],
      },
      chunks: 3,
    },
  },
};

/** Synthetic: top-level byte results larger than the sidebar (about 6 KB of base64 each). */
export const syntheticLargeN3ByteString: BackendBridgeOperation = {
  ...neoXToN3Executable,
  nonce: 18,
  message: {
    ...neoXToN3Executable.message,
    execution_result: {
      chain: "neo_n3",
      result: { type: "ByteString", value: "QUJD".repeat(1500) },
      chunks: 2,
    },
  },
};
export const syntheticLargeN3Buffer: BackendBridgeOperation = {
  ...syntheticLargeN3ByteString,
  nonce: 19,
  message: {
    ...syntheticLargeN3ByteString.message,
    execution_result: {
      chain: "neo_n3",
      result: { type: "Buffer", value: "/w==".repeat(1500) },
      chunks: 2,
    },
  },
};
