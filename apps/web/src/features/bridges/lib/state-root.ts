/** Root bytes use the same order on both chains; never reverse them as an N3 address. */
export function formatStateRoot(root: string | undefined): string | undefined {
  if (!root?.trim()) return undefined;
  const hex = root.replace(/^0x/i, "");
  if (hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) return root;
  return `0x${hex.toLowerCase()}`;
}

export function stateRootsEqual(first: string | undefined, second: string | undefined): boolean {
  const normalized = formatStateRoot(first);
  return normalized !== undefined && normalized === formatStateRoot(second);
}
