import { ApiError } from "@/lib/api/errors";

import type {
  BackendBridgeConfig,
  BackendBridgeOperation,
  BackendBridgeType,
  BackendDirectionalInstanceSync,
  BackendHealthResponse,
  BackendIndexerStateResponse,
  BackendOperationsResponse,
} from "../types/backend-api";

export type { BackendBridgeOperation, BackendBridgeType, BackendOperationsResponse };

export interface BridgeOperationsApiClient {
  get: <T>(
    endpoint: string,
    options?: {
      skipAuth?: boolean;
    }
  ) => Promise<T>;
}

/**
 * Fetches all bridge operations from the backend using pagination via the client API.
 */
export async function fetchAllBridgeOperationsViaClient(
  api: BridgeOperationsApiClient,
  bridgeType?: BackendBridgeType
): Promise<BackendBridgeOperation[]> {
  const pageSize = 500;
  let offset = 0;
  let total = Number.POSITIVE_INFINITY;
  const all: BackendBridgeOperation[] = [];

  while (offset < total) {
    const params = new URLSearchParams({
      limit: String(pageSize),
      offset: String(offset),
    });

    if (bridgeType) {
      params.set("bridge_type", bridgeType);
    }

    const payload = await api.get<BackendOperationsResponse>(`/operations?${params.toString()}`, {
      skipAuth: true,
    });

    if (!payload.operations.length) {
      break;
    }

    all.push(...payload.operations);
    total = payload.total;
    offset += payload.operations.length;

    // Safety valve in case backend total is inconsistent.
    if (offset > 20000) {
      break;
    }
  }

  return all;
}

/**
 * Fetches directional sync instances from the backend.
 */
export async function fetchSyncInstancesViaClient(
  api: BridgeOperationsApiClient
): Promise<BackendDirectionalInstanceSync[]> {
  return api.get<BackendDirectionalInstanceSync[]>("/sync/instances", { skipAuth: true });
}

/**
 * Fetches overall bridge health from the backend.
 */
export async function fetchHealthViaClient(
  api: BridgeOperationsApiClient
): Promise<BackendHealthResponse> {
  return api.get<BackendHealthResponse>("/health", { skipAuth: true });
}

/**
 * Fetches indexer state from the backend.
 */
export async function fetchIndexerStateViaClient(
  api: BridgeOperationsApiClient
): Promise<BackendIndexerStateResponse> {
  return api.get<BackendIndexerStateResponse>("/indexer/state", { skipAuth: true });
}

/** One message operation's identity: the backend's exact key, never a nonce alone. */
export interface MessageIdentity {
  direction: "deposit" | "withdrawal";
  nonce: number;
}

/**
 * Exact message operation lookup (backend PR #58): reads that identity by key, without scanning
 * history. Null when no record is stored; an answer for another identity is not used.
 */
export async function fetchMessageOperationViaClient(
  api: BridgeOperationsApiClient,
  { direction, nonce }: MessageIdentity
): Promise<BackendBridgeOperation | null> {
  const params = new URLSearchParams({ bridge_type: "message", direction });
  try {
    const operations = await api.get<BackendBridgeOperation[]>(
      `/operations/${nonce}?${params.toString()}`,
      { skipAuth: true }
    );
    return (
      operations.find(
        (op) => op.bridge_type === "message" && op.direction === direction && op.nonce === nonce
      ) ?? null
    );
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

/**
 * Bridge configuration and contract-read state (backend #63, PR #64), from the indexer's snapshot.
 * Null when this indexer does not serve the endpoint (404).
 */
export async function fetchBridgeConfigViaClient(
  api: BridgeOperationsApiClient
): Promise<BackendBridgeConfig | null> {
  try {
    return await api.get<BackendBridgeConfig>("/bridges/config", { skipAuth: true });
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}
