"use client";

import { useCallback, useState } from "react";

import { notify } from "@/lib/notifications";

import { copyToClipboard } from "../lib/bridge-comparison";
import {
  formatBlockNumber,
  formatNonce,
  formatTimestamp,
  relativeTime,
  shortenHash,
} from "../lib/formatters";
import { formatStateRoot } from "../lib/state-root";

import type { BridgeSideState, ChainId } from "../types/bridge";

interface BridgeSideStatePanelProps {
  label: string;
  chainId: ChainId;
  side: "source" | "destination";
  state: BridgeSideState;
}

export function BridgeSideStatePanel({ label, side, state }: BridgeSideStatePanelProps) {
  const root = formatStateRoot(state.root);
  const [copied, setCopied] = useState(false);

  const handleCopy = useCallback(async () => {
    if (!root) return;
    const ok = await copyToClipboard(root);
    if (ok) {
      setCopied(true);
      notify.success("Copied to clipboard", { duration: 2000 });
      setTimeout(() => setCopied(false), 2000);
    }
  }, [root]);

  return (
    <div className="space-y-2">
      <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">{label}</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-sm">
        <dt className="text-muted-foreground">Nonce</dt>
        <dd className="font-mono tabular-nums">{formatNonce(state.nonce)}</dd>

        <dt className="text-muted-foreground">Root</dt>
        <dd className="flex items-center gap-1.5">
          <span className="font-mono tabular-nums" title={root}>
            {shortenHash(root)}
          </span>
          {root !== undefined && (
            <button
              type="button"
              onClick={handleCopy}
              className="text-muted-foreground hover:text-foreground inline-flex shrink-0 cursor-pointer rounded p-0.5 text-xs transition-colors"
              aria-label={`Copy root hash ${root}`}
            >
              {copied ? "✓" : "⎘"}
            </button>
          )}
        </dd>

        <dt className="text-muted-foreground">Block</dt>
        <dd className="font-mono tabular-nums">
          {state.blockNumber === undefined ? "Unavailable" : formatBlockNumber(state.blockNumber)}
        </dd>

        {state.synthetic && (
          <>
            <dt className="text-muted-foreground">Observation</dt>
            <dd>
              {side === "source"
                ? "No source request observed"
                : "No destination execution required"}
            </dd>
          </>
        )}
        <dt className="text-muted-foreground">Observed</dt>
        <dd title={formatTimestamp(state.updatedAt)}>
          {state.updatedAt ? relativeTime(state.updatedAt) : "Unavailable"}
        </dd>
      </dl>
    </div>
  );
}
