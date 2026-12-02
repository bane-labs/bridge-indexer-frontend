import { screen, within } from "@testing-library/react";

import { renderWithProviders } from "@/test";
import { detailOperation } from "@/test/fixtures/bridge-health";

import { buildRows } from "../lib/bridge-history-rows";

import { BridgeHistoryTable } from "./bridge-history-table";

import type { BackendBridgeOperation } from "../types/backend-api";

// Distinct 32-byte hashes per column, so each cell is matched to its own value.
const hash = (head: string, tail: string) => `0x${head}${"0".repeat(56)}${tail}`;
const source = hash("1a2b", "c3d4");
const relay = hash("2b3c", "d4e5");
const execution = hash("3c4d", "e5f6");
const destination = hash("4d5e", "f607");
const claim = hash("5e6f", "0718");

function render(operation: BackendBridgeOperation) {
  return renderWithProviders(
    <BridgeHistoryTable
      rows={buildRows([operation], operation.direction)}
      sourceChain={operation.source_chain}
      destinationChain={operation.destination_chain}
    />
  );
}

function cell(heading: string) {
  const header = screen.getByRole("columnheader", { name: heading });
  const column = Array.from(header.parentElement!.children).indexOf(header);
  return screen.getAllByRole("row")[1]!.children[column] as HTMLElement;
}

/** The visible text is `0x1234…abcd`; title, accessible name and link carry the full hash. */
function expectAbbreviated(column: string, full: string, explorer: string, route: string) {
  const link = within(cell(column)).getByRole("link");
  expect(link).toHaveTextContent(new RegExp(`^${full.slice(0, 6)}…${full.slice(-4)}$`));
  expect(link.textContent).toHaveLength(11);
  // The name starts with the visible text and then carries the full hash.
  expect(link).toHaveAccessibleName(
    `${full.slice(0, 6)}…${full.slice(-4)}, transaction ${full} on ${explorer}`
  );
  expect(link).toHaveAttribute("title", `View on ${explorer}: ${full}`);
  expect(link).toHaveAttribute("href", `${route}/${full}`);
}

test("lifecycle history abbreviates source, relay and execution hashes but links the full hash", async () => {
  const { user } = render({
    ...detailOperation,
    bridge_type: "native",
    source_tx_hash: source.slice(2), // N3 reports it unprefixed.
    settlementStatus: "settled",
    settledAt: "2026-11-19T10:00:00Z",
    settlement_tx_hash: relay,
    executionStatus: "executed",
    execution_tx_hash: execution,
    lifecycle: { coverage: { chain: "neo_x", proven: false } },
  });
  const n3 = "https://dora.coz.io/transaction/neo3/mainnet";
  const x = "https://xexplorer.neo.org/tx";
  expectAbbreviated("Source Tx", source, "N3 Explorer", n3);
  expectAbbreviated("Relayed Tx", relay, "Neo X Explorer", x);
  expectAbbreviated("Outcome Tx", execution, "Neo X Explorer", x);
  // Chain badges stay beside each hash.
  expect(cell("Source Tx")).toHaveTextContent(/^N3/);
  expect(cell("Relayed Tx")).toHaveTextContent(/^X/);

  // The drawer keeps full hashes and copies them in full.
  await user.click(screen.getByRole("button", { name: "View operation 42 details" }));
  const dialog = screen.getByRole("dialog");
  const copy = jest.spyOn(navigator.clipboard, "writeText");
  for (const [full, name] of [
    [source, "source transaction hash"],
    [relay, "relayed transaction hash"],
  ] as const) {
    expect(within(dialog).getByText(full, { selector: "code" })).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: `Copy ${name}` }));
    expect(copy).toHaveBeenLastCalledWith(full);
  }
  copy.mockRestore();
  expect(within(dialog).queryByText(/…/)).not.toBeInTheDocument();
});

test("legacy history abbreviates destination and claim hashes but links the full hash", () => {
  render({
    ...detailOperation,
    bridge_type: "token",
    direction: "withdrawal",
    source_chain: "neo_x",
    destination_chain: "neo_n3",
    source_tx_hash: source,
    dest_tx_hash: destination,
    claim_tx_hash: claim,
    status: "stuck",
  });
  const n3 = "https://dora.coz.io/transaction/neo3/mainnet";
  expectAbbreviated("Source Tx", source, "Neo X Explorer", "https://xexplorer.neo.org/tx");
  expectAbbreviated("Dest Tx", destination, "N3 Explorer", n3);
  expectAbbreviated("Claim Tx", claim, "N3 Explorer", n3);
});

test("an unlinkable value is abbreviated visually but read and titled in full", () => {
  const malformed = "not-a-transaction-hash-value";
  render({ ...detailOperation, bridge_type: "native", source_tx_hash: malformed });
  const value = cell("Source Tx");
  expect(within(value).queryByRole("link")).not.toBeInTheDocument();
  expect(within(value).getByTitle(malformed)).toBeInTheDocument();
  expect(within(value).getByText("not-a-…alue")).toHaveAttribute("aria-hidden", "true");
  expect(within(value).getByText(malformed)).toHaveClass("sr-only");
});

test("history cells use tighter padding without truncating amounts", () => {
  render({
    ...detailOperation,
    bridge_type: "native",
    amount: "123456789012345678901234567890",
    amount_format: { amount_decimals: 8 },
  });
  expect(screen.getByRole("table")).toHaveClass("[&_td]:px-3", "[&_th]:px-3");
  const amount = cell("Amount");
  expect(amount).toHaveClass("text-right", "whitespace-nowrap");
  expect(amount).toHaveTextContent("1,234,567,890,123,456,789,012.3456789");
});
