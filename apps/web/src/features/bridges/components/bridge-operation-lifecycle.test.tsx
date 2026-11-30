import { screen, within } from "@testing-library/react";

import { renderWithProviders } from "@/test";
import {
  legacyCompletedWithoutEvidence,
  productionLegacyOperation,
  recordedClaimableUnknown,
  recordedExecutableMessage,
  recordedImmediateDistribution,
  recordedTokenClaim,
  syntheticAwaitingRelay,
  syntheticClaimableProven,
  syntheticFailedTargetMessage,
  syntheticStoreMessage,
} from "@/test/fixtures/operation-lifecycle";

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
    "Root",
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
  expect(within(table).getByText(formatTimestamp(recordedTokenClaim.settledAt!))).toHaveAttribute(
    "title",
    "2026-06-08T11:27:20.000Z"
  );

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
  expect(within(table).getByRole("link", { name: /Transaction def33b86/ })).toHaveAttribute(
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
  expect(field(message, "Result requested")).toHaveTextContent("No");
  expect(field(message, "Encoded metadata (hex, not the message payload)")).toHaveTextContent(
    recordedExecutableMessage.message!.metadata_hex!
  );
  expect(field(message, "Raw message hex")).toHaveTextContent("Not provided by the backend yet");
});

test("a committed execution with a failed target call is executed, with the failure shown", async () => {
  const dialog = await openDrawer(syntheticFailedTargetMessage);
  const execution = section(dialog, /^Execution ·/);
  expect(field(execution, "Execution status")).toHaveTextContent("Executed");
  expect(field(execution, "Target call result")).toHaveTextContent("Failed");
  expect(
    execution.getByRole("link", { name: "View execution transaction on Neo X explorer" })
  ).toHaveAttribute(
    "href",
    `https://xexplorer.neo.org/tx/${syntheticFailedTargetMessage.execution_tx_hash}`
  );
  expect(field(section(dialog, /^Relay ·/), "Relay block")).toHaveTextContent("#7,646,490");
  const message = section(dialog, /^Message$/);
  expect(field(message, "Metadata source")).toHaveTextContent("source MessageSend on Neo N3");
  expect(field(message, "Result requested")).toHaveTextContent("Yes");
  expect(field(message, "Metadata sender")).toHaveTextContent(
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
  expect(within(dialog).queryByText("Result requested")).not.toBeInTheDocument();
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
