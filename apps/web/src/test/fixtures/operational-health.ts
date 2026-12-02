/**
 * GET /health bodies as the backend serializes them (PR #48, issue #15, with each direction's relay
 * counts from backend PR #53): the operational v1 fields plus the deprecated pre-v1 `status`,
 * `updated_at` and per-bridge fields it keeps during the additive rollout. Messages follow
 * internal/monitor/operational.go.
 */
import type {
  BackendBridgeOperationalHealth,
  BackendDirectionHealth,
  BackendHealthResponse,
} from "@/features/bridges/types/backend-api";

export const healthCheckedAt = "2026-12-01T10:00:00Z";

type BridgeType = "native" | "token" | "message";

const legacyBridge = (bridgeType: BridgeType) => ({
  bridge_type: bridgeType,
  status: "healthy" as const,
  deposits_paused: false,
  withdrawals_paused: false,
});

const noRelay = { awaiting: 0, overdue: 0, unverified: 0 };

const openDirections = (): BackendDirectionHealth[] => [
  { srcChain: "neo_n3", dstChain: "neo_x", paused: false, relay: { ...noRelay } },
  { srcChain: "neo_x", dstChain: "neo_n3", paused: false, relay: { ...noRelay } },
];

const bridge = (bridgeType: BridgeType): BackendBridgeOperationalHealth => ({
  ...legacyBridge(bridgeType),
  bridgeType,
  directions: openDirections(),
  pending: 0,
  stuck: 0,
  stuckUnverified: 0,
});

/** Before the first evaluation: unknown, checkedAt null, legacy-only bridge entries. */
export const startupOperationalHealth: BackendHealthResponse = {
  apiVersion: "v1",
  overallStatus: "unknown",
  checkedAt: null,
  summary: "Waiting for the first health check.",
  issueCount: 0,
  issues: [],
  chains: {},
  bridges: (["native", "token", "message"] as const).map((bridgeType) => ({
    ...legacyBridge(bridgeType),
    bridgeType,
    directions: [],
    pending: 0,
    stuck: 0,
    stuckUnverified: 0,
  })),
  status: "healthy",
  updated_at: "2026-12-01T09:58:00Z",
};

/** A completed evaluation with every direction open and both chains current. */
export const healthyOperationalHealth: BackendHealthResponse = {
  apiVersion: "v1",
  overallStatus: "healthy",
  checkedAt: healthCheckedAt,
  summary: "All open bridge directions are operating normally.",
  issueCount: 0,
  issues: [],
  chains: {
    neo_n3: {
      rpcStatus: "reachable",
      indexedHeight: 8123456,
      tipHeight: 8123457,
      gap: 1,
      lastProgressAt: "2026-12-01T09:59:45Z",
      indexing: "current",
    },
    neo_x: {
      rpcStatus: "reachable",
      indexedHeight: 6123456,
      tipHeight: 6123456,
      gap: 0,
      lastProgressAt: "2026-12-01T09:59:58Z",
      indexing: "current",
    },
  },
  bridges: [bridge("native"), bridge("token"), bridge("message")],
  sync: {
    counts: { total: 7, synced: 7, source_ahead: 0, root_mismatch: 0, unknown: 0 },
    worst: { byDeltaNonce: [], rootMismatches: [] },
  },
  status: "healthy",
  updated_at: healthCheckedAt,
};

/** Replace one bridge's directions, keeping the rest of the healthy snapshot. */
export function withDirections(
  health: BackendHealthResponse,
  bridgeType: BridgeType,
  directions: BackendDirectionHealth[]
): BackendHealthResponse {
  return {
    ...health,
    bridges: health.bridges!.map((entry) =>
      entry.bridgeType === bridgeType ? { ...entry, directions } : entry
    ),
  };
}
