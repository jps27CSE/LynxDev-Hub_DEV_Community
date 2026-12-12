"use client";

import { useEffect } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { reportCvFailure } from "@/lib/cv/telemetry";

/**
 * Route-level boundary for `/cv-builder` (production review finding M-2).
 *
 * Without it a render exception unwinds to the app boundary, whose copy ("We
 * couldn't load this page") is wrong for this tool: nothing failed to load from
 * the server — the document is in this browser and the network is not involved.
 * Worse, it offers no way back to the editor.
 *
 * `error.message` is deliberately unused. A thrown error from this route can
 * carry CV content (a parser message quotes the offending value's shape, and a
 * future bug may interpolate a field), and this component renders and reports.
 * Only the event pair leaves the browser.
 */
export default function CvBuilderError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Once per page load (the reporter dedupes). No digest: React only sets one
    // for server-side errors, and a free-text field here would be the first
    // place CV content could leak into a log.
    reportCvFailure({ event: "cv.render", reason: "crash" });
  }, []);

  return (
    <div className="mx-auto w-full max-w-7xl px-3 py-4 sm:px-4 sm:py-6 lg:px-8 lg:py-8">
      <div className="flex flex-col items-center gap-4 rounded-2xl border border-border bg-card px-4 py-16 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-destructive/10">
          <AlertTriangle className="h-8 w-8 text-destructive" />
        </div>
        <div className="space-y-1">
          <h2 className="text-lg font-semibold">The CV builder hit an error</h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            The CV saved in this browser is still there — it was not deleted.
            Reload to reopen it. If you were typing, the last moment of edits
            may not have been saved yet.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button type="button" onClick={() => window.location.reload()}>
            Reload the page
          </Button>
          <Button type="button" variant="ghost" onClick={reset}>
            Try again
          </Button>
        </div>
      </div>
    </div>
  );
}
