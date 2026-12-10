"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { toast } from "sonner";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { EXAMPLE_CV } from "@/config/cv/example";
import { DEFAULT_TEMPLATE_ID } from "@/config/cv/templates";
import type { CvData } from "@/config/cv/types";
import { hasCvContent, isCvSavable } from "@/lib/cv/edit";
import { DEFAULT_PAPER_SIZE, type CvPaperSize } from "@/lib/cv/pages";
import { reviewCv, summarizeFindings } from "@/lib/cv/review";
import { createEmptyCv } from "@/lib/cv/serialize";
import { clearCv, loadCv, saveCv } from "@/lib/cv/storage";
import CvEditor from "./CvEditor";
import CvPreview from "./CvPreview";
import CvReviewPanel from "./CvReviewPanel";
import CvToolbar, { type CvSaveState } from "./CvToolbar";
import PrintPortal from "./PrintPortal";
import { findingFocusId } from "@/lib/cv/focus";
import type { CvFinding } from "@/lib/cv/review";

/** Debounce window for the write. Long enough to coalesce typing, short enough
 * that closing the tab mid-sentence loses nothing (the flush handles that, this
 * is the second line of defence). */
const AUTOSAVE_DELAY_MS = 500;

/**
 * Client owner of the CV: one `data` value, one writer, one autosave.
 *
 * Hydration
 * - The first render always uses `createEmptyCv()`. Storage is read in an
 *   effect, never during render, so the server HTML and the first client render
 *   agree — `localStorage` does not exist on the server, and reading it during
 *   render is the classic way this component becomes a hydration error.
 * - The editor and the preview are replaced by skeletons until that effect has
 *   run. Editing a draft before the stored CV lands would otherwise be
 *   overwritten by the load a frame later.
 *
 * Autosave
 * - `handleChange` is the only mutation point: it updates the ref, the state
 *   and the dirty flag together, so the debounced write and the flush-on-exit
 *   path can never see an older value than the form.
 * - 500 ms after the last change, `persist` writes. Validity is checked first:
 *   `saveCv` does not validate but `loadCv` deletes what it cannot parse, so
 *   writing an unsaveable draft (a new experience entry with no start month)
 *   would destroy the saved CV on the next visit. Unsaved reads as an error
 *   state with a visible reason, never as a silent write.
 * - `pagehide` and a hidden `visibilitychange` flush immediately — mobile
 *   browsers background a tab without firing `beforeunload`, and unmount gets
 *   the same treatment for in-app navigation.
 * - Nothing is written before hydration finishes, and nothing is written when
 *   nothing changed: arriving at the page does not count as an edit.
 * - Autosave is paused while a CV from another envelope version occupies
 *   storage (`loadCv` reports `unsupported`). The form still works in memory,
 *   but nothing is written and a visible notice explains why — otherwise the
 *   first keystroke would overwrite the newer CV.
 *
 * Review
 * - Findings are derived (`useMemo`), never stored as editable state. The page
 *   estimate comes up from `CvPreview` (measured DOM height); until it arrives
 *   the page-count tip is omitted rather than guessed.
 */
export default function CvBuilder() {
  const [templateId, setTemplateId] = useState<string>(DEFAULT_TEMPLATE_ID);
  const [paperSize, setPaperSize] = useState<CvPaperSize>(DEFAULT_PAPER_SIZE);
  const [data, setData] = useState<CvData>(createEmptyCv);
  const [hydrated, setHydrated] = useState(false);
  const [saveState, setSaveState] = useState<CvSaveState>("idle");
  const [estimatedPages, setEstimatedPages] = useState<number | null>(null);
  // True when a CV written by another envelope version is stored but unreadable
  // here. Autosave must stay paused so it is not overwritten.
  const [storageConflict, setStorageConflict] = useState(false);

  const dataRef = useRef<CvData>(data);
  const dirtyRef = useRef(false);
  const hydratedRef = useRef(false);
  const mountedRef = useRef(true);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const conflictRef = useRef(false);

  // Read storage once, after mount. `loadCv` never throws; a corrupt value
  // comes back as `recovered` with an empty CV, so the user gets a fresh start
  // and one toast rather than a crash loop.
  useEffect(() => {
    const result = loadCv();
    dataRef.current = result.data;
    hydratedRef.current = true;
    setData(result.data);
    setHydrated(true);

    if (result.status === "recovered") {
      // The toaster is already mounted in `app/provider.tsx`; this is the same
      // `toast` the rest of the app uses.
      toast.error("Could not read the CV saved in this browser", {
        description:
          "The stored copy was damaged, so it has been removed. Start again or load the example.",
      });
    } else if (result.status === "unsupported") {
      // Not damage: a newer build's CV this one cannot read. Keep it and pause
      // writes — returning empty data with autosave on would destroy it on the
      // first keystroke.
      conflictRef.current = true;
      setStorageConflict(true);
      toast.info("A CV from a newer version of LynxDev is saved here", {
        description:
          "It has been left in place and saving is paused so it is not overwritten. Clear the CV to start over.",
      });
    }
  }, []);

  /** Single write path. Returns whether the write was allowed, not the state. */
  const persist = useCallback((next: CvData) => {
    // While another build's CV is stored, any write would destroy it. This is
    // the last line of defence; the autosave and flush paths also skip.
    if (conflictRef.current) return false;
    if (!isCvSavable(next)) return false;
    saveCv(next);
    return true;
  }, []);

  /** Clear the pending timer and write whatever the form currently holds. */
  const flush = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (!hydratedRef.current || !dirtyRef.current) return;

    // Writes are paused during a version conflict; flushing would only flip the
    // indicator to a misleading "fix the dates" error.
    if (conflictRef.current) return;

    const written = persist(dataRef.current);
    // On unmount this is skipped (see `mountedRef`), but on a hidden
    // `visibilitychange` the tab comes back — leaving "Saving…" on screen
    // forever would be the visible result of flushing the timer away.
    if (mountedRef.current) setSaveState(written ? "saved" : "error");
  }, [persist]);

  // Declared before the listener effect so its cleanup runs first and the
  // flush-on-unmount below knows not to touch state.
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!hydrated || !dirtyRef.current) return;
    // Saving is paused while another build's CV occupies storage.
    if (conflictRef.current) return;

    setSaveState("saving");
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      setSaveState(persist(data) ? "saved" : "error");
    }, AUTOSAVE_DELAY_MS);

    return () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [data, hydrated, persist]);

  // Flush on the two ways a tab goes away without unmounting, plus unmount.
  useEffect(() => {
    const onPageHide = () => flush();
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") flush();
    };

    window.addEventListener("pagehide", onPageHide);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      flush();
    };
  }, [flush]);

  const handleChange = useCallback((next: CvData) => {
    dataRef.current = next;
    dirtyRef.current = true;
    setData(next);
  }, []);

  const handleLoadExample = useCallback(() => {
    // Clone: `EXAMPLE_CV` is a module constant shared by the review engine's
    // fixtures and the renderer, so the editor must never hold the original.
    const example = structuredClone(EXAMPLE_CV);
    dataRef.current = example;
    dirtyRef.current = true;
    setData(example);
  }, []);

  const handleClear = useCallback(() => {
    // Drop the pending write first, or the debounce would resurrect the CV a
    // moment after the user deleted it.
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const empty = createEmptyCv();
    dataRef.current = empty;
    dirtyRef.current = false;
    // Clear is the explicit, confirmed destructive action: it also removes a
    // newer build's CV and lifts the write pause so saving resumes.
    conflictRef.current = false;
    clearCv();
    setData(empty);
    setStorageConflict(false);
    setSaveState("idle");
  }, []);

  const handlePrint = useCallback(() => {
    // The print portal always renders the current state, so no flush needed
    // before printing — the document in #cv-print-root is already up to date.
    window.print();
  }, []);

  const findings = useMemo(
    () => reviewCv(data, estimatedPages ? { estimatedPages } : undefined),
    [data, estimatedPages],
  );
  const summary = useMemo(() => summarizeFindings(findings), [findings]);

  const handleFocusFinding = useCallback((finding: CvFinding) => {
    const id = findingFocusId(finding);
    if (id) {
      const el = document.getElementById(id);
      if (el) {
        el.focus();
        el.scrollIntoView({ block: "center" });
        return;
      }
    }
    // Layout finding (or a stale/missing target): bring the preview into view.
    const preview = document.getElementById("cv-preview");
    if (preview) {
      preview.scrollIntoView({ block: "center" });
    }
  }, []);

  return (
    <div className="space-y-4 sm:space-y-6">
      <CvToolbar
        templateId={templateId}
        onTemplateChange={setTemplateId}
        paperSize={paperSize}
        onPaperSizeChange={setPaperSize}
        onPrint={handlePrint}
        onLoadExample={handleLoadExample}
        onClear={handleClear}
        saveState={saveState}
        hydrated={hydrated}
        savingPaused={storageConflict}
        hasContent={hasCvContent(data)}
      />

      {hydrated ? (
        <>
          {storageConflict ? <StorageConflictNotice /> : null}
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,430px)] lg:items-start xl:grid-cols-[minmax(0,1fr)_minmax(0,520px)]">
            <div className="min-w-0 space-y-4">
              <CvReviewPanel
                findings={findings}
                summary={summary}
                onFocus={handleFocusFinding}
              />
              <CvEditor data={data} onChange={handleChange} />
            </div>

            <CvPreview
              data={data}
              templateId={templateId}
              paperSize={paperSize}
              onPageEstimate={setEstimatedPages}
            />
          </div>
        </>
      ) : (
        <BuilderSkeleton />
      )}

      <PrintPortal data={data} templateId={templateId} paperSize={paperSize} />
    </div>
  );
}

/**
 * Shown while a CV from another envelope version occupies storage. Saving is
 * paused in this state, so the notice is the only place that explains why edits
 * are not being written — and how to get out (Clear, the confirmed destructive
 * path).
 */
function StorageConflictNotice() {
  return (
    <Alert className="border-amber-500/40 bg-amber-500/10">
      <AlertTriangle className="text-amber-600 dark:text-amber-400" />
      <AlertTitle>Newer CV saved in this browser</AlertTitle>
      <AlertDescription>
        <p>
          A CV saved by a newer version of LynxDev is stored in this browser.
          This version cannot read it, so the form below starts empty and saving
          is paused so the newer copy is not overwritten. To start over, use
          Clear (with the confirmation) — that deletes the newer copy from this
          browser.
        </p>
      </AlertDescription>
    </Alert>
  );
}

/** Matches the real layout closely enough that hydration does not jump. */
function BuilderSkeleton() {
  return (
    <div
      className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,430px)] lg:items-start xl:grid-cols-[minmax(0,1fr)_minmax(0,520px)]"
      aria-hidden
    >
      <div className="space-y-4">
        {[0, 1, 2].map((index) => (
          <div
            key={index}
            className="space-y-3 rounded-xl border border-border/60 bg-card p-4 sm:p-5"
          >
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-3 w-64 max-w-full" />
            <div className="grid gap-3 sm:grid-cols-2">
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
            </div>
          </div>
        ))}
      </div>
      <div className="rounded-xl border border-border/60 bg-muted/20 p-3 sm:p-4">
        <Skeleton className="h-[420px] w-full" />
      </div>
    </div>
  );
}
