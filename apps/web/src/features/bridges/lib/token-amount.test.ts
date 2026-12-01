import { formatTokenAmount } from "./token-amount";

const decimal = (amount: string, amount_decimals: number, display_precision?: number) => {
  const result = formatTokenAmount(amount, { amount_decimals, display_precision });
  if (result.kind !== "decimal") throw new Error(`expected decimal, got ${result.kind}`);
  return result.text;
};

test.each([
  // GAS: 8 decimals, no display precision configured yet (backend #32).
  ["12340000000", 8, "123.4"],
  ["10000000000", 8, "100"],
  ["10000000", 8, "0.1"],
  ["5", 8, "0.00000005"],
  ["123456789", 8, "1.23456789"],
  // NDMEME: 8 decimals; the largest historical amount and values beyond Number's safe range.
  ["100000000000000", 8, "1,000,000"],
  ["9007199254740993", 8, "90,071,992.54740993"],
  ["123456789012345678901234567890", 8, "1,234,567,890,123,456,789,012.3456789"],
  // Zero and leading zeros stay exact.
  ["0", 8, "0"],
  ["0012340000000", 8, "123.4"],
])("without display precision %s @ %i decimals is the exact value %s", (amount, decimals, text) => {
  expect(decimal(amount, decimals)).toBe(text);
});

test.each([
  // NEO: indivisible, 0 decimals and 0 display digits.
  ["5", 0, 0, "5"],
  ["0", 0, 0, "0"],
  ["1000000", 0, 0, "1,000,000"],
  // Fixed digits keep trailing zeros, including for zero.
  ["12340000000", 8, 1, "123.4"],
  ["10000000000", 8, 1, "100.0"],
  ["0", 8, 1, "0.0"],
  ["12340000000", 8, 8, "123.40000000"],
  ["5", 0, 2, "5.00"],
  // Half up at the first dropped digit.
  ["5000000", 8, 1, "0.1"],
  ["4999999", 8, 1, "0.0"],
  ["12345", 8, 1, "0.0"],
  ["150000000", 8, 0, "2"],
  ["149999999", 8, 0, "1"],
  ["49999999", 8, 0, "0"],
  // Carries cross the decimal point, a grouping boundary, and Number's safe range.
  ["99950000000", 8, 1, "999.5"],
  ["99995000000", 8, 1, "1,000.0"],
  ["999999999999999999999999", 8, 1, "10,000,000,000,000,000.0"],
])(
  "display precision: %s @ %i decimals to %i digits is %s",
  (amount, decimals, precision, text) => {
    expect(decimal(amount, decimals, precision)).toBe(text);
  }
);

test.each([undefined, ""])("a missing amount %j stays missing, unlike zero", (amount) => {
  expect(formatTokenAmount(amount, { amount_decimals: 8 })).toEqual({ kind: "missing" });
  expect(formatTokenAmount(amount, undefined)).toEqual({ kind: "missing" });
});

test("legacy responses without amount_format keep the raw integer", () => {
  expect(formatTokenAmount("12340000000", undefined)).toEqual({
    kind: "raw",
    text: "12340000000",
  });
  expect(formatTokenAmount("0", undefined)).toEqual({ kind: "raw", text: "0" });
});

test.each([
  ["-5", { amount_decimals: 8 }],
  ["1.5", { amount_decimals: 8 }],
  ["1e3", { amount_decimals: 8 }],
  [" 5", { amount_decimals: 8 }],
  ["5", { amount_decimals: -1 }],
  ["5", { amount_decimals: 1.5 }],
  ["5", { amount_decimals: 256 }],
  ["5", { amount_decimals: Number.NaN }],
  ["5", { amount_decimals: 8, display_precision: -1 }],
  ["5", { amount_decimals: 8, display_precision: 256 }],
  ["5", {} as { amount_decimals: number }],
])("malformed amount %j or format %j is shown as reported", (amount, format) => {
  expect(formatTokenAmount(amount, format)).toEqual({ kind: "raw", text: amount });
});

test("the reported integer and decimals are kept for reference", () => {
  expect(formatTokenAmount("12340000000", { amount_decimals: 8, display_precision: 1 })).toEqual({
    kind: "decimal",
    text: "123.4",
    raw: "12340000000",
    decimals: 8,
  });
});
