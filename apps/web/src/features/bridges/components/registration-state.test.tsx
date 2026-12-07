import { screen, within } from "@testing-library/react";
import { rest } from "msw";
import nodeFetch, { Headers as NodeHeaders } from "node-fetch";
import { URL as NodeURL } from "url";

import { renderWithProviders, server } from "@/test";

import { mapSyncInstancesToStatuses } from "../lib/sync-instance-mapper";

import { BridgeDashboardClient } from "./bridge-dashboard-client";
import { BridgeDetailView } from "./bridge-detail-view";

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
  server.use(
    rest.get("*/bridges/config", (_req, res, ctx) => res(ctx.status(404))),
    rest.get("*/health", (_req, res, ctx) => res(ctx.status(404))),
    rest.get("*/indexer/state", (_req, res, ctx) => res(ctx.status(404)))
  );
});

const zeroRoot = `0x${"00".repeat(32)}`;
const nrp = [
  "789518aa302b571e3e825f2c85a01ad731014a45",
  "4c07a3f9ef7fba16661f715b84a1e2748beae964",
]; // gitleaks:allow (public token contracts)

/**
 * Recorded: production GET /sync/instances on 2026-12-07 (backend #72 deployed). NRP was
 * registered before registrations were indexed, so both sides are known from contract state only.
 */
const recordedNrp: BackendDirectionalInstanceSync[] = [
  {
    id: `token|neo_n3->neo_x|${nrp[0]}|${nrp[1]}`,
    bridge_type: "token",
    src_chain: "neo_n3",
    dst_chain: "neo_x",
    src_token: nrp[0],
    dst_token: nrp[1],
    src_token_symbol: "NRP",
    status: "synced",
    delta_nonce: 0,
    src_nonce: 0,
    dst_nonce: 0,
    src_root: zeroRoot,
    dst_root: zeroRoot,
    src_initial: true,
    dst_initial: true,
    src_initial_evidence: "contract_state",
    dst_initial_evidence: "contract_state",
    reason: "SYNCED",
  },
  {
    id: `token|neo_x->neo_n3|${nrp[1]}|${nrp[0]}`,
    bridge_type: "token",
    src_chain: "neo_x",
    dst_chain: "neo_n3",
    src_token: nrp[1],
    dst_token: nrp[0],
    dst_token_symbol: "NRP",
    status: "synced",
    delta_nonce: 0,
    src_nonce: 0,
    dst_nonce: 0,
    src_root: zeroRoot,
    dst_root: zeroRoot,
    src_initial: true,
    dst_initial: true,
    src_initial_evidence: "contract_state",
    dst_initial_evidence: "contract_state",
    reason: "SYNCED",
  },
];

/** Synthetic: the same pair once its registration events are indexed (registration_event). */
const indexedNrp = recordedNrp.map((instance) => ({
  ...instance,
  src_initial_evidence: "registration_event" as const,
  dst_initial_evidence: "registration_event" as const,
  src_block_number: instance.src_chain === "neo_n3" ? 15500000 : 8500000,
  src_observed_at: "2026-12-06T20:00:00Z",
  dst_block_number: instance.dst_chain === "neo_n3" ? 15500000 : 8500000,
  dst_observed_at: "2026-12-06T20:05:00Z",
}));

describe("mapping", () => {
  test("a registration is not activity; its indexed time is the registration's", () => {
    const [contract] = mapSyncInstancesToStatuses(recordedNrp);
    expect(contract!.lastUpdatedAt).toBeUndefined();
    expect(contract!.registration).toEqual({ at: undefined });
    const [indexed] = mapSyncInstancesToStatuses(indexedNrp);
    expect(indexed!.lastUpdatedAt).toBeUndefined();
    expect(indexed!.registration).toEqual({ at: "2026-12-06T20:05:00Z" });
  });

  test("a request is activity even when the other side registered later", () => {
    // The Neo X side registered at 20:05, after the N3 request at 19:00; registration is not activity.
    const [status] = mapSyncInstancesToStatuses([
      {
        ...indexedNrp[0]!,
        status: "source_ahead",
        reason: "SOURCE_NONCE_GREATER_THAN_DESTINATION",
        src_nonce: 1,
        delta_nonce: 1,
        src_initial: undefined,
        src_initial_evidence: undefined,
        src_observed_at: "2026-12-06T19:00:00Z",
      },
    ]);
    expect(status!.lastUpdatedAt).toBe("2026-12-06T19:00:00Z");
    expect(status!.registration).toBeUndefined();
  });

  test.each([
    [
      "requests without an indexed time",
      { src_nonce: 5, delta_nonce: 5, src_initial: undefined, src_initial_evidence: undefined },
    ],
    [
      "a source not yet indexed (MISSING_STATE)",
      {
        status: "unknown" as const,
        reason: "MISSING_STATE" as const,
        src_nonce: undefined,
        src_root: undefined,
        delta_nonce: undefined,
        src_initial: undefined,
        src_initial_evidence: undefined,
      },
    ],
  ])("a registered destination with %s never claims no operations", (_name, change) => {
    const [status] = mapSyncInstancesToStatuses([{ ...recordedNrp[0]!, ...change }]);
    expect(status!.lastUpdatedAt).toBeUndefined();
    expect(status!.registration).toBeUndefined();
  });

  test("an older response without the fields keeps the newest observation", () => {
    const [status] = mapSyncInstancesToStatuses([
      { ...indexedNrp[0]!, src_initial: undefined, dst_initial: undefined },
    ]);
    expect(status!.lastUpdatedAt).toBe("2026-12-06T20:05:00Z");
    expect(status!.registration).toBeUndefined();
  });
});

describe("dashboard Last activity", () => {
  async function cells(instances: BackendDirectionalInstanceSync[]) {
    server.use(rest.get("*/sync/instances", (_req, res, ctx) => res(ctx.json(instances))));
    renderWithProviders(<BridgeDashboardClient />);
    const table = await screen.findByRole("table");
    const headers = within(table).getAllByRole("columnheader");
    const column = headers.findIndex((header) => header.textContent === "Last activity");
    expect(column).toBeGreaterThan(-1);
    expect(within(table).queryByText("Updated")).toBeNull();
    return within(table)
      .getAllByRole("link")
      .map((row) => within(row).getAllByRole("cell")[column]!);
  }

  test("recorded NRP: No operations yet, not Unknown", async () => {
    for (const cell of await cells(recordedNrp)) {
      expect(cell).toHaveTextContent(/^No operations yet$/);
      expect(cell).toHaveAttribute(
        "title",
        "Registered; no request or relay yet. The registration's time is not indexed."
      );
    }
  });

  test("an indexed registration shows when it happened", async () => {
    for (const cell of await cells(indexedNrp)) {
      expect(cell).toHaveTextContent(/^Registered .+ ago$/);
      expect(cell).toHaveAttribute("title", "2026-12-06T20:05:00Z");
    }
  });

  test.each([
    ["ahead of this clock", "2099-01-01T00:00:00Z", /^Registered just now$/],
    ["unparseable", "not a time", /^Registered$/],
  ])("a registration time %s still reads as a registration", async (_name, at, text) => {
    const [cell] = await cells([{ ...indexedNrp[0]!, src_observed_at: at, dst_observed_at: at }]);
    expect(cell).toHaveTextContent(text);
  });

  test("a registered destination with unindexed requests reads Unknown, not No operations yet", async () => {
    const [cell] = await cells([
      {
        ...recordedNrp[0]!,
        src_nonce: 5,
        delta_nonce: 5,
        src_initial: undefined,
        src_initial_evidence: undefined,
      },
    ]);
    expect(cell).toHaveTextContent(/^Unknown$/);
  });

  test("activity and missing data are unchanged", async () => {
    const [active, missing] = await cells([
      { ...indexedNrp[0]!, src_initial: undefined, dst_initial: undefined },
      {
        ...recordedNrp[1]!,
        src_initial: undefined,
        dst_initial: undefined,
        src_initial_evidence: undefined,
        dst_initial_evidence: undefined,
      },
    ]);
    expect(active).toHaveTextContent(/ago$/);
    expect(active).not.toHaveTextContent("Registered");
    expect(missing).toHaveTextContent(/^Unknown$/);
  });
});

describe.each([
  ["Neo N3 → Neo X", 0, "Neo N3", "Neo X"],
  ["Neo X → Neo N3", 1, "Neo X", "Neo N3"],
] as const)("%s summary", (_label, index, srcLabel, dstLabel) => {
  function render(instance: BackendDirectionalInstanceSync) {
    renderWithProviders(
      <BridgeDetailView
        history={{
          slug: "token-pair",
          bridgeFamily: "token",
          label: "NRP bridge",
          directions: [
            {
              sourceChain: instance.src_chain as ChainId,
              destinationChain: instance.dst_chain as ChainId,
              rows: [],
            },
          ],
        }}
        statuses={mapSyncInstancesToStatuses([instance])}
      />
    );
    const card = screen
      .getByRole("heading", { name: "Observed bridge state" })
      .closest("section") as HTMLElement;
    const side = (name: string) =>
      within(card).getByRole("heading", { name }).parentElement as HTMLElement;
    return {
      card,
      source: side(`Source · ${srcLabel}`),
      destination: side(`Destination · ${dstLabel}`),
    };
  }

  test("recorded contract-state registration: confirmed, with no block or time rows", () => {
    const { card, source, destination } = render(recordedNrp[index]!);
    expect(card).not.toHaveTextContent(/Latest (source request|destination relay)/);
    expect(source).toHaveTextContent(
      "Registered, no request yetRegistration confirmed by contract state (block not indexed)"
    );
    expect(destination).toHaveTextContent(
      "Registered, no relay yetRegistration confirmed by contract state (block not indexed)"
    );
    for (const side of [source, destination]) {
      expect(side).not.toHaveTextContent(/Unavailable|Block|Registration time/);
    }
  });

  test("indexed registration: block and time of the registration", () => {
    const instance = indexedNrp[index]!;
    const { source, destination } = render(instance);
    expect(source).toHaveTextContent(
      `Registered at block #${instance.src_block_number!.toLocaleString("en-US")}`
    );
    expect(within(source).getByTitle("2026-12-06T20:00:00Z")).toHaveTextContent(
      /^Registration time .+ ago$/
    );
    expect(destination).toHaveTextContent("Registered, no relay yet");
    expect(within(destination).getByTitle("2026-12-06T20:05:00Z")).toHaveTextContent(
      /^Registration time /
    );
  });

  test("a mixed direction: a real request, and a destination still registered", () => {
    const { card } = (() => {
      renderWithProviders(
        <BridgeDetailView
          history={{
            slug: "token-pair",
            bridgeFamily: "token",
            label: "NRP bridge",
            directions: [
              {
                sourceChain: recordedNrp[index]!.src_chain as ChainId,
                destinationChain: recordedNrp[index]!.dst_chain as ChainId,
                rows: [],
              },
            ],
          }}
          statuses={mapSyncInstancesToStatuses([
            {
              ...recordedNrp[index]!,
              src_nonce: 1,
              delta_nonce: 1,
              src_initial: undefined,
              src_initial_evidence: undefined,
              src_block_number: 123,
              src_observed_at: "2026-12-07T09:00:00Z",
            },
          ])}
        />
      );
      return {
        card: screen
          .getByRole("heading", { name: "Observed bridge state" })
          .closest("section") as HTMLElement,
      };
    })();
    const request = within(card).getByRole("heading", {
      name: `Latest source request · ${srcLabel}`,
    }).parentElement as HTMLElement;
    expect(request).toHaveTextContent("Block #123");
    expect(request).not.toHaveTextContent("Registered");
    expect(
      within(card).getByRole("heading", { name: `Destination · ${dstLabel}` }).parentElement
    ).toHaveTextContent("Registered, no relay yet");
  });

  test("an unknown evidence value claims no provenance", () => {
    const { source } = render({
      ...recordedNrp[index]!,
      src_initial_evidence: "something_new" as never,
    });
    expect(source).toHaveTextContent(/^Source · .+Registered, no request yet$/);
  });
});
