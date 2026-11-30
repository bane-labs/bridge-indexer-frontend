import { formatTokenAmount } from "../lib/token-amount";

import type { BackendBridgeOperation } from "../types/backend-api";

interface OperationAmountProps {
  operation: Pick<BackendBridgeOperation, "amount" | "amount_format">;
}

/** An operation's amount, formatted the same way in the history table and the drawer. */
export function OperationAmount({ operation }: OperationAmountProps) {
  const amount = formatTokenAmount(operation.amount, operation.amount_format);
  if (amount.kind === "missing") return null;
  if (amount.kind === "decimal") {
    return (
      <span
        className="font-mono tabular-nums"
        title={`Raw ${amount.raw}, ${amount.decimals} decimals`}
      >
        {amount.text}
      </span>
    );
  }
  return (
    <span
      className="font-mono tabular-nums"
      title="Shown as reported: decimal formatting is unavailable for this amount"
    >
      {amount.text} <span className="text-muted-foreground font-sans text-xs">(raw)</span>
    </span>
  );
}
