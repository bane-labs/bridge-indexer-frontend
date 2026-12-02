import { screen, within } from "@testing-library/react";
import { webcrypto } from "node:crypto";

import { renderWithProviders } from "@/test";
import { detailOperation } from "@/test/fixtures/bridge-health";
import { recordedRawMessageNeoX } from "@/test/fixtures/operation-lifecycle";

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

// N3 reports hashes unprefixed; Neo X reports them prefixed, here with an uppercase 0X.
const n3Hash = "00" + "ab".repeat(31);
const xHash = "CD".repeat(32);
const n3Account = "Nf5VoXhHy9Ce6SeTovaVUZBUrnL3HNGtSK";
const n3Hash160 = ["d237b0efebfde5963339", "4c6ef04485c241ab2e62"].join("");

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

test("history and drawer show both chains' hashes with one 0x prefix, copied and linked alike", async () => {
  const { user } = render({
    ...detailOperation,
    bridge_type: "token",
    source_tx_hash: n3Hash,
    dest_tx_hash: `0X${xHash}`,
    token_contract: "1".repeat(40),
    dest_token_contract: `0x${"E".repeat(40)}`,
    from_address: n3Account,
    to_address: "A".repeat(40),
  });

  const source = screen.getByRole("link", {
    name: `0x00ab…abab, transaction 0x${n3Hash} on N3 Explorer`,
  });
  expect(source).toHaveAttribute(
    "href",
    `https://dora.coz.io/transaction/neo3/mainnet/0x${n3Hash}`
  );
  expect(source).toHaveAttribute("title", `View on N3 Explorer: 0x${n3Hash}`);
  expect(source).toHaveTextContent(/^0x00ab…abab$/);
  const destination = screen.getByRole("link", {
    name: `0xCDCD…CDCD, transaction 0x${xHash} on Neo X Explorer`,
  });
  expect(destination).toHaveAttribute("href", `https://xexplorer.neo.org/tx/0x${xHash}`);
  expect(destination).toHaveTextContent(/^0xCDCD…CDCD$/);

  const dialog = await openDrawer(user);
  const copy = jest.spyOn(navigator.clipboard, "writeText");
  const cases = [
    [/^Source ·/, "Transaction", "source transaction hash", "Neo N3", `0x${n3Hash}`],
    [/^Destination ·/, "Transaction", "destination transaction hash", "Neo X", `0x${xHash}`],
    // A Neo X account is hex too, so it shows the prefix its explorer link uses.
    [/^Destination ·/, "Recipient", "recipient address", "Neo X", `0x${"A".repeat(40)}`],
    [
      /^Source ·/,
      "Source token contract",
      "source token contract",
      "Neo N3",
      `0x${"1".repeat(40)}`,
    ],
    [
      /^Destination ·/,
      "Destination token contract",
      "destination token contract",
      "Neo X",
      `0x${"E".repeat(40)}`,
    ],
  ] as const;
  for (const [section, label, name, chain, shown] of cases) {
    const value = field(dialog, section, label);
    expect(within(value).getByText(shown, { selector: "code" })).toBeInTheDocument();
    await user.click(within(value).getByRole("button", { name: `Copy ${name}` }));
    expect(copy).toHaveBeenLastCalledWith(shown);
    const link = await within(value).findByRole("link", {
      name: `View ${name} on ${chain} explorer`,
    });
    expect(link.getAttribute("href")).toMatch(new RegExp(`/${shown}$`));
  }

  // An N3 Base58 account is not prefixed.
  expect(field(dialog, /^Source ·/, "Sender")).toHaveTextContent(n3Account);
  expect(within(dialog).queryByText(`0x${n3Account}`)).not.toBeInTheDocument();
  copy.mockRestore();
});

test("lifecycle tables and drawer prefix relayed and outcome hashes on the destination chain", async () => {
  const { user } = render({
    ...detailOperation,
    bridge_type: "native",
    direction: "withdrawal",
    source_chain: "neo_x",
    destination_chain: "neo_n3",
    source_tx_hash: `0x${xHash}`,
    settlementStatus: "settled",
    settlement_tx_hash: n3Hash,
    executionStatus: "executed",
    execution_tx_hash: `0x${n3Hash}`,
    lifecycle: { coverage: { chain: "neo_n3", proven: false } },
  });
  const relayed = screen.getAllByRole("link", {
    name: `0x00ab…abab, transaction 0x${n3Hash} on N3 Explorer`,
  });
  expect(relayed).toHaveLength(2);
  for (const link of relayed) {
    expect(link).toHaveAttribute(
      "href",
      `https://dora.coz.io/transaction/neo3/mainnet/0x${n3Hash}`
    );
  }
  const dialog = await openDrawer(user);
  const relay = field(dialog, /^Relay ·/, "Relayed transaction");
  expect(within(relay).getByText(`0x${n3Hash}`)).toBeInTheDocument();
  // The same hash with and without a prefix is one transaction.
  expect(within(dialog).getByText("Same transaction as the relay.")).toBeInTheDocument();
});

test.each([
  ["neo_x", "Neo X", "https://xexplorer.neo.org"],
  ["neo_n3", "Neo N3", "https://dora.coz.io"],
] as const)(
  "raw message provenance on %s is prefixed, copied and linked",
  async (chain, label, host) => {
    const contract = "1212000000000000000000000000000000000009";
    const { user } = render({
      ...recordedRawMessageNeoX,
      message: {
        ...recordedRawMessageNeoX.message,
        raw_evidence: {
          ...recordedRawMessageNeoX.message!.raw_evidence,
          chain,
          contract: `0X${contract}`,
          tx_hash: n3Hash,
        },
      },
    });
    const dialog = await openDrawer(user);
    const copy = jest.spyOn(navigator.clipboard, "writeText");
    for (const [labelText, name, shown, route] of [
      [
        "Contract",
        "raw message contract",
        `0x${contract}`,
        chain === "neo_x" ? "address" : "contract/neo3/mainnet",
      ],
      [
        "Transaction",
        "raw message transaction hash",
        `0x${n3Hash}`,
        chain === "neo_x" ? "tx" : "transaction/neo3/mainnet",
      ],
    ] as const) {
      const value = field(dialog, /^Raw message$/, labelText);
      expect(within(value).getByText(shown)).toBeInTheDocument();
      await user.click(within(value).getByRole("button", { name: `Copy ${name}` }));
      expect(copy).toHaveBeenLastCalledWith(shown);
      const link = await within(value).findByRole("link", {
        name: `View ${name} on ${label} explorer`,
      });
      expect(link).toHaveAttribute("href", `${host}/${route}/${shown}`);
    }
    copy.mockRestore();
  }
);

test("provenance from an unknown chain is prefixed and copyable without a link", async () => {
  const { user } = render({
    ...recordedRawMessageNeoX,
    message: {
      ...recordedRawMessageNeoX.message,
      raw_evidence: {
        ...recordedRawMessageNeoX.message!.raw_evidence,
        chain: "other",
        tx_hash: n3Hash,
      },
    },
  });
  const dialog = await openDrawer(user);
  const value = field(dialog, /^Raw message$/, "Transaction");
  expect(within(value).getByText(`0x${n3Hash}`)).toBeInTheDocument();
  const copy = jest.spyOn(navigator.clipboard, "writeText");
  await user.click(
    within(value).getByRole("button", { name: "Copy raw message transaction hash" })
  );
  expect(copy).toHaveBeenLastCalledWith(`0x${n3Hash}`);
  copy.mockRestore();
  expect(within(value).queryByRole("link")).not.toBeInTheDocument();
});

test("missing and malformed hashes are never prefixed or linked", async () => {
  const { user } = render({
    ...detailOperation,
    bridge_type: "native",
    amount: "5",
    from_address: n3Hash160,
    source_tx_hash: " 0x ",
    dest_tx_hash: "request-42",
  });
  const table = screen.getByRole("table");
  expect(within(table).queryByRole("link")).not.toBeInTheDocument();
  expect(within(table).getByText("—")).toBeInTheDocument();
  expect(within(table).getByTitle("request-42")).toHaveTextContent("request-42");
  const dialog = await openDrawer(user);
  expect(field(dialog, /^Source ·/, "Transaction")).toHaveTextContent(/^Unavailable$/);
  // An N3 Hash160 account shows one 0x prefix; its link goes to the Base58 address.
  const sender = field(dialog, /^Source ·/, "Sender");
  expect(within(sender).getByText(`0x${n3Hash160}`, { selector: "code" })).toBeInTheDocument();
  expect(
    await within(sender).findByRole("link", { name: "View sender address on Neo N3 explorer" })
  ).toHaveAttribute(
    "href",
    "https://dora.coz.io/address/neo3/mainnet/NUs7KAx61ugfv9ZxsuQLEEJ9CZSc5tdsoU"
  );
  const destination = field(dialog, /^Destination ·/, "Transaction");
  expect(within(destination).getByText("request-42")).toBeInTheDocument();
  expect(within(destination).getByText("Explorer link unavailable")).toBeInTheDocument();
  expect(within(dialog).queryByText(/0xrequest-42/)).not.toBeInTheDocument();
});

test("prefix and digit case differences still name one transaction", async () => {
  const { user } = render({
    ...detailOperation,
    bridge_type: "token",
    settlementStatus: "settled",
    settlement_tx_hash: `0x${xHash.toLowerCase()}`,
    executionStatus: "executed",
    execution_tx_hash: xHash,
    lifecycle: {
      coverage: { chain: "neo_x", proven: false },
      claim: { chain: "neo_x", kind: "event", tx_hash: `0X${xHash.toLowerCase()}` },
    },
  });
  const dialog = await openDrawer(user);
  expect(within(dialog).getByText("Claim transaction", { selector: "dt" })).toBeInTheDocument();
  expect(within(dialog).getByText("Same transaction as the relay.")).toBeInTheDocument();
});
