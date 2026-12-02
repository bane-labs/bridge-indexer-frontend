import { screen, within } from "@testing-library/react";
import { webcrypto } from "node:crypto";

import { renderWithProviders } from "@/test";
import { detailOperation } from "@/test/fixtures/bridge-health";
import { recordedRawMessageN3, recordedRawMessageNeoX } from "@/test/fixtures/operation-lifecycle";

import { buildRows } from "../lib/bridge-history-rows";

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

/** The reported sender of N3 → Neo X message 12, as the backend sends it (display order, no 0x). */
const reportedSender = "5a0a0f188f2582ad60c1970267df30ec5428100d";
/** Its Base58 account, derived independently from the byte-reversed hash. */
const reportedAccount = "NM73KtuRVxyYP2HLTe2UxJvf447QMotBWj";
const doraAccount = (address: string) => `https://dora.coz.io/address/neo3/mainnet/${address}`;

function render(operation: BackendBridgeOperation) {
  return renderWithProviders(
    <BridgeHistoryTable
      rows={buildRows([operation], operation.direction)}
      sourceChain={operation.source_chain}
      destinationChain={operation.destination_chain}
    />
  );
}

async function field(user: ReturnType<typeof render>["user"], section: RegExp, label: string) {
  await user.click(screen.getByRole("button", { name: /^View operation .* details$/ }));
  const region = within(screen.getByRole("dialog"))
    .getByRole("heading", { name: section })
    .closest("section")!;
  return within(region).getByText(label, { selector: "dt" }).nextElementSibling as HTMLElement;
}

/** Shown and copied exactly as `shown`; the explorer link, when expected, goes to `href`. */
async function expectValue(
  value: HTMLElement,
  user: ReturnType<typeof render>["user"],
  copyName: string,
  shown: string,
  href?: string
) {
  expect(within(value).getByText(shown, { selector: "code" })).toBeInTheDocument();
  const copy = jest.spyOn(navigator.clipboard, "writeText");
  await user.click(within(value).getByRole("button", { name: copyName }));
  expect(copy).toHaveBeenLastCalledWith(shown);
  copy.mockRestore();
  if (href) expect(await within(value).findByRole("link")).toHaveAttribute("href", href);
  else expect(value).toHaveTextContent("Explorer link unavailable");
}

const message12 = (sender: string): BackendBridgeOperation => ({
  ...recordedRawMessageN3,
  nonce: 12,
  message: {
    ...recordedRawMessageN3.message,
    metadata: { ...recordedRawMessageN3.message!.metadata, sender },
  },
});

test.each([
  ["as the backend sends it", reportedSender],
  ["already prefixed", `0x${reportedSender}`],
  ["with an uppercase prefix", `0X${reportedSender}`],
])(
  "reported N3 → Neo X message 12: the sender %s shows and copies with one 0x prefix",
  async (_name, sender) => {
    const { user } = render(message12(sender));
    const value = await field(user, /^Source ·/, "Message sender");
    await expectValue(
      value,
      user,
      "Copy message sender",
      `0x${reportedSender}`,
      doraAccount(reportedAccount)
    );
    expect(value).not.toHaveTextContent(/0x0x/i);
  }
);

test("digit case is kept and still links to the same N3 account", async () => {
  const upper = reportedSender.toUpperCase();
  const { user } = render(message12(upper));
  await expectValue(
    await field(user, /^Source ·/, "Message sender"),
    user,
    "Copy message sender",
    `0x${upper}`,
    doraAccount(reportedAccount)
  );
});

test("an N3 Base58 account stays Base58, without a prefix", async () => {
  const base58 = "NUs7KAx61ugfv9ZxsuQLEEJ9CZSc5tdsoU";
  const { user } = render({ ...detailOperation, bridge_type: "native", from_address: base58 });
  const value = await field(user, /^Source ·/, "Sender");
  await expectValue(value, user, "Copy sender address", base58);
  expect(value).not.toHaveTextContent(`0x${base58}`);
});

test("an N3 asset recipient (Neo X → N3) shows one 0x prefix and links to its account", async () => {
  const { user } = render({
    ...detailOperation,
    bridge_type: "native",
    direction: "withdrawal",
    source_chain: "neo_x",
    destination_chain: "neo_n3",
    to_address: reportedSender,
  });
  await expectValue(
    await field(user, /^Destination ·/, "Recipient"),
    user,
    "Copy recipient address",
    `0x${reportedSender}`,
    doraAccount(reportedAccount)
  );
});

test("a Neo X checksum sender keeps its digit case, prefix and route", async () => {
  const sender = "0x5D66709462D096ec92706Ccd49e548C1c42cE114";
  const { user } = render({
    ...recordedRawMessageNeoX,
    message: {
      ...recordedRawMessageNeoX.message,
      metadata: { ...recordedRawMessageNeoX.message!.metadata, sender },
    },
  });
  await expectValue(
    await field(user, /^Source ·/, "Message sender"),
    user,
    "Copy message sender",
    sender,
    `https://xexplorer.neo.org/address/${sender}`
  );
});

test.each(["unknown", ""])("an N3 placeholder sender %j stays unavailable", async (from) => {
  const { user } = render({ ...detailOperation, bridge_type: "native", from_address: from });
  const value = await field(user, /^Source ·/, "Sender");
  expect(value).toHaveTextContent(/^Unavailable$/);
  expect(within(value).queryByRole("button")).toBeNull();
  expect(within(value).queryByRole("link")).toBeNull();
});
