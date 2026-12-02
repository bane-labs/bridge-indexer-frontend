/**
 * Formatting utilities specific to the bridge history view.
 *
 * Re-exports or wraps shared formatters with history-specific defaults.
 */

import { formatTimestamp, shortenHash } from "./formatters";

/** Shorten a tx hash for table display: `0x1234…abcd`, 4 hex characters after the prefix and 4 at the end. */
export function shortenTxHash(hash: string): string {
  return shortenHash(hash, 6, 4);
}

/** Shorten a root hash for table display. */
export function shortenRoot(root: string): string {
  return shortenHash(root, 6, 4);
}

/** Format a settled timestamp for the history table. */
export function formatSettledTime(iso: string): string {
  return formatTimestamp(iso);
}

/** Local date (with year) and time (with its zone) of a timestamp, for a two-line cell. */
export function formatSettledParts(iso: string): { date: string; time: string } | undefined {
  const date = new Date(iso);
  if (isNaN(date.getTime())) return undefined;
  return {
    date: date.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" }),
    time: date.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
      timeZoneName: "short",
    }),
  };
}

/** Format a settled timestamp to an ISO date-only string for tooltips. */
export function formatSettledTooltip(iso: string): string {
  const date = new Date(iso);
  if (isNaN(date.getTime())) return iso;
  return date.toISOString();
}
