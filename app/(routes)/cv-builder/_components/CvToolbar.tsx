"use client";

import {
  AlertTriangle,
  Check,
  Download,
  Loader2,
  Printer,
  Save,
  Upload,
} from "lucide-react";
import { useRef, type ChangeEvent, type ReactNode } from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { CV_TEMPLATES, getCvTemplate } from "@/config/cv/templates";
import { CV_PAPER_SIZES, type CvPaperSize } from "@/lib/cv/pages";
import { cn } from "@/lib/utils";

export type CvSaveState =
  | "idle"
  | "saving"
  | "saved"
  | "error"
  | "too-large"
  | "storage-failed";

type Props = {
  /** `string`, not the template id union — the renderer falls back on unknown ids. */
  templateId: string;
  onTemplateChange: (templateId: string) => void;
  paperSize: CvPaperSize;
  onPaperSizeChange: (paperSize: CvPaperSize) => void;
  onPrint: () => void;
  onExport: () => void;
  onImportFile: (file: File) => void;
  /**
   * File name of the import awaiting confirmation, or `null`. The toolbar is
   * presentational, so it receives only the name — the parsed CV that the
   * confirmation would apply stays in `CvBuilder`, the single writer.
   */
  pendingImportName: string | null;
  onConfirmImport: () => void;
  onCancelImport: () => void;
  onLoadExample: () => void;
  onClear: () => void;
  saveState: CvSaveState;
  hydrated: boolean;
  /**
   * Writes are paused because another envelope version occupies storage. The
   * indicator must say so: "Autosave on" beside a notice that says saving is
   * paused is the kind of contradiction users stop reading.
   */
  savingPaused: boolean;
  /**
   * Writes are paused because another tab changed this CV (production review
   * finding R-3). Deliberately separate from `savingPaused`: here the screen
   * holds a readable CV, so Download stays available — a backup is exactly what
   * someone with two diverged copies might want. Import is not, because a file
   * loaded now could not be saved until the page reloads.
   */
  writesBlocked: boolean;
  /**
   * Envelope `updatedAt` of the CV on screen, or `null` when the stored copy
   * had no usable tag. Only used to say *when* the last save happened: without
   * it, "Saved in this browser" looks identical after three days of staleness
   * (production review finding R-1).
   */
  savedAt: string | null;
  /**
   * `hasCvContent(data)`, passed down so this component stays presentational.
   * Decides whether "Load example" asks first.
   */
  hasContent: boolean;
};

/**
 * The card above the editor: template choice, paper size, save status, and the
 * actions that move the CV in or out of the browser (print, JSON export/import,
 * load example, clear).
 *
 * It is presentational on purpose — it owns no CV state, so the single writer
 * stays in `CvBuilder`. The only thing it owns is the hidden file input's DOM
 * handle, because the "Import JSON" button is the only way to open it; the
 * resulting `File` is handed upward and parsed there.
 */
export default function CvToolbar({
  templateId,
  onTemplateChange,
  paperSize,
  onPaperSizeChange,
  onPrint,
  onExport,
  onImportFile,
  pendingImportName,
  onConfirmImport,
  onCancelImport,
  onLoadExample,
  onClear,
  saveState,
  hydrated,
  savingPaused,
  writesBlocked,
  savedAt,
  hasContent,
}: Props) {
  const activeTemplate = getCvTemplate(templateId);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Reset before handing the file up. A file input only fires `change` when
    // its value changes, and picking the same file again is the obvious retry
    // after "that file is not a valid CV" — without this the button reads dead.
    event.target.value = "";
    if (file) onImportFile(file);
  };

  return (
    <section
      aria-labelledby="cv-template-heading"
      className="space-y-4 rounded-xl border border-border/60 bg-card p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 id="cv-template-heading" className="text-sm font-semibold">
            Template
          </h2>
          <p className="max-w-prose text-xs text-muted-foreground sm:text-sm">
            {activeTemplate.description}
          </p>
        </div>
        <SaveIndicator
          state={saveState}
          hydrated={hydrated}
          savingPaused={savingPaused}
          writesBlocked={writesBlocked}
          savedAt={savedAt}
        />
      </div>

      <div
        role="group"
        aria-label="CV template"
        className="grid grid-cols-2 gap-2 sm:grid-cols-4"
      >
        {CV_TEMPLATES.map((template) => {
          const active = template.id === activeTemplate.id;
          return (
            <button
              key={template.id}
              type="button"
              aria-pressed={active}
              onClick={() => onTemplateChange(template.id)}
              className={cn(
                "rounded-lg border px-3 py-2 text-left text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                active
                  ? "border-primary bg-primary/10 text-foreground"
                  : "border-border/60 text-muted-foreground hover:border-border hover:bg-accent hover:text-foreground",
              )}
            >
              {template.label}
            </button>
          );
        })}
      </div>

      <div className="space-y-2">
        <p className="text-xs font-medium text-muted-foreground">Paper size</p>
        <div
          role="group"
          aria-label="Paper size"
          className="inline-flex flex-wrap gap-2"
        >
          {(Object.keys(CV_PAPER_SIZES) as CvPaperSize[]).map((id) => {
            const paper = CV_PAPER_SIZES[id];
            const active = paper.id === paperSize;
            return (
              <button
                key={paper.id}
                type="button"
                aria-pressed={active}
                onClick={() => onPaperSizeChange(paper.id)}
                className={cn(
                  "rounded-lg border px-3 py-2 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                  active
                    ? "border-primary bg-primary/10 text-foreground"
                    : "border-border/60 text-muted-foreground hover:border-border hover:bg-accent hover:text-foreground",
                )}
              >
                {paper.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          onClick={onPrint}
          disabled={!hydrated}
          title="Opens your browser print dialog — choose Save as PDF for a file"
        >
          <Printer className="size-4" />
          Print / Save as PDF
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onExport}
          disabled={!hydrated || savingPaused}
          title={
            savingPaused
              ? "Unavailable while a CV from a newer version is stored here"
              : writesBlocked
                ? "Downloads the CV on this screen. Another tab changed the saved copy — reload to see that version."
                : "Downloads a backup of this CV as a JSON file. It is the only backup — the CV itself is saved in this browser alone."
          }
        >
          <Download className="size-4" />
          Download JSON
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => fileInputRef.current?.click()}
          // Import is blocked in both pause states: a file applied now could not
          // be written, so the confirmation would be a promise autosave cannot
          // keep. The reason is in the visible notice above the editor.
          disabled={!hydrated || savingPaused || writesBlocked}
          // The paused reason lives in the visible notice above the editor, not
          // in this `title`: browsers do not dispatch hover events to a disabled
          // control, so a tooltip here is text nobody can read.
          title="Loads a CV from a JSON backup file"
        >
          <Upload className="size-4" />
          Import JSON
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={handleFileChange}
        />
        {hasContent ? (
          // Replacing a CV that has something in it is the same data-loss class
          // as Clear, and autosave makes it permanent 500 ms later. Same
          // confirmation, different verb.
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button type="button" variant="outline" size="sm">
                Load example
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  Replace your CV with the example?
                </AlertDialogTitle>
                <AlertDialogDescription>
                  This replaces the CV in this browser with the example and
                  overwrites the saved copy. There is no undo — download a copy
                  first if you need one.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Keep my CV</AlertDialogCancel>
                <AlertDialogAction onClick={onLoadExample}>
                  Replace with the example
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        ) : (
          // Nothing to lose: an untouched CV is replaced immediately, so the
          // "see what this does" click does not cost a dialog.
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onLoadExample}
          >
            Load example
          </Button>
        )}
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button type="button" variant="ghost" size="sm">
              Clear
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Clear this CV?</AlertDialogTitle>
              <AlertDialogDescription>
                {savingPaused
                  ? "This deletes the CV that a newer version of LynxDev saved in this browser. This build cannot read or export it, so there is no copy to download first. It cannot be undone."
                  : "This deletes the copy saved in this browser and empties the form. It cannot be undone — download a copy first if you need one."}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep it</AlertDialogCancel>
              <AlertDialogAction onClick={onClear}>Clear CV</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>

      {/*
        Controlled, not trigger-driven: the pending file arrives from an
        `onChange` the toolbar does not interpret, and the parsed CV never
        leaves `CvBuilder`. Escape or "Keep my CV" both route through
        `onOpenChange(false)` -> `onCancelImport`, so there is one cancel path.
      */}
      <AlertDialog
        open={pendingImportName !== null}
        onOpenChange={(open) => {
          if (!open) onCancelImport();
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Replace your CV with this file?</AlertDialogTitle>
            <AlertDialogDescription>
              <span className="font-medium break-all text-foreground">
                {pendingImportName}
              </span>{" "}
              replaces the CV in this browser and overwrites the saved copy.
              There is no undo — download your current CV first if you need it.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            {/* The escape hatch sits before the destructive action on purpose:
                the moment a user hesitates here is the moment a backup is worth
                taking. It exports what is on screen and leaves the dialog open,
                so the file they just picked can still be applied — the first
                version cancelled the import, and the only way back was to pick
                the same file again. */}
            <Button type="button" variant="outline" onClick={onExport}>
              Download current CV
            </Button>
            <AlertDialogCancel>Keep my CV</AlertDialogCancel>
            <AlertDialogAction onClick={onConfirmImport}>
              Replace my CV
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <p className="text-xs text-muted-foreground">
        Saved in this browser only — nothing is uploaded. For a PDF file, use
        Print / Save as PDF and choose “Save as PDF” in the dialog (no PDF
        library; the browser renders the real text).
      </p>
    </section>
  );
}

function SaveIndicator({
  state,
  hydrated,
  savingPaused,
  writesBlocked,
  savedAt,
}: {
  state: CvSaveState;
  hydrated: boolean;
  savingPaused: boolean;
  writesBlocked: boolean;
  savedAt: string | null;
}) {
  // `error` means the CV does not pass the same gate `loadCv` applies, so it is
  // not written. `storage-failed` is different: the CV is fine and the browser
  // refused to store it, which is not a field the user can fix and not
  // something the app can retry its way out of — the backup is the escape
  // hatch, so the copy points at it. `too-large` is separate from `error` on
  // purpose: it has no field to fix, and the old shared copy sent users hunting
  // for a date that was never the problem.
  //
  // Branch order matters where states can coexist. `savingPaused` (a newer
  // envelope in storage) wins: in that state the screen holds no readable CV at
  // all, so "changed in another tab" would describe a document this tab cannot
  // even see. `writesBlocked` then wins over the per-write states, because no
  // write attempt is meaningful while the guard is up.
  const savedLabel = savedAt ? formatSavedAt(savedAt) : null;
  const view: { icon: ReactNode; text: string; className: string } = !hydrated
    ? {
        icon: <Loader2 className="animate-spin" />,
        text: "Loading your saved CV…",
        className: "text-muted-foreground",
      }
    : savingPaused
      ? {
          icon: <AlertTriangle />,
          text: "Saving paused — a CV from a newer version is stored here. Clear it to save again.",
          className: "text-amber-600 dark:text-amber-400",
        }
      : writesBlocked
        ? {
            icon: <AlertTriangle />,
            text: "This CV was changed in another tab. Saving is paused here so that version is not overwritten — reload to continue.",
            className: "text-amber-600 dark:text-amber-400",
          }
        : state === "storage-failed"
          ? {
              icon: <AlertTriangle />,
              text: "Not saved — this browser refused to store the CV (storage full or blocked). Download a backup from the toolbar. Your edits stay in this tab.",
              className: "text-amber-600 dark:text-amber-400",
            }
          : state === "too-large"
            ? {
                icon: <AlertTriangle />,
                text: "Too large to save — this CV exceeds the browser storage limit. Shorten some bullets or remove an entry. Your edits stay in this tab.",
                className: "text-amber-600 dark:text-amber-400",
              }
            : state === "error"
              ? {
                  icon: <AlertTriangle />,
                  text: "Not saved yet — a field is incomplete or malformed. Your edits stay in this tab.",
                  className: "text-amber-600 dark:text-amber-400",
                }
              : state === "saving"
                ? {
                    icon: <Loader2 className="animate-spin" />,
                    text: "Saving…",
                    className: "text-muted-foreground",
                  }
                : state === "saved"
                  ? {
                      icon: <Check />,
                      text: savedLabel
                        ? `Saved in this browser · ${savedLabel}`
                        : "Saved in this browser",
                      className: "text-muted-foreground",
                    }
                  : savedLabel
                    ? // `idle` after a load means the form matches what is stored,
                      // so the load time is a truthful "saved" claim. Without
                      // this, a CV restored from storage reads "Autosave on…"
                      // and its age — the whole point of showing the time —
                      // stays invisible until the first keystroke.
                      {
                        icon: <Check />,
                        text: `Saved in this browser · ${savedLabel}`,
                        className: "text-muted-foreground",
                      }
                    : {
                        icon: <Save />,
                        text: "Autosave on — changes save half a second after you stop typing.",
                        className: "text-muted-foreground",
                      };

  return (
    <p
      className={cn(
        "flex items-center gap-1.5 text-xs [&_svg]:size-3.5",
        view.className,
      )}
      aria-live="polite"
    >
      {view.icon}
      {view.text}
    </p>
  );
}

/**
 * `11 Dec 2026, 14:03`. Built once at module scope, not per render.
 *
 * The locale is the browser's (`undefined`), which is right for a timestamp a
 * person reads. It cannot cause a hydration mismatch: this label only renders
 * when `hydrated` is true, i.e. after the storage effect has run on the client,
 * so the server HTML never contains it. (The server-side instance of the
 * formatter is simply never asked for a string.)
 */
const SAVED_AT_FORMATTER = new Intl.DateTimeFormat(undefined, {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/** `null` for a value `Date` cannot read, so the caller can fall back. */
function formatSavedAt(iso: string): string | null {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return null;
  return SAVED_AT_FORMATTER.format(ms);
}
