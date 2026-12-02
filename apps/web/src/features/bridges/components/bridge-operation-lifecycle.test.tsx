import { screen, within } from "@testing-library/react";

import { renderWithProviders } from "@/test";
import {
  legacyCompletedWithoutEvidence,
  productionLegacyOperation,
  recordedRawMessageN3,
  recordedRawMessageNeoX,
  recordedClaimableUnknown,
  recordedExecutableMessage,
  recordedImmediateDistribution,
  recordedTokenClaim,
  syntheticAwaitingRelay,
  syntheticClaimableProven,
  syntheticEmptyRawMessage,
  syntheticFailedTargetMessage,
  syntheticStoreMessage,
  syntheticUnknownRawMessage,
} from "@/test/fixtures/operation-lifecycle";

import { formatSettledParts } from "../lib/bridge-history-formatters";
import { buildRows } from "../lib/bridge-history-rows";
import { formatTimestamp } from "../lib/formatters";

import { BridgeHistoryTable } from "./bridge-history-table";

import type { BackendBridgeOperation } from "../types/backend-api";

function renderTable(op: BackendBridgeOperation) {
  return renderWithProviders(
    <BridgeHistoryTable
      rows={buildRows([op], op.direction)}
      sourceChain={op.source_chain}
      destinationChain={op.destination_chain}
    />
  );
}

async function openDrawer(op: BackendBridgeOperation) {
  const view = renderTable(op);
  await view.user.click(screen.getByRole("button", { name: `View operation ${op.nonce} details` }));
  return screen.getByRole("dialog");
}

function section(dialog: HTMLElement, heading: RegExp) {
  return within(within(dialog).getByRole("heading", { name: heading }).closest("section")!);
}

function field(scope: ReturnType<typeof within>, label: string) {
  return scope.getByText(label, { selector: "dt" }).parentElement!;
}

test("a claimed token keeps the relay and claim transactions separate", async () => {
  const { user } = renderTable(recordedTokenClaim);
  const table = screen.getByRole("table");
  const headers = within(table)
    .getAllByRole("columnheader")
    .map((cell) => cell.textContent);
  expect(headers).toEqual([
    "Nonce",
    "Relay",
    "Outcome",
    "Amount",
    "Source Tx",
    "Relayed Tx",
    "Outcome Tx",
    "Settled",
  ]);
  expect(within(table).getByText("Relayed")).toBeInTheDocument();
  expect(within(table).getByText("Completed")).toBeInTheDocument();
  expect(within(table).getByText("Claimed")).toBeInTheDocument();
  // Legacy status is "pending" in this response and must not appear.
  expect(within(table).queryByText(/pending|reported/i)).not.toBeInTheDocument();
  const [relayed, outcome] = within(table)
    .getAllByRole("link")
    .filter((link) => link.getAttribute("href")!.includes("xexplorer"));
  expect(relayed).toHaveAttribute(
    "href",
    `https://xexplorer.neo.org/tx/${recordedTokenClaim.settlement_tx_hash}`
  );
  expect(outcome).toHaveAttribute(
    "href",
    `https://xexplorer.neo.org/tx/${recordedTokenClaim.execution_tx_hash}`
  );
  const settled = formatSettledParts(recordedTokenClaim.settledAt!)!;
  const time = within(table).getByText(settled.date).closest("time")!;
  expect(time).toHaveTextContent(`${settled.date} ${settled.time}`);
  expect(time).toHaveAttribute("title", "2026-06-08T11:27:20.000Z");

  await user.click(screen.getByRole("button", { name: "View operation 108 details" }));
  const dialog = await screen.findByRole("dialog");
  const relay = section(dialog, /^Relay ·/);
  expect(
    relay.getByRole("link", { name: "View relayed transaction hash on Neo X explorer" })
  ).toHaveAttribute(
    "href",
    `https://xexplorer.neo.org/tx/${recordedTokenClaim.settlement_tx_hash}`
  );
  expect(field(relay, "Relay block")).toHaveTextContent("#6,748,615");
  expect(field(relay, "Settled")).toHaveTextContent(formatTimestamp(recordedTokenClaim.settledAt!));
  const outcomeSection = section(dialog, /^Outcome ·/);
  expect(
    outcomeSection.getByRole("link", { name: "View claim transaction on Neo X explorer" })
  ).toHaveAttribute("href", `https://xexplorer.neo.org/tx/${recordedTokenClaim.execution_tx_hash}`);
  expect(within(dialog).queryByText("Completion timestamp (legacy)")).not.toBeInTheDocument();
  expect(within(dialog).queryByText("Same transaction as the relay.")).not.toBeInTheDocument();
});

test("immediate distribution notes that relay and distribution share a transaction", async () => {
  const dialog = await openDrawer(recordedImmediateDistribution);
  const outcome = section(dialog, /^Outcome ·/);
  expect(outcome.getByText("Distributed at relay")).toBeInTheDocument();
  expect(field(outcome, "Distribution transaction")).toHaveTextContent(
    recordedImmediateDistribution.execution_tx_hash!
  );
  expect(outcome.getByText("Same transaction as the relay.")).toBeInTheDocument();
});

test("unknown coverage stays unknown even when the legacy status is completed", async () => {
  const { user } = renderTable(legacyCompletedWithoutEvidence);
  const row = screen.getAllByRole("row")[1]!;
  expect(within(row).getAllByText("Unknown")).toHaveLength(5);
  expect(within(row).queryByText(/completed/i)).not.toBeInTheDocument();
  expect(within(row).queryByRole("link", { name: /0x13db94aa/ })).not.toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "View operation 100 details" }));
  const dialog = await screen.findByRole("dialog");
  const coverage = section(dialog, /^Evidence coverage/);
  expect(field(coverage, "Destination coverage")).toHaveTextContent(
    "Not proven: historical recovery not handed off to live indexing"
  );
  expect(field(coverage, "Unknown fields")).toHaveTextContent("settlementStatus, executionStatus");
  expect(within(dialog).queryByText(legacyCompletedWithoutEvidence.dest_tx_hash!)).toBeNull();
});

test("claimable evidence alone is not labelled Claimable", async () => {
  renderTable(recordedClaimableUnknown);
  expect(screen.queryByText("Claimable")).not.toBeInTheDocument();
  expect(screen.getByText("Made claimable at relay; claim not verified")).toBeInTheDocument();
});

test("verified claimability is labelled Claimable with its claimable transaction", async () => {
  const dialog = await openDrawer(syntheticClaimableProven);
  const outcome = section(dialog, /^Outcome ·/);
  expect(outcome.getByText("Claimable")).toBeInTheDocument();
  expect(field(outcome, "Made claimable in")).toHaveTextContent(
    syntheticClaimableProven.lifecycle!.claimable!.tx_hash!
  );
  expect(field(outcome, "Outcome transaction")).toHaveTextContent("None (not executed)");
});

test("an executable message read from the destination Store withholds the sender", async () => {
  const withEncodedSender = {
    ...recordedExecutableMessage,
    message: {
      ...recordedExecutableMessage.message,
      metadata: { ...recordedExecutableMessage.message!.metadata, sender: "0xrelayer-encoded" },
    },
  };
  const { user } = renderTable(withEncodedSender);
  const table = screen.getByRole("table");
  expect(within(table).getByRole("columnheader", { name: "Type" })).toBeInTheDocument();
  expect(within(table).getByRole("columnheader", { name: "Execution Tx" })).toBeInTheDocument();
  expect(within(table).getByText("Execute")).toBeInTheDocument();
  // Neo N3 relay link for an X → N3 message.
  expect(within(table).getByRole("link", { name: /transaction 0xdef33b86/ })).toHaveAttribute(
    "href",
    `https://dora.coz.io/transaction/neo3/mainnet/0x${recordedExecutableMessage.settlement_tx_hash}`
  );

  await user.click(screen.getByRole("button", { name: "View operation 15 details" }));
  const message = section(await screen.findByRole("dialog"), /^Message$/);
  expect(field(message, "Message type")).toHaveTextContent("Execute");
  expect(field(message, "Metadata source")).toHaveTextContent(
    "destination Store event (relayer-encoded)"
  );
  expect(field(message, "Metadata sender")).toHaveTextContent("Not verified");
  expect(message.queryByText("0xrelayer-encoded")).not.toBeInTheDocument();
  expect(field(message, "Metadata timestamp (sender chain)")).toHaveTextContent(
    formatTimestamp("2026-11-08T10:05:02.000Z")
  );
  expect(
    field(message, "Result storage requested (store_result)").querySelector("dd")
  ).toHaveTextContent(/^No/);
  expect(field(message, "Encoded metadata (hex, not the message payload)")).toHaveTextContent(
    recordedExecutableMessage.message!.metadata_hex!
  );
  expect(message.queryByText("Raw message hex")).not.toBeInTheDocument();
});

test("a committed execution with a failed target call is executed, with the failure shown", async () => {
  const dialog = await openDrawer(syntheticFailedTargetMessage);
  const execution = section(dialog, /^Execution ·/);
  expect(field(execution, "Execution status")).toHaveTextContent("Executed");
  // An older response: the Neo X Execution event's flag, inside the result block.
  expect(field(execution, "Target call")).toHaveTextContent(
    "Target call failed; execution committed"
  );
  expect(
    execution.getByRole("link", { name: "View execution transaction on Neo X explorer" })
  ).toHaveAttribute(
    "href",
    `https://xexplorer.neo.org/tx/${syntheticFailedTargetMessage.execution_tx_hash}`
  );
  expect(field(section(dialog, /^Relay ·/), "Relay block")).toHaveTextContent("#7,646,490");
  const message = section(dialog, /^Message$/);
  expect(field(message, "Metadata source")).toHaveTextContent("source MessageSend on Neo N3");
  expect(
    field(message, "Result storage requested (store_result)").querySelector("dd")
  ).toHaveTextContent(/^Yes/);
  // The verified sender is shown once, under Source.
  expect(field(message, "Metadata sender")).toHaveTextContent(
    "Verified; shown as Message sender under Source"
  );
  expect(field(section(dialog, /^Source ·/), "Message sender")).toHaveTextContent(
    "d237b0efebfde59633394c6ef04485c241ab2e62"
  );
});

test("store messages show execution as not applicable rather than unknown", async () => {
  const { user } = renderTable(syntheticStoreMessage);
  const row = screen.getAllByRole("row")[1]!;
  expect(within(row).getByText("Not applicable")).toBeInTheDocument();
  expect(within(row).getByText("Store")).toBeInTheDocument();
  expect(within(row).queryByText("Unknown")).not.toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "View operation 15 details" }));
  const dialog = await screen.findByRole("dialog");
  const execution = section(dialog, /^Execution ·/);
  expect(field(execution, "Execution transaction")).toHaveTextContent("Not applicable");
  expect(within(dialog).queryByText(/Result storage requested/)).not.toBeInTheDocument();
});

test("legacy responses keep the reported legacy columns", () => {
  renderTable(productionLegacyOperation);
  expect(screen.getByRole("columnheader", { name: "Backend Status" })).toBeInTheDocument();
  expect(screen.getByText("Completed (reported)")).toBeInTheDocument();
  expect(screen.queryByRole("columnheader", { name: "Relay" })).not.toBeInTheDocument();
});

test("proven negatives read None, distinct from unknown and unavailable", async () => {
  const dialog = await openDrawer(syntheticAwaitingRelay);
  const relay = section(dialog, /^Relay ·/);
  expect(field(relay, "Relay status")).toHaveTextContent("Awaiting relay");
  for (const label of ["Relayed transaction", "Relay block", "Settled"]) {
    expect(field(relay, label)).toHaveTextContent("None (not relayed)");
  }
  const outcome = section(dialog, /^Outcome ·/);
  expect(field(outcome, "Outcome")).toHaveTextContent("Not executed");
  expect(field(outcome, "Outcome transaction")).toHaveTextContent("None (not executed)");
  expect(within(dialog).queryByText("Unknown")).not.toBeInTheDocument();
});

test("a page with any response lacking the projection uses the legacy layout", () => {
  renderWithProviders(
    <BridgeHistoryTable
      rows={buildRows(
        [recordedTokenClaim, { ...productionLegacyOperation, nonce: 107 }],
        "deposit"
      )}
      sourceChain="neo_n3"
      destinationChain="neo_x"
    />
  );
  expect(screen.getByRole("columnheader", { name: "Backend Status" })).toBeInTheDocument();
  expect(screen.queryByRole("columnheader", { name: "Relay" })).not.toBeInTheDocument();
});

describe("raw message", () => {
  test("shows observed bytes with copy and source MessageSend provenance", async () => {
    const op = recordedRawMessageNeoX;
    const { user } = renderTable(op);
    await user.click(screen.getByRole("button", { name: "View operation 1 details" }));
    const dialog = screen.getByRole("dialog");
    const raw = section(dialog, /^Raw message$/);
    const value = field(raw, "Raw message hex");
    expect(value).toHaveTextContent(op.message!.raw_hex!);
    expect(value).not.toHaveTextContent(op.message!.metadata_hex!);
    const copy = jest.spyOn(navigator.clipboard, "writeText");
    await user.click(within(value).getByRole("button", { name: "Copy raw message hex" }));
    expect(copy).toHaveBeenCalledWith("0x48656c6c6f2066726f6d204e656f58");
    copy.mockRestore();
    // Long payloads scroll inside a keyboard-focusable region.
    expect(within(value).getByRole("region", { name: "Raw message hex" })).toHaveAttribute(
      "tabindex",
      "0"
    );

    expect(field(raw, "Read from")).toHaveTextContent("Neo X MessageSend event");
    expect(
      await raw.findByRole("link", { name: "View raw message contract on Neo X explorer" })
    ).toHaveAttribute(
      "href",
      "https://xexplorer.neo.org/address/0x1212000000000000000000000000000000000009"
    );
    expect(field(raw, "Block")).toHaveTextContent("#4,993,835");
    expect(
      await raw.findByRole("link", { name: "View raw message transaction hash on Neo X explorer" })
    ).toHaveAttribute("href", `https://xexplorer.neo.org/tx/${op.message!.raw_evidence!.tx_hash}`);
    expect(field(raw, "Event position")).toHaveTextContent("0");

    // Metadata stays in the message section, without the raw bytes.
    const message = section(dialog, /^Message$/);
    expect(message.queryByText(op.message!.raw_hex!)).not.toBeInTheDocument();
  });

  test("links N3 provenance to the N3 explorer", async () => {
    const op = recordedRawMessageN3;
    const raw = section(await openDrawer(op), /^Raw message$/);
    expect(field(raw, "Raw message hex")).toHaveTextContent("0x2000");
    expect(field(raw, "Read from")).toHaveTextContent("Neo N3 MessageSend event");
    expect(field(raw, "Event position")).toHaveTextContent("0:1");
    expect(
      await raw.findByRole("link", { name: "View raw message transaction hash on Neo N3 explorer" })
    ).toHaveAttribute(
      "href",
      `https://dora.coz.io/transaction/neo3/mainnet/0x${op.message!.raw_evidence!.tx_hash}`
    );
    expect(
      await raw.findByRole("link", { name: "View raw message contract on Neo N3 explorer" })
    ).toHaveAttribute(
      "href",
      `https://dora.coz.io/contract/neo3/mainnet/0x${op.message!.raw_evidence!.contract}`
    );
  });

  test("an observed empty message reads Empty message, not Unavailable", async () => {
    const raw = section(await openDrawer(syntheticEmptyRawMessage), /^Raw message$/);
    const value = field(raw, "Raw message hex");
    expect(value).toHaveTextContent("Empty message");
    expect(value).not.toHaveTextContent("Unavailable");
    expect(within(value).queryByRole("button")).not.toBeInTheDocument();
    expect(field(raw, "Block")).toHaveTextContent("#8,484,786");
  });

  test("unknown bytes read Unavailable without provenance", async () => {
    const dialog = await openDrawer(syntheticUnknownRawMessage);
    const raw = section(dialog, /^Raw message$/);
    expect(field(raw, "Raw message hex")).toHaveTextContent("Unavailable");
    expect(raw.queryByText("Empty message")).not.toBeInTheDocument();
    for (const label of ["Read from", "Contract", "Block", "Transaction", "Event position"]) {
      expect(raw.queryByText(label)).not.toBeInTheDocument();
    }
    expect(field(section(dialog, /^Evidence coverage/), "Unknown fields")).toHaveTextContent(
      "message.raw_hex"
    );
  });

  test("an older lifecycle response without raw fields reads Unavailable", async () => {
    const raw = section(await openDrawer(recordedExecutableMessage), /^Raw message$/);
    expect(field(raw, "Raw message hex")).toHaveTextContent("Unavailable");
  });

  test("incomplete provenance shows only reported values, without invented links", async () => {
    const op = {
      ...recordedRawMessageNeoX,
      message: {
        ...recordedRawMessageNeoX.message,
        raw_evidence: { chain: "neo_future", tx_hash: "0xabc" },
      },
    };
    const raw = section(await openDrawer(op), /^Raw message$/);
    expect(field(raw, "Read from")).toHaveTextContent("neo_future MessageSend event");
    expect(field(raw, "Transaction")).toHaveTextContent("0xabc");
    expect(
      raw.getByRole("button", { name: "Copy raw message transaction hash" })
    ).toBeInTheDocument();
    expect(raw.queryByRole("link")).not.toBeInTheDocument();
    for (const label of ["Contract", "Block", "Event position"]) {
      expect(field(raw, label)).toHaveTextContent("Unavailable");
    }
  });

  test("raw bytes stay separate from an execution result", async () => {
    const op = {
      ...syntheticFailedTargetMessage,
      message: { ...syntheticFailedTargetMessage.message, raw_hex: "0xdeadbeef" },
    };
    const dialog = await openDrawer(op);
    const raw = field(section(dialog, /^Raw message$/), "Raw message hex");
    expect(raw.querySelector("dd")).toHaveTextContent(/^0xdeadbeef$/);
    expect(field(section(dialog, /^Execution ·/), "Target call")).toHaveTextContent(
      "Target call failed; execution committed"
    );
  });

  test("empty provenance values read Unavailable", async () => {
    const op = {
      ...recordedRawMessageNeoX,
      message: {
        ...recordedRawMessageNeoX.message,
        raw_evidence: { ...recordedRawMessageNeoX.message!.raw_evidence, chain: "", position: "" },
      },
    };
    const raw = section(await openDrawer(op), /^Raw message$/);
    expect(field(raw, "Read from")).toHaveTextContent("Unavailable");
    expect(field(raw, "Event position")).toHaveTextContent("Unavailable");
  });
});

test("a long outcome note stays visible and wraps instead of widening the column", () => {
  renderTable(recordedClaimableUnknown);
  const note = within(screen.getByRole("table")).getByText(
    "Made claimable at relay; claim not verified"
  );
  expect(note).toBeVisible();
  expect(note).toHaveClass("whitespace-normal", "max-w-48", "text-xs");
});
