import { screen, within } from "@testing-library/react";

import { renderWithProviders } from "@/test";
import { detailOperation } from "@/test/fixtures/bridge-health";
import {
  productionLegacyOperation,
  recordedImmediateDistribution,
} from "@/test/fixtures/operation-lifecycle";

import { formatSettledParts } from "../lib/bridge-history-formatters";
import { buildRows } from "../lib/bridge-history-rows";

import { BridgeHistoryTable } from "./bridge-history-table";

import type { BackendBridgeOperation } from "../types/backend-api";

// The two response examples in the backend's docs/amount-format.md (issue #32).
const gasWithdrawal: BackendBridgeOperation = {
  ...detailOperation,
  bridge_type: "native",
  direction: "withdrawal",
  source_chain: "neo_x",
  destination_chain: "neo_n3",
  amount: "12340000000",
  amount_format: { amount_decimals: 8 },
};
const neoDeposit: BackendBridgeOperation = {
  ...detailOperation,
  bridge_type: "token",
  token_contract: "ef4073a0f2b305a38ec4050e4d3d28bc40ea63f5", // gitleaks:allow (public token contract)
  dest_token_contract: "0xc28736dc83f4fd43d6fb832Fd93c3eE7bB26828f", // gitleaks:allow (public token contract)
  amount: "5",
  amount_format: { amount_decimals: 0, display_precision: 0 },
};

async function amounts(operation: BackendBridgeOperation) {
  const { user } = renderWithProviders(
    <BridgeHistoryTable
      rows={buildRows([operation], operation.direction)}
      sourceChain={operation.source_chain}
      destinationChain={operation.destination_chain}
    />
  );
  const header = screen.getByRole("columnheader", { name: "Amount" });
  const column = Array.from(header.parentElement!.children).indexOf(header);
  const cell = screen.getAllByRole("row")[1]!.children[column] as HTMLElement;
  await user.click(screen.getByRole("button", { name: /^View operation .* details$/ }));
  const field = within(screen.getByRole("dialog")).getByText("Amount", { selector: "dt" });
  return { header, cell, detail: field.nextElementSibling as HTMLElement };
}

test.each([
  ["GAS", gasWithdrawal, "123.4"],
  ["indivisible NEO", neoDeposit, "5"],
  // NDMEME, 8 decimals: a recorded amount above 2^53 shown exactly.
  [
    "large NDMEME",
    {
      ...recordedImmediateDistribution,
      amount: "9007199254740993",
      amount_format: { amount_decimals: 8 },
    },
    "90,071,992.54740993",
  ],
])("%s shows the same right-aligned value in history and details", async (_, op, text) => {
  const { header, cell, detail } = await amounts(op);
  expect(header).toHaveClass("text-right");
  expect(cell).toHaveClass("text-right");
  expect(cell).toHaveTextContent(new RegExp(`^${text}$`));
  expect(detail).toHaveTextContent(new RegExp(`^${text}$`));
});

test("a legacy response without amount_format keeps the raw integer, labelled raw", async () => {
  const { cell, detail } = await amounts(productionLegacyOperation);
  expect(cell).toHaveTextContent(/^1 \(raw\)$/);
  expect(detail).toHaveTextContent(/^1 \(raw\)$/);
});

test("zero is a value and a missing amount is not", async () => {
  const zero = await amounts({ ...neoDeposit, amount: "0" });
  expect(zero.cell).toHaveTextContent(/^0$/);
  expect(zero.detail).toHaveTextContent(/^0$/);
});

test("a missing amount reads as unavailable", async () => {
  const { cell, detail } = await amounts({ ...gasWithdrawal, amount: undefined });
  expect(cell).toHaveTextContent(/^—$/);
  expect(detail).toHaveTextContent(/^Unavailable$/);
});

test.each([
  [
    "lifecycle",
    {
      ...gasWithdrawal,
      settlementStatus: "settled",
      settledAt: "2026-11-19T10:00:00Z",
      lifecycle: { coverage: { chain: "neo_n3", proven: false } },
    },
    "Settled",
  ],
  [
    "legacy",
    { ...gasWithdrawal, completion_timestamp: "2026-11-19T10:00:00Z" },
    "Completion (legacy)",
  ],
] as const)("%s history left-aligns times and right-aligns amounts", (_, op, timeHeading) => {
  renderWithProviders(
    <BridgeHistoryTable
      rows={buildRows([op as BackendBridgeOperation], op.direction)}
      sourceChain={op.source_chain}
      destinationChain={op.destination_chain}
    />
  );
  const cellOf = (name: string) => {
    const header = screen.getByRole("columnheader", { name });
    const column = Array.from(header.parentElement!.children).indexOf(header);
    return [header, screen.getAllByRole("row")[1]!.children[column] as HTMLElement];
  };
  const [timeHeader, timeCell] = cellOf(timeHeading);
  expect(timeHeader).not.toHaveClass("text-right");
  expect(timeCell).not.toHaveClass("text-right");
  // Date (with year) over time (with zone); the tooltip keeps the exact UTC instant.
  const time = timeCell!.querySelector("time")!;
  expect(time).toHaveAttribute("dateTime", "2026-11-19T10:00:00Z");
  expect(time).toHaveAttribute("title", "2026-11-19T10:00:00.000Z");
  const [date, clock] = Array.from(time.querySelectorAll("span"));
  expect(date).toHaveClass("block");
  expect(clock).toHaveClass("block");
  const parts = formatSettledParts("2026-11-19T10:00:00Z")!;
  expect(date!.textContent).toBe(parts.date);
  expect(date).toHaveTextContent(/, 2026$/);
  expect(clock!.textContent).toBe(parts.time);
  expect(clock!.textContent).toMatch(/^\d{2}:\d{2}:\d{2} \S+/);
  // Read as one value: a space separates the lines in the accessible text.
  expect(time).toHaveTextContent(`${parts.date} ${parts.time}`);
  for (const element of cellOf("Amount")) expect(element).toHaveClass("text-right");
});
