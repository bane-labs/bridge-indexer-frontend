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
  ["0x00112233", "33221100", "root_mismatch"],
  ["0x00112233", "00112234", "root_mismatch"],
])("compares root bytes without reversing them", (source, destination, expected) => {
  expect(deriveComparisonSummary({ nonce: 1, root: source }, { nonce: 1, root: destination })).toBe(
    expected
  );
});
