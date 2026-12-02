import { screen, within } from "@testing-library/react";
import { webcrypto } from "node:crypto";

import { renderWithProviders } from "@/test";
import { detailOperation } from "@/test/fixtures/bridge-health";
import { recordedRawMessageNeoX } from "@/test/fixtures/operation-lifecycle";

import { buildRows } from "../lib/bridge-history-rows";
import { isMissingIdentifier } from "../lib/hex";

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

async function openDrawer(user: ReturnType<typeof render>["user"]) {
  await user.click(screen.getByRole("button", { name: /^View operation .* details$/ }));
  return screen.getByRole("dialog");
}

function field(dialog: HTMLElement, section: RegExp, label: string) {
  const region = within(dialog).getByRole("heading", { name: section }).closest("section")!;
  return within(region).getByText(label, { selector: "dt" }).nextElementSibling as HTMLElement;
}

function expectPlainUnavailable(value: HTMLElement) {
  expect(value).toHaveTextContent(/^Unavailable$/);
  expect(within(value).queryByRole("button")).toBeNull();
  expect(within(value).queryByRole("link")).toBeNull();
  expect(value).not.toHaveTextContent("Explorer link unavailable");
}

test.each([
  [undefined, true],
  ["", true],
  ["  ", true],
  ["unknown", true],
  [" Unknown\n", true],
  ["UNKNOWN", true],
  ["unknown-sender", false],
  ["0x756e6b6e6f776e", false],
  ["d237b0efebfde59633394c6ef04485c241ab2e62", false],
])("isMissingIdentifier(%j) is %s: exact placeholders only", (value, missing) => {
  expect(isMissingIdentifier(value)).toBe(missing);
});

test.each(["unknown", " UNKNOWN ", ""])(
  "an asset sender or transaction reported as %j offers no copy or explorer controls",
  async (placeholder) => {
    const { user } = render({
      ...detailOperation,
      bridge_type: "native",
      from_address: placeholder,
      source_tx_hash: placeholder,
    });
    const header = screen.getByRole("columnheader", { name: "Source Tx" });
    const column = Array.from(header.parentElement!.children).indexOf(header);
    const sourceTx = screen.getAllByRole("row")[1]!.children[column] as HTMLElement;
    expect(sourceTx).toHaveTextContent(/^—$/);
    expect(within(sourceTx).queryByRole("link")).toBeNull();
    expect(within(screen.getByRole("table")).queryByText(/unknown/i)).toBeNull();

    const dialog = await openDrawer(user);
    expectPlainUnavailable(field(dialog, /^Source ·/, "Sender"));
    expectPlainUnavailable(field(dialog, /^Source ·/, "Transaction"));
    expect(within(dialog).queryByRole("button", { name: /Copy (sender|source)/ })).toBeNull();
  }
);

test("an empty message recipient offers no controls", async () => {
  const { user } = render({ ...recordedRawMessageNeoX, to_address: "" });
  expectPlainUnavailable(field(await openDrawer(user), /^Destination ·/, "Recipient"));
});

test("values that only contain the word stay real data", async () => {
  const raw = "0x756e6b6e6f776e"; // the bytes of "unknown"
  const { user } = render({
    ...recordedRawMessageNeoX,
    to_address: "unknown-recipient",
    message: { ...recordedRawMessageNeoX.message, raw_hex: raw },
  });
  const dialog = await openDrawer(user);
  const recipient = field(dialog, /^Destination ·/, "Recipient");
  expect(within(recipient).getByText("unknown-recipient")).toBeInTheDocument();
  expect(within(recipient).getByRole("button", { name: "Copy recipient address" })).toBeEnabled();
  expect(recipient).toHaveTextContent("Explorer link unavailable");
  expect(within(dialog).getByRole("region", { name: "Raw message hex" })).toHaveTextContent(raw);
});
