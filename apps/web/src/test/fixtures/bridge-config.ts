/**
 * GET /bridges/config responses.
 *
 * `recordedBridgeConfig` is the backend's documented complete mainnet response
 * (`docs/fixtures/bridge-config-mainnet-response.json` at bridge-indexer-backend 4c98ac2, PR #64,
 * in `bridge-config-mainnet-response.ts`), with values unchanged.
 *
 * "synthetic" fixtures are hand-made variants of it; each says what it changes.
 */
import { bridgeConfigMainnetResponse as recorded } from "./bridge-config-mainnet-response";

import type {
  BackendBridgeConfig,
  BackendConfigRead,
  BackendTokenPair,
} from "@/features/bridges/types/backend-api";

export const recordedBridgeConfig = recorded as unknown as BackendBridgeConfig;

/** NDMEME, the first recorded pair, as the page identifies it (getTokenPairId). */
export const recordedNdmemePairId =
  "57d1761945697a2257be76b756dcc9c19b512ff1:e816dee05cf6d0f2a57eb4c489241d8326b5d106"; // gitleaks:allow (public token contracts)

function variant(change: (config: Required<BackendBridgeConfig>) => void): BackendBridgeConfig {
  const config = JSON.parse(JSON.stringify(recordedBridgeConfig)) as Required<BackendBridgeConfig>;
  change(config);
  return config;
}

const ndmeme = (config: Required<BackendBridgeConfig>) =>
  config.token.pairs![0] as BackendTokenPair;

const pending: BackendConfigRead = {
  status: "pending",
  last_attempt_at: null,
  last_success_at: null,
  as_of: null,
};

/** Synthetic: before the first refresh, every read is pending and nothing has values. */
export const syntheticStartupConfig: BackendBridgeConfig = {
  api_version: "v1",
  refresh_interval_seconds: 300,
  chains: {
    neo_n3: { last_attempt_at: null, last_complete_success_at: null, as_of: null },
    neo_x: { last_attempt_at: null, last_complete_success_at: null, as_of: null },
  },
  native: {
    neo_n3: {
      contract: recordedBridgeConfig.native!.neo_n3!.contract,
      read: pending,
      config: null,
      contract_state: null,
    },
    neo_x: {
      contract: recordedBridgeConfig.native!.neo_x!.contract,
      read: pending,
      config: null,
      contract_state: null,
    },
  },
  message: {
    neo_n3: {
      contract: recordedBridgeConfig.message!.neo_n3!.contract,
      read: pending,
      config: null,
      contract_state: null,
    },
    neo_x: {
      contract: recordedBridgeConfig.message!.neo_x!.contract,
      read: pending,
      config: null,
      contract_state: null,
    },
  },
  token: {
    registries: {
      neo_n3: {
        contract: recordedBridgeConfig.token!.registries!.neo_n3!.contract,
        read: pending,
        tokens: [],
        bound: 64,
      },
      neo_x: {
        contract: recordedBridgeConfig.token!.registries!.neo_x!.contract,
        read: pending,
        tokens: [],
        bound: 64,
      },
    },
    pairs: [],
  },
};

/** Synthetic: the N3 native bridge was never read (rpc_error); Neo X stays as recorded. */
export const syntheticPartialFailureConfig = variant((config) => {
  config.native.neo_n3 = {
    contract: config.native.neo_n3!.contract,
    read: {
      status: "unavailable",
      error: "rpc_error",
      last_attempt_at: "2026-12-02T10:01:00Z",
      last_success_at: null,
      as_of: null,
    },
    config: null,
    contract_state: null,
  };
});

/** Synthetic: the latest N3 refresh failed (height_unavailable); the last good values stay. */
export const syntheticStaleConfig = variant((config) => {
  config.native.neo_n3!.read = {
    ...config.native.neo_n3!.read,
    status: "stale",
    error: "height_unavailable",
    last_attempt_at: "2026-12-02T10:06:00Z",
  };
  config.message.neo_n3!.read = { ...config.native.neo_n3!.read };
});

/**
 * Synthetic: Neo X discovery hit the bound and the Neo X side of NDMEME is not listed, so the pair
 * is unknown, not one-sided.
 */
export const syntheticIncompleteDiscoveryConfig = variant((config) => {
  const registry = config.token.registries!.neo_x!;
  registry.discovery = "incomplete";
  registry.discovery_error = "bound_reached";
  registry.read = {
    ...registry.read,
    status: "stale",
    error: "discovery_incomplete",
    last_attempt_at: "2026-12-02T10:07:00Z",
  };
  ndmeme(config).neo_x = null;
  ndmeme(config).consistency = "unknown";
  ndmeme(config).consistency_reason = "neo_x_registry_not_fresh_complete";
});

/** Synthetic: the Neo X side of NDMEME names another N3 token. */
export const syntheticMismatchConfig = variant((config) => {
  const pair = ndmeme(config);
  pair.consistency = "mismatch";
  pair.consistency_reason = "neo_x_names_other_n3_token";
  pair.neo_x!.config!.counterpart_token = `0x${"11".repeat(20)}`;
});

/** Synthetic: only N3 registers NDMEME; Neo X's fresh, complete registry lacks the counterpart. */
export const syntheticOneSidedConfig = variant((config) => {
  const pair = ndmeme(config);
  pair.consistency = "one_sided";
  pair.consistency_reason = "not_registered_on_neo_x";
  pair.neo_x = null;
});

/**
 * Synthetic: the Neo X token is registered but its pair getter was never read, so the N3 token it
 * names is not known.
 */
export const syntheticPartialPairConfig = variant((config) => {
  const pair = ndmeme(config);
  pair.neo_n3_token = null;
  pair.neo_n3 = null;
  pair.neo_x = {
    ...pair.neo_x!,
    read: {
      status: "unavailable",
      error: "rpc_error",
      last_attempt_at: "2026-12-02T10:02:00Z",
      last_success_at: null,
      as_of: null,
    },
    config: null,
    contract_state: null,
  };
  pair.consistency = "unknown";
  pair.consistency_reason = "neo_x_read_not_fresh";
});

/** Synthetic: NDMEME's N3 symbol and decimals are unknown, so its N3 limits stay raw. */
export const syntheticMissingMetadataConfig = variant((config) => {
  const side = ndmeme(config).neo_n3!;
  side.metadata = { symbol: null, decimals: null, read_at: null };
  for (const key of ["min_deposit", "max_deposit"] as const) {
    side.config![key] = {
      ...side.config![key],
      decimals: null,
      asset: { ...side.config![key]!.asset, symbol: null },
    };
  }
});

/**
 * The recorded response with the N3 message pause flags that backend e0a5878 adds, all false as
 * in its own mainnet response (`docs/fixtures/bridge-config-mainnet-response.json` at e0a5878).
 */
export const recordedN3MessageFlagsConfig = variant((config) => {
  Object.assign(config.message.neo_n3!.contract_state!, {
    paused: false,
    sending_paused: false,
    executing_paused: false,
  });
});
