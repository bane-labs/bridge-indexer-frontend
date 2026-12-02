import { sameHex } from "./hex";
import { formatTokenAmount } from "./token-amount";

import type {
  BackendConfigAmount,
  BackendExecutionWindow,
  BackendTokenPair,
} from "../types/backend-api";

/**
 * The configuration pair for an exact token pair ("n3hex:neoxhex", see getTokenPairId).
 * Exact identity only, never a symbol. A pair whose other token the backend does not know yet
 * matches on the known token alone, when exactly one such pair exists and no other pair lists
 * the page's other token.
 */
export function selectConfigPair(
  pairs: BackendTokenPair[] | undefined,
  tokenPairId: string | undefined
): { pair: BackendTokenPair; partial: boolean } | undefined {
  const [n3, neoX] = tokenPairId?.split(":") ?? [];
  if (!n3 || !neoX || !pairs) return undefined;
  const exact = pairs.find((p) => sameHex(p.neo_n3_token, n3) && sameHex(p.neo_x_token, neoX));
  if (exact) return { pair: exact, partial: false };
  // Not when the unknown token is the other token of a pair that names a different counterpart.
  const partial = pairs.filter(
    (p) =>
      (sameHex(p.neo_n3_token, n3) &&
        !p.neo_x_token &&
        !pairs.some((other) => sameHex(other.neo_x_token, neoX))) ||
      (!p.neo_n3_token &&
        sameHex(p.neo_x_token, neoX) &&
        !pairs.some((other) => sameHex(other.neo_n3_token, n3)))
  );
  const [only] = partial;
  return partial.length === 1 && only ? { pair: only, partial: true } : undefined;
}

export type ConfigAmount =
  | { kind: "missing" }
  /** `text` is the decimal value; `raw` the stored integer. */
  | { kind: "decimal"; text: string; raw: string; asset: string }
  /** Decimals unknown or malformed: the stored integer as reported. */
  | { kind: "raw"; raw: string; asset: string };

/** Display name of an amount's asset: its symbol, else its contract; never a guess. */
export function assetName(amount: BackendConfigAmount): string {
  const asset = amount.asset;
  if (asset?.symbol) return asset.symbol;
  if (asset?.kind === "native_coin") return "native coin";
  return asset?.contract ? `token ${asset.contract}` : "unknown asset";
}

/** An amount from its exact integer and reported decimals, without Number conversion. */
export function formatConfigAmount(amount: BackendConfigAmount | null | undefined): ConfigAmount {
  if (!amount?.raw) return { kind: "missing" };
  const asset = assetName(amount);
  const formatted =
    amount.decimals === null || amount.decimals === undefined
      ? undefined
      : formatTokenAmount(amount.raw, { amount_decimals: amount.decimals });
  return formatted?.kind === "decimal"
    ? { kind: "decimal", text: formatted.text, raw: amount.raw, asset }
    : { kind: "raw", raw: amount.raw, asset };
}

const UNITS: [bigint, string][] = [
  [86400n, "day"],
  [3600n, "hour"],
  [60n, "minute"],
  [1n, "second"],
];

/**
 * A contract's execution window as a duration ("14 days") plus the exact value in its unit
 * ("1,209,600,000 ms"). Sub-second remainders and malformed values keep the exact value only.
 */
export function formatExecutionWindow(window: BackendExecutionWindow | null | undefined): {
  duration?: string;
  exact?: string;
} {
  const value = window?.value;
  if (
    !value ||
    !/^\d+$/.test(value) ||
    (window.unit !== "seconds" && window.unit !== "milliseconds")
  )
    return { exact: value };
  const raw = BigInt(value);
  const exact = `${raw.toLocaleString("en-US")} ${window.unit === "seconds" ? "s" : "ms"}`;
  if (window.unit === "milliseconds" && raw % 1000n !== 0n) return { exact };
  let seconds = window.unit === "seconds" ? raw : raw / 1000n;
  if (seconds === 0n) return { duration: "0 seconds", exact };
  const parts: string[] = [];
  for (const [size, name] of UNITS) {
    const count = seconds / size;
    seconds %= size;
    if (count > 0n)
      parts.push(`${count.toLocaleString("en-US")} ${name}${count === 1n ? "" : "s"}`);
  }
  return { duration: parts.join(" "), exact };
}
