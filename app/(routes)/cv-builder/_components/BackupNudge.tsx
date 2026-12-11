"use client";

import { AlertTriangle, Download, X } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";

type Props = {
  /**
   * The toolbar's export handler, passed in rather than reimplemented: a backup
   * taken from this prompt must be byte-identical to one taken from the toolbar,
   * and there is exactly one writer in `CvBuilder`.
   */
  onDownload: () => void;
};

/**
 * One-line prompt above the editor: download a copy while it is still there.
 *
 * Why it exists: a CV lives in this browser's storage and nowhere else, and
 * browsers clear that storage without asking (Safari's ITP after ~7 days
 * without interaction, any browser under quota pressure). When it happens the
 * next visit looks exactly like a first visit and there is nothing left to
 * recover, so the warning can only be useful *before* the loss.
 * `shouldSuggestBackup` in `lib/cv/backup.ts` decides when; this component only
 * renders that decision.
 *
 * Dismissal is component state, deliberately not storage: someone who read the
 * warning and chose to keep working should not be asked again on the next
 * keystroke, but the next visit deserves a fresh chance to say it. It is not
 * persisted because a dismissal is not a decision worth carrying across
 * sessions — the risk it names is.
 */
export default function BackupNudge({ onDownload }: Props) {
  const [dismissed, setDismissed] = useState(false);
  if (dismissed) return null;

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">
      <AlertTriangle className="size-4 shrink-0 text-amber-600 dark:text-amber-400" />
      <p className="min-w-0 flex-1">
        No recent backup of this CV. This browser can clear its storage —
        download a JSON copy.
      </p>
      <Button type="button" variant="outline" size="sm" onClick={onDownload}>
        <Download className="size-4" />
        Download backup
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={() => setDismissed(true)}
        aria-label="Dismiss backup reminder"
      >
        <X className="size-4" />
      </Button>
    </div>
  );
}
