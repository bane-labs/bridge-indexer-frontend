import { getProblematicRows, sortDashboardRows, toBridgeInstanceRows } from "./bridge-instance";
import { mapSyncInstancesToStatuses } from "./sync-instance-mapper";

import type { BackendDirectionalInstanceSync } from "../types/backend-api";

const root = `0x${"aa".repeat(32)}`;

function instance(
  family: BackendDirectionalInstanceSync["bridge_type"],
  src: "neo_n3" | "neo_x",
  extra: Partial<BackendDirectionalInstanceSync> = {}
): BackendDirectionalInstanceSync {
  return {
    id: `${family}|${src}|${extra.src_token ?? ""}`,
    bridge_type: family,
    src_chain: src,
    dst_chain: src === "neo_n3" ? "neo_x" : "neo_n3",
    status: "synced",
    reason: "SYNCED",
    src_nonce: 5,
    dst_nonce: 5,
    delta_nonce: 0,
    src_root: root,
    dst_root: root,
    ...extra,
  };
}

/** A token pair in one direction: N3 token `n3`, Neo X token `x`, both 20 bytes. */
function token(src: "neo_n3" | "neo_x", symbol: string, n3: string, x: string) {
  const [srcToken, dstToken] = src === "neo_n3" ? [n3, x] : [x, n3];
  return instance("token", src, {
    src_token: `0x${srcToken.repeat(20)}`,
    dst_token: `0x${dstToken.repeat(20)}`,
    src_token_symbol: symbol,
  });
}

const order = (instances: BackendDirectionalInstanceSync[]) =>
  sortDashboardRows(toBridgeInstanceRows(mapSyncInstancesToStatuses(instances))).map(
    (row) => `${row.assetLabel} ${row.directionLabel}`
  );

test("native, then tokens by symbol, then message; Neo N3 → Neo X first in each", () => {
  const shuffled = [
    instance("message", "neo_x"),
    token("neo_x", "NEO", "11", "22"),
    instance("native", "neo_x"),
    token("neo_n3", "ndmeme", "33", "44"),
    instance("message", "neo_n3"),
    token("neo_n3", "NEO", "11", "22"),
    instance("native", "neo_n3"),
    token("neo_x", "ndmeme", "33", "44"),
  ];
  expect(order(shuffled)).toEqual([
    "Native (GAS) Neo N3 → Neo X",
    "Native (GAS) Neo X → Neo N3",
    "ndmeme Neo N3 → Neo X",
    "ndmeme Neo X → Neo N3",
    "NEO Neo N3 → Neo X",
    "NEO Neo X → Neo N3",
    "Message Neo N3 → Neo X",
    "Message Neo X → Neo N3",
  ]);
  // The input order does not matter.
  expect(order([...shuffled].reverse())).toEqual(order(shuffled));
});

test("two pairs with the same symbol keep each pair's directions together", () => {
  const rows = sortDashboardRows(
    toBridgeInstanceRows(
      mapSyncInstancesToStatuses([
        token("neo_x", "USD", "55", "66"),
        token("neo_n3", "USD", "77", "88"),
        token("neo_n3", "USD", "55", "66"),
        token("neo_x", "USD", "77", "88"),
      ])
    )
  );
  expect(rows.map((r) => [r.slug, r.sourceChain])).toEqual([
    [
      "token-pair-5555555555555555555555555555555555555555-6666666666666666666666666666666666666666",
      "neo_n3",
    ],
    [
      "token-pair-5555555555555555555555555555555555555555-6666666666666666666666666666666666666666",
      "neo_x",
    ],
    [
      "token-pair-7777777777777777777777777777777777777777-8888888888888888888888888888888888888888",
      "neo_n3",
    ],
    [
      "token-pair-7777777777777777777777777777777777777777-8888888888888888888888888888888888888888",
      "neo_x",
    ],
  ]);
});

test("rows needing attention come first, in the Needs attention order, then the usual order", () => {
  const mismatch = {
    status: "root_mismatch" as const,
    reason: "ROOT_MISMATCH_AT_EQUAL_NONCE" as const,
  };
  const instances = [
    instance("native", "neo_n3"),
    instance("message", "neo_x", { ...mismatch, dst_nonce: 45, delta_nonce: 40 }),
    token("neo_x", "NEO", "11", "22"),
    token("neo_n3", "NEO", "11", "22"),
    instance("native", "neo_x", mismatch),
  ];
  const rows = toBridgeInstanceRows(mapSyncInstancesToStatuses(instances));
  // The larger lag first, exactly as Needs attention lists the same rows.
  expect(order(instances)).toEqual([
    "Message Neo X → Neo N3",
    "Native (GAS) Neo X → Neo N3",
    "Native (GAS) Neo N3 → Neo X",
    "NEO Neo N3 → Neo X",
    "NEO Neo X → Neo N3",
  ]);
  expect(sortDashboardRows(rows).slice(0, 2)).toEqual(getProblematicRows(rows));
});

test("pending and unknown rows are not moved to the top", () => {
  expect(
    order([
      instance("message", "neo_n3", {
        status: "source_ahead",
        reason: "SOURCE_NONCE_GREATER_THAN_DESTINATION",
        dst_nonce: 3,
        delta_nonce: 2,
      }),
      token("neo_n3", "NEO", "11", "22"),
      instance("native", "neo_n3"),
    ]).concat(
      order([
        instance("message", "neo_n3"),
        instance("native", "neo_x", { status: "unknown", reason: "MISSING_STATE" }),
        instance("native", "neo_n3"),
      ])
    )
  ).toEqual([
    "Native (GAS) Neo N3 → Neo X",
    "NEO Neo N3 → Neo X",
    "Message Neo N3 → Neo X",
    "Native (GAS) Neo N3 → Neo X",
    "Native (GAS) Neo X → Neo N3",
    "Message Neo N3 → Neo X",
  ]);
});

test("a pair whose directions carry different fallback labels still sorts together", () => {
  // No symbols: each direction falls back to its destination contract's hex (EEEEEE, 111111).
  const unnamed = (src: "neo_n3" | "neo_x") =>
    instance("token", src, {
      src_token: `0x${(src === "neo_n3" ? "11" : "ee").repeat(20)}`,
      dst_token: `0x${(src === "neo_n3" ? "ee" : "11").repeat(20)}`,
    });
  expect(
    order([
      unnamed("neo_x"),
      token("neo_x", "BBB", "33", "44"),
      unnamed("neo_n3"),
      token("neo_n3", "BBB", "33", "44"),
    ])
  ).toEqual([
    "BBB Neo N3 → Neo X",
    "BBB Neo X → Neo N3",
    "EEEEEE Neo N3 → Neo X",
    "111111 Neo X → Neo N3",
  ]);
});
