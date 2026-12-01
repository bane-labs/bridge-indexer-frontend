import { Badge } from "@atlas/ui";

import type { LifecycleLabel } from "../lib/operation-lifecycle";

/** A lifecycle label; Unknown renders as muted text so it never reads as a status. */
export function LifecycleBadge({ value }: { value: LifecycleLabel }) {
  if (value.tone === "unknown") {
    return (
      <span className="inline-flex flex-col">
        <span className="text-muted-foreground text-sm italic">Unknown</span>
        {value.note && (
          <span className="text-muted-foreground max-w-48 text-xs whitespace-normal">
            {value.note}
          </span>
        )}
      </span>
    );
  }
  return (
    <span className="inline-flex flex-col items-start gap-0.5">
      <Badge variant={value.tone} size="sm">
        {value.label}
      </Badge>
      {/* Notes wrap rather than widen the history column. */}
      {value.note && (
        <span className="text-muted-foreground max-w-48 text-xs whitespace-normal">
          {value.note}
        </span>
      )}
    </span>
  );
}
