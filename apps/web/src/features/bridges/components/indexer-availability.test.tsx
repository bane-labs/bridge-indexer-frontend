import { screen, within } from "@testing-library/react";
import { rest } from "msw";
import nodeFetch, { Headers as NodeHeaders } from "node-fetch";
import { URL as NodeURL } from "url";

import BridgeDirectionPage, {
  dynamic as directionDynamic,
} from "@/app/bridges/[bridgeSlug]/[direction]/page";
import HomePage, { dynamic as homeDynamic } from "@/app/page";
import { serverEnv } from "@/env";
import { ServerEnvSchema } from "@/schemas/env/server-runtime-config";
import { renderWithProviders, server } from "@/test";
import { detailOperation, detailSync, legacyBridgeHealth } from "@/test/fixtures/bridge-health";

// MSW v1 intercepts Node's HTTP transport rather than the native fetch transport.
const originalFetch = global.fetch;
const originalHeaders = global.Headers;
const originalURL = global.URL;
const originalApiURL = process.env.NEXT_PUBLIC_API_URL;
const originalMaintenance = process.env.INDEXER_MAINTENANCE;

beforeAll(() => {
  global.URL = NodeURL as unknown as typeof global.URL;
  global.fetch = nodeFetch as unknown as typeof global.fetch;
  global.Headers = NodeHeaders as unknown as typeof global.Headers;
});

afterAll(() => {
  global.fetch = originalFetch;
  global.Headers = originalHeaders;
  global.URL = originalURL;
  if (originalApiURL === undefined) delete process.env.NEXT_PUBLIC_API_URL;
  else process.env.NEXT_PUBLIC_API_URL = originalApiURL;
});

const requests: string[] = [];
const record = (req: { url: URL }) => {
  requests.push(req.url.pathname);
};

beforeEach(() => {
  process.env.NEXT_PUBLIC_API_URL = "http://localhost:3000/api";
  delete process.env.INDEXER_MAINTENANCE;
  requests.length = 0;
  server.events.on("request:start", record);
  // 500s are not retried by the API client, keeping failures immediate.
  server.use(
    rest.get("*/indexer/state", (_req, res, ctx) => res(ctx.status(500))),
    rest.get("*/health", (_req, res, ctx) => res(ctx.json(legacyBridgeHealth))),
    rest.get("*/sync/instances", (_req, res, ctx) => res(ctx.json([detailSync]))),
    rest.get("*/operations", (_req, res, ctx) =>
      res(ctx.json({ operations: [detailOperation], total: 1 }))
    )
  );
});

afterEach(() => {
  jest.restoreAllMocks();
  server.events.removeListener("request:start", record);
  if (originalMaintenance === undefined) delete process.env.INDEXER_MAINTENANCE;
  else process.env.INDEXER_MAINTENANCE = originalMaintenance;
});

const MAINTENANCE_MESSAGE =
  "We’re updating the bridge indexer. Transaction history and status are temporarily unavailable. Please check back later.";
const UNAVAILABLE_MESSAGE = "We can’t load bridge data right now. Please try again shortly.";

const detailPage = (bridgeSlug = "token-pair-aaa-bbb", direction = "n3-to-x") =>
  BridgeDirectionPage({ params: Promise.resolve({ bridgeSlug, direction }) });

const settle = () => new Promise((resolve) => setTimeout(resolve, 300));

describe("maintenance mode", () => {
  test.each([
    ["dashboard", async () => HomePage()],
    ["bridge detail direct link", () => detailPage()],
    ["native detail direct link", () => detailPage("native", "x-to-n3")],
  ])("%s shows the notice and makes no indexer requests", async (_name, page) => {
    process.env.INDEXER_MAINTENANCE = "true";
    const { queryClient } = renderWithProviders(await page());

    expect(screen.getByRole("heading", { level: 1, name: "Indexer maintenance" })).toBeVisible();
    expect(screen.getByText(MAINTENANCE_MESSAGE)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /retry/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/temporarily unavailable$/)).not.toBeInTheDocument();

    await settle();
    expect(requests).toEqual([]);
    // No query exists, so nothing can fetch or poll later.
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
  });

  test("pages are never prerendered and follow the running server's setting", async () => {
    expect(homeDynamic).toBe("force-dynamic");
    expect(directionDynamic).toBe("force-dynamic");

    process.env.INDEXER_MAINTENANCE = "false";
    const normal = renderWithProviders(await detailPage());
    expect(await screen.findByRole("table")).toBeInTheDocument();
    expect(requests).toEqual(expect.arrayContaining(["/api/operations", "/api/sync/instances"]));
    expect(screen.queryByText("Indexer maintenance")).not.toBeInTheDocument();
    normal.unmount();

    requests.length = 0;
    process.env.INDEXER_MAINTENANCE = "true";
    renderWithProviders(await detailPage());
    expect(screen.getByText("Indexer maintenance")).toBeInTheDocument();
    await settle();
    expect(requests).toEqual([]);
  });

  test("the real schema enables maintenance only for true and defaults to off", () => {
    const setting = ServerEnvSchema.INDEXER_MAINTENANCE;
    expect(setting.parse("true")).toBe(true);
    expect(setting.parse("false")).toBe(false);
    expect(setting.parse("TRUE")).toBe(false);
    expect(setting.parse(undefined)).toBeUndefined();
  });

  test("an unvalidated raw string does not enable maintenance", async () => {
    // With SKIP_ENV_VALIDATION=true the env module returns raw strings.
    const raw = jest.spyOn(serverEnv, "INDEXER_MAINTENANCE", "get");
    raw.mockReturnValue("false" as unknown as boolean);
    renderWithProviders(HomePage());
    expect(await screen.findByRole("table")).toBeInTheDocument();
    expect(screen.queryByText("Indexer maintenance")).not.toBeInTheDocument();
  });

  test("values other than true keep normal mode", async () => {
    process.env.INDEXER_MAINTENANCE = "TRUE";
    renderWithProviders(HomePage());
    expect(await screen.findByRole("table")).toBeInTheDocument();
    expect(screen.queryByText("Indexer maintenance")).not.toBeInTheDocument();
  });
});

describe("dashboard outage", () => {
  test("failing core requests show the outage notice and Retry recovers", async () => {
    let failing = true;
    server.use(
      rest.get("*/health", (_req, res, ctx) =>
        failing ? res(ctx.status(500)) : res(ctx.json(legacyBridgeHealth))
      ),
      rest.get("*/sync/instances", (_req, res, ctx) =>
        failing
          ? res(ctx.status(500), ctx.json({ error: "leveldb: closed" }))
          : res(ctx.delay(400), ctx.json([detailSync]))
      )
    );
    const { user } = renderWithProviders(HomePage());

    const heading = await screen.findByRole("heading", {
      level: 1,
      name: "Indexer temporarily unavailable",
    });
    expect(heading).toBeVisible();
    expect(screen.getByRole("alert")).toHaveTextContent(UNAVAILABLE_MESSAGE);
    expect(screen.queryByText(/leveldb|500|error/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/paused|down/i)).not.toBeInTheDocument();

    failing = false;
    const retry = screen.getByRole("button", { name: "Retry" });
    await user.click(retry);
    const retrying = await screen.findByRole("button", { name: "Retrying…" });
    expect(retrying).toHaveAttribute("aria-disabled", "true");
    expect(retrying).toHaveFocus();

    expect(await screen.findByRole("table")).toBeInTheDocument();
    expect(screen.queryByText("Indexer temporarily unavailable")).not.toBeInTheDocument();
  });

  test("a failed poll after loading keeps the dashboard with a refresh warning", async () => {
    const { queryClient } = renderWithProviders(HomePage());
    expect(await screen.findByRole("table")).toBeInTheDocument();

    server.use(
      rest.get("*/health", (_req, res, ctx) => res(ctx.status(500))),
      rest.get("*/sync/instances", (_req, res, ctx) => res(ctx.status(500)))
    );
    await queryClient.refetchQueries({ queryKey: ["bridge-dashboard"] });

    expect(
      await screen.findByText("Could not refresh bridge data. Showing the last loaded data.")
    ).toBeInTheDocument();
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.queryByText("Indexer temporarily unavailable")).not.toBeInTheDocument();
  });

  test("a failed Retry keeps the notice", async () => {
    server.use(
      rest.get("*/health", (_req, res, ctx) => res(ctx.status(500))),
      rest.get("*/sync/instances", (_req, res, ctx) => res(ctx.status(500)))
    );
    const { user } = renderWithProviders(HomePage());
    await user.click(await screen.findByRole("button", { name: "Retry" }));
    expect(await screen.findByRole("button", { name: "Retry" })).toBeInTheDocument();
    expect(screen.getByText("Indexer temporarily unavailable")).toBeInTheDocument();
  });

  test("a failed sync request keeps the health section", async () => {
    server.use(rest.get("*/sync/instances", (_req, res, ctx) => res(ctx.status(500))));
    renderWithProviders(HomePage());
    expect(await screen.findByText(/could not load bridge sync state/i)).toBeInTheDocument();
    expect(screen.getByText("All directions unpaused")).toBeInTheDocument();
    expect(screen.queryByText("Indexer temporarily unavailable")).not.toBeInTheDocument();
  });

  test("a failed health request keeps the sync table", async () => {
    server.use(rest.get("*/health", (_req, res, ctx) => res(ctx.status(500))));
    renderWithProviders(HomePage());
    expect(await screen.findByRole("table")).toBeInTheDocument();
    expect(screen.getByText("Could not load bridge health.")).toBeInTheDocument();
    expect(screen.queryByText("Indexer temporarily unavailable")).not.toBeInTheDocument();
  });

  test("an empty response is an empty state, not an outage", async () => {
    server.use(rest.get("*/sync/instances", (_req, res, ctx) => res(ctx.json([]))));
    renderWithProviders(HomePage());
    expect(await screen.findByText("No bridges configured")).toBeInTheDocument();
    expect(screen.queryByText("Indexer temporarily unavailable")).not.toBeInTheDocument();
  });
});

describe("bridge detail outage", () => {
  test("failing history and state show the outage notice and Retry recovers", async () => {
    let failing = true;
    server.use(
      rest.get("*/operations", (_req, res, ctx) =>
        failing
          ? res(ctx.status(500))
          : res(ctx.delay(400), ctx.json({ operations: [detailOperation], total: 1 }))
      ),
      rest.get("*/sync/instances", (_req, res, ctx) =>
        failing ? res(ctx.status(500)) : res(ctx.delay(400), ctx.json([detailSync]))
      )
    );
    const { user } = renderWithProviders(await detailPage());

    expect(
      await screen.findByRole("heading", { level: 1, name: "Indexer temporarily unavailable" })
    ).toBeVisible();
    expect(screen.queryByText(/could not load/i)).not.toBeInTheDocument();

    failing = false;
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByRole("button", { name: "Retrying…" })).toHaveFocus();
    const table = await screen.findByRole("table");
    expect(within(table).getByRole("button", { name: "View operation 42 details" })).toBeVisible();
    expect(screen.queryByText("Indexer temporarily unavailable")).not.toBeInTheDocument();
  });

  test("failed polls after loading keep the detail view with section errors", async () => {
    const { queryClient } = renderWithProviders(await detailPage());
    expect(await screen.findByRole("table")).toBeInTheDocument();

    server.use(
      rest.get("*/operations", (_req, res, ctx) => res(ctx.status(500))),
      rest.get("*/sync/instances", (_req, res, ctx) => res(ctx.status(500)))
    );
    await queryClient.refetchQueries();

    expect(await screen.findByText("Could not load operation history.")).toBeInTheDocument();
    expect(screen.getByText("Could not load directional bridge state.")).toBeInTheDocument();
    expect(screen.queryByText("Indexer temporarily unavailable")).not.toBeInTheDocument();
  });

  test("a failed history request keeps the observed bridge state", async () => {
    server.use(rest.get("*/operations", (_req, res, ctx) => res(ctx.status(500))));
    renderWithProviders(await detailPage());
    expect(await screen.findByText("Could not load operation history.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Observed bridge state" })).toBeInTheDocument();
    expect(screen.queryByText("Indexer temporarily unavailable")).not.toBeInTheDocument();
  });

  test("a failed state request keeps the operation history", async () => {
    server.use(rest.get("*/sync/instances", (_req, res, ctx) => res(ctx.status(500))));
    renderWithProviders(await detailPage());
    expect(await screen.findByText("Could not load directional bridge state.")).toBeInTheDocument();
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.queryByText("Indexer temporarily unavailable")).not.toBeInTheDocument();
  });

  test("empty history is an empty state, not an outage", async () => {
    server.use(
      rest.get("*/operations", (_req, res, ctx) => res(ctx.json({ operations: [], total: 0 })))
    );
    renderWithProviders(await detailPage());
    expect(await screen.findByText("Observed bridge state")).toBeInTheDocument();
    expect(screen.queryByRole("table", { name: /operation/i })).not.toBeInTheDocument();
    expect(screen.queryByText("Indexer temporarily unavailable")).not.toBeInTheDocument();
    expect(screen.queryByText(/could not load/i)).not.toBeInTheDocument();
  });
});
