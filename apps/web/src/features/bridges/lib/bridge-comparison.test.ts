import { deriveComparisonSummary } from "./bridge-comparison";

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
