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
import { formatExactTimestamp } from "../lib/formatters";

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

function windowGroup(dialog: HTMLElement, title: string) {
  return within(dialog).getByRole("group", { name: title });
}

test.each([
  ["Neo X → N3 message 14", expiredNeoXToN3Message, "getExecutableState"],
  ["N3 → Neo X message 3", expiredN3ToNeoXMessage, "getEvmExecutableState"],
])("%s expired: history and drawer never present it as executable", async (_name, op, method) => {
  const { user } = render(op);
  const execution = cell("Execution");
  expect(execution).toHaveTextContent(/^Expired — not executed$/);
  // Rows carry the state only; the exact deadline lives in the sidebar.
  expect(within(execution).queryByText(/Window|\d{1,2}:\d{2}/)).toBeNull();
  expect(cell("Relay")).toHaveTextContent("Relayed");
  const table = screen.getByRole("table");

  const dialog = await openDrawer(user);
  expect(field(dialog, "Execution status")).toHaveTextContent("Expired — not executed");
  const group = windowGroup(dialog, "Execution window closed");
  const value = field(group, "Execution deadline");
  const exact = formatExactTimestamp(op.executionDeadline!);
  expect(within(value).getByText(exact)).toHaveAttribute("dateTime", op.executionDeadline);
  expect(value).toHaveTextContent(`UTC ${op.executionDeadline}`);
  expect(group).toHaveTextContent(
    "Not executed before the deadline. The destination contract no longer accepts this execution."
  );
  expect(group).toHaveTextContent(
    `Recorded by the destination contract when the message arrived; read via ${method}`
  );
  expect(field(dialog, "Relay status")).toHaveTextContent("Relayed");
  for (const scope of [table, dialog]) {
    expect(within(scope).queryByText(/await|window open|can still|execute now/i)).toBeNull();
  }
});

test("N3 → Neo X with an open window keeps the state in the row and the deadline in the sidebar", async () => {
  const { user } = render(openN3ToNeoXMessage);
  // The row reads "Window open"; the full state is its tooltip and what assistive technology reads.
  const badge = within(cell("Execution")).getByTitle("Not executed — execution window open");
  expect(within(badge).getByText("Window open")).toHaveAttribute("aria-hidden", "true");
  expect(within(badge).getByText("Not executed — execution window open")).toHaveClass("sr-only");
  expect(within(cell("Execution")).queryByText(/\d{1,2}:\d{2}/)).toBeNull();
  const dialog = await openDrawer(user);
  expect(field(dialog, "Execution status")).toHaveTextContent(
    /^Not executed — execution window open$/
  );
  expect(within(dialog).queryByText("Window open")).toBeNull();
  const group = windowGroup(dialog, "Execution window open");
  const exact = formatExactTimestamp("2026-12-05T12:00:00Z");
  // Year and zone label in the local time; the exact UTC value beside it.
  expect(exact).toMatch(/2026/);
  expect(exact).toMatch(/(UTC|GMT[+-]?[\d:]*|[A-Z]{2,5})$/);
  expect(within(group).getByTitle("2026-12-05T12:00:00Z")).toHaveTextContent(exact);
  expect(group).toHaveTextContent("UTC 2026-12-05T12:00:00Z");
});

test("a message executed before its deadline stays executed after it", async () => {
  const { user } = render(executedPastDeadlineMessage);
  expect(cell("Execution")).toHaveTextContent(/^Executed/);
  const dialog = await openDrawer(user);
  expect(field(dialog, "Execution status")).toHaveTextContent("Executed");
  // N3 deadlines keep their milliseconds in the display and the exact value.
  const group = windowGroup(dialog, "Executed");
  expect(within(group).getByTitle("2026-04-18T16:37:16.553Z")).toHaveTextContent(/\.553 /);
  expect(group).toHaveTextContent("The deadline does not change an execution that happened.");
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

test("the sidebar deadline keeps its year and the source's millisecond precision", async () => {
  const { user } = render(expiredNeoXToN3Message);
  const group = windowGroup(await openDrawer(user), "Execution window closed");
  const time = within(group).getByTitle("2026-11-22T09:47:42.146Z");
  expect(time).toHaveTextContent(/2026/);
  expect(time).toHaveTextContent(/:\d{2}\.146 /);
  expect(group).toHaveTextContent("UTC 2026-11-22T09:47:42.146Z");
});

test("a seconds-precision deadline in another year shows that year and no invented fraction", async () => {
  const { user } = render(expiredN3ToNeoXMessage);
  const group = windowGroup(await openDrawer(user), "Execution window closed");
  const time = within(group).getByTitle("2025-12-17T10:48:57Z");
  expect(time).toHaveTextContent(/2025/);
  expect(time).not.toHaveTextContent(/:\d{2}\.\d/);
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

test("an availability this frontend does not know reads as unknown in the sidebar", async () => {
  const { user } = render({
    ...expiredNeoXToN3Message,
    executionAvailability: "constructor" as "expired",
  });
  const group = windowGroup(await openDrawer(user), "Execution window state unknown");
  expect(group).not.toHaveTextContent(/accepts the execution|window open/i);
});

test("a deadline with an offset is labelled as recorded, not as UTC", async () => {
  const { user } = render({
    ...openN3ToNeoXMessage,
    executionDeadline: "2026-12-05T14:00:00+02:00",
  });
  const group = windowGroup(await openDrawer(user), "Execution window open");
  expect(group).toHaveTextContent("As recorded 2026-12-05T14:00:00+02:00");
  expect(group).not.toHaveTextContent("UTC 2026-12-05T14:00:00+02:00");
  expect(group).toHaveTextContent("at or before the deadline");
});
