import { screen, within } from "@testing-library/react";
import { rest } from "msw";
import nodeFetch, { Headers as NodeHeaders } from "node-fetch";
import { URL as NodeURL } from "url";

import { renderWithProviders, server } from "@/test";
import { liveIndexerState } from "@/test/fixtures/bridge-health";

import { mapSyncInstancesToStatuses } from "../lib/sync-instance-mapper";

import { BridgeDetailView } from "./bridge-detail-view";
import { BridgeSideStatePanel } from "./bridge-side-state-panel";

import type { BackendDirectionalInstanceSync } from "../types/backend-api";
import type { ChainId } from "../types/bridge";

// MSW v1 intercepts Node's HTTP transport rather than the native fetch transport.
const originalFetch = global.fetch;
const originalHeaders = global.Headers;
const originalURL = global.URL;
const originalApiURL = process.env.NEXT_PUBLIC_API_URL;
beforeAll(() => {
  global.URL = NodeURL as unknown as typeof global.URL;
  global.fetch = nodeFetch as unknown as typeof global.fetch;
  global.Headers = NodeHeaders as unknown as typeof global.Headers;
  process.env.NEXT_PUBLIC_API_URL = "http://localhost:3000/api";
});
afterAll(() => {
  global.fetch = originalFetch;
  global.Headers = originalHeaders;
  global.URL = originalURL;
  if (originalApiURL === undefined) delete process.env.NEXT_PUBLIC_API_URL;
  else process.env.NEXT_PUBLIC_API_URL = originalApiURL;
});
beforeEach(() => {
  server.use(rest.get("*/bridges/config", (_req, res, ctx) => res(ctx.status(404))));
});

const rootA = `0x${"aa".repeat(32)}`;
const rootB = `0x${"bb".repeat(32)}`;
const directions: [string, ChainId, ChainId][] = [
  ["Neo N3 → Neo X", "neo_n3", "neo_x"],
  ["Neo X → Neo N3", "neo_x", "neo_n3"],
];

function sync(
  src: ChainId,
  dst: ChainId,
  change: Partial<BackendDirectionalInstanceSync>
): BackendDirectionalInstanceSync {
  return {
    id: `native-${src}`,
    bridge_type: "native",
    src_chain: src,
    dst_chain: dst,
    status: "synced",
    reason: "SYNCED",
    src_nonce: 10,
    dst_nonce: 10,
    delta_nonce: 0,
    src_root: rootA,
    dst_root: rootA,
    src_block_number: 1000,
    src_observed_at: "2026-11-19T09:00:00Z",
    dst_block_number: 2000,
    dst_observed_at: "2026-11-19T09:05:00Z",
    ...change,
  };
}

function render(instance: BackendDirectionalInstanceSync, withIndexer = false) {
  const src = instance.src_chain as ChainId;
  const dst = instance.dst_chain as ChainId;
  renderWithProviders(
    <BridgeDetailView
      history={{
        slug: "native",
        bridgeFamily: "native",
        label: "Native bridge",
        directions: [{ sourceChain: src, destinationChain: dst, rows: [] }],
      }}
      statuses={mapSyncInstancesToStatuses([instance])}
      indexerState={withIndexer ? liveIndexerState : undefined}
    />
  );
  const card = screen
    .getByRole("heading", { name: "Observed bridge state" })
    .closest("section") as HTMLElement;
  const pill = (text: string | RegExp) => within(card).getByText(text);
  return { card, pill };
}

describe.each(directions)("%s summary", (_label, src, dst) => {
  test("equal nonces and roots with a synced verdict are green", () => {
    const { card, pill } = render(sync(src, dst, {}));
    expect(within(card).getByLabelText("Operation: Synced")).toBeInTheDocument();
    expect(pill("0 nonce difference")).toHaveClass("text-emerald-500");
    expect(pill("✓ Roots match")).toHaveClass("text-emerald-500");
  });

  test("zero difference without a synced verdict stays neutral; the verdict stays visible", () => {
    const { card, pill } = render(
      sync(src, dst, { status: "source_ahead", reason: "SOURCE_NONCE_GREATER_THAN_DESTINATION" })
    );
    expect(within(card).getByLabelText("Operation: Pending")).toBeInTheDocument();
    expect(pill("0 nonce difference")).toHaveClass("text-muted-foreground");
    expect(pill("0 nonce difference")).not.toHaveClass("text-emerald-500");
  });

  test("differing roots at equal nonces show a mismatch, even against a synced verdict", () => {
    const { card, pill } = render(sync(src, dst, { dst_root: rootB }));
    expect(within(card).getByLabelText("Operation: Synced")).toBeInTheDocument();
    expect(pill("✕ Roots differ")).toHaveClass("text-red-400");
    expect(within(card).queryByText(/Roots match/)).toBeNull();
  });

  test("different nonces are different checkpoints, not a root mismatch", () => {
    const { card, pill } = render(
      sync(src, dst, {
        status: "root_mismatch",
        reason: "ROOT_MISMATCH_AT_EQUAL_NONCE",
        dst_nonce: 8,
        delta_nonce: 2,
        dst_root: rootB,
      })
    );
    // The backend's verdict is shown as reported, even where it contradicts the nonces.
    expect(within(card).getByLabelText("Operation: Root mismatch")).toBeInTheDocument();
    expect(pill("Destination behind by 2")).toHaveClass("text-amber-500");
    expect(pill("Different checkpoints")).toHaveClass("text-muted-foreground");
    expect(within(card).queryByText(/Roots (differ|match)/)).toBeNull();
  });

  test("a destination ahead of its source keeps its sign and warning", () => {
    const { pill } = render(sync(src, dst, { dst_nonce: 13, delta_nonce: -3 }));
    expect(pill("Destination ahead by 3")).toHaveClass("text-red-400");
    expect(pill("Different checkpoints")).toBeInTheDocument();
  });

  /** The middle comparison column of the nonce or state-root row. */
  const comparison = (card: HTMLElement, row: "Nonce" | "State Root") =>
    within(card).getByText(row).parentElement as HTMLElement;

  test.each([
    ["a missing source nonce", { src_nonce: undefined }],
    ["a missing destination nonce", { dst_nonce: undefined }],
  ])("%s leaves nonce and root comparisons unavailable", (_name, change) => {
    const { card } = render(sync(src, dst, { ...change, delta_nonce: 0 }));
    expect(comparison(card, "Nonce")).toHaveTextContent(/^NonceUnavailable$/);
    expect(comparison(card, "State Root")).toHaveTextContent(/^State RootUnavailable$/);
  });

  test.each([
    ["missing", undefined],
    ["malformed", "0xzz"],
  ])("a %s root at equal nonces is unavailable, not a mismatch", (_name, dstRoot) => {
    const { card } = render(sync(src, dst, { dst_root: dstRoot }));
    expect(comparison(card, "Nonce")).toHaveTextContent("0 nonce difference");
    expect(comparison(card, "State Root")).toHaveTextContent(/^State RootUnavailable$/);
  });

  test("no hardcoded indexer badge; liveness keeps its own display", () => {
    const { card } = render(sync(src, dst, {}), true);
    expect(within(card).queryByLabelText(/^Indexer:/)).toBeNull();
    expect(within(card).queryByText("Unknown")).toBeNull();
    expect(within(card).getByRole("heading", { name: "Indexer liveness" })).toBeInTheDocument();
  });
});

describe.each(directions)("%s observations", (label, src, dst) => {
  const srcLabel = label.split(" → ")[0];
  const dstLabel = label.split(" → ")[1];
  const side = (card: HTMLElement, name: string) =>
    within(card).getByRole("heading", { name }).parentElement as HTMLElement;

  test("genuine block heights and times render for both sides", () => {
    const { card } = render(sync(src, dst, {}));
    const request = side(card, `Latest source request · ${srcLabel}`);
    const relay = side(card, `Latest destination relay · ${dstLabel}`);
    expect(within(request).getByText("Block #1,000")).toBeInTheDocument();
    expect(within(request).getByTitle("2026-11-19T09:00:00Z")).toHaveTextContent(/^Block time /);
    expect(within(relay).getByText("Block #2,000")).toBeInTheDocument();
    expect(within(relay).getByTitle("2026-11-19T09:05:00Z")).toHaveTextContent(/^Block time /);
    expect(card).not.toHaveTextContent("Synthetic");
  });

  test("synthetic observations say so and are not filled from the indexer or the other chain", () => {
    const { card } = render(
      sync(src, dst, {
        src_synthetic: true,
        src_block_number: undefined,
        src_observed_at: undefined,
        dst_synthetic: true,
        dst_block_number: undefined,
        dst_observed_at: undefined,
      }),
      true
    );
    const request = side(card, `Latest source request · ${srcLabel}`);
    const relay = side(card, `Latest destination relay · ${dstLabel}`);
    for (const [element, note] of [
      [request, "Synthetic source observation (no source request observed)"],
      [relay, "Synthetic destination observation (no arrival observed)"],
    ] as const) {
      expect(within(element).getByText("Block Unavailable")).toBeInTheDocument();
      expect(within(element).getByText("Block time Unavailable")).toBeInTheDocument();
      expect(within(element).getByText(note)).toBeInTheDocument();
    }
    // The indexer's own heights (123 and 456) appear only in the liveness display.
    expect(request).not.toHaveTextContent(/#123|#456/);
    expect(relay).not.toHaveTextContent(/#123|#456/);
  });

  test("absent observations without a synthetic flag are plainly unavailable", () => {
    const { card } = render(
      sync(src, dst, { src_block_number: undefined, src_observed_at: undefined })
    );
    const request = side(card, `Latest source request · ${srcLabel}`);
    expect(within(request).getByText("Block Unavailable")).toBeInTheDocument();
    expect(within(request).getByText("Block time Unavailable")).toBeInTheDocument();
    expect(request).not.toHaveTextContent("Synthetic");
  });
});

test("page order: observed state, contract state, configuration, then history", async () => {
  render(sync("neo_n3", "neo_x", {}));
  await screen.findAllByText("This indexer does not provide bridge configuration.");
  // The history section is headed by its direction.
  const headings = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
  expect(headings).toEqual([
    "Observed bridge state",
    "Contract state",
    "Configuration",
    "Neo N3 → Neo X",
  ]);
});

test.each([
  ["source", "No source request observed"],
  ["destination", "No destination execution required"],
] as const)("the side panel explains a synthetic %s by its own side", (side, text) => {
  renderWithProviders(
    <BridgeSideStatePanel
      label={side}
      chainId="neo_n3"
      side={side}
      state={{ synthetic: true, nonce: 1 }}
    />
  );
  expect(screen.getByText(text)).toBeInTheDocument();
});
