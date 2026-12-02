import { compareDirectionalSides, deriveComparisonSummary } from "./bridge-comparison";

test.each([
  [{ nonce: 1 }, { nonce: 1 }],
  [{ nonce: 1, root: "0xaa" }, { nonce: 1 }],
  [{ nonce: 1 }, { nonce: 1, root: "0xbb" }],
])("missing roots leave comparison unavailable", (source, destination) => {
  expect(deriveComparisonSummary(source, destination)).toBe("unavailable");
});

test.each([
  ["0x8f88664922df", "8F88664922DF", "nonce_and_root_match"],
  ["8f88664922df", "0X8F88664922DF", "nonce_and_root_match"],
  [" 0x8F88664922DF\n", "8f88664922df", "nonce_and_root_match"],
  ["0x00112233", "33221100", "root_mismatch"],
  ["0x00112233", "00112234", "root_mismatch"],
])("compares root bytes without reversing them", (source, destination, expected) => {
  expect(deriveComparisonSummary({ nonce: 1, root: source }, { nonce: 1, root: destination })).toBe(
    expected
  );
});

test.each([
  ["0x", "0x"],
  [" 0x ", "0X"],
  ["0xzz", "0xzz"],
  ["0xabc", "0xabc"],
  ["0xzz", "0x8f88664922df"],
])(
  "prefix-only or malformed roots %j and %j leave comparison unavailable",
  (source, destination) => {
    expect(
      deriveComparisonSummary({ nonce: 1, root: source }, { nonce: 1, root: destination })
    ).toBe("unavailable");
  }
);

const root = (byte: string) => `0x${byte.repeat(32)}`;

describe("compareDirectionalSides", () => {
  test.each([
    ["equal nonces, backend synced", 5, 5, true, { kind: "equal", synced: true }],
    ["equal nonces, backend not synced", 5, 5, false, { kind: "equal", synced: false }],
    ["destination behind", 7, 5, true, { kind: "destination_behind", by: 2 }],
    ["destination ahead", 5, 7, false, { kind: "destination_ahead", by: 2 }],
    ["missing source nonce", undefined, 5, true, { kind: "unavailable" }],
    ["missing destination nonce", 5, undefined, true, { kind: "unavailable" }],
    ["negative nonce", -1, 5, true, { kind: "unavailable" }],
    ["fractional nonce", 1.5, 5, true, { kind: "unavailable" }],
    ["zero on both sides", 0, 0, false, { kind: "equal", synced: false }],
  ] as const)("%s", (_name, src, dst, synced, nonce) => {
    expect(
      compareDirectionalSides(
        { nonce: src, root: root("aa") },
        { nonce: dst, root: root("aa") },
        synced
      ).nonce
    ).toEqual(nonce);
  });

  test.each([
    ["equal nonces, matching roots", 5, 5, root("aa"), root("AA"), "match"],
    ["equal nonces, differing roots", 5, 5, root("aa"), root("bb"), "mismatch"],
    ["different nonces, differing roots", 7, 5, root("aa"), root("bb"), "different_checkpoints"],
    ["different nonces, matching roots", 7, 5, root("aa"), root("aa"), "different_checkpoints"],
    ["equal nonces, missing root", 5, 5, undefined, root("aa"), "unavailable"],
    ["equal nonces, malformed roots", 5, 5, "0xzz", "0xzz", "unavailable"],
    ["missing nonce, matching roots", undefined, 5, root("aa"), root("aa"), "unavailable"],
  ] as const)("%s", (_name, src, dst, srcRoot, dstRoot, expected) => {
    expect(
      compareDirectionalSides({ nonce: src, root: srcRoot }, { nonce: dst, root: dstRoot }, true)
        .root
    ).toBe(expected);
  });
});
