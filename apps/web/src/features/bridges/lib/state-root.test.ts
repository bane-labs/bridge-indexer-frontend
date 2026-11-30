import { formatStateRoot, isStateRoot, stateRootsEqual } from "./state-root";

test.each(["001122aabb", "0x001122AABB", "0X001122AABB", " 0x001122aabb\n", "\t001122AABB "])(
  "formats %j without changing byte order or dropping leading zeros",
  (root) => {
    expect(formatStateRoot(root)).toBe("0x001122aabb");
    expect(stateRootsEqual(root, "0x001122aabb")).toBe(true);
  }
);

test.each([undefined, "", "  ", "0x", "0X", " 0x\n"])(
  "missing or prefix-only root %j is unavailable and never equal",
  (root) => {
    expect(formatStateRoot(root)).toBeUndefined();
    expect(isStateRoot(root)).toBe(false);
    expect(stateRootsEqual(root, root)).toBe(false);
  }
);

test.each(["0xzz", "0xabc", "abc", "0x0x00", "00 11", "0x00112g"])(
  "identical malformed root %j is shown as reported and never equal",
  (root) => {
    expect(formatStateRoot(` ${root}\n`)).toBe(root);
    expect(isStateRoot(root)).toBe(false);
    expect(stateRootsEqual(root, root)).toBe(false);
  }
);

test("does not normalize malformed text into a match", () => {
  expect(stateRootsEqual("0xzz", "zz")).toBe(false);
  expect(stateRootsEqual("0xabc", "abc")).toBe(false);
});

test("compares bytes in order", () => {
  expect(stateRootsEqual("0x00112233", "33221100")).toBe(false);
  expect(stateRootsEqual("0x00112233", "112233")).toBe(false);
});
