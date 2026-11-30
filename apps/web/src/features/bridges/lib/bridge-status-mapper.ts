import { resolveTokenSymbol } from "./bridge-operation-utils";
import { deriveIndexerStatus, deriveOperationStatus } from "./bridge-status";
import { formatStateRoot } from "./state-root";

import type { BackendBridgeOperation, BackendOperationStatus } from "../types/backend-api";
import type { DirectionalBridgeStatus } from "../types/bridge";

interface OperationGroup {
  bridgeFamily: DirectionalBridgeStatus["bridgeFamily"];
  tokenSymbol?: string;
  sourceChain: DirectionalBridgeStatus["sourceChain"];
  destinationChain: DirectionalBridgeStatus["destinationChain"];
  operations: {
    nonce: number;
    root?: string;
    sourceBlockHeight: number;
    destBlockHeight?: number;
    timestamp: string;
    completionTimestamp?: string;
    status: BackendOperationStatus;
  }[];
}

const EMPTY_ROOT = "0x0";

function groupOperationsByDirection(operations: BackendBridgeOperation[]): OperationGroup[] {
  const groups = new Map<string, OperationGroup>();

  for (const op of operations) {
    const tokenSymbol =
      op.bridge_type === "token" ? resolveTokenSymbol(op.dest_token_contract) : undefined;
    const key = [op.bridge_type, tokenSymbol ?? "", op.source_chain, op.destination_chain].join(
      "|"
    );

    const existing = groups.get(key);
    if (existing) {
      existing.operations.push({
        nonce: op.nonce,
        root: op.root,
        sourceBlockHeight: op.source_block_height,
        destBlockHeight: op.dest_block_height,
        timestamp: op.timestamp,
        completionTimestamp: op.completion_timestamp,
        status: op.status,
      });
      continue;
    }

    groups.set(key, {
      bridgeFamily: op.bridge_type,
      tokenSymbol,
      sourceChain: op.source_chain,
      destinationChain: op.destination_chain,
      operations: [
        {
          nonce: op.nonce,
          root: op.root,
          sourceBlockHeight: op.source_block_height,
          destBlockHeight: op.dest_block_height,
          timestamp: op.timestamp,
          completionTimestamp: op.completion_timestamp,
          status: op.status,
        },
      ],
    });
  }

  return Array.from(groups.values());
}

function mapGroupToStatus(group: OperationGroup): DirectionalBridgeStatus | null {
  const latestSource = [...group.operations].sort((a, b) => b.nonce - a.nonce)[0];
  if (!latestSource) {
    return null;
  }

  const latestCompleted = [...group.operations]
    .filter((op) => op.status === "completed")
    .sort((a, b) => b.nonce - a.nonce)[0];

  const destinationNonce = latestCompleted?.nonce ?? 0;
  const destinationRoot = latestCompleted?.root ?? EMPTY_ROOT;
  const destinationUpdatedAt = latestCompleted?.completionTimestamp ?? latestSource.timestamp;

  const source = {
    nonce: latestSource.nonce,
    root: formatStateRoot(latestSource.root ?? EMPTY_ROOT),
    blockNumber: latestSource.sourceBlockHeight,
    updatedAt: latestSource.timestamp,
  };

  const destination = {
    nonce: destinationNonce,
    root: formatStateRoot(destinationRoot),
    blockNumber: latestCompleted?.destBlockHeight,
    updatedAt: destinationUpdatedAt,
  };

  const lastUpdatedAt =
    new Date(source.updatedAt) > new Date(destination.updatedAt)
      ? source.updatedAt
      : destination.updatedAt;

  const operationStatus = deriveOperationStatus(source, destination);
  const indexerStatus = deriveIndexerStatus(lastUpdatedAt);

  return {
    id: `${group.bridgeFamily}${group.tokenSymbol ? `-${group.tokenSymbol.toLowerCase()}` : ""}-${group.sourceChain}-to-${group.destinationChain}`,
    bridgeFamily: group.bridgeFamily,
    tokenSymbol: group.tokenSymbol,
    sourceChain: group.sourceChain,
    destinationChain: group.destinationChain,
    source,
    destination,
    operationStatus,
    indexerStatus,
    lastUpdatedAt,
  };
}

export function mapOperationsToDirectionalStatuses(
  operations: BackendBridgeOperation[]
): DirectionalBridgeStatus[] {
  const groups = groupOperationsByDirection(operations);
  return groups
    .map(mapGroupToStatus)
    .filter((status): status is DirectionalBridgeStatus => Boolean(status));
}
