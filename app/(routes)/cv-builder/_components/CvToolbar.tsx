"use client";

import { AlertTriangle, Check, Loader2, Save } from "lucide-react";
import type { ReactNode } from "react";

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
import { cn } from "@/lib/utils";

export type CvSaveState = "idle" | "saving" | "saved" | "error";

type Props = {
  /** `string`, not the template id union — the renderer falls back on unknown ids. */
  templateId: string;
  onTemplateChange: (templateId: string) => void;
  onLoadExample: () => void;
  onClear: () => void;
  saveState: CvSaveState;
  hydrated: boolean;
  /**
   * `hasCvContent(data)`, passed down so this component stays presentational.
   * Decides whether "Load example" asks first.
   */
  hasContent: boolean;
};

/**
 * The card above the editor: template choice, save status, and the two
 * destructive-ish actions the editor currently offers.
 *
 * It is presentational on purpose — it owns no CV state, so the single writer
 * stays in `CvBuilder`. Print, JSON export/import and reset-to-file join this
 * card in Tasks 5–7 rather than growing a second toolbar.
 */
export default function CvToolbar({
  templateId,
  onTemplateChange,
  onLoadExample,
  onClear,
  saveState,
  hydrated,
  hasContent,
}: Props) {
  const activeTemplate = getCvTemplate(templateId);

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
        <SaveIndicator state={saveState} hydrated={hydrated} />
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

      <div className="flex flex-wrap items-center gap-2">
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
                This deletes the copy saved in this browser and empties the
                form. It cannot be undone — download a copy first if you need
                one.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep it</AlertDialogCancel>
              <AlertDialogAction onClick={onClear}>Clear CV</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        <p className="text-xs text-muted-foreground">
          Saved in this browser only — nothing is uploaded.
        </p>
      </div>
    </section>
  );
}

function SaveIndicator({
  state,
  hydrated,
}: {
  state: CvSaveState;
  hydrated: boolean;
}) {
  // `error` is exactly one condition today: the CV does not pass the same gate
  // `loadCv` applies, so it is not written. Storage failures cannot be observed
  // (`saveCv` swallows them by design), so nothing here claims otherwise.
  const view: { icon: ReactNode; text: string; className: string } = !hydrated
    ? {
        icon: <Loader2 className="animate-spin" />,
        text: "Loading your saved CV…",
        className: "text-muted-foreground",
      }
    : state === "error"
      ? {
          icon: <AlertTriangle />,
          text: "Not saved yet — fix the highlighted dates and it saves automatically. Your edits stay in this tab.",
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
              text: "Saved in this browser",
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
