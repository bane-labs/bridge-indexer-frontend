"use client";

import { useBridgeHistory } from "../hooks/use-bridge-history";

import { BridgeDetailView } from "./bridge-detail-view";
import { BridgeHistoryError } from "./bridge-history-error";
import { BridgeHistorySkeleton } from "./bridge-history-skeleton";

import type { BridgeDirectionSlug } from "../lib/bridge-slugs";

interface BridgeHistoryClientProps {
  slug: string;
  direction: BridgeDirectionSlug;
}

export function BridgeHistoryClient({ slug, direction }: BridgeHistoryClientProps) {
  const { data, isLoading } = useBridgeHistory(slug, direction);

  if (isLoading) {
    return <BridgeHistorySkeleton />;
  }

  if (!data) {
    return <BridgeHistoryError />;
  }

  // Pass the per-section loading and error flags so a failed section never reads as empty.
  return <BridgeDetailView {...data} />;
}
