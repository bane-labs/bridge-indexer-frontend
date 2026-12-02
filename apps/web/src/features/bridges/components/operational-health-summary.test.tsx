import { screen } from "@testing-library/react";

import { renderWithProviders as render } from "@/test";

import { getOperationalHealth, isStaleSnapshot, issueScope } from "../lib/operational-health";
import { OperationalHealthSummary } from "./operational-health-summary";

import { legacyBridgeHealth } from "@/test/fixtures/bridge-health";

import type { BackendOperationalHealth } from "../types/backend-api";

const snapshot: BackendOperationalHealth = {
  apiVersion: "v1",
  overallStatus: "unhealthy",
  checkedAt: "2026-11-18T10:00:00Z",
  summary: "An open bridge direction needs attention.",
  issueCount: 1,
  issues: [
    {
      code: "indexer_stalled",
      severity: "critical",
      chain: "neo_x",
      message: "Neo X indexing has stalled.",
    },
  ],
  chains: {},
  bridges: [
    {
      bridgeType: "native",
      directions: [
        { srcChain: "neo_x", dstChain: "neo_n3", paused: true },
        { srcChain: "neo_n3", dstChain: "neo_x", paused: false },
      ],
      pending: 0,
      stuck: 0,
    },
  ],
};

const now = new Date("2026-11-18T10:01:00Z");

test("shows the backend verdict, issue, check time and only the paused direction", () => {
  render(<OperationalHealthSummary health={getOperationalHealth(snapshot)} now={now} />);

  expect(screen.getByText("Unhealthy")).toBeInTheDocument();
  expect(screen.getByText("Critical:").closest("li")).toHaveTextContent(
    "Critical: Neo X indexing has stalled. (Neo X)"
  );
  expect(screen.getByText(/^Checked/)).toHaveTextContent("Checked 1m ago");
  expect(screen.getByRole("heading", { name: "Paused" }).parentElement).toHaveTextContent(
    "Native · Neo X → Neo N3"
  );
  expect(screen.queryByText(/Unpaused/)).not.toBeInTheDocument();
  expect(screen.queryByText(/Neo N3 → Neo X/)).not.toBeInTheDocument();
});

test("a snapshot is stale only past five minutes, however recently it was fetched", () => {
  const checkedAt = "2026-11-18T10:00:00Z";
  expect(isStaleSnapshot(checkedAt, new Date("2026-11-18T10:05:00Z"))).toBe(false);
  expect(isStaleSnapshot(checkedAt, new Date("2026-11-18T10:05:00.001Z"))).toBe(true);
  expect(isStaleSnapshot("not a time", now)).toBe(true);
});

test("classifies operational, legacy, unrecognized and failed responses", () => {
  const both = { ...snapshot, status: "healthy" as const, updated_at: snapshot.checkedAt! };
  expect(getOperationalHealth(both)).toBe(both);
  expect(getOperationalHealth(legacyBridgeHealth)).toBe(legacyBridgeHealth);
  expect(getOperationalHealth({ ...snapshot, apiVersion: "v2" as "v1" })).toBe("unavailable");
  expect(getOperationalHealth({ ...snapshot, overallStatus: undefined })).toBe("unavailable");
  expect(getOperationalHealth({ ...legacyBridgeHealth, overallStatus: "healthy" })).toBe(
    "unavailable"
  );
  expect(getOperationalHealth(undefined)).toBe("failed");
});

test("shows startup observations as unknown", () => {
  render(
    <OperationalHealthSummary
      health={{ ...snapshot, overallStatus: "unknown", checkedAt: null, issueCount: 0, issues: [] }}
    />
  );

  expect(screen.getByText("Health unknown")).toBeInTheDocument();
  expect(screen.getByText("Waiting for the first health check.")).toBeInTheDocument();
});

test("distinguishes the legacy response from a failed request", () => {
  const { rerender } = render(
    <OperationalHealthSummary
      health={getOperationalHealth({ status: "healthy", bridges: [], updated_at: "" })}
    />
  );

  expect(screen.getByText("Pause state unavailable")).toBeInTheDocument();
  rerender(<OperationalHealthSummary health={getOperationalHealth(undefined)} />);
  expect(screen.getByText("Could not load bridge health.")).toBeInTheDocument();
});

test("legacy pause state is compact and does not claim overall health", () => {
  render(
    <OperationalHealthSummary
      health={{
        ...legacyBridgeHealth,
        bridges: [
          {
            bridge_type: "native",
            status: "healthy",
            deposits_paused: false,
            withdrawals_paused: false,
          },
        ],
      }}
    />
  );
  expect(screen.getByRole("region", { name: "Bridge pauses" })).toBeInTheDocument();
  expect(screen.getByText("All directions unpaused")).toBeInTheDocument();
  expect(screen.queryByText("Healthy")).not.toBeInTheDocument();
  expect(screen.queryByText("Open")).not.toBeInTheDocument();
  expect(screen.queryByRole("list")).not.toBeInTheDocument();
  expect(screen.queryByText(/Operational checks/)).not.toBeInTheDocument();
});

test("legacy pause details name only the affected direction", () => {
  render(
    <OperationalHealthSummary
      health={{
        ...legacyBridgeHealth,
        bridges: [
          {
            bridge_type: "token",
            status: "degraded",
            deposits_paused: false,
            withdrawals_paused: true,
          },
        ],
      }}
    />
  );
  expect(screen.getByText("1 direction paused")).toBeInTheDocument();
  expect(screen.getByText(/Neo X → Neo N3/)).toBeInTheDocument();
  expect(screen.queryByText(/Neo N3 → Neo X/)).not.toBeInTheDocument();
});

test("issue scope names known directions and shows anything else as reported", () => {
  expect(issueScope({ bridgeType: "token", direction: "withdrawal", instanceId: "t-1" })).toBe(
    "Token · Neo X → Neo N3 · t-1"
  );
  expect(issueScope({ chain: "neo_x" })).toBe("Neo X");
  expect(
    issueScope({ bridgeType: "native", direction: "sideways" as "deposit", chain: "neo_x" })
  ).toBe("Native · sideways");
  expect(issueScope({})).toBeUndefined();
});

const relaySnapshot = (bridges: BackendOperationalHealth["bridges"]): BackendOperationalHealth => ({
  ...snapshot,
  overallStatus: "healthy",
  issueCount: 0,
  issues: [],
  bridges,
});

const zero = { awaiting: 0, overdue: 0, unverified: 0 };

test("arrived messages, executed or not, are not reported as pending relay", () => {
  // Neo X → N3 messages that arrived on N3: the legacy status still says pending.
  render(
    <OperationalHealthSummary
      health={getOperationalHealth(
        relaySnapshot([
          {
            bridgeType: "message",
            directions: [
              { srcChain: "neo_n3", dstChain: "neo_x", paused: false, relay: { ...zero } },
              { srcChain: "neo_x", dstChain: "neo_n3", paused: false, relay: { ...zero } },
            ],
            pending: 3,
            stuck: 0,
            stuckUnverified: 0,
          },
        ])
      )}
      now={now}
    />
  );
  expect(screen.getByText("Nothing counted as awaiting relay.")).toBeInTheDocument();
  expect(
    screen.getByText(
      /^What the relayer still owes, from arrival evidence\. Arrived operations are excluded from relay counts\. See operation history for recorded execution or claim outcomes\.$/
    )
  ).toBeInTheDocument();
  // Neo X store-only and result messages are monitored since backend #59 (deployed and repaired).
  expect(screen.queryByText(/not tracked/i)).not.toBeInTheDocument();
  expect(screen.queryByText(/pending/)).not.toBeInTheDocument();
});

test("in-flight, overdue and unverified relays are distinct, and only overdue asks for action", () => {
  render(
    <OperationalHealthSummary
      health={getOperationalHealth(
        relaySnapshot([
          {
            bridgeType: "native",
            directions: [
              {
                srcChain: "neo_n3",
                dstChain: "neo_x",
                paused: false,
                relay: { ...zero, overdue: 1 },
              },
              { srcChain: "neo_x", dstChain: "neo_n3", paused: false, relay: { ...zero } },
            ],
            pending: 0,
            stuck: 1,
            stuckUnverified: 0,
          },
          {
            bridgeType: "message",
            directions: [
              {
                srcChain: "neo_n3",
                dstChain: "neo_x",
                paused: false,
                relay: { ...zero, awaiting: 2 },
              },
              {
                srcChain: "neo_x",
                dstChain: "neo_n3",
                paused: false,
                relay: { ...zero, unverified: 1 },
              },
            ],
            pending: 2,
            stuck: 0,
            stuckUnverified: 1,
          },
        ])
      )}
      now={now}
    />
  );
  expect(screen.getByText("Native · Neo N3 → Neo X").closest("li")).toHaveTextContent(
    "1 overdue: not arrived past the relay threshold, with complete destination evidence. Investigate the relayer."
  );
  expect(screen.getByText("Message · Neo N3 → Neo X").closest("li")).toHaveTextContent(
    "2 in flight: requested and not yet arrived. No action."
  );
  expect(screen.getByText("Message · Neo X → Neo N3").closest("li")).toHaveTextContent(
    "1 arrival unverified"
  );
  expect(screen.queryByText("Native · Neo X → Neo N3")).not.toBeInTheDocument();
  expect(screen.getAllByText(/Investigate the relayer/)).toHaveLength(1);
  // Only the overdue line is highlighted; in flight and unverified stay neutral.
  expect(screen.getByText(/1 overdue/)).toHaveClass("text-warning-text");
  expect(screen.getByText(/2 in flight/)).not.toHaveClass("text-warning-text");
  expect(screen.getByText(/1 arrival unverified/)).not.toHaveClass("text-warning-text");
  expect(screen.getByText(/1 arrival unverified/)).toHaveTextContent(
    "verification shows it missing"
  );
});

test("overdue relays on a paused direction point to the pause, not the relayer", () => {
  render(
    <OperationalHealthSummary
      health={getOperationalHealth(
        relaySnapshot([
          {
            bridgeType: "native",
            directions: [
              {
                srcChain: "neo_n3",
                dstChain: "neo_x",
                paused: true,
                pausedBy: ["neo_x:bridge"],
                relay: { ...zero, overdue: 2 },
              },
              { srcChain: "neo_x", dstChain: "neo_n3", paused: false, relay: { ...zero } },
            ],
            pending: 0,
            stuck: 2,
            stuckUnverified: 0,
          },
        ])
      )}
      now={now}
    />
  );
  const line = screen.getByText(/2 overdue/);
  expect(line).toHaveTextContent(
    "paused, which may block arrival. Check the pause before investigating the relayer."
  );
  expect(line).not.toHaveClass("text-warning-text");
  expect(screen.queryByText(/Investigate the relayer/)).not.toBeInTheDocument();
});

test("relay counts missing on some directions fall back to the legacy totals", () => {
  render(
    <OperationalHealthSummary
      health={getOperationalHealth(
        relaySnapshot([
          {
            bridgeType: "message",
            directions: [
              { srcChain: "neo_n3", dstChain: "neo_x", paused: false, relay: { ...zero } },
              { srcChain: "neo_x", dstChain: "neo_n3", paused: false },
            ],
            pending: 3,
            stuck: 0,
          },
        ])
      )}
      now={now}
    />
  );
  expect(screen.queryByText(/Nothing counted as awaiting relay/)).not.toBeInTheDocument();
  expect(screen.getByText(/3 in the legacy pending status/)).toBeInTheDocument();
});

test("without relay counts (older backend), legacy totals do not claim a relay problem", () => {
  render(
    <OperationalHealthSummary
      health={getOperationalHealth(
        relaySnapshot([
          {
            bridgeType: "message",
            directions: [
              { srcChain: "neo_n3", dstChain: "neo_x", paused: false },
              { srcChain: "neo_x", dstChain: "neo_n3", paused: false },
            ],
            pending: 3,
            stuck: 0,
          },
        ])
      )}
      now={now}
    />
  );
  expect(
    screen.getByText(
      /3 in the legacy pending status \(including operations that already arrived; their outcome is in operation history\), 0 stuck/
    )
  ).toBeInTheDocument();
  expect(screen.queryByText(/Nothing counted as awaiting relay/)).not.toBeInTheDocument();
});
