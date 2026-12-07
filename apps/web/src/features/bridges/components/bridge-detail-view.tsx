import Link from "next/link";

import { Badge, Card, CardContent } from "@atlas/ui";

import { compareDirectionalSides } from "../lib/bridge-comparison";
import { buildBridgeContext } from "../lib/bridge-slugs";
import { getTokenPairId } from "../lib/bridge-token-matching";
import {
  formatBlockNumber,
  formatNonce,
  getChainLabel,
  getDirectionLabel,
  relativeTime,
  shortenHash,
} from "../lib/formatters";
import { formatStateRoot } from "../lib/state-root";

import { BridgeConfiguration } from "./bridge-configuration";
import { BridgeHistorySection } from "./bridge-history-section";
import { BridgeTokenPairIdentity } from "./bridge-token-pair-identity";
import { CopyButton } from "./copy-button";
import { SyncStatusBadge } from "./sync-status-badge";

import type { NonceComparison, RootComparison } from "../lib/bridge-comparison";
import type { BackendIndexerState, BackendIndexerStateResponse } from "../types/backend-api";
import type { ChainId, DirectionalBridgeStatus } from "../types/bridge";
import type { BridgeHistoryPageData } from "../types/bridge-history";

interface BridgeDetailViewProps {
  history: BridgeHistoryPageData;
  /** Sync state for both directions of this bridge; only the page's direction is shown. */
  statuses: DirectionalBridgeStatus[];
  /** Per-chain indexer state for liveness display. */
  indexerState?: BackendIndexerStateResponse;
  stateLoading?: boolean;
  stateError?: boolean;
  historyLoading?: boolean;
  historyError?: boolean;
}

/**
 * Detail view for one direction of a bridge.
 * Composes: header → observed state for that direction → contract state → configuration →
 * history table.
 */
export function BridgeDetailView({
  history,
  statuses,
  indexerState,
  stateLoading,
  stateError,
  historyLoading,
  historyError,
}: BridgeDetailViewProps) {
  const [first] = history.directions;
  const sourceLabel = getChainLabel(first.sourceChain);
  const destLabel = getChainLabel(first.destinationChain);
  const context = buildBridgeContext(
    history.bridgeFamily,
    sourceLabel,
    destLabel,
    history.tokenSymbol
  );

  const FAMILY_COLORS: Record<string, string> = {
    native: "bg-blue-500/10 text-blue-400",
    message: "bg-amber-500/10 text-amber-400",
  };
  const familyColor = FAMILY_COLORS[history.bridgeFamily] ?? "bg-teal-500/10 text-teal-400";
  const observedPairs = [
    ...statuses.map((status) => status.tokenPairId),
    ...(!historyLoading && !historyError
      ? history.directions.flatMap((dir) =>
          dir.rows.map(({ operation }) =>
            getTokenPairId(
              operation.source_chain,
              operation.token_contract,
              operation.dest_token_contract
            )
          )
        )
      : []),
  ];
  const uniquePair =
    observedPairs.length > 0 && observedPairs.every((pair) => pair && pair === observedPairs[0])
      ? observedPairs[0]
      : undefined;
  let verifiedTokenPair = uniquePair;
  if (history.tokenPairId) {
    verifiedTokenPair =
      observedPairs.includes(history.tokenPairId) &&
      observedPairs.every((pair) => !pair || pair === history.tokenPairId)
        ? history.tokenPairId
        : undefined;
  }
  const directionStatuses = statuses.filter(
    (status) =>
      status.sourceChain === first.sourceChain && status.destinationChain === first.destinationChain
  );
  let stateContent = (
    <p className="text-muted-foreground text-sm">
      {statuses.length > 0
        ? "The backend reports no state for this direction of the bridge."
        : "Directional bridge state unavailable from the backend."}
    </p>
  );
  if (stateLoading) {
    stateContent = <p role="status">Loading bridge state…</p>;
  } else if (stateError) {
    stateContent = <p role="alert">Could not load directional bridge state.</p>;
  } else if (directionStatuses.length > 0) {
    // One card per token pair in this direction; a single card gets the full width.
    const single = directionStatuses.length === 1;
    stateContent = (
      <div className={single ? undefined : "grid gap-4 xl:grid-cols-2"}>
        {directionStatuses.map((s) => (
          <DirectionSyncCard key={s.id} status={s} indexerState={indexerState} wide={single} />
        ))}
      </div>
    );
  }

  let historyContent = (
    <div className="space-y-10">
      {history.directions.map((direction) => (
        <BridgeHistorySection
          key={`${direction.sourceChain}-${direction.destinationChain}`}
          direction={direction}
        />
      ))}
    </div>
  );
  if (historyLoading) historyContent = <p role="status">Loading operation history…</p>;
  else if (historyError) historyContent = <p role="alert">Could not load operation history.</p>;

  return (
    <>
      {/* A. Page header */}
      <header className="mb-8">
        <nav className="mb-4">
          <Link
            href="/"
            className="text-muted-foreground hover:text-foreground text-sm underline-offset-4 transition-colors hover:underline"
          >
            ← Back to Dashboard
          </Link>
        </nav>

        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-foreground text-2xl font-bold tracking-tight sm:text-3xl">
            {history.label}
          </h1>
          <Badge variant="outline" className={familyColor}>
            {history.bridgeFamily}
          </Badge>
        </div>

        <p className="text-muted-foreground mt-1.5 font-mono text-sm">{context}</p>
      </header>

      {history.bridgeFamily === "token" && (
        <BridgeTokenPairIdentity tokenPairId={verifiedTokenPair} />
      )}

      <section aria-labelledby="bridge-state-heading" className="mb-8 space-y-4">
        <h2 id="bridge-state-heading" className="text-lg font-semibold">
          Observed bridge state
        </h2>
        <p className="text-muted-foreground text-sm">
          Indexed from bridge events, separately from the contract reads below. Block times are the
          on-chain times of the latest indexed events. Old activity alone does not mean indexing is
          stale.
        </p>
        {stateContent}
      </section>

      <BridgeConfiguration
        family={history.bridgeFamily}
        sourceChain={first.sourceChain}
        destinationChain={first.destinationChain}
        tokenPairId={verifiedTokenPair}
      />

      {historyContent}
    </>
  );
}

// ─── Compact sync summary card per direction ──────────────
function DirectionSyncCard({
  status,
  indexerState,
  wide,
}: {
  status: DirectionalBridgeStatus;
  indexerState?: BackendIndexerStateResponse;
  /** The only card on the page: show longer roots where the layout has room. */
  wide?: boolean;
}) {
  const directionLabel = getDirectionLabel(status.sourceChain, status.destinationChain);
  const srcLabel = getChainLabel(status.sourceChain);
  const dstLabel = getChainLabel(status.destinationChain);
  const sourceRoot = formatStateRoot(status.source.root);
  const destinationRoot = formatStateRoot(status.destination.root);
  const comparison = compareDirectionalSides(
    status.source,
    status.destination,
    status.operationStatus === "synced"
  );

  return (
    <Card className="gap-0">
      <CardContent className="space-y-4">
        {/* Direction heading + status */}
        <div className="flex items-center justify-between gap-2">
          <span className="text-foreground text-sm font-semibold">{directionLabel}</span>
          {/* The backend's verdict; indexer liveness has its own display below. */}
          <SyncStatusBadge status={status.operationStatus} />
        </div>

        <p className="text-muted-foreground text-xs leading-relaxed">
          Compares backend observations on {srcLabel} (source) and {dstLabel} (destination). Nonces
          and roots are reported for this selected direction.
        </p>

        {/* Comparison table */}
        <div className="border-border overflow-hidden rounded-md border text-sm">
          {/* Column headers */}
          <div className="bg-muted/40 border-border grid grid-cols-[1fr_auto_1fr] border-b px-4 py-2.5 text-sm font-semibold">
            <span className="text-foreground">{srcLabel}</span>
            <span className="text-muted-foreground w-36 text-center">vs</span>
            <span className="text-foreground text-right">{dstLabel}</span>
          </div>

          {/* Operations (nonce) row */}
          <div className="border-border/50 grid grid-cols-[1fr_auto_1fr] items-center border-b px-4 py-4">
            <div>
              <div className="font-mono text-lg font-semibold tabular-nums">
                {formatNonce(status.source.nonce)}
              </div>
              <div className="text-muted-foreground text-[11px]">source</div>
            </div>
            <div className="flex w-36 flex-col items-center gap-1">
              <span className="text-muted-foreground text-[11px] font-medium tracking-wide uppercase">
                Nonce
              </span>
              <NonceBadge comparison={comparison.nonce} />
            </div>
            <div className="text-right">
              <div className="font-mono text-lg font-semibold tabular-nums">
                {formatNonce(status.destination.nonce)}
              </div>
              <div className="text-muted-foreground text-[11px]">destination</div>
            </div>
          </div>

          {/* State root row */}
          <div className="grid grid-cols-[1fr_auto_1fr] items-center px-4 py-4">
            <div className="text-foreground/80 font-mono text-sm tabular-nums" title={sourceRoot}>
              <RootText root={sourceRoot} wide={wide} />
              {sourceRoot && <CopyButton text={sourceRoot} label="Copy source state root" />}
            </div>
            <div className="flex w-36 flex-col items-center gap-1">
              <span className="text-muted-foreground text-[11px] font-medium tracking-wide uppercase">
                State Root
              </span>
              <RootBadge comparison={comparison.root} />
            </div>
            <div
              className="text-foreground/80 text-right font-mono text-sm tabular-nums"
              title={destinationRoot}
            >
              <RootText root={destinationRoot} wide={wide} />
              {destinationRoot && (
                <CopyButton text={destinationRoot} label="Copy destination state root" />
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
          <LatestEvent end="source" chainLabel={srcLabel} side={status.source} />
          <LatestEvent end="destination" chainLabel={dstLabel} side={status.destination} />
        </div>

        {/* Chain indexer liveness */}
        {indexerState && (
          <ChainIndexerLiveness
            sourceChain={status.sourceChain}
            destinationChain={status.destinationChain}
            indexerState={indexerState}
          />
        )}
      </CardContent>
    </Card>
  );
}

/**
 * The latest indexed event on one side, as reported: block zero stays #0, absent values
 * Unavailable. A side still in its registration state has no request or relay to show: it says
 * so, with the registration's block and time when indexed (backend #72), never "Unavailable".
 */
function LatestEvent({
  end,
  chainLabel,
  side,
}: {
  end: "source" | "destination";
  chainLabel: string;
  side: DirectionalBridgeStatus["source"];
}) {
  const source = end === "source";
  const blockTime = (
    <div title={side.updatedAt}>
      {side.initial ? "Registration time" : "Block time"}{" "}
      {side.updatedAt ? relativeTime(side.updatedAt) : "Unavailable"}
    </div>
  );
  let body = (
    <>
      <div>
        Block {side.blockNumber === undefined ? "Unavailable" : formatBlockNumber(side.blockNumber)}
      </div>
      {blockTime}
      {side.synthetic && (
        <p>
          {source
            ? "Synthetic source observation (no source request observed)"
            : "Synthetic destination observation (no arrival observed)"}
        </p>
      )}
    </>
  );
  if (side.initial) {
    body = (
      <>
        <p>{source ? "Registered, no request yet" : "Registered, no relay yet"}</p>
        {side.initialEvidence === "registration_event" && (
          <>
            <div>
              Registered at block{" "}
              {side.blockNumber === undefined ? "Unavailable" : formatBlockNumber(side.blockNumber)}
            </div>
            {blockTime}
          </>
        )}
        {side.initialEvidence === "contract_state" && (
          <p>Registration confirmed by contract state (block not indexed)</p>
        )}
      </>
    );
  }
  const heading = side.initial
    ? `${source ? "Source" : "Destination"} · ${chainLabel}`
    : `${source ? "Latest source request" : "Latest destination relay"} · ${chainLabel}`;
  return (
    <div className={`text-muted-foreground min-w-0 space-y-0.5 ${source ? "" : "text-right"}`}>
      <h3 className="text-foreground/80 text-[11px] font-semibold">{heading}</h3>
      {body}
    </div>
  );
}

/** Short root on phones; with room, a longer one. Title and copy always carry the full root. */
function RootText({ root, wide }: { root?: string; wide?: boolean }) {
  const short = shortenHash(root, 8, 4);
  if (!wide) return short;
  return (
    <>
      <span className="lg:hidden">{short}</span>
      <span className="hidden lg:inline">{shortenHash(root, 18, 16)}</span>
    </>
  );
}

const PILL = "inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold";
const NEUTRAL = "bg-muted text-muted-foreground";
const GOOD = "bg-emerald-500/10 text-emerald-500";
const WARN = "bg-amber-500/10 text-amber-500";
const BAD = "bg-red-500/10 text-red-400";

/** Zero is green only with the backend's synced verdict; the sign keeps its direction. */
function NonceBadge({ comparison }: { comparison: NonceComparison }) {
  switch (comparison.kind) {
    case "unavailable":
      return <span>Unavailable</span>;
    case "equal":
      return (
        <span className={`${PILL} ${comparison.synced ? GOOD : NEUTRAL}`}>0 nonce difference</span>
      );
    case "destination_behind":
      return <span className={`${PILL} ${WARN}`}>Destination behind by {comparison.by}</span>;
    case "destination_ahead":
      return <span className={`${PILL} ${BAD}`}>Destination ahead by {comparison.by}</span>;
  }
}

/** Roots are compared only at equal nonces; different checkpoints are not a mismatch. */
function RootBadge({ comparison }: { comparison: RootComparison }) {
  switch (comparison) {
    case "unavailable":
      return <span>Unavailable</span>;
    case "different_checkpoints":
      return <span className={`${PILL} ${NEUTRAL}`}>Different checkpoints</span>;
    case "match":
      return <span className={`${PILL} ${GOOD}`}>✓ Roots match</span>;
    case "mismatch":
      return <span className={`${PILL} ${BAD}`}>✕ Roots differ</span>;
  }
}

// ─── Chain indexer liveness strip ─────────────────────────
function ChainIndexerLivenessRow({
  state,
  label,
  alignRight,
}: {
  state: BackendIndexerState | null;
  label: string;
  alignRight?: boolean;
}) {
  if (!state) return null;
  const isSyncing = state.is_syncing;
  return (
    <div
      className={
        alignRight
          ? "text-muted-foreground space-y-0.5 text-right text-xs"
          : "text-muted-foreground space-y-0.5 text-xs"
      }
    >
      <div className="text-[11px] font-medium tracking-wide uppercase">{label}</div>
      <div>
        Indexed block:{" "}
        <span className="text-foreground/70 font-mono">
          {formatBlockNumber(state.last_block_height)}
        </span>
      </div>
      <div
        title={state.updated_at}
        className={
          alignRight
            ? "flex flex-wrap items-center justify-end gap-1.5"
            : "flex flex-wrap items-center gap-1.5"
        }
      >
        <span>{relativeTime(state.updated_at)}</span>
        {isSyncing && (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-amber-500">
            ↻ syncing
          </span>
        )}
      </div>
    </div>
  );
}

function ChainIndexerLiveness({
  sourceChain,
  destinationChain,
  indexerState,
}: {
  sourceChain: ChainId;
  destinationChain: ChainId;
  indexerState: BackendIndexerStateResponse;
}) {
  const srcState = sourceChain === "neo_n3" ? indexerState.neo_n3 : indexerState.neo_x;
  const dstState = destinationChain === "neo_n3" ? indexerState.neo_n3 : indexerState.neo_x;
  const srcLabel = getChainLabel(sourceChain);
  const dstLabel = getChainLabel(destinationChain);

  return (
    <div className="bg-muted/40 border-border rounded-md border border-dashed px-3 py-2.5">
      <h3 className="text-muted-foreground mb-2 text-[11px] font-semibold tracking-wide uppercase">
        Indexer liveness
      </h3>
      <div className="grid grid-cols-2 gap-2">
        <ChainIndexerLivenessRow state={srcState} label={srcLabel} />
        <ChainIndexerLivenessRow state={dstState} label={dstLabel} alignRight />
      </div>
    </div>
  );
}
