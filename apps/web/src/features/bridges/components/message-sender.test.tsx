import { screen, within } from "@testing-library/react";
import { webcrypto } from "node:crypto";

import { renderWithProviders } from "@/test";
import { detailOperation } from "@/test/fixtures/bridge-health";
import {
  recordedExecutableMessage,
  recordedRawMessageN3,
  recordedRawMessageNeoX,
  syntheticFailedTargetMessage,
} from "@/test/fixtures/operation-lifecycle";

import { getExplorerAddressUrl } from "../lib/bridge-explorer-links";
import { buildRows } from "../lib/bridge-history-rows";

import { BridgeHistoryTable } from "./bridge-history-table";

import type { BackendBridgeOperation } from "../types/backend-api";

const originalSubtle = Object.getOwnPropertyDescriptor(globalThis.crypto, "subtle");
beforeAll(() => {
  Object.defineProperty(globalThis.crypto, "subtle", {
    configurable: true,
    value: webcrypto.subtle,
  });
});
afterAll(() => {
  if (originalSubtle) Object.defineProperty(globalThis.crypto, "subtle", originalSubtle);
  else delete (globalThis.crypto as { subtle?: SubtleCrypto }).subtle;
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

async function source(user: ReturnType<typeof render>["user"]) {
  await user.click(screen.getByRole("button", { name: /^View operation .* details$/ }));
  return within(screen.getByRole("dialog"))
    .getByRole("heading", { name: /^Source ·/ })
    .closest("section")!;
}

function field(section: HTMLElement, label: string) {
  return within(section).getByText(label, { selector: "dt" }).nextElementSibling as HTMLElement;
}

/** `shown` is the displayed and copied value: hex hashes on both chains carry one 0x prefix. */
async function expectSender(
  section: HTMLElement,
  user: ReturnType<typeof render>["user"],
  shown: string,
  href: string
) {
  const value = field(section, "Message sender");
  expect(within(value).getByText(shown, { selector: "code" })).toBeInTheDocument();
  expect(value).toHaveTextContent("It can be the calling contract rather than the account");
  const copy = jest.spyOn(navigator.clipboard, "writeText");
  await user.click(within(value).getByRole("button", { name: "Copy message sender" }));
  expect(copy).toHaveBeenLastCalledWith(shown);
  copy.mockRestore();
  expect(
    await within(value).findByRole("link", { name: /^View message sender on / })
  ).toHaveAttribute("href", href);
  expect(within(section).queryByText("Sender", { selector: "dt" })).toBeNull();
}

test('an N3 message whose from_address is "unknown" shows the verified MessageSend sender (recorded)', async () => {
  // Recorded backend response: from_address is the placeholder, the source metadata has the sender.
  expect(recordedRawMessageN3.from_address).toBe("unknown");
  const sender = recordedRawMessageN3.message!.metadata!.sender!;
  const { user } = render(recordedRawMessageN3);
  const section = await source(user);
  await expectSender(
    section,
    user,
    `0x${sender}`,
    (await getExplorerAddressUrl("neo_n3", sender))!
  );
  expect(section).not.toHaveTextContent(/unknown|Explorer link unavailable/);
});

test("an N3 sender links to its Base58 account on Dora", async () => {
  const { user } = render(syntheticFailedTargetMessage);
  await expectSender(
    await source(user),
    user,
    "0xd237b0efebfde59633394c6ef04485c241ab2e62",
    "https://dora.coz.io/address/neo3/mainnet/NUs7KAx61ugfv9ZxsuQLEEJ9CZSc5tdsoU"
  );
});

test("a Neo X message shows its verified sender with the Neo X address route", async () => {
  const sender = recordedRawMessageNeoX.message!.metadata!.sender!;
  const { user } = render(recordedRawMessageNeoX);
  await expectSender(
    await source(user),
    user,
    sender,
    `https://xexplorer.neo.org/address/${sender}`
  );
});

test.each([
  [
    "destination Store metadata only, even if it carried a sender and from_address is set",
    {
      ...recordedExecutableMessage,
      from_address: "0x170c095A1a24958597177cb74044138C90944BCC",
      message: {
        ...recordedExecutableMessage.message,
        metadata: {
          ...recordedExecutableMessage.message!.metadata,
          sender: "0x" + "ab".repeat(20),
        },
      },
    },
  ],
  ["no message evidence (older response)", { ...recordedRawMessageN3, message: undefined }],
  [
    "source metadata without a sender",
    {
      ...recordedRawMessageN3,
      message: {
        ...recordedRawMessageN3.message,
        metadata: { ...recordedRawMessageN3.message!.metadata, sender: undefined },
      },
    },
  ],
])("%s: the message sender is Unavailable, with no fallback", async (_name, op) => {
  const { user } = render(op as BackendBridgeOperation);
  const value = field(await source(user), "Message sender");
  expect(within(value).getByText("Unavailable")).toBeInTheDocument();
  expect(within(value).queryByRole("button")).toBeNull();
  expect(within(value).queryByRole("link")).toBeNull();
  expect(value).not.toHaveTextContent(/0x|Explorer link unavailable/);
  expect(value).toHaveTextContent(
    "Only the source MessageSend metadata identifies the sender; none is available for this message."
  );
});

test("asset senders keep the from_address, label and route, with the hex prefix", async () => {
  const from = "d237b0efebfde59633394c6ef04485c241ab2e62";
  const { user } = render({ ...detailOperation, bridge_type: "native", from_address: from });
  const section = await source(user);
  expect(within(section).queryByText("Message sender", { selector: "dt" })).toBeNull();
  const value = field(section, "Sender");
  expect(within(value).getByText(`0x${from}`, { selector: "code" })).toBeInTheDocument();
  expect(
    await within(value).findByRole("link", { name: "View sender address on Neo N3 explorer" })
  ).toHaveAttribute(
    "href",
    "https://dora.coz.io/address/neo3/mainnet/NUs7KAx61ugfv9ZxsuQLEEJ9CZSc5tdsoU"
  );
});
