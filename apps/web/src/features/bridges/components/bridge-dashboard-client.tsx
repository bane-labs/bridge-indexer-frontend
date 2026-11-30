"use client";

import { useBridgeDashboard } from "../hooks/use-bridge-dashboard";

import { BridgeDashboardEmpty } from "./bridge-dashboard-empty";
import { IndexerNotice } from "./indexer-notice";
import { OperationalHealthSummary } from "./operational-health-summary";
import { OperatorDashboard } from "./operator-dashboard";
import { OperatorDashboardSkeleton } from "./operator-dashboard-skeleton";

export function BridgeDashboardClient() {
  const { data, isLoading, isError, isFetching, errorUpdateCount, refetch } = useBridgeDashboard();

  // No data and the core requests failed. A retry returns the query to pending, so keep the
  // notice (and keyboard focus) up through errorUpdateCount until a retry succeeds.
  if (!data && (isError || errorUpdateCount > 0)) {
    return (
      <IndexerNotice kind="unavailable" onRetry={() => void refetch()} retrying={isFetching} />
    );
  }

  if (isLoading || !data) {
    return <OperatorDashboardSkeleton />;
  }

  return (
    <>
      {/* A failed poll keeps the loaded dashboard; say it is no longer refreshing. */}
      {isError && (
        <p role="alert" className="mb-4 rounded-lg border p-4">
          Could not refresh bridge data. Showing the last loaded data.
        </p>
      )}
      <DashboardContent data={data} />
    </>
  );
}

function DashboardContent({
  data,
}: {
  data: NonNullable<ReturnType<typeof useBridgeDashboard>["data"]>;
}) {
  if (data.syncUnavailable) {
    return (
      <>
        <OperationalHealthSummary health={data.summary.health} />
        <p role="alert" className="rounded-lg border p-4">
          Could not load bridge sync state.
        </p>
      </>
    );
  }

  if (data.statuses.length === 0) {
    return (
      <>
        <OperationalHealthSummary health={data.summary.health} />
        <BridgeDashboardEmpty />
      </>
    );
  }

  return (
    <OperatorDashboard
      statuses={data.statuses}
      summary={data.summary}
      chainLiveness={data.chainLiveness}
    />
  );
}
