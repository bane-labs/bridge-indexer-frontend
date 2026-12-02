import { screen, within } from "@testing-library/react";
import { rest } from "msw";
import { webcrypto } from "node:crypto";
import nodeFetch, { Headers as NodeHeaders } from "node-fetch";
import { URL as NodeURL } from "url";

import { renderWithProviders, server } from "@/test";
import {
  recordedN3ToNeoXMessage4,
  recordedN3ToNeoXResultMessage1,
  recordedNeoXReturnData,
  recordedNeoXToN3Message2,
  recordedNeoXToN3ResultMessage4,
  syntheticChunkedN3Result,
  syntheticEmptyNeoXResult,
  syntheticLargeN3Buffer,
  syntheticLargeN3ByteString,
  syntheticLargeNeoXResult,
  syntheticMissingOriginal,
  syntheticNeoXCommittedFailure,
  syntheticReconcilingLookup,
  syntheticRepeatedResults,
  syntheticUnprovenCoverageLookup,
  syntheticVoidN3Result,
  syntheticZeroN3Result,
} from "@/test/fixtures/message-results";
import {
  recordedExecutableMessage,
  syntheticFailedTargetMessage,
  syntheticResultMessage,
} from "@/test/fixtures/operation-lifecycle";

import { buildRows } from "../lib/bridge-history-rows";

import { BridgeHistoryTable } from "./bridge-history-table";

import type { BackendBridgeOperation } from "../types/backend-api";

// MSW v1 intercepts Node's HTTP transport rather than the native fetch transport.
const originals = {
  fetch: global.fetch,
  Headers: global.Headers,
  URL: global.URL,
  api: process.env.NEXT_PUBLIC_API_URL,
  subtle: Object.getOwnPropertyDescriptor(globalThis.crypto, "subtle"),
};
beforeAll(() => {
  global.URL = NodeURL as unknown as typeof global.URL;
  global.fetch = nodeFetch as unknown as typeof global.fetch;
  global.Headers = NodeHeaders as unknown as typeof global.Headers;
  Object.defineProperty(globalThis.crypto, "subtle", {
    configurable: true,
    value: webcrypto.subtle,
  });
});
afterAll(() => {
  global.fetch = originals.fetch;
  global.Headers = originals.Headers;
  global.URL = originals.URL;
  if (originals.api === undefined) delete process.env.NEXT_PUBLIC_API_URL;
  else process.env.NEXT_PUBLIC_API_URL = originals.api;
  if (originals.subtle) Object.defineProperty(globalThis.crypto, "subtle", originals.subtle);
});

/** The exact lookup (backend PR #58): records keyed by message direction and nonce. */
let records: BackendBridgeOperation[] = [];
let requests: string[] = [];
beforeEach(() => {
  process.env.NEXT_PUBLIC_API_URL = "http://localhost:3000/api";
  records = [];
  requests = [];
  server.use(
    rest.get("*/operations/:nonce", (req, res, ctx) => {
      const { nonce } = req.params;
      const type = req.url.searchParams.get("bridge_type");
      const direction = req.url.searchParams.get("direction");
      requests.push(`${nonce}?bridge_type=${type}&direction=${direction}`);
      if (type !== "message" || !direction) return res(ctx.status(400));
      const match = records.filter(
        (op) => op.direction === direction && String(op.nonce) === nonce
      );
      return match.length ? res(ctx.json(match)) : res(ctx.status(404));
    })
  );
});

function render(operation: BackendBridgeOperation) {
  return renderWithProviders(
    <BridgeHistoryTable
      rows={buildRows([operation], operation.direction)}
      sourceChain={operation.source_chain}
      destinationChain={operation.destination_chain}
    />
  );
}

async function openDrawer(user: ReturnType<typeof render>["user"]) {
  await user.click(screen.getByRole("button", { name: /^View operation .* details$/ }));
  return screen.getByRole("dialog");
}

function field(scope: HTMLElement, label: string) {
  return within(scope).getByText(label, { selector: "dt" }).nextElementSibling as HTMLElement;
}

function resultBlock(dialog: HTMLElement) {
  return within(dialog).getByRole("group", { name: /^Execution result/ });
}

function resultMessages(dialog: HTMLElement) {
  return within(dialog).getByRole("heading", { name: "Result messages" }).closest("section")!;
}

describe("execution results", () => {
  test("Neo X: the success flag is separate from the returned bytes, which copy in full", async () => {
    const { user } = render(recordedN3ToNeoXMessage4);
    const block = resultBlock(await openDrawer(user));
    expect(block).toHaveAccessibleName("Execution result · Neo X");
    expect(field(block, "Target call")).toHaveTextContent(/^Succeeded$/);
    const data = field(block, "Return data");
    expect(data).toHaveTextContent("32 bytes");
    expect(within(data).getByRole("region", { name: "return data" })).toHaveTextContent(
      recordedNeoXReturnData
    );
    const copy = jest.spyOn(navigator.clipboard, "writeText");
    await user.click(within(data).getByRole("button", { name: "Copy return data" }));
    expect(copy).toHaveBeenLastCalledWith(recordedNeoXReturnData);
    copy.mockRestore();
  });

  test("Neo X: success false is a committed execution whose target call failed", async () => {
    const { user } = render(syntheticNeoXCommittedFailure);
    const dialog = await openDrawer(user);
    const block = resultBlock(dialog);
    expect(field(block, "Target call")).toHaveTextContent(
      /^Target call failed; execution committed$/
    );
    expect(within(block).getByText("Return data (revert data)", { selector: "dt" })).toBeVisible();
    expect(field(dialog, "Execution status")).toHaveTextContent("Executed");
  });

  test("N3: a returned false is a value; no success flag is shown or derived", async () => {
    const { user } = render(recordedNeoXToN3Message2);
    const block = resultBlock(await openDrawer(user));
    expect(block).toHaveAccessibleName("Execution result · Neo N3");
    expect(field(block, "Returned type")).toHaveTextContent(/^Boolean$/);
    expect(field(block, "Returned value")).toHaveTextContent(/^false$/);
    expect(within(block).queryByText("Target call", { selector: "dt" })).toBeNull();
    expect(within(block).queryByText(/fail|succeed/i, { selector: "dd *, dd" })).toBeNull();
    expect(block).toHaveTextContent("a returned false is a value, not a failed execution");
    expect(within(block).getByRole("region", { name: "typed result JSON" })).toHaveTextContent(
      '"value": false'
    );
  });

  test.each([
    [syntheticEmptyNeoXResult, "Return data", /^Empty \(0 bytes\)$/],
    [syntheticVoidN3Result, "Returned value", /^Null \(Any: a void method or a null return\)$/],
    [syntheticZeroN3Result, "Returned value", /^0$/],
  ])(
    "empty, void and zero results stay distinct from unavailable (%#)",
    async (op, label, text) => {
      const { user } = render(op);
      const block = resultBlock(await openDrawer(user));
      expect(field(block, label)).toHaveTextContent(text);
      expect(block).not.toHaveTextContent("Unavailable");
    }
  );

  test("large results scroll inside a focusable region and copy in full", async () => {
    const { user } = render(syntheticLargeNeoXResult);
    const block = resultBlock(await openDrawer(user));
    const region = within(block).getByRole("region", { name: "return data" });
    expect(region).toHaveClass("max-h-48", "overflow-y-auto", "break-all");
    expect(region).toHaveAttribute("tabIndex", "0");
    expect(field(block, "Return data")).toHaveTextContent("2048 bytes");
    const copy = jest.spyOn(navigator.clipboard, "writeText");
    await user.click(within(block).getByRole("button", { name: "Copy return data" }));
    expect(copy).toHaveBeenLastCalledWith(
      syntheticLargeNeoXResult.message!.execution_result!.return_data
    );
    copy.mockRestore();
  });

  test.each([
    ["ByteString", syntheticLargeN3ByteString],
    ["Buffer", syntheticLargeN3Buffer],
  ])("a large top-level N3 %s value is bounded and copies in full", async (type, op) => {
    const value = (op.message!.execution_result!.result as { value: string }).value;
    const { user } = render(op);
    const block = resultBlock(await openDrawer(user));
    expect(field(block, "Returned type")).toHaveTextContent(new RegExp(`^${type}$`));
    const returned = field(block, "Returned value");
    expect(returned).toHaveTextContent(/^base64/);
    const region = within(returned).getByRole("region", { name: "returned value (base64)" });
    expect(region).toHaveClass("max-h-48", "overflow-y-auto", "break-all", "whitespace-pre-wrap");
    expect(region).toHaveAttribute("tabIndex", "0");
    expect(region.textContent).toBe(value);
    const copy = jest.spyOn(navigator.clipboard, "writeText");
    await user.click(
      within(returned).getByRole("button", { name: "Copy returned value (base64)" })
    );
    expect(copy).toHaveBeenLastCalledWith(value);
    copy.mockRestore();
  });

  test("a chunked N3 container keeps its structure, empty and false items included", async () => {
    const { user } = render(syntheticChunkedN3Result);
    const block = resultBlock(await openDrawer(user));
    expect(field(block, "Returned type")).toHaveTextContent(/^Array$/);
    expect(within(block).queryByText("Returned value", { selector: "dt" })).toBeNull();
    expect(field(block, "Emitted as")).toHaveTextContent("Reassembled from 3 Execution events");
    const json = JSON.stringify(
      syntheticChunkedN3Result.message!.execution_result!.result,
      null,
      2
    );
    expect(within(block).getByRole("region", { name: "typed result JSON" }).textContent).toBe(json);
    const copy = jest.spyOn(navigator.clipboard, "writeText");
    await user.click(within(block).getByRole("button", { name: "Copy typed result JSON" }));
    expect(copy).toHaveBeenLastCalledWith(json);
    copy.mockRestore();
  });

  test("a result from an unknown chain is shown as reported, with no assumed semantics", async () => {
    const op = {
      ...recordedN3ToNeoXMessage4,
      message: {
        ...recordedN3ToNeoXMessage4.message,
        execution_result: { chain: "other" as "neo_x", success: false, return_data: "0x01" },
      },
    };
    const { user } = render(op);
    const block = resultBlock(await openDrawer(user));
    expect(block).toHaveAccessibleName("Execution result");
    expect(within(block).getByRole("region", { name: "execution result JSON" })).toHaveTextContent(
      '"success": false'
    );
    expect(block).not.toHaveTextContent(/no success flag|Target call/);
  });

  test("odd-length return data is counted in hex digits, not fractional bytes", async () => {
    const op = {
      ...syntheticEmptyNeoXResult,
      message: {
        ...syntheticEmptyNeoXResult.message,
        execution_result: { chain: "neo_x" as const, success: true, return_data: "0xabc" },
      },
    };
    const { user } = render(op);
    expect(field(resultBlock(await openDrawer(user)), "Return data")).toHaveTextContent(
      "3 hex digits"
    );
  });

  test("an older response without execution_result stays neutral", async () => {
    const { user } = render(syntheticFailedTargetMessage);
    const block = resultBlock(await openDrawer(user));
    expect(block).toHaveTextContent("Not available in this response.");
    // The Neo X Execution event's own flag is still shown.
    expect(field(block, "Target call")).toHaveTextContent(
      "Target call failed; execution committed"
    );
  });
});

describe("result messages and navigation", () => {
  test("store_result is explained as storage that enables a separate send", async () => {
    const { user } = render(recordedN3ToNeoXMessage4);
    const value = field(await openDrawer(user), "Result storage requested (store_result)");
    expect(value).toHaveTextContent(/^Yes/);
    expect(value).toHaveTextContent("separate result-send transaction");
    expect(value).toHaveTextContent("Nothing is sent back automatically.");
  });

  test("same nonce, opposite directions: each link opens the exact operation and Back returns", async () => {
    records = [recordedN3ToNeoXMessage4, recordedNeoXToN3ResultMessage4];
    const { user } = render(recordedN3ToNeoXMessage4);
    const dialog = await openDrawer(user);
    const list = resultMessages(dialog);
    expect(list).toHaveTextContent(
      "1 result message; the list is complete through Neo X block #8,467,214."
    );
    const item = within(list).getByRole("listitem");
    expect(item).toHaveTextContent("Neo X → Neo N3 message 4");
    expect(within(item).getByText("Relayed")).toBeInTheDocument();

    await user.click(within(item).getByRole("button", { name: "View result message 4" }));
    expect(requests).toEqual(["4?bridge_type=message&direction=withdrawal"]);
    const title = await within(dialog).findByRole("heading", { name: "Message 4" });
    expect(title).toHaveFocus();
    expect(dialog).toHaveTextContent("message bridge · Neo X → Neo N3");
    // A result message is final once relayed and links to its original by identity.
    expect(field(dialog, "Execution transaction")).toHaveTextContent("Not applicable");
    expect(within(dialog).queryByRole("heading", { name: "Result messages" })).toBeNull();
    await user.click(
      within(field(dialog, "Original executable message")).getByRole("button", {
        name: "View original: Neo N3 → Neo X message 4",
      })
    );
    expect(requests.at(-1)).toBe("4?bridge_type=message&direction=deposit");
    await within(dialog).findByRole("heading", { name: "Message 4" });
    expect(dialog).toHaveTextContent("message bridge · Neo N3 → Neo X");

    // Same nonce, so the Back label names the direction.
    await user.click(
      within(dialog).getByRole("button", { name: "← Back to Neo X → Neo N3 message 4" })
    );
    await user.click(within(dialog).getByRole("button", { name: "← Back to operation 4" }));
    expect(within(dialog).getByRole("heading", { name: "Operation 4" })).toHaveFocus();
    expect(resultMessages(dialog)).toBeInTheDocument();
  });

  test("N3 → Neo X result message 1 links to Neo X → N3 message 2 (recorded relation)", async () => {
    records = [recordedNeoXToN3Message2];
    const { user } = render(recordedN3ToNeoXResultMessage1);
    const dialog = await openDrawer(user);
    await user.click(
      within(dialog).getByRole("button", { name: "View original: Neo X → Neo N3 message 2" })
    );
    expect(requests).toEqual(["2?bridge_type=message&direction=withdrawal"]);
    expect(
      await within(dialog).findByRole("group", { name: "Execution result · Neo N3" })
    ).toBeVisible();
  });

  test("repeated result messages each keep their own relay status; missing records get no link", async () => {
    const { user } = render(syntheticRepeatedResults);
    const list = resultMessages(await openDrawer(user));
    const [first, second, third] = within(list).getAllByRole("listitem");
    expect(first).toHaveTextContent("Neo X → Neo N3 message 9");
    expect(within(first!).getByText("Relayed")).toBeInTheDocument();
    expect(within(first!).getByRole("button", { name: "View result message 9" })).toBeEnabled();
    expect(second).toHaveTextContent("message 10");
    expect(within(second!).getByText("Awaiting relay")).toBeInTheDocument();
    expect(third).toHaveTextContent("message 11");
    expect(within(third!).getByText("Unknown")).toBeInTheDocument();
    expect(within(third!).queryByRole("button")).toBeNull();
    expect(third).toHaveTextContent("No operation record stored");
    // The original's relay and execution are unchanged by its results' relay.
    expect(list).toHaveTextContent("3 result messages; the list is complete");
  });

  test("a complete empty lookup says none was observed through the covered height", async () => {
    const { user } = render(syntheticNeoXCommittedFailure);
    const list = resultMessages(await openDrawer(user));
    expect(list).toHaveTextContent("No result messages observed through Neo X block #8,467,214.");
    expect(list).toHaveTextContent("nothing sends one automatically, so none is outstanding work");
    expect(within(list).queryByRole("listitem")).toBeNull();
  });

  test.each([
    [
      syntheticReconcilingLookup,
      "result message index is being reconciled with the stored records",
      "None found so far.",
    ],
    [
      syntheticUnprovenCoverageLookup,
      "neo_x coverage not proven: historical recovery not handed off to live indexing",
      "Found so far:",
    ],
  ])(
    "an incomplete lookup is not an empty list and shows the backend reason as text (%#)",
    async (op, reason, found) => {
      const { user } = render(op);
      const list = resultMessages(await openDrawer(user));
      expect(list).toHaveTextContent(
        "The lookup is incomplete, so result messages may be missing."
      );
      expect(list).toHaveTextContent(found);
      expect(list).toHaveTextContent(`Backend: ${reason}`);
      expect(list).not.toHaveTextContent("No result messages observed");
    }
  );

  test("an unknown direction or lookup state is shown neutrally, without links", async () => {
    const op = {
      ...syntheticRepeatedResults,
      message: {
        ...syntheticRepeatedResults.message,
        result_messages: {
          searched_chain: "neo_x" as const,
          items: [
            { direction: "sideways" as "deposit", nonce: 9, found: true },
            { direction: "sideways" as "deposit", nonce: 9, found: true },
          ],
        },
      },
    };
    const { user } = render(op);
    const list = resultMessages(await openDrawer(user));
    expect(list).toHaveTextContent("The backend did not report whether this list is complete.");
    expect(list).not.toHaveTextContent(/No result messages observed|lookup is incomplete/);
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    for (const item of items) {
      expect(within(item).queryByRole("button")).toBeNull();
      expect(item).toHaveTextContent("Not linked in this response");
    }
  });

  test("a missing original is named without a link", async () => {
    const { user } = render(syntheticMissingOriginal);
    const value = field(await openDrawer(user), "Original executable message");
    expect(value).toHaveTextContent("Neo N3 → Neo X message 30 · no operation record stored");
    expect(within(value).queryByRole("button")).toBeNull();
  });

  test("a record that disappears or answers for another identity is shown as missing", async () => {
    // The backend reports the item found, but the exact lookup returns another direction.
    records = [{ ...recordedNeoXToN3ResultMessage4, direction: "deposit" }];
    const { user } = render(recordedN3ToNeoXMessage4);
    const dialog = await openDrawer(user);
    await user.click(within(dialog).getByRole("button", { name: "View result message 4" }));
    expect(
      await within(dialog).findByText("No operation record is stored for Neo X → Neo N3 message 4.")
    ).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "← Back to operation 4" })).toBeEnabled();
  });

  test("a failed lookup can be retried", async () => {
    server.use(rest.get("*/operations/:nonce", (_req, res, ctx) => res.once(ctx.status(500))));
    records = [recordedNeoXToN3ResultMessage4];
    const { user } = render(recordedN3ToNeoXMessage4);
    const dialog = await openDrawer(user);
    await user.click(within(dialog).getByRole("button", { name: "View result message 4" }));
    const alert = await within(dialog).findByRole("alert", {}, { timeout: 10000 });
    expect(alert).toHaveTextContent("Could not load message 4.");
    await user.click(within(alert).getByRole("button", { name: "Retry" }));
    expect(await within(dialog).findByText("Original executable message")).toBeInTheDocument();
  });

  test("keyboard: Enter opens the related message and Back, focus follows", async () => {
    records = [recordedNeoXToN3ResultMessage4];
    const { user } = render(recordedN3ToNeoXMessage4);
    const dialog = await openDrawer(user);
    within(dialog).getByRole("button", { name: "View result message 4" }).focus();
    await user.keyboard("{Enter}");
    expect(await within(dialog).findByRole("heading", { name: "Message 4" })).toHaveFocus();
    await user.tab();
    expect(within(dialog).getByRole("button", { name: "← Back to operation 4" })).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(within(dialog).getByRole("heading", { name: "Operation 4" })).toHaveFocus();
  });

  test("older responses show relationships as unavailable, never as empty or missing work", async () => {
    const executed = { ...recordedExecutableMessage, executionStatus: "executed" as const };
    const first = render(executed);
    const list = resultMessages(await openDrawer(first.user));
    expect(list).toHaveTextContent("Result message links are not available in this response.");
    expect(list).not.toHaveTextContent("No result messages observed");
    first.unmount();

    const second = render(syntheticResultMessage);
    const value = field(await openDrawer(second.user), "Original executable message");
    expect(value).toHaveTextContent("Not linked in this response");
    expect(within(value).queryByRole("button")).toBeNull();
    expect(requests).toEqual([]);
  });
});
