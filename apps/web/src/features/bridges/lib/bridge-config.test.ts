import { formatConfigAmount, formatExecutionWindow, selectConfigPair } from "./bridge-config";

import type { BackendTokenPair } from "../types/backend-api";

const gas = { chain: "neo_n3", kind: "nep17", contract: "0xd2a4", symbol: "GAS" } as const;

test.each([
  [
    { raw: "1000000", asset: gas, decimals: 8 },
    { kind: "decimal", text: "0.01" },
  ],
  // Beyond Number's safe range, still exact.
  [
    { raw: "123456789012345678901234567", asset: gas, decimals: 18 },
    { kind: "decimal", text: "123,456,789.012345678901234567" },
  ],
  [{ raw: "1000000", asset: { ...gas, symbol: null }, decimals: null }, { kind: "raw" }],
  [
    { raw: "12x", asset: gas, decimals: 8 },
    { kind: "raw", raw: "12x" },
  ],
])("formats %j", (amount, expected) => {
  expect(formatConfigAmount(amount)).toMatchObject(expected);
});

test("an unknown symbol names the asset by its contract, never a guess", () => {
  expect(formatConfigAmount({ raw: "5", asset: { ...gas, symbol: null }, decimals: 0 })).toEqual({
    kind: "decimal",
    text: "5",
    raw: "5",
    asset: "token 0xd2a4",
  });
  expect(formatConfigAmount(undefined)).toEqual({ kind: "missing" });
});

test.each([
  [{ value: "1209600000", unit: "milliseconds" }, "14 days", "1,209,600,000 ms"],
  [{ value: "604800", unit: "seconds" }, "7 days", "604,800 s"],
  [{ value: "90061", unit: "seconds" }, "1 day 1 hour 1 minute 1 second", "90,061 s"],
  [{ value: "1500", unit: "milliseconds" }, undefined, "1,500 ms"],
  [
    { value: "99999999999999999999999", unit: "seconds" },
    expect.stringMatching(/^1,157,407,407,407,407,407 days 9 hours/),
    expect.any(String),
  ],
  [{ value: "abc", unit: "seconds" }, undefined, "abc"],
] as const)("execution window %j", (window, duration, exact) => {
  expect(formatExecutionWindow(window)).toEqual({ duration, exact });
});

const pair = (n3: string | null, x: string | null): BackendTokenPair => ({
  neo_n3_token: n3,
  neo_x_token: x,
  consistency: "unknown",
});

test("selects the exact pair by both tokens, whatever the prefix or digit case", () => {
  const exact = pair("0xaaaa", "0xBBbb");
  const pairs = [pair("0xaaaa", "0xcccc"), exact, pair("0xdddd", "0xbbbb")];
  expect(selectConfigPair(pairs, "aaaa:bbbb")).toEqual({ pair: exact, partial: false });
  expect(selectConfigPair(pairs, "aaaa:eeee")).toBeUndefined();
  expect(selectConfigPair(pairs, undefined)).toBeUndefined();
});

test("a pair whose other token is unknown matches only on its known token, and only if unique", () => {
  const partial = pair("0xaaaa", null);
  expect(selectConfigPair([partial], "aaaa:bbbb")).toEqual({ pair: partial, partial: true });
  expect(selectConfigPair([partial, pair(null, "0xbbbb")], "aaaa:bbbb")).toBeUndefined();
  expect(selectConfigPair([pair(null, "0xcccc")], "aaaa:bbbb")).toBeUndefined();
  // B's side names another N3 token: the unread (A, ?) pair is not taken as (A, B).
  expect(selectConfigPair([partial, pair("0xcccc", "0xbbbb")], "aaaa:bbbb")).toBeUndefined();
});
