/**
 * Lifecycle API responses.
 *
 * "recorded" fixtures are GET /operations/{nonce} responses served by bridge-indexer-backend
 * f31d4ac (PR #41) over its recorded mainnet evidence (TestLifecycleAPIOverRecordedMainnetEvidence).
 * Values marked "synthesized" are that test's own stand-in source records, not chain data.
 * Destination coverage is unproven, as in production before recovery.
 *
 * "synthetic" fixtures are hand-made variants for states that need proven coverage or have no
 * recorded example; each says what it changes.
 */
import type { BackendBridgeOperation } from "@/features/bridges/types/backend-api";

export const recordedImmediateDistribution: BackendBridgeOperation = {
  amount: "24948154266058",
  bridge_type: "token",
  completion_timestamp: "2026-09-08T09:13:52Z",
  dest_block_height: 7646446,
  dest_token_contract: "e816dee05cf6d0f2a57eb4c489241d8326b5d106", // gitleaks:allow (public token contract)
  dest_tx_hash: "0xc34ba5e2efcc32a5c6b317c87e8ad7b4e5e2113e9a0eb333e6f79cc8a4f6cdb2",
  destination_chain: "neo_x",
  direction: "deposit",
  executionStatus: "executed",
  execution_tx_hash: "0xc34ba5e2efcc32a5c6b317c87e8ad7b4e5e2113e9a0eb333e6f79cc8a4f6cdb2",
  from_address: "cf613e64f9f060ce23daa1ac6ee7818467df5279",
  lifecycle: {
    claim: null,
    claimable: null,
    coverage: {
      chain: "neo_x",
      proven: false,
      proven_through: 0,
      reason: "historical recovery not handed off to live indexing",
    },
    distribution: {
      block_hash: "0x956737f74f22e267469f3678c716a3aa5a1f53a2896d03a3f1647f9c2ceec8cd",
      block_height: 7646446,
      chain: "neo_x",
      contract: "0x1212000000000000000000000000000000000004",
      kind: "event",
      observed_at: "2026-09-08T09:13:52Z",
      position: "2",
      tx_hash: "0xc34ba5e2efcc32a5c6b317c87e8ad7b4e5e2113e9a0eb333e6f79cc8a4f6cdb2",
    },
    execution: null,
    settlement: {
      block_hash: "0x956737f74f22e267469f3678c716a3aa5a1f53a2896d03a3f1647f9c2ceec8cd",
      block_height: 7646446,
      chain: "neo_x",
      contract: "0x1212000000000000000000000000000000000004",
      kind: "event",
      observed_at: "2026-09-08T09:13:52Z",
      payload: {
        root: "0x5c744169481efcfcee2650c2f62a8352284f0c78d9c8af0732ae00f100d6bc83",
      },
      position: "0",
      tx_hash: "0xc34ba5e2efcc32a5c6b317c87e8ad7b4e5e2113e9a0eb333e6f79cc8a4f6cdb2",
    },
    unknown: [],
  },
  nonce: 27,
  root: "5c744169481efcfcee2650c2f62a8352284f0c78d9c8af0732ae00f100d6bc83",
  settledAt: "2026-09-08T09:13:52Z",
  settlementStatus: "settled",
  settlement_tx_hash: "0xc34ba5e2efcc32a5c6b317c87e8ad7b4e5e2113e9a0eb333e6f79cc8a4f6cdb2",
  source_block_height: 13051516,
  source_chain: "neo_n3",
  source_tx_hash: "7f3a35997b347304c5f3de909e20c4c8ddc4fb17b488646ab36dbf820f2cc4a0",
  status: "completed",
  timestamp: "2026-09-08T09:13:45.523Z",
  to_address: "e805c07ffe55dc3bd5c437d340d60bed9dcc5777",
  token_contract: "57d1761945697a2257be76b756dcc9c19b512ff1",
};

export const recordedTokenClaim: BackendBridgeOperation = {
  bridge_type: "token",
  dest_token_contract: "0xc28736dc83f4fd43d6fb832fd93c3ee7bb26828f", // gitleaks:allow (public token contract)
  destination_chain: "neo_x",
  direction: "deposit",
  executionStatus: "executed",
  execution_tx_hash: "0xeba5f8409858a106934f567f9562e5ab9269835d938a6f64d0031a3ccfb04ab4",
  from_address: "synthesized",
  lifecycle: {
    claim: {
      block_hash: "0xc853d82a6c772f2e3fef72ab71c064b27fada9ff6a0ff4e508e71a1a0472afea",
      block_height: 6757004,
      chain: "neo_x",
      contract: "0x1212000000000000000000000000000000000004",
      implementation: "0x671BCB1b24e75a37aDB283FfA509620c02eb35C6",
      kind: "call",
      observed_at: "2026-06-09T07:58:38Z",
      payload: {
        nonce: 108,
        selector: "0x1698755f",
        token: "0xc28736dc83f4fd43d6fb832Fd93c3eE7bB26828f", // gitleaks:allow (public token contract)
        transfer: {
          amount: "14001000000000000000000",
          log_index: 0,
          recipient: "0xCE0c7fBe9c64bC4b1Bdc1436f2fE8e795dd01E90",
        },
      },
      position: "top-level",
      tx_hash: "0xeba5f8409858a106934f567f9562e5ab9269835d938a6f64d0031a3ccfb04ab4",
    },
    claimable: {
      block_hash: "0x5dc12e222af3268d6708679e5395f2de5830625ee013f2cc1f4bb65a969282c8",
      block_height: 6748615,
      chain: "neo_x",
      contract: "0x1212000000000000000000000000000000000004",
      kind: "event",
      observed_at: "2026-06-08T11:27:20Z",
      payload: {
        amount: "14001000000000000000000",
        recipient: "0xCE0c7fBe9c64bC4b1Bdc1436f2fE8e795dd01E90",
      },
      position: "1",
      tx_hash: "0xf81aeb05ae05142e69eb61414cfdfcc8b947ac0019357ce9dddb3d1fb64c29f3",
    },
    coverage: {
      chain: "neo_x",
      proven: false,
      proven_through: 0,
      reason: "historical recovery not handed off to live indexing",
    },
    distribution: null,
    execution: null,
    settlement: {
      block_hash: "0x5dc12e222af3268d6708679e5395f2de5830625ee013f2cc1f4bb65a969282c8",
      block_height: 6748615,
      chain: "neo_x",
      contract: "0x1212000000000000000000000000000000000004",
      kind: "event",
      observed_at: "2026-06-08T11:27:20Z",
      payload: {
        root: "0x2905dba6afde311f4f766e765c26eb1f55e29dcb183b95f73be83fc286e25f9b",
      },
      position: "0",
      tx_hash: "0xf81aeb05ae05142e69eb61414cfdfcc8b947ac0019357ce9dddb3d1fb64c29f3",
    },
    unknown: [],
  },
  nonce: 108,
  settledAt: "2026-06-08T11:27:20Z",
  settlementStatus: "settled",
  settlement_tx_hash: "0xf81aeb05ae05142e69eb61414cfdfcc8b947ac0019357ce9dddb3d1fb64c29f3",
  source_block_height: 0,
  source_chain: "neo_n3",
  source_tx_hash: "synthesized-source",
  status: "pending",
  timestamp: "2025-01-01T00:00:00Z",
  to_address: "synthesized",
  token_contract: "ef4073a0f2b305a38ec4050e4d3d28bc40ea63f5", // gitleaks:allow (public token contract)
};

export const recordedClaimableUnknown: BackendBridgeOperation = {
  bridge_type: "native",
  destination_chain: "neo_x",
  direction: "deposit",
  from_address: "synthesized",
  lifecycle: {
    claim: null,
    claimable: {
      block_hash: "0xc854ae519b05360277ad7496b8081b4ac56ccb322071c59288847b0bdc54ec6c",
      block_height: 1270711,
      chain: "neo_x",
      contract: "0x1212000000000000000000000000000000000004",
      kind: "event",
      observed_at: "2025-01-14T11:35:25Z",
      payload: {
        amount: "6990000000",
        recipient: "0x1212000000000000000000000000000000000004",
      },
      position: "2",
      tx_hash: "0x8b59706b640499547ca7d21091ab1e692ae149eb5746db16d73439002be1b0f9",
    },
    coverage: {
      chain: "neo_x",
      proven: false,
      proven_through: 0,
      reason: "historical recovery not handed off to live indexing",
    },
    distribution: null,
    execution: null,
    settlement: {
      block_hash: "0xc854ae519b05360277ad7496b8081b4ac56ccb322071c59288847b0bdc54ec6c",
      block_height: 1270711,
      chain: "neo_x",
      contract: "0x1212000000000000000000000000000000000004",
      kind: "event",
      observed_at: "2025-01-14T11:35:25Z",
      payload: {
        root: "0xdb2e12b71bba2b9a0b5ef6ebbf055247eb7d8c922ead2add66c8d05c04ed5145",
      },
      position: "1",
      tx_hash: "0x8b59706b640499547ca7d21091ab1e692ae149eb5746db16d73439002be1b0f9",
    },
    unknown: ["executionStatus"],
  },
  nonce: 958,
  settledAt: "2025-01-14T11:35:25Z",
  settlementStatus: "settled",
  settlement_tx_hash: "0x8b59706b640499547ca7d21091ab1e692ae149eb5746db16d73439002be1b0f9",
  source_block_height: 0,
  source_chain: "neo_n3",
  source_tx_hash: "synthesized-source",
  status: "pending",
  timestamp: "2025-01-01T00:00:00Z",
  to_address: "synthesized",
};

export const recordedExecutableMessage: BackendBridgeOperation = {
  bridge_type: "message",
  destination_chain: "neo_n3",
  direction: "withdrawal",
  from_address: "synthesized",
  lifecycle: {
    claim: null,
    claimable: null,
    coverage: {
      chain: "neo_n3",
      proven: false,
      proven_through: 0,
      reason: "historical recovery not handed off to live indexing",
    },
    distribution: null,
    execution: null,
    settlement: {
      block_hash: "b3bc6b69a3c0ececa0f33c3da0626919a37e13a66100b95343465037eaaad355",
      block_height: 14720342,
      chain: "neo_n3",
      contract: "de9cc59df7484ae2f2d2c1ce7a66dccbd5c8bd11",
      kind: "notification",
      observed_at: "2026-11-08T10:05:11.91Z",
      payload: {
        root: "bd8a3be21d32d769c8f80e7f803166aa7c29bdfb72a315aabb3678869eb324f6",
        store: {
          contract: "de9cc59df7484ae2f2d2c1ce7a66dccbd5c8bd11",
          metadata: "4004210021044e49f06a28140393894f4eb8ee287a2091e70b1418bf57e8263b2000",
          position: "0:1",
        },
      },
      position: "0:0",
      tx_hash: "def33b868178c301b2f2ebd874e45f12e89a911b0aca4fc29828d3808528924e",
    },
    unknown: ["executionStatus"],
  },
  message: {
    metadata: {
      store_result: false,
      timestamp: 1794132302,
    },
    metadata_hex: "0x4004210021044e49f06a28140393894f4eb8ee287a2091e70b1418bf57e8263b2000",
    metadata_source: "destination_store",
    type: "execute",
  },
  nonce: 15,
  settledAt: "2026-11-08T10:05:11.91Z",
  settlementStatus: "settled",
  settlement_tx_hash: "def33b868178c301b2f2ebd874e45f12e89a911b0aca4fc29828d3808528924e",
  source_block_height: 0,
  source_chain: "neo_x",
  source_tx_hash: "synthesized-source",
  status: "pending",
  timestamp: "2025-01-01T00:00:00Z",
  to_address: "synthesized",
};

/** Recorded from the production API (legacy backend, no lifecycle projection) on 2026-11-30. */
export const productionLegacyOperation: BackendBridgeOperation = {
  bridge_type: "token",
  direction: "deposit",
  nonce: 100,
  source_chain: "neo_n3",
  destination_chain: "neo_x",
  source_block_height: 10172800,
  dest_block_height: 6624631,
  source_tx_hash: "7a69daaf1e47bb71eebf40d203a32a0048cc00aade5a708c1a37dc4a26d76247",
  dest_tx_hash: "0x13db94aa292ad550ad8a7e3cb5d1e718f52cc58fef3dfc5f26f111ab2a23da76",
  token_contract: "ef4073a0f2b305a38ec4050e4d3d28bc40ea63f5", // gitleaks:allow (public token contract)
  dest_token_contract: "c28736dc83f4fd43d6fb832fd93c3ee7bb26828f",
  root: "11392f7e6b2c39d2d8c467228b6a55347ba6a64dc4e66dd71d6979a20c01f298",
  amount: "1",
  from_address: "05c150abd934b78a25ab63c9be42711c6f1581f3",
  to_address: "8acbccaf22b74db1c2842d68781e25c65769efb5",
  timestamp: "2026-05-26T19:49:10.532Z",
  completion_timestamp: "2026-05-26T19:49:18Z",
  status: "completed",
};

const unknownCoverage = recordedClaimableUnknown.lifecycle!.coverage!;
const provenCoverage = { chain: "neo_x", proven: true, proven_through: 1280000 };

/**
 * Synthetic: the production legacy record as the new backend serves it before recovery,
 * with no lifecycle evidence. Legacy status stays "completed".
 */
export const legacyCompletedWithoutEvidence: BackendBridgeOperation = {
  ...productionLegacyOperation,
  lifecycle: {
    settlement: null,
    distribution: null,
    claimable: null,
    claim: null,
    execution: null,
    coverage: unknownCoverage,
    unknown: ["settlementStatus", "executionStatus"],
  },
};

/** Synthetic: recorded claimable 958 with proven coverage and no claim (verified Claimable). */
export const syntheticClaimableProven: BackendBridgeOperation = {
  ...recordedClaimableUnknown,
  executionStatus: "not_executed",
  execution_tx_hash: null,
  lifecycle: { ...recordedClaimableUnknown.lifecycle, coverage: provenCoverage, unknown: [] },
};

/** Synthetic: proven coverage, no arrival yet. */
export const syntheticAwaitingRelay: BackendBridgeOperation = {
  ...productionLegacyOperation,
  status: "pending",
  dest_tx_hash: undefined,
  completion_timestamp: undefined,
  settlementStatus: "not_settled",
  settledAt: null,
  settlement_tx_hash: null,
  executionStatus: "not_executed",
  execution_tx_hash: null,
  lifecycle: {
    settlement: null,
    distribution: null,
    claimable: null,
    claim: null,
    execution: null,
    coverage: provenCoverage,
    unknown: [],
  },
};

/** Synthetic: recorded message 15 as a store-only message (execution not applicable). */
export const syntheticStoreMessage: BackendBridgeOperation = {
  ...recordedExecutableMessage,
  executionStatus: null,
  execution_tx_hash: null,
  // store_result is decoded only for executable messages.
  message: {
    ...recordedExecutableMessage.message,
    type: "store",
    metadata: { timestamp: 1794132302 },
  },
  lifecycle: { ...recordedExecutableMessage.lifecycle, unknown: [] },
};

/** Synthetic: recorded message 15 as a result message for message 14. */
export const syntheticResultMessage: BackendBridgeOperation = {
  ...syntheticStoreMessage,
  message: {
    ...recordedExecutableMessage.message,
    type: "return",
    metadata: { timestamp: 1794132302, related_message_nonce: "14" },
  },
};

const neoXExecutionTx = `0x${"e".repeat(64)}`;

const neoXRelayTx = `0x${"5".repeat(64)}`;

/**
 * Synthetic: an N3 → Neo X executable message read from its source MessageSend, executed on
 * Neo X with a failed target call (Neo X Execution payload shape). The sender is an N3 script
 * hash in little-endian hex, as the backend publishes it; metadata_hex is a placeholder and
 * does not encode the decoded metadata.
 */
export const syntheticFailedTargetMessage: BackendBridgeOperation = {
  bridge_type: "message",
  direction: "deposit",
  nonce: 16,
  source_chain: "neo_n3",
  destination_chain: "neo_x",
  source_block_height: 8484786,
  source_tx_hash: "ae533f74a22a33827718b14ebc083df8f3425f1a396e8a2cf7cebfe104311a57",
  from_address: "unknown",
  to_address: "",
  timestamp: "2026-11-08T10:00:00Z",
  status: "completed",
  settlementStatus: "settled",
  settledAt: "2026-11-08T10:05:00Z",
  settlement_tx_hash: neoXRelayTx,
  executionStatus: "executed",
  execution_tx_hash: neoXExecutionTx,
  message: {
    type: "execute",
    metadata_source: "source",
    metadata_hex: "0x01",
    metadata: {
      timestamp: 1794132302,
      sender: "d237b0efebfde59633394c6ef04485c241ab2e62",
      store_result: true,
    },
  },
  lifecycle: {
    settlement: {
      kind: "event",
      chain: "neo_x",
      contract: "0x1212000000000000000000000000000000000004",
      block_height: 7646490,
      tx_hash: neoXRelayTx,
      observed_at: "2026-11-08T10:05:00Z",
      position: "0",
    },
    distribution: null,
    claimable: null,
    claim: null,
    execution: {
      kind: "event",
      chain: "neo_x",
      contract: "0x1212000000000000000000000000000000000004",
      block_height: 7646500,
      tx_hash: neoXExecutionTx,
      observed_at: "2026-11-08T10:06:00Z",
      position: "3",
      payload: { success: false, return_data: "0x" },
    },
    coverage: unknownCoverage,
    unknown: [],
  },
};

/**
 * Recorded with backend PR #44 (4addc5b): the operation served by GET /operations/{nonce} after
 * the live N3 path decoded the recorded mainnet MessageSend nonce 1
 * (TestN3MessagePayloadFromRecordedMessageSend). The raw message is 0x2000.
 */
export const recordedRawMessageN3: BackendBridgeOperation = {
  bridge_type: "message",
  destination_chain: "neo_x",
  direction: "deposit",
  executionStatus: null,
  execution_tx_hash: null,
  from_address: "unknown",
  lifecycle: {
    claim: null,
    claimable: null,
    coverage: {
      chain: "neo_x",
      proven: false,
      proven_through: 0,
      reason: "no historical recovery recorded",
    },
    distribution: null,
    execution: null,
    settlement: null,
    unknown: ["settlementStatus"],
  },
  message: {
    metadata: {
      related_message_nonce: "2",
      sender: "ce7a2e6b6a6d587d27d95946f8cec0f7cb398c6c",
      timestamp: 1765362901113,
    },
    metadata_hex: "0x400421010221067920d4079b0128146c8c39cbf7c0cef84659d9277d586d6a6b2e7ace210102",
    metadata_source: "source",
    raw_evidence: {
      block_hash: "6606069c85773ed96a46295e10e64535dd7fa4888850afa5302484b8b286642d",
      block_height: 8484786,
      chain: "neo_n3",
      contract: "de9cc59df7484ae2f2d2c1ce7a66dccbd5c8bd11",
      kind: "notification",
      observed_at: "2025-12-10T10:35:01.113Z",
      position: "0:1",
      tx_hash: "ae533f74a22a33827718b14ebc083df8f3425f1a396e8a2cf7cebfe104311a57",
    },
    raw_hex: "0x2000",
    type: "return",
  },
  nonce: 1,
  root: "3098f856a7af267bb247510992f08c8dbcd2b7b8e700520891f179fc013a6f4c",
  source_block_height: 8484786,
  source_chain: "neo_n3",
  source_tx_hash: "ae533f74a22a33827718b14ebc083df8f3425f1a396e8a2cf7cebfe104311a57",
  status: "pending",
  timestamp: "2025-12-10T10:35:01.113Z",
  to_address: "",
};

/**
 * Recorded with backend PR #44 (4addc5b): the recorded mainnet Neo X MessageSend nonce 1
 * ("Hello from NeoX") served by the API (TestNeoXMessagePayloadThroughAPI). Block times are
 * that test's synthetic stand-in.
 */
export const recordedRawMessageNeoX: BackendBridgeOperation = {
  amb_message_type: "store_only",
  bridge_type: "message",
  completion_timestamp: "2025-06-15T15:06:40Z",
  destination_chain: "neo_n3",
  direction: "withdrawal",
  executionStatus: null,
  execution_tx_hash: null,
  from_address: "0x170c095A1a24958597177cb74044138C90944BCC",
  lifecycle: {
    claim: null,
    claimable: null,
    coverage: {
      chain: "neo_n3",
      proven: false,
      proven_through: 0,
      reason: "no historical recovery recorded",
    },
    distribution: null,
    execution: null,
    settlement: null,
    unknown: ["settlementStatus"],
  },
  message: {
    metadata: {
      sender: "0x170c095a1a24958597177cb74044138c90944bcc",
      timestamp: 1765362088,
    },
    metadata_hex:
      "0x000000000000000000000000000000000000000000000000000000000000000100000000000000000000000000000000000000000000000000000000693949a8000000000000000000000000170c095a1a24958597177cb74044138c90944bcc",
    metadata_source: "source",
    raw_evidence: {
      block_hash: "0x4ed3507e2aacab6f6a87e381d1c348c352cbc2085423c48b79e96f1f45154945",
      block_height: 4993835,
      chain: "neo_x",
      contract: "0x1212000000000000000000000000000000000009",
      kind: "event",
      observed_at: "2025-06-15T15:06:40Z",
      position: "0",
      tx_hash: "0xe2b790cbcd3ae1f7c793f8926a40480161e7be324c3085b0e4a624ba5028e5e5",
    },
    raw_hex: "0x48656c6c6f2066726f6d204e656f58",
    type: "store",
  },
  nonce: 1,
  root: "0xab64207556a2aebb36f174abd11949c48da5f7c9b7f72ef2abb827b29cf2f51a",
  source_block_height: 4993835,
  source_chain: "neo_x",
  source_tx_hash: "0xe2b790cbcd3ae1f7c793f8926a40480161e7be324c3085b0e4a624ba5028e5e5",
  status: "completed",
  timestamp: "2025-06-15T15:06:40Z",
  to_address: "",
};

/** Synthetic: the recorded N3 message as an observed empty message. */
export const syntheticEmptyRawMessage: BackendBridgeOperation = {
  ...recordedRawMessageN3,
  message: { ...recordedRawMessageN3.message, raw_hex: "0x" },
};

/** Synthetic: the recorded N3 message before its bytes are indexed (backend #44, unknown). */
export const syntheticUnknownRawMessage: BackendBridgeOperation = {
  ...recordedRawMessageN3,
  message: { ...recordedRawMessageN3.message, raw_hex: undefined, raw_evidence: undefined },
  lifecycle: {
    ...recordedRawMessageN3.lifecycle,
    unknown: ["settlementStatus", "message.raw_hex"],
  },
};
