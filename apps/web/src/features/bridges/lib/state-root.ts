/** Hex digits with an optional 0x prefix; whole bytes are checked separately. */
const STATE_ROOT = /^(?:0x)?([0-9a-f]+)$/i;

/** Root bytes use the same order on both chains; never reverse them as an N3 address. */
function canonicalStateRoot(root: string | undefined): string | undefined {
  const hex = root === undefined ? undefined : STATE_ROOT.exec(root.trim())?.[1];
  return hex === undefined || hex.length % 2 !== 0 ? undefined : `0x${hex.toLowerCase()}`;
}

/** Valid roots become lowercase 0x hex; malformed text stays visible as reported. */
export function formatStateRoot(root: string | undefined): string | undefined {
  const trimmed = root?.trim();
  // A bare prefix carries no root bytes, so it is a missing root.
  if (!trimmed || /^0x$/i.test(trimmed)) return undefined;
  return canonicalStateRoot(trimmed) ?? trimmed;
}

export function isStateRoot(root: string | undefined): boolean {
  return canonicalStateRoot(root) !== undefined;
}

/** Only two valid roots with the same bytes are equal; missing or malformed roots never are. */
export function stateRootsEqual(first: string | undefined, second: string | undefined): boolean {
  const canonical = canonicalStateRoot(first);
  return canonical !== undefined && canonical === canonicalStateRoot(second);
}
