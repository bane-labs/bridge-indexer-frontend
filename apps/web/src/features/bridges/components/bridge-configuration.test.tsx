import { screen, within } from "@testing-library/react";
import { rest } from "msw";
import nodeFetch, { Headers as NodeHeaders } from "node-fetch";
import { URL as NodeURL } from "url";

import { renderWithProviders, server } from "@/test";
import {
  recordedBridgeConfig,
  recordedN3MessageFlagsConfig,
  recordedNdmemePairId,
  syntheticIncompleteDiscoveryConfig,
  syntheticMismatchConfig,
  syntheticMissingMetadataConfig,
  syntheticOneSidedConfig,
  syntheticPartialFailureConfig,
  syntheticPartialPairConfig,
  syntheticStaleConfig,
  syntheticStartupConfig,
} from "@/test/fixtures/bridge-config";

import { BridgeConfiguration } from "./bridge-configuration";

import type { BackendBridgeConfig } from "../types/backend-api";
import type { BridgeFamily, ChainId } from "../types/bridge";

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

function render(
  config: BackendBridgeConfig | number,
  family: BridgeFamily,
  { from = "neo_n3", pair }: { from?: ChainId; pair?: string } = {}
) {
  server.use(
    rest.get("*/bridges/config", (_req, res, ctx) =>
      typeof config === "number" ? res(ctx.status(config)) : res(ctx.json(config))
    )
  );
  return renderWithProviders(
    <BridgeConfiguration
      family={family}
      sourceChain={from}
      destinationChain={from === "neo_n3" ? "neo_x" : "neo_n3"}
      tokenPairId={pair}
    />
  );
}

const section = (name: string) =>
  screen.getByRole("heading", { name, level: 2 }).closest("section")!;

/** The chain panels of a section, in order. */
function panels(name: string) {
  return within(section(name))
    .getAllByRole("heading", { level: 3 })
    .map(
      (heading) => (heading.closest("[data-slot=card]") ?? heading.parentElement!) as HTMLElement
    );
}

function value(panel: HTMLElement, label: string) {
  return within(panel).getByText(label, { selector: "dt" }).nextElementSibling as HTMLElement;
}

async function loaded(text = "Configuration") {
  await screen.findAllByText(/^Read |Stale|Unavailable|Pending|lists no pair|does not identify/);
  return panels(text);
}

test("recorded native bridge: both chains' settings, fee assets and units", async () => {
  render(recordedBridgeConfig, "native");
  const [n3, x] = await loaded();
  expect(within(n3!).getByRole("heading")).toHaveTextContent("Neo N3");
  expect(within(x!).getByRole("heading")).toHaveTextContent("Neo X");

  expect(value(n3!, "Deposit fee")).toHaveTextContent(
    "0.01 GAS" + "Paid in Neo N3 token 0xd2a4cff31913016155e38e474a2c06d08be276cf"
  );
  expect(value(n3!, "Maximum deposit")).toHaveTextContent(/^10,000 GAS$/);
  expect(value(x!, "Withdrawal fee")).toHaveTextContent("0.03 GAS" + "Paid in Neo X native coin");
  expect(value(x!, "Maximum withdrawal")).toHaveTextContent(/^100,000 GAS$/);
  expect(value(x!, "Decimal scaling exponent")).toHaveTextContent(
    "101010 to the power of 10 (exponent 10, not a multiplier)" +
      "An amount on Neo X is the shared bridged amount × 10^10. Withdrawals must be a multiple of 10^10 base units."
  );
  expect(value(n3!, "Withdrawals per batch (max)")).toHaveTextContent(/^100$/);

  // Snapshot provenance: Neo X at a block, N3 at that height or later.
  expect(n3).toHaveTextContent("at height #15,383,750 or later");
  expect(x).toHaveTextContent("at block #8,476,172");
  expect(screen.queryByText(/Stale|Pending|Unavailable/)).toBeNull();
});

test("recorded native bridge, N3 → Neo X: only this direction's contract nonces and roots", async () => {
  render(recordedBridgeConfig, "native");
  const [n3, x] = await loaded("Contract state");
  expect(value(n3!, "Outgoing · Neo N3 → Neo X")).toHaveTextContent(/^Nonce 3,029Root 0x3f65e931/);
  expect(value(x!, "Incoming · Neo N3 → Neo X")).toHaveTextContent(/^Nonce 3,029/);
  expect(value(n3!, "Total deposited")).toHaveTextContent("144,693.11365594 GAS");
  // The opposite direction (withdrawal nonce 2,267) is not shown, nor any unpaused flag.
  expect(section("Contract state")).not.toHaveTextContent("2,267");
  expect(value(n3!, "Pause flags")).toHaveTextContent(/^PausedNot paused$/);
  expect(value(x!, "Pause flags")).toHaveTextContent(/^PausedNot paused$/);
  expect(section("Contract state")).toHaveTextContent(
    "These are contract reads, not the indexed observations above."
  );
});

test("Neo X → N3 shows the Neo X panel first with the withdrawal state", async () => {
  render(recordedBridgeConfig, "native", { from: "neo_x" });
  const [x, n3] = await loaded("Contract state");
  expect(within(x!).getByRole("heading")).toHaveTextContent("Neo X");
  expect(value(x!, "Outgoing · Neo X → Neo N3")).toHaveTextContent(/^Nonce 2,267/);
  expect(value(n3!, "Incoming · Neo X → Neo N3")).toHaveTextContent(/^Nonce 2,267/);
  expect(section("Contract state")).not.toHaveTextContent("3,029");
});

test("recorded message bridge: limits, execution manager and the current execution window", async () => {
  render(recordedBridgeConfig, "message");
  const [n3, x] = await loaded();
  expect(value(n3!, "Maximum message size")).toHaveTextContent(/^800 bytes$/);
  expect(value(n3!, "Messages per batch (max)")).toHaveTextContent(/^10$/);
  expect(value(n3!, "Execution window")).toHaveTextContent(
    "14 days (1,209,600,000 ms)The current setting, which applies to messages stored after it was set. An existing message keeps its recorded execution deadline."
  );
  expect(value(x!, "Execution window")).toHaveTextContent(/^7 days \(604,800 s\)/);
  expect(value(x!, "Sending fee")).toHaveTextContent("0.035 GAS" + "Paid in Neo X native coin");
  expect(
    within(value(n3!, "Execution manager")).getByText(
      recordedBridgeConfig.message!.neo_n3!.config!.execution_manager!
    )
  ).toBeInTheDocument();

  const [n3State, xState] = panels("Contract state");
  expect(value(n3State!, "Outgoing · Neo N3 → Neo X")).toHaveTextContent(/^Nonce 12/);
  expect(value(xState!, "Incoming · Neo N3 → Neo X")).toHaveTextContent(/^Nonce 12/);
  expect(section("Contract state")).not.toHaveTextContent("Nonce 15");
});

test("recorded token bridge: the exact pair's settings, with fees in GAS, not the token", async () => {
  render(recordedBridgeConfig, "token", { pair: recordedNdmemePairId });
  const [n3, x] = await loaded();
  expect(value(n3!, "Token")).toHaveTextContent(
    "0x57d1761945697a2257be76b756dcc9c19b512ff1" + "Explorer NDMEME · 8 decimals"
  );
  expect(value(x!, "Token")).toHaveTextContent("NDMEME · 18 decimals");
  expect(value(n3!, "Minimum deposit")).toHaveTextContent(/^10,000 NDMEME$/);
  expect(value(n3!, "Deposit fee")).toHaveTextContent("0.01 GAS");
  expect(value(x!, "Withdrawal fee")).toHaveTextContent("0.03 GAS" + "Paid in Neo X native coin");
  expect(value(n3!, "Token registry")).toHaveTextContent(
    "Discovery complete: 2 registered tokens."
  );
  expect(value(x!, "Counterpart named")).toHaveTextContent(
    "0x57d1761945697a2257be76b756dcc9c19b512ff1"
  );
  // A consistent pair needs no banner; the NEO pair (nonce 225) is not mixed in.
  expect(screen.queryByText(/Mismatch|One-sided|Consistency unknown/)).toBeNull();
  expect(section("Contract state")).not.toHaveTextContent("225");
  const [n3State] = panels("Contract state");
  expect(value(n3State!, "Outgoing · Neo N3 → Neo X")).toHaveTextContent(/^Nonce 27/);
});

test.each([
  ["no exact pair on the page", undefined, "this page does not identify a single pair"],
  [
    "a pair the configuration does not list",
    "aaaa:bbbb",
    "lists no pair with exactly these tokens",
  ],
])("token bridge with %s shows no guessed configuration", async (_name, pair, text) => {
  render(recordedBridgeConfig, "token", { pair });
  expect(await screen.findAllByText(new RegExp(text))).toHaveLength(2);
  expect(screen.queryByText(/NDMEME|GAS/)).toBeNull();
});

test("synthetic startup: every panel is pending, with no values", async () => {
  render(syntheticStartupConfig, "native");
  await screen.findAllByText("Pending");
  expect(screen.getAllByText("Pending")).toHaveLength(4);
  expect(screen.getAllByText("Waiting for the indexer's first contract read.")).toHaveLength(4);
  expect(screen.queryByText("Deposit fee")).toBeNull();
  expect(screen.queryByText(/Outgoing/)).toBeNull();
  // The contract identity stays known.
  expect(screen.getAllByText("Bridge contract")).toHaveLength(2);
});

test("synthetic partial failure: an unavailable N3 read hides only N3 values", async () => {
  render(syntheticPartialFailureConfig, "native");
  const [n3, x] = await loaded();
  expect(n3).toHaveTextContent("UnavailableNever read successfully (RPC error).");
  expect(within(n3!).queryByText("Deposit fee")).toBeNull();
  expect(value(x!, "Withdrawal fee")).toHaveTextContent("0.03 GAS");
});

test("synthetic stale read: last good values stay visible with their time and a warning", async () => {
  render(syntheticStaleConfig, "native");
  const [n3, x] = await loaded();
  expect(within(n3!).getByText("Stale")).toBeInTheDocument();
  expect(n3).toHaveTextContent(
    "The latest read failed (Neo N3 height unavailable). Showing values read"
  );
  expect(n3).toHaveTextContent("at height #15,383,750 or later; they may have changed since.");
  expect(within(n3!).getByRole("time")).toHaveAttribute("dateTime", "2026-12-02T10:01:00Z");
  expect(value(n3!, "Deposit fee")).toHaveTextContent("0.01 GAS");
  expect(within(x!).queryByText("Stale")).toBeNull();
});

test("synthetic stale Neo X read: a height failure names Neo X, not N3", async () => {
  const config = JSON.parse(JSON.stringify(recordedBridgeConfig)) as BackendBridgeConfig;
  config.native!.neo_x!.read = {
    ...config.native!.neo_x!.read,
    status: "stale",
    error: "height_unavailable",
  };
  render(config, "native");
  const [n3, x] = await loaded();
  expect(x).toHaveTextContent("The latest read failed (Neo X height unavailable).");
  expect(x).not.toHaveTextContent("N3");
  expect(within(n3!).queryByText("Stale")).toBeNull();
});

test("synthetic incomplete discovery: unknown, never one-sided or a mismatch", async () => {
  render(syntheticIncompleteDiscoveryConfig, "token", { pair: recordedNdmemePairId });
  const [, x] = await loaded();
  expect(value(x!, "Token registry")).toHaveTextContent(
    "IncompleteDiscovery did not reach the end of the registry (more tokens than the indexer enumerates). The last complete list has 2 tokens; the registry may hold more.Registry read: stale."
  );
  expect(x).toHaveTextContent("The indexer reports no Neo X side for this pair");
  expect(screen.getByText("Consistency unknown").parentElement).toHaveTextContent(
    "This is not evidence of a mismatch.Backend reason: neo_x_registry_not_fresh_complete"
  );
  expect(screen.queryByText(/^(Mismatch|One-sided)$/)).toBeNull();
});

test("synthetic mismatch: shows each contract's counterpart", async () => {
  render(syntheticMismatchConfig, "token", { pair: recordedNdmemePairId });
  const [n3, x] = await loaded();
  expect(screen.getByText("Mismatch").parentElement).toHaveTextContent(
    "neo_x_names_other_n3_token"
  );
  expect(value(x!, "Counterpart named")).toHaveTextContent("0x" + "11".repeat(20));
  expect(value(n3!, "Counterpart named")).toHaveTextContent(
    "0xE816deE05cf6D0F2a57EB4C489241D8326B5d106"
  );
});

test("synthetic one-sided pair: the missing side says so", async () => {
  render(syntheticOneSidedConfig, "token", { pair: recordedNdmemePairId });
  const [n3, x] = await loaded();
  expect(screen.getByText("One-sided").parentElement).toHaveTextContent("not_registered_on_neo_x");
  expect(x).toHaveTextContent("The indexer reports no Neo X side for this pair");
  expect(within(x!).queryByText("Withdrawal fee")).toBeNull();
  expect(value(n3!, "Minimum deposit")).toHaveTextContent("10,000 NDMEME");
});

test("synthetic partial pair: matched on its known token only, without guessing the other", async () => {
  render(syntheticPartialPairConfig, "token", { pair: recordedNdmemePairId });
  const [n3, x] = await loaded();
  expect(
    screen.getByText(
      /has not read this pair's Neo X side yet, so the Neo N3 token it names is unknown/
    )
  ).toBeInTheDocument();
  expect(value(n3!, "Token")).toHaveTextContent(/^Unavailable$/);
  expect(x).toHaveTextContent("Never read successfully (RPC error).");
  expect(screen.getByText("Consistency unknown")).toBeInTheDocument();
});

test("synthetic missing metadata: amounts stay raw and say why; fees keep their own asset", async () => {
  render(syntheticMissingMetadataConfig, "token", { pair: recordedNdmemePairId });
  const [n3] = await loaded();
  expect(value(n3!, "Token")).toHaveTextContent("Symbol unknown · decimals unknown");
  expect(value(n3!, "Minimum deposit")).toHaveTextContent(
    "1000000000000 raw units of token 0x57d1761945697a2257be76b756dcc9c19b512ff1" +
      "Decimals unknown, so the stored integer is shown as is."
  );
  expect(value(n3!, "Deposit fee")).toHaveTextContent(/^0\.01 GAS/);
  // The contract fallback is one unbroken word: it must be allowed to wrap on phones.
  expect(
    within(value(n3!, "Minimum deposit")).getByText(
      "token 0x57d1761945697a2257be76b756dcc9c19b512ff1"
    )
  ).toHaveClass("break-all");
});

test("synthetic missing symbol with known decimals: formatted, named by a wrapping contract", async () => {
  const config = JSON.parse(JSON.stringify(recordedBridgeConfig)) as BackendBridgeConfig;
  const min = config.token!.pairs![0]!.neo_x!.config!.min_withdrawal!;
  min.asset = { ...min.asset, symbol: null };
  render(config, "token", { pair: recordedNdmemePairId });
  const [, x] = await loaded();
  const label = within(value(x!, "Minimum withdrawal")).getByText(
    "token 0xE816deE05cf6D0F2a57EB4C489241D8326B5d106"
  );
  expect(label).toHaveClass("break-all");
  expect(value(x!, "Minimum withdrawal")).toHaveTextContent(/^10,000 token 0xE816/);
});

/** A message pause flag's state badge and what it blocks. */
function flag(panel: HTMLElement, name: string) {
  return within(value(panel, "Pause flags")).getByText(name).closest("li") as HTMLElement;
}

test("Neo X message flags: paused, not paused, and what each blocks", async () => {
  const config = JSON.parse(JSON.stringify(recordedBridgeConfig)) as BackendBridgeConfig;
  config.message!.neo_x!.contract_state!.executing_paused = true;
  render(config, "message", { from: "neo_x" });
  const [x] = await loaded("Contract state");
  expect(flag(x!, "Bridge-wide pause")).toHaveTextContent(
    "Bridge-wide pauseNot pausedBlocks sending from Neo X and storing messages arriving on it. Execution has its own pause."
  );
  expect(flag(x!, "Sending pause")).toHaveTextContent(
    "Sending pauseNot pausedBlocks sending messages from Neo X."
  );
  // An executing pause is not a relay pause.
  expect(flag(x!, "Executing pause")).toHaveTextContent(
    "Executing pausePausedBlocks executing messages that have arrived on Neo X. It does not stop relaying or storing them."
  );
  expect(within(flag(x!, "Executing pause")).getByText("Paused")).toHaveClass("bg-warning/10");
});

test.each([
  ["neo_n3", 0],
  ["neo_x", 1],
] as const)(
  "N3 message flags from backend e0a5878 read Not paused (%s → page)",
  async (from, index) => {
    render(recordedN3MessageFlagsConfig, "message", { from });
    const n3 = (await loaded("Contract state"))[index]!;
    expect(within(n3).getByRole("heading")).toHaveTextContent("Neo N3");
    for (const name of ["Bridge-wide pause", "Sending pause", "Executing pause"]) {
      expect(within(flag(n3, name)).getByText("Not paused")).toBeInTheDocument();
    }
  }
);

test.each([
  ["paused", { paused: true }, "Bridge-wide pause"],
  ["sending_paused", { sending_paused: true }, "Sending pause"],
  ["executing_paused", { executing_paused: true }, "Executing pause"],
])("N3 %s alone shows only that flag paused", async (_name, change, paused) => {
  const config = JSON.parse(JSON.stringify(recordedN3MessageFlagsConfig)) as BackendBridgeConfig;
  Object.assign(config.message!.neo_n3!.contract_state!, change);
  render(config, "message");
  const [n3] = await loaded("Contract state");
  for (const name of ["Bridge-wide pause", "Sending pause", "Executing pause"]) {
    expect(
      within(flag(n3!, name)).getByText(name === paused ? "Paused" : "Not paused")
    ).toBeInTheDocument();
  }
  expect(flag(n3!, "Executing pause")).toHaveTextContent(
    "It does not stop relaying or storing them."
  );
});

test("stale N3 flags stay visible as last good values, with the stale warning", async () => {
  const config = JSON.parse(JSON.stringify(recordedN3MessageFlagsConfig)) as BackendBridgeConfig;
  config.message!.neo_n3!.contract_state!.sending_paused = true;
  config.message!.neo_n3!.read = {
    ...config.message!.neo_n3!.read,
    status: "stale",
    error: "rpc_error",
  };
  render(config, "message");
  const [n3] = await loaded("Contract state");
  expect(within(n3!).getByText("Stale")).toBeInTheDocument();
  expect(within(flag(n3!, "Sending pause")).getByText("Paused")).toBeInTheDocument();
});

test.each(["unavailable", "pending"] as const)(
  "an %s N3 message read shows no flags at all",
  async (status) => {
    const config = JSON.parse(JSON.stringify(recordedN3MessageFlagsConfig)) as BackendBridgeConfig;
    config.message!.neo_n3 = {
      ...config.message!.neo_n3,
      read: { status, last_attempt_at: null, last_success_at: null, as_of: null },
      config: null,
      contract_state: null,
    };
    render(config, "message");
    const [n3, x] = await loaded("Contract state");
    expect(within(n3!).queryByText("Pause flags")).toBeNull();
    expect(within(n3!).queryByText(/Not paused/)).toBeNull();
    expect(within(flag(x!, "Bridge-wide pause")).getByText("Not paused")).toBeInTheDocument();
  }
);

test("an older response without N3 message flags shows them unavailable, not unpaused", async () => {
  render(recordedBridgeConfig, "message");
  const [n3] = await loaded("Contract state");
  for (const name of ["Bridge-wide pause", "Sending pause", "Executing pause"]) {
    expect(within(flag(n3!, name)).getByText("Unavailable")).toBeInTheDocument();
    expect(flag(n3!, name)).not.toHaveTextContent(/Not paused|^Paused/);
  }
  expect(section("Contract state")).not.toHaveTextContent("reports no pause flag");
  // N3's bridge-wide pause also blocks execution there.
  expect(flag(n3!, "Bridge-wide pause")).toHaveTextContent(
    "Blocks sending from Neo N3, storing messages arriving on it, and executing them."
  );
});

test.each([
  [404, "This indexer does not provide bridge configuration."],
  [503, "Bridge configuration is not available from the indexer right now."],
  [500, "Could not load bridge configuration."],
])("a %i response changes only these sections", async (status, text) => {
  render(status, "native");
  // The API client retries 503 with backoff before giving up.
  expect(await screen.findAllByText(new RegExp(text), {}, { timeout: 10000 })).toHaveLength(2);
  expect(screen.getByRole("heading", { name: "Configuration" })).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Contract state" })).toBeInTheDocument();
});

test("a failed later refresh keeps the last response and says so", async () => {
  const { queryClient } = render(recordedBridgeConfig, "native");
  await loaded();
  expect(screen.queryByText("Not refreshed")).toBeNull();
  server.use(rest.get("*/bridges/config", (_req, res, ctx) => res(ctx.status(500))));
  await queryClient.refetchQueries({ queryKey: ["bridge-config"] });
  expect(await screen.findByText("Not refreshed")).toBeInTheDocument();
  expect(value(panels("Configuration")[0]!, "Deposit fee")).toHaveTextContent("0.01 GAS");
});

test("a failure notice is announced once, from the first section", async () => {
  render(500, "native");
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Could not load bridge configuration."
  );
  expect(screen.getAllByText(/Could not load bridge configuration/)).toHaveLength(2);
});
