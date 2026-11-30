import { notFound } from "next/navigation";

import { serverEnv } from "@/env";
import { BridgeHistoryClient } from "@/features/bridges/components/bridge-history-client";
import { IndexerNotice } from "@/features/bridges/components/indexer-notice";
import { parseBridgeSlug, parseDirectionSlug } from "@/features/bridges/lib/bridge-slugs";

import type { BridgeDirectionSlug } from "@/features/bridges/lib/bridge-slugs";
import type { Metadata } from "next";

interface BridgeDirectionPageProps {
  params: Promise<{ bridgeSlug: string; direction: string }>;
}

// Render per request so the build never captures INDEXER_MAINTENANCE; the running server's
// value (read at process start) decides.
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: BridgeDirectionPageProps): Promise<Metadata> {
  const { bridgeSlug, direction } = await params;
  return {
    title: `Bridge Detail — ${bridgeSlug} (${direction})`,
    description: `Sync state and operation history for the ${bridgeSlug} bridge (${direction}).`,
  };
}

export default async function BridgeDirectionPage({ params }: BridgeDirectionPageProps) {
  const { bridgeSlug, direction } = await params;

  if (!parseBridgeSlug(bridgeSlug) || !parseDirectionSlug(direction)) {
    notFound();
  }

  return (
    <main className="flex-1">
      <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {/* The client view, and with it every indexer request and poll, never mounts. */}
        {serverEnv.INDEXER_MAINTENANCE === true ? (
          <IndexerNotice kind="maintenance" />
        ) : (
          <BridgeHistoryClient slug={bridgeSlug} direction={direction as BridgeDirectionSlug} />
        )}
      </div>
    </main>
  );
}
