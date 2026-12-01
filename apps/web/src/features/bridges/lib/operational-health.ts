import type {
  BackendHealthResponse,
  BackendLegacyHealth,
  BackendOperationalHealth,
} from "../types/backend-api";
import type { BridgeDashboardSummary } from "../types/bridge";

const OPERATIONAL_STATUSES: readonly unknown[] = [
  "healthy",
  "degraded",
  "unhealthy",
  "paused",
  "unknown",
];
const LEGACY_STATUSES: readonly unknown[] = ["healthy", "degraded", "unhealthy"];

/** v1 responses always carry these fields, alongside the deprecated pre-v1 ones during rollout. */
function isOperational(response: BackendHealthResponse): response is BackendOperationalHealth {
  return (
    response.apiVersion === "v1" &&
    OPERATIONAL_STATUSES.includes(response.overallStatus) &&
    (typeof response.checkedAt === "string" || response.checkedAt === null) &&
    typeof response.summary === "string" &&
    typeof response.issueCount === "number" &&
    Array.isArray(response.issues) &&
    Array.isArray(response.bridges) &&
    typeof response.chains === "object" &&
    response.chains !== null
  );
}

/** A genuinely older backend: no operational fields at all, only the pre-v1 status and pauses. */
function isLegacy(response: BackendHealthResponse): response is BackendLegacyHealth {
  return (
    !("apiVersion" in response) &&
    !("overallStatus" in response) &&
    LEGACY_STATUSES.includes(response.status) &&
    Array.isArray(response.bridges) &&
    response.bridges.every(
      (bridge) =>
        typeof bridge.bridge_type === "string" &&
        typeof bridge.deposits_paused === "boolean" &&
        typeof bridge.withdrawals_paused === "boolean"
    )
  );
}

/**
 * Classify a GET /health result. The operational response wins whenever its fields identify it,
 * even though it also carries the deprecated `status`; anything else that is not a pre-v1
 * response is unrecognized rather than read as legacy.
 */
export function getOperationalHealth(
  response: BackendHealthResponse | undefined
): NonNullable<BridgeDashboardSummary["health"]> {
  if (response === undefined) return "failed";
  if (typeof response !== "object" || response === null) return "unavailable";
  if (isOperational(response)) return response;
  if (isLegacy(response)) return response;
  return "unavailable";
}
