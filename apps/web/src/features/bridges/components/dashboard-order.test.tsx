import { screen, within } from "@testing-library/react";
import { rest } from "msw";
import nodeFetch, { Headers as NodeHeaders } from "node-fetch";
import { URL as NodeURL } from "url";

import { renderWithProviders, server } from "@/test";

import { BridgeDashboardClient } from "./bridge-dashboard-client";

import type { BackendDirectionalInstanceSync } from "../types/backend-api";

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

const root = `0x${"aa".repeat(32)}`;
const neo = [
  "ef4073a0f2b305a38ec4050e4d3d28bc40ea63f5",
  "c28736dc83f4fd43d6fb832fd93c3ee7bb26828f",
]; // gitleaks:allow (public token contracts)
const ndmeme = [
  "57d1761945697a2257be76b756dcc9c19b512ff1",
  "e816dee05cf6d0f2a57eb4c489241d8326b5d106",
]; // gitleaks:allow (public token contracts)

function sync(
  family: BackendDirectionalInstanceSync["bridge_type"],
  src: "neo_n3" | "neo_x",
  extra: Partial<BackendDirectionalInstanceSync> = {}
): BackendDirectionalInstanceSync {
  return {
    id: `${family}|${src}|${extra.src_token ?? ""}`,
    bridge_type: family,
    src_chain: src,
    dst_chain: src === "neo_n3" ? "neo_x" : "neo_n3",
    status: "synced",
    reason: "SYNCED",
    src_nonce: 5,
    dst_nonce: 5,
    delta_nonce: 0,
    src_root: root,
    dst_root: root,
    ...extra,
  };
}

function token(src: "neo_n3" | "neo_x", symbol: string, [n3, x]: string[]) {
  return sync("token", src, {
    src_token: src === "neo_n3" ? n3 : x,
    dst_token: src === "neo_n3" ? x : n3,
    src_token_symbol: symbol,
  });
}

/** In the order the production API happened to return them, not sorted. */
const unsorted = [
  sync("message", "neo_n3"),
  sync("message", "neo_x"),
  sync("native", "neo_n3"),
  sync("native", "neo_x"),
  token("neo_n3", "NDMEME", ndmeme),
  token("neo_n3", "NEO", neo),
  token("neo_x", "NEO", neo),
  token("neo_x", "NDMEME", ndmeme),
];

async function renderedOrder(instances: BackendDirectionalInstanceSync[]) {
  server.use(
    rest.get("*/sync/instances", (_req, res, ctx) => res(ctx.json(instances))),
    rest.get("*/health", (_req, res, ctx) => res(ctx.status(404))),
    rest.get("*/indexer/state", (_req, res, ctx) => res(ctx.status(404)))
  );
  renderWithProviders(<BridgeDashboardClient />);
  const table = await screen.findByRole("table");
  return within(table)
    .getAllByRole("link")
    .map((row) => row.getAttribute("aria-label")?.replace(/^View | bridge details$/g, ""));
}

test("the dashboard lists bridges in order, Neo N3 → Neo X first", async () => {
  expect(await renderedOrder(unsorted)).toEqual([
    "Neo N3 → Neo X Native (GAS)",
    "Neo X → Neo N3 Native (GAS)",
    "Neo N3 → Neo X NDMEME",
    "Neo X → Neo N3 NDMEME",
    "Neo N3 → Neo X NEO",
    "Neo X → Neo N3 NEO",
    "Neo N3 → Neo X Message",
    "Neo X → Neo N3 Message",
  ]);
});

test("a bridge reported with a root mismatch moves to the top", async () => {
  const instances = unsorted.map((instance) =>
    instance.id === "token|neo_x|" + neo[1]
      ? {
          ...instance,
          status: "root_mismatch" as const,
          reason: "ROOT_MISMATCH_AT_EQUAL_NONCE" as const,
        }
      : instance
  );
  const order = await renderedOrder(instances);
  expect(order[0]).toBe("Neo X → Neo N3 NEO");
  expect(order.slice(1)).toEqual([
    "Neo N3 → Neo X Native (GAS)",
    "Neo X → Neo N3 Native (GAS)",
    "Neo N3 → Neo X NDMEME",
    "Neo X → Neo N3 NDMEME",
    "Neo N3 → Neo X NEO",
    "Neo N3 → Neo X Message",
    "Neo X → Neo N3 Message",
  ]);
});

test("the column names the bridge, which may carry an asset or messages", async () => {
  await renderedOrder(unsorted);
  const headers = within(screen.getByRole("table"))
    .getAllByRole("columnheader")
    .map((header) => header.textContent);
  expect(headers).toContain("Bridge");
  expect(headers).not.toContain("Asset");
  expect(screen.getByPlaceholderText("Search bridge, type or direction…")).toBeInTheDocument();
});
