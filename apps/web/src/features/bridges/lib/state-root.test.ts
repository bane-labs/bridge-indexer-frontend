import { formatStateRoot, stateRootsEqual } from "./state-root";

test.each(["001122aabb", "0x001122AABB", "0X001122AABB"])(
  "formats %s without changing byte order or dropping leading zeros",
  (root) => expect(formatStateRoot(root)).toBe("0x001122aabb")
);

test.each([undefined, "", "  "])("missing roots cannot establish equality", (root) => {
  expect(formatStateRoot(root)).toBeUndefined();
  expect(stateRootsEqual(root, root)).toBe(false);
});

test("does not normalize malformed text into a match", () => {
  expect(stateRootsEqual("0xzz", "zz")).toBe(false);
  expect(stateRootsEqual("0xabc", "abc")).toBe(false);
});
