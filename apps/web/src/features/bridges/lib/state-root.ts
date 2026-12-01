import { formatHex, prefixedHex } from "./hex";

/** Root bytes use the same order on both chains; never reverse them as an N3 address. */
function canonicalStateRoot(root: string | undefined): string | undefined {
  return prefixedHex(root)?.toLowerCase();
}

/** Valid roots become lowercase 0x hex; malformed text stays visible as reported. */
export function formatStateRoot(root: string | undefined): string | undefined {
  return canonicalStateRoot(root) ?? formatHex(root);
}

export function isStateRoot(root: string | undefined): boolean {
  return canonicalStateRoot(root) !== undefined;
}

/** Only two valid roots with the same bytes are equal; missing or malformed roots never are. */
export function stateRootsEqual(first: string | undefined, second: string | undefined): boolean {
  const canonical = canonicalStateRoot(first);
  return canonical !== undefined && canonical === canonicalStateRoot(second);
}
