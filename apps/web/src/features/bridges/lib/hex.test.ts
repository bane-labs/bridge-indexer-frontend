import { formatHex, prefixedHex } from "./hex";

const digits = "00" + "ab".repeat(31);

test.each([digits, `0x${digits}`, `0X${digits}`, ` 0x${digits}\n`, `\t${digits} `])(
  "%j gets exactly one lowercase 0x prefix with byte order and leading zeros kept",
  (value) => {
    expect(formatHex(value)).toBe(`0x${digits}`);
    expect(prefixedHex(value)).toBe(`0x${digits}`);
  }
);

test("keeps digit case, such as a Neo X checksum address", () => {
  const contract = "0xc28736dc83f4fd43d6fb832Fd93c3eE7bB26828f"; // gitleaks:allow (public token contract)
  expect(formatHex(contract)).toBe(contract);
  expect(formatHex(contract.slice(2))).toBe(contract);
});

test.each([undefined, "", "  ", "0x", "0X", " 0x\n"])("missing value %j stays missing", (value) => {
  expect(formatHex(value)).toBeUndefined();
  expect(prefixedHex(value)).toBeUndefined();
});

test.each([
  "0xrequest",
  "abc",
  "0x0xab",
  "00 11",
  "Unavailable",
  "Nf5VoXhHy9Ce6SeTovaVUZBUrnL3HNGtSK",
])("malformed or non-hex text %j is shown as reported without a prefix", (value) => {
  expect(formatHex(` ${value} `)).toBe(value);
  expect(prefixedHex(value)).toBeUndefined();
});
