import { serverEnv } from "@/env";
import { BridgeDashboardClient } from "@/features/bridges/components/bridge-dashboard-client";
import { IndexerNotice } from "@/features/bridges/components/indexer-notice";

import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Bridge Operator Dashboard",
  description: "Monitor the health and sync status of all Neo bridge instances.",
};

// Render per request so the build never captures INDEXER_MAINTENANCE; the running server's
// value (read at process start) decides.
export const dynamic = "force-dynamic";

export default function HomePage() {
  return (
    <main className="flex-1">
      <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {/* The client view, and with it every indexer request and poll, never mounts. */}
        {serverEnv.INDEXER_MAINTENANCE === true ? (
          <IndexerNotice kind="maintenance" />
        ) : (
          <BridgeDashboardClient />
        )}
      </div>
    </main>
  );
}
