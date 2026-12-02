/** Hex digits with an optional 0x prefix; whole bytes are checked separately. */
const HEX = /^(?:0x)?([0-9a-f]+)$/i;

/**
 * Whole-byte hex with exactly one lowercase 0x prefix, or undefined when not hex.
 * Digits keep their order and case (Neo X checksum casing), including leading zeros.
 */
export function prefixedHex(value: string | undefined): string | undefined {
  const digits = value === undefined ? undefined : HEX.exec(value.trim())?.[1];
  return digits === undefined || digits.length % 2 !== 0 ? undefined : `0x${digits}`;
}

/** Whether two values are the same hex bytes, whatever their prefix or digit case. */
export function sameHex(first: string | null | undefined, second: string | null | undefined) {
  const canonical = prefixedHex(first ?? undefined)?.toLowerCase();
  return canonical !== undefined && canonical === prefixedHex(second ?? undefined)?.toLowerCase();
}

/**
 * Display form of a hash, contract or hex account on either chain: prefixed hex, or other text
 * (an N3 Base58 address, malformed values) as reported. Empty values and a bare prefix are missing.
 * Not for payloads such as message bytes, encoded results or base64 data.
 */
export function formatHex(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed || /^0x$/i.test(trimmed)) return undefined;
  return prefixedHex(trimmed) ?? trimmed;
}

/**
 * A missing address or hash, or a placeholder the backend writes in its place ("unknown" for an
 * N3 message's from_address). Exact values only: text that merely contains the word is real data.
 */
export function isMissingIdentifier(value: string | null | undefined): boolean {
  const trimmed = value?.trim();
  return !trimmed || trimmed.toLowerCase() === "unknown";
}
