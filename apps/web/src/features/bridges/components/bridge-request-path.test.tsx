import { screen, within } from "@testing-library/react";
import { rest } from "msw";
import nodeFetch, { Headers as NodeHeaders } from "node-fetch";
import { URL as NodeURL } from "url";

import { renderWithProviders, server, mockRouterState } from "@/test";
import {
  liveIndexerState,
  reverseDetailSync,
  reverseDetailOperation,
  paginatedDetailOperations,
  claimedDetailOperation,
  startupHealth,
  legacyBridgeHealth,
  detailSync,
  rootMismatchSync,
  destinationAheadSync,
  destinationSymbolSync,
  otherPairSync,
  detailOperation,
  otherPairOperation,
  sourceStateRoot,
  otherStateRoot,
  mismatchedStateRoot,
} from "@/test/fixtures/bridge-health";
import { healthyOperationalHealth } from "@/test/fixtures/operational-health";
import {
  legacyCompletedWithoutEvidence,
  recordedRawMessageNeoX,
  recordedTokenClaim,
} from "@/test/fixtures/operation-lifecycle";

import type { BridgeDirectionSlug } from "../lib/bridge-slugs";
import type { BackendBridgeOperation, BackendOperationLifecycle } from "../types/backend-api";

import { useBridgeHistory } from "../hooks/use-bridge-history";
import { BridgeDashboardClient } from "./bridge-dashboard-client";
import { BridgeDetailView } from "./bridge-detail-view";

// MSW v1 intercepts Node's HTTP transport rather than the native fetch transport.
const originalFetch = global.fetch;
const originalHeaders = global.Headers;
const originalURL = global.URL;
const originalApiURL = process.env.NEXT_PUBLIC_API_URL;

afterAll(() => {
  global.fetch = originalFetch;
  global.Headers = originalHeaders;
  global.URL = originalURL;
  if (originalApiURL === undefined) delete process.env.NEXT_PUBLIC_API_URL;
  else process.env.NEXT_PUBLIC_API_URL = originalApiURL;
});

beforeAll(() => {
  global.URL = NodeURL as unknown as typeof global.URL;
  global.fetch = nodeFetch as unknown as typeof global.fetch;
  global.Headers = NodeHeaders as unknown as typeof global.Headers;
});

beforeEach(() => {
  process.env.NEXT_PUBLIC_API_URL = "http://localhost:3000/api";
  server.use(
    rest.get("*/sync/instances", (_req, res, ctx) => res(ctx.json([]))),
    rest.get("*/indexer/state", (_req, res, ctx) => res(ctx.status(503))),
    rest.get("*/operations", (_req, res, ctx) => res(ctx.json({ operations: [], total: 0 })))
  );
});

test("shows startup health with zero sync instances", async () => {
  server.use(rest.get("*/health", (_req, res, ctx) => res(ctx.json(startupHealth))));
  renderWithProviders(<BridgeDashboardClient />);
  expect(await screen.findByText("Health unknown")).toBeInTheDocument();
  expect(screen.getAllByText("Waiting for the first health check.").length).toBeGreaterThan(0);
  // The startup body also carries the deprecated status; it must not fall back to legacy.
  expect(startupHealth.status).toBe("healthy");
  expect(screen.queryByRole("region", { name: "Bridge pauses" })).not.toBeInTheDocument();
});

test("an operational response with the deprecated status shows the operational verdict", async () => {
  const response = {
    ...healthyOperationalHealth,
    overallStatus: "unhealthy",
    summary: "Neo X indexed height has not advanced while the chain tip is ahead.",
    // The deprecated pre-v1 verdict disagrees; the operational one is authoritative.
    status: "healthy",
  };
  server.use(rest.get("*/health", (_req, res, ctx) => res(ctx.json(response))));
  renderWithProviders(<BridgeDashboardClient />);
  expect(await screen.findByText("Unhealthy")).toBeInTheDocument();
  expect(
    screen.getByText("Neo X indexed height has not advanced while the chain tip is ahead.")
  ).toBeInTheDocument();
  expect(screen.queryByRole("region", { name: "Bridge pauses" })).not.toBeInTheDocument();
  expect(screen.queryByText("All directions unpaused")).not.toBeInTheDocument();
});

test.each([
  ["an unknown API version", { ...healthyOperationalHealth, apiVersion: "v2" }],
  ["operational fields without issues", { ...healthyOperationalHealth, issues: undefined }],
])("%s is unrecognized, not read as a legacy pause view", async (_name, response) => {
  server.use(rest.get("*/health", (_req, res, ctx) => res(ctx.json(response))));
  renderWithProviders(<BridgeDashboardClient />);
  expect(await screen.findByText(/^Operational health is unavailable/)).toBeInTheDocument();
  expect(screen.queryByRole("region", { name: "Bridge pauses" })).not.toBeInTheDocument();
});

test("shows the current backend verdict with zero sync instances", async () => {
  server.use(rest.get("*/health", (_req, res, ctx) => res(ctx.json(legacyBridgeHealth))));
  renderWithProviders(<BridgeDashboardClient />);
  expect(await screen.findByText("All directions unpaused")).toBeInTheDocument();
});

test("shows a health request failure with zero sync instances", async () => {
  server.use(rest.get("*/health", (_req, res, ctx) => res(ctx.status(503))));
  renderWithProviders(<BridgeDashboardClient />);
  expect(
    await screen.findByText("Could not load bridge health.", {}, { timeout: 10000 })
  ).toBeInTheDocument();
});

function DetailRequest({
  slug = "token-ndmeme",
  direction = "n3-to-x",
}: {
  slug?: string;
  direction?: BridgeDirectionSlug;
}) {
  const { data } = useBridgeHistory(slug, direction);
  return data ? <BridgeDetailView {...data} /> : <p>Loading</p>;
}

test("detail cards render backend state when history is empty and indexer state is unavailable", async () => {
  server.use(rest.get("*/sync/instances", (_req, res, ctx) => res(ctx.json([detailSync]))));
  renderWithProviders(<DetailRequest />);
  expect(await screen.findByText("42")).toBeInTheDocument();
  expect(screen.getByTitle(sourceStateRoot)).toHaveTextContent("0x005a5a…5a5a");
  expect(screen.getByText("Block #123")).toBeInTheDocument();
  expect(screen.getByLabelText("Indexer: Unknown")).toBeInTheDocument();
  expect(screen.getByText("Block Unavailable")).toBeInTheDocument();
  expect(screen.getByText("Block time Unavailable")).toBeInTheDocument();
  expect(screen.getByText("source")).toBeInTheDocument();
  expect(screen.getByText("destination")).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Observed bridge state" })).toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "Configuration" })).not.toBeInTheDocument();
  expect(screen.queryByText(/contract configuration/i)).not.toBeInTheDocument();
  expect(screen.getByLabelText("Operation: Pending")).toBeInTheDocument();
  expect(screen.getAllByText("Unavailable").length).toBeGreaterThan(0);
  expect(screen.getByRole("button", { name: "Copy source state root" })).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Copy destination state root" })
  ).not.toBeInTheDocument();
  expect(screen.queryByLabelText("Operation: Delayed")).not.toBeInTheDocument();
});

test("legacy token URLs display a unique backend token pair", async () => {
  server.use(
    rest.get("*/sync/instances", (_req, res, ctx) => res(ctx.json([detailSync, reverseDetailSync])))
  );
  renderWithProviders(<DetailRequest slug="token-ndmeme" />);
  const pair = await screen.findByRole("region", { name: "Token pair identity" });
  expect(within(pair).getByText("aaa")).toBeInTheDocument();
  expect(within(pair).getByText("bbb")).toBeInTheDocument();
  expect(within(pair).queryByText(/identity unavailable/i)).not.toBeInTheDocument();
});

test("legacy token URLs do not choose between multiple or incomplete backend pairs", async () => {
  server.use(
    rest.get("*/sync/instances", (_req, res, ctx) => res(ctx.json([detailSync, otherPairSync])))
  );
  const { unmount } = renderWithProviders(<DetailRequest slug="token-ndmeme" />);
  expect(await screen.findByText(/exact token-pair identity unavailable/i)).toBeInTheDocument();
  unmount();

  server.use(
    rest.get("*/sync/instances", (_req, res, ctx) =>
      res(ctx.json([{ ...detailSync, dst_token: undefined }]))
    )
  );
  renderWithProviders(<DetailRequest slug="token-ndmeme" />);
  expect(await screen.findByText(/exact token-pair identity unavailable/i)).toBeInTheDocument();
});

test("legacy token URLs reject an observed history pair conflicting with sync state", async () => {
  server.use(
    rest.get("*/sync/instances", (_req, res, ctx) => res(ctx.json([detailSync]))),
    rest.get("*/operations", (_req, res, ctx) =>
      res(ctx.json({ operations: [otherPairOperation], total: 1 }))
    )
  );
  renderWithProviders(<DetailRequest slug="token-ndmeme" />);
  expect(await screen.findByText(/exact token-pair identity unavailable/i)).toBeInTheDocument();
});

test("sync request failure does not hide operation history or token pair identity", async () => {
  server.use(
    rest.get("*/sync/instances", (_req, res, ctx) => res(ctx.status(503))),
    rest.get("*/operations", (_req, res, ctx) =>
      res(ctx.json({ operations: [detailOperation], total: 1 }))
    )
  );
  renderWithProviders(<DetailRequest slug="token-pair-aaa-bbb" />);
  expect(
    await screen.findByText("Could not load directional bridge state.", {}, { timeout: 10000 })
  ).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Token pair identity" })).toBeInTheDocument();
  expect(screen.getByRole("table")).toBeInTheDocument();
});

test("operation history request failure leaves observed state visible", async () => {
  server.use(
    rest.get("*/sync/instances", (_req, res, ctx) => res(ctx.json([detailSync]))),
    rest.get("*/operations", (_req, res, ctx) => res(ctx.status(503)))
  );
  renderWithProviders(<DetailRequest slug="token-pair-aaa-bbb" />);
  expect(
    await screen.findByText("Could not load operation history.", {}, { timeout: 10000 })
  ).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Observed bridge state" })).toBeInTheDocument();
  expect(screen.getByText("42")).toBeInTheDocument();
});

test.each(["native", "message"] as const)(
  "%s bridge shows its own directional observations without token contracts",
  async (bridgeFamily) => {
    server.use(
      rest.get("*/sync/instances", (_req, res, ctx) =>
        res(
          ctx.json([
            {
              ...detailSync,
              bridge_type: bridgeFamily,
              src_token: undefined,
              dst_token: undefined,
            },
          ])
        )
      )
    );
    renderWithProviders(<DetailRequest slug={bridgeFamily} />);
    expect(
      await screen.findByRole("heading", { name: "Observed bridge state" })
    ).toBeInTheDocument();
    expect(await screen.findByText("42")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Token pair identity" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Configuration" })).not.toBeInTheDocument();
  }
);

test("the delayed filter includes the root mismatch counted in the summary", async () => {
  server.use(
    rest.get("*/health", (_req, res, ctx) => res(ctx.json(legacyBridgeHealth))),
    rest.get("*/sync/instances", (_req, res, ctx) =>
      res(
        ctx.json([
          {
            ...detailSync,
            status: "root_mismatch",
            reason: "ROOT_MISMATCH_AT_EQUAL_NONCE",
            dst_nonce: 42,
            delta_nonce: 0,
            dst_root: mismatchedStateRoot,
          },
        ])
      )
    )
  );
  const { user } = renderWithProviders(<BridgeDashboardClient />);
  await screen.findByRole("table");
  await user.click(screen.getByRole("button", { name: "Delayed" }));
  expect(within(screen.getByRole("table")).getAllByRole("link")).toHaveLength(1);
});

test("health remains visible when sync fails", async () => {
  server.use(
    rest.get("*/health", (_req, res, ctx) => res(ctx.json(legacyBridgeHealth))),
    rest.get("*/sync/instances", (_req, res, ctx) => res(ctx.status(503)))
  );
  renderWithProviders(<BridgeDashboardClient />);
  expect(
    await screen.findByText("All directions unpaused", {}, { timeout: 10000 })
  ).toBeInTheDocument();
  expect(screen.getByText(/could not load bridge sync state/i)).toBeInTheDocument();
});

test("unknown directions have a visible count and filter", async () => {
  server.use(
    rest.get("*/health", (_req, res, ctx) => res(ctx.json(legacyBridgeHealth))),
    rest.get("*/sync/instances", (_req, res, ctx) =>
      res(ctx.json([{ ...detailSync, status: "unknown", reason: "MISSING_STATE" }]))
    )
  );
  const { user } = renderWithProviders(<BridgeDashboardClient />);
  await screen.findByRole("table");
  const countLabel = screen.getByText("Unknown", { selector: "span" });
  expect(countLabel.parentElement).toHaveTextContent("1");
  await user.click(screen.getByRole("button", { name: "Unknown" }));
  expect(within(screen.getByRole("table")).getAllByRole("link")).toHaveLength(1);
});

test("destination-only symbols produce usable pair-specific dashboard links", async () => {
  server.use(
    rest.get("*/health", (_req, res, ctx) => res(ctx.json(legacyBridgeHealth))),
    rest.get("*/sync/instances", (_req, res, ctx) =>
      res(ctx.json([destinationSymbolSync, otherPairSync]))
    )
  );
  const { user } = renderWithProviders(<BridgeDashboardClient />);
  const table = await screen.findByRole("table");
  const links = within(table).getAllByRole("link", { name: /View .* bridge details/ });
  await user.click(links[0]!);
  expect(mockRouterState.push).toHaveBeenLastCalledWith("/bridges/token-pair-aaa-bbb/n3-to-x");
  await user.click(links[1]!);
  expect(mockRouterState.push).toHaveBeenLastCalledWith("/bridges/token-pair-ccc-ddd/n3-to-x");
  expect(within(table).getAllByText("NDMEME")).toHaveLength(2);
});

test("pair detail requests isolate same-symbol operations and sync instances", async () => {
  server.use(
    rest.get("*/sync/instances", (_req, res, ctx) =>
      res(ctx.json([destinationSymbolSync, otherPairSync]))
    ),
    rest.get("*/operations", (_req, res, ctx) =>
      res(ctx.json({ operations: [detailOperation, otherPairOperation], total: 2 }))
    )
  );
  renderWithProviders(<DetailRequest slug="token-pair-aaa-bbb" />);
  expect(await screen.findByRole("heading", { name: "NDMEME Token Bridge" })).toBeInTheDocument();
  expect(screen.getAllByText("42").length).toBeGreaterThan(0);
  expect(screen.queryByText("999")).not.toBeInTheDocument();
  expect(screen.queryByTitle(otherStateRoot)).not.toBeInTheDocument();
});

test("unresolved token symbols can still open an exact pair detail page", async () => {
  server.use(
    rest.get("*/sync/instances", (_req, res, ctx) =>
      res(ctx.json([{ ...detailSync, src_token_symbol: undefined, dst_token_symbol: undefined }]))
    )
  );
  renderWithProviders(<DetailRequest slug="token-pair-aaa-bbb" />);
  expect(await screen.findByRole("heading", { name: "BBB Token Bridge" })).toBeInTheDocument();
  expect(screen.getByText("42")).toBeInTheDocument();
});

test("directional details keep the requested direction and optional liveness", async () => {
  server.use(
    rest.get("*/sync/instances", (_req, res, ctx) =>
      res(ctx.json([detailSync, reverseDetailSync]))
    ),
    rest.get("*/indexer/state", (_req, res, ctx) => res(ctx.json(liveIndexerState))),
    rest.get("*/operations", (_req, res, ctx) =>
      res(ctx.json({ operations: [detailOperation, reverseDetailOperation], total: 2 }))
    )
  );
  renderWithProviders(<DetailRequest slug="token-pair-aaa-bbb" direction="x-to-n3" />);
  const state = await screen.findByRole("region", { name: "Observed bridge state" });
  expect(await within(state).findByText("77")).toBeInTheDocument();
  expect(within(state).queryByText("42")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "View operation 77 details" })).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "View operation 42 details" })
  ).not.toBeInTheDocument();
  expect(await screen.findAllByText("Indexer liveness")).toHaveLength(1);
  expect(screen.getAllByText("Indexed block:")).toHaveLength(2);
});

const untokened = { src_token: undefined, dst_token: undefined, src_token_symbol: undefined };
test.each([
  ["native", "native", "n3-to-x"],
  ["native", "native", "x-to-n3"],
  ["message", "message", "n3-to-x"],
  ["message", "message", "x-to-n3"],
  ["token", "token-pair-aaa-bbb", "n3-to-x"],
  ["token", "token-pair-aaa-bbb", "x-to-n3"],
] as const)("a %s %s page shows only the %s observed state", async (family, slug, direction) => {
  const tokens = family === "token" ? {} : untokened;
  const forward = { ...detailSync, ...tokens, bridge_type: family };
  const reverse = { ...reverseDetailSync, ...tokens, bridge_type: family };
  server.use(rest.get("*/sync/instances", (_req, res, ctx) => res(ctx.json([forward, reverse]))));
  renderWithProviders(<DetailRequest slug={slug} direction={direction} />);
  const state = await screen.findByRole("region", { name: "Observed bridge state" });
  const [shown, hidden] = direction === "n3-to-x" ? [forward, reverse] : [reverse, forward];
  const label = direction === "n3-to-x" ? "Neo N3 → Neo X" : "Neo X → Neo N3";
  expect(await within(state).findByText(String(shown.src_nonce))).toBeInTheDocument();
  expect(within(state).getByText(String(shown.dst_nonce))).toBeInTheDocument();
  expect(within(state).queryByText(String(hidden.src_nonce))).not.toBeInTheDocument();
  expect(within(state).queryByText(String(hidden.dst_nonce))).not.toBeInTheDocument();
  expect(within(state).getAllByText(label)).toHaveLength(1);
  expect(within(state).getAllByLabelText(/^Operation: /)).toHaveLength(1);
});

test("a direction without its own instance keeps the pair identity from the reverse direction", async () => {
  server.use(rest.get("*/sync/instances", (_req, res, ctx) => res(ctx.json([reverseDetailSync]))));
  renderWithProviders(<DetailRequest slug="token-ndmeme" direction="n3-to-x" />);
  const pair = await screen.findByRole("region", { name: "Token pair identity" });
  expect(within(pair).getByText("aaa")).toBeInTheDocument();
  expect(within(pair).getByText("bbb")).toBeInTheDocument();
  const state = screen.getByRole("region", { name: "Observed bridge state" });
  expect(
    within(state).getByText("The backend reports no state for this direction of the bridge.")
  ).toBeInTheDocument();
  expect(within(state).queryByText("77")).not.toBeInTheDocument();
});

test("a single direction card shows a longer root while copy keeps the full root", async () => {
  server.use(rest.get("*/sync/instances", (_req, res, ctx) => res(ctx.json([detailSync]))));
  const { user } = renderWithProviders(<DetailRequest slug="token-pair-aaa-bbb" />);
  const root = await screen.findByTitle(sourceStateRoot);
  expect(
    within(root).getByText(sourceStateRoot.slice(0, 8) + "…" + sourceStateRoot.slice(-4))
  ).toHaveClass("lg:hidden");
  expect(
    within(root).getByText(sourceStateRoot.slice(0, 18) + "…" + sourceStateRoot.slice(-16))
  ).toHaveClass("hidden", "lg:inline");
  const copy = jest.spyOn(navigator.clipboard, "writeText");
  await user.click(screen.getByRole("button", { name: "Copy source state root" }));
  expect(copy).toHaveBeenLastCalledWith(sourceStateRoot);
  copy.mockRestore();
});

test("merged history retains pagination", async () => {
  server.use(
    rest.get("*/sync/instances", (_req, res, ctx) => res(ctx.json([detailSync]))),
    rest.get("*/operations", (_req, res, ctx) =>
      res(ctx.json({ operations: paginatedDetailOperations, total: 11 }))
    )
  );
  const { user } = renderWithProviders(<DetailRequest slug="token-pair-aaa-bbb" />);
  const table = await screen.findByRole("table");
  expect(within(table).getAllByRole("row")).toHaveLength(11);
  await user.click(screen.getByLabelText("Go to next page"));
  expect(within(table).getAllByRole("row")).toHaveLength(2);
});

test("a reported stuck operation retains its claim link without asserting settlement", async () => {
  server.use(
    rest.get("*/sync/instances", (_req, res, ctx) => res(ctx.json([detailSync]))),
    rest.get("*/operations", (_req, res, ctx) =>
      res(ctx.json({ operations: [claimedDetailOperation], total: 1 }))
    )
  );
  renderWithProviders(<DetailRequest slug="token-pair-aaa-bbb" />);
  const table = await screen.findByRole("table");
  expect(within(table).getByText("Stuck (reported)")).toBeInTheDocument();
  const claim = within(table).getByRole("link", { name: /transaction 0x11111111/ });
  expect(claim.getAttribute("href")).toContain(claimedDetailOperation.claim_tx_hash);
});

test("equal nonces do not assert sync when the backend reports a root mismatch", async () => {
  server.use(rest.get("*/sync/instances", (_req, res, ctx) => res(ctx.json([rootMismatchSync]))));
  renderWithProviders(<DetailRequest slug="token-pair-aaa-bbb" />);
  expect(await screen.findByLabelText("Operation: Root mismatch")).toBeInTheDocument();
  expect(screen.getByText("0 nonce difference")).toBeInTheDocument();
  expect(screen.queryByText(/In sync/)).not.toBeInTheDocument();
});

test.each(["n3-to-x", "x-to-n3"] as const)(
  "%s shows equivalent roots with the same prefix and byte order",
  async (direction) => {
    const sync = direction === "n3-to-x" ? detailSync : reverseDetailSync;
    const root = "8f886649" + "12".repeat(26) + "22df";
    server.use(
      rest.get("*/sync/instances", (_req, res, ctx) =>
        res(
          ctx.json([
            {
              ...sync,
              status: "synced",
              src_root: ` 0x${root}\n`,
              dst_root: root.toUpperCase(),
            },
          ])
        )
      )
    );
    renderWithProviders(<DetailRequest slug="token-pair-aaa-bbb" direction={direction} />);
    expect(await screen.findByText(/Roots match/)).toBeInTheDocument();
    expect(screen.queryByText(/Roots differ/)).not.toBeInTheDocument();
    expect(screen.getAllByTitle("0x" + root)).toHaveLength(2);
  }
);

test.each([
  ["root_mismatch", "Root mismatch", /Roots match/, sourceStateRoot.slice(2).toUpperCase()],
  ["synced", "Synced", /Roots differ/, mismatchedStateRoot],
] as const)(
  "the backend %s verdict stays visible when the frontend root comparison disagrees",
  async (status, verdict, comparison, dstRoot) => {
    server.use(
      rest.get("*/sync/instances", (_req, res, ctx) =>
        res(ctx.json([{ ...rootMismatchSync, status, dst_root: dstRoot }]))
      )
    );
    renderWithProviders(<DetailRequest slug="token-pair-aaa-bbb" />);
    expect(await screen.findByText(comparison)).toBeInTheDocument();
    expect(screen.getAllByLabelText(/^Operation: /).map((badge) => badge.textContent)).toEqual([
      expect.stringContaining(verdict),
    ]);
    if (status === "root_mismatch") expect(screen.queryByText(/In sync/)).not.toBeInTheDocument();
  }
);

test("prefix-only roots are unavailable and are not compared or copied", async () => {
  server.use(
    rest.get("*/sync/instances", (_req, res, ctx) =>
      res(ctx.json([{ ...rootMismatchSync, status: "synced", src_root: " 0x ", dst_root: "0X" }]))
    )
  );
  renderWithProviders(<DetailRequest slug="token-pair-aaa-bbb" />);
  expect(await screen.findByLabelText("Operation: Synced")).toBeInTheDocument();
  expect(screen.queryByText(/Roots match|Roots differ/)).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /state root/ })).not.toBeInTheDocument();
});

test("identical malformed roots are shown as reported without asserting a match", async () => {
  server.use(
    rest.get("*/sync/instances", (_req, res, ctx) =>
      res(
        ctx.json([{ ...rootMismatchSync, status: "synced", src_root: "0xzz", dst_root: " 0xzz\n" }])
      )
    )
  );
  renderWithProviders(<DetailRequest slug="token-pair-aaa-bbb" />);
  expect(await screen.findByLabelText("Operation: Synced")).toBeInTheDocument();
  expect(screen.getAllByTitle("0xzz")).toHaveLength(2);
  expect(screen.queryByText(/Roots match|Roots differ/)).not.toBeInTheDocument();
});

test("negative nonce differences describe the destination as ahead", async () => {
  server.use(
    rest.get("*/sync/instances", (_req, res, ctx) => res(ctx.json([destinationAheadSync])))
  );
  renderWithProviders(<DetailRequest slug="token-pair-aaa-bbb" />);
  expect(await screen.findByText("Destination ahead by 1")).toBeInTheDocument();
  expect(screen.queryByText(/1 behind/)).not.toBeInTheDocument();
});

test("dashboard labels the latest bridge observation independently of polling", async () => {
  server.use(
    rest.get("*/health", (_req, res, ctx) => res(ctx.json(legacyBridgeHealth))),
    rest.get("*/sync/instances", (_req, res, ctx) => res(ctx.json([detailSync]))),
    rest.get("*/indexer/state", (_req, res, ctx) => res(ctx.json(liveIndexerState)))
  );
  renderWithProviders(<BridgeDashboardClient />);
  const observation = await screen.findByText(/^Latest bridge observation /);
  expect(observation.getAttribute("title")).toBe(detailSync.src_observed_at);
  expect(screen.queryByText(/^Refreshed /)).not.toBeInTheDocument();
});

/** The lifecycle projection of a recorded response, applied to a fixture's identity. */
function withLifecycle(
  op: BackendBridgeOperation,
  from: BackendOperationLifecycle
): BackendBridgeOperation {
  const { settlementStatus, settledAt, settlement_tx_hash, executionStatus, execution_tx_hash } =
    from;
  return {
    ...op,
    lifecycle: from.lifecycle,
    ...(settlementStatus && { settlementStatus, settledAt, settlement_tx_hash }),
    ...(executionStatus !== undefined && { executionStatus, execution_tx_hash }),
  };
}

test("lifecycle responses separate relay from outcome and keep unknowns unknown", async () => {
  const claimed = withLifecycle({ ...detailOperation, status: "stuck" }, recordedTokenClaim);
  const unknown = withLifecycle(
    { ...detailOperation, nonce: 41, status: "completed", dest_tx_hash: "0xlegacy-dest" },
    legacyCompletedWithoutEvidence
  );
  server.use(
    rest.get("*/sync/instances", (_req, res, ctx) => res(ctx.json([detailSync]))),
    rest.get("*/operations", (_req, res, ctx) =>
      res(ctx.json({ operations: [claimed, unknown], total: 2 }))
    )
  );
  renderWithProviders(<DetailRequest slug="token-pair-aaa-bbb" />);
  const table = await screen.findByRole("table");
  expect(within(table).getByRole("columnheader", { name: "Relayed Tx" })).toBeInTheDocument();
  expect(within(table).queryByRole("columnheader", { name: "Backend Status" })).toBeNull();
  const [, claimedRow, unknownRow] = within(table).getAllByRole("row");
  expect(within(claimedRow!).getByText("Completed")).toBeInTheDocument();
  expect(within(claimedRow!).getByText("Claimed")).toBeInTheDocument();
  expect(within(claimedRow!).queryByText(/stuck/i)).toBeNull();
  expect(within(unknownRow!).getAllByText("Unknown")).toHaveLength(5);
  expect(within(unknownRow!).queryByText(/completed/i)).toBeNull();
  expect(within(unknownRow!).queryByRole("link", { name: /0xlegacy/ })).toBeNull();
});

test("legacy responses keep the reported legacy presentation", async () => {
  server.use(
    rest.get("*/sync/instances", (_req, res, ctx) => res(ctx.json([detailSync]))),
    rest.get("*/operations", (_req, res, ctx) =>
      res(ctx.json({ operations: [{ ...detailOperation, status: "completed" }], total: 1 }))
    )
  );
  renderWithProviders(<DetailRequest slug="token-pair-aaa-bbb" />);
  const table = await screen.findByRole("table");
  expect(within(table).getByText("Completed (reported)")).toBeInTheDocument();
  expect(within(table).queryByRole("columnheader", { name: "Relay" })).toBeNull();
});

test("lifecycle history keeps pagination and the exact token pair", async () => {
  server.use(
    rest.get("*/sync/instances", (_req, res, ctx) => res(ctx.json([detailSync]))),
    rest.get("*/operations", (_req, res, ctx) =>
      res(
        ctx.json({
          operations: [...paginatedDetailOperations, otherPairOperation].map((op) =>
            withLifecycle(op, recordedTokenClaim)
          ),
          total: 12,
        })
      )
    )
  );
  const { user } = renderWithProviders(<DetailRequest slug="token-pair-aaa-bbb" />);
  const table = await screen.findByRole("table");
  expect(within(table).getAllByRole("row")).toHaveLength(11);
  expect(within(table).getByRole("columnheader", { name: "Outcome Tx" })).toBeInTheDocument();
  await user.click(screen.getByLabelText("Go to next page"));
  expect(within(table).getAllByRole("row")).toHaveLength(2);
  expect(screen.queryByRole("button", { name: "View operation 999 details" })).toBeNull();
});

test.each([
  ["a raw-message backend", recordedRawMessageNeoX, "0x48656c6c6f2066726f6d204e656f58"],
  [
    "a legacy backend",
    // Production message record shape (legacy backend, no lifecycle projection).
    {
      bridge_type: "message",
      direction: "withdrawal",
      nonce: 1,
      source_chain: "neo_x",
      destination_chain: "neo_n3",
      source_block_height: 4993835,
      source_tx_hash: "0xe2b790cbcd3ae1f7c793f8926a40480161e7be324c3085b0e4a624ba5028e5e5",
      from_address: "unknown",
      to_address: "",
      timestamp: "2025-12-10T10:21:28Z",
      status: "completed",
    },
    "Unavailable",
  ],
] as const)(
  "message drawer shows raw bytes from %s through the request path",
  async (_name, op, shown) => {
    server.use(
      rest.get("*/operations", (_req, res, ctx) => res(ctx.json({ operations: [op], total: 1 })))
    );
    const { user } = renderWithProviders(<DetailRequest slug="message" direction="x-to-n3" />);
    await user.click(await screen.findByRole("button", { name: "View operation 1 details" }));
    const dialog = screen.getByRole("dialog");
    const label = within(dialog).getByText("Raw message hex", { selector: "dt" });
    expect(label.parentElement).toHaveTextContent(shown);
  }
);

test("a symbol page with two pairs in one direction shows a card per pair with short roots", async () => {
  server.use(
    rest.get("*/sync/instances", (_req, res, ctx) =>
      res(
        ctx.json([
          detailSync,
          { ...otherPairSync, src_nonce: 501, dst_nonce: 500 },
          reverseDetailSync,
        ])
      )
    )
  );
  renderWithProviders(<DetailRequest slug="token-ndmeme" direction="n3-to-x" />);
  const state = await screen.findByRole("region", { name: "Observed bridge state" });
  expect(await within(state).findByText("501")).toBeInTheDocument();
  expect(within(state).getByText("42")).toBeInTheDocument();
  expect(within(state).queryByText("77")).not.toBeInTheDocument();
  expect(within(state).getAllByLabelText(/^Operation: /)).toHaveLength(2);
  expect(state.querySelector(".lg\\:inline")).toBeNull();
});

test.each([
  ["n3-to-x", detailSync, "Neo N3", "Neo X"],
  ["x-to-n3", reverseDetailSync, "Neo X", "Neo N3"],
] as const)(
  "%s labels the latest source request and destination relay by chain, with block times",
  async (direction, sync, source, destination) => {
    server.use(
      rest.get("*/sync/instances", (_req, res, ctx) =>
        res(
          ctx.json([
            {
              ...sync,
              dst_block_number: 456,
              dst_observed_at: "2026-11-19T08:00:00Z",
            },
          ])
        )
      ),
      rest.get("*/indexer/state", (_req, res, ctx) => res(ctx.json(liveIndexerState)))
    );
    renderWithProviders(<DetailRequest slug="token-pair-aaa-bbb" direction={direction} />);
    const state = await screen.findByRole("region", { name: "Observed bridge state" });
    expect(
      within(state).getByText(
        "Block times are the on-chain times of the latest indexed events. Old activity alone does not mean indexing is stale."
      )
    ).toBeInTheDocument();
    // Each block is its heading's container; headings, not landmarks, so pairs never repeat regions.
    const request = within(state).getByRole("heading", {
      name: `Latest source request · ${source}`,
    }).parentElement!;
    const relay = within(state).getByRole("heading", {
      name: `Latest destination relay · ${destination}`,
    }).parentElement!;
    expect(request).not.toHaveClass("text-right");
    expect(relay).toHaveClass("text-right");
    expect(within(request).getByText("Block #123")).toBeInTheDocument();
    expect(within(request).getByTitle(sync.src_observed_at!)).toHaveTextContent(/^Block time /);
    expect(within(relay).getByText("Block #456")).toBeInTheDocument();
    expect(within(relay).getByTitle("2026-11-19T08:00:00Z")).toHaveTextContent(/^Block time /);
    expect(within(state).queryByText(/observation$/)).not.toBeInTheDocument();
    expect(within(state).queryByText(/^Observed (Unavailable|\d)/)).not.toBeInTheDocument();

    // Liveness stays its own block, apart from the event details, with the destination on the right.
    const liveness = (await within(state).findByRole("heading", { name: "Indexer liveness" }))
      .parentElement!;
    expect(within(state).queryAllByRole("region")).toHaveLength(0);
    expect(liveness).not.toContainElement(request);
    expect(liveness).not.toContainElement(relay);
    expect(within(liveness).getByText(destination).parentElement).toHaveClass("text-right");
    expect(within(liveness).getByText(source).parentElement).not.toHaveClass("text-right");
  }
);

test("block zero and a synthetic destination are shown as reported, not replaced", async () => {
  server.use(
    rest.get("*/sync/instances", (_req, res, ctx) =>
      res(
        ctx.json([
          {
            ...detailSync,
            src_block_number: 0,
            src_observed_at: "2026-11-19T09:00:00Z",
            dst_synthetic: true,
            dst_block_number: undefined,
            dst_observed_at: undefined,
          },
        ])
      )
    )
  );
  renderWithProviders(<DetailRequest slug="token-pair-aaa-bbb" />);
  const request = (await screen.findByRole("heading", { name: "Latest source request · Neo N3" }))
    .parentElement!;
  expect(within(request).getByText("Block #0")).toBeInTheDocument();
  expect(within(request).getByTitle("2026-11-19T09:00:00Z")).toHaveTextContent(/^Block time /);
  const relay = screen.getByRole("heading", {
    name: "Latest destination relay · Neo X",
  }).parentElement!;
  expect(within(relay).getByText("Block Unavailable")).toBeInTheDocument();
  expect(within(relay).getByText("Block time Unavailable")).toBeInTheDocument();
  expect(within(relay).getByText("Synthetic destination observation")).toBeInTheDocument();
});
