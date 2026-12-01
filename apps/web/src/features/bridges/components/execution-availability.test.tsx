import { screen, within } from "@testing-library/react";
import { webcrypto } from "node:crypto";

import { renderWithProviders } from "@/test";
import {
  executedPastDeadlineMessage,
  expiredN3ToNeoXMessage,
  expiredNeoXToN3Message,
  legacyUnexecutedMessage,
  notApplicableMessage,
  openN3ToNeoXMessage,
  unknownAvailabilityMessage,
  unprovenExpiryMessage,
} from "@/test/fixtures/execution-availability";
import { syntheticResultMessage } from "@/test/fixtures/operation-lifecycle";

import { buildRows } from "../lib/bridge-history-rows";
import { formatTimestamp } from "../lib/formatters";

import { BridgeHistoryTable } from "./bridge-history-table";

import type { BackendBridgeOperation } from "../types/backend-api";

const originalSubtle = Object.getOwnPropertyDescriptor(globalThis.crypto, "subtle");
beforeAll(() => {
  Object.defineProperty(globalThis.crypto, "subtle", {
    configurable: true,
    value: webcrypto.subtle,
  });
});
afterAll(() => {
  if (originalSubtle) Object.defineProperty(globalThis.crypto, "subtle", originalSubtle);
  else delete (globalThis.crypto as { subtle?: SubtleCrypto }).subtle;
});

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

async function openDrawer(user: ReturnType<typeof render>["user"]) {
  await user.click(screen.getByRole("button", { name: /^View operation .* details$/ }));
  return screen.getByRole("dialog");
}

function field(dialog: HTMLElement, label: string) {
  return within(dialog).getByText(label, { selector: "dt" }).nextElementSibling as HTMLElement;
}

test.each([
  ["Neo X → N3 message 14", expiredNeoXToN3Message, "getExecutableState"],
  ["N3 → Neo X message 3", expiredN3ToNeoXMessage, "getEvmExecutableState"],
])("%s expired: history and drawer never present it as executable", async (_name, op, method) => {
  const { user } = render(op);
  const deadline = formatTimestamp(op.executionDeadline!, true);
  expect(within(cell("Execution")).getByText("Expired — not executed")).toBeInTheDocument();
  expect(within(cell("Execution")).getByText(`Window closed ${deadline}`)).toBeInTheDocument();
  expect(cell("Relay")).toHaveTextContent("Relayed");
  const table = screen.getByRole("table");

  const dialog = await openDrawer(user);
  expect(field(dialog, "Execution status")).toHaveTextContent("Expired — not executed");
  const value = field(dialog, "Execution deadline");
  expect(within(value).getByText(deadline)).toHaveAttribute("dateTime", op.executionDeadline);
  expect(value).toHaveTextContent(
    `Recorded by the destination contract when the message arrived; read via ${method}`
  );
  expect(field(dialog, "Relay status")).toHaveTextContent("Relayed");
  for (const scope of [table, dialog]) {
    expect(within(scope).queryByText(/await|window open|can still|execute now/i)).toBeNull();
  }
});

test("N3 → Neo X with an open window shows the deadline and its timezone", async () => {
  const { user } = render(openN3ToNeoXMessage);
  const deadline = formatTimestamp(openN3ToNeoXMessage.executionDeadline!, true);
  // The formatted time carries a timezone label; the tooltip keeps the UTC instant.
  expect(deadline).toMatch(/(UTC|GMT[+-]?\d*|[A-Z]{2,5})$/);
  expect(
    within(cell("Execution")).getByText("Not executed — execution window open")
  ).toBeInTheDocument();
  expect(within(cell("Execution")).getByText(`Window open until ${deadline}`)).toBeInTheDocument();
  const dialog = await openDrawer(user);
  expect(
    within(field(dialog, "Execution deadline")).getByTitle("2026-12-05T12:00:00Z")
  ).toHaveTextContent(deadline);
});

test("a message executed before its deadline stays executed after it", async () => {
  const { user } = render(executedPastDeadlineMessage);
  expect(cell("Execution")).toHaveTextContent(/^Executed/);
  const dialog = await openDrawer(user);
  expect(field(dialog, "Execution status")).toHaveTextContent("Executed");
  // N3 deadlines keep milliseconds in the instant; the display rounds to seconds.
  expect(
    within(field(dialog, "Execution deadline")).getByTitle("2026-04-18T16:37:16.553Z")
  ).toBeInTheDocument();
  expect(within(dialog).queryByText(/Expired/)).toBeNull();
});

test.each([
  ["coverage not proven", unknownAvailabilityMessage],
  ["deadline passed but expiry not proven", unprovenExpiryMessage],
])("%s reads Unknown, never expired", async (_name, op) => {
  const { user } = render(op);
  expect(cell("Execution")).toHaveTextContent(/^Unknown$/);
  const dialog = await openDrawer(user);
  expect(field(dialog, "Execution status")).toHaveTextContent("Unknown");
  expect(within(dialog).queryByText(/Expired|window open/i)).toBeNull();
});

test("missing deadline evidence reads Unknown in the drawer", async () => {
  const { user } = render(unknownAvailabilityMessage);
  const dialog = await openDrawer(user);
  expect(field(dialog, "Execution deadline")).toHaveTextContent(/^Unknown$/);
});

test("a store-only message has no execution and no deadline", async () => {
  const { user } = render(notApplicableMessage);
  expect(cell("Execution")).toHaveTextContent(/^Not applicable$/);
  const dialog = await openDrawer(user);
  expect(field(dialog, "Execution deadline")).toHaveTextContent(/^Not applicable$/);
});

test("an older response shows a neutral Not executed and no deadline field", async () => {
  const { user } = render(legacyUnexecutedMessage);
  expect(cell("Execution")).toHaveTextContent(/^Not executed$/);
  const dialog = await openDrawer(user);
  expect(field(dialog, "Execution status")).toHaveTextContent("Not executed");
  expect(within(dialog).queryByText("Execution deadline")).toBeNull();
  expect(within(dialog).queryByText(/await/i)).toBeNull();
});

test("a deadline in another year shows that year", () => {
  render(expiredN3ToNeoXMessage);
  expect(within(cell("Execution")).getByText(/^Window closed Dec 17, 2025,/)).toBeInTheDocument();
});

test("a result message is not applicable", async () => {
  const { user } = render({
    ...syntheticResultMessage,
    executionAvailability: "not_applicable",
    executionDeadline: null,
  });
  expect(cell("Execution")).toHaveTextContent(/^Not applicable$/);
  const dialog = await openDrawer(user);
  expect(field(dialog, "Execution deadline")).toHaveTextContent(/^Not applicable$/);
});
