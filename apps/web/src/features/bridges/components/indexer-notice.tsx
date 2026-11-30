"use client";

import { Button, Card, CardContent } from "@atlas/ui";

const NOTICES = {
  maintenance: {
    title: "Indexer maintenance",
    message:
      "We’re updating the bridge indexer. Transaction history and status are temporarily unavailable. Please check back later.",
  },
  unavailable: {
    title: "Indexer temporarily unavailable",
    message: "We can’t load bridge data right now. Please try again shortly.",
  },
} as const;

interface IndexerNoticeProps {
  kind: keyof typeof NOTICES;
  /** Shown as a Retry button when given. */
  onRetry?: () => void;
  retrying?: boolean;
}

/** Page-level notice replacing the indexer views during maintenance or an outage. */
export function IndexerNotice({ kind, onRetry, retrying = false }: IndexerNoticeProps) {
  const { title, message } = NOTICES[kind];
  const headingId = `indexer-${kind}-heading`;
  return (
    <section aria-labelledby={headingId} className="mx-auto w-full max-w-xl py-8 sm:py-16">
      <Card>
        <CardContent className="space-y-3 px-6 py-10 text-center sm:px-10">
          <h1 id={headingId} className="text-foreground text-xl font-semibold sm:text-2xl">
            {title}
          </h1>
          {/* An outage replaces content after load, so announce it; maintenance is the page itself. */}
          <p
            className="text-muted-foreground text-sm sm:text-base"
            role={onRetry ? "alert" : undefined}
          >
            {message}
          </p>
          {onRetry && (
            <Button
              className="mt-3"
              onClick={() => {
                if (!retrying) onRetry();
              }}
              // aria-disabled keeps keyboard focus on the button while retrying.
              aria-disabled={retrying}
            >
              {retrying ? "Retrying…" : "Retry"}
            </Button>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
