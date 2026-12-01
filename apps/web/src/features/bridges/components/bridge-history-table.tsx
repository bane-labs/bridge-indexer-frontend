"use client";

import { useRef, useState } from "react";

import { Badge, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@atlas/ui";

import { formatSettledTime, formatSettledTooltip } from "../lib/bridge-history-formatters";
import { formatNonce } from "../lib/formatters";
import {
  describeMessageType,
  describeOutcome,
  describeRelay,
  hasLifecycle,
} from "../lib/operation-lifecycle";

import { BridgeOperationDetail } from "./bridge-operation-detail";
import { HashCell } from "./hash-cell";
import { LifecycleBadge } from "./lifecycle-badge";
import { OperationAmount } from "./operation-amount";
import { TxLinkCell } from "./tx-link-cell";

import type { ChainId } from "../types/bridge";
import type { BridgeOperationHistoryRow } from "../types/bridge-history";

interface BridgeHistoryTableProps {
  rows: BridgeOperationHistoryRow[];
  sourceChain: ChainId;
  destinationChain: ChainId;
}

const STATUS_CONFIG: Record<
  BridgeOperationHistoryRow["status"],
  { label: string; variant: "success" | "destructive" | "warning" | "secondary" | "info" }
> = {
  completed: { label: "Completed (reported)", variant: "secondary" },
  stuck: { label: "Stuck (reported)", variant: "warning" },
  pending: { label: "Pending (reported)", variant: "info" },
};

function ClaimCell({
  claimTxHash,
  destinationChain,
}: {
  claimTxHash?: string;
  destinationChain: ChainId;
}) {
  if (claimTxHash) {
    return <TxLinkCell txHash={claimTxHash} chainId={destinationChain} />;
  }
  return <span className="text-muted-foreground text-sm">Unavailable</span>;
}

const UNKNOWN = <span className="text-muted-foreground text-sm italic">Unknown</span>;

function SettledCell({ op }: { op: BridgeOperationHistoryRow["operation"] }) {
  if (op.settlementStatus === undefined) return UNKNOWN;
  if (!op.settledAt) return <span className="text-muted-foreground select-none">—</span>;
  return (
    <time dateTime={op.settledAt} title={formatSettledTooltip(op.settledAt)} className="text-sm">
      {formatSettledTime(op.settledAt)}
    </time>
  );
}

/**
 * History table for a single bridge direction.
 * With the backend lifecycle projection, relay settlement and the destination
 * outcome are separate columns and absent fields read Unknown. Older backends
 * keep the legacy status and completion time as reported, uninterpreted.
 */
export function BridgeHistoryTable({
  rows,
  sourceChain,
  destinationChain,
}: BridgeHistoryTableProps) {
  const [selected, setSelected] = useState<BridgeOperationHistoryRow | null>(null);
  const returnFocus = useRef<HTMLButtonElement | null>(null);

  if (rows.length === 0) {
    return null; // Handled by parent empty state
  }

  // One backend serves the whole page; never mix projected and legacy columns.
  const lifecycle = rows.every((row) => hasLifecycle(row.operation));
  const isMessage = rows[0]!.operation.bridge_type === "message";
  const open = (row: BridgeOperationHistoryRow) => (event: React.MouseEvent<HTMLElement>) => {
    if (!(event.target as HTMLElement).closest("a, button")) {
      returnFocus.current = event.currentTarget.querySelector("button");
      setSelected(row);
    }
  };
  const nonceButton = (row: BridgeOperationHistoryRow) => (
    <button
      type="button"
      className="text-primary cursor-pointer underline-offset-4 hover:underline"
      onClick={(event) => {
        returnFocus.current = event.currentTarget;
        setSelected(row);
      }}
      aria-label={`View operation ${formatNonce(row.nonce)} details`}
    >
      {formatNonce(row.nonce)}
    </button>
  );

  return (
    <>
      <div className="bg-card overflow-x-auto rounded-lg border shadow-sm">
        {/* Tighter than the shared px-4 so typical rows fit; wide tables still scroll. */}
        <Table className="[&_td]:px-3 [&_th]:px-3">
          {lifecycle ? (
            <>
              <TableHeader className="bg-muted sticky top-0 z-10">
                <TableRow>
                  <TableHead className="w-20">Nonce</TableHead>
                  <TableHead>Relay</TableHead>
                  <TableHead>{isMessage ? "Execution" : "Outcome"}</TableHead>
                  {isMessage ? (
                    <TableHead>Type</TableHead>
                  ) : (
                    <TableHead className="text-right">Amount</TableHead>
                  )}
                  <TableHead>Root</TableHead>
                  <TableHead>Source Tx</TableHead>
                  <TableHead>Relayed Tx</TableHead>
                  <TableHead>{isMessage ? "Execution Tx" : "Outcome Tx"}</TableHead>
                  <TableHead>Settled</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => {
                  const op = row.operation;
                  return (
                    <TableRow
                      key={row.id}
                      className="hover:bg-muted/30 cursor-pointer transition-colors"
                      onClick={open(row)}
                    >
                      <TableCell className="font-mono tabular-nums">{nonceButton(row)}</TableCell>
                      <TableCell>
                        <LifecycleBadge value={describeRelay(op)} />
                      </TableCell>
                      <TableCell>
                        <LifecycleBadge value={describeOutcome(op)} />
                      </TableCell>
                      {isMessage ? (
                        <TableCell className="text-sm">
                          {op.message?.type ? describeMessageType(op) : UNKNOWN}
                        </TableCell>
                      ) : (
                        <TableCell className="text-right text-sm whitespace-nowrap">
                          {row.amount ? <OperationAmount operation={op} /> : "—"}
                        </TableCell>
                      )}
                      <TableCell>
                        <HashCell hash={row.root} />
                      </TableCell>
                      <TableCell>
                        <TxLinkCell txHash={row.sourceTxHash} chainId={sourceChain} />
                      </TableCell>
                      <TableCell>
                        {op.settlementStatus === undefined ? (
                          UNKNOWN
                        ) : (
                          <TxLinkCell
                            txHash={op.settlement_tx_hash ?? undefined}
                            chainId={destinationChain}
                          />
                        )}
                      </TableCell>
                      <TableCell>
                        {op.executionStatus === undefined ? (
                          UNKNOWN
                        ) : (
                          <TxLinkCell
                            txHash={op.execution_tx_hash ?? undefined}
                            chainId={destinationChain}
                          />
                        )}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <SettledCell op={op} />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </>
          ) : (
            <>
              <TableHeader className="bg-muted sticky top-0 z-10">
                <TableRow>
                  <TableHead className="w-20">Nonce</TableHead>
                  <TableHead>Backend Status</TableHead>
                  <TableHead>Claim Tx</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead>Root</TableHead>
                  <TableHead>Source Tx</TableHead>
                  <TableHead>Dest Tx</TableHead>
                  <TableHead>Completion (legacy)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => {
                  const statusConfig = STATUS_CONFIG[row.status];

                  return (
                    <TableRow
                      key={row.id}
                      className="hover:bg-muted/30 cursor-pointer transition-colors"
                      onClick={open(row)}
                    >
                      <TableCell className="font-mono tabular-nums">{nonceButton(row)}</TableCell>
                      <TableCell>
                        <Badge variant={statusConfig.variant} size="sm">
                          {statusConfig.label}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <ClaimCell
                          claimTxHash={row.claimTxHash}
                          destinationChain={destinationChain}
                        />
                      </TableCell>
                      <TableCell className="text-right text-sm whitespace-nowrap">
                        {row.amount ? <OperationAmount operation={row.operation} /> : "—"}
                      </TableCell>
                      <TableCell>
                        <HashCell hash={row.root} />
                      </TableCell>
                      <TableCell>
                        <TxLinkCell txHash={row.sourceTxHash} chainId={sourceChain} />
                      </TableCell>
                      <TableCell>
                        <TxLinkCell txHash={row.destinationTxHash} chainId={destinationChain} />
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {row.completionTimestamp ? (
                          <time
                            dateTime={row.completionTimestamp}
                            title={formatSettledTooltip(row.completionTimestamp)}
                            className="text-sm"
                          >
                            {formatSettledTime(row.completionTimestamp)}
                          </time>
                        ) : (
                          <span className="text-muted-foreground text-sm italic">Unavailable</span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </>
          )}
        </Table>
      </div>
      <BridgeOperationDetail
        row={selected}
        sourceChain={sourceChain}
        destinationChain={destinationChain}
        onClose={() => setSelected(null)}
        returnFocus={() => returnFocus.current?.focus()}
      />
    </>
  );
}
