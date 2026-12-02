"use client";

import { useQuery } from "@tanstack/react-query";

import { Badge, Card, CardContent } from "@atlas/ui";

import { ApiError } from "@/lib/api/errors";
import { useApiClient } from "@/lib/api/hooks";

import { fetchBridgeConfigViaClient } from "../lib/backend-bridge-operations";
import { formatConfigAmount, formatExecutionWindow, selectConfigPair } from "../lib/bridge-config";
import {
  formatNonce,
  formatTimestamp,
  getChainLabel,
  getDirectionLabel,
  relativeTime,
  shortenHash,
} from "../lib/formatters";
import { formatHex } from "../lib/hex";

import { ExplorerValue, Field } from "./bridge-operation-detail";
import { CopyButton } from "./copy-button";

import type {
  BackendBridgeConfig,
  BackendConfigAmount,
  BackendConfigRead,
  BackendContractChainState,
  BackendTokenRegistry,
} from "../types/backend-api";
import type { BridgeFamily, ChainId } from "../types/bridge";
import type { ReactNode } from "react";

interface BridgeConfigurationProps {
  family: BridgeFamily;
  sourceChain: ChainId;
  destinationChain: ChainId;
  /** The page's exact token pair ("n3hex:neoxhex"); token bridges show nothing without it. */
  tokenPairId?: string;
}

/** One chain's side of a bridge: its read, plus what each section shows once values exist. */
interface ChainPanel {
  chain: ChainId;
  read?: BackendConfigRead;
  /** Why this chain has no side at all (one-sided or partly known token pairs). */
  absent?: string;
  /** Shown whatever the read status: identities and registry discovery. */
  identity?: ReactNode;
  config: ReactNode;
  state: ReactNode;
}

interface ConfigView {
  /** Replaces both sections' panels (endpoint missing, failed, or no exact pair). */
  notice?: ReactNode;
  /** Announced once, from the first section. */
  noticeRole?: "status" | "alert";
  /** Pair-level warnings shown above the configuration panels. */
  banner?: ReactNode;
  panels?: ChainPanel[];
}

const ERRORS: Record<NonNullable<BackendConfigRead["error"]>, string> = {
  rpc_error: "RPC error",
  reverted: "call reverted",
  fault: "N3 FAULT",
  decode_error: "unexpected response layout",
  // Named with the panel's chain in ReadStatus.
  height_unavailable: "height unavailable",
  discovery_incomplete: "registry discovery incomplete",
};

const DISCOVERY_ERRORS: Record<NonNullable<BackendTokenRegistry["discovery_error"]>, string> = {
  rpc_error: "RPC error",
  reverted_unexpected: "unexpected revert",
  decode_error: "unexpected response layout",
  bound_reached: "more tokens than the indexer enumerates",
};

/**
 * Configuration and contract-read state of the page's bridge, from GET /bridges/config.
 * Its own query: a missing or failing endpoint changes only these two sections.
 */
export function BridgeConfiguration(props: BridgeConfigurationProps) {
  const api = useApiClient();
  const query = useQuery({
    queryKey: ["bridge-config"],
    queryFn: () => fetchBridgeConfigViaClient(api),
    retry: false,
    staleTime: 60000,
    refetchInterval: 60000,
  });

  let view: ConfigView;
  if (query.isPending) view = { notice: "Loading bridge configuration…", noticeRole: "status" };
  else if (query.data === null)
    view = { notice: "This indexer does not provide bridge configuration." };
  else if (query.data === undefined)
    view = {
      notice: `${
        query.error instanceof ApiError && query.error.status === 503
          ? "Bridge configuration is not available from the indexer right now."
          : "Could not load bridge configuration."
      } Operation history and bridge state are unaffected.`,
      noticeRole: "alert",
    };
  else view = buildView(query.data, props);

  const panels = view.panels && orderPanels(view.panels, props.sourceChain);
  const interval = formatInterval(query.data?.refresh_interval_seconds);
  // React Query keeps the last response when a later refresh fails.
  const refreshFailed = query.isError && Boolean(query.data);

  // Contract state first: it continues the observed state above. Both come from the same reads.
  return (
    <>
      <section aria-labelledby="contract-state-heading" className="mb-8 space-y-4">
        <h2 id="contract-state-heading" className="text-lg font-semibold">
          Contract state
        </h2>
        <p className="text-muted-foreground text-sm">
          Each chain&apos;s pause flags, and the nonces and roots for{" "}
          {getDirectionLabel(props.sourceChain, props.destinationChain)}, as the bridge contracts
          report them, read by the indexer{interval && ` every ${interval}`}. These are contract
          reads, not the indexed observations above. Neo X values are read at one block; Neo N3
          values at the stated height or later. The two chains are not read at the same moment, so a
          difference between them can be a relay in flight rather than a sync failure.
        </p>
        {refreshFailed && (
          <p role="status" className="text-sm">
            <Badge variant="warning" className="mr-2">
              Not refreshed
            </Badge>
            Could not reach the indexer for newer contract reads; this section and Configuration
            show its last response.
          </p>
        )}
        {view.notice ? (
          <div role={view.noticeRole} className="text-sm">
            {view.notice}
          </div>
        ) : (
          <Panels panels={panels} section="state" />
        )}
      </section>

      <section aria-labelledby="bridge-config-heading" className="mb-8 space-y-4">
        <h2 id="bridge-config-heading" className="text-lg font-semibold">
          Configuration
        </h2>
        <p className="text-muted-foreground text-sm">
          Contract settings of both chains, from the same reads as Contract state.
        </p>
        {view.notice ? (
          <div className="text-sm">{view.notice}</div>
        ) : (
          <>
            {view.banner}
            <Panels panels={panels} section="config" />
          </>
        )}
      </section>
    </>
  );
}

/** "5 minutes", "90 seconds"; undefined when not reported. */
function formatInterval(seconds: number | undefined) {
  if (!seconds || seconds < 0) return undefined;
  if (seconds % 60 !== 0) return `${seconds} second${seconds === 1 ? "" : "s"}`;
  const minutes = seconds / 60;
  return `${minutes} minute${minutes === 1 ? "" : "s"}`;
}

/** Source chain first, as in the directional summary. */
function orderPanels(panels: ChainPanel[], sourceChain: ChainId) {
  return [
    ...panels.filter((panel) => panel.chain === sourceChain),
    ...panels.filter((panel) => panel.chain !== sourceChain),
  ];
}

// Field shows its fallback only for absent children; these values render their own.
const UNAVAILABLE = <span className="text-muted-foreground">Unavailable</span>;

function Panels({ panels = [], section }: { panels?: ChainPanel[]; section: "config" | "state" }) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {panels.map((panel) => {
        const label = getChainLabel(panel.chain);
        const hasValues = panel.read?.status === "fresh" || panel.read?.status === "stale";
        return (
          <Card key={panel.chain} className="min-w-0 gap-0">
            <CardContent className="space-y-3">
              <h3 className="font-semibold">{label}</h3>
              {panel.absent ? (
                <p className="text-muted-foreground text-sm">{panel.absent}</p>
              ) : (
                <ReadStatus chain={panel.chain} read={panel.read} />
              )}
              <dl className="grid gap-3">
                {section === "config" && panel.identity}
                {!panel.absent && hasValues && panel[section]}
              </dl>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

function position(read: BackendConfigRead) {
  const asOf = read.as_of;
  if (asOf?.height === undefined) return "";
  const height = `#${asOf.height.toLocaleString("en-US")}`;
  return asOf.height_kind === "at_least" ? ` at height ${height} or later` : ` at block ${height}`;
}

/** Fresh reads stay quiet; stale, unavailable and pending reads say so. */
function ReadStatus({ chain, read }: { chain: ChainId; read?: BackendConfigRead }) {
  let error = read?.error ? ` (${ERRORS[read.error] ?? read.error})` : "";
  if (read?.error === "height_unavailable") error = ` (${getChainLabel(chain)} height unavailable)`;
  if (read?.status === "fresh") {
    return (
      <p className="text-muted-foreground text-xs" title={read.last_success_at ?? undefined}>
        Read {relativeTime(read.last_success_at ?? undefined)}
        {position(read)}
      </p>
    );
  }
  if (read?.status === "stale") {
    return (
      <p className="text-xs">
        <Badge variant="warning" className="mr-2">
          Stale
        </Badge>
        The latest read failed{error}. Showing values read{" "}
        <time dateTime={read.last_success_at ?? undefined}>
          {formatTimestamp(read.last_success_at ?? undefined)}
        </time>
        {position(read)}; they may have changed since.
      </p>
    );
  }
  if (read?.status === "unavailable") {
    return (
      <p className="text-xs">
        <Badge variant="secondary" className="mr-2">
          Unavailable
        </Badge>
        Never read successfully{error}.
      </p>
    );
  }
  return (
    <p className="text-xs">
      <Badge variant="secondary" className="mr-2">
        Pending
      </Badge>
      Waiting for the indexer&apos;s first contract read.
    </p>
  );
}

function Amount({ amount, fee }: { amount?: BackendConfigAmount | null; fee?: boolean }) {
  const value = formatConfigAmount(amount);
  if (value.kind === "missing") return UNAVAILABLE;
  const asset = amount!.asset;
  let feeAsset: string | undefined;
  if (fee) {
    feeAsset =
      asset?.kind === "native_coin"
        ? `${getChainLabel(asset.chain ?? "neo_x")} native coin`
        : `${asset?.chain ? getChainLabel(asset.chain) : ""} token ${formatHex(asset?.contract ?? undefined) ?? "unknown"}`.trim();
  }
  return (
    <span className="block">
      {value.kind === "decimal" ? (
        <span title={`${value.raw} base units`}>
          <span className="font-mono break-all tabular-nums">{value.text}</span>{" "}
          <span className="break-all">{value.asset}</span>
        </span>
      ) : (
        <>
          <span className="font-mono break-all tabular-nums">{value.raw}</span> raw units of{" "}
          <span className="break-all">{value.asset}</span>
          <span className="text-muted-foreground block text-xs">
            Decimals unknown, so the stored integer is shown as is.
          </span>
        </>
      )}
      {feeAsset && (
        <span className="text-muted-foreground block text-xs break-all">Paid in {feeAsset}</span>
      )}
    </span>
  );
}

function Count({ value, unit }: { value?: number; unit?: string }) {
  if (value === undefined) return UNAVAILABLE;
  return (
    <span className="font-mono tabular-nums">
      {value.toLocaleString("en-US")}
      {unit && <span className="font-sans"> {unit}</span>}
    </span>
  );
}

function Exponent({ chain, value }: { chain: ChainId; value?: number }) {
  if (value === undefined) return UNAVAILABLE;
  return (
    <span className="block">
      <span className="font-mono" aria-hidden="true">
        10<sup>{value}</sup>
      </span>
      <span className="sr-only">10 to the power of {value}</span> (exponent {value}, not a
      multiplier)
      <span className="text-muted-foreground block text-xs">
        An amount on {getChainLabel(chain)} is the shared bridged amount × 10^{value}.
        {chain === "neo_x" && ` Withdrawals must be a multiple of 10^${value} base units.`}
      </span>
    </span>
  );
}

function ExecutionWindow({ window }: { window?: Parameters<typeof formatExecutionWindow>[0] }) {
  const { duration, exact } = formatExecutionWindow(window);
  if (!exact) return UNAVAILABLE;
  return (
    <span className="block">
      {duration ?? exact}
      {duration && <span className="text-muted-foreground"> ({exact})</span>}
      <span className="text-muted-foreground block text-xs">
        The current setting, which applies to messages stored after it was set. An existing message
        keeps its recorded execution deadline.
      </span>
    </span>
  );
}

function StateValue({ chain, state }: { chain: ChainId; state?: BackendContractChainState }) {
  if (state?.nonce === undefined && !state?.root) return UNAVAILABLE;
  const root = formatHex(state.root);
  return (
    <span className="block space-y-0.5">
      <span className="block">
        Nonce <span className="font-mono tabular-nums">{formatNonce(state.nonce)}</span>
      </span>
      {root && (
        <span className="text-muted-foreground flex items-start gap-1 text-xs" title={root}>
          Root <code className="font-mono">{shortenHash(root, 10, 8)}</code>
          <CopyButton text={root} label={`Copy ${getChainLabel(chain)} contract root`} />
        </span>
      )}
    </span>
  );
}

type PauseFlag = [name: string, paused: boolean | undefined, blocks?: string];

/**
 * The contract's own pause getters; the health summary remains the pause assessment.
 * A value the response does not carry (an older backend) is unavailable, never "not paused".
 */
function PauseFlags({ flags }: { flags: PauseFlag[] }) {
  return (
    <Field label="Pause flags">
      <ul className="space-y-1.5">
        {flags.map(([name, paused, blocks]) => {
          let variant: "warning" | "success" | "secondary" = "secondary";
          let value = "Unavailable";
          if (paused !== undefined) {
            variant = paused ? "warning" : "success";
            value = paused ? "Paused" : "Not paused";
          }
          return (
            <li key={name}>
              <span className="flex flex-wrap items-center gap-2">
                <span>{name}</span>
                <Badge variant={variant}>{value}</Badge>
              </span>
              {blocks && <span className="text-muted-foreground block text-xs">{blocks}</span>}
            </li>
          );
        })}
      </ul>
    </Field>
  );
}

/** Message bridge flags, with what each blocks on that chain (MessageBridge 1.0.0). */
function messagePauseFlags(
  chain: ChainId,
  state: { paused?: boolean; sending_paused?: boolean; executing_paused?: boolean } | undefined
): PauseFlag[] {
  const label = getChainLabel(chain);
  return [
    [
      "Bridge-wide pause",
      state?.paused,
      chain === "neo_n3"
        ? "Blocks sending from Neo N3, storing messages arriving on it, and executing them."
        : "Blocks sending from Neo X and storing messages arriving on it. Execution has its own pause.",
    ],
    ["Sending pause", state?.sending_paused, `Blocks sending messages from ${label}.`],
    [
      "Executing pause",
      state?.executing_paused,
      `Blocks executing messages that have arrived on ${label}. It does not stop relaying or storing them.`,
    ],
  ];
}

/** Outgoing on the source chain, incoming on the destination: the page's direction only. */
function DirectionState({
  chain,
  sourceChain,
  destinationChain,
  state,
}: {
  chain: ChainId;
  sourceChain: ChainId;
  destinationChain: ChainId;
  state?: BackendContractChainState;
}) {
  const role = chain === sourceChain ? "Outgoing" : "Incoming";
  return (
    <Field label={`${role} · ${getDirectionLabel(sourceChain, destinationChain)}`}>
      <StateValue chain={chain} state={state} />
    </Field>
  );
}

function Registry({ registry }: { registry?: BackendTokenRegistry }) {
  const count = registry?.tokens?.length ?? 0;
  let text: ReactNode = "Not discovered yet.";
  if (registry?.discovery === "complete") {
    text = `Discovery complete: ${count} registered token${count === 1 ? "" : "s"}.`;
  } else if (registry?.discovery === "incomplete") {
    const reason = registry.discovery_error
      ? ` (${DISCOVERY_ERRORS[registry.discovery_error] ?? registry.discovery_error})`
      : "";
    text = (
      <>
        <Badge variant="warning" className="mr-2">
          Incomplete
        </Badge>
        Discovery did not reach the end of the registry{reason}. The last complete list has {count}{" "}
        token{count === 1 ? "" : "s"}; the registry may hold more.
      </>
    );
  }
  const status = registry?.read?.status;
  return (
    <Field label="Token registry">
      <span className="block">
        {text}
        {registry?.discovery && status && status !== "fresh" && (
          <span className="text-muted-foreground block text-xs">Registry read: {status}.</span>
        )}
      </span>
    </Field>
  );
}

function buildView(config: BackendBridgeConfig, props: BridgeConfigurationProps): ConfigView {
  const { family, sourceChain, destinationChain } = props;
  const outgoing = sourceChain === "neo_n3";
  const dir = { sourceChain, destinationChain };

  if (family === "native") {
    const n3 = config.native?.neo_n3;
    const x = config.native?.neo_x;
    const n3State = outgoing
      ? n3?.contract_state?.deposit_state
      : n3?.contract_state?.withdrawal_state;
    const xState = outgoing
      ? x?.contract_state?.deposit_state
      : x?.contract_state?.withdrawal_state;
    return {
      panels: [
        {
          chain: "neo_n3",
          read: n3?.read,
          identity: (
            <Field label="Bridge contract">
              <ExplorerValue
                value={n3?.contract}
                label="Neo N3 bridge contract"
                chain="neo_n3"
                kind="contract"
              />
            </Field>
          ),
          config: (
            <>
              <Field label="Deposit fee">
                <Amount amount={n3?.config?.deposit_fee} fee />
              </Field>
              <Field label="Minimum deposit">
                <Amount amount={n3?.config?.min_deposit} />
              </Field>
              <Field label="Maximum deposit">
                <Amount amount={n3?.config?.max_deposit} />
              </Field>
              <Field label="Maximum total deposited">
                <Amount amount={n3?.config?.max_total_deposited} />
              </Field>
              <Field label="Withdrawals per batch (max)">
                <Count value={n3?.config?.max_withdrawals_per_batch} />
              </Field>
              <Field label="Bridged token">
                <ExplorerValue
                  value={n3?.config?.native_token}
                  label="Neo N3 bridged token"
                  chain="neo_n3"
                  kind="contract"
                />
              </Field>
              <Field label="Decimal scaling exponent">
                <Exponent chain="neo_n3" value={n3?.config?.decimal_scaling_exponent} />
              </Field>
            </>
          ),
          state: (
            <>
              <PauseFlags flags={[["Paused", n3?.contract_state?.paused]]} />
              <Field label="Total deposited">
                <Amount amount={n3?.contract_state?.total_deposited} />
              </Field>
              <DirectionState chain="neo_n3" {...dir} state={n3State} />
            </>
          ),
        },
        {
          chain: "neo_x",
          read: x?.read,
          identity: (
            <Field label="Bridge contract">
              <ExplorerValue
                value={x?.contract}
                label="Neo X bridge contract"
                chain="neo_x"
                kind="contract"
              />
            </Field>
          ),
          config: (
            <>
              <Field label="Withdrawal fee">
                <Amount amount={x?.config?.withdrawal_fee} fee />
              </Field>
              <Field label="Minimum withdrawal">
                <Amount amount={x?.config?.min_withdrawal} />
              </Field>
              <Field label="Maximum withdrawal">
                <Amount amount={x?.config?.max_withdrawal} />
              </Field>
              <Field label="Deposits per batch (max)">
                <Count value={x?.config?.max_deposits_per_batch} />
              </Field>
              <Field label="Decimal scaling exponent">
                <Exponent chain="neo_x" value={x?.config?.decimal_scaling_exponent} />
              </Field>
            </>
          ),
          state: (
            <>
              <PauseFlags flags={[["Paused", x?.contract_state?.paused]]} />
              <DirectionState chain="neo_x" {...dir} state={xState} />
            </>
          ),
        },
      ],
    };
  }

  if (family === "message") {
    const n3 = config.message?.neo_n3;
    const x = config.message?.neo_x;
    const key = outgoing ? "neo_to_evm_state" : "evm_to_neo_state";
    return {
      panels: (["neo_n3", "neo_x"] as const).map((chain) => {
        const side = chain === "neo_n3" ? n3 : x;
        const label = getChainLabel(chain);
        const xState = chain === "neo_x" ? x?.contract_state : undefined;
        return {
          chain,
          read: side?.read,
          identity: (
            <Field label="Bridge contract">
              <ExplorerValue
                value={side?.contract}
                label={`${label} bridge contract`}
                chain={chain}
                kind="contract"
              />
            </Field>
          ),
          config: (
            <>
              <Field label="Sending fee">
                <Amount amount={side?.config?.sending_fee} fee />
              </Field>
              <Field label="Maximum message size">
                <Count value={side?.config?.max_message_size_bytes} unit="bytes" />
              </Field>
              <Field label="Messages per batch (max)">
                <Count value={side?.config?.max_messages_per_batch} />
              </Field>
              <Field label="Execution manager">
                <ExplorerValue
                  value={side?.config?.execution_manager}
                  label={`${label} execution manager`}
                  chain={chain}
                  kind="contract"
                />
              </Field>
              <Field label="Execution window">
                <ExecutionWindow window={side?.config?.execution_window} />
              </Field>
            </>
          ),
          state: (
            <>
              {/* N3 flags are not in this contract yet, so they read as unavailable. */}
              <PauseFlags flags={messagePauseFlags(chain, xState ?? undefined)} />
              <DirectionState chain={chain} {...dir} state={side?.contract_state?.[key]} />
            </>
          ),
        };
      }),
    };
  }

  return buildTokenView(config, props);
}

function buildTokenView(config: BackendBridgeConfig, props: BridgeConfigurationProps): ConfigView {
  const { sourceChain, destinationChain, tokenPairId } = props;
  const registries = config.token?.registries;
  const notCurrent = (["neo_n3", "neo_x"] as const)
    .filter((chain) => {
      const registry = registries?.[chain];
      return registry?.discovery !== "complete" || registry.read?.status !== "fresh";
    })
    .map(getChainLabel);
  if (!tokenPairId) {
    return {
      notice: (
        <p className="text-muted-foreground text-sm">
          Token configuration is shown for one exact token pair, and this page does not identify a
          single pair.
        </p>
      ),
    };
  }
  const selected = selectConfigPair(config.token?.pairs, tokenPairId);
  if (!selected) {
    return {
      notice: (
        <p className="text-muted-foreground text-sm">
          The indexer&apos;s configuration lists no pair with exactly these tokens.
          {notCurrent.length > 0 &&
            ` Token discovery on ${notCurrent.join(" and ")} is incomplete or not current, so its list may be partial.`}
        </p>
      ),
    };
  }

  const { pair, partial } = selected;
  const outgoing = sourceChain === "neo_n3";
  const dir = { sourceChain, destinationChain };
  const n3 = pair.neo_n3;
  const x = pair.neo_x;
  const reason = pair.consistency_reason && (
    <span className="text-muted-foreground mt-1 block text-xs">
      Backend reason: <code>{pair.consistency_reason}</code>
    </span>
  );
  const banners: ReactNode[] = [];
  if (partial) {
    banners.push(
      <p key="partial">
        The indexer has not read this pair&apos;s{" "}
        {getChainLabel(pair.neo_n3_token ? "neo_n3" : "neo_x")} side yet, so the{" "}
        {getChainLabel(pair.neo_n3_token ? "neo_x" : "neo_n3")} token it names is unknown.
      </p>
    );
  }
  if (pair.consistency === "mismatch") {
    banners.push(
      <p key="mismatch">
        <Badge variant="destructive" className="mr-2">
          Mismatch
        </Badge>
        The two contracts name different counterparts; compare &ldquo;Counterpart named&rdquo; in
        each panel.{reason}
      </p>
    );
  } else if (pair.consistency === "one_sided") {
    banners.push(
      <p key="one_sided">
        <Badge variant="warning" className="mr-2">
          One-sided
        </Badge>
        Only one chain registers this pair: the other chain&apos;s registry, read completely, does
        not list its counterpart.{reason}
      </p>
    );
  } else if (pair.consistency !== "consistent") {
    banners.push(
      <p key="unknown">
        <Badge variant="secondary" className="mr-2">
          Consistency unknown
        </Badge>
        A side or registry is stale, unavailable or not completely discovered, so the pair cannot be
        confirmed. This is not evidence of a mismatch.{reason}
      </p>
    );
  }

  const absent = (chain: ChainId) =>
    `The indexer reports no ${getChainLabel(chain)} side for this pair: that chain does not register it, or it has not been read.`;
  const tokenField = (
    chain: ChainId,
    token: string | null | undefined,
    metadata?: { symbol?: string | null; decimals?: number | null }
  ) => (
    <Field label="Token">
      <span className="block">
        <ExplorerValue
          value={token ?? undefined}
          label={`${getChainLabel(chain)} token`}
          chain={chain}
          kind="contract"
        />
        {metadata && (
          <span className="text-muted-foreground block text-xs">
            {metadata.symbol ?? "Symbol unknown"} ·{" "}
            {metadata.decimals === null || metadata.decimals === undefined
              ? "decimals unknown"
              : `${metadata.decimals} decimals`}
          </span>
        )}
      </span>
    </Field>
  );
  const bridgeField = (chain: ChainId) => (
    <Field label="Bridge contract">
      <ExplorerValue
        value={registries?.[chain]?.contract}
        label={`${getChainLabel(chain)} bridge contract`}
        chain={chain}
        kind="contract"
      />
    </Field>
  );
  const counterpart = (chain: ChainId, token?: string) => (
    <Field label="Counterpart named">
      <ExplorerValue
        value={token}
        label={`counterpart named on ${getChainLabel(chain)}`}
        chain={chain === "neo_n3" ? "neo_x" : "neo_n3"}
        kind="contract"
      />
    </Field>
  );

  return {
    banner: banners.length > 0 && (
      <div className="border-border space-y-2 rounded-md border px-4 py-3 text-sm">{banners}</div>
    ),
    panels: [
      {
        chain: "neo_n3",
        read: n3?.read,
        absent: n3 ? undefined : absent("neo_n3"),
        identity: (
          <>
            {tokenField("neo_n3", pair.neo_n3_token, n3?.metadata)}
            {bridgeField("neo_n3")}
            <Registry registry={registries?.neo_n3} />
          </>
        ),
        config: (
          <>
            {counterpart("neo_n3", n3?.config?.counterpart_token)}
            <Field label="Deposit fee">
              <Amount amount={n3?.config?.deposit_fee} fee />
            </Field>
            <Field label="Minimum deposit">
              <Amount amount={n3?.config?.min_deposit} />
            </Field>
            <Field label="Maximum deposit">
              <Amount amount={n3?.config?.max_deposit} />
            </Field>
            <Field label="Withdrawals per batch (max)">
              <Count value={n3?.config?.max_withdrawals_per_batch} />
            </Field>
            <Field label="Decimal scaling exponent">
              <Exponent chain="neo_n3" value={n3?.config?.decimal_scaling_exponent} />
            </Field>
          </>
        ),
        state: (
          <>
            <PauseFlags flags={[["Paused", n3?.contract_state?.paused]]} />
            <DirectionState
              chain="neo_n3"
              {...dir}
              state={
                outgoing ? n3?.contract_state?.deposit_state : n3?.contract_state?.withdrawal_state
              }
            />
          </>
        ),
      },
      {
        chain: "neo_x",
        read: x?.read,
        absent: x ? undefined : absent("neo_x"),
        identity: (
          <>
            {tokenField("neo_x", pair.neo_x_token, x?.metadata)}
            {bridgeField("neo_x")}
            <Registry registry={registries?.neo_x} />
          </>
        ),
        config: (
          <>
            {counterpart("neo_x", x?.config?.counterpart_token)}
            <Field label="Withdrawal fee">
              <Amount amount={x?.config?.withdrawal_fee} fee />
            </Field>
            <Field label="Minimum withdrawal">
              <Amount amount={x?.config?.min_withdrawal} />
            </Field>
            <Field label="Maximum withdrawal">
              <Amount amount={x?.config?.max_withdrawal} />
            </Field>
            <Field label="Deposits per batch (max)">
              <Count value={x?.config?.max_deposits_per_batch} />
            </Field>
            <Field label="Decimal scaling exponent">
              <Exponent chain="neo_x" value={x?.config?.decimal_scaling_exponent} />
            </Field>
          </>
        ),
        state: (
          <>
            <PauseFlags flags={[["Paused", x?.contract_state?.paused]]} />
            <DirectionState
              chain="neo_x"
              {...dir}
              state={
                outgoing ? x?.contract_state?.deposit_state : x?.contract_state?.withdrawal_state
              }
            />
          </>
        ),
      },
    ],
  };
}
