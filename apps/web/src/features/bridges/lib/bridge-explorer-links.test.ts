import { webcrypto } from "node:crypto";

import {
  getExplorerAddressUrl,
  getExplorerContractUrl,
  getExplorerTxUrl,
} from "./bridge-explorer-links";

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

test("normalizes backend address hashes for the corresponding account explorer", async () => {
  const hash = ["d237b0efebfde5963339", "4c6ef04485c241ab2e62"].join("");
  expect(await getExplorerAddressUrl("neo_n3", hash)).toBe(
    "https://dora.coz.io/address/neo3/mainnet/NUs7KAx61ugfv9ZxsuQLEEJ9CZSc5tdsoU"
  );
  expect(await getExplorerAddressUrl("neo_x", "a".repeat(40))).toBe(
    `https://xexplorer.neo.org/address/0x${"a".repeat(40)}`
  );
});

test.each([
  // Published contract addresses: the hash in display order maps to the known Base58 address.
  ["GAS", "d2a4cff31913016155e38e474a2c06d08be276cf", "NepwUjd9GhqgNkrfXaxj9mmsFhFzGoFuWM"],
  ["NEO", "0xef4073a0f2b305a38ec4050e4d3d28bc40ea63f5", "NiHURyS83nX2mpxtA7xq84cGxVbHojj5Wc"],
])("an N3 hash in display order links to its account: %s", async (_name, hash, address) => {
  expect(await getExplorerAddressUrl("neo_n3", hash)).toBe(
    `https://dora.coz.io/address/neo3/mainnet/${address}`
  );
});

test("rejects unrecognized addresses and contracts rather than constructing a bad link", async () => {
  expect(await getExplorerAddressUrl("neo_n3", "not-a-hash")).toBeUndefined();
  expect(
    await getExplorerAddressUrl("neo_x", "Nf5VoXhHy9Ce6SeTovaVUZBUrnL3HNGtSK")
  ).toBeUndefined();
  expect(getExplorerContractUrl("neo_n3", "invalid-contract")).toBeUndefined();
  expect(getExplorerContractUrl("neo_n3", "b".repeat(40))).toBe(
    `https://dora.coz.io/contract/neo3/mainnet/0x${"b".repeat(40)}`
  );
});

test.each([
  ["neo_n3", "https://dora.coz.io/transaction/neo3/mainnet"],
  ["neo_x", "https://xexplorer.neo.org/tx"],
] as const)("%s transaction links carry exactly one 0x prefix", (chain, route) => {
  const hash = "00" + "Ab".repeat(31);
  for (const value of [hash, `0x${hash}`, `0X${hash}`, ` 0x${hash} `]) {
    expect(getExplorerTxUrl(chain, value)).toBe(`${route}/0x${hash}`);
  }
  expect(getExplorerTxUrl(chain, "0xrequest")).toBeUndefined();
  expect(getExplorerTxUrl(chain, "0x")).toBeUndefined();
  expect(getExplorerTxUrl(chain, "0x0xab")).toBeUndefined();
  // Whole bytes but not a 32-byte hash: no dead explorer page.
  expect(getExplorerTxUrl(chain, "abcd")).toBeUndefined();
  expect(getExplorerTxUrl(chain, `${hash}00`)).toBeUndefined();
});

test("contract links accept either prefix case and keep chain-specific routes", () => {
  const contract = "0" + "B".repeat(39);
  expect(getExplorerContractUrl("neo_n3", `0X${contract}`)).toBe(
    `https://dora.coz.io/contract/neo3/mainnet/0x${contract}`
  );
  expect(getExplorerContractUrl("neo_x", contract)).toBe(
    `https://xexplorer.neo.org/address/0x${contract}`
  );
  expect(getExplorerContractUrl("neo_x", `0x0x${contract.slice(2)}`)).toBeUndefined();
});
