"use client";

import { useQuery } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@atlas/ui";

import { useApiClient } from "@/lib/api/hooks";

import {
  fetchMessageOperationViaClient,
  type MessageIdentity,
} from "../lib/backend-bridge-operations";
import {
  getExplorerAddressUrl,
  getExplorerContractUrl,
  getExplorerTxUrl,
} from "../lib/bridge-explorer-links";
import {
  formatExactTimestamp,
  formatNonce,
  formatTimestamp,
  getChainLabel,
  getDirectionLabel,
} from "../lib/formatters";
import { formatHex, isMissingIdentifier, sameHex } from "../lib/hex";
import {
  describeMessageType,
  describeOutcome,
  describeRelay,
  hasLifecycle,
  messageMetadataTime,
  outcomeTransactionLabel,
  targetCallSucceeded,
  verifiedMessageSender,
} from "../lib/operation-lifecycle";
import { formatStateRoot } from "../lib/state-root";

import { CopyButton } from "./copy-button";
import { LifecycleBadge } from "./lifecycle-badge";
import { OperationAmount } from "./operation-amount";

import type { BackendBridgeOperation, BackendLifecycleEvidence } from "../types/backend-api";
import type { ChainId } from "../types/bridge";
import type { BridgeOperationHistoryRow } from "../types/bridge-history";

interface BridgeOperationDetailProps {
  row: BridgeOperationHistoryRow | null;
  sourceChain: ChainId;
  destinationChain: ChainId;
  onClose: () => void;
  returnFocus: () => void;
}

export function Field({ label, children }: { label: string; children?: React.ReactNode }) {
  return (
    <div className="min-w-0 space-y-1">
      <dt className="text-muted-foreground text-xs font-medium uppercase">{label}</dt>
      <dd className="min-w-0 text-sm">
        {children ?? <span className="text-muted-foreground">Unavailable</span>}
      </dd>
    </div>
  );
}

function Copyable({ value, label }: { value?: string; label: string }) {
  // Nothing to copy for a missing value or a placeholder such as "unknown".
  if (value === undefined || isMissingIdentifier(value)) {
    return <span className="text-muted-foreground">Unavailable</span>;
  }
  return (
    <span className="inline-flex max-w-full items-start gap-1">
      <code className="font-mono text-xs break-all">{value}</code>
      <CopyButton text={value} label={`Copy ${label}`} />
    </span>
  );
}

function explorerUrl(
  chain: ChainId,
  value: string | undefined,
  kind: "transaction" | "address" | "contract"
): string | Promise<string | undefined> | undefined {
  if (!value) return undefined;
  if (kind === "transaction") return getExplorerTxUrl(chain, value);
  if (kind === "contract") return getExplorerContractUrl(chain, value);
  return getExplorerAddressUrl(chain, value);
}

/** Hashes, contracts and hex accounts show one 0x prefix; Base58 accounts stay as reported. */
export function ExplorerValue({
  value: reported,
  label,
  chain,
  kind,
}: {
  value?: string;
  label: string;
  chain: ChainId;
  kind: "transaction" | "address" | "contract";
}) {
  // A placeholder is no identifier: no copy control, explorer link or "link unavailable" note.
  const known = isMissingIdentifier(reported) ? undefined : reported;
  // Hex hashes on both chains get one 0x prefix (N3 script hashes included); Base58 and other
  // non-hex text stay as reported. Explorer routes accept either form.
  const value = formatHex(known);
  const [url, setUrl] = useState<string | undefined>();
  useEffect(() => {
    let active = true;
    Promise.resolve(explorerUrl(chain, value, kind))
      .then((resolved) => {
        if (active) setUrl(resolved);
      })
      .catch(() => {
        if (active) setUrl(undefined);
      });
    return () => {
      active = false;
    };
  }, [chain, kind, value]);

  if (!value) return <span className="text-muted-foreground">Unavailable</span>;
  return (
    <span className="flex flex-wrap items-start gap-x-2 gap-y-1">
      <Copyable value={value} label={label} />
      {url ? (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`View ${label} on ${getChainLabel(chain)} explorer`}
          className="text-primary inline-flex shrink-0 items-center gap-1 text-xs underline-offset-4 hover:underline"
        >
          Explorer <ExternalLink aria-hidden="true" className="size-3" />
        </a>
      ) : (
        <span className="text-muted-foreground text-xs">Explorer link unavailable</span>
      )}
    </span>
  );
}

function TimeValue({ value }: { value?: string }) {
  return value ? (
    <time dateTime={value} title={value}>
      {formatTimestamp(value)}
    </time>
  ) : (
    <span className="text-muted-foreground">Unavailable</span>
  );
}

const UNKNOWN = <span className="text-muted-foreground italic">Unknown</span>;

const EXECUTION_WINDOW: Record<string, { title: string; detail: string; className: string }> = {
  open: {
    title: "Execution window open",
    detail:
      "Not executed yet. The destination contract accepts the execution at or before the deadline.",
    className: "border-info/30 bg-info/5",
  },
  // Closed is final: neutral styling and no wording that suggests it can still run.
  expired: {
    title: "Execution window closed",
    detail:
      "Not executed before the deadline. The destination contract no longer accepts this execution.",
    className: "bg-muted/40",
  },
  executed: {
    title: "Executed",
    detail: "The deadline does not change an execution that happened.",
    className: "",
  },
  unknown: {
    title: "Execution window state unknown",
    detail: "The backend has not established whether the window is still open.",
    className: "",
  },
};

/** The backend's execution availability (backend #55) and the recorded deadline, exactly. */
function ExecutionWindow({ op }: { op: BackendBridgeOperation }) {
  const availability = op.executionAvailability;
  const deadline = op.executionDeadline;
  if (availability === undefined) return null;
  if (availability === "not_applicable" || deadline === null) {
    return (
      <dl>
        <Field label="Execution deadline">{NOT_APPLICABLE}</Field>
      </dl>
    );
  }
  const state = Object.hasOwn(EXECUTION_WINDOW, availability)
    ? EXECUTION_WINDOW[availability]!
    : EXECUTION_WINDOW.unknown!;
  const source = op.lifecycle?.execution_deadline;
  return (
    <div
      role="group"
      aria-labelledby="execution-window"
      className={`space-y-2 rounded-md border p-3 ${state.className}`}
    >
      <p id="execution-window" className="font-semibold">
        {state.title}
      </p>
      <dl>
        <Field label="Execution deadline">
          {deadline === undefined ? (
            UNKNOWN
          ) : (
            <span className="flex flex-col gap-0.5">
              <time dateTime={deadline} title={deadline} className="font-medium">
                {formatExactTimestamp(deadline)}
              </time>
              <span className="text-muted-foreground font-mono text-xs">
                {/Z$/i.test(deadline) ? "UTC" : "As recorded"} {deadline}
              </span>
            </span>
          )}
        </Field>
      </dl>
      <p className="text-muted-foreground text-xs">{state.detail}</p>
      {deadline !== undefined && (
        <p className="text-muted-foreground text-xs">
          Recorded by the destination contract when the message arrived
          {source?.method && `; read via ${source.method}`}
          {source?.read_at && ` on ${formatTimestamp(source.read_at, true)}`}.
        </p>
      )}
    </div>
  );
}

const TARGET_CALL = {
  true: "Succeeded",
  false: "Target call failed; execution committed",
} as const;
const NOT_APPLICABLE = <span className="text-muted-foreground">Not applicable</span>;

/** Unknown when absent, Not applicable when null, an explicit None when proven negative. */
function projected(
  status: string | null | undefined,
  negative: { status: string; label: string },
  value: React.ReactNode
): React.ReactNode {
  if (status === undefined) return UNKNOWN;
  if (status === null) return NOT_APPLICABLE;
  if (status === negative.status) {
    return <span className="text-muted-foreground">None ({negative.label})</span>;
  }
  return value;
}

function evidenceBlock(evidence?: BackendLifecycleEvidence | null) {
  return evidence?.block_height === undefined
    ? undefined
    : `#${formatNonce(evidence.block_height)}`;
}

/** Relay settlement and destination outcome from the backend lifecycle projection. */
function LifecycleSections({
  op,
  destinationChain,
}: {
  op: BackendBridgeOperation;
  destinationChain: ChainId;
}) {
  const evidence = op.lifecycle;
  const coverage = evidence?.coverage;
  const isMessage = op.bridge_type === "message";
  const notRelayed = { status: "not_settled", label: "not relayed" };
  const notExecuted = { status: "not_executed", label: "not executed" };
  const outcomeTx = (
    <>
      <ExplorerValue
        value={op.execution_tx_hash ?? undefined}
        label={outcomeTransactionLabel(op).toLowerCase()}
        chain={destinationChain}
        kind="transaction"
      />
      {sameHex(op.execution_tx_hash, op.settlement_tx_hash) && (
        <span className="text-muted-foreground mt-1 block text-xs">
          Same transaction as the relay.
        </span>
      )}
    </>
  );
  return (
    <>
      <section aria-labelledby="operation-relay" className="space-y-3 border-t pt-5">
        <h3 id="operation-relay" className="font-semibold">
          Relay · {getChainLabel(destinationChain)}
        </h3>
        <p className="text-muted-foreground text-xs">
          Arrival of the operation on the destination chain. A later claim or execution does not
          change it.
        </p>
        <dl className="grid gap-4">
          <Field label="Relay status">
            <LifecycleBadge value={describeRelay(op)} />
          </Field>
          <Field label="Relayed transaction">
            {projected(
              op.settlementStatus,
              notRelayed,
              <ExplorerValue
                value={op.settlement_tx_hash ?? undefined}
                label="relayed transaction hash"
                chain={destinationChain}
                kind="transaction"
              />
            )}
          </Field>
          <Field label="Relay block">
            {projected(op.settlementStatus, notRelayed, evidenceBlock(evidence?.settlement))}
          </Field>
          <Field label="Settled">
            {projected(
              op.settlementStatus,
              notRelayed,
              op.settledAt ? <TimeValue value={op.settledAt} /> : undefined
            )}
          </Field>
        </dl>
      </section>

      <section aria-labelledby="operation-outcome" className="space-y-3 border-t pt-5">
        <h3 id="operation-outcome" className="font-semibold">
          {isMessage ? "Execution" : "Outcome"} · {getChainLabel(destinationChain)}
        </h3>
        <p className="text-muted-foreground text-xs">
          {isMessage
            ? "Executed means the message bridge committed the execution; the target call result is reported separately."
            : "Distribution during the relay, or a later claim."}
        </p>
        {isMessage && <ExecutionWindow op={op} />}
        {isMessage && <ExecutionResult op={op} />}
        <dl className="grid gap-4">
          <Field label={isMessage ? "Execution status" : "Outcome"}>
            <LifecycleBadge value={describeOutcome(op)} />
          </Field>
          <Field label={outcomeTransactionLabel(op)}>
            {projected(op.executionStatus, notExecuted, outcomeTx)}
          </Field>
          {!isMessage && evidence?.claimable && (
            <Field label="Made claimable in">
              <ExplorerValue
                value={evidence.claimable.tx_hash}
                label="claimable transaction hash"
                chain={destinationChain}
                kind="transaction"
              />
            </Field>
          )}
        </dl>
      </section>

      <section aria-labelledby="operation-coverage" className="space-y-3 border-t pt-5">
        <h3 id="operation-coverage" className="font-semibold">
          Evidence coverage
        </h3>
        <dl className="grid gap-4 sm:grid-cols-2">
          <Field label="Destination coverage">
            {coverage?.proven
              ? `Proven through block #${formatNonce(coverage.proven_through)}`
              : `Not proven${coverage?.reason ? `: ${coverage.reason}` : ""}`}
          </Field>
          <Field label="Unknown fields">
            {evidence?.unknown?.length ? evidence.unknown.join(", ") : "None"}
          </Field>
        </dl>
        {!coverage?.proven && (
          <p className="text-muted-foreground text-xs">
            Without proven destination coverage, missing relays, claims and executions stay unknown
            rather than negative.
          </p>
        )}
      </section>
    </>
  );
}

function MessageSection({
  op,
  sourceChain,
  onOpenMessage,
}: {
  op: BackendBridgeOperation;
  sourceChain: ChainId;
  onOpenMessage: (identity: MessageIdentity) => void;
}) {
  const message = op.message;
  const source = message?.metadata_source;
  const provenance = {
    source: `source MessageSend on ${getChainLabel(sourceChain)}`,
    destination_store: "destination Store event (relayer-encoded)",
  }[source ?? ""];
  const sender = verifiedMessageSender(op);
  let senderValue: React.ReactNode;
  // The verified sender itself is shown once, as Message sender under Source.
  if (sender) senderValue = "Verified; shown as Message sender under Source";
  else if (source === "destination_store") {
    senderValue = (
      <span className="text-muted-foreground">
        Not verified: destination Store metadata does not carry the source sender
      </span>
    );
  }
  const metadata = message?.metadata;
  return (
    <section aria-labelledby="operation-message" className="space-y-3 border-t pt-5">
      <h3 id="operation-message" className="font-semibold">
        Message
      </h3>
      <dl className="grid gap-4">
        <Field label="Message type">{message?.type ? describeMessageType(op) : UNKNOWN}</Field>
        <Field label="Metadata source">{provenance}</Field>
        <Field label="Metadata sender">{senderValue}</Field>
        <Field label="Metadata timestamp (sender chain)">
          {metadata?.timestamp === undefined ? undefined : (
            <TimeValue value={messageMetadataTime(op)} />
          )}
        </Field>
        {metadata?.store_result !== undefined && (
          <Field label="Result storage requested (store_result)">
            {metadata.store_result ? "Yes" : "No"}
            <span className="text-muted-foreground mt-1 block text-xs">
              {metadata.store_result
                ? "The destination contract stores the execution result, so anyone can later send it back in a separate result-send transaction. Nothing is sent back automatically."
                : "The result is not stored, so no result message can be sent for it. The execution result is still emitted on chain."}
            </span>
          </Field>
        )}
        {metadata?.related_message_nonce !== undefined && (
          <Field label="Result for message nonce">{metadata.related_message_nonce}</Field>
        )}
        {message?.type === "return" && (
          <Field label="Original executable message">
            <RelatedMessage related={message.related_message} onOpenMessage={onOpenMessage} />
          </Field>
        )}
        <Field label="Encoded metadata (hex, not the message payload)">
          <Copyable value={message?.metadata_hex} label="encoded metadata" />
        </Field>
      </dl>
    </section>
  );
}

/** Raw bytes as reported, with their length, a contained scroll area and a copy control. */
function BytesValue({ value, label }: { value?: string; label: string }) {
  if (value === undefined) return undefined;
  const hex = value.replace(/^0x/i, "");
  if (hex === "") return <span>Empty (0 bytes)</span>;
  const size = hex.length % 2 === 0 ? `${hex.length / 2} bytes` : `${hex.length} hex digits`;
  return <DataBlock text={value} label={label} caption={size} />;
}

function DataBlock({ text, label, caption }: { text: string; label: string; caption?: string }) {
  return (
    <span className="flex flex-col gap-1">
      {caption && <span className="text-muted-foreground text-xs">{caption}</span>}
      <span className="flex items-start gap-1">
        <code
          className="bg-muted block max-h-48 min-w-0 flex-1 overflow-y-auto rounded p-2 font-mono text-xs break-all whitespace-pre-wrap"
          // A scrollable region must be keyboard-focusable (axe scrollable-region-focusable).
          // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
          tabIndex={0}
          role="region"
          aria-label={label}
        >
          {text}
        </code>
        <CopyButton text={text} label={`Copy ${label}`} />
      </span>
    </span>
  );
}

interface TypedItem {
  type?: unknown;
  value?: unknown;
}

/** A scalar N3 stack item as returned; containers are shown by the full typed JSON. */
function typedScalar(item: TypedItem): React.ReactNode {
  if (item.type === "Any") return "Null (Any: a void method or a null return)";
  if (item.type === "Boolean" && typeof item.value === "boolean") return String(item.value);
  if (item.type === "Integer" && typeof item.value === "string") return item.value;
  if ((item.type === "ByteString" || item.type === "Buffer") && typeof item.value === "string") {
    return item.value === "" ? "Empty (0 bytes)" : `${item.value} (base64)`;
  }
  return undefined;
}

function ResultFrame({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div
      role="group"
      aria-labelledby="execution-result"
      className="space-y-2 rounded-md border p-3"
    >
      <p id="execution-result" className="font-semibold">
        {title}
      </p>
      {children}
    </div>
  );
}

/**
 * The execution result as the backend reports it (backend PR #58), uninterpreted. Neo X has a
 * success flag beside the return bytes; N3 reports only the returned value, so none is shown.
 */
function ExecutionResult({ op }: { op: BackendBridgeOperation }) {
  const result = op.message?.execution_result;
  if (!result) {
    if (op.executionStatus !== "executed") return null;
    // Older backends: the Neo X Execution event's flag, when its evidence carries one.
    const success = targetCallSucceeded(op.lifecycle?.execution);
    return (
      <ResultFrame title="Execution result">
        <p className="text-muted-foreground">Not available in this response.</p>
        {success !== undefined && (
          <dl>
            <Field label="Target call">{TARGET_CALL[`${success}`]}</Field>
          </dl>
        )}
      </ResultFrame>
    );
  }
  if (result.chain === "neo_x") {
    return (
      <ResultFrame title="Execution result · Neo X">
        <dl className="grid gap-3">
          <Field label="Target call">
            {result.success === undefined ? undefined : TARGET_CALL[`${result.success}`]}
          </Field>
          <Field label={result.success === false ? "Return data (revert data)" : "Return data"}>
            <BytesValue value={result.return_data} label="return data" />
          </Field>
        </dl>
      </ResultFrame>
    );
  }
  if (result.chain !== "neo_n3") {
    // A chain this frontend does not know: shown as reported, with no assumed semantics.
    return (
      <ResultFrame title="Execution result">
        <DataBlock text={JSON.stringify(result, null, 2)} label="execution result JSON" />
      </ResultFrame>
    );
  }
  const item = result.result as TypedItem | undefined;
  return (
    <ResultFrame title="Execution result · Neo N3">
      <p className="text-muted-foreground text-xs">
        N3 reports the value the target method returned. It has no success flag: a returned false is
        a value, not a failed execution.
      </p>
      <dl className="grid gap-3">
        <Field label="Returned type">
          {typeof item?.type === "string" ? item.type : undefined}
        </Field>
        {item && typedScalar(item) !== undefined && (
          <Field label="Returned value">
            {/* Byte values can be long: bounded and copyable, like the JSON below. */}
            {(item.type === "ByteString" || item.type === "Buffer") &&
            typeof item.value === "string" &&
            item.value !== "" ? (
              <DataBlock text={item.value} label="returned value (base64)" caption="base64" />
            ) : (
              <code className="font-mono text-sm break-all">{typedScalar(item)}</code>
            )}
          </Field>
        )}
        <Field label="Typed result (JSON)">
          {item && <DataBlock text={JSON.stringify(item, null, 2)} label="typed result JSON" />}
        </Field>
        {result.chunks !== undefined && result.chunks > 1 && (
          <Field label="Emitted as">Reassembled from {result.chunks} Execution events</Field>
        )}
      </dl>
    </ResultFrame>
  );
}

function MessageLink({
  identity,
  label,
  onOpenMessage,
}: {
  identity: MessageIdentity;
  label: string;
  onOpenMessage: (identity: MessageIdentity) => void;
}) {
  return (
    <button
      type="button"
      className="text-primary underline-offset-4 hover:underline"
      onClick={() => onOpenMessage(identity)}
    >
      {label}
    </button>
  );
}

/** The original executable message of a result message, by its exact identity. */
function RelatedMessage({
  related,
  onOpenMessage,
}: {
  related?: { direction?: MessageIdentity["direction"]; nonce?: number; found?: boolean };
  onOpenMessage: (identity: MessageIdentity) => void;
}) {
  const identity = messageIdentity(related?.direction, related?.nonce);
  if (!related || !identity) {
    return <span className="text-muted-foreground">Not linked in this response</span>;
  }
  const name = `${messageDirectionLabel(identity.direction)} message ${formatNonce(identity.nonce)}`;
  return related.found ? (
    <MessageLink
      identity={identity}
      label={`View original: ${name}`}
      onOpenMessage={onOpenMessage}
    />
  ) : (
    <span>
      {name} <span className="text-muted-foreground">· no operation record stored</span>
    </span>
  );
}

const RESULT_RELAY = {
  settled: { label: "Relayed", tone: "success" },
  not_settled: { label: "Awaiting relay", tone: "info" },
} as const;

/** Result messages sent back for an executable message, each with its own relay status. */
function ResultMessagesSection({
  op,
  onOpenMessage,
}: {
  op: BackendBridgeOperation;
  onOpenMessage: (identity: MessageIdentity) => void;
}) {
  const type = op.message?.type;
  const lookup = op.message?.result_messages;
  // Store-only and result messages execute nothing, so nothing can answer them.
  if (type === "store" || type === "return" || (!lookup && type !== "execute")) return null;
  const items = lookup?.items ?? [];
  const chain = lookup?.searched_chain
    ? getChainLabel(lookup.searched_chain)
    : "the executing chain";
  let summary: string;
  if (lookup?.lookup === "complete") {
    const through =
      lookup.searched_through === undefined
        ? ""
        : ` through ${chain} block #${formatNonce(lookup.searched_through)}`;
    summary =
      items.length === 0
        ? `No result messages observed${through}.`
        : `${items.length} result message${items.length === 1 ? "" : "s"}; the list is complete${through}.`;
  } else if (lookup?.lookup === "incomplete") {
    summary = `The lookup is incomplete, so result messages may be missing. ${
      items.length === 0 ? "None found so far." : "Found so far:"
    }`;
  } else {
    summary = "The backend did not report whether this list is complete.";
  }
  return (
    <section aria-labelledby="operation-result-messages" className="space-y-3 border-t pt-5">
      <h3 id="operation-result-messages" className="font-semibold">
        Result messages
      </h3>
      <p className="text-muted-foreground text-xs">
        A result message is a separate message that sends a stored execution result back. Anyone can
        send one, possibly more than once; nothing sends one automatically, so none is outstanding
        work.
      </p>
      {lookup ? (
        <>
          <p>{summary}</p>
          {lookup.lookup !== "complete" && lookup.lookup_reason && (
            <p className="text-muted-foreground text-xs">Backend: {lookup.lookup_reason}</p>
          )}
          {items.length > 0 && (
            <ul className="space-y-2">
              {items.map((item, index) => {
                const identity = messageIdentity(item.direction, item.nonce);
                const relay = item.settlementStatus
                  ? RESULT_RELAY[item.settlementStatus]
                  : ({ label: "Unknown", tone: "unknown" } as const);
                const name = identity
                  ? `${messageDirectionLabel(identity.direction)} message ${formatNonce(identity.nonce)}`
                  : "Result message";
                return (
                  <li
                    key={`${item.direction}-${item.nonce}-${index}`}
                    className="space-y-1 rounded-md border px-3 py-2"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{name}</span>
                      <LifecycleBadge value={relay} />
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                      {item.settledAt && (
                        <span className="text-muted-foreground">
                          <TimeValue value={item.settledAt} />
                        </span>
                      )}
                      {identity && item.found ? (
                        <MessageLink
                          identity={identity}
                          label={`View result message ${formatNonce(identity.nonce)}`}
                          onOpenMessage={onOpenMessage}
                        />
                      ) : (
                        <span className="text-muted-foreground">
                          {identity ? "No operation record stored" : "Not linked in this response"}
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      ) : (
        <p className="text-muted-foreground">
          Result message links are not available in this response.
        </p>
      )}
    </section>
  );
}

/** The MessageSend `message` argument: absent means not indexed, "0x" an observed empty message. */
function RawMessageSection({ op }: { op: BackendBridgeOperation }) {
  const raw = op.message?.raw_hex;
  const evidence = op.message?.raw_evidence;
  // Explorer links only for a chain this UI knows; other values are shown as reported.
  const chain =
    evidence?.chain === "neo_n3" || evidence?.chain === "neo_x" ? evidence.chain : undefined;
  let rawValue: React.ReactNode;
  if (raw === "0x") rawValue = "Empty message";
  else if (raw) {
    rawValue = (
      <span className="flex items-start gap-1">
        <code
          className="bg-muted block max-h-48 min-w-0 flex-1 overflow-y-auto rounded p-2 font-mono text-xs break-all"
          // A scrollable region must be keyboard-focusable (axe scrollable-region-focusable).
          // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
          tabIndex={0}
          role="region"
          aria-label="Raw message hex"
        >
          {raw}
        </code>
        <CopyButton text={raw} label="Copy raw message hex" />
      </span>
    );
  }
  const reference = (value: string | undefined, label: string, kind: "transaction" | "contract") =>
    chain ? (
      <ExplorerValue value={value} label={label} chain={chain} kind={kind} />
    ) : (
      <Copyable value={formatHex(value)} label={label} />
    );
  return (
    <section aria-labelledby="operation-raw-message" className="space-y-3 border-t pt-5">
      <h3 id="operation-raw-message" className="font-semibold">
        Raw message
      </h3>
      <p className="text-muted-foreground text-xs">
        The message bytes from the source MessageSend event, separate from the encoded metadata and
        from any execution result.
      </p>
      <dl className="grid gap-4">
        <Field label="Raw message hex">{rawValue}</Field>
        {evidence && (
          <>
            <Field label="Read from">
              {evidence.chain
                ? `${chain ? getChainLabel(chain) : evidence.chain} MessageSend event`
                : undefined}
            </Field>
            <Field label="Contract">
              {reference(evidence.contract, "raw message contract", "contract")}
            </Field>
            <Field label="Block">{evidenceBlock(evidence)}</Field>
            <Field label="Transaction">
              {reference(evidence.tx_hash, "raw message transaction hash", "transaction")}
            </Field>
            <Field label="Event position">{evidence.position || undefined}</Field>
          </>
        )}
      </dl>
    </section>
  );
}

export function BridgeOperationDetail({
  row,
  sourceChain,
  destinationChain,
  onClose,
  returnFocus,
}: BridgeOperationDetailProps) {
  return (
    <Sheet
      open={row !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent
        side="right"
        className="w-full gap-0 overflow-y-auto sm:max-w-2xl"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          returnFocus();
        }}
      >
        {row ? (
          <OperationTrail
            key={row.id}
            row={row}
            sourceChain={sourceChain}
            destinationChain={destinationChain}
          />
        ) : (
          <SheetHeader className="border-b pr-12">
            <SheetTitle>Operation details</SheetTitle>
            <SheetDescription>Bridge operation details</SheetDescription>
          </SheetHeader>
        )}
      </SheetContent>
    </Sheet>
  );
}

const MESSAGE_CHAINS: Record<MessageIdentity["direction"], readonly [ChainId, ChainId]> = {
  deposit: ["neo_n3", "neo_x"],
  withdrawal: ["neo_x", "neo_n3"],
};

function messageDirectionLabel(direction: MessageIdentity["direction"]) {
  return getDirectionLabel(...MESSAGE_CHAINS[direction]);
}

/** An exact message identity, or none for a direction this frontend does not know. */
function messageIdentity(direction?: string, nonce?: number): MessageIdentity | undefined {
  return direction !== undefined && Object.hasOwn(MESSAGE_CHAINS, direction) && nonce !== undefined
    ? { direction: direction as MessageIdentity["direction"], nonce }
    : undefined;
}

/**
 * The selected row, or a related message opened from it by exact identity (backend PR #58).
 * Back returns along the trail; focus moves to the title on every step.
 */
function OperationTrail({
  row,
  sourceChain,
  destinationChain,
}: {
  row: BridgeOperationHistoryRow;
  sourceChain: ChainId;
  destinationChain: ChainId;
}) {
  const api = useApiClient();
  const [trail, setTrail] = useState<MessageIdentity[]>([]);
  const current = trail.at(-1);
  const related = useQuery({
    queryKey: ["message-operation", current?.direction, current?.nonce],
    queryFn: () => fetchMessageOperationViaClient(api, current!),
    enabled: current !== undefined,
    retry: false,
    staleTime: 30000,
  });
  const titleRef = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  useEffect(() => {
    if (moved.current) titleRef.current?.focus();
  }, [trail.length]);
  const go = (next: MessageIdentity[]) => {
    moved.current = true;
    setTrail(next);
  };
  const openMessage = (identity: MessageIdentity) => go([...trail, identity]);

  const previous = trail.at(-2);
  const op = current ? (related.data ?? undefined) : row.operation;
  const [src, dst] = current ? MESSAGE_CHAINS[current.direction] : [sourceChain, destinationChain];
  const nonce = current ? current.nonce : row.nonce;
  let status: React.ReactNode;
  if (current && related.isPending)
    status = <p role="status">Loading message {formatNonce(nonce)}…</p>;
  else if (current && related.isError) {
    status = (
      <p role="alert">
        Could not load message {formatNonce(nonce)}.{" "}
        <button
          type="button"
          className="text-primary underline underline-offset-4"
          onClick={() => void related.refetch()}
        >
          Retry
        </button>
      </p>
    );
  } else if (current && related.data === null) {
    status = (
      <p role="status">
        No operation record is stored for {messageDirectionLabel(current.direction)} message{" "}
        {formatNonce(nonce)}.
      </p>
    );
  }

  return (
    <>
      <SheetHeader className="border-b pr-12">
        <SheetTitle ref={titleRef} tabIndex={-1} className="outline-none">
          {current ? "Message" : "Operation"} {formatNonce(nonce)}
        </SheetTitle>
        <SheetDescription>
          {`${op?.bridge_type ?? "message"} bridge · ${getDirectionLabel(src, dst)}`}
        </SheetDescription>
      </SheetHeader>
      {current && (
        <div className="border-b px-4 py-2">
          <button
            type="button"
            className="text-primary text-sm underline-offset-4 hover:underline"
            onClick={() => go(trail.slice(0, -1))}
          >
            ← Back to{" "}
            {previous
              ? `${messageDirectionLabel(previous.direction)} message ${formatNonce(previous.nonce)}`
              : `operation ${formatNonce(row.nonce)}`}
          </button>
        </div>
      )}
      {status && <div className="p-4">{status}</div>}
      {op && (
        <OperationBody
          op={op}
          sourceChain={src}
          destinationChain={dst}
          onOpenMessage={openMessage}
        />
      )}
    </>
  );
}

function OperationBody({
  op,
  sourceChain,
  destinationChain,
  onOpenMessage,
}: {
  op: BackendBridgeOperation;
  sourceChain: ChainId;
  destinationChain: ChainId;
  onOpenMessage: (identity: MessageIdentity) => void;
}) {
  const lifecycle = hasLifecycle(op);
  const messageSender = op.bridge_type === "message" ? verifiedMessageSender(op) : undefined;
  return (
    <div className="space-y-7 p-4 pb-10">
      <section aria-labelledby="operation-identity" className="space-y-3">
        <h3 id="operation-identity" className="font-semibold">
          Operation identity
        </h3>
        <dl className="grid gap-4 sm:grid-cols-2">
          <Field label="Bridge type">{op.bridge_type}</Field>
          <Field label="Nonce">{formatNonce(op.nonce)}</Field>
          <Field label="Direction">{getDirectionLabel(sourceChain, destinationChain)}</Field>
          <Field label="Root">
            <Copyable value={formatStateRoot(op.root)} label="root" />
          </Field>
          {op.bridge_type !== "message" && (
            <>
              <Field label="Amount">
                {op.amount ? <OperationAmount operation={op} /> : undefined}
              </Field>
              <Field label="Amount (as reported)">{op.amount || undefined}</Field>
            </>
          )}
          {op.bridge_type === "token" && <Field label="Token symbol">{op.token_symbol}</Field>}
        </dl>
      </section>

      <section aria-labelledby="operation-source" className="space-y-3 border-t pt-5">
        <h3 id="operation-source" className="font-semibold">
          Source · {getChainLabel(sourceChain)}
        </h3>
        <dl className="grid gap-4">
          {op.bridge_type === "message" ? (
            <Field label="Message sender">
              {/* Only the source MessageSend's metadata identifies the sender; destination Store
                  metadata is re-encoded by the relayer and from_address can be a placeholder. */}
              <ExplorerValue
                value={messageSender}
                label="message sender"
                chain={sourceChain}
                kind="address"
              />
              <span className="text-muted-foreground mt-1 block text-xs">
                {messageSender
                  ? "From the source MessageSend metadata. It can be the calling contract rather than the account that signed the transaction."
                  : "Only the source MessageSend metadata identifies the sender; none is available for this message."}
              </span>
            </Field>
          ) : (
            <Field label="Sender">
              <ExplorerValue
                value={op.from_address}
                label="sender address"
                chain={sourceChain}
                kind="address"
              />
            </Field>
          )}
          <Field label="Transaction">
            <ExplorerValue
              value={op.source_tx_hash}
              label="source transaction hash"
              chain={sourceChain}
              kind="transaction"
            />
          </Field>
          <Field label="Block">
            {op.source_block_height === undefined
              ? undefined
              : `#${formatNonce(op.source_block_height)}`}
          </Field>
          <Field label="Source timestamp">
            <TimeValue value={op.timestamp} />
          </Field>
          {op.bridge_type === "token" && (
            <Field label="Source token contract">
              <ExplorerValue
                value={op.token_contract}
                label="source token contract"
                chain={sourceChain}
                kind="contract"
              />
            </Field>
          )}
        </dl>
      </section>

      <section aria-labelledby="operation-destination" className="space-y-3 border-t pt-5">
        <h3 id="operation-destination" className="font-semibold">
          Destination · {getChainLabel(destinationChain)}
        </h3>
        {!lifecycle && (
          <p className="text-muted-foreground text-xs">
            Destination transaction and legacy completion time are reported by the backend; they do
            not independently establish execution, distribution, or a claim.
          </p>
        )}
        <dl className="grid gap-4">
          <Field label="Recipient">
            <ExplorerValue
              value={op.to_address}
              label="recipient address"
              chain={destinationChain}
              kind="address"
            />
          </Field>
          {!lifecycle && (
            <>
              <Field label="Transaction">
                <ExplorerValue
                  value={op.dest_tx_hash}
                  label="destination transaction hash"
                  chain={destinationChain}
                  kind="transaction"
                />
              </Field>
              <Field label="Block">
                {op.dest_block_height === undefined
                  ? undefined
                  : `#${formatNonce(op.dest_block_height)}`}
              </Field>
              <Field label="Completion timestamp (legacy)">
                <TimeValue value={op.completion_timestamp} />
              </Field>
            </>
          )}
          {!lifecycle && op.claim_tx_hash && (
            <Field label="Claim transaction">
              <ExplorerValue
                value={op.claim_tx_hash}
                label="claim transaction hash"
                chain={destinationChain}
                kind="transaction"
              />
            </Field>
          )}
          {op.bridge_type === "token" && (
            <Field label="Destination token contract">
              <ExplorerValue
                value={op.dest_token_contract}
                label="destination token contract"
                chain={destinationChain}
                kind="contract"
              />
            </Field>
          )}
        </dl>
      </section>

      {lifecycle && <LifecycleSections op={op} destinationChain={destinationChain} />}

      {lifecycle && op.bridge_type === "message" && (
        <>
          <MessageSection op={op} sourceChain={sourceChain} onOpenMessage={onOpenMessage} />
          <ResultMessagesSection op={op} onOpenMessage={onOpenMessage} />
          <RawMessageSection op={op} />
        </>
      )}

      {!lifecycle && op.bridge_type === "message" && (
        <section aria-labelledby="operation-message" className="space-y-3 border-t pt-5">
          <h3 id="operation-message" className="font-semibold">
            Message
          </h3>
          <dl className="grid gap-4">
            <Field label="Message type">{op.amb_message_type?.replaceAll("_", " ")}</Field>
            <Field label="On-chain metadata sender" />
            <Field label="On-chain metadata timestamp" />
            <Field label="Raw message hex" />
          </dl>
        </section>
      )}
    </div>
  );
}
