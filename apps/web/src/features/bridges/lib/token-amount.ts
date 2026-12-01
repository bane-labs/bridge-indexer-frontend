import type { BackendAmountFormat } from "../types/backend-api";

export type TokenAmount =
  | { kind: "missing" }
  /** Decimal value per the backend's amount_format; `raw` is the reported integer. */
  | { kind: "decimal"; text: string; raw: string; decimals: number }
  /** Shown exactly as reported: no amount_format, or values it cannot apply to. */
  | { kind: "raw"; text: string };

// ERC-20 decimals are a uint8; larger values are malformed and would pad megabytes of zeros.
const MAX_DECIMALS = 255;

function isDigitCount(value: number | undefined): value is number {
  return (
    typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= MAX_DECIMALS
  );
}

/**
 * Format a raw bridge amount (a base-10 integer string) with the backend's amount_format.
 * With display_precision: exactly that many fractional digits, rounded half up.
 * Without it: the exact value with trailing fractional zeros trimmed.
 * Digits are placed as text, so amounts beyond Number's safe range stay exact.
 */
export function formatTokenAmount(
  amount: string | undefined,
  format: BackendAmountFormat | undefined
): TokenAmount {
  if (!amount) return { kind: "missing" };
  const decimals = format?.amount_decimals;
  const precision = format?.display_precision;
  if (
    !/^\d+$/.test(amount) ||
    !isDigitCount(decimals) ||
    (precision !== undefined && !isDigitCount(precision))
  ) {
    return { kind: "raw", text: amount };
  }

  const padded = amount.padStart(decimals + 1, "0");
  let whole = padded.slice(0, padded.length - decimals);
  let fraction = padded.slice(padded.length - decimals);

  if (precision === undefined) {
    fraction = fraction.replace(/0+$/, "");
  } else if (precision >= decimals) {
    fraction = fraction.padEnd(precision, "0");
  } else {
    const kept = fraction.slice(0, precision);
    // Half up: the first dropped digit alone decides, since amounts are non-negative.
    if (fraction.charAt(precision) >= "5") {
      const rounded = (BigInt(whole + kept) + 1n).toString().padStart(precision + 1, "0");
      whole = rounded.slice(0, rounded.length - precision);
      fraction = rounded.slice(rounded.length - precision);
    } else {
      fraction = kept;
    }
  }

  const grouped = BigInt(whole).toLocaleString("en-US");
  return {
    kind: "decimal",
    text: fraction ? `${grouped}.${fraction}` : grouped,
    raw: amount,
    decimals,
  };
}
