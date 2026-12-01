import { screen, within } from "@testing-library/react";
import { rest } from "msw";
import { webcrypto } from "node:crypto";
import nodeFetch, { Headers as NodeHeaders } from "node-fetch";
import { URL as NodeURL } from "url";

import { renderWithProviders, server } from "@/test";
import {
  recordedN3ToNeoXMessage4,
  recordedNeoXReturnData,
  recordedNeoXToN3Message2,
  syntheticChunkedN3Result,
  syntheticEmptyNeoXResult,
  syntheticLargeNeoXResult,
  syntheticNeoXCommittedFailure,
  syntheticVoidN3Result,
  syntheticZeroN3Result,
} from "@/test/fixtures/message-results";
import { syntheticFailedTargetMessage } from "@/test/fixtures/operation-lifecycle";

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

  test("store_result is explained as storage that enables a separate send", async () => {
    const { user } = render(recordedN3ToNeoXMessage4);
    const value = field(await openDrawer(user), "Result storage requested (store_result)");
    expect(value).toHaveTextContent(/^Yes/);
    expect(value).toHaveTextContent("separate result-send transaction");
    expect(value).toHaveTextContent("Nothing is sent back automatically.");
  });
});
